/**
 * SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B (the Product Owner's CP-1 / CP-2 authorization, 2026-12-03: "A page size of 50 is
 * approved. A permanent cap of 50 conversations is not approved.") — the client of one topic's conversations, headless.
 * It GETs the caller's own page on the identity-bound seam (the topic and the served cursor, nothing naming the person),
 * hands a page over exactly as served, and refuses a page that is not one: too many rows, a row twice, out of order, a
 * malformed row, or a continuation that is not exactly the key of a FULL page's last row. A refused page is a transport
 * failure, never a shorter list. The controller answers only while it is live.
 */
import { CurrentPersonalWorldApiClient, TOPIC_CONVERSATIONS_PAGE_SIZE, type RuntimeHttpFetch } from '../../runtime-entry';
import { createCurrentPersonalWorldController } from '../current-personal-world-controller';

const BASE = 'https://api.test';
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = (n: number) => new Date(Date.UTC(2026, 10, 30) - n * 60_000).toISOString();
const row = (n: number, over: Record<string, unknown> = {}) => ({ sessionId: uuid(n), latestSp: 3, latestAt: at(n), title: null, opening: `Opening ${n}`, covered: true, ...over });
const rows = (count: number) => Array.from({ length: count }, (_unused, n) => row(n));
const cursorOf = (n: number) => ({ afterLatestAt: at(n), afterSessionId: uuid(n) });

function fetchOf(status: number, body: unknown, calls: string[] = []): RuntimeHttpFetch {
  return async (url, init) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
}
const page = (body: unknown, status = 200) => new CurrentPersonalWorldApiClient({ baseUrl: BASE, fetch: fetchOf(status, body) }).topicConversations('thread-1', null);

describe('CurrentPersonalWorldApiClient.topicConversations', () => {
  it('asks the first page with no cursor and each next page with the served cursor exactly, on the topic\'s own route', async () => {
    const calls: string[] = [];
    const client = new CurrentPersonalWorldApiClient({ baseUrl: BASE, fetch: fetchOf(200, { conversations: [], next: null }, calls) });
    await client.topicConversations('thread/1', null);
    await client.topicConversations('thread-1', cursorOf(49));
    expect(calls).toEqual([
      `GET ${BASE}/conversation/personal-world/threads/thread%2F1/conversations`,
      `GET ${BASE}/conversation/personal-world/threads/thread-1/conversations?afterLatestAt=${encodeURIComponent(at(49))}&afterSessionId=${uuid(49)}`,
    ]);
    expect(TOPIC_CONVERSATIONS_PAGE_SIZE).toBe(50);
  });

  it('hands a full page and its continuation over exactly as served, and a last page with none', async () => {
    const full = await page({ conversations: rows(50), next: cursorOf(49) });
    expect(full).toEqual({ kind: 'READ', page: { conversations: rows(50), next: cursorOf(49) } });
    const last = await page({ conversations: [row(0, { title: 'A title', opening: null, covered: false })], next: null });
    expect(last).toEqual({ kind: 'READ', page: { conversations: [row(0, { title: 'A title', opening: null, covered: false })], next: null } });
    // Equal instants are ordered by the Session id, ascending.
    const tied = [row(1, { latestAt: at(0) }), row(2, { latestAt: at(0) })];
    expect(await page({ conversations: tied, next: null })).toMatchObject({ kind: 'READ' });
  });

  it.each([
    ['more than a page', { conversations: rows(51), next: null }],
    ['a conversation twice', { conversations: [row(0), row(0)], next: null }],
    ['older before newer', { conversations: [row(1), row(0)], next: null }],
    ['a tie out of Session order', { conversations: [row(2, { latestAt: at(0) }), row(1, { latestAt: at(0) })], next: null }],
    ['a continuation on a page that is not full', { conversations: rows(3), next: cursorOf(2) }],
    ['a continuation that is not the last row\'s key', { conversations: rows(50), next: cursorOf(48) }],
    ['a continuation with an extra key', { conversations: rows(50), next: { ...cursorOf(49), limit: 50 } }],
    ['an unknown page key', { conversations: [], next: null, total: 0 }],
    ['a row with an unknown key', { conversations: [row(0, { userId: uuid(9) })], next: null }],
    ['a Session id that is not one', { conversations: [row(0, { sessionId: 'session-1' })], next: null }],
    ['a position below one', { conversations: [row(0, { latestSp: 0 })], next: null }],
    ['a position that is not an integer', { conversations: [row(0, { latestSp: 2.5 })], next: null }],
    ['an instant that is not one', { conversations: [row(0, { latestAt: 'yesterday' })], next: null }],
    ['blank words', { conversations: [row(0, { title: '  ' })], next: null }],
    ['a coverage that is not a boolean', { conversations: [row(0, { covered: 'yes' })], next: null }],
    ['not a page at all', []],
  ])('refuses %s as UNAVAILABLE (never a shorter list)', async (_name, body) => {
    expect(await page(body)).toEqual({ kind: 'UNAVAILABLE', detail: 'a topic-conversations page is malformed' });
  });

  it('says UNAUTHENTICATED on 401 / 403 and UNAVAILABLE on any other failure', async () => {
    expect(await page({}, 401)).toEqual({ kind: 'UNAUTHENTICATED' });
    expect(await page({}, 403)).toEqual({ kind: 'UNAUTHENTICATED' });
    expect(await page({}, 404)).toEqual({ kind: 'UNAVAILABLE', detail: 'server responded 404' });
    const thrown = new CurrentPersonalWorldApiClient({ baseUrl: BASE, fetch: async () => { throw new Error('offline'); } });
    expect(await thrown.topicConversations('thread-1', null)).toEqual({ kind: 'UNAVAILABLE', detail: 'offline' });
  });
});

describe('the controller\'s topic conversations', () => {
  it('passes a page through while live; answers UNAVAILABLE once superseded or retired, or with a transport that has no such read', async () => {
    const served = { conversations: rows(2), next: null };
    const transport = new CurrentPersonalWorldApiClient({ baseUrl: BASE, fetch: fetchOf(200, served) });
    let current = true;
    const live = createCurrentPersonalWorldController({ transport, isCurrent: () => current });
    expect(await live.topicConversations('thread-1', null)).toEqual({ kind: 'READ', page: served });
    current = false;
    expect(await live.topicConversations('thread-1', null)).toMatchObject({ kind: 'UNAVAILABLE' });
    current = true;
    live.retire();
    expect(await live.topicConversations('thread-1', null)).toMatchObject({ kind: 'UNAVAILABLE' });
    const bare = createCurrentPersonalWorldController({ transport: { read: transport.read.bind(transport) }, isCurrent: () => true });
    expect(await bare.topicConversations('thread-1', null)).toMatchObject({ kind: 'UNAVAILABLE' });
  });
});
