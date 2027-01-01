/**
 * COSMOS E-2 corrections, Slice C (the Product Owner's D-5, Option U, 2026-11-20) — the client for the person's own
 * CURRENT Personal World: `GET /conversation/personal-world` (migration 0199), the Threads they have NOW with the ONE
 * canonical Home, the served name (the 0198 law) and where each was established. Beside — never instead of — the
 * Session-bound historical projection: this read carries no Session Position, no Live Head, no lifecycle state and no
 * appearance, and the client refuses a row that claims one.
 *
 * Owner-scoped on the server (`auth.uid()`); this client carries the bearer the seam decides and nothing that names
 * the person. Unknown keys are refused: a world with a hole in it would be a quiet lie about what exists.
 */
import type {
  CurrentPersonalThread, CurrentPersonalWorld, DisclosedThreadRelation, ThreadNameSource, ThreadRelationKind, TopicConversation, TopicConversationsCursor, TopicConversationsPage,
} from '@andeel/runtime';
import type { RuntimeHttpFetch } from './conversation-session-api';
import { decodeTopicKnowledgePage, TOPIC_KNOWLEDGE_PAGE_SIZE, topicKnowledgeQuery, type TopicKnowledgePage, type TopicKnowledgePageRequest } from './topic-knowledge-wire';
import {
  requestTopicCorrection, requestTopicParts, requestUnderstandingNotes, requestUnderstandingNoteSeen, requestUnitsMove,
  type KnowledgeCorrectionOutcome, type TopicCorrectionAct, type TopicPartsOutcome, type UnderstandingNotesOutcome,
} from './knowledge-corrections-wire';
import { requestOpenMatters, requestReadingWords, type KnowledgeWordsOutcome, type OpenMatter, type ReadingWord } from './knowledge-words-wire';
import { isMapAnswer, type MapPartStore } from '../../projection';
import { requestUnderstandingDeletion, type UnderstandingDeletionOutcome } from './understanding-deletion-wire';

export type CurrentPersonalWorldOutcome =
  | { readonly kind: 'READ'; readonly world: CurrentPersonalWorld }
  | { readonly kind: 'UNAUTHENTICATED' }
  | { readonly kind: 'UNAVAILABLE'; readonly detail: string };

/** SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B: one page of one topic's conversations, or why there is none. */
export type TopicConversationsOutcome =
  | { readonly kind: 'READ'; readonly page: TopicConversationsPage }
  | { readonly kind: 'UNAUTHENTICATED' }
  | { readonly kind: 'UNAVAILABLE'; readonly detail: string };

/** CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 E-C: one page of one topic's Readings across conversations, or why there is none. */
export type TopicKnowledgeOutcome =
  | { readonly kind: 'READ'; readonly page: TopicKnowledgePage }
  | { readonly kind: 'UNAUTHENTICATED' }
  | { readonly kind: 'UNAVAILABLE'; readonly detail: string };

/** The approved page size (the Product Owner, 2026-12-03): a page, never a cap - `next` continues it. */
export const TOPIC_CONVERSATIONS_PAGE_SIZE = 50;

export interface CurrentPersonalWorldApiConfig {
  readonly baseUrl: string;
  readonly fetch: RuntimeHttpFetch;
  /** R3 WP2 (AM-03): the parts of the map this phone holds. Absent: the plain read. */
  readonly parts?: MapPartStore;
}

const THREAD_KEYS = ['id', 'home', 'name', 'origin'] as const;
// MAP-RECOVERY-01 FIX-2 (0211): the current established relations among the world's topics.
const WORLD_KEYS = ['asOf', 'threads', 'relations'] as const;
const RELATION_KEYS = ['a', 'b', 'kind'] as const;
const RELATION_KINDS: readonly ThreadRelationKind[] = ['PART_OF', 'CONTAINS', 'RELATED'];
// INTEL-RECOVERY-01 (C1, 0210): ANDEEL's own name for a topic joins the closed set.
const NAME_SOURCES: readonly ThreadNameSource[] = ['USER_ALIAS', 'QANDEEL_NAME', 'GROUNDING_WORDING', 'NONE'];
const INTEGER_TEXT = /^-?(?:0|[1-9][0-9]*)$/u;

const exact = (value: unknown, keys: readonly string[]): Record<string, unknown> | null => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const present = Object.keys(row);
  if (present.length !== keys.length || present.some((key) => !keys.includes(key))) return null;
  return row;
};

function decodeThread(value: unknown): CurrentPersonalThread | null {
  const row = exact(value, THREAD_KEYS);
  if (row === null) return null;
  const home = exact(row.home, ['x', 'y']);
  const name = exact(row.name, ['text', 'source']);
  // ISR-01 B-2 / DEC-14 (migration 0256): a topic kept after its founding conversation was deleted has no origin (null).
  const origin = row.origin === null ? null : exact(row.origin, ['sessionId', 'sp']);
  if (home === null || name === null || (row.origin !== null && origin === null)) return null;
  if (typeof row.id !== 'string' || row.id === '') return null;
  if (typeof home.x !== 'string' || typeof home.y !== 'string' || !INTEGER_TEXT.test(home.x) || !INTEGER_TEXT.test(home.y)) return null;
  const source = name.source;
  if (typeof source !== 'string' || !NAME_SOURCES.includes(source as ThreadNameSource)) return null;
  const text = name.text;
  if (text !== null && typeof text !== 'string') return null;
  // The name is a closed pair: text exactly when it has a source.
  if ((source === 'NONE') !== (text === null) || text === '') return null;
  if (origin !== null && (typeof origin.sessionId !== 'string' || origin.sessionId === '')) return null;
  if (origin !== null && (typeof origin.sp !== 'number' || !Number.isSafeInteger(origin.sp) || origin.sp < 1)) return null;
  return {
    id: row.id,
    home: { x: home.x, y: home.y },
    name: { text: text as string | null, source: source as ThreadNameSource },
    origin: origin === null ? null : { sessionId: origin.sessionId as string, sp: origin.sp as number },
  };
}

/** A relation as served: both topics in this world, the stored orientation (a < b), a known kind, each pair once. */
function decodeRelations(value: unknown, ids: ReadonlySet<string>): DisclosedThreadRelation[] | null {
  if (!Array.isArray(value)) return null;
  const pairs = new Set<string>();
  const out: DisclosedThreadRelation[] = [];
  for (const item of value) {
    const row = exact(item, RELATION_KEYS);
    if (row === null || typeof row.a !== 'string' || typeof row.b !== 'string' || !(row.a < row.b) || !ids.has(row.a) || !ids.has(row.b)) return null;
    const kind = RELATION_KINDS.find((candidate) => candidate === row.kind);
    if (kind === undefined || pairs.has(`${row.a}|${row.b}`)) return null;
    pairs.add(`${row.a}|${row.b}`);
    out.push({ a: row.a, b: row.b, kind });
  }
  return out;
}

/** R3 WP2: an entry of a part this phone holds is the same object in every answer, and so is the topic it was accepted as. */
const accepted = new WeakMap<object, CurrentPersonalThread>();
function heldThread(value: unknown): CurrentPersonalThread | null {
  if (typeof value !== 'object' || value === null) return null;
  const known = accepted.get(value);
  if (known !== undefined) return known;
  const thread = decodeThread(value);
  if (thread !== null) accepted.set(value, thread);
  return thread;
}

const PAGE_KEYS = ['conversations', 'next'] as const;
const CONVERSATION_KEYS = ['sessionId', 'latestSp', 'latestAt', 'title', 'opening', 'covered'] as const;
const CURSOR_KEYS = ['afterLatestAt', 'afterSessionId'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const instantOf = (value: unknown): number | null => (typeof value === 'string' && value !== '' && !Number.isNaN(Date.parse(value)) ? Date.parse(value) : null);
const textOrNull = (value: unknown): value is string | null => value === null || (typeof value === 'string' && value.trim() !== '');

function decodeConversation(value: unknown): TopicConversation | null {
  const row = exact(value, CONVERSATION_KEYS);
  if (row === null || typeof row.sessionId !== 'string' || !UUID.test(row.sessionId)) return null;
  if (typeof row.latestSp !== 'number' || !Number.isSafeInteger(row.latestSp) || row.latestSp < 1) return null;
  if (instantOf(row.latestAt) === null || !textOrNull(row.title) || !textOrNull(row.opening) || typeof row.covered !== 'boolean') return null;
  return { sessionId: row.sessionId, latestSp: row.latestSp, latestAt: row.latestAt as string, title: row.title, opening: row.opening, covered: row.covered };
}

/**
 * A page as served, or null: at most a page of rows, each conversation once, newest first by (`latestAt`, `sessionId`), and
 * a continuation exactly when the page is full - the key of its own last row. Anything else is a transport failure, never
 * a shorter list: a list with a hole in it would be a quiet lie about where the topic grew.
 */
function decodePage(value: unknown): TopicConversationsPage | null {
  const page = exact(value, PAGE_KEYS);
  if (page === null || !Array.isArray(page.conversations) || page.conversations.length > TOPIC_CONVERSATIONS_PAGE_SIZE) return null;
  const conversations: TopicConversation[] = [];
  const seen = new Set<string>();
  for (const item of page.conversations) {
    const row = decodeConversation(item);
    if (row === null || seen.has(row.sessionId)) return null;
    const prior = conversations[conversations.length - 1];
    if (prior !== undefined) {
      const before = Date.parse(prior.latestAt); const at = Date.parse(row.latestAt);
      if (at > before || (at === before && !(row.sessionId > prior.sessionId))) return null;
    }
    seen.add(row.sessionId);
    conversations.push(row);
  }
  if (page.next === null) return { conversations, next: null };
  const next = exact(page.next, CURSOR_KEYS);
  const last = conversations[conversations.length - 1];
  if (next === null || last === undefined || conversations.length !== TOPIC_CONVERSATIONS_PAGE_SIZE) return null;
  if (next.afterSessionId !== last.sessionId || instantOf(next.afterLatestAt) !== Date.parse(last.latestAt)) return null;
  return { conversations, next: { afterLatestAt: next.afterLatestAt as string, afterSessionId: last.sessionId } };
}

const detailOf = (cause: unknown, fallback: string): string => (cause instanceof Error && cause.message !== '' ? cause.message : fallback);

export class CurrentPersonalWorldApiClient {
  constructor(private readonly config: CurrentPersonalWorldApiConfig) {}

  /** The caller's own current world. Ordered by the server; this client reorders nothing and derives nothing. */
  async read(): Promise<CurrentPersonalWorldOutcome> {
    // R3 WP2 (AM-03): only the parts of the world this phone does not hold are sent; a server that does not know them answers plainly.
    const offered = this.config.parts?.offer();
    let response: Awaited<ReturnType<RuntimeHttpFetch>>;
    try {
      response = await this.config.fetch(`${this.config.baseUrl}/conversation/personal-world`, { method: 'GET', headers: {
        Accept: 'application/json', ...(offered === undefined ? {} : { 'x-andeel-map': '1', 'x-andeel-held': offered.header }),
      } });
    } catch (cause) {
      return { kind: 'UNAVAILABLE', detail: detailOf(cause, 'the request did not complete') };
    }
    if (response.status === 401 || response.status === 403) return { kind: 'UNAUTHENTICATED' };
    if (!response.ok) return { kind: 'UNAVAILABLE', detail: `server responded ${response.status}` };
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { kind: 'UNAVAILABLE', detail: 'the response body could not be read' };
    }
    if (isMapAnswer(body)) {
      const answer = offered === undefined ? null : this.config.parts?.read(body, offered.parts) ?? null;
      if (answer === null) return { kind: 'UNAVAILABLE', detail: 'the current world is malformed' };
      body = answer.value;
    }
    const row = exact(body, WORLD_KEYS);
    if (row === null || typeof row.asOf !== 'string' || Number.isNaN(Date.parse(row.asOf)) || !Array.isArray(row.threads)) {
      return { kind: 'UNAVAILABLE', detail: 'the current world is malformed' };
    }
    const threads: CurrentPersonalThread[] = [];
    const seen = new Set<string>();
    for (const item of row.threads) {
      const thread = heldThread(item);
      if (thread === null || seen.has(thread.id)) return { kind: 'UNAVAILABLE', detail: 'a current-world row is malformed' };
      seen.add(thread.id);
      threads.push(thread);
    }
    const relations = decodeRelations(row.relations, seen);
    if (relations === null) return { kind: 'UNAVAILABLE', detail: 'a current-world relation is malformed' };
    return { kind: 'READ', world: { asOf: row.asOf, threads, relations } };
  }

  /**
   * SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B: one page of the conversations in which one of the caller's own topics grew
   * (`GET /conversation/personal-world/threads/:threadId/conversations`, migration 0212), owner-scoped on the server. The
   * first page has no cursor; each next page is asked with the cursor the previous one served, exactly.
   */
  async topicConversations(threadId: string, after: TopicConversationsCursor | null): Promise<TopicConversationsOutcome> {
    const query = after === null ? '' : `?afterLatestAt=${encodeURIComponent(after.afterLatestAt)}&afterSessionId=${encodeURIComponent(after.afterSessionId)}`;
    let response: Awaited<ReturnType<RuntimeHttpFetch>>;
    try {
      response = await this.config.fetch(`${this.config.baseUrl}/conversation/personal-world/threads/${encodeURIComponent(threadId)}/conversations${query}`, { method: 'GET', headers: { Accept: 'application/json' } });
    } catch (cause) {
      return { kind: 'UNAVAILABLE', detail: detailOf(cause, 'the request did not complete') };
    }
    if (response.status === 401 || response.status === 403) return { kind: 'UNAUTHENTICATED' };
    if (!response.ok) return { kind: 'UNAVAILABLE', detail: `server responded ${response.status}` };
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { kind: 'UNAVAILABLE', detail: 'the response body could not be read' };
    }
    const page = decodePage(body);
    return page === null ? { kind: 'UNAVAILABLE', detail: 'a topic-conversations page is malformed' } : { kind: 'READ', page };
  }

  /**
   * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 E-C (amendment C-3; D-CTKL-14): one page of what ANDEEL knows now about one of the
   * caller's own topics (`GET /conversation/threads/:threadId/knowledge`, 0213 / 0219), owner-scoped on the server (an
   * unowned or unknown topic answers 404, which is UNAVAILABLE here, never "nothing known"). The first page names no
   * position; a next page is asked by the cursor the previous page served, exactly, or - from a server that serves none -
   * by offset. The page is decoded at the boundary (`decodeTopicKnowledgePage`) and refused whole when it is malformed.
   */
  async topicKnowledge(threadId: string, request: TopicKnowledgePageRequest): Promise<TopicKnowledgeOutcome> {
    let response: Awaited<ReturnType<RuntimeHttpFetch>>;
    try {
      response = await this.config.fetch(`${this.config.baseUrl}/conversation/threads/${encodeURIComponent(threadId)}/knowledge${topicKnowledgeQuery(request)}`, { method: 'GET', headers: { Accept: 'application/json' } });
    } catch (cause) {
      return { kind: 'UNAVAILABLE', detail: detailOf(cause, 'the request did not complete') };
    }
    if (response.status === 401 || response.status === 403) return { kind: 'UNAUTHENTICATED' };
    if (!response.ok) return { kind: 'UNAVAILABLE', detail: `server responded ${response.status}` };
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { kind: 'UNAVAILABLE', detail: 'the response body could not be read' };
    }
    const page = decodeTopicKnowledgePage(body, threadId, TOPIC_KNOWLEDGE_PAGE_SIZE);
    return page === null ? { kind: 'UNAVAILABLE', detail: 'a topic-knowledge page is malformed' } : { kind: 'READ', page };
  }

  /** R3 WP2 (AM-07): what the person said that this Reading rests on, as seen at one moment of one conversation. */
  async readingWords(sessionId: string, tc: number, readingId: string): Promise<KnowledgeWordsOutcome<ReadingWord>> {
    return requestReadingWords(this.config, sessionId, tc, readingId);
  }

  /** R3 WP2 (AM-07): what is not clear yet, with the topics it was said under. */
  async openMatters(): Promise<KnowledgeWordsOutcome<OpenMatter>> {
    return requestOpenMatters(this.config);
  }

  /** ISR-01 S1-D: delete one of the caller's own topics (`POST /understanding/deletions/topics/:topicId`), by command. */
  async deleteTopic(threadId: string, commandId: string): Promise<UnderstandingDeletionOutcome> {
    return requestUnderstandingDeletion(this.config, 'topics', threadId, commandId);
  }

  /** ISR-01 S1-D: delete one of the caller's own Readings (`POST /understanding/deletions/readings/:readingId`), by command. */
  async deleteReading(readingId: string, commandId: string): Promise<UnderstandingDeletionOutcome> {
    return requestUnderstandingDeletion(this.config, 'readings', readingId, commandId);
  }

  /** ISR-01 Stage 3 (§2.5): the quiet notes, and whether the person's corrections exist at all (OFF: no act is shown). */
  async understandingNotes(): Promise<UnderstandingNotesOutcome> {
    return requestUnderstandingNotes(this.config);
  }

  /** ISR-01 Stage 3 (§2.5): the person saw a note. */
  async seeUnderstandingNote(noteId: string): Promise<boolean> {
    return requestUnderstandingNoteSeen(this.config, noteId);
  }

  /** ISR-01 Stage 3 (§2.5): one correction of one of the caller's topics, by command. */
  async correctTopic(threadId: string, act: TopicCorrectionAct, commandId: string): Promise<KnowledgeCorrectionOutcome> {
    return requestTopicCorrection(this.config, threadId, act, commandId);
  }

  /** ISR-01 Stage 3 amendment 4 (World correction controls): the parts of one of the caller's topics. */
  async topicParts(threadId: string): Promise<TopicPartsOutcome> {
    return requestTopicParts(this.config, threadId);
  }

  /** ISR-01 Stage 3 (§2.5): the caller's units to another topic, or to none (`null`), by command. */
  async moveUnits(subjects: readonly ({ readonly cuId: string } | { readonly focusId: string })[], toThreadId: string | null, commandId: string): Promise<KnowledgeCorrectionOutcome> {
    return requestUnitsMove(this.config, subjects, toThreadId, commandId);
  }
}
