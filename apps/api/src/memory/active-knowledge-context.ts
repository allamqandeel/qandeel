// ISR-01 ARC 2 / Stage 4, Step 3: the Active Knowledge Context of the reply.
//
// WHAT IT IS. While a person is talking (a conversation or a call), the parts of their life it has touched stay "in play":
// the context keys this turn's own retrieval hit, the keys the turn's words name, and the keys of the last few turns.
// For the keys in play the reply is given their whole bundle (not four recalled lines), beside the Personal Picture and
// the matters the person left open.
//
// KEYED BY THE PERSON, not by the conversation's id: the foreground gatherer still makes exactly one Memory read and
// carries no conversation id here (its one authorized change, PO 2026-12-22 D2, is the turn's shared query - below). A person idle for `sessionTtlMs` starts
// again from nothing, which is what bounds one stretch of talking; two conversations of one person at the same time would
// share key NAMES only (the same person's, and every item is still read through the fence).
//
// WHAT IS RETAINED, AND WHAT IS NOT (DEC-11, cognition/in-process-cache.census.spec.ts). The process keeps ONLY which
// keys are in play and the knowledge version it last saw. It keeps NO Memory, NO Reading and NO Picture sentence: every
// item sent to the provider is read from the database on the turn that sends it, by ONE fenced read
// (0289 server_active_knowledge_v1: consent, bars, deletion, expiry, the Picture's validity), so a FORGET, a correction, a
// withdrawal or a new fact is exact on the very next turn, on every API instance, with no purge signal needed for
// correctness. The purge registered below only drops the key names at once.
//
// WHAT THE REPLY IS GIVEN (PO 2026-12-22, D1 / D2 / D3).
//   D1  The Personal Picture REPLACES the standing projection for what it was formed from: a standing fact is sent as a
//       fact only while no served sentence rests on it. A person with no valid sentence yet is served the standing facts
//       exactly as before, so nothing known is lost while the Picture is young, and nothing is sent twice.
//   D2  This turn's Memories come from the ONE unified search (words, meaning, structure), served directly: found is
//       enough - no key, no settled episode is needed, so what was formed a moment ago in this conversation is reachable.
//   D3  The items are EMITTED slow-changing first (Picture, standing facts oldest first, open matters, bundles in the order
//       their keys came into play) and this turn's own finds last, so consecutive turns share the longest prefix a
//       provider may serve from its cache. Nothing depends on a cache hit.
//
// KNOWLEDGE INTEGRITY DIRECTIVE (PO 2026-12-22, §9; measured on the three-way run, where the Stage 4 side sent the same
// knowledge as a sentence AND as its Memories, and whole bundles of ended knowledge nobody asked about):
//   S1  A Memory a SERVED sentence rests on and carries word for word is not sent again by any path. The sentence is the
//       derived form of that same knowledge; sending both adds bytes and nothing else. A sentence that does not carry a
//       Memory's detail withholds nothing (amendment 3B, unchanged).
//   S2  A bundle is the CURRENT knowledge of a key in play. Knowledge that ended is history: it reaches the reply when this
//       turn's own search finds it (D2) or its words recall it, never merely because its key is in play.
// Neither reads meaning, matches a keyword list or calls anything: S1 is identity plus 3B's own containment, S2 is the
// lifecycle state the model itself gave the Memory.
//
// RETAINED IS NOT TRANSMITTED. What is sent each turn is bounded by the ONE existing MEMORY slice (MEMORY_BUDGET_BYTES),
// whatever the conversation's length: a key that falls out of play stops being sent.
//
// FAIL-CLOSED. If the read fails, times out or answers anything unexpected, nothing of the organization is sent, the
// session's keys are dropped and the caller serves only what this turn's own fenced reads established. Nothing cached
// can be sent, because nothing is cached.
//
// SWITCHES. Inert unless the deployment turns it on (ISR_ACTIVE_KNOWLEDGE=on) AND the person's PICTURE responsibility is
// ACTIVE (decided by the database inside the read). Otherwise the reply's memory context is exactly as before.
//
// Nothing here logs. No model call is made here.
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { personCachePurge } from '../cognition/person-cache-purge';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { MEMORY_BUDGET_BYTES } from '../intelligence-runtime/integrated-context-budget-contract';
import {
  MEMORY_ACTIVE_KNOWLEDGE_GUIDANCE, memoryContextFixedBytes, memoryContextItemBytes, renderMemoryContextGuidance, type ModelRouterMemoryContext,
} from '../model-router/model-router.types';
import type { MemoryRecord, PersonalKnowledgeSource, SemanticMemoryCandidate } from './memory.types';
import { lightArabicStem, normalizeArabicComparison } from './arabic-text';
import { isHistoricalKnowledge, personOf, projectPersonalKnowledge, type KnowledgeUnit } from './personal-knowledge.projection';

export const ACTIVE_KNOWLEDGE_POLICY = Object.freeze({
  /** People whose keys one process keeps; the least recently used goes first. */
  maxSessions: 512,
  /** A person idle this long starts again from nothing. */
  sessionTtlMs: 30 * 60_000,
  /** How many of the latest turns keep a key in play. */
  recencyTurns: 3,
  /** The keys asked for from earlier turns (0289 admits 16). */
  maxWantedKeys: 16,
  /** The read's own bound, inside the gatherer's shared deadline. */
  readTimeoutMs: 1_500,
  /** Shares of the MEMORY slice's free bytes. The Picture and the standing picture together never pass `pictureLimit`. */
  pictureShare: 0.25,
  pictureLimit: 0.6,
  pendingShare: 0.12,
  /** Kept for what this turn's own retrieval recalled, whatever the bundles would take. */
  recalledReserve: 0.15,
  /** D2: how many Memories found by the turn's unified search are asked for as items (0289 admits 16). */
  maxDirectHits: 16,
});

export function activeKnowledgeEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  return environment.ISR_ACTIVE_KNOWLEDGE === 'on';
}

export interface ActiveKnowledgeItem {
  readonly id: string; readonly type: string; readonly content: string; readonly source: string; readonly subject: string | null;
  readonly temporal: string | null; readonly ended: boolean; readonly pending: string | null; readonly lastStatedAt: string;
  readonly personName: string | null; readonly personRelation: string | null;
}
export interface ActiveKnowledgeRead {
  readonly version: string;
  readonly changed: boolean;
  /** `rests`: the Memories the sentence was formed from - what it stands in for in the standing knowledge (D1). */
  readonly picture: ReadonlyArray<{ readonly id: string; readonly sentence: string; readonly rests: readonly string[] }>;
  readonly pending: readonly ActiveKnowledgeItem[];
  /** D2: the Memories this turn's unified search found, as the database serves them now (its fences), in the search's order. */
  readonly direct: readonly ActiveKnowledgeItem[];
  readonly inPlay: readonly string[];
  readonly bundles: ReadonlyArray<{ readonly key: string; readonly items: readonly ActiveKnowledgeItem[] }>;
}
/** What one turn may transmit of the organization: all of it read on this turn. */
export interface ActiveKnowledgeTurn {
  readonly picture: ActiveKnowledgeRead['picture'];
  readonly pending: readonly ActiveKnowledgeItem[];
  readonly direct: readonly ActiveKnowledgeItem[];
  /** The bundles in play, in the order their keys first came into play in this conversation (a stable order). */
  readonly bundles: ActiveKnowledgeRead['bundles'];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;
const nullableText = (value: unknown): value is string | null => value === null || typeof value === 'string';

function item(row: unknown): ActiveKnowledgeItem | null {
  if (typeof row !== 'object' || row === null) return null;
  const r = row as Record<string, unknown>;
  if (!text(r.id, 36) || !UUID.test(r.id) || !text(r.type, 64) || !text(r.content, 8_000) || !text(r.source, 64) || !nullableText(r.subject) ||
      !nullableText(r.temporal) || typeof r.ended !== 'boolean' || !nullableText(r.pending) || !text(r.lastStatedAt, 64) ||
      !nullableText(r.personName) || !nullableText(r.personRelation)) return null;
  return { id: r.id, type: r.type, content: r.content, source: r.source, subject: r.subject, temporal: r.temporal, ended: r.ended, pending: r.pending,
    lastStatedAt: r.lastStatedAt, personName: r.personName, personRelation: r.personRelation };
}

/** Shape only. 'OFF' is the database saying this person is not served the organization; null is anything unexpected. */
export function parseActiveKnowledge(raw: unknown): ActiveKnowledgeRead | 'OFF' | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.state === 'INACTIVE' || r.state === 'UNUSABLE') return 'OFF';
  if (r.state !== 'ACTIVE' || !text(r.version, 64) || typeof r.changed !== 'boolean' || !Array.isArray(r.picture) || !Array.isArray(r.pending) ||
      !Array.isArray(r.direct) || !Array.isArray(r.inPlay) || !Array.isArray(r.bundles)) return null;
  const picture: Array<{ id: string; sentence: string; rests: string[] }> = [];
  for (const row of r.picture) {
    const s = row as { id?: unknown; sentence?: unknown; rests?: unknown };
    if (typeof s !== 'object' || s === null || !text(s.id, 36) || !UUID.test(s.id) || !text(s.sentence, 2_000) ||
        !Array.isArray(s.rests) || s.rests.length > 8 || !s.rests.every((id) => typeof id === 'string' && UUID.test(id))) return null;
    picture.push({ id: s.id, sentence: s.sentence, rests: s.rests as string[] });
  }
  const pending = r.pending.map(item);
  const direct = r.direct.map(item);
  if (pending.some((entry) => entry === null) || direct.some((entry) => entry === null) || direct.length > ACTIVE_KNOWLEDGE_POLICY.maxDirectHits ||
      !r.inPlay.every((key) => text(key, 60))) return null;
  const bundles: Array<{ key: string; items: ActiveKnowledgeItem[] }> = [];
  for (const row of r.bundles) {
    const b = row as { key?: unknown; items?: unknown };
    if (typeof b !== 'object' || b === null || !text(b.key, 60) || !Array.isArray(b.items)) return null;
    const items = b.items.map(item);
    if (items.some((entry) => entry === null)) return null;
    bundles.push({ key: b.key, items: items as ActiveKnowledgeItem[] });
  }
  return { version: r.version, changed: r.changed, picture, pending: pending as ActiveKnowledgeItem[], direct: direct as ActiveKnowledgeItem[],
    inPlay: r.inPlay as string[], bundles };
}

/** What is kept of a person between turns: key NAMES and a version. No item, no sentence. */
interface Kept { order: string[]; window: string[][]; version: string; touchedAt: number }

@Injectable()
export class ActiveKnowledgeContextService implements OnModuleDestroy {
  private readonly kept = new Map<string, Kept>();
  private readonly unregisterPurge: () => void;

  constructor(private readonly serviceApi: SupabaseServiceRoleApiService) {
    // The person's command (pause, withdraw, FORGET, correction, deletion) drops their key names at once.
    this.unregisterPurge = personCachePurge.register((userId) => this.purgePerson(userId));
  }

  onModuleDestroy(): void {
    this.unregisterPurge();
    this.kept.clear();
  }

  purgePerson(userId: string): void {
    this.kept.delete(userId);
  }

  get size(): number { return this.kept.size; }

  /**
   * One turn. `hits` are the Memories this turn's own (already fenced) retrieval found; `terms` its normalised words;
   * `meaning` (D2) the ids the turn's unified search found - words, meaning and structure - which the database returns
   * as items only where it may serve them now (so a Memory formed a moment ago in this very conversation is served as
   * soon as it is found, with no key and no settled episode behind it).
   * Returns what may be transmitted of the organization, or null: not switched on, not ACTIVE for the person, or the
   * read could not establish it (then the person's keys are dropped too). Never throws.
   */
  async turn(userId: string, hits: readonly string[], terms: readonly string[], meaning: readonly string[] = [], now: number = Date.now()): Promise<ActiveKnowledgeTurn | null> {
    if (!activeKnowledgeEnabled()) return null;
    const held = this.kept.get(userId);
    const kept = held && now - held.touchedAt <= ACTIVE_KNOWLEDGE_POLICY.sessionTtlMs ? held : undefined;
    if (held && !kept) this.kept.delete(userId);
    const wanted = [...new Set((kept?.window ?? []).flat())].slice(-ACTIVE_KNOWLEDGE_POLICY.maxWantedKeys);
    const direct = [...new Set(meaning)].filter((id) => UUID.test(id)).slice(0, ACTIVE_KNOWLEDGE_POLICY.maxDirectHits);
    let read: ActiveKnowledgeRead | 'OFF' | null;
    try {
      read = parseActiveKnowledge(await this.serviceApi.rpc<unknown>('server_active_knowledge_v1', {
        p_user_id: userId, p_hit_memory_ids: [...new Set([...direct, ...hits])].filter((id) => UUID.test(id)).slice(0, 64), p_terms: [...new Set(terms)].slice(0, 64),
        p_direct_ids: direct,
        // Nothing is retained, so nothing is "already loaded": every bundle in play is read afresh on every turn.
        p_retained_ids: [], p_loaded_keys: [], p_wanted_keys: wanted, p_known_version: kept?.version ?? null,
      }, { timeoutMs: ACTIVE_KNOWLEDGE_POLICY.readTimeoutMs }));
    } catch {
      read = null;
    }
    if (read === null || read === 'OFF') {
      this.kept.delete(userId);
      return null;
    }
    const inPlay = new Set(read.inPlay);
    const order = [...(kept?.order ?? []).filter((key) => inPlay.has(key)), ...read.inPlay.filter((key) => !(kept?.order ?? []).includes(key))];
    const window = [...(kept?.window ?? []), [...read.inPlay].slice(0, ACTIVE_KNOWLEDGE_POLICY.maxWantedKeys)].slice(-ACTIVE_KNOWLEDGE_POLICY.recencyTurns);
    this.kept.delete(userId);
    this.kept.set(userId, { order, window, version: read.version, touchedAt: now });
    while (this.kept.size > ACTIVE_KNOWLEDGE_POLICY.maxSessions) this.kept.delete(this.kept.keys().next().value as string);
    const byKey = new Map(read.bundles.map((bundle) => [bundle.key, bundle] as const));
    return { picture: read.picture, pending: read.pending, direct: read.direct,
      bundles: order.flatMap((key) => { const bundle = byKey.get(key); return bundle ? [bundle] : []; }) };
  }
}

const aboutOf = (subject: string | null): NonNullable<ModelRouterMemoryContext['about']> => (subject === 'SELF' ? 'USER' : subject === 'OTHER' ? 'SOMEONE_ELSE' : 'NOT_RECORDED');

function served(entry: ActiveKnowledgeItem, tier: 'CURRENT' | 'RECALLED'): ModelRouterMemoryContext {
  const person = personOf({ subject: entry.subject as PersonalKnowledgeSource['subject'], person_name: entry.personName, person_relation: entry.personRelation });
  const historical = isHistoricalKnowledge({ ended: entry.ended, temporal: entry.temporal, content: entry.content });
  const open = entry.pending === 'OPEN' && !historical;
  return {
    type: entry.type, content: entry.content, source: entry.source, about: aboutOf(entry.subject),
    ...(historical ? { standing: 'HISTORICAL' as const } : {}),
    tier,
    ...(tier === 'CURRENT' ? { stated: entry.lastStatedAt.slice(0, 10) } : {}),
    ...(person !== undefined ? { person } : {}),
    ...(open ? { awaitingOutcome: true as const } : {}),
  };
}

/**
 * The reply's memory context under the Active Knowledge Context, inside the ONE existing MEMORY slice.
 *
 * WHAT IS CHOSEN, in this order of claim on the bytes:
 *   1. the Personal Picture (derived sentences);
 *   2. the matters left open (so a matter that is also a standing fact reaches the reply as awaited, once);
 *   3. the standing facts (CORE / CURRENT) NOT replaced by a served sentence (D1): a fact every Memory of which a served
 *      sentence rests on, and every word of which those sentences carry, is not sent as a fact - the sentence stands in
 *      for it. A sentence that rests on a fact without carrying its detail (a name, a place, a number) does not withhold
 *      it (PO amendment 3B, 2026-12-22), and this turn's search still finds a withheld fact when it is relevant;
 *   4. the Memories this turn's unified search found (D2), in its rank order;
 *   5. the bundles of the keys in play: their current knowledge (S2: an ended Memory is not sent for its key alone);
 *   6. what the lexical paths recalled (the legacy selection, its caps unchanged), over what was not served above.
 * A unit is served whole or skipped. Nothing is served twice: not as two items, and not as a sentence and the Memory
 * it carries (S1). Every byte is measured as the provider guidance renders it.
 *
 * HOW IT IS EMITTED (D3): Picture, standing facts oldest first, open matters, bundles in the order their keys came into
 * play, then this turn's finds. What changes least comes first; a new fact is appended behind the older ones.
 */
export function composeActiveMemoryContext(
  turn: ActiveKnowledgeTurn,
  knowledge: ReadonlyArray<PersonalKnowledgeSource>,
  recalled: (exclude: ReadonlySet<string>, historical: ReadonlySet<string>, maxBytes: number) => ReadonlyArray<ModelRouterMemoryContext>,
): ReadonlyArray<ModelRouterMemoryContext> {
  const policy = ACTIVE_KNOWLEDGE_POLICY;
  const room = MEMORY_BUDGET_BYTES - memoryContextFixedBytes() - (Buffer.byteLength(MEMORY_ACTIVE_KNOWLEDGE_GUIDANCE, 'utf8') + 1);
  const servedIds = new Set<string>();
  let used = 0;
  const add = (into: ModelRouterMemoryContext[], items: readonly ModelRouterMemoryContext[], ids: readonly string[], limit: number): boolean => {
    const bytes = items.reduce((sum, entry) => sum + memoryContextItemBytes(entry), 0);
    if (items.length === 0 || used + bytes > limit) return false;
    into.push(...items);
    ids.forEach((id) => servedIds.add(id));
    used += bytes;
    return true;
  };

  const picture: ModelRouterMemoryContext[] = [];
  // D1: what the SERVED sentences rest on. Only a sentence that is actually sent stands in for anything.
  const restingOn = new Map<string, string[]>();
  for (const sentence of turn.picture) {
    if (add(picture, [{ type: 'PERSONAL_PICTURE', content: sentence.sentence, about: 'USER', tier: 'PICTURE' }], [], Math.floor(room * policy.pictureShare))) {
      sentence.rests.forEach((id) => restingOn.set(id, [...(restingOn.get(id) ?? []), sentence.sentence]));
    }
  }
  const replacedUnit = (unit: KnowledgeUnit) => unit.ids.every((id) => restingOn.has(id)) &&
    pictureCarries(unit.ids.flatMap((id) => restingOn.get(id) ?? []), unit.items.map((entry) => entry.content));
  // Open matters claim their bytes before the standing knowledge: a matter that is ALSO one of the person's core facts must
  // still reach the reply as awaited (served once), not as a plain fact with its open state dropped.
  const pending: ModelRouterMemoryContext[] = [];
  const pendingLimit = used + Math.floor(room * policy.pendingShare);
  for (const entry of turn.pending) add(pending, [served(entry, 'CURRENT')], [entry.id], pendingLimit);

  const projection = projectPersonalKnowledge(knowledge);
  const pictureLimit = Math.floor(room * policy.pictureLimit);
  const coreLimit = used + Math.floor((pictureLimit - used) * (2 / 3));
  const kept: KnowledgeUnit[] = [];
  const fill = (units: readonly KnowledgeUnit[], limit: number) => {
    for (const unit of units) {
      if (unit.ids.some((id) => servedIds.has(id)) || replacedUnit(unit)) continue;
      if (add([], unit.items, unit.ids, limit)) kept.push(unit);
    }
  };
  fill(projection.core, coreLimit);
  fill(projection.current, pictureLimit);
  fill(projection.core, pictureLimit);
  // D3: emitted oldest first (then by id), whatever order they were chosen in - a new fact lands behind the older ones.
  const formedAt = new Map(knowledge.map((row) => [row.id, row.created_at] as const));
  const age = (unit: KnowledgeUnit) => unit.ids.map((id) => formedAt.get(id) ?? '').sort()[0] ?? '';
  const standing = [...kept].sort((a, b) => age(a).localeCompare(age(b)) || a.ids[0].localeCompare(b.ids[0])).flatMap((unit) => unit.items);

  const bundleLimit = room - Math.floor(room * policy.recalledReserve);
  const past = (entry: ActiveKnowledgeItem) => isHistoricalKnowledge({ ended: entry.ended, temporal: entry.temporal });
  // S1: a served sentence that carries a Memory it rests on IS that Memory in the reply; it counts as served, once.
  const carried = (entry: ActiveKnowledgeItem) => {
    const sentences = restingOn.get(entry.id);
    if (sentences === undefined || !pictureCarries(sentences, [entry.content])) return false;
    servedIds.add(entry.id);
    return true;
  };
  // D2: this turn's own finds claim their bytes before the wider bundles, and are emitted after them.
  const direct: ModelRouterMemoryContext[] = [];
  for (const entry of turn.direct) if (!servedIds.has(entry.id) && !carried(entry)) add(direct, [served(entry, 'RECALLED')], [entry.id], bundleLimit);
  const bundles: ModelRouterMemoryContext[] = [];
  // S2: a key in play brings its current knowledge; what ended is served only where this turn found or recalls it.
  for (const bundle of turn.bundles) for (const entry of bundle.items) if (!servedIds.has(entry.id) && !past(entry) && !carried(entry)) add(bundles, [served(entry, 'RECALLED')], [entry.id], bundleLimit);

  const historical = new Set([...projection.historical, ...[...turn.direct, ...turn.bundles.flatMap((bundle) => bundle.items)].filter(past).map((entry) => entry.id)]);
  const context: ModelRouterMemoryContext[] = [...picture, ...standing, ...pending, ...bundles, ...direct, ...recalled(servedIds, historical, room - used)];
  // The exact bound above makes this unreachable; it is kept so the slice can never be exceeded whatever changes.
  while (context.length > 0 && Buffer.byteLength(renderMemoryContextGuidance(context), 'utf8') > MEMORY_BUDGET_BYTES) context.pop();
  return context;
}

const contentWords = (value: string): string[] =>
  normalizeArabicComparison(value).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 3).map(lightArabicStem);

/**
 * PO amendment 3B: a Picture sentence stands in for standing facts only when it CARRIES them - every word of three or more
 * letters of each fact (compared through the shared Arabic normaliser and light stem) is in the sentences resting on it.
 * A sentence that summarises a fact without its detail leaves the fact served. Lexical and conservative by design: it
 * errs toward serving the fact (some repetition) and never toward dropping a detail; it reads no meaning and calls nothing.
 */
export function pictureCarries(sentences: readonly string[], facts: readonly string[]): boolean {
  if (sentences.length === 0) return false;
  const said = new Set(sentences.flatMap(contentWords));
  return facts.every((fact) => contentWords(fact).every((word) => said.has(word)));
}

/** For callers that hold the recall sources: the ids this turn's own retrieval found. */
export function hitIds(recent: ReadonlyArray<MemoryRecord>, semantic: ReadonlyArray<SemanticMemoryCandidate>): string[] {
  return [...new Set([...semantic.map((row) => row.memory.id), ...recent.map((memory) => memory.id)])];
}
