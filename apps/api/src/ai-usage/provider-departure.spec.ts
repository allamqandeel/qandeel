import { createServer, request as httpRequest, type Server } from 'node:http';
import { Agent as HttpAgent } from 'node:http';
import type { Agent as HttpsAgent } from 'node:https';
import type { AddressInfo } from 'node:net';
import { liveCallKeepAliveFetch } from '../http-transport/live-call-keep-alive-fetch';
import { AiProviderCallAccounting, type AiProviderCallSettleRecord, type KnowledgeStands } from './ai-provider-call-accounting';
import { knowledgeChanged, runWithAiUsageAttribution } from './ai-usage-attribution';
import { ABSENT_AI_USAGE } from './ai-usage.types';
import { departureOf, KNOWLEDGE_CHECK_FRESH_MS, providerFetch, runWithDeparture } from './provider-departure';

// Protection & Memory Control (0323): what really reaches a server (loopback only) when the permission changed between the check and the sending.
const USER = '11111111-1111-4111-8111-111111111111';
const late = () => performance.now() - KNOWLEDGE_CHECK_FRESH_MS - 1;
const busy = (ms: number) => { const end = performance.now() + ms; while (performance.now() < end) { /* the process is busy */ } };

// Jest runs a spec in its own realm; fetch, and the connections it uses, are the process's.
const POOL = Symbol.for('undici.globalDispatcher.1');
const realm = (fetch.constructor as unknown as (code: string) => () => Record<symbol, unknown>)('return globalThis')();
beforeAll(async () => {
  await fetch('data:,').catch(() => undefined);
  (globalThis as unknown as Record<symbol, unknown>)[POOL] = realm[POOL];
});

let server: Server;
let url: string;
let received: string[];
beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => { body += chunk.toString(); });
    req.on('end', () => { received.push(body); res.end('ok'); });
  });
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  url = `127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterAll(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));
beforeEach(() => { received = []; });

const agent = new HttpAgent({ keepAlive: true });
afterAll(() => { agent.destroy(); });
const TRANSPORTS: [string, () => string, typeof fetch][] = [
  ['every request', () => `http://${url}`, providerFetch],
  // Its request function is node:http here (no certificate); the rest is what runs in a call.
  ['the call\'s own', () => `https://${url}`, liveCallKeepAliveFetch(agent as unknown as HttpsAgent, (target, options, callback) =>
    httpRequest(new URL(String(target).replace('https:', 'http:')), options, callback))],
];

describe.each(TRANSPORTS)('the last instant before a request leaves: %s', (_name, address, transport) => {
  const send = () => transport(address(), { method: 'POST', body: 'words' });

  it('in time, it leaves with no further question; without a time to hold it to, too', async () => {
    const ask = jest.fn(async () => true);
    expect(await (await runWithDeparture(departureOf(performance.now(), ask), send)).text()).toBe('ok');
    expect(await (await send()).text()).toBe('ok');
    expect(ask).not.toHaveBeenCalled();
    expect(received).toEqual(['words', 'words']);
  });

  it('too late, it asks again: refused, nothing of it reaches the server; allowed, it leaves once', async () => {
    const refused = departureOf(late(), async () => false);
    await expect(runWithDeparture(refused, send)).rejects.toThrow('REQUEST_MAY_NOT_LEAVE');
    const unknown = departureOf(late(), async () => { throw new Error('the database is away'); });
    await expect(runWithDeparture(unknown, send)).rejects.toThrow('REQUEST_MAY_NOT_LEAVE');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect([received, refused.unsent, unknown.unsent]).toEqual([[], true, true]);
    const allowed = departureOf(late(), jest.fn(async () => true));
    expect(await (await runWithDeparture(allowed, send)).text()).toBe('ok');
    expect([received, allowed.unsent]).toEqual([['words'], false]);
  });

  it('a process busy between the check and the connection does not carry it past its time; NEGATIVE CONTROL: with nothing to hold it to, it does', async () => {
    const held = runWithDeparture(departureOf(performance.now(), async () => false), send).catch((error: Error) => error.message);
    busy(KNOWLEDGE_CHECK_FRESH_MS + 50);
    expect(await held).toBe('REQUEST_MAY_NOT_LEAVE');
    expect(received).toEqual([]);
    const free = send();
    busy(KNOWLEDGE_CHECK_FRESH_MS + 50);
    await free;
    expect(received).toEqual(['words']);
  });

  it('one that never gets an answer in time does not leave', async () => {
    const slow = departureOf(late(), async () => { busy(KNOWLEDGE_CHECK_FRESH_MS + 1); return true; });
    await expect(runWithDeparture(slow, send)).rejects.toThrow('REQUEST_MAY_NOT_LEAVE');
    expect(received).toEqual([]);
  });
});

describe('two servers and one ledger', () => {
  /** The database: one permission, asked by this server and changed by the other. */
  function database() {
    let head = 1;
    const settled: AiProviderCallSettleRecord[] = [];
    const answer = (epoch: number | null | undefined): KnowledgeStands => ({ stands: (epoch ?? 1) === head, epoch: head });
    const accounting = new AiProviderCallAccounting({
      begin: async (record) => answer(record.knowledgeEpoch), settle: async (record) => { settled.push(record); return answer(record.knowledgeEpoch); },
    });
    return { accounting, settled, changedElsewhere: () => { head += 1; } };
  }
  const track = (accounting: AiProviderCallAccounting, before: () => void) => accounting.track(
    { provider: 'OPENAI', requestedModel: 'm-1', featureFamily: 'CONVERSATION_REPLY' },
    async () => { const sent = providerFetch(`http://${url}`, { method: 'POST', body: 'words' }); before(); return (await sent).text(); }, () => ABSENT_AI_USAGE);

  it('withdrawn on the other server after the check and before the sending: the provider receives nothing, and the attempt is recorded as never sent', async () => {
    const db = database();
    const outcome = await runWithAiUsageAttribution({ userId: USER }, () => track(db.accounting, () => { busy(KNOWLEDGE_CHECK_FRESH_MS + 50); db.changedElsewhere(); })
      .then(() => 'answered', () => knowledgeChanged()));
    expect(outcome).toBe(true);
    expect(received).toEqual([]);
    expect(db.settled.map((one) => one.outcome)).toEqual(['CANCELLED_BEFORE_PROVIDER']);
  });

  it('nothing changed: the same delay costs one more question and the request goes', async () => {
    const db = database();
    expect(await runWithAiUsageAttribution({ userId: USER }, () => track(db.accounting, () => { busy(KNOWLEDGE_CHECK_FRESH_MS + 50); }))).toBe('ok');
    expect(received).toEqual(['words']);
    expect(db.settled.map((one) => one.outcome)).toEqual(['SUCCEEDED']);
  });
});
