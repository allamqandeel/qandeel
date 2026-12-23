// S8A-03 Open Understanding (Product Owner decision 2026-10-24, CP2 amendment §10).
//
// The unified check of capture schema v3 (Cognitive Freedom directive, PO 2026-12-22: Luna understands, engineering
// enables and protects). The model reads the meaning and writes the knowledge; this file never tries to understand the
// language again, with word lists or with text matching. KNOWLEDGE AND EVIDENCE ARE TWO THINGS:
//   * the knowledge is the model's `statement`: what the Memory holds. Its faithfulness is the model's responsibility and
//     is measured by evaluation; no string rule here claims to prove it;
//   * the evidence is what the person communicated: the current message (the Memory's source turn), the `span` of it the
//     model points at, and the earlier turns and known Memories it lists in `from`.
// What is verified here is only what the data itself can prove (Knowledge Integrity directive, PO 2026-12-22):
//   * evidence: every cited source is one this capture's request really held (the person's own conversation and
//     Memories, read under their gates). The Memory's evidence is its source turn - the whole current message - and the
//     sources it cites; the `span` is the model's pointer into the message and decides nothing: knowledge is never
//     refused because a pointer is not character for character. Only FORGET, which cannot be undone, still requires the
//     person's request to be really in their message;
//   * ownership: the model must say whose it is and where it found that. UNCLEAR or INFERRED is never stored; someone
//     else's fact is stored only as that person's (OTHER). WHO the person is, is the model's reading: its name and
//     relation are kept as given, never matched against the words of the evidence. When the model gives none, the label
//     of the known Memory it cites is used; engineering never invents one. The user's own knowledge may mention other
//     people: that is not an ownership conflict;
//   * statement: only what the model reads as STATED is kept (never a question, a supposition, a quote, a wish or a joke);
//   * technical bounds: the statement fits the Memory (0173: 280 characters), holds no secret, is not an exact repeat;
//     importance decides which facts fit the declared bound. A representation the store cannot hold is brought to the
//     nearest one that loses nothing, never refused: a state expires by itself only when the person said how long it
//     lasts and the store's horizon holds it, otherwise it is current knowledge that carries its time in its words;
//     someone else's fact and a plan carry no slot;
//   * living state, forget and correct: only on the user's own known Memories, by opaque handle, one action per Memory;
//     a correction's new knowledge passes the same checks and keeps the owner, and the same replacement is written once
//     and replaces every record it corrects (0290);
//   * erasure: nothing rests on a Memory the same message asks to forget.
// A fuller statement never loses to a fragment, a fragment is never kept in place of a refused statement, and no text
// containment decides anything: what belongs together is the model's representation.
import { randomUUID } from 'node:crypto';
import { memoryIndexTerms } from '../memory/memory-retrieval-terms';
import { containsObviousSecret, MEMORY_IMPORTANCE, normalizeMemoryContent, screenMemoryCapture } from '../memory/memory-write-evaluator.service';
import type { MemoryRecord } from '../memory/memory.types';
import {
  MAX_PERSON_LABEL_CHARS,
  MAX_TEMPORARY_STATE_DAYS,
  MAX_UNDERSTANDING_CORRECTION_TARGETS,
  MAX_UNDERSTANDING_CORRECTIONS,
  MAX_UNDERSTANDING_FACT_SOURCES,
  MAX_UNDERSTANDING_FACTS_V3,
  MAX_UNDERSTANDING_FORGETS,
  MAX_UNDERSTANDING_KEY_LENGTH,
  MAX_UNDERSTANDING_KEYS,
  MAX_UNDERSTANDING_LIVING_UPDATES,
  MAX_UNDERSTANDING_SPAN_CHARS,
  UNDERSTANDING_COMMAND_KINDS,
  UNDERSTANDING_CONTEXT_STATUSES_V3,
  UNDERSTANDING_FACT_TYPES,
  UNDERSTANDING_IMPORTANCES,
  UNDERSTANDING_MODALITIES_V3,
  UNDERSTANDING_OWNER_BASES,
  UNDERSTANDING_OWNERS,
  UNDERSTANDING_POLARITIES,
  UNDERSTANDING_SLOTS,
  UNDERSTANDING_TEMPORALS,
  recentTurnHandle,
  type PersonalUnderstandingCaptureOutputV3,
  type UnderstandingEvidenceSources,
  type UnderstandingFactProposalV3,
  type UnderstandingKnownItem,
  type UnderstandingRecentTurn,
  type UnderstandingRejectionV3,
  type VerifiedUnderstandingCorrection,
  type VerifiedUnderstandingItemV3,
} from './personal-understanding.types';

const KNOWN_HANDLE = /^k(?:[1-9]|[1-3][0-9]|40)$/u;
const IMPORTANCE_RANK = { CORE: 0, USEFUL: 1, MINOR: 2 } as const;

function clean(value: string): string { return value.normalize('NFKC').trim().replace(/\s+/gu, ' '); }
function trimSpan(value: string): string { return clean(value).replace(/[.!؟?،,;:]+$/gu, '').trim(); }
function enumValue<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function boundedKeys(keys: unknown): string[] | undefined {
  if (!Array.isArray(keys) || keys.length > MAX_UNDERSTANDING_KEYS) return undefined;
  if (keys.some((key) => typeof key !== 'string' || key.trim().length === 0 || [...key].length > MAX_UNDERSTANDING_KEY_LENGTH)) return undefined;
  return keys as string[];
}

function label(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const v = clean(value);
  // A label the store cannot hold (0173: 40 characters) is no label; the fact is not refused for it.
  return v.length === 0 || [...v].length > MAX_PERSON_LABEL_CHARS ? null : v;
}

/** The kept words: the statement, one terminal full stop. */
export function asSaid(span: string): string { return `${trimSpan(span).replace(/^انا(?=\s)/u, 'أنا')}.`; }

export interface SemanticContext {
  readonly message: string;
  readonly recentTurns: readonly UnderstandingRecentTurn[];
  readonly known: readonly UnderstandingKnownItem[];
  /** Live Memories for the duplicate screen. */
  readonly current: ReadonlyArray<Pick<MemoryRecord, 'type' | 'content'> & Partial<Pick<MemoryRecord, 'id' | 'subject'>>>;
  readonly now: Date;
}

type FactVerdictV3 = { readonly kept: VerifiedUnderstandingItemV3; readonly rank: number } | { readonly rejected: UnderstandingRejectionV3 };

/**
 * The other sources a statement cites: each must be a turn or a known Memory THIS request held. Existence only: what the
 * statement takes from them is the model's reading. Undefined when a handle names nothing.
 */
function citedSources(from: readonly string[], context: SemanticContext): UnderstandingEvidenceSources | undefined {
  const turnIds: string[] = [];
  const memoryIds: string[] = [];
  for (const handle of new Set(from)) {
    const turn = context.recentTurns.findIndex((_turn, index) => recentTurnHandle(index) === handle);
    const known = context.known.find((item) => item.handle === handle);
    if (turn < 0 && !known) return undefined;
    if (known) memoryIds.push(known.memoryId);
    else { const id = context.recentTurns[turn].turnId; if (id) turnIds.push(id); }
  }
  return { turnIds, memoryIds };
}

/**
 * The label of the known Memory a fact about someone else cites, when the model itself named nobody: the item its
 * `evidence` names, otherwise the ONE person its cited known items are about. Never a guess: undefined when the cited
 * items name nobody or more than one person.
 */
function citedPerson(evidence: string | null, from: readonly string[], context: SemanticContext): Pick<UnderstandingKnownItem, 'personName' | 'personRelation'> | undefined {
  const labelled = (handle: string) => context.known.find((item) => item.handle === handle && item.subject === 'OTHER' && (item.personName !== null || item.personRelation !== null));
  const named = typeof evidence === 'string' ? labelled(evidence) : undefined;
  if (named) return named;
  const cited = from.map(labelled).filter((item): item is UnderstandingKnownItem => item !== undefined);
  const people = new Set(cited.map((item) => `${item.personName ?? ''}\n${item.personRelation ?? ''}`));
  return people.size === 1 ? cited[0] : undefined;
}

/** Verifies ONE v3 fact proposal. A correction's replacement is never a self-expiring state (0173). */
export function verifyFactV3(proposal: UnderstandingFactProposalV3, context: SemanticContext, replacement = false): FactVerdictV3 {
  const p = proposal as Partial<Record<keyof UnderstandingFactProposalV3, unknown>>;
  const keys = boundedKeys(p.keys);
  let personName = label(p.personName);
  let personRelation = label(p.personRelation);
  if (typeof p.statement !== 'string' || !Array.isArray(p.from) || p.from.length > MAX_UNDERSTANDING_FACT_SOURCES || p.from.some((h) => typeof h !== 'string') ||
      typeof p.span !== 'string' || !enumValue(p.owner, UNDERSTANDING_OWNERS) || !enumValue(p.ownerBasis, UNDERSTANDING_OWNER_BASES) ||
      !(p.evidence === null || typeof p.evidence === 'string') || personName === undefined || personRelation === undefined ||
      !enumValue(p.polarity, UNDERSTANDING_POLARITIES) || !enumValue(p.modality, UNDERSTANDING_MODALITIES_V3) ||
      !enumValue(p.temporal, UNDERSTANDING_TEMPORALS) || !enumValue(p.type, UNDERSTANDING_FACT_TYPES) ||
      !(p.slot === null || enumValue(p.slot, UNDERSTANDING_SLOTS)) || !enumValue(p.importance, UNDERSTANDING_IMPORTANCES) ||
      !(p.days === null || (typeof p.days === 'number' && Number.isInteger(p.days))) || !keys) {
    return { rejected: 'MALFORMED' };
  }
  if (p.modality !== 'STATED') return { rejected: 'NOT_A_STATEMENT' };
  if (p.owner === 'UNCLEAR') return { rejected: 'UNCERTAIN_OWNER' };
  if (p.ownerBasis === 'INFERRED') return { rejected: 'OWNER_INFERRED' };

  // The knowledge: what a Memory can hold (0173: 280 characters), never a secret. Its wording, its length and its
  // faithfulness are the model's: a short statement is knowledge like any other, and a long one is never cut here.
  const statement = trimSpan(p.statement);
  if (statement.length === 0 || [...statement].length > MAX_UNDERSTANDING_SPAN_CHARS - 1) return { rejected: 'TOO_SHORT_OR_LONG' };
  if (containsObviousSecret(statement)) return { rejected: 'SENSITIVE_DATA' };

  // The evidence: the Memory's source turn (the current message) and every other source the statement cites, each one
  // this request really held. The span is the model's pointer into the message; nothing is refused for its wording.
  const sources = citedSources(p.from as string[], context);
  if (!sources) return { rejected: 'EVIDENCE_UNKNOWN' };

  // Ownership. The user's own knowledge may name other people; a person label belongs to someone else's fact only. Who
  // the person is, is the model's reading, kept as given. With no label from the model, the cited known Memory's is used;
  // with none to use the knowledge is kept as someone else's with no label - a missing label is not doubt about whose
  // it is, and no person is invented or associated here.
  if (p.owner === 'OTHER' && personName === null && personRelation === null) {
    const person = citedPerson(p.evidence as string | null, p.from as string[], context);
    personName = person?.personName ?? null;
    personRelation = person?.personRelation ?? null;
  }

  // Time structure, brought to what the store holds without losing the knowledge: a state expires by itself only when it
  // is the user's own, the person said how long it lasts, and the store's horizon holds it (0173: fifteen days).
  // Anything else stays knowledge with no expiry - current, with its time in its own words - until the person says it ended.
  const days = typeof p.days === 'number' ? p.days : null;
  const temporary = !replacement && p.owner === 'SELF' && (p.temporal === 'TEMPORARY' || p.type === 'TEMPORARY_STATE') &&
    days !== null && days >= 1 && days <= MAX_TEMPORARY_STATE_DAYS;
  const temporal = temporary ? 'TEMPORARY' : p.temporal === 'TEMPORARY' ? 'CURRENT' : p.temporal;
  const type = temporary ? 'TEMPORARY_STATE' : p.type === 'TEMPORARY_STATE' ? 'PERSONAL_FACT' : p.type;

  const content = asSaid(statement);
  return {
    rank: IMPORTANCE_RANK[p.importance],
    kept: {
      memoryId: randomUUID(),
      type,
      content,
      importance: MEMORY_IMPORTANCE[type],
      expiresAt: temporary ? new Date(context.now.getTime() + (days as number) * 86_400_000).toISOString() : null,
      // Someone else's fact, a plan and a passing state carry no slot (0173).
      slot: p.owner === 'SELF' && temporal !== 'PLANNED' && !temporary ? p.slot : null,
      temporal,
      subject: p.owner,
      personName: p.owner === 'OTHER' ? personName : null,
      personRelation: p.owner === 'OTHER' ? personRelation : null,
      terms: memoryIndexTerms(content, keys),
      ...(sources.turnIds.length + sources.memoryIds.length > 0 ? { sources } : {}),
    },
  };
}

export interface SemanticCaptureResult {
  readonly items: readonly VerifiedUnderstandingItemV3[];
  readonly restated: readonly string[];
  readonly reaffirmed: readonly string[];
  readonly ended: readonly string[];
  readonly forget: readonly string[];
  readonly corrections: readonly VerifiedUnderstandingCorrection[];
  readonly audit: ReadonlyArray<{ readonly part: 'fact' | 'context' | 'command'; readonly index: number; readonly verdict: string }>;
}

/** The whole v3 answer: commands first (they claim their Memories), then facts, then living state. */
export function verifySemanticCapture(output: PersonalUnderstandingCaptureOutputV3, context: SemanticContext): SemanticCaptureResult {
  const audit: Array<{ part: 'fact' | 'context' | 'command'; index: number; verdict: string }> = [];
  const byHandle = new Map(context.known.map((item) => [item.handle, item]));
  const claimed = new Set<string>();
  const message = clean(context.message);
  const facts = Array.isArray(output.facts) ? output.facts : [];
  const commands = (Array.isArray(output.commands) ? output.commands : []).map((command, index) => ({ c: command as Partial<Record<string, unknown>>, index }));
  const known = (c: Partial<Record<string, unknown>>) => (typeof c.handle === 'string' && KNOWN_HANDLE.test(c.handle) ? byHandle.get(c.handle) : undefined);
  const wellFormed = ({ c, index }: { c: Partial<Record<string, unknown>>; index: number }): UnderstandingKnownItem | undefined => {
    const item = known(c);
    if (!enumValue(c.kind, UNDERSTANDING_COMMAND_KINDS) || typeof c.span !== 'string') { audit.push({ part: 'command', index, verdict: 'MALFORMED' }); return undefined; }
    if (!item) { audit.push({ part: 'command', index, verdict: 'UNKNOWN_HANDLE' }); return undefined; }
    if (claimed.has(item.memoryId)) { audit.push({ part: 'command', index, verdict: 'HANDLE_REUSED' }); return undefined; }
    return item;
  };

  // Forgets first: what the person asks to forget is decided before anything may rest on it. A forget cannot be undone,
  // so it is the one operation whose request must really be in the person's message, character for character.
  const forget: string[] = [];
  for (const entry of commands.filter(({ c }) => c.kind === 'FORGET' || !enumValue(c.kind, UNDERSTANDING_COMMAND_KINDS))) {
    const item = wellFormed(entry);
    if (!item) continue;
    const request = trimSpan(entry.c.span as string);
    if (request.length === 0 || !message.includes(request)) { audit.push({ part: 'command', index: entry.index, verdict: 'NOT_VERBATIM' }); continue; }
    if (forget.length >= MAX_UNDERSTANDING_FORGETS) { audit.push({ part: 'command', index: entry.index, verdict: 'OVER_BOUND' }); continue; }
    claimed.add(item.memoryId); forget.push(item.memoryId); audit.push({ part: 'command', index: entry.index, verdict: 'FORGET' });
  }
  /** Erasure: nothing new rests on a Memory this same message asks to forget. */
  const restsOnForgotten = (sources: UnderstandingEvidenceSources | undefined) => sources !== undefined && sources.memoryIds.some((id) => forget.includes(id));

  // Corrections. How the person worded the correction is the model's reading: nothing is refused for its wording.
  const corrections: Array<VerifiedUnderstandingCorrection & { alsoTargetMemoryIds: string[] }> = [];
  // The knowledge each applied correction wrote, by its normalised words: the same replacement is written ONCE.
  const corrected = new Map<string, number>();
  const superseded: string[] = [];
  let furtherTargets = 0;
  for (const { c, index } of commands.filter((entry) => entry.c.kind === 'CORRECT')) {
    const item = wellFormed({ c, index });
    if (!item) continue;
    if (item.subject === 'UNATTRIBUTED') { audit.push({ part: 'command', index, verdict: 'OVER_BOUND' }); continue; }
    const replacement = c.replacement as UnderstandingFactProposalV3 | null;
    if (!replacement || typeof replacement !== 'object') { audit.push({ part: 'command', index, verdict: 'REPLACEMENT_REJECTED' }); continue; }
    // The corrected fact keeps its owner: a correction never moves a fact between the user and someone else.
    const inherited: UnderstandingFactProposalV3 = item.subject === 'OTHER' && replacement.owner === 'OTHER' && replacement.personName == null && replacement.personRelation == null
      ? { ...replacement, personName: item.personName, personRelation: item.personRelation, ownerBasis: 'KNOWN_MEMORY', evidence: item.handle }
      : replacement;
    const verdict = verifyFactV3(inherited, context, true);
    if ('rejected' in verdict || verdict.kept.subject !== item.subject) {
      audit.push({ part: 'command', index, verdict: `REPLACEMENT_REJECTED:${'rejected' in verdict ? verdict.rejected : 'OWNER'}` });
      continue;
    }
    if (restsOnForgotten(verdict.kept.sources)) { audit.push({ part: 'command', index, verdict: 'REPLACEMENT_REJECTED:SOURCE_FORGOTTEN' }); continue; }
    const replacementKey = normalizeMemoryContent(verdict.kept.content);
    if (replacementKey === normalizeMemoryContent(item.content)) { audit.push({ part: 'command', index, verdict: 'NO_CHANGE' }); continue; }
    // One correction of several records of the same mistake (0290, many-to-one): the right knowledge is written ONCE, by
    // the first of them, and replaces every one of them. A further record is retired as CORRECTED - never left standing
    // as true now, and never kept as valid history of something that was never true. It is also sent as an ending: that
    // is the database's own validation of the target (the capture command's source-order rule), and what remains of the
    // operation if the database does not accept the target for replacement.
    const first = corrected.get(replacementKey);
    if (first !== undefined) {
      if (furtherTargets >= MAX_UNDERSTANDING_CORRECTION_TARGETS) { audit.push({ part: 'command', index, verdict: 'OVER_BOUND' }); continue; }
      furtherTargets += 1;
      claimed.add(item.memoryId);
      corrections[first].alsoTargetMemoryIds.push(item.memoryId);
      if (!item.ended) superseded.push(item.memoryId);
      audit.push({ part: 'command', index, verdict: 'CORRECT_SAME_REPLACEMENT' });
      continue;
    }
    if (corrections.length >= MAX_UNDERSTANDING_CORRECTIONS) { audit.push({ part: 'command', index, verdict: 'OVER_BOUND' }); continue; }
    claimed.add(item.memoryId);
    corrected.set(replacementKey, corrections.length);
    // CTKL-01 Task 6 D-2 (candidate, 0228): a replacement that names the person itself carries that label; an inherited
    // one (the replacement named nobody) carries none, so the database decides from the old.
    const named = item.subject === 'OTHER' && inherited === replacement;
    corrections.push({ targetMemoryId: item.memoryId, memoryId: verdict.kept.memoryId, type: verdict.kept.type, content: verdict.kept.content,
      importance: verdict.kept.importance, slot: verdict.kept.slot, temporal: verdict.kept.temporal, terms: verdict.kept.terms,
      personName: named ? verdict.kept.personName : null, personRelation: named ? verdict.kept.personRelation : null,
      alsoTargetMemoryIds: [], ...(verdict.kept.sources ? { sources: verdict.kept.sources } : {}) });
    audit.push({ part: 'command', index, verdict: 'CORRECT' });
  }

  // Facts.
  const accepted: Array<{ kept: VerifiedUnderstandingItemV3; rank: number; index: number }> = [];
  const restated: string[] = [];
  const seen = new Set<string>();
  facts.forEach((fact, index) => {
    const verdict = verifyFactV3(fact, context);
    if ('rejected' in verdict) { audit.push({ part: 'fact', index, verdict: verdict.rejected }); return; }
    if (restsOnForgotten(verdict.kept.sources)) { audit.push({ part: 'fact', index, verdict: 'SOURCE_FORGOTTEN' }); return; }
    const key = normalizeMemoryContent(verdict.kept.content);
    if (seen.has(key) || corrected.has(key)) { audit.push({ part: 'fact', index, verdict: 'DUPLICATE' }); return; }
    if (screenMemoryCapture(verdict.kept, context.current) === 'EXACT_NORMALIZED_DUPLICATE') {
      const same = context.current.find((m) => typeof m.id === 'string' && m.subject === verdict.kept.subject &&
        screenMemoryCapture(verdict.kept, [m]) === 'EXACT_NORMALIZED_DUPLICATE');
      if (same?.id && !claimed.has(same.id) && !restated.includes(same.id)) restated.push(same.id);
      audit.push({ part: 'fact', index, verdict: 'DUPLICATE' });
      return;
    }
    seen.add(key);
    accepted.push({ ...verdict, index });
  });
  // Importance decides what fits the declared bound (stable within a rank). The model is told the bound and joins what
  // belongs together; a fact that still does not fit is counted (OVER_BOUND), never dropped unseen.
  const ordered = [...accepted].sort((x, y) => x.rank - y.rank || x.index - y.index);
  const items: VerifiedUnderstandingItemV3[] = [];
  for (const a of ordered) {
    if (items.length >= MAX_UNDERSTANDING_FACTS_V3) { audit.push({ part: 'fact', index: a.index, verdict: 'OVER_BOUND' }); continue; }
    items.push(a.kept);
    audit.push({ part: 'fact', index: a.index, verdict: 'KEPT' });
  }

  // Living state. That the message speaks about the item, and what it says of it, is the model's reading.
  const reaffirmed: string[] = [];
  const ended: string[] = superseded.slice(0, MAX_UNDERSTANDING_LIVING_UPDATES);
  const contextProposals = Array.isArray(output.context) ? output.context : [];
  const counts = new Map<string, number>();
  for (const c of contextProposals) { const h = (c as { handle?: unknown })?.handle; if (typeof h === 'string') counts.set(h, (counts.get(h) ?? 0) + 1); }
  contextProposals.forEach((proposal, index) => {
    const c = proposal as Partial<Record<string, unknown>>;
    const item = known(c);
    if (!enumValue(c.status, UNDERSTANDING_CONTEXT_STATUSES_V3) || typeof c.span !== 'string') { audit.push({ part: 'context', index, verdict: 'MALFORMED' }); return; }
    if (!item) { audit.push({ part: 'context', index, verdict: 'UNKNOWN_HANDLE' }); return; }
    if (counts.get(c.handle as string) !== 1 || claimed.has(item.memoryId)) { audit.push({ part: 'context', index, verdict: 'HANDLE_REUSED' }); return; }
    if (item.subject === 'UNATTRIBUTED') { audit.push({ part: 'context', index, verdict: 'UNCERTAIN_OWNER' }); return; }
    if (c.status === 'PAUSED' || c.status === 'ENDING_PLANNED') { audit.push({ part: 'context', index, verdict: `NO_CHANGE:${c.status}` }); return; }
    if (c.status === 'ENDED' && item.ended) { audit.push({ part: 'context', index, verdict: 'NO_CHANGE:ALREADY_ENDED' }); return; }
    if (reaffirmed.length + ended.length >= MAX_UNDERSTANDING_LIVING_UPDATES) { audit.push({ part: 'context', index, verdict: 'OVER_BOUND' }); return; }
    claimed.add(item.memoryId);
    (c.status === 'ENDED' ? ended : reaffirmed).push(item.memoryId);
    audit.push({ part: 'context', index, verdict: c.status as string });
  });

  // Stay inside the DB bound for living updates together with restatements.
  const room = MAX_UNDERSTANDING_LIVING_UPDATES - ended.length;
  const reaffirmedAll = [...new Set([...reaffirmed, ...restated.filter((id) => !claimed.has(id))])].slice(0, room);
  return { items, restated, reaffirmed: reaffirmedAll, ended, forget, corrections, audit };
}
