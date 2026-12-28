// ISR-01 ARC 2 / Stage 5, Steps 2 and 3 (contract section 4): what a reply is given of what ANDEEL knows, on the unified path.
//
// There is no standing block and nothing is carried for a number of turns. Knowledge enters the conversation beside the message that
// brought it and stays at that place in the requests that follow, for as long as the conversation is on the subject it was brought for
// (the database decides that by Luna's own recorded live focus, 0300). What is already there is not brought again.
//
//   about_this_person  the opening note: a few sentences of Luna's own
//   in_play            beside each message: what it brought. For this message: what the search found, the contexts of the topic the
//                      conversation is on and of what was found. The nearest others, while the search's own room lasts, are a guess:
//                      they come with the message they are near to and do not stay
//   the conversation   also holds what was said in another conversation and no reflection has learned yet
//
// Every number here is a size. Nothing is chosen by a word, a kind or a count of items. Only ids are kept (turn_supplies); every item is
// read as it stands now, so a correction shows its present wording and what was forgotten or barred is gone from its place at once.
// Nothing here logs what it carries.
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import type { ReadingQueryOutcome } from '../hypothesis/reading-query-embedding';
import { MAX_RETRIEVAL_QUERY_TERMS, memoryQueryTerms } from '../memory/memory-retrieval-terms';
import {
  PERSONAL_REPLY_KNOWLEDGE_POLICY, bounded, dayIn, instant, isRefusedOrMalformed, knowledgeItemUnits, list, memoryItem, memoryLetter, must, parseMemoryRow, parseReadingRow,
  readingItem, record, saidOnlyIn, text, togetherOf, type MemoryRow, type ReadingRow,
} from '../memory/personal-reply-knowledge.service';
import { INPUT_TOKEN_ESTIMATE_SCALE } from '../model-router/input-token-estimate';
import type { PersonalKnowledgeItem, SuppliedHandle } from '../model-router/personal-reply-context.types';
import { REFLECTION_POLICY } from '../reflection/reflection.policy';
import type { PersonalKnowledgeTurn, SaidElsewhere, SuppliedPersonalKnowledge } from '../conversation/personal-reply-request.types';

export const LIVING_KNOWLEDGE_POLICY = Object.freeze({
  /** Estimated tokens of the opening note: whole sentences, in Luna's order. */
  noteTokens: 400,
  /** Estimated tokens of the contexts one message may bring; the first always enters whole. */
  contextTokens: 400,
  /** What was found, by estimated tokens: the guaranteed room of Memories and Readings (integrated-context-budget-contract.ts). */
  foundTokens: 4096,
});

interface ContextRow { readonly id: string; readonly v: string; readonly name: string; readonly description: string; readonly updatedAt: string; readonly wanted: boolean; readonly over: boolean }
interface NoteRow { readonly sentence: string; readonly formedAt: string }
interface InPlace { readonly said: string; readonly memories: readonly string[]; readonly readings: readonly string[]; readonly contexts: readonly string[] }
export interface LivingRead {
  readonly items: ReadonlyMap<string, MemoryRow>; readonly readings: ReadonlyMap<string, ReadingRow>; readonly contexts: ReadonlyMap<string, ContextRow>;
  readonly found: readonly string[]; readonly nearest: readonly string[]; readonly foundReadings: readonly string[];
  readonly replaced: ReadonlyMap<string, string>; readonly note: readonly NoteRow[]; readonly inPlace: readonly InPlace[]; readonly elsewhere: readonly SaidElsewhere[];
}

const id = (value: unknown): string => must(typeof value === 'string' && /^[0-9a-f-]{36}$/iu.test(value), value as string);
const words = (value: unknown): string => must(typeof value === 'string', value as string);

export function parseLivingRead(raw: unknown): LivingRead | 'OTHER_PATH' | 'UNUSABLE' {
  const r = record(raw);
  if (r.state === 'OTHER_PATH' || r.state === 'UNUSABLE') return r.state;
  must(r.state === 'ANSWERED', r);
  const items = new Map(list(r.items, parseMemoryRow).map((row) => [row.id, row] as const));
  const known = (entry: unknown): string => { const memory = id(entry); return must(items.has(memory), memory); };
  const readings = new Map(list(r.readings, (entry) => parseReadingRow(entry, id)).map((row) => [row.id, row] as const));
  return {
    items, readings,
    contexts: new Map(list(r.contexts, (entry) => {
      const c = record(entry);
      return { id: id(c.id), v: text(c.v), name: text(c.name), description: text(c.description), updatedAt: instant(c.updatedAt), wanted: must(typeof c.wanted === 'boolean', c.wanted as boolean), over: c.over === true };
    }).map((row) => [row.id, row] as const)),
    found: list(r.found, known), nearest: list(r.nearest, known), foundReadings: list(r.foundReadings, id).filter((reading) => readings.has(reading)),
    replaced: new Map(list(r.replaced, (entry) => { const x = record(entry); return [id(x.from), id(x.to)] as const; })),
    note: list(r.note, (entry) => { const n = record(entry); return { sentence: text(n.sentence), formedAt: instant(n.formedAt) }; }),
    inPlace: list(r.inPlace, (entry) => { const p = record(entry); return { said: words(p.said), memories: list(p.memories, id), readings: list(p.readings, id), contexts: list(p.contexts, id) }; }),
    elsewhere: list(r.elsewhere, (entry) => { const e = record(entry); return { user: words(e.user), reply: words(e.reply), after: e.after === null ? null : words(e.after) }; }),
  };
}

const LONGEST_HANDLE = 'm999';
type Kind = 'MEMORY' | 'READING' | 'CONTEXT';
interface Brought { readonly kind: Kind; readonly id: string }
const keyOf = ({ kind, id: entry }: Brought): string => `${kind}:${entry}`;

export interface LivingSupply extends SuppliedPersonalKnowledge {
  /** What this message brings and what stays beside it, by handle: recorded once the request that carries it was made. */
  readonly brought: ReadonlyMap<string, Brought>;
}

/** Pure: the read as one request is given it. */
export function composeLivingKnowledge(read: LivingRead, timeZone: string | undefined): LivingSupply {
  const dayOf = dayIn(timeZone);
  const units = (tokens: number) => tokens * INPUT_TOKEN_ESTIMATE_SCALE;
  const contextItem = (row: ContextRow, h: string): PersonalKnowledgeItem =>
    ({ h, statement: `${row.name}: ${row.description}`, about: 'USER', formed: dayOf(row.updatedAt), kind: 'UNDERSTANDING', state: 'CURRENT', ...(row.over ? { over: true as const } : {}) });
  const itemOf = (one: Brought, h: string, handleOf: (memory: string) => string | undefined): PersonalKnowledgeItem => {
    if (one.kind === 'CONTEXT') return contextItem(read.contexts.get(one.id) as ContextRow, h);
    if (one.kind === 'READING') { const row = read.readings.get(one.id) as ReadingRow; return readingItem(row, h, row.rests.flatMap((memory) => handleOf(memory) ?? []), dayOf); }
    return memoryItem(read.items.get(one.id) as MemoryRow, h, dayOf);
  };
  const cost = (one: Brought): number => knowledgeItemUnits(itemOf(one, LONGEST_HANDLE, () => LONGEST_HANDLE));

  // ---- what is in place: each item once, where it was first brought (so what was said stays as it was sent); gone when it is no longer served, in its present form when corrected
  const there = new Set<string>();
  const place = (one: Brought, into: Brought[]): void => {
    if (there.has(keyOf(one))) return;
    there.add(keyOf(one));
    into.push(one);
  };
  const inPlace = read.inPlace.map((exchange) => {
    const items: Brought[] = [];
    for (const memory of exchange.memories) {
      const now = read.items.has(memory) ? memory : read.replaced.get(memory);
      if (now !== undefined && read.items.has(now)) place({ kind: 'MEMORY', id: now }, items);
    }
    for (const reading of exchange.readings) if (read.readings.has(reading)) place({ kind: 'READING', id: reading }, items);
    for (const context of exchange.contexts) if (read.contexts.has(context)) place({ kind: 'CONTEXT', id: context }, items);
    return { said: exchange.said, items };
  });
  /** Brought again by this message: given here if the exchange that holds it has left the conversation's window. */
  const again = new Set<string>();
  /** What stays beside this message. The rest of what it brings is here only because it is near to it. */
  const stays = new Set<string>();

  // ---- what this message brings
  const now: Brought[] = [];
  const withMates = (memory: string): Brought[] => [memory, ...(read.items.get(memory) as MemoryRow).mates.filter((mate) => read.items.has(mate))].map((entry) => ({ kind: 'MEMORY', id: entry }));
  // A fact in place that another current fact now contradicts stands beside it, or neither says which holds.
  for (const one of inPlace.flatMap(({ items }) => items)) if (one.kind === 'MEMORY') withMates(one.id).forEach((mate) => { stays.add(keyOf(mate)); place(mate, now); });
  let left = units(LIVING_KNOWLEDGE_POLICY.foundTokens);
  const bring = (group: readonly Brought[], kept = true): void => {
    const fresh = group.filter((one) => !there.has(keyOf(one)));
    const size = fresh.reduce((sum, one) => sum + cost(one), 0);
    if (size > left) return;
    left -= size;
    if (kept) group.forEach((one) => stays.add(keyOf(one)));
    fresh.forEach((one) => place(one, now));
    group.filter((one) => !fresh.includes(one)).forEach((one) => again.add(keyOf(one)));
  };
  const opened = [...read.readings.values()].filter((row) => row.opened);
  opened.forEach((row) => bring([{ kind: 'READING', id: row.id }]));
  // The contexts, in the order they were reached: the live topic's own first. One already in place takes its part of the room too.
  // One that is over (0314) comes beside them, the first reached and no other: it never takes the place of a part of their life that is open.
  let contextRoom = units(LIVING_KNOWLEDGE_POLICY.contextTokens);
  let entered = false;
  let overEntered = false;
  for (const row of read.contexts.values()) {
    if (!row.wanted) continue;
    const one: Brought = { kind: 'CONTEXT', id: row.id };
    if (row.over) { if (!overEntered) bring([one]); overEntered = true; continue; }
    const size = cost(one);
    if (entered && size > contextRoom) continue;
    entered = true;
    contextRoom -= size;
    bring([one]);
  }
  const nearness = new Map(read.nearest.map((memory, at) => [memory, at]));
  const near = (memory: string) => nearness.get(memory) ?? Number.MAX_SAFE_INTEGER;
  [...read.found].sort((a, b) => near(a) - near(b)).forEach((memory) => bring(withMates(memory)));
  read.foundReadings.forEach((reading) => bring([{ kind: 'READING', id: reading }]));
  // The nearest others fill what the search's own room has left. One that is already in place takes its part of it, so a long
  // conversation on one subject does not draw in the rest of the store message by message.
  let room = units(PERSONAL_REPLY_KNOWLEDGE_POLICY.searchRoomTokens) - read.found.reduce((sum, memory) => sum + cost({ kind: 'MEMORY', id: memory }), 0);
  for (const memory of read.nearest) {
    if (read.found.includes(memory)) continue;
    const group = withMates(memory);
    room -= group.reduce((sum, one) => sum + cost(one), 0);
    if (room < 0) break;
    bring(group, false);
  }

  // ---- handles, in the order the request says them: the note, then the conversation from its beginning
  const counters = { m: 0, u: 0 };
  const next = (letter: 'm' | 'u') => { counters[letter] += 1; return `${letter}${counters[letter]}`; };
  const handleOf = new Map<string, string>();
  const handles: SuppliedHandle[] = [];
  const saidIn = new Map<string, readonly string[]>();
  const give = (items: readonly Brought[]): PersonalKnowledgeItem[] => items.map((one) => {
    const h = next(one.kind === 'MEMORY' ? memoryLetter(read.items.get(one.id) as MemoryRow) : 'u');
    if (one.kind === 'MEMORY') handleOf.set(one.id, h);
    handles.push(one.kind === 'MEMORY' ? { h, memoryId: one.id } : one.kind === 'READING' ? { h, readingId: one.id } : { h, contextId: one.id });
    return itemOf(one, h, (memory) => handleOf.get(memory));
  });
  let noteRoom = units(LIVING_KNOWLEDGE_POLICY.noteTokens);
  const note = read.note.flatMap((row): PersonalKnowledgeItem[] => {
    const item: PersonalKnowledgeItem = { h: LONGEST_HANDLE, statement: row.sentence, about: 'USER', formed: dayOf(row.formedAt), kind: 'UNDERSTANDING', state: 'CURRENT' };
    const size = knowledgeItemUnits(item);
    if (size > noteRoom) return [];
    noteRoom -= size;
    return [{ ...item, h: next('u') }];
  });
  // Facts before the understanding that names them, in every place.
  const ordered = (items: readonly Brought[]) => [...items.filter(({ kind }) => kind === 'MEMORY'), ...items.filter(({ kind }) => kind !== 'MEMORY')];
  const placed = inPlace.filter(({ items }) => items.length > 0).map(({ said, items }) => ({ said, items: give(ordered(items)) }));
  const bringing = ordered(now);
  const inPlay = give(bringing);
  const brought = new Map(bringing.flatMap((one, at) => (stays.has(keyOf(one)) ? [[inPlay[at]!.h, one] as const] : [])));
  const placedAgain = new Set<string>();
  inPlace.filter(({ items }) => items.length > 0).forEach(({ items }, exchange) => ordered(items).forEach((one, at) => {
    if (!again.has(keyOf(one))) return;
    const { h } = placed[exchange]!.items[at]!;
    placedAgain.add(h);
    if (stays.has(keyOf(one))) brought.set(h, one);
  }));
  bringing.forEach((one, at) => {
    const digests = one.kind === 'MEMORY' ? saidOnlyIn(read.items.get(one.id) as MemoryRow) : null;
    if (digests !== null) saidIn.set(inPlay[at]!.h, digests);
  });
  return {
    knowledge: { aboutThisPerson: note, inPlay }, placed, placedAgain, elsewhere: read.elsewhere, overflow: [], handles, saidIn,
    together: togetherOf([...handleOf].map(([memory, h]) => ({ id: memory, h })), (memory) => read.items.get(memory)?.mates ?? []),
    brought,
  };
}

@Injectable()
export class LivingKnowledgeService {
  private readonly logger = new Logger('LivingKnowledge');
  /** Content-free: what a request was given, by id (an evaluation reads it; nothing in the product does). */
  observe: ((turn: { readonly turnId: string; readonly sessionId: string }, supply: LivingSupply) => void) | undefined;

  constructor(private readonly serviceApi: SupabaseServiceRoleApiService) {}

  /** Null: this person is not on the unified path. */
  async supply(turn: PersonalKnowledgeTurn, query: Promise<ReadingQueryOutcome | null> | null): Promise<SuppliedPersonalKnowledge | null> {
    const covered = await (turn.covered ?? Promise.resolve(false)).then((value) => value === true, () => false);
    const vector = covered ? await bounded(query, PERSONAL_REPLY_KNOWLEDGE_POLICY.queryWaitMs) : null;
    let read: ReturnType<typeof parseLivingRead>;
    try {
      read = parseLivingRead(await this.serviceApi.rpc<unknown>('server_living_reply_knowledge_v1', {
        p_user_id: turn.userId, p_session_id: turn.sessionId, p_turn_id: turn.turnId, p_covered: covered,
        p_terms: memoryQueryTerms(turn.content).slice(0, MAX_RETRIEVAL_QUERY_TERMS),
        p_query_embedding: vector?.embedding ?? null, p_embedding_model: vector?.model ?? null, p_dimensions: vector?.dimensions ?? null,
        // As much as could be waiting for a reflection before its size alone starts one.
        p_elsewhere_tokens: turn.role === 'LIVE_CALL' ? REFLECTION_POLICY.callTokens : REFLECTION_POLICY.textTokens,
      }, { timeoutMs: PERSONAL_REPLY_KNOWLEDGE_POLICY.readTimeoutMs }));
    } catch (error) {
      if (isRefusedOrMalformed(error)) throw error;
      this.logger.warn('the reply is given no knowledge: the read did not answer');
      throw new ServiceUnavailableException('PERSONAL_KNOWLEDGE_UNAVAILABLE');
    }
    if (read === 'OTHER_PATH') return null;
    if (read === 'UNUSABLE') return { knowledge: { aboutThisPerson: [], inPlay: [] }, overflow: [], handles: [], refused: true };
    const supply = composeLivingKnowledge(read, turn.timeZone);
    this.observe?.(turn, supply);
    return { ...supply, carried: (inPlay) => { void this.keep(turn, [...supply.brought].filter(([h]) => inPlay.has(h)).map(([, one]) => one)); } };
  }

  /** What the request really carried stays beside this message. A lost record costs a second search, nothing else. */
  private async keep(turn: PersonalKnowledgeTurn, brought: readonly Brought[]): Promise<void> {
    if (brought.length === 0) return;
    const of = (kind: Kind) => brought.filter((one) => one.kind === kind).map((one) => one.id);
    try {
      await this.serviceApi.rpc('server_record_turn_supply_v1', { p_user_id: turn.userId, p_turn_id: turn.turnId, p_memory_ids: of('MEMORY'), p_reading_ids: of('READING'), p_context_ids: of('CONTEXT') });
    } catch { this.logger.warn('what the message brought was not recorded'); }
  }
}
