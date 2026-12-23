import { Injectable, Optional } from '@nestjs/common';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { MEMORY_BUDGET_BYTES } from '../intelligence-runtime/integrated-context-budget-contract';
import {
  memoryContextFixedBytes,
  memoryContextItemBytes,
  renderMemoryContextGuidance,
  type ModelRouterMemoryContext,
} from '../model-router/model-router.types';
import type { MemoryRecord, PersonalKnowledgeSource, SemanticMemoryCandidate } from './memory.types';
import {
  PERSONAL_KNOWLEDGE_SOURCE_LIMIT,
  personOf,
  projectPersonalKnowledge,
  type KnowledgeUnit,
} from './personal-knowledge.projection';
import { MemoryRuntimeService } from './memory-runtime.service';
import { ActiveKnowledgeContextService, composeActiveMemoryContext, hitIds } from './active-knowledge-context';
import { normalizeArabicComparison } from './arabic-text';
import { lexicalMemoryTokens, MAX_RETRIEVAL_QUERY_TERMS, memoryQueryTerms, memoryRetrievalTerms } from './memory-retrieval-terms';

export const MEMORY_CANDIDATE_LIMIT = 32;
export const MAX_SELECTED_MEMORIES = 4;
export const MAX_MEMORY_CONTEXT_CHARACTERS = 2400;
/** S8A-03 CP2: the most indexed Memories one semantic read asks for (0171 caps it at 12, plus the other UNSETTLED Memories of a matched slot). */
export const SEMANTIC_CANDIDATE_LIMIT = 12;
/**
 * S8A-03 Living Personal Memory: the floors of the three tiers inside the ONE existing MEMORY slice (MEMORY_BUDGET_BYTES,
 * unchanged), as shares of the bytes left after the fixed preamble. CORE and CURRENT together never take more than
 * their 60 %, so RECALLED always keeps at least 40 % - and RECALLED also keeps its own MAX_SELECTED_MEMORIES /
 * MAX_MEMORY_CONTEXT_CHARACTERS caps. Bytes CORE / CURRENT leave unused flow to RECALLED.
 */
export const CORE_BUDGET_SHARE = 0.4;
export const CURRENT_BUDGET_SHARE = 0.2;

const RECALL_CUES = [
  /\bremember\b/u, /\brecall\b/u, /\bwhat did i tell you\b/u, /\bwe discussed\b/u,
  /فاكر/u, /تفتكر/u, /قلتلك قبل كد[هة]/u, /اتكلمنا قبل كد[هة]/u,
];
const PERSONAL_SIGNALS = [
  /\b(my|mine|i plan|i prefer|i told you|we discussed)\b/u,
  /(بتاعي|شغلي|خطتي|هدفي|بحب|بفضل|صاحبي|صاحبتي)/u,
];
// MEM-AR-01A (G-A1 RC-A2): «بحب» (and «بحبه», «بحبها», which stem to it) says how the user relates to something, not
// what the Memory is about. It never selects a Memory on its own while the query's other words select one.
const NON_DISTINCTIVE_STEMS = new Set(['بحب']);

/**
 * ISR-01 Stage 4 (D2): the longest the Memory read waits for the turn's meaning search (the query embedding has its own,
 * shorter provider timeout). Past it the turn is served without meaning hits: a slow embedder never costs the reply its
 * Memory context.
 */
export const MEANING_HITS_WAIT_MS = 2_000;

async function boundedHits(hits: Promise<readonly string[]> | undefined): Promise<readonly string[]> {
  if (hits === undefined) return [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      hits.catch(() => [] as readonly string[]),
      new Promise<readonly string[]>((resolve) => { timer = setTimeout(() => resolve([]), MEANING_HITS_WAIT_MS); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

interface Candidate { memory: MemoryRecord; hits: number; slot: string | null; unsettled: boolean }
interface RankedMemory extends Candidate { relevance: number; score: number }

@Injectable()
export class MemoryRetrieverService {
  constructor(
    private readonly runtime: MemoryRuntimeService, @Optional() private readonly cognition?: CognitionGateService,
    @Optional() private readonly active?: ActiveKnowledgeContextService,
  ) {}

  /** ISR-01 WP1.0 (0236): the reply context's read fence - only the Memories that may be USED now (consent and marks). */
  private async usable<T>(userId: string, rows: readonly T[] | undefined, id: (row: T) => string): Promise<T[] | undefined> {
    if (!this.cognition || rows === undefined || rows.length === 0) return rows === undefined ? undefined : [...rows];
    const allowed = new Set(await this.cognition.usable(userId, 'MEMORY', rows.map(id)));
    return rows.filter((row) => allowed.has(id(row)));
  }

  /** ISR-01 G2 Closure §3: the not-covered reply's Memories - usable AND not analysis-produced (0260); FAIL-CLOSED: none. */
  private async notAnalysed(
    userId: string, knowledge: readonly PersonalKnowledgeSource[] | undefined, recent: readonly MemoryRecord[], semantic: readonly SemanticMemoryCandidate[],
  ): Promise<[PersonalKnowledgeSource[] | undefined, MemoryRecord[], SemanticMemoryCandidate[]]> {
    const ids = [...(knowledge ?? []).map((row) => row.id), ...recent.map((memory) => memory.id), ...semantic.map((row) => row.memory.id)];
    const allowed = new Set(this.cognition && ids.length > 0 ? await this.cognition.usableNotAnalysed(userId, ids) : []);
    return [knowledge?.filter((row) => allowed.has(row.id)), recent.filter((memory) => allowed.has(memory.id)), semantic.filter((row) => allowed.has(row.memory.id))];
  }

  shouldRetrieve(content: string): boolean {
    const normalized = normalize(content);
    return RECALL_CUES.some((cue) => cue.test(normalized)) || PERSONAL_SIGNALS.some((signal) => signal.test(normalized));
  }

  // S8A-03 Living Personal Memory: and on EVERY turn the knowledge picture (CORE + CURRENT), projected from one more
  // read launched in parallel with the two paths - still no model call at read time, and no serial stage. The picture
  // is fail-soft too: a failed knowledge read serves the CP2 selection below, its ended / PAST items labelled HISTORICAL
  // (CTKL-01 0229, the S8A-03 CP2 §9.3 amendment; see degraded()).
  // S8A-03 CP2 (Founder option B): two paths, and no model call at read time.
  //   * The recall path, unchanged: an explicit recall cue or personal signal still reads the 32 most recent eligible
  //     Memories and ranks them lexically.
  //   * The semantic path, on EVERY turn that has a content word: the 0171 index answers the caller's eligible Memories
  //     indexed under the message's terms - their own words and the semantic keys the background proposed - wherever
  //     they sit in time, so neither «فاكر» nor the last-32 window decides whether a Memory can be found.
  // The semantic path is additive and fail-soft: an index failure serves the recall path alone, never an error.
  //
  // ISR-01 ARC 1 G2 Closure (Final PO Decisions §3): `analysedKnowledge` is the foreground gatherer's one gate - whether the
  // cognitive-analysis consent in force names the REPLY provider in use. When it does not (or cannot answer), the Memories
  // analysis produced are not supplied: the three paths' candidates pass ONE read, in place of the read filter, that keeps
  // exactly the usable Memories that are not analysis-produced (0260 over 0237's analysis_memory_chain_v1; the person's
  // explicit "remember" / "correct" Memories stay governed as today). Absent (no gate composed), unchanged.
  //
  // ISR-01 Stage 4 Step 3 (0289): the Active Knowledge Context. The sources and their fences are EXACTLY the ones above. Only when the organization is switched on, ACTIVE for the
  // person and the reply's analysed knowledge is covered does the composition change (active-knowledge-context.ts); in
  // every other case, and whenever that one read cannot establish validity, the composition below is served unchanged.
  //
  // ISR-01 Stage 4 (D2, PO 2026-12-22): `meaningHits` are the ids of the person's Memories the turn's ONE unified search
  // found (words, meaning, structure; the gatherer's shared query, never a second embedding). They are used ONLY inside the
  // Active Knowledge Context, where the database serves each one through its own fences; this read never waits for them
  // longer than MEANING_HITS_WAIT_MS, and without them (absent, late, failed) the turn is served by words and keys alone.
  async retrieve(userId: string, accessToken: string, content: string, analysedKnowledge?: Promise<boolean>,
    meaningHits?: Promise<readonly string[]>): Promise<ReadonlyArray<ModelRouterMemoryContext>> {
    const recall = this.shouldRetrieve(content);
    const terms = memoryQueryTerms(content).slice(0, MAX_RETRIEVAL_QUERY_TERMS);
    const [unfencedKnowledge, unfencedRecent, unfencedSemantic] = await Promise.all([
      this.knowledge(accessToken),
      recall ? this.runtime.listActiveForUser(userId, accessToken, MEMORY_CANDIDATE_LIMIT) : Promise.resolve([]),
      terms.length > 0 ? this.semantic(userId, accessToken, terms) : Promise.resolve([]),
    ]);
    // ISR-01 WP1.0 (0236): the knowledge picture (personal_knowledge_sources_v2) and the recall path supply nothing deleted,
    // and nothing at all while the person's consent bars use (the semantic path is fenced in its repository).
    const analysedAllowed = analysedKnowledge === undefined ? true : await analysedKnowledge.catch(() => false);
    const [knowledge, recent, semantic] = analysedAllowed
      ? await Promise.all([
        this.usable(userId, unfencedKnowledge, (row) => row.id),
        this.usable(userId, unfencedRecent, (memory) => memory.id).then((rows) => rows ?? []),
        unfencedSemantic,
      ])
      : await this.notAnalysed(userId, unfencedKnowledge, unfencedRecent, unfencedSemantic);
    if (knowledge === undefined) return recall || terms.length > 0 ? this.degraded(accessToken, content, recent, semantic) : [];
    // RECOVERY-01 Task 9 (WP-E, G2): the knowledge read is bounded (PERSONAL_KNOWLEDGE_SOURCE_LIMIT), so a recalled Memory
    // can lie outside it - and then its standing was unknown, and an ended fact could be served as if it still held. Its
    // standing is read on its own (the 0229 reader, only for those Memories, only when there are any); if that read fails,
    // those Memories are not served (the 0229 rule: never a Memory whose standing cannot be established).
    const covered = new Set(knowledge.map((row) => row.id));
    const uncovered = [...new Set([...recent.map((memory) => memory.id), ...semantic.map((row) => row.memory.id)])].filter((id) => !covered.has(id));
    const organized = this.active && analysedAllowed && analysedKnowledge !== undefined
      ? await this.active.turn(userId, hitIds(recent, semantic), terms, await boundedHits(meaningHits)) : null;
    if (organized !== null) {
      let standing = new Set<string>();
      let known = true;
      if (uncovered.length > 0) {
        try { standing = await this.runtime.readHistoricalMemoryIds(accessToken, uncovered); } catch { known = false; }
      }
      // The 0229 rule holds here too: a recalled Memory whose standing cannot be established is not served.
      const servable = (id: string) => known || covered.has(id);
      return composeActiveMemoryContext(organized, knowledge, (exclude, historical, maxBytes) => selectMemories(content,
        recent.filter((memory) => servable(memory.id)), semantic.filter((row) => servable(row.memory.id)),
        { exclude, historical: new Set([...historical, ...standing]), tier: 'RECALLED', maxBytes }));
    }
    if (uncovered.length === 0) return composeMemoryContext(content, knowledge, recent, semantic);
    let historical: Set<string>;
    try {
      historical = await this.runtime.readHistoricalMemoryIds(accessToken, uncovered);
    } catch {
      return composeMemoryContext(content, knowledge, recent.filter((memory) => covered.has(memory.id)), semantic.filter((row) => covered.has(row.memory.id)));
    }
    return composeMemoryContext(content, knowledge, recent, semantic, historical);
  }

  /**
   * CTKL-01 0229 — the S8A-03 CP2 §9.3 amendment the Product Owner directed (O-4). When the knowledge picture cannot be
   * read, the CP2 selection is served as before (no tier), except that a Memory's standing is never left unknown: the
   * living state of every candidate is read on its own (memory_retrieval_profiles, the rows the picture projects it from)
   * and an ended or PAST Memory is served HISTORICAL. If that read fails too, no candidate's standing can be established
   * safely, so none is served.
   */
  private async degraded(
    accessToken: string, content: string, recent: ReadonlyArray<MemoryRecord>, semantic: ReadonlyArray<SemanticMemoryCandidate>,
  ): Promise<ReadonlyArray<ModelRouterMemoryContext>> {
    const ids = [...new Set([...recent.map((memory) => memory.id), ...semantic.map((row) => row.memory.id)])];
    if (ids.length === 0) return [];
    let historical: Set<string>;
    try {
      historical = await this.runtime.readHistoricalMemoryIds(accessToken, ids);
    } catch {
      return [];
    }
    return selectMemories(content, recent, semantic, { historical });
  }

  private async knowledge(accessToken: string): Promise<PersonalKnowledgeSource[] | undefined> {
    try {
      return await this.runtime.readPersonalKnowledgeSources(accessToken, PERSONAL_KNOWLEDGE_SOURCE_LIMIT);
    } catch {
      return undefined;
    }
  }

  private async semantic(userId: string, accessToken: string, terms: readonly string[]): Promise<SemanticMemoryCandidate[]> {
    try {
      return await this.runtime.retrieveSemanticCandidates(userId, accessToken, terms, SEMANTIC_CANDIDATE_LIMIT);
    } catch {
      return [];
    }
  }
}

/**
 * S8A-03 Living Personal Memory: the reply's memory context - CORE, then CURRENT, then RECALLED - inside the ONE
 * existing MEMORY slice, so the assembler never has to cut it and a secondary detail never displaces the picture:
 *   1. CORE fills up to its floor, then CURRENT up to its floor, then CORE and CURRENT share what is left of their 60 %
 *      (CORE first). A unit (one item, or a whole UNSETTLED slot) is served whole or skipped, never cut.
 *   2. RECALLED is the existing selection - its 4-Memory and 2,400-character caps unchanged - over the Memories the
 *      picture did not already serve, within every byte still left (at least 40 %), each marked RECALLED and, when it is
 *      history, HISTORICAL.
 * Every byte is measured as the provider guidance renders it (the same renderer the assembler measures), against an
 * exact upper bound, and the whole section is checked once more at the end.
 */
export function composeMemoryContext(
  query: string,
  knowledge: ReadonlyArray<PersonalKnowledgeSource>,
  recent: ReadonlyArray<MemoryRecord>,
  semantic: ReadonlyArray<SemanticMemoryCandidate>,
  /** RECOVERY-01 Task 9 (G2): Memories outside the knowledge read whose own standing read found them PAST or ended. */
  uncoveredHistorical: ReadonlySet<string> = new Set(),
): ReadonlyArray<ModelRouterMemoryContext> {
  const picture = projectPersonalKnowledge(knowledge);
  const room = MEMORY_BUDGET_BYTES - memoryContextFixedBytes();
  const unitBytes = (unit: KnowledgeUnit) => unit.items.reduce((sum, item) => sum + memoryContextItemBytes(item), 0);
  const served = new Map<KnowledgeUnit, number>();
  let used = 0;
  const fill = (units: readonly KnowledgeUnit[], limit: number) => {
    for (const unit of units) {
      if (served.has(unit)) continue;
      const bytes = unitBytes(unit);
      if (used + bytes > limit) continue;
      served.set(unit, bytes);
      used += bytes;
    }
  };
  fill(picture.core, Math.floor(room * CORE_BUDGET_SHARE));
  const coreUsed = used;
  fill(picture.current, coreUsed + Math.floor(room * CURRENT_BUDGET_SHARE));
  const pictureLimit = Math.floor(room * (CORE_BUDGET_SHARE + CURRENT_BUDGET_SHARE));
  fill(picture.core, pictureLimit);
  fill(picture.current, pictureLimit);

  const ordered = [...picture.core, ...picture.current].filter((unit) => served.has(unit));
  const servedIds = new Set(ordered.flatMap((unit) => unit.ids));
  const recalled = selectMemories(query, recent, semantic, {
    exclude: servedIds, historical: new Set([...picture.historical, ...uncoveredHistorical]), tier: 'RECALLED', maxBytes: room - used,
  });
  // Open Understanding (0173): a recalled SOMEONE_ELSE item names its person too (the label read with the knowledge rows).
  const people = new Map<string, string>(knowledge.flatMap((row) => { const person = personOf(row); return person ? [[`${row.type}\u0000${row.content}`, person] as const] : []; }));
  const context = [...ordered.flatMap((unit) => unit.items), ...recalled.map((item) => {
    const person = item.about === 'SOMEONE_ELSE' ? people.get(`${item.type}\u0000${item.content}`) : undefined;
    return person ? { ...item, person } : item;
  })];
  // The exact bound above makes this unreachable; it is kept so the slice can never be exceeded whatever changes.
  while (context.length > 0 && Buffer.byteLength(renderMemoryContextGuidance(context), 'utf8') > MEMORY_BUDGET_BYTES) context.pop();
  return context;
}

/** S8A-03 Living Personal Memory: how RECALLED is selected around the knowledge picture. Absent: the CP2 selection. */
export interface MemorySelectionOptions {
  /** Memories the picture already served: never served twice. */
  readonly exclude?: ReadonlySet<string>;
  /** Memories known to be PAST or ended: served with standing HISTORICAL (so is anything said in the past tense). */
  readonly historical?: ReadonlySet<string>;
  readonly tier?: 'RECALLED';
  /** The bytes left in the MEMORY slice, measured per item as rendered; a unit that does not fit is skipped whole. */
  readonly maxBytes?: number;
}

export function selectMemories(
  query: string,
  allCandidates: ReadonlyArray<MemoryRecord>,
  semantic: ReadonlyArray<SemanticMemoryCandidate> = [],
  options: MemorySelectionOptions = {},
): ReadonlyArray<ModelRouterMemoryContext> {
  // S8A-03 CP2: one candidate per Memory; an indexed row adds how many query terms it is indexed under and its same-slot
  // standing. With no indexed rows this is exactly the MEM-AR-01A selection.
  const byId = new Map<string, Candidate>();
  for (const memory of allCandidates) byId.set(memory.id, { memory, hits: 0, slot: null, unsettled: false });
  for (const row of semantic) byId.set(row.memory.id, { memory: row.memory, hits: row.hits, slot: row.slot, unsettled: row.unsettled });
  // IP-IMP-01 (WP4): a legacy INTERACTION_PREFERENCE Memory never steers a reply. The canonical Interaction Preferences
  // record is the ONE preference authority, so an old Memory can neither override it nor revive a preference the owner
  // reset. The Memory itself is untouched: still listed, exported, correctable and forgettable by its owner.
  const candidates = [...byId.values()].filter(({ memory }) => memory.type !== 'INTERACTION_PREFERENCE' && !options.exclude?.has(memory.id));
  const queryTokens = tokens(query);
  const termCount = memoryRetrievalTerms(query).length;
  const distinctive = new Set([...queryTokens].filter((token) => !NON_DISTINCTIVE_STEMS.has(token)));
  const byDistinctive = distinctive.size < queryTokens.size ? rank(distinctive, candidates, termCount) : [];
  const ranked = byDistinctive.length > 0 ? byDistinctive : rank(queryTokens, candidates, termCount);

  const selected: ModelRouterMemoryContext[] = [];
  const seen = new Set<string>();
  let characters = 0;
  let bytes = 0;
  const served = (member: Candidate): ModelRouterMemoryContext => {
    const { memory } = member;
    // CTKL-01 0229 (§9.3 amendment): the degraded read passes the living state alone (no tier), and it labels too.
    const historical = (options.tier !== undefined || options.historical !== undefined) && !member.unsettled &&
      // History is the living state's reading alone; a past-tense word in the text no longer decides it (PO 2026-12-22, §7D).
      options.historical?.has(memory.id) === true;
    return {
      type: memory.type, content: memory.content, source: memory.source, about: aboutOf(memory),
      // S8B-03 (E5): a MACHINE_ASR item says whether the user later confirmed it in typed text.
      ...(memory.source === 'MACHINE_ASR' ? { confirmedByTyping: memory.confirmed_by_typing === true } : {}),
      ...(member.unsettled ? { standing: 'UNSETTLED' as const } : historical ? { standing: 'HISTORICAL' as const } : {}),
      ...(options.tier !== undefined ? { tier: options.tier } : {}),
    };
  };
  const keyOf = (candidate: Candidate) => normalize(candidate.memory.content).trim().replace(/\s+/gu, ' ');
  for (const candidate of ranked) {
    if (selected.length >= MAX_SELECTED_MEMORIES) break;
    if (seen.has(keyOf(candidate))) continue;
    // S8A-03 CP2 (R2): an UNSETTLED current fact is never served alone. It and every other UNSETTLED Memory of its slot
    // are ONE unit, served whole only when the whole unit fits the explicit bounds - MAX_SELECTED_MEMORIES and
    // MAX_MEMORY_CONTEXT_CHARACTERS - and otherwise not at all, so the reply never sees one side as the settled answer
    // and the bounds are never exceeded (Founder CP2 condition 3).
    const unit = candidate.unsettled && candidate.slot !== null
      ? [candidate, ...candidates.filter((other) => other !== candidate && other.unsettled && other.slot === candidate.slot)]
      : [candidate];
    const fresh = unit.filter((member, index) => !seen.has(keyOf(member)) && unit.findIndex((other) => keyOf(other) === keyOf(member)) === index);
    const length = fresh.reduce((sum, member) => sum + member.memory.content.length, 0);
    const items = fresh.map(served);
    const size = options.maxBytes === undefined ? 0 : items.reduce((sum, item) => sum + memoryContextItemBytes(item), 0);
    if (selected.length + fresh.length > MAX_SELECTED_MEMORIES || characters + length > MAX_MEMORY_CONTEXT_CHARACTERS ||
        (options.maxBytes !== undefined && bytes + size > options.maxBytes)) {
      if (unit.length === 1) seen.add(keyOf(candidate));
      continue;
    }
    fresh.forEach((member) => seen.add(keyOf(member)));
    selected.push(...items);
    characters += length;
    bytes += size;
  }
  return selected;
}

// MEM-AR-01C (MF-2): every served Memory says whom it concerns. Retrieval keeps serving OTHER and UNATTRIBUTED Memories
// (they are the user's own words); only how they are read changes. Scoring, order, bounds and escaping are unchanged.
function aboutOf(memory: MemoryRecord): NonNullable<ModelRouterMemoryContext['about']> {
  return memory.subject === 'SELF' ? 'USER' : memory.subject === 'OTHER' ? 'SOMEONE_ELSE' : 'NOT_RECORDED';
}

// S8A-03 CP2: relevance is the MEM-AR-01A lexical share plus, for an indexed Memory, the share of the message's
// retrieval terms it is indexed under (its own words and its semantic keys), capped at one. The order is unchanged.
function rank(queryTokens: ReadonlySet<string>, candidates: ReadonlyArray<Candidate>, termCount: number): RankedMemory[] {
  return candidates.map((candidate): RankedMemory => {
    const { memory } = candidate;
    const memoryTokens = tokens(memory.content);
    const matches = [...queryTokens].filter((token) => memoryTokens.has(token)).length;
    const lexical = queryTokens.size === 0 ? 0 : matches / queryTokens.size;
    const indexed = candidate.hits > 0 && termCount > 0 ? Math.min(1, candidate.hits / termCount) : 0;
    const relevance = lexical + indexed;
    return {
      ...candidate,
      relevance,
      score: relevance * 100 + memory.importance * 5 + memory.confidence * 2,
    };
  }).filter(({ relevance }) => relevance > 0)
    .sort((left, right) =>
      right.score - left.score ||
      right.relevance - left.relevance ||
      right.memory.updated_at.localeCompare(left.memory.updated_at) ||
      left.memory.id.localeCompare(right.memory.id),
    );
}

// MEM-AR-01A: one shared comparison normalizer (tatweel, harakat, hamza / ى / ة folds, Arabic-Indic digits, white
// space) and the established light stem, so «ساكنة» meets a stored «ساكن» and «للهدوء» meets «الهدوء». Lexical only:
// no semantic guess, and the scoring, ordering and bounds above are unchanged. The tokenizer itself now lives in
// memory-retrieval-terms.ts (S8A-03 CP2), unchanged, so the semantic index uses the same normalization.
function normalize(value: string): string {
  return normalizeArabicComparison(value);
}

function tokens(value: string): Set<string> {
  return lexicalMemoryTokens(value);
}
