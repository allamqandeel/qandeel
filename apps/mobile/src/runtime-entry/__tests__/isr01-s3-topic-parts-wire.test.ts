/**
 * ISR-01 Stage 3, amendment 4 (world correction controls) — the wire: a topic's parts are read strictly, and an unnamed
 * split sends no name. Kept inside the runtime entry's own tests: a consumer reaches this layer only through its public
 * barrel, which deliberately does not export the wire. Synthetic ids only.
 */
import { requestTopicCorrection, requestTopicParts } from '../conversation/knowledge-corrections-wire';

const T1 = '11111111-1111-4111-8111-111111111111';
const CU1 = '44444444-4444-4444-8444-444444444441';

describe('amendment 4 — the wire', () => {
  function fetchOf(status: number, body: unknown) {
    const calls: { url: string; init?: { method?: string; body?: string } }[] = [];
    const fetch = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
      calls.push({ url, init });
      return { status, ok: status >= 200 && status < 300, json: async () => body } as never;
    });
    return { config: { baseUrl: 'https://api.test', fetch }, calls };
  }

  it('reads a topic\'s parts strictly; 404 (the flag off) and 409 (not active) are OFF', async () => {
    const ok = fetchOf(200, { parts: [{ cuId: CU1, text: 'نص', clipped: false }] });
    await expect(requestTopicParts(ok.config, T1)).resolves.toEqual({ kind: 'READ', parts: [{ cuId: CU1, text: 'نص', clipped: false }] });
    expect(ok.calls.map((c) => [c.url, c.init?.method])).toEqual([[`https://api.test/understanding/corrections/topics/${T1}/parts`, 'GET']]);
    await expect(requestTopicParts(fetchOf(404, { outcome: 'NOT_FOUND' }).config, T1)).resolves.toEqual({ kind: 'OFF' });
    await expect(requestTopicParts(fetchOf(409, { outcome: 'NOT_ACTIVE' }).config, T1)).resolves.toEqual({ kind: 'OFF' });
    expect((await requestTopicParts(fetchOf(200, { parts: [{ cuId: 'x', text: 'نص', clipped: false }] }).config, T1)).kind).toBe('UNAVAILABLE');
    expect((await requestTopicParts(fetchOf(503, {}).config, T1)).kind).toBe('UNAVAILABLE');
  });

  it('an unnamed split sends no name (the server establishes it unnamed); a named one sends it', async () => {
    const { config, calls } = fetchOf(200, { outcome: 'APPLIED' });
    await requestTopicCorrection(config, T1, { kind: 'SPLIT', subjects: [{ cuId: CU1 }], name: null }, 'c1');
    await requestTopicCorrection(config, T1, { kind: 'SPLIT', subjects: [{ cuId: CU1 }], name: 'شغل' }, 'c2');
    expect(calls.map((c) => JSON.parse(c.init?.body ?? 'null'))).toEqual([
      { commandId: 'c1', subjects: [{ cuId: CU1 }] }, { commandId: 'c2', subjects: [{ cuId: CU1 }], name: 'شغل' }]);
  });
});
