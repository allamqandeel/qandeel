// ISR-01 ARC 2 / Stage 5 (contract sections 3.3 and 3.4): what the Personal reply is given of what ANDEEL holds about the
// person - one path for a text reply, a voice reply and a live call.
//
// TWO GROUPS.
//   aboutThisPerson  the standing picture: Luna's own Picture sentences and the Memories Luna itself judged CORE. Its size
//                    is a share of the knowledge budget, never a count, a type or a slot. Emitted oldest first, so it is the
//                    same text from one request to the next until the picture itself changes.
//   inPlay           what bears on this conversation now, in this order of claim on the budget: what this turn's search found
//                    (the nearest by meaning and words together first, 0296), the Memories the supplied understanding rests on, the Memories under the context keys
//                    this turn's meaning hit, then what the conversation still holds from its last turns.
// The search runs on every turn: no list of words decides whether the person's knowledge is looked for. An understanding and
// the Memories it rests on are different things and both are supplied; only the identical row arriving twice is sent once.
//
// WHAT IS HELD BETWEEN TURNS (DEC-11, cognition/in-process-cache.census.spec.ts). Per conversation: the names of the context
// keys in play, the ids of the items in play, the version each was seen at and the turn it was last hit. NO statement, NO
// sentence. Every item sent is read as current content by the turn's ONE fenced read (0292), so a forget, a correction, a
// withdrawal or an expiry is exact on the next turn on every API instance; the purge below only drops the names at once.
//
// WHAT "STILL IN PLAY" MEANS. An item or a key stays in play for `recencyTurns` turns after a turn of the person's own last hit it.
// Being still in play is not a hit: nothing renews itself. It leaves earlier when the database no longer serves it, or when
// the budget went to something that bears on the present turn.
//
// THE ONE RULE ABOUT CONTENT is K-11: two or more current facts in one single-valued slot are served together, each marked
// `unsettled`, or not at all. Everything else here is order and capacity. No similarity threshold is applied or invented.
//
// FAILURE. A read that did not answer (timeout, outage) supplies nothing and the outcome says so. A read that was REFUSED or
// answered with something malformed is not an outage: it is thrown, and the turn stops before any provider is called.
// Nothing here logs what it carries.
import { Inject, Injectable, Logger, type OnModuleDestroy, Optional } from '@nestjs/common';
import { personCachePurge } from '../cognition/person-cache-purge';
import { growth } from '../unified/growth-copy';
import { DataApiError } from '../conversation/supabase-data-api.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import type { ReadingQueryOutcome } from '../hypothesis/reading-query-embedding';
import { wordsBefore, type WordsBefore } from './words-before';
import { knowledgeLine } from '../model-router/personal-request';
import { INPUT_TOKEN_ESTIMATE_SCALE, inputTokenUnits } from '../model-router/input-token-estimate';
import type { KnowledgeKind, KnowledgeState, PersonalKnowledgeItem, PersonalReplyKnowledge, SuppliedHandle } from '../model-router/personal-reply-context.types';
import { MAX_RETRIEVAL_QUERY_TERMS, memoryQueryTerms } from './memory-retrieval-terms';

export const PERSONAL_REPLY_KNOWLEDGE_POLICY = Object.freeze({
  /** Conversations one process keeps the names of; the least recently used goes first. */
  maxConversations: 512,
  /** A conversation idle this long starts again with nothing in play. */
  idleMs: 30 * 60_000,
  /** For how many turns after its last hit an item or a key stays in play. */
  recencyTurns: 3,
  /** Technical bounds of the read (0292). */
  maxKeys: 16,
  maxRetained: 512,
  maxRetainedReadings: 128,
  /** The read's own bound; with the wait below it stays inside the request builder's own (5,000). */
  readTimeoutMs: 2_500,
  /** The longest the read waits for the turn's query vector; past it, the turn is searched by its words. */
  queryWaitMs: 2_000,
  /** The standing picture's share of the knowledge budget; what it leaves unused belongs to what is in play. */
  standingShare: 0.5,
  /**
   * Estimated tokens a turn's search may fill. What it found is never cut by this; when that takes less, the next nearest
   * Memories (0296) use the rest, so a message that shares no word with what matters still reaches it.
   */
  searchRoomTokens: 300,
});

export interface PersonalKnowledgeRequest {
  readonly userId: string;
  /** The conversation (the same id for its text, voice and call turns): what is in play is held for it. */
  readonly sessionId: string;
  readonly turnText: string;
  /** The turn's ONE query vector (UnifiedRetrievalService.queryFor), shared with every other search of the turn. */
  readonly query?: Promise<ReadingQueryOutcome | null> | null;
  /** The turn's one answer on whether analysed knowledge may reach the reply provider (replyKnowledgeGate). No: only what is
   *  not analysis-produced. No answer: no. */
  readonly covered: Promise<boolean>;
  /** Estimated tokens for the person's knowledge (Memories and Picture sentences), and for Readings. */
  readonly budgetTokens: number;
  readonly understandingBudgetTokens: number;
  /** The zone the days are read in (validated by the caller); UTC without one. */
  readonly timeZone?: string;
  readonly now?: number;
}

/** Items that are served together or not at all (one item, or the facts of one unsettled slot). */
export type KnowledgeUnit = readonly PersonalKnowledgeItem[];

export interface PersonalKnowledgeSupply {
  /** SUPPLIED: read (possibly nothing found). NOT_PERMITTED: the person's consent bars use. UNAVAILABLE: the read failed. */
  readonly outcome: 'SUPPLIED' | 'NOT_PERMITTED' | 'UNAVAILABLE';
  readonly knowledge: PersonalReplyKnowledge;
  /** Qualifying items the budget cut, in order, each unit whole. */
  readonly overflow: readonly KnowledgeUnit[];
  /** The handles of `knowledge`; those of an overflow unit come back from `borrow` when it was really sent. */
  readonly handles: readonly SuppliedHandle[];
  /** Handles that are sent together or not at all (the facts of one unsettled slot), wherever they are. */
  readonly together: ReadonlyArray<readonly string[]>;
  /** By handle: the digests of the messages an item says nothing beyond (never a text, never sent). */
  readonly saidIn: ReadonlyMap<string, readonly string[]>;
}

export type SupplyPath = 'STANDING' | 'FOUND' | 'NEAREST' | 'RELATIONSHIP' | 'CONTEXT_KEY' | 'OPENED';
export type SuppliedKind = 'MEMORY' | 'READING' | 'PICTURE';
/** Evaluation only (acceptance plan section 8): ids, codes and sizes of one turn's supply. Never a statement. */
export interface SupplyTrace {
  readonly event: 'SUPPLY' | 'BORROW';
  readonly userId: string;
  readonly sessionId: string;
  readonly turn: number;
  readonly outcome: PersonalKnowledgeSupply['outcome'];
  /** Retrieval: how it searched and what it found. */
  readonly search?: 'HYBRID' | 'WORDS';
  readonly found?: { readonly memories: readonly string[]; readonly readings: readonly string[] };
  /** The active context: how many items and keys the conversation holds after the turn, and what left it. */
  readonly inPlay?: { readonly items: number; readonly keys: number; readonly retired: readonly string[] };
  readonly available?: { readonly memories: readonly string[]; readonly readings: readonly string[] };
  readonly selected: ReadonlyArray<{
    readonly h: string; readonly kind: SuppliedKind; readonly id: string; readonly path: SupplyPath;
    /** Still in play from an earlier turn, not found by this turn's search. */
    readonly held: boolean;
    readonly change: 'NEW' | 'REUSED' | 'UPDATED';
    readonly bytes: number;
  }>;
  readonly excluded?: ReadonlyArray<{ readonly kind: 'MEMORY' | 'READING'; readonly id: string; readonly reason: string }>;
  readonly bytes: { readonly standing: number; readonly inPlay: number };
}
export interface PersonalSupplyTraceSink { record(trace: SupplyTrace): void }
/** Bound by the evaluation harness alone. No module of the product provides it: without it no trace is made. */
export const PERSONAL_SUPPLY_TRACE_SINK = Symbol('PERSONAL_SUPPLY_TRACE_SINK');

// ------------------------------------------------------------------------------------------------- the read, shape-checked
export interface MemoryRow {
  readonly id: string; readonly v: string; readonly content: string; readonly source: string; readonly subject: string | null; readonly temporal: string | null;
  readonly ended: boolean; readonly setAside: boolean; readonly awaited: boolean; readonly lastStatedAt: string | null; readonly createdAt: string; readonly expiresAt: string | null;
  readonly personName: string | null; readonly personRelation: string | null; readonly confirmed: boolean; readonly mates: readonly string[]; readonly saidIn: readonly string[] | null;
  /** 0311: when they first told of it, when ANDEEL learned it was over, whether its expected time went by, the words it took the place of. */
  readonly firstSaidAt?: string | null; readonly endedAt?: string | null; readonly passed?: boolean; readonly before?: WordsBefore | null;
}
export interface ReadingRow {
  readonly id: string; readonly v: string; readonly statement: string; readonly formedAt: string; readonly opened: boolean; readonly contested: boolean; readonly basisChanged: boolean; readonly rests: readonly string[];
  /** 0314: Luna's own judgement of how it stands. */
  readonly standing: string | null;
}
interface PictureRow { readonly id: string; readonly sentence: string; readonly formedAt: string; readonly rests: readonly string[] }
interface KnowledgeRead {
  readonly organized: boolean; readonly search: 'HYBRID' | 'WORDS'; readonly version: string;
  readonly picture: readonly PictureRow[]; readonly core: readonly string[]; readonly unjudged: readonly string[]; readonly found: readonly string[]; readonly nearest: readonly string[];
  readonly retained: readonly string[]; readonly replaced: ReadonlyArray<{ readonly from: string; readonly to: string }>;
  readonly readings: ReadonlyMap<string, ReadingRow>; readonly foundReadings: readonly string[];
  readonly keys: ReadonlyArray<{ readonly key: string; readonly hit: boolean }>; readonly bundles: ReadonlyMap<string, readonly string[]>;
  readonly items: ReadonlyMap<string, MemoryRow>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
export class MalformedRead extends Error {}
/** Refused (any 4xx but a timeout or a rate limit) or malformed: never softened into "no knowledge". */
export function isRefusedOrMalformed(error: unknown): boolean {
  return error instanceof MalformedRead
    || (error instanceof DataApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429);
}
export const must = <T>(ok: boolean, value: T): T => { if (!ok) throw new MalformedRead(); return value; };
export const record = (value: unknown): Record<string, unknown> => must(typeof value === 'object' && value !== null && !Array.isArray(value), value as Record<string, unknown>);
export const text = (value: unknown): string => must(typeof value === 'string' && value.length > 0, value as string);
const optionalText = (value: unknown): string | null => must(value === null || typeof value === 'string', value as string | null);
const flag = (value: unknown): boolean => must(typeof value === 'boolean', value as boolean);
const id = (value: unknown): string => must(typeof value === 'string' && UUID.test(value), value as string);
export const instant = (value: unknown): string => must(typeof value === 'string' && Number.isFinite(Date.parse(value)), value as string);
const optionalInstant = (value: unknown): string | null => (value === null || value === undefined ? null : instant(value));
export const list = <T>(value: unknown, each: (entry: unknown) => T): T[] => must(Array.isArray(value), value as unknown[]).map(each);

/** One Memory as the read serves it. */
export function parseMemoryRow(entry: unknown): MemoryRow {
  const m = record(entry);
  return {
    id: id(m.id), v: text(m.v), content: text(m.content), source: text(m.source), subject: optionalText(m.subject), temporal: optionalText(m.temporal),
    ended: flag(m.ended), setAside: flag(m.setAside), awaited: flag(m.awaited), lastStatedAt: optionalInstant(m.lastStatedAt), createdAt: instant(m.createdAt),
    expiresAt: m.expiresAt === null ? null : instant(m.expiresAt), personName: optionalText(m.personName), personRelation: optionalText(m.personRelation),
    confirmed: flag(m.confirmed), mates: list(m.mates, id), saidIn: m.saidIn === null ? null : list(m.saidIn, text),
    firstSaidAt: optionalInstant(m.firstSaidAt), endedAt: optionalInstant(m.endedAt), passed: m.passed === true, before: wordsBefore(m.before),
  };
}
export function parseReadingRow(entry: unknown, rest: (entry: unknown) => string): ReadingRow {
  const h = record(entry);
  return { id: id(h.id), v: text(h.v), statement: text(h.statement), formedAt: instant(h.formedAt), opened: flag(h.opened), contested: flag(h.contested), basisChanged: flag(h.basisChanged), standing: typeof h.standing === 'string' ? h.standing : null, rests: list(h.rests, rest) };
}

function parseRead(raw: unknown): KnowledgeRead | 'UNUSABLE' {
  const r = record(raw);
  if (r.state === 'UNUSABLE') return 'UNUSABLE';
  must(r.state === 'ANSWERED' && (r.search === 'HYBRID' || r.search === 'WORDS'), r);
  const items = new Map(list(r.items, (entry): [string, MemoryRow] => { const row = parseMemoryRow(entry); return [row.id, row]; }));
  // Every Memory the read names must have come with its content: a name alone is never served.
  const known = (entry: unknown): string => { const memory = id(entry); return must(items.has(memory), memory); };
  for (const item of items.values()) item.mates.forEach(known);
  const readings = new Map(list(r.readings, (entry): [string, ReadingRow] => { const row = parseReadingRow(entry, known); return [row.id, row]; }));
  return {
    organized: flag(r.organized), search: r.search as 'HYBRID' | 'WORDS', version: text(r.version),
    picture: list(r.picture, (entry) => { const p = record(entry); return { id: id(p.id), sentence: text(p.sentence), formedAt: instant(p.formedAt), rests: list(p.rests, id) }; }),
    core: list(r.core, known), unjudged: list(r.unjudged, known), found: list(r.found, known), nearest: list(r.nearest, known), retained: list(r.retained, known),
    replaced: list(r.replaced, (entry) => { const x = record(entry); return { from: id(x.from), to: known(x.to) }; }),
    readings, foundReadings: list(r.foundReadings, (entry) => { const reading = id(entry); return must(readings.has(reading), reading); }),
    keys: list(r.keys, (entry) => { const k = record(entry); return { key: text(k.key), hit: flag(k.hit) }; }),
    bundles: new Map(list(r.bundles, (entry): [string, string[]] => { const b = record(entry); return [text(b.key), list(b.ids, known)]; })),
    items,
  };
}

// -------------------------------------------------------------------------------------------------- what is held between turns
interface HeldItem { readonly kind: 'MEMORY' | 'READING'; readonly v: string; readonly hitAt: number; readonly path: SupplyPath }
interface HeldKey { readonly hitAt: number; readonly ids: readonly string[] }
/** Names, ids, versions and turn numbers of one conversation. No statement, no sentence. */
interface Held { turn: number; version: string | null; items: Map<string, HeldItem>; keys: Map<string, HeldKey>; loaded: Set<string>; last: Map<string, string>; touchedAt: number }

interface Candidate { readonly kind: SuppliedKind; readonly ids: readonly string[]; readonly path: SupplyPath; readonly stage: number; readonly held: boolean; readonly hitAt: number }
interface Admitted { readonly item: PersonalKnowledgeItem; readonly handle: SuppliedHandle; readonly kind: SuppliedKind; readonly id: string; readonly v: string; readonly path: SupplyPath; readonly held: boolean; readonly hitAt: number }
/** What `borrow` needs of the supply it extends: kept beside the supply object, never inside it. */
interface SupplyContext { readonly userId: string; readonly sessionId: string; readonly held: Held; readonly turn: number; readonly previous: ReadonlyMap<string, string>; readonly overflow: ReadonlyArray<readonly Admitted[]> }

/** The estimated tokens of one item as a line of its block, as it is sent. */
export function knowledgeItemUnits(item: PersonalKnowledgeItem): number {
  return inputTokenUnits(`${knowledgeLine(item)}\n`);
}
const itemBytes = (item: PersonalKnowledgeItem): number => Buffer.byteLength(knowledgeLine(item), 'utf8') + 1;
/** An item is measured with the longest handle it can get, so what it costs never depends on where it lands. */
const LONGEST_HANDLE = 'm999';

@Injectable()
export class PersonalReplyKnowledgeService implements OnModuleDestroy {
  private readonly logger = new Logger('PersonalReplyKnowledge');
  private readonly kept = new Map<string, Held>();
  private readonly contexts = new WeakMap<PersonalKnowledgeSupply, SupplyContext>();
  private readonly unregisterPurge: () => void;

  constructor(
    private readonly serviceApi: SupabaseServiceRoleApiService,
    @Optional() @Inject(PERSONAL_SUPPLY_TRACE_SINK) private readonly trace?: PersonalSupplyTraceSink,
  ) {
    // The person's command (pause, withdraw, forget, correction, deletion) drops the names held for them at once.
    this.unregisterPurge = personCachePurge.register((userId) => this.purgePerson(userId));
  }

  onModuleDestroy(): void {
    this.unregisterPurge();
    this.kept.clear();
  }

  purgePerson(userId: string): void {
    for (const key of [...this.kept.keys()]) if (key.startsWith(`${userId}:`)) this.kept.delete(key);
  }

  get size(): number { return this.kept.size; }

  /** One turn's knowledge. Never throws. */
  async supply(request: PersonalKnowledgeRequest): Promise<PersonalKnowledgeSupply> {
    const now = request.now ?? Date.now();
    const covered = await request.covered.then((value) => value === true, () => false);
    const query = covered ? await bounded(request.query, PERSONAL_REPLY_KNOWLEDGE_POLICY.queryWaitMs) : null;
    const held = this.heldFor(request, now);
    const turn = held.turn + 1;
    const policy = PERSONAL_REPLY_KNOWLEDGE_POLICY;
    const inWindow = (hitAt: number) => turn - hitAt <= policy.recencyTurns;
    const recent = <T extends { readonly hitAt: number }>(entries: Iterable<[string, T]>) =>
      [...entries].filter(([, entry]) => inWindow(entry.hitAt)).sort((a, b) => b[1].hitAt - a[1].hitAt);
    const heldItems = recent(held.items);
    const wanted = recent(held.keys).slice(0, policy.maxKeys);
    let read: KnowledgeRead | 'UNUSABLE';
    try {
      read = parseRead(await this.serviceApi.rpc<unknown>('server_personal_reply_knowledge_v1', {
        p_user_id: request.userId, p_covered: covered, p_terms: memoryQueryTerms(request.turnText).slice(0, MAX_RETRIEVAL_QUERY_TERMS),
        p_query_embedding: query?.embedding ?? null, p_embedding_model: query?.model ?? null, p_dimensions: query?.dimensions ?? null,
        p_retained_ids: heldItems.filter(([, entry]) => entry.kind === 'MEMORY').map(([memory]) => memory).slice(0, policy.maxRetained),
        p_retained_reading_ids: heldItems.filter(([, entry]) => entry.kind === 'READING').map(([reading]) => reading).slice(0, policy.maxRetainedReadings),
        p_loaded_keys: wanted.filter(([key]) => held.loaded.has(key)).map(([key]) => key), p_wanted_keys: wanted.map(([key]) => key), p_known_version: held.version,
      }, { timeoutMs: policy.readTimeoutMs }));
    } catch (error) {
      if (isRefusedOrMalformed(error)) {
        void this.recordSearchFailure(request.userId, request.sessionId);
        throw error;
      }
      // Names only are held and each is judged again by the next read, so a failed read costs this turn, not the conversation.
      this.logger.warn('the reply is given no knowledge: the read did not answer');
      void this.recordSearchFailure(request.userId, request.sessionId);
      return this.nothing('UNAVAILABLE', request, turn);
    }
    if (read === 'UNUSABLE') {
      this.purgePerson(request.userId);
      return this.nothing('NOT_PERMITTED', request, turn);
    }
    if (read.search === 'HYBRID') void this.recordSearch(request.userId, request.sessionId, read.foundReadings);
    return this.compose(request, read, held, turn, new Map(heldItems), now);
  }

  /**
   * What the request's assembly admitted from the overflow into room another part left unused (CA-S5-07), by handle. It was
   * sent, so the conversation holds it. Nothing that did not already qualify can enter this way. Returns the handles added.
   */
  borrow(supply: PersonalKnowledgeSupply, admittedHandles: ReadonlySet<string>): readonly SuppliedHandle[] {
    const context = this.contexts.get(supply);
    if (!context) return [];
    const admitted = context.overflow.flat().filter((entry) => admittedHandles.has(entry.handle.h));
    if (admitted.length === 0) return [];
    for (const entry of admitted) this.hold(context.held, entry);
    this.emit({ event: 'BORROW', userId: context.userId, sessionId: context.sessionId, turn: context.turn, outcome: supply.outcome,
      selected: admitted.map((entry) => traced(entry, context.previous)), bytes: { standing: 0, inPlay: bytesOf(admitted) } });
    return admitted.map((entry) => entry.handle);
  }

  private compose(request: PersonalKnowledgeRequest, read: KnowledgeRead, held: Held, turn: number, heldItems: Map<string, HeldItem>, now: number): PersonalKnowledgeSupply {
    const dayOf = dayIn(request.timeZone);
    const budget = Math.max(0, Math.floor(request.budgetTokens)) * INPUT_TOKEN_ESTIMATE_SCALE;
    const replacedBy = new Map(read.replaced.map(({ from, to }) => [from, to] as const));
    // What a corrected item was held with now belongs to what replaced it.
    for (const [from, to] of replacedBy) {
      const before = heldItems.get(from);
      if (before && (heldItems.get(to)?.hitAt ?? -1) < before.hitAt) heldItems.set(to, before);
    }

    // ---- the standing picture -------------------------------------------------------------------------------------------
    const rowItem = (row: MemoryRow, h: string): PersonalKnowledgeItem => memoryItem(row, h, dayOf);
    const unitOf = (memory: string): string[] => [memory, ...(read.items.get(memory) as MemoryRow).mates];
    const unitCost = (ids: readonly string[]) => ids.reduce((sum, memory) => sum + knowledgeItemUnits(rowItem(read.items.get(memory) as MemoryRow, LONGEST_HANDLE)), 0);
    const standingLimit = Math.floor(budget * PERSONAL_REPLY_KNOWLEDGE_POLICY.standingShare);
    let used = 0;
    const sentences: PictureRow[] = [];
    for (const row of read.picture) {
      const cost = knowledgeItemUnits(pictureItem(row, LONGEST_HANDLE, row.rests.map(() => LONGEST_HANDLE), dayOf));
      if (used + cost > standingLimit) continue;
      sentences.push(row);
      used += cost;
    }
    const standing = new Set<string>();
    for (const memory of [...read.core, ...read.unjudged]) {
      const unit = unitOf(memory).filter((member) => !standing.has(member));
      if (standing.has(memory)) continue;
      const cost = unitCost(unit);
      if (used + cost > standingLimit) continue;
      unit.forEach((member) => standing.add(member));
      used += cost;
    }
    const counters = { m: 0, u: 0 };
    const handleOf = new Map<string, string>();
    const nextHandle = (kind: 'm' | 'u') => { counters[kind] += 1; return `${kind}${counters[kind]}`; };
    const oldest = (a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id);
    const standingRows = [...standing].map((memory) => read.items.get(memory) as MemoryRow).sort(oldest);
    const standingMemories = standingRows.map((row): Admitted => {
      const h = nextHandle(memoryLetter(row));
      handleOf.set(row.id, h);
      return { item: rowItem(row, h), handle: { h, memoryId: row.id }, kind: 'MEMORY', id: row.id, v: row.v, path: 'STANDING', held: false, hitAt: turn };
    });
    // A sentence names only what stands beside it: naming what is in play would change this block with every turn.
    const standingSentences = sentences.map((row): Admitted => {
      const h = nextHandle('u');
      return { item: pictureItem(row, h, row.rests.flatMap((memory) => handleOf.get(memory) ?? []), dayOf), handle: { h, pictureId: row.id }, kind: 'PICTURE', id: row.id, v: row.id,
        path: 'STANDING', held: false, hitAt: turn };
    });

    // ---- what is in play ------------------------------------------------------------------------------------------------
    const foundReadings = new Set(read.foundReadings);
    const readingOrder = [
      ...[...read.readings.values()].filter((row) => row.opened).map((row) => row.id),
      ...read.foundReadings.filter((reading) => (read.readings.get(reading) as ReadingRow).contested),
      ...read.foundReadings,
      ...[...heldItems].filter(([reading, entry]) => entry.kind === 'READING' && read.readings.has(reading)).map(([reading]) => reading),
    ].filter((reading, at, all) => all.indexOf(reading) === at);
    const understandingLimit = Math.max(0, Math.floor(request.understandingBudgetTokens)) * INPUT_TOKEN_ESTIMATE_SCALE;
    let understandingUsed = 0;
    const suppliedReadings: Candidate[] = [];
    const cut: Candidate[] = [];
    for (const reading of readingOrder) {
      const row = read.readings.get(reading) as ReadingRow;
      const hitNow = foundReadings.has(reading) || row.opened;
      const candidate: Candidate = { kind: 'READING', ids: [reading], path: row.opened ? 'OPENED' : heldItems.get(reading)?.path ?? 'FOUND', stage: hitNow ? 1 : 4, held: !hitNow,
        hitAt: hitNow ? turn : (heldItems.get(reading) as HeldItem).hitAt };
      const cost = knowledgeItemUnits(readingItem(row, LONGEST_HANDLE, row.rests.map(() => LONGEST_HANDLE), dayOf));
      if (understandingUsed + cost > understandingLimit) { cut.push(candidate); continue; }
      understandingUsed += cost;
      suppliedReadings.push(candidate);
    }

    const keys = new Map(read.keys.map(({ key, hit }) => [key, { hitAt: hit ? turn : held.keys.get(key)?.hitAt ?? turn - PERSONAL_REPLY_KNOWLEDGE_POLICY.recencyTurns,
      ids: read.bundles.get(key) ?? (held.keys.get(key)?.ids ?? []).map((memory) => replacedBy.get(memory) ?? memory).filter((memory) => read.items.has(memory)) }] as const));
    const wanted: Candidate[] = [];
    const want = (memory: string, path: SupplyPath, stage: number, hitAt: number) => wanted.push({ kind: 'MEMORY', ids: unitOf(memory), path, stage, held: hitAt < turn, hitAt });
    const nearness = new Map(read.nearest.map((memory, at) => [memory, at]));
    const near = (memory: string) => nearness.get(memory) ?? Number.POSITIVE_INFINITY;
    [...read.found].sort((a, b) => (near(a) === near(b) ? 0 : near(a) - near(b))).forEach((memory) => want(memory, 'FOUND', 1, turn));
    let room = PERSONAL_REPLY_KNOWLEDGE_POLICY.searchRoomTokens * INPUT_TOKEN_ESTIMATE_SCALE - unitCost(read.found.filter((memory) => !standing.has(memory)));
    for (const memory of read.nearest) {
      if (read.found.includes(memory) || standing.has(memory)) continue;
      room -= unitCost(unitOf(memory));
      if (room < 0) break;
      want(memory, 'NEAREST', 2, turn);
    }
    for (const reading of suppliedReadings) if (!reading.held) (read.readings.get(reading.ids[0]) as ReadingRow).rests.forEach((memory) => want(memory, 'RELATIONSHIP', 2, turn));
    for (const { key, hit } of read.keys) if (hit) (keys.get(key) as HeldKey).ids.forEach((memory) => want(memory, 'CONTEXT_KEY', 3, turn));
    for (const [memory, entry] of [...heldItems].sort((a, b) => b[1].hitAt - a[1].hitAt)) if (entry.kind === 'MEMORY' && read.items.has(memory) && read.retained.includes(memory)) want(memory, entry.path, 4, entry.hitAt);
    // A key only still in play brings what is new under it, for as long as the key itself has left.
    for (const { key, hit } of read.keys) if (!hit) { const entry = keys.get(key) as HeldKey; entry.ids.forEach((memory) => want(memory, 'CONTEXT_KEY', 5, entry.hitAt)); }

    const taken = new Set(standing);
    const suppliedMemories: Candidate[] = [];
    for (const candidate of wanted) {
      const ids = candidate.ids.filter((memory) => !taken.has(memory));
      if (taken.has(candidate.ids[0])) continue;
      const cost = unitCost(ids);
      ids.forEach((memory) => taken.add(memory));
      if (used + cost > budget) { cut.push({ ...candidate, ids }); continue; }
      used += cost;
      suppliedMemories.push({ ...candidate, ids });
    }
    // What Luna judged central but found no room in the standing share qualified all the same: it is last in line for room the
    // request leaves unused (CA-S5-07). A Memory she has not judged yet did not: beyond the share it waits to be found, so
    // spare room alone never sends a person's whole store.
    const spare = (kind: 'PICTURE' | 'MEMORY', ids: readonly string[]) => cut.push({ kind, ids, path: 'STANDING', stage: 6, held: false, hitAt: turn });
    for (const row of read.picture) if (!sentences.includes(row)) spare('PICTURE', [row.id]);
    for (const memory of read.core) {
      if (taken.has(memory)) continue;
      const ids = unitOf(memory).filter((member) => !taken.has(member));
      ids.forEach((member) => taken.add(member));
      spare('MEMORY', ids);
    }

    // Handles in the order the items are sent: Memories, then the understanding that names them, then the overflow.
    const admit = (candidate: Candidate): Admitted[] => candidate.ids.map((entry): Admitted => {
      const common = { id: entry, path: candidate.path, held: candidate.held, hitAt: candidate.hitAt };
      if (candidate.kind === 'PICTURE') {
        const row = read.picture.find((one) => one.id === entry) as PictureRow;
        const h = nextHandle('u');
        return { ...common, kind: 'PICTURE', v: row.id, handle: { h, pictureId: entry }, item: pictureItem(row, h, row.rests.flatMap((memory) => handleOf.get(memory) ?? []), dayOf) };
      }
      if (candidate.kind === 'READING') {
        const row = read.readings.get(entry) as ReadingRow;
        const h = nextHandle('u');
        return { ...common, kind: 'READING', v: row.v, handle: { h, readingId: entry }, item: readingItem(row, h, row.rests.flatMap((memory) => handleOf.get(memory) ?? []), dayOf) };
      }
      const row = read.items.get(entry) as MemoryRow;
      const h = nextHandle(memoryLetter(row));
      handleOf.set(entry, h);
      return { ...common, kind: 'MEMORY', v: row.v, handle: { h, memoryId: entry }, item: rowItem(row, h) };
    });
    const inPlay = [...suppliedMemories.flatMap(admit), ...suppliedReadings.flatMap(admit)];
    const overflow = [...cut].sort((a, b) => a.stage - b.stage || (a.kind === b.kind ? 0 : a.kind === 'MEMORY' ? -1 : 1)).map(admit);
    const about = [...standingSentences, ...standingMemories];

    // ---- what the conversation holds next -------------------------------------------------------------------------------
    const previous = held.last;
    const before = new Set(held.items.keys());
    const next: Held = { turn, version: read.version, items: new Map(), keys: new Map(), loaded: new Set(), last: new Map(), touchedAt: now };
    for (const entry of inPlay) this.hold(next, entry);
    // Hit by this turn and already standing: still in play, so it stays reachable if the picture lets go of it.
    for (const candidate of wanted) if (standing.has(candidate.ids[0])) {
      if (candidate.path === 'NEAREST') continue;
      const [memory] = candidate.ids;
      const kept = next.items.get(memory);
      if (!kept || kept.hitAt < candidate.hitAt) next.items.set(memory, { kind: 'MEMORY', v: (read.items.get(memory) as MemoryRow).v, hitAt: candidate.hitAt, path: candidate.path });
    }
    const supplied = new Set([...standing, ...suppliedMemories.flatMap((candidate) => candidate.ids)]);
    for (const [key, entry] of keys) {
      next.keys.set(key, entry);
      // Loaded: the conversation holds every Memory under it, so the next read need not expand it while nothing moved.
      if (entry.ids.length > 0 && entry.ids.every((memory) => supplied.has(memory))) next.loaded.add(key);
    }
    for (const entry of about) next.last.set(entry.id, entry.v);
    this.keep(`${request.userId}:${request.sessionId}`, next);

    const supply: PersonalKnowledgeSupply = {
      outcome: 'SUPPLIED', knowledge: { aboutThisPerson: about.map((entry) => entry.item), inPlay: inPlay.map((entry) => entry.item) },
      overflow: overflow.map((unit) => unit.map((entry) => entry.item)), handles: [...about, ...inPlay].map((entry) => entry.handle),
      saidIn: new Map([...about, ...inPlay, ...overflow.flat()].flatMap((entry) => {
        const digests = entry.kind === 'MEMORY' ? saidOnlyIn(read.items.get(entry.id) as MemoryRow) : null;
        return digests === null ? [] : [[entry.handle.h, digests] as const];
      })),
      together: togetherOf([...about, ...inPlay, ...overflow.flat()].filter((entry) => entry.kind === 'MEMORY').map((entry) => ({ id: entry.id, h: entry.handle.h })), (memory) => read.items.get(memory)?.mates ?? []),
    };
    const wasSupplied = new Map(previous);
    for (const [from, to] of replacedBy) if (wasSupplied.has(from) && !wasSupplied.has(to)) wasSupplied.set(to, '');
    this.contexts.set(supply, { userId: request.userId, sessionId: request.sessionId, held: next, turn, previous: wasSupplied, overflow });
    if (this.trace) void this.traceSupply(request, read, turn, about, inPlay, overflow.flat(), wasSupplied, next, [...before].filter((entry) => !next.items.has(entry)));
    return supply;
  }

  private hold(held: Held, entry: Admitted): void {
    held.last.set(entry.id, entry.v);
    // What stands is read again every turn: only what a turn hit is in play.
    // The nearest are looked for afresh each turn: near one message is not a hit that keeps an item for the next ones.
    if (entry.kind !== 'PICTURE' && entry.path !== 'STANDING' && entry.path !== 'NEAREST') held.items.set(entry.id, { kind: entry.kind, v: entry.v, hitAt: entry.hitAt, path: entry.path });
  }

  private heldFor(request: PersonalKnowledgeRequest, now: number): Held {
    const held = this.kept.get(`${request.userId}:${request.sessionId}`);
    if (held && now - held.touchedAt <= PERSONAL_REPLY_KNOWLEDGE_POLICY.idleMs) return held;
    return { turn: held?.turn ?? 0, version: null, items: new Map(), keys: new Map(), loaded: new Set(), last: new Map(), touchedAt: now };
  }

  private keep(key: string, held: Held): void {
    this.kept.delete(key);
    this.kept.set(key, held);
    while (this.kept.size > PERSONAL_REPLY_KNOWLEDGE_POLICY.maxConversations) this.kept.delete(this.kept.keys().next().value as string);
  }

  private nothing(outcome: 'NOT_PERMITTED' | 'UNAVAILABLE', request: PersonalKnowledgeRequest, turn: number): PersonalKnowledgeSupply {
    this.emit({ event: 'SUPPLY', userId: request.userId, sessionId: request.sessionId, turn, outcome, selected: [], bytes: { standing: 0, inPlay: 0 } });
    return { outcome, knowledge: { aboutThisPerson: [], inPlay: [] }, overflow: [], handles: [], together: [], saidIn: new Map() };
  }

  /** ISR-01 DEC-16 (0259), as the Reading read records it: one content-free record of what the search supplied. Never awaited. */
  private async recordSearch(userId: string, sessionId: string, readings: readonly string[]): Promise<void> {
    try {
      await this.serviceApi.rpc('server_record_cognitive_decision_v1', { p_user_id: userId, p_record: {
        responsibility: 'RETRIEVAL', mode: 'ACTIVE', decisionKind: 'REPLY_READING_RETRIEVAL', outcome: 'APPLIED', subjectIds: readings.slice(0, 32), sessionId } });
    } catch { this.logger.warn('the search decision was not recorded'); }
  }

  /** ... and its failure, which is what puts a failing search in HELD (0241). Only while the search is ACTIVE for the person. */
  private async recordSearchFailure(userId: string, sessionId: string): Promise<void> {
    try {
      const rows = await this.serviceApi.rpc<{ mode: string }[]>('server_reply_retrieval_mode_v1', { p_user_id: userId });
      if (!Array.isArray(rows) || rows[0]?.mode !== 'ACTIVE') return;
      await this.serviceApi.rpc('server_record_cognitive_failure_v1', { p_user_id: userId, p_record: {
        responsibility: 'RETRIEVAL', mode: 'ACTIVE', decisionKind: 'REPLY_READING_RETRIEVAL', reasonCode: 'RETRIEVAL_UNAVAILABLE', subjectIds: [], sessionId } });
    } catch { this.logger.warn('the search failure was not recorded'); }
  }

  // ------------------------------------------------------------------------------------------------- the evaluation's trace
  private emit(trace: SupplyTrace): void {
    try { this.trace?.record(trace); } catch { /* an evaluation's sink never reaches a reply */ }
  }

  private async traceSupply(request: PersonalKnowledgeRequest, read: KnowledgeRead, turn: number, about: readonly Admitted[], inPlay: readonly Admitted[], cut: readonly Admitted[],
    previous: ReadonlyMap<string, string>, next: Held, retired: readonly string[]): Promise<void> {
    const base = {
      event: 'SUPPLY' as const, userId: request.userId, sessionId: request.sessionId, turn, outcome: 'SUPPLIED' as const, search: read.search,
      found: { memories: read.found, readings: read.foundReadings }, inPlay: { items: next.items.size, keys: next.keys.size, retired },
      selected: [...about, ...inPlay].map((entry) => traced(entry, previous)), bytes: { standing: bytesOf(about), inPlay: bytesOf(inPlay) },
    };
    try {
      const covered = await request.covered.then((value) => value === true, () => false);
      const inventory = record(await this.serviceApi.rpc<unknown>('server_personal_reply_inventory_v1', { p_user_id: request.userId, p_covered: covered }));
      const available = { memories: list(inventory.memories, id), readings: list(inventory.readings, id) };
      const chosen = new Set([...about, ...inPlay].map((entry) => entry.id));
      const over = new Set(cut.map((entry) => entry.id));
      // A CORE Memory the standing share had no room for was cut by the budget too.
      for (const memory of [...read.core, ...read.unjudged]) if (!chosen.has(memory)) over.add(memory);
      const reason = (entry: string) => (over.has(entry) ? 'BUDGET' : 'NOT_FOUND');
      this.emit({ ...base, available, excluded: [
        ...available.memories.filter((entry) => !chosen.has(entry)).map((entry) => ({ kind: 'MEMORY' as const, id: entry, reason: reason(entry) })),
        ...available.readings.filter((entry) => !chosen.has(entry)).map((entry) => ({ kind: 'READING' as const, id: entry, reason: reason(entry) })),
        ...list(inventory.withheld, (entry) => { const x = record(entry); return { kind: must(x.kind === 'MEMORY' || x.kind === 'READING', x.kind as 'MEMORY' | 'READING'), id: id(x.id), reason: text(x.reason) }; }),
      ] });
    } catch { this.emit(base); }
  }
}

// ----------------------------------------------------------------------------------------------------------- one item, as sent
/** Said by the person, by hand or by voice - or, for the rare Memory the system itself derived, an understanding. */
function kindOf(row: MemoryRow): KnowledgeKind {
  return row.source === 'MACHINE_ASR' ? 'HEARD' : row.source === 'USER_STATED' || row.source === 'USER_CONFIRMED' ? 'STATED' : 'UNDERSTANDING';
}
export const memoryLetter = (row: MemoryRow): 'm' | 'u' => (kindOf(row) === 'UNDERSTANDING' ? 'u' : 'm');

function stateOf(row: MemoryRow): KnowledgeState {
  if (row.ended || row.temporal === 'PAST') return 'ENDED';
  if (row.passed) return 'PASSED';
  if (row.awaited) return 'AWAITED';
  return row.temporal === 'PLANNED' ? 'PLANNED' : row.temporal === 'TEMPORARY' ? 'TEMPORARY' : 'CURRENT';
}

/**
 * The messages that already say all of an item, or null. Only a plain one: written by the person, about themselves, holding
 * now, not corrected, merged, restated, awaited or in question. Whatever Luna or the record adds - that it was only heard,
 * whom it is about, that it is a plan or has ended - is not in the message, so such an item is always sent. By recorded
 * provenance: how alike two texts are is never looked at.
 */
export function saidOnlyIn(row: MemoryRow): readonly string[] | null {
  return row.saidIn !== null && row.saidIn.length > 0 && kindOf(row) === 'STATED' && row.subject === 'SELF' && stateOf(row) === 'CURRENT' && row.expiresAt === null && row.mates.length === 0 && !row.before
    ? row.saidIn : null;
}

export function memoryItem(row: MemoryRow, h: string, dayOf: (at: string) => string): PersonalKnowledgeItem {
  const kind = kindOf(row);
  const state = stateOf(row);
  const person = row.subject === 'OTHER' ? [row.personName, row.personRelation ? `(${row.personRelation})` : null].filter(Boolean).join(' ') : '';
  return {
    h, statement: row.content, about: row.subject === 'SELF' ? 'USER' : row.subject === 'OTHER' ? 'SOMEONE_ELSE' : 'NOT_RECORDED',
    ...(person ? { person } : {}),
    ...(kind === 'UNDERSTANDING' ? { formed: dayOf(row.createdAt) } : row.lastStatedAt === null ? {} : { said: dayOf(row.lastStatedAt) }),
    ...(row.firstSaidAt && row.lastStatedAt !== null && dayOf(row.firstSaidAt) !== dayOf(row.lastStatedAt) ? { firstSaid: dayOf(row.firstSaidAt) } : {}),
    ...(state === 'ENDED' && row.endedAt ? { learned: dayOf(row.endedAt) } : {}),
    ...(row.before ? { before: { statement: row.before.content, ...(row.before.said === null ? {} : { said: row.before.said }), until: row.before.until } } : {}),
    kind, state,
    ...(state === 'TEMPORARY' && row.expiresAt !== null ? { until: dayOf(row.expiresAt) } : {}),
    ...(kind === 'HEARD' && row.confirmed ? { confirmed: true as const } : {}),
    ...(row.mates.length > 0 ? { unsettled: true as const } : {}),
    ...(row.setAside ? { setAside: true as const } : {}),
  };
}

export function readingItem(row: ReadingRow, h: string, rests: readonly string[], dayOf: (at: string) => string): PersonalKnowledgeItem {
  return { h, statement: row.statement, about: 'USER', formed: dayOf(row.formedAt), kind: 'UNDERSTANDING', state: row.contested ? 'CONTESTED' : 'CURRENT',
    ...(rests.length > 0 ? { rests } : {}), ...(growth.inUse && (row.standing === 'WEAK' || row.standing === 'MIXED') ? { standing: row.standing } : {}), ...(row.basisChanged ? { basisChanged: true as const } : {}), ...(row.opened ? { opened: true as const } : {}) };
}

function pictureItem(row: PictureRow, h: string, rests: readonly string[], dayOf: (at: string) => string): PersonalKnowledgeItem {
  return { h, statement: row.sentence, about: 'USER', formed: dayOf(row.formedAt), kind: 'UNDERSTANDING', state: 'CURRENT', ...(rests.length > 0 ? { rests } : {}) };
}

/** The sent handles of each unsettled slot, once per slot. */
export function togetherOf(entries: ReadonlyArray<{ readonly id: string; readonly h: string }>, matesOf: (memory: string) => readonly string[]): string[][] {
  const memories = new Map(entries.map((entry) => [entry.id, entry.h] as const));
  const groups = new Map<string, string[]>();
  for (const memory of memories.keys()) {
    const group = [memory, ...matesOf(memory)].filter((member) => memories.has(member)).sort();
    if (group.length > 1) groups.set(group.join(), group.map((member) => memories.get(member) as string));
  }
  return [...groups.values()];
}
const bytesOf = (entries: readonly Admitted[]): number => entries.reduce((sum, entry) => sum + itemBytes(entry.item), 0);
function traced(entry: Admitted, previous: ReadonlyMap<string, string>): SupplyTrace['selected'][number] {
  const before = previous.get(entry.id);
  return { h: entry.item.h, kind: entry.kind, id: entry.id, path: entry.path, held: entry.held, change: before === undefined ? 'NEW' : before === entry.v ? 'REUSED' : 'UPDATED', bytes: itemBytes(entry.item) };
}

/** The calendar day of an instant in one IANA zone: the only grain the model is given here. An unknown zone is UTC. */
export function dayIn(timeZone: string | undefined): (at: string) => string {
  const formatter = (zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  let format: Intl.DateTimeFormat;
  try { format = formatter(timeZone ?? 'UTC'); } catch { format = formatter('UTC'); }
  return (at) => {
    const part = Object.fromEntries(format.formatToParts(new Date(at)).map(({ type, value }) => [type, value]));
    return `${part.year}-${part.month}-${part.day}`;
  };
}

type Query = Extract<ReadingQueryOutcome, { state: 'QUERIED' }>['query'];
export async function bounded(query: PersonalKnowledgeRequest['query'], waitMs: number): Promise<Query | null> {
  if (!query) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const outcome = await Promise.race([
      query.catch(() => null),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), waitMs); }),
    ]);
    return outcome?.state === 'QUERIED' ? outcome.query : null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
