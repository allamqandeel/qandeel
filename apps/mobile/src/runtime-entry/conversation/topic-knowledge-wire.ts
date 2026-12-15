/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 — E-C on the client (amendment C-3, C-7; D-CTKL-03 / D-CTKL-10 / D-CTKL-14): what
 * QANDEEL knows NOW about ONE of the person's own topics, across every conversation it grew in, one page of its Readings
 * at a time (`GET /conversation/threads/:threadId/knowledge`, migrations 0213 / 0219).
 *
 * The database's own shape, decoded at the trust boundary and nothing derived: unknown keys are refused, every id the page
 * names is checked, and a page that contradicts itself (a duplicate Reading, more Readings than were asked for, a cursor
 * that is not the formation key of its own last Reading, another topic's answer) is a transport failure, never a shorter
 * list. A list with a hole in it would be a quiet lie about what QANDEEL knows.
 *
 * Only what the client presents is kept typed: the topic, the page's Readings with their present status, version, gated
 * words (`statement` only while `evidenceChange` is NONE — the 0200 gate, applied by the server), their open gaps (counted,
 * never their planning text) and the Readings they were formed as bearing on (`relatedReadingIds`, D-CTKL-10). Every other
 * part of a Reading is checked for its shape and not kept: the client shows none of it, so it holds none of it.
 *
 * Paging (D-CTKL-14): a server that answers `next_after` (0219, formation order) is walked by that opaque cursor, passed
 * back unchanged as `after`, which is complete while knowledge changes; a server that does not (0213) is walked by
 * `offset`. Which one is the server's to say, page by page; the client never mixes the two in one request.
 */

/** A topic's name as served (the 0210 name law): text exactly when it has a source. */
export interface TopicKnowledgeName {
  readonly text: string | null;
  readonly source: 'USER_ALIAS' | 'QANDEEL_NAME' | 'GROUNDING_WORDING' | 'NONE';
}

export interface TopicKnowledgeReading {
  readonly id: string;
  readonly status: string;
  readonly version: number;
  readonly firstFormed: string;
  readonly lastRevised: string;
  /** The present reliance gate (0200): NONE, REVIEW_PENDING or NO_REMAINING_SUPPORT; null when the server has none. */
  readonly evidenceChange: string | null;
  /** The Reading's own words, served only while `evidenceChange` is NONE; null otherwise. */
  readonly statement: string | null;
  /** How many open gaps name it (their words are QANDEEL's planning text and are never shown). */
  readonly openGapCount: number;
  /** D-CTKL-10: the Readings it was formed as bearing on (1..8, never itself); null when none. */
  readonly relatedReadingIds: readonly string[] | null;
}

export interface TopicKnowledgePage {
  readonly asOf: string;
  readonly thread: { readonly id: string; readonly name: TopicKnowledgeName };
  /** Every Reading currently bound to the topic (the whole set, not this page). */
  readonly readingCount: number;
  readonly readings: readonly TopicKnowledgeReading[];
  /**
   * D-CTKL-14: the cursor of the next page (pass it back as `after`), null on the last page, or `undefined` when the
   * server does not speak the cursor (0213): the walk then continues by offset.
   */
  readonly nextAfter: string | null | undefined;
}

/** One page request: the first page, the next page by the served cursor, or (a server without the cursor) by offset. */
export type TopicKnowledgePageRequest =
  | { readonly kind: 'FIRST' }
  | { readonly kind: 'AFTER'; readonly after: string }
  | { readonly kind: 'OFFSET'; readonly offset: number };

/** The page size asked for: the server's own default (0213 / 0219: 1..64, default 32). A page, never a cap. */
export const TOPIC_KNOWLEDGE_PAGE_SIZE = 32;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** 0219's cursor, version 1: 'k1.' + a positive revision (no leading zero, at most 18 digits) + '.' + the Reading id. */
const CURSOR = /^k1\.[1-9][0-9]{0,17}\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/u;
const NAME_SOURCES: readonly TopicKnowledgeName['source'][] = ['USER_ALIAS', 'QANDEEL_NAME', 'GROUNDING_WORDING', 'NONE'];
const PAGE_KEYS_V1 = ['as_of', 'thread', 'sessions', 'relations', 'reading_count', 'readings'] as const;
const PAGE_KEYS_V2 = [...PAGE_KEYS_V1, 'next_after'] as const;
const READING_KEYS = [
  'id', 'type', 'domain', 'origin', 'scope', 'status', 'version', 'firstFormed', 'lastRevised', 'evidenceChange', 'statement',
  'assumptions', 'disconfirmingConditions', 'appearances', 'lineage', 'evidence', 'contests', 'confidence', 'openGaps',
  'competingReadingIds', 'relatedReadingIds',
] as const;
const MAX_RELATED = 8;

const record = (value: unknown): Record<string, unknown> | null =>
  (value === null || typeof value !== 'object' || Array.isArray(value) ? null : value as Record<string, unknown>);
const exact = (value: unknown, keys: readonly string[]): Record<string, unknown> | null => {
  const row = record(value);
  if (row === null) return null;
  const present = Object.keys(row);
  return present.length === keys.length && present.every((key) => keys.includes(key)) ? row : null;
};
const instant = (value: unknown): value is string => typeof value === 'string' && value !== '' && !Number.isNaN(Date.parse(value));
const text = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const uuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
const arrayOf = (value: unknown, each: (item: unknown) => boolean): boolean => Array.isArray(value) && value.every(each);

function decodeName(value: unknown): TopicKnowledgeName | null {
  const name = exact(value, ['text', 'source']);
  if (name === null) return null;
  const source = NAME_SOURCES.find((candidate) => candidate === name.source);
  if (source === undefined) return null;
  if (source === 'NONE' ? name.text !== null : !text(name.text)) return null;
  return { text: source === 'NONE' ? null : name.text as string, source };
}

/** The Readings a Reading was formed as bearing on: null, or 1..8 distinct ids, never itself (0213 §7d). */
function decodeRelated(value: unknown, self: string): readonly string[] | null | undefined {
  if (value === null) return null;
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_RELATED) return undefined;
  const seen = new Set<string>();
  for (const id of value) {
    if (!uuid(id) || id === self || seen.has(id)) return undefined;
    seen.add(id);
  }
  return Array.from(seen);
}

function decodeReading(value: unknown): TopicKnowledgeReading | null {
  const row = exact(value, READING_KEYS);
  if (row === null || !uuid(row.id) || !text(row.status) || !text(row.type) || !text(row.domain) || !text(row.origin) || !text(row.scope)) return null;
  if (typeof row.version !== 'number' || !Number.isSafeInteger(row.version) || row.version < 1) return null;
  if (!instant(row.firstFormed) || !instant(row.lastRevised)) return null;
  if (row.evidenceChange !== null && !text(row.evidenceChange)) return null;
  // The 0200 gate as the server applies it: words only while the Reading is relied on.
  if (row.statement !== null && (!text(row.statement) || row.evidenceChange !== 'NONE')) return null;
  const strings = (item: unknown) => typeof item === 'string';
  if (!arrayOf(row.assumptions, strings) || !arrayOf(row.disconfirmingConditions, strings)) return null;
  const objects = (item: unknown) => record(item) !== null;
  if (!arrayOf(row.appearances, objects) || !arrayOf(row.lineage, objects) || !arrayOf(row.evidence, objects) || !arrayOf(row.contests, objects)) return null;
  if (row.confidence !== null && record(row.confidence) === null) return null;
  if (!arrayOf(row.openGaps, (gap) => uuid(record(gap)?.id))) return null;
  if (row.competingReadingIds !== null && !arrayOf(row.competingReadingIds, uuid)) return null;
  const related = decodeRelated(row.relatedReadingIds, row.id);
  if (related === undefined) return null;
  return {
    id: row.id,
    status: row.status,
    version: row.version,
    firstFormed: row.firstFormed,
    lastRevised: row.lastRevised,
    evidenceChange: row.evidenceChange as string | null,
    statement: row.statement as string | null,
    openGapCount: (row.openGaps as unknown[]).length,
    relatedReadingIds: related,
  };
}

/**
 * One page as served for `threadId` and asked with `limit`, or null. A cursor is accepted only when the page is full and it
 * is the formation key of the page's own last Reading; anything else is refused.
 */
export function decodeTopicKnowledgePage(value: unknown, threadId: string, limit: number): TopicKnowledgePage | null {
  const page = exact(value, PAGE_KEYS_V2) ?? exact(value, PAGE_KEYS_V1);
  if (page === null || !instant(page.as_of) || !count(page.reading_count) || !Array.isArray(page.readings) || page.readings.length > limit) return null;
  if (!Array.isArray(page.sessions) || !Array.isArray(page.relations)) return null;
  const thread = exact(page.thread, ['id', 'name', 'origin']);
  if (thread === null || thread.id !== threadId) return null;
  const name = decodeName(thread.name);
  if (name === null) return null;
  // ISR-01 B-2 / DEC-14 (migration 0255): a topic kept after its founding conversation was deleted has no origin (null).
  if (thread.origin !== null) {
    const origin = exact(thread.origin, ['sessionId', 'sp']);
    if (origin === null || !uuid(origin.sessionId) || typeof origin.sp !== 'number' || !Number.isSafeInteger(origin.sp) || origin.sp < 1) return null;
  }
  const readings: TopicKnowledgeReading[] = [];
  const seen = new Set<string>();
  for (const item of page.readings) {
    const reading = decodeReading(item);
    if (reading === null || seen.has(reading.id)) return null;
    seen.add(reading.id);
    readings.push(reading);
  }
  let nextAfter: string | null | undefined;
  if (!('next_after' in page)) nextAfter = undefined;
  else if (page.next_after === null) nextAfter = null;
  else {
    const key = typeof page.next_after === 'string' ? CURSOR.exec(page.next_after) : null;
    const last = readings[readings.length - 1];
    if (key === null || last === undefined || readings.length !== limit || key[1] !== last.id) return null;
    nextAfter = page.next_after as string;
  }
  return { asOf: page.as_of, thread: { id: threadId, name }, readingCount: page.reading_count, readings, nextAfter };
}

/** The query of one page request (the cursor passed back exactly as served). */
export function topicKnowledgeQuery(request: TopicKnowledgePageRequest, limit: number = TOPIC_KNOWLEDGE_PAGE_SIZE): string {
  if (request.kind === 'AFTER') return `?limit=${limit}&after=${encodeURIComponent(request.after)}`;
  if (request.kind === 'OFFSET') return `?limit=${limit}&offset=${request.offset}`;
  return `?limit=${limit}`;
}
