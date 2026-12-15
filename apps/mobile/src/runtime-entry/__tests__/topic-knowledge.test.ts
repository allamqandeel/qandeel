/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 — E-C on the client (amendment C-3, C-7; D-CTKL-10 / D-CTKL-14): the page at the
 * trust boundary, the owner-scoped transport, the complete walk (cursor, else offset) and the Reading relations over it.
 */
import { decodeTopicKnowledgePage, topicKnowledgeQuery } from '../conversation/topic-knowledge-wire';
import { CurrentPersonalWorldApiClient } from '..';
import type { RuntimeHttpFetch } from '../conversation/conversation-session-api';
import { continueTopicKnowledgeWalk, relatedReadingsOf, topicKnowledgeRereadTarget, type TopicKnowledgeWalk } from '../../conversation/topic-knowledge';
import { createCurrentPersonalWorldController } from '../../conversation/current-personal-world-controller';

const THREAD = '0f0e0d0c-0b0a-4909-8807-060504030201';
const SESSION = '11111111-2222-4333-8444-555555555555';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function readingRow(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: id(n), type: 'INTERPRETATION', domain: 'WORK', origin: 'QANDEEL', scope: 'USER', status: 'ACTIVE', version: 1,
    firstFormed: '2026-12-01T10:00:00.000Z', lastRevised: '2026-12-01T10:00:00.000Z', evidenceChange: 'NONE',
    statement: `Reading ${n}`, assumptions: [], disconfirmingConditions: [],
    appearances: [{ sessionId: SESSION, boundSp: 2, at: '2026-12-01T10:00:00.000Z' }],
    lineage: [{ kind: 'CREATED', fromStatus: null, toStatus: 'ACTIVE', fromVersion: null, toVersion: 1, sessionId: SESSION, sp: 2, at: '2026-12-01T10:00:00.000Z' }],
    evidence: [{ id: 'memory:1', role: 'SUPPORTING', standing: 'CURRENT' }], contests: [], confidence: null, openGaps: [],
    competingReadingIds: [], relatedReadingIds: null,
    ...overrides,
  };
}
function pageBody(readings: unknown[], options: { readonly count?: number; readonly nextAfter?: string | null; readonly v1?: boolean; readonly thread?: string } = {}) {
  const body: Record<string, unknown> = {
    as_of: '2026-12-05T09:00:00.000Z',
    thread: { id: options.thread ?? THREAD, name: { text: 'العمل', source: 'QANDEEL_NAME' }, origin: { sessionId: SESSION, sp: 2 } },
    sessions: [{ sessionId: SESSION, firstSp: 2, lastSp: 4, firstAt: '2026-12-01T10:00:00.000Z', startedAt: '2026-12-01T09:00:00.000Z' }],
    relations: [], reading_count: options.count ?? readings.length, readings,
  };
  if (options.v1 !== true) body.next_after = options.nextAfter ?? null;
  return body;
}
const key = (revision: number, n: number) => `k1.${revision}.${id(n)}`;

describe('E-C at the trust boundary', () => {
  it('decodes a 0219 page (with its cursor) and a 0213 page (no cursor: the walk continues by offset)', () => {
    const v2 = decodeTopicKnowledgePage(pageBody([readingRow(1), readingRow(2)], { count: 5, nextAfter: key(7, 2) }), THREAD, 2);
    expect(v2).toMatchObject({ thread: { id: THREAD, name: { text: 'العمل', source: 'QANDEEL_NAME' } }, readingCount: 5, nextAfter: key(7, 2) });
    expect(v2!.readings.map((r) => r.id)).toEqual([id(1), id(2)]);
    expect(v2!.readings[0]).toEqual({ id: id(1), status: 'ACTIVE', version: 1, firstFormed: '2026-12-01T10:00:00.000Z', lastRevised: '2026-12-01T10:00:00.000Z', evidenceChange: 'NONE', statement: 'Reading 1', openGapCount: 0, relatedReadingIds: null });
    expect(decodeTopicKnowledgePage(pageBody([readingRow(1)], { v1: true }), THREAD, 32)!.nextAfter).toBeUndefined();
  });

  // ISR-01 Final Corrective Round (B-2 / DEC-14, migration 0257): a topic kept after its founding conversation was deleted.
  it('decodes the page of a kept topic whose origin was erased (null); an origin that is neither null nor whole is refused', () => {
    const body = pageBody([readingRow(1)]);
    const thread = body.thread as Record<string, unknown>;
    expect(decodeTopicKnowledgePage({ ...body, thread: { ...thread, origin: null } }, THREAD, 32)).toMatchObject({ thread: { id: THREAD } });
    expect(decodeTopicKnowledgePage({ ...body, thread: { ...thread, origin: { sessionId: SESSION } } }, THREAD, 32)).toBeNull();
    expect(decodeTopicKnowledgePage({ ...body, thread: { ...thread, origin: 'x' } }, THREAD, 32)).toBeNull();
  });

  it('keeps a withheld Reading without words, counts its gaps, and keeps its relations', () => {
    const page = decodeTopicKnowledgePage(pageBody([
      readingRow(1, { evidenceChange: 'REVIEW_PENDING', statement: null, openGaps: [{ id: id(90), informationNeeded: null, whyItMatters: null }], relatedReadingIds: [id(2), id(3)] }),
    ]), THREAD, 32)!;
    expect(page.readings[0]).toMatchObject({ statement: null, evidenceChange: 'REVIEW_PENDING', openGapCount: 1, relatedReadingIds: [id(2), id(3)] });
  });

  it.each([
    ['another topic\'s answer', pageBody([readingRow(1)], { thread: id(77) })],
    ['an unknown key', { ...pageBody([readingRow(1)]), extra: true }],
    ['an unknown Reading key', pageBody([{ ...readingRow(1), selectedBy: 'RECENT' }])],
    ['a duplicate Reading', pageBody([readingRow(1), readingRow(1)])],
    ['words the 0200 gate withholds', pageBody([readingRow(1, { evidenceChange: 'NO_REMAINING_SUPPORT' })])],
    ['a relation to itself', pageBody([readingRow(1, { relatedReadingIds: [id(1)] })])],
    ['a repeated relation', pageBody([readingRow(1, { relatedReadingIds: [id(2), id(2)] })])],
    ['an empty relation list', pageBody([readingRow(1, { relatedReadingIds: [] })])],
    ['more than eight relations', pageBody([readingRow(1, { relatedReadingIds: [2, 3, 4, 5, 6, 7, 8, 9, 10].map(id) })])],
    ['a cursor on a short page', pageBody([readingRow(1)], { nextAfter: key(3, 1) })],
    ['a cursor that is not its last Reading\'s key', pageBody([readingRow(1), readingRow(2)], { nextAfter: key(3, 1) })],
    ['a malformed cursor', pageBody([readingRow(1), readingRow(2)], { nextAfter: `k1.03.${id(2)}` })],
  ])('refuses %s whole (never a shorter list)', (_name, body) => {
    expect(decodeTopicKnowledgePage(body, THREAD, 2)).toBeNull();
  });

  it('refuses more Readings than were asked for', () => {
    expect(decodeTopicKnowledgePage(pageBody([readingRow(1), readingRow(2), readingRow(3)]), THREAD, 2)).toBeNull();
  });

  it('asks the first page with no position, a next page by the served cursor exactly, or by offset', () => {
    expect(topicKnowledgeQuery({ kind: 'FIRST' })).toBe('?limit=32');
    expect(topicKnowledgeQuery({ kind: 'AFTER', after: key(42, 3) })).toBe(`?limit=32&after=${encodeURIComponent(key(42, 3))}`);
    expect(topicKnowledgeQuery({ kind: 'OFFSET', offset: 64 })).toBe('?limit=32&offset=64');
  });
});

describe('E-C transport (owner-scoped, through the identity-bound seam)', () => {
  function transport(status: number, body: unknown) {
    const urls: string[] = [];
    const fetch: RuntimeHttpFetch = async (url) => { urls.push(url); return { ok: status >= 200 && status < 300, status, json: async () => body }; };
    return { urls, api: new CurrentPersonalWorldApiClient({ baseUrl: 'https://api.example', fetch }) };
  }
  it('reads the topic route and decodes the page; 404 (unowned or unknown) is unavailable; 401 is unauthenticated', async () => {
    const ok = transport(200, pageBody([readingRow(1)]));
    await expect(ok.api.topicKnowledge(THREAD, { kind: 'AFTER', after: key(9, 4) })).resolves.toMatchObject({ kind: 'READ', page: { readingCount: 1 } });
    expect(ok.urls).toEqual([`https://api.example/conversation/threads/${THREAD}/knowledge?limit=32&after=${encodeURIComponent(key(9, 4))}`]);
    await expect(transport(404, {}).api.topicKnowledge(THREAD, { kind: 'FIRST' })).resolves.toMatchObject({ kind: 'UNAVAILABLE' });
    await expect(transport(401, {}).api.topicKnowledge(THREAD, { kind: 'FIRST' })).resolves.toEqual({ kind: 'UNAUTHENTICATED' });
    await expect(transport(200, { nope: true }).api.topicKnowledge(THREAD, { kind: 'FIRST' })).resolves.toMatchObject({ kind: 'UNAVAILABLE', detail: 'a topic-knowledge page is malformed' });
  });

  it('a retired generation reads nothing', async () => {
    const ok = transport(200, pageBody([readingRow(1)]));
    let current = true;
    const world = createCurrentPersonalWorldController({ transport: ok.api, isCurrent: () => current });
    await expect(world.topicKnowledge(THREAD, { kind: 'FIRST' })).resolves.toMatchObject({ kind: 'READ' });
    current = false;
    await expect(world.topicKnowledge(THREAD, { kind: 'FIRST' })).resolves.toMatchObject({ kind: 'UNAVAILABLE' });
    expect(ok.urls).toHaveLength(1);
  });
});

/** A 0219 server over a topic whose Readings can form while it is walked: formation order, keyset cursor. */
function keysetServer(initial: number) {
  const formed: { n: number; revision: number }[] = Array.from({ length: initial }, (_unused, k) => ({ n: k + 1, revision: k + 1 }));
  return {
    form(n: number) { formed.push({ n, revision: formed.length + 100 }); },
    page(after: string | null, limit: number) {
      const from = after === null ? 0 : formed.findIndex((f) => key(f.revision, f.n) === after) + 1;
      const rows = formed.slice(from, from + limit);
      const last = rows[rows.length - 1];
      const next = from + limit < formed.length && last !== undefined ? key(last.revision, last.n) : null;
      return decodeTopicKnowledgePage(pageBody(rows.map((f) => readingRow(f.n)), { count: formed.length, nextAfter: next }), THREAD, limit)!;
    },
  };
}

describe('the walk (D-CTKL-14)', () => {
  it('by the cursor: complete while knowledge forms between pages - no duplicate, no miss, the fresh Reading read at the end', () => {
    const server = keysetServer(5);
    let walk = continueTopicKnowledgeWalk(null, server.page(null, 2));
    server.form(6);
    while (walk.next !== null) {
      if (walk.next.kind !== 'AFTER') throw new Error('a 0219 walk continues by its cursor');
      walk = continueTopicKnowledgeWalk(walk, server.page(walk.next.after, 2));
    }
    expect(walk.readings.map((r) => r.statement)).toEqual(['Reading 1', 'Reading 2', 'Reading 3', 'Reading 4', 'Reading 5', 'Reading 6']);
  });

  it('by offset (a server without the cursor): continues at the rows served, keeps a re-served Reading once with its newest state, ends at the count', () => {
    let walk: TopicKnowledgeWalk = continueTopicKnowledgeWalk(null, decodeTopicKnowledgePage(pageBody([readingRow(1), readingRow(2)], { v1: true, count: 4 }), THREAD, 2)!);
    expect(walk.next).toEqual({ kind: 'OFFSET', offset: 2 });
    walk = continueTopicKnowledgeWalk(walk, decodeTopicKnowledgePage(pageBody([readingRow(2, { version: 2, statement: 'Reading 2, revised' }), readingRow(3)], { v1: true, count: 4 }), THREAD, 2)!);
    expect(walk.readings.map((r) => r.statement)).toEqual(['Reading 1', 'Reading 2, revised', 'Reading 3']);
    // The offset form ends when the rows served reach the count - with one Reading unseen (record §7 item 9): the reason
    // the walk prefers the cursor whenever the server serves one.
    expect(walk.next).toBeNull();
    const short = continueTopicKnowledgeWalk(null, decodeTopicKnowledgePage(pageBody([readingRow(1)], { v1: true, count: 3 }), THREAD, 2)!);
    expect(short.next).toEqual({ kind: 'OFFSET', offset: 1 });
    expect(continueTopicKnowledgeWalk(short, decodeTopicKnowledgePage(pageBody([], { v1: true, count: 3 }), THREAD, 2)!).next).toBeNull();
  });

  it('a re-read walks as far as the person had read - to the end again when they had read it all', () => {
    const partial = continueTopicKnowledgeWalk(null, decodeTopicKnowledgePage(pageBody([readingRow(1), readingRow(2)], { count: 5, nextAfter: key(2, 2) }), THREAD, 2)!);
    expect(topicKnowledgeRereadTarget(partial)).toBe(2);
    const whole = continueTopicKnowledgeWalk(null, decodeTopicKnowledgePage(pageBody([readingRow(1)]), THREAD, 2)!);
    expect(topicKnowledgeRereadTarget(whole)).toBe(Number.POSITIVE_INFINITY);
    expect(topicKnowledgeRereadTarget(null)).toBe(0);
  });
});

describe('Reading to Reading (D-CTKL-10)', () => {
  it('resolves the related Readings the walk holds, in the order named; names the rest only by id, with no words', () => {
    const walk = continueTopicKnowledgeWalk(null, decodeTopicKnowledgePage(pageBody([
      readingRow(1, { relatedReadingIds: [id(3), id(99), id(2)] }), readingRow(2), readingRow(3),
    ]), THREAD, 32)!);
    const related = relatedReadingsOf(walk.readings[0], walk);
    expect(related.held.map((r) => r.id)).toEqual([id(3), id(2)]);
    expect(related.unresolved).toEqual([id(99)]);
    expect(relatedReadingsOf(walk.readings[1], walk)).toEqual({ held: [], unresolved: [] });
  });
});
