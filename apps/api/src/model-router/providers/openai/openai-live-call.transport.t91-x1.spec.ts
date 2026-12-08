// RECOVERY-01 Task 9.1 (T91-X1 evidence review): the live call's brain through the ACTUAL router and transport - the router
// the live call composes (`OpenAIModelRouter.forLiveCall`), its accounted stream, the real OpenAI SDK (its fetch, its SSE
// parser, its stream iterator) and a real socket - with only the provider replaced by a loopback endpoint on 127.0.0.1.
// Real clock, production bounds. No network beyond loopback, no OpenAI call, no paid call (run under the deny-all guard).
//
// The five ways an attempt ends without an answer, told apart:
//   deadline expiry      the router's own bound (first token, whole)  → TIMEOUT (a first-token stall is retried once)
//   provider refusal     an HTTP error, or the model declining        → PERMANENT / REFUSAL, never retried
//   genuine unknown end  the provider closes without a terminal event → UNKNOWN, never retried
//   user cancellation    the caller's signal (barge-in, a call ending) → INTERRUPTED, never retried
//   reply supersession   the next committed turn closes the reply: the same caller signal (proven on the call itself in
//                        conversation/live-call-brain-transport.t91-x1.spec.ts)
import OpenAI from 'openai';
import { CorrelationService } from '../../../observability/correlation.service';
import { TelemetryService } from '../../../observability/telemetry.service';
import { AiProviderCallAccounting, type AiProviderCallSettleRecord } from '../../../ai-usage/ai-provider-call-accounting';
import { runWithAiUsageAttribution } from '../../../ai-usage/ai-usage-attribution';
import { CALL_CONTEXT_POLICY } from '../../../conversation/live-call-reply.service';
import { ModelRouterProviderError, type ModelRouterRequest, type ModelRouterStreamResult } from '../../model-router.types';
import { OpenAIModelRouter } from './openai-model-router';
import { OPENAI_LIVE_CALL } from './openai-model-router.config';
import {
  LoopbackOpenAIResponses, loopbackCompleted, loopbackIncomplete, loopbackRefusalDelta, loopbackTextDelta, type LoopbackBehaviour,
} from './testing/loopback-openai-responses.server';

const USER = '11111111-1111-4111-8111-111111111111';
const ENV = { OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'loopback-test-only' };
const FIRST = 'Hello, good to hear you today. ';
const SECOND = 'How was your day so far?';
const answer = (headersAfterMs = 300, firstDeltaAfterMs = 200): LoopbackBehaviour => ({
  kind: 'stream', headersAfterMs, steps: [{ waitMs: firstDeltaAfterMs }, { event: loopbackTextDelta(FIRST) }, { waitMs: 50 }, { event: loopbackTextDelta(SECOND) }, { event: loopbackCompleted }],
});
/** The handoff's failure: headers at ~330 ms, then nothing (n 135 / n 163). */
const STALL: LoopbackBehaviour = { kind: 'stream', headersAfterMs: 330, steps: [{ hang: true }] };

const server = new LoopbackOpenAIResponses();
const saved: Record<string, string | undefined> = {};
beforeAll(async () => {
  for (const [name, value] of Object.entries(ENV)) { saved[name] = process.env[name]; process.env[name] = value; }
  await server.start();
});
afterAll(async () => {
  await server.stop();
  for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
});
afterEach(() => { jest.restoreAllMocks(); server.reset(); });

function liveCallRouter() {
  const settled: AiProviderCallSettleRecord[] = [];
  const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async (record) => { settled.push(record); } });
  const telemetry = new TelemetryService(new CorrelationService());
  const outcomes = jest.spyOn(telemetry, 'recordOperationalOutcome');
  const router = OpenAIModelRouter.forLiveCall(telemetry, accounting, server.fetch);
  const attemptOutcomes = () => outcomes.mock.calls.filter(([domain, kind]) => domain === 'MODEL_PROVIDER_ATTEMPT' && kind === 'fail').map(([, , reason]) => reason);
  return { router, settled, attemptOutcomes };
}

const request: ModelRouterRequest = {
  task: 'CONVERSATIONAL_RESPONSE', path: 'FAST', complexity: 'LOW', behavioralGuidance: 'You are Qandeel.',
  context: [{ role: 'USER', content: 'hello' }], locale: 'en', modality: 'TEXT',
  latencyBudgetMs: CALL_CONTEXT_POLICY.latencyBudgetMs, costBudget: 'LOW', safetyLevel: 'STANDARD',
};

async function reply(h: ReturnType<typeof liveCallRouter>, signal?: AbortSignal) {
  const released: { piece: string; atMs: number }[] = [];
  server.mark();
  const started = Date.now();
  let result: ModelRouterStreamResult | null = null;
  let error: unknown = null;
  try {
    result = await runWithAiUsageAttribution({ userId: USER }, () => h.router.stream(request, {
      safetyGuided: false, signal, onRelease: (piece) => { released.push({ piece, atMs: Date.now() - started }); },
    }));
  } catch (caught) {
    error = caught;
  }
  return { result, error, endedMs: Date.now() - started, released, requests: [...server.requests] };
}

const failureOf = (error: unknown) => (error instanceof ModelRouterProviderError ? error.failure : String(error));
const ledger = (settled: AiProviderCallSettleRecord[]) => settled.map((r) => `${r.outcome}/${r.end?.termination ?? '-'}/${r.end?.outputReceived ? 'output' : 'none'}`);
const near = (value: number | null, target: number, slackMs = 250) => value !== null && value >= target - 20 && value <= target + slackMs;
/**
 * When the provider's side saw the connection close (null: not within 3 s). An abort ends the attempt at once; undici frees
 * the socket shortly after (measured, not assumed: the provider may keep generating until then).
 */
async function closedAt(index: number): Promise<number | null> {
  const deadline = Date.now() + 3_000;
  while (server.requests[index]?.closedMs == null && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 10));
  return server.requests[index]?.closedMs ?? null;
}
const socketLags: Record<string, number | null> = {};
afterAll(() => { console.log(`T91-X1 abort → socket close (ms after the abort): ${JSON.stringify(socketLags)}`); });

describe('RECOVERY-01 Task 9.1 (T91-X1) — the live call brain through the real OpenAI SDK and a real socket', () => {
  jest.setTimeout(30_000);

  it('the production bounds and budget (v1.4): 2 000 ms to the first token, a 1 500 ms stall bound, a 15 000 ms ceiling, 320 + 1 000 answer tokens, a 5 000 ms call budget', () => {
    expect(OPENAI_LIVE_CALL).toEqual({
      maxOutputTokens: 1_320, timeoutMs: 15_000, firstTokenTimeoutMs: 2_000,
      completion: { speechTokens: 320, actionReserveTokens: 1_000, stallTimeoutMs: 1_500 },
    });
    expect(CALL_CONTEXT_POLICY.latencyBudgetMs).toBe(5_000);
  });

  it('R0. the SDK itself: aborting a stream after its headers ENDS the iterator silently (no throw, no terminal event)', async () => {
    server.next(STALL);
    server.mark();
    const client = new OpenAI({ apiKey: 'loopback-test-only', baseURL: 'https://api.openai.com/v1', fetch: server.fetch, maxRetries: 0 });
    const controller = new AbortController();
    const stream = await client.responses.create({ model: 'gpt-6-luna', input: 'hello', stream: true }, { signal: controller.signal });
    setTimeout(() => controller.abort(), 500);
    const seen: string[] = [];
    let threw = false;
    try { for await (const event of stream) seen.push(event.type); } catch { threw = true; }
    expect({ threw, seen }).toEqual({ threw: false, seen: [] });
    const closed = await closedAt(0); // the abort reached the socket
    socketLags.R0 = closed === null ? null : closed - 500;
    expect(closed).not.toBeNull();
  });

  it('R1. the handoff\'s exact sequence (headers at 330 ms, no delta): a FIRST-TOKEN stall at 2 000 ms, classified TIMEOUT, retried once; the fresh request answers inside 5 000 ms', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0); // the SDK default pause at its longest (500 ms)
    server.next(STALL, answer());
    const h = liveCallRouter();
    const { result, error, endedMs, released, requests } = await reply(h);
    expect(error).toBeNull();
    expect(result?.kind).toBe('COMPLETE');
    expect(requests).toHaveLength(2);
    expect(near(requests[0]!.headersMs, 330, 100)).toBe(true);
    const closed = await closedAt(0); // the stalled request was given up at the first-token bound
    socketLags.R1 = closed === null ? null : closed - 2_000;
    expect(closed).not.toBeNull();
    expect(near(requests[1]!.arrivedMs, 2_500)).toBe(true); // a fresh request after the pause
    // Released once, in order, nothing replayed: the guard's released pieces and the completed tail make the answer whole.
    expect(released.map((r) => r.piece).join('') + (result?.kind === 'COMPLETE' ? result.tail : '')).toBe(FIRST + SECOND);
    expect(released[0]!.atMs).toBeLessThan(5_000);
    expect(endedMs).toBeLessThan(5_000);
    expect(h.attemptOutcomes()).toEqual(['first_token_retried']);
    // One ledger row per attempt: the stalled one TIMED_OUT with no output (never UNTERMINATED), the answer SUCCEEDED.
    expect(ledger(h.settled)).toEqual(['FAILED/TIMED_OUT/none', 'SUCCEEDED/COMPLETED/output']);
  });

  it('R2. both attempts stall: TIMEOUT once the second first-token bound expires (~4 500 ms), inside the 5 000 ms budget; two rows, no third request', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    server.next(STALL, STALL);
    const h = liveCallRouter();
    const { error, endedMs, requests, released } = await reply(h);
    expect(failureOf(error)).toBe('TIMEOUT');
    expect(requests).toHaveLength(2);
    expect(near(endedMs, 4_500)).toBe(true);
    expect(endedMs).toBeLessThan(5_000);
    expect(released).toEqual([]);
    expect(h.attemptOutcomes()).toEqual(['first_token_retried', 'first_token_final']);
    expect(ledger(h.settled)).toEqual(['FAILED/TIMED_OUT/none', 'FAILED/TIMED_OUT/none']);
  });

  it('R3. no headers at all (the request never answers): the same first-token stall (the SDK throws its abort here), retried, answered', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    server.next({ kind: 'silent' }, answer(200, 100));
    const h = liveCallRouter();
    const { result, requests } = await reply(h);
    expect(result?.kind).toBe('COMPLETE');
    expect(requests.map((r) => r.headersMs === null)).toEqual([true, false]);
    expect(ledger(h.settled)).toEqual(['FAILED/TIMED_OUT/none', 'SUCCEEDED/COMPLETED/output']);
  });

  it('R4. after partial content: the first sentence is released, then the provider stalls; the stall bound (1 500 ms after the last text, v1.4) keeps the released part (WITHHELD_TAIL), never a retry', async () => {
    server.next({ kind: 'stream', headersAfterMs: 300, steps: [{ waitMs: 200 }, { event: loopbackTextDelta(FIRST) }, { event: loopbackTextDelta('How was') }, { hang: true }] });
    const h = liveCallRouter();
    const { result, endedMs, released, requests } = await reply(h);
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'PROVIDER_FAILED' });
    expect(released.map((r) => r.piece).join('')).toBe(FIRST.trim());
    expect(requests).toHaveLength(1);
    expect(near(endedMs, 2_000)).toBe(true);
    expect(ledger(h.settled)).toEqual(['FAILED/TIMED_OUT/output']);
  });

  it('R5. provider refusal: an HTTP 400 is PERMANENT, an incomplete content-filter Response with no text is REFUSAL - neither retried', async () => {
    server.next({ kind: 'status', status: 400, afterMs: 200 });
    const rejected = liveCallRouter();
    const first = await reply(rejected);
    expect([failureOf(first.error), first.requests.length]).toEqual(['PERMANENT', 1]);
    server.requests.length = 0;
    server.next({ kind: 'stream', headersAfterMs: 300, steps: [{ waitMs: 200 }, { event: loopbackIncomplete('content_filter') }] });
    const filtered = liveCallRouter();
    const second = await reply(filtered);
    expect([failureOf(second.error), second.requests.length]).toEqual(['REFUSAL', 1]);
  });

  it('R5′. the model\'s own refusal words are its answer: released through the guard, a completed reply, never retried or replaced', async () => {
    server.next({ kind: 'stream', headersAfterMs: 300, steps: [{ event: loopbackRefusalDelta('I can\'t help with that. ') }, { event: loopbackCompleted }] });
    const h = liveCallRouter();
    const { result, requests } = await reply(h);
    expect(result?.kind).toBe('COMPLETE');
    expect(requests).toHaveLength(1);
    expect(ledger(h.settled)).toEqual(['SUCCEEDED/REFUSED/output']);
  });

  it('R6. a genuine unknown end - the provider closes the stream without its terminal event, nobody aborted - stays UNKNOWN, never retried, UNTERMINATED in the ledger', async () => {
    server.next({ kind: 'stream', headersAfterMs: 300, steps: [{ waitMs: 400 }] });
    const h = liveCallRouter();
    const { error, endedMs, requests } = await reply(h);
    expect(failureOf(error)).toBe('UNKNOWN');
    expect(requests).toHaveLength(1);
    expect(endedMs).toBeLessThan(1_500);
    expect(ledger(h.settled)).toEqual(['FAILED/UNTERMINATED/none']);
  });

  it('R7. user cancellation while the brain is stalled: INTERRUPTED at once (1 200 ms), the socket is closed, no retry, CANCELLED in the ledger', async () => {
    server.next(STALL, answer());
    const h = liveCallRouter();
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 1_200);
    const { error, endedMs, requests } = await reply(h, controller.signal);
    expect(failureOf(error)).toBe('INTERRUPTED');
    expect(near(endedMs, 1_200)).toBe(true);
    expect(requests).toHaveLength(1);
    const closed = await closedAt(0);
    socketLags.R7 = closed === null ? null : closed - 1_200;
    expect(closed).not.toBeNull();
    expect(ledger(h.settled)).toEqual(['FAILED/CANCELLED/none']);
  });

  it('R8. cancellation DURING the retry pause (2 000 – 2 500 ms): INTERRUPTED, the second request is never sent', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    server.next(STALL, answer());
    const h = liveCallRouter();
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 2_200);
    const { error, endedMs, requests } = await reply(h, controller.signal);
    expect(failureOf(error)).toBe('INTERRUPTED');
    expect(near(endedMs, 2_200)).toBe(true);
    expect(requests).toHaveLength(1);
    expect(h.attemptOutcomes()).toEqual(['first_token_retried']);
    expect(ledger(h.settled)).toEqual(['FAILED/TIMED_OUT/none']);
  });

  it('R9. a slow but healthy first token (1 900 ms, above the handoff\'s slowest 1 275 ms) is answered on the first request, no retry', async () => {
    server.next(answer(330, 1_570));
    const h = liveCallRouter();
    const { result, requests, released } = await reply(h);
    expect(result?.kind).toBe('COMPLETE');
    expect(requests).toHaveLength(1);
    expect(released[0]!.atMs).toBeGreaterThanOrEqual(1_850);
    expect(ledger(h.settled)).toEqual(['SUCCEEDED/COMPLETED/output']);
  });

  // RECOVERY-01 Task 9.1 (v1.2 §7): the healthy slow and the healthy long reply, beside the stall. No behaviour change.
  const steady = (sentences: number): LoopbackBehaviour => ({
    kind: 'stream', headersAfterMs: 330, steps: [
      { waitMs: 1_570 }, { event: loopbackTextDelta('One. ') },
      ...Array.from({ length: sentences }, (_, i) => [{ waitMs: 560 }, { event: loopbackTextDelta(`Part ${i + 2}. `) }]).flat(),
      { event: loopbackCompleted },
    ],
  });

  it('R10. a healthy slow reply - first token at 1 900 ms, a sentence every 560 ms, done at ~4 700 ms - is whole: one request, every sentence released as it came', async () => {
    server.next(steady(5));
    const h = liveCallRouter();
    const { result, requests, released, endedMs } = await reply(h);
    expect(result?.kind).toBe('COMPLETE');
    expect(requests).toHaveLength(1);
    expect(released[0]!.atMs).toBeGreaterThanOrEqual(1_850);
    expect(released.length).toBeGreaterThanOrEqual(4); // streamed, not buffered to the end
    expect(endedMs).toBeLessThan(5_000);
    expect(ledger(h.settled)).toEqual(['SUCCEEDED/COMPLETED/output']);
  });

  it('R11. v1.4 (QAN-BL-VOICE-15; was a LIMITATION): a healthy reply still streaming past the 5 000 ms target is NOT cut - every sentence is said, one request', async () => {
    server.next(steady(8)); // finishes at ~6 400 ms
    const h = liveCallRouter();
    const { result, requests, released, endedMs } = await reply(h);
    expect(result?.kind).toBe('COMPLETE');
    expect(requests).toHaveLength(1);
    expect(near(endedMs, 6_380, 400)).toBe(true);
    const said = released.map((r) => r.piece).join(' ') + (result?.kind === 'COMPLETE' ? result.tail : '');
    for (const part of ['One.', 'Part 2.', 'Part 9.']) expect(said).toContain(part);
    expect(ledger(h.settled)).toEqual(['SUCCEEDED/COMPLETED/output']);
  });
});
