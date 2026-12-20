/**
 * ISR-01 Stage 3 (contract §2.5) — the person's corrections on the wire: the request each act sends (route, method, body,
 * nothing else) and how every answer is read (strictly; only 200 APPLIED is a change). Synthetic ids only.
 */
import {
  requestTopicCorrection, requestUnderstandingNotes, requestUnderstandingNoteSeen, requestUnitsMove,
} from '../conversation/knowledge-corrections-wire';

const T1 = '11111111-1111-4111-8111-111111111111';
const T2 = '22222222-2222-4222-8222-222222222222';
const NOTE = '33333333-3333-4333-8333-333333333333';
const CU = '44444444-4444-4444-8444-444444444444';

function fetchOf(status: number, body: unknown) {
  const calls: { url: string; init?: { method?: string; body?: string } }[] = [];
  const fetch = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
    calls.push({ url, init });
    return { status, ok: status >= 200 && status < 300, json: async () => body } as never;
  });
  return { config: { baseUrl: 'https://api.test', fetch }, calls };
}

describe('ISR-01 Stage 3 — the wire', () => {
  it('sends ONE request per act, the commandId and exactly the act\'s fields', async () => {
    const { config, calls } = fetchOf(200, { outcome: 'APPLIED' });
    await expect(requestTopicCorrection(config, T1, { kind: 'MERGE', intoThreadId: T2 }, 'c1')).resolves.toEqual({ kind: 'APPLIED', establishedThreadId: null });
    await requestTopicCorrection(config, T1, { kind: 'NOT_A_TOPIC' }, 'c2');
    await requestTopicCorrection(config, T1, { kind: 'REINSTATE' }, 'c3');
    await requestTopicCorrection(config, T1, { kind: 'SPLIT', subjects: [{ cuId: CU }], name: 'x' }, 'c4');
    await requestUnitsMove(config, [{ cuId: CU }], null, 'c5');
    expect(calls.map((c) => [c.url.replace('https://api.test', ''), c.init?.method, JSON.parse(c.init?.body ?? 'null')])).toEqual([
      [`/understanding/corrections/topics/${T1}/merge`, 'POST', { commandId: 'c1', intoThreadId: T2 }],
      [`/understanding/corrections/topics/${T1}/not-a-topic`, 'POST', { commandId: 'c2' }],
      [`/understanding/corrections/topics/${T1}/reinstate`, 'POST', { commandId: 'c3' }],
      [`/understanding/corrections/topics/${T1}/split`, 'POST', { commandId: 'c4', subjects: [{ cuId: CU }], name: 'x' }],
      ['/understanding/corrections/units/move', 'POST', { commandId: 'c5', subjects: [{ cuId: CU }], toThreadId: null }],
    ]);
  });

  it('reads strictly: only 200 APPLIED is a change; 409 is not now; 404 is gone only when the server says so', async () => {
    const answer = async (status: number, body: unknown) => requestTopicCorrection(fetchOf(status, body).config, T1, { kind: 'REINSTATE' }, 'c');
    expect(await answer(409, { outcome: 'NOT_NOW', reasonCode: 'DISCARD_LEGACY_WRITER_STOPPED' })).toEqual({ kind: 'NOT_NOW', outcome: 'NOT_NOW' });
    expect(await answer(404, { outcome: 'NOT_FOUND' })).toEqual({ kind: 'NOT_FOUND' });
    expect((await answer(404, { message: 'Cannot POST' })).kind).toBe('UNAVAILABLE');
    expect((await answer(200, { outcome: 'SHADOW_ONLY' })).kind).toBe('UNAVAILABLE');
    expect(await answer(401, {})).toEqual({ kind: 'UNAUTHENTICATED' });
  });

  it('the notes say whether the corrections exist: a 404 (flag off) and inactive are OFF; a malformed note is UNAVAILABLE', async () => {
    expect(await requestUnderstandingNotes(fetchOf(404, { outcome: 'NOT_FOUND' }).config)).toEqual({ kind: 'OFF' });
    expect(await requestUnderstandingNotes(fetchOf(200, { active: false, notes: [] }).config)).toEqual({ kind: 'OFF' });
    const note = { id: NOTE, kind: 'MERGE', threadId: T1, threadName: 'أ', relatedThreadId: T2, relatedThreadName: null, createdAt: '2026-12-20T10:00:00Z', seen: false };
    expect(await requestUnderstandingNotes(fetchOf(200, { active: true, notes: [note] }).config)).toEqual({ kind: 'READ', notes: [note] });
    expect((await requestUnderstandingNotes(fetchOf(200, { active: true, notes: [{ ...note, kind: 'NAME' }] }).config)).kind).toBe('UNAVAILABLE');
    expect(await requestUnderstandingNoteSeen(fetchOf(200, { outcome: 'ALREADY_SEEN' }).config, NOTE)).toBe(true);
    expect(await requestUnderstandingNoteSeen(fetchOf(404, { outcome: 'NOT_FOUND' }).config, NOTE)).toBe(false);
  });
});
