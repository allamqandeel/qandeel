/**
 * ISR-01 S1-D — the person's own deletion on the wire: the request each client sends (route, method, body, nothing else)
 * and how every answer of the contract is read. Synthetic ids only.
 */
import { requestUnderstandingDeletion } from '../conversation/understanding-deletion-wire';
import {
  ConversationCatalogApiClient, CurrentPersonalWorldApiClient, type RuntimeHttpFetch,
} from '..';

const TOPIC = '11111111-1111-4111-8111-111111111111';
const READING = '22222222-2222-4222-8222-222222222222';
const CONVERSATION = '33333333-3333-4333-8333-333333333333';
const COMMAND = '44444444-4444-4444-8444-444444444444';

type Call = { url: string; method: string; body: string | null; headers: Record<string, string> };
function http(responder: (call: Call) => { status: number; body: unknown }) {
  const calls: Call[] = [];
  const fetch: RuntimeHttpFetch = async (url, init) => {
    const call = { url, method: init?.method ?? 'GET', body: init?.body ?? null, headers: init?.headers ?? {} };
    calls.push(call);
    const { status, body } = responder(call);
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { calls, fetch };
}
const answering = (status: number, body: unknown) => http(() => ({ status, body }));

describe('ISR-01 S1-D — the deletion request', () => {
  it('POSTs the command id only, to the target route, with the item id in the path', async () => {
    const h = answering(200, { outcome: 'DELETED' });
    await requestUnderstandingDeletion({ baseUrl: 'https://api.test', fetch: h.fetch }, 'topics', TOPIC, COMMAND);
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].url).toBe(`https://api.test/understanding/deletions/topics/${TOPIC}`);
    expect(h.calls[0].method).toBe('POST');
    expect(h.calls[0].headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(h.calls[0].body as string)).toEqual({ commandId: COMMAND });
  });

  it('each client names its own target', async () => {
    const h = answering(200, { outcome: 'DELETED' });
    const world = new CurrentPersonalWorldApiClient({ baseUrl: 'https://api.test', fetch: h.fetch });
    const catalog = new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: h.fetch });
    await world.deleteTopic(TOPIC, COMMAND);
    await world.deleteReading(READING, COMMAND);
    await catalog.deleteConversation(CONVERSATION, COMMAND);
    expect(h.calls.map((call) => [call.method, call.url])).toEqual([
      ['POST', `https://api.test/understanding/deletions/topics/${TOPIC}`],
      ['POST', `https://api.test/understanding/deletions/readings/${READING}`],
      ['POST', `https://api.test/understanding/deletions/conversations/${CONVERSATION}`],
    ]);
    expect(h.calls.every((call) => JSON.parse(call.body as string).commandId === COMMAND)).toBe(true);
  });

  it.each([
    [200, { outcome: 'DELETED' }, { kind: 'DELETED', already: false }],
    [200, { outcome: 'ALREADY_DELETED' }, { kind: 'DELETED', already: true }],
    [404, { outcome: 'NOT_FOUND' }, { kind: 'NOT_FOUND' }],
    [400, { outcome: 'INVALID_REQUEST' }, { kind: 'INVALID' }],
    [401, {}, { kind: 'UNAUTHENTICATED' }],
    [403, {}, { kind: 'UNAUTHENTICATED' }],
    [503, { outcome: 'UNAVAILABLE' }, { kind: 'UNAVAILABLE', detail: 'server responded 503 UNAVAILABLE' }],
  ])('%i %j is read as %j', async (status, body, expected) => {
    const h = answering(status, body);
    expect(await requestUnderstandingDeletion({ baseUrl: 'https://api.test', fetch: h.fetch }, 'readings', READING, COMMAND)).toEqual(expected);
  });

  it('an answer that did not come from the deletion route is never read as deleted or gone', async () => {
    const read = (status: number, body: unknown) => requestUnderstandingDeletion({ baseUrl: 'https://api.test', fetch: answering(status, body).fetch }, 'conversations', CONVERSATION, COMMAND);
    // A 404 without the route's own NOT_FOUND (a server without the route) keeps the item: not known to be gone.
    expect((await read(404, { code: 'NO_ROUTE' })).kind).toBe('UNAVAILABLE');
    expect((await read(200, { outcome: 'SOMETHING_ELSE' })).kind).toBe('UNAVAILABLE');
    expect((await read(200, null)).kind).toBe('UNAVAILABLE');
    expect((await read(500, { outcome: 'DELETED' })).kind).toBe('UNAVAILABLE');
    const unreadable: RuntimeHttpFetch = async () => ({ ok: true, status: 200, json: async () => { throw new Error('not json'); } });
    expect((await requestUnderstandingDeletion({ baseUrl: 'https://api.test', fetch: unreadable }, 'topics', TOPIC, COMMAND)).kind).toBe('UNAVAILABLE');
    const offline: RuntimeHttpFetch = async () => { throw new Error('offline'); };
    expect(await requestUnderstandingDeletion({ baseUrl: 'https://api.test', fetch: offline }, 'topics', TOPIC, COMMAND)).toEqual({ kind: 'UNAVAILABLE', detail: 'offline' });
  });
});
