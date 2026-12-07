// RECOVERY-01 Task 9.1 (T91-X1, evidence review): the live call's brain deadlines on GPT-6 Luna at the PRODUCTION bounds
// (OPENAI_LIVE_CALL, CALL_CONTEXT_POLICY.latencyBudgetMs), by controlled substitution: a scripted fake provider behind the
// real accounted stream (one ledger row per attempt), the real router, the real release guard and the real failure
// classification, on Jest's fake clock. No network, no OpenAI call, no paid call.
//
// What each bound limits (record §17):
// - first token: from the request to the first answer delta. Headers alone do not stop it. Cleared by the first answer
//   text, so there is no inter-token inactivity bound. Its expiry with no answer text is a first-token STALL: one fresh
//   attempt follows inside the same budget when a full first-token window remains.
// The same cases through the real SDK and a real socket: openai-live-call.transport.t91-x1.spec.ts.
// - whole: min(request budget, router ceiling), per attempt and across the attempts.
// - external: the caller's signal (barge-in, a call that ends or drops).
import { APIConnectionError, APIError, APIUserAbortError } from 'openai';
import { ModelRouterProviderError, type ModelRouterRequest } from '../../model-router.types';
import { OpenAIModelRouter } from './openai-model-router';
import { OPENAI_LIVE_CALL, loadOpenAILiveCallConfig, type OpenAIModelRouterConfig } from './openai-model-router.config';
import { CALL_CONTEXT_POLICY } from '../../../conversation/live-call-reply.service';
import { accountedOpenAIResponsesStream } from '../../../ai-usage/accounted-provider-clients';
import { AiProviderCallAccounting, type AiProviderCallSettleRecord } from '../../../ai-usage/ai-provider-call-accounting';
import { runWithAiUsageAttribution } from '../../../ai-usage/ai-usage-attribution';

const USER = '11111111-1111-4111-8111-111111111111';
const ENV = { NODE_ENV: 'development', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'test-only' } as NodeJS.ProcessEnv;
const USAGE = { input_tokens: 9, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 }, output_tokens: 4, output_tokens_details: { reasoning_tokens: 0 } };
// The delivery line (RECOVERY-01 Task 8) and two sentences, so the guard releases the first sentence before the end.
const FIRST = '[[speech:ar-EG | bright, glad, an easy smile]]\nأهلًا بك! سعيد أنك كتبت لي اليوم. ';
const SECOND = 'كيف كان يومك؟ أخبرني بما حدث.';

type Event = Record<string, unknown>;
const textDelta = (delta: string): Event => ({ type: 'response.output_text.delta', delta });
const completed: Event = { type: 'response.completed', response: { status: 'completed', usage: USAGE } };

/** One attempt: rejected before the stream opens, or a stream script (headers have arrived once the stream exists). */
type Step = { readonly wait: number } | { readonly event: Event } | { readonly hang: true } | { readonly fail: unknown };
type Attempt = { readonly reject: unknown; readonly afterMs?: number } | { readonly steps: readonly Step[] };

const normal: Step[] = [{ event: textDelta(FIRST) }, { event: textDelta(SECOND) }, { event: completed }];
const firstTokenAfter = (ms: number): Attempt => ({ steps: [{ wait: ms }, ...normal] });
const NO_TOKEN_EVER: Attempt = { steps: [{ hang: true }] };
const connectionReset = () => new APIConnectionError({ message: 'injected', cause: new Error('ECONNRESET') });
const http = (status: number, h: Record<string, string> = {}) => APIError.generate(status, { error: { message: 'injected' } }, 'injected', new Headers(h));

const abortError = () => Object.assign(new Error('aborted'), { name: 'AbortError' });
function waitOn(signal: AbortSignal, ms: number | null): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const timer = ms === null ? undefined : setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(abortError()); }, { once: true });
  });
}

function harness(attempts: readonly Attempt[], config: OpenAIModelRouterConfig = loadOpenAILiveCallConfig(ENV)) {
  const settled: AiProviderCallSettleRecord[] = [];
  const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async (record) => { settled.push(record); } });
  const opened: number[] = [];
  let index = 0;
  const create = jest.fn(async (_body: Record<string, unknown>, options: { signal: AbortSignal }) => {
    const attempt = attempts[Math.min(index, attempts.length - 1)]!;
    index += 1;
    opened.push(Date.now());
    if ('reject' in attempt) {
      // Before the stream opens the SDK rejects an abort with APIUserAbortError.
      if (attempt.afterMs) await waitOn(options.signal, attempt.afterMs).catch(() => { throw new APIUserAbortError(); });
      throw attempt.reject;
    }
    const { steps } = attempt;
    // Once the headers have arrived, the SDK's stream iterator SWALLOWS an abort and simply ends
    // (openai core/streaming.js: `if (isAbortError(e)) return;`), with no terminal event: the faithful substitute.
    async function* generate(): AsyncGenerator<Event> {
      try {
        for (const step of steps) {
          if ('wait' in step) await waitOn(options.signal, step.wait);
          else if ('hang' in step) await waitOn(options.signal, null);
          else if ('fail' in step) throw step.fail;
          else yield step.event;
        }
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        throw error;
      }
    }
    return generate();
  });
  const router = new OpenAIModelRouter(config, { responses: { create: jest.fn() } }, undefined,
    accountedOpenAIResponsesStream({ responses: { create } }, 'CONVERSATION_REPLY', accounting));
  const request: ModelRouterRequest = {
    task: 'CONVERSATIONAL_RESPONSE', path: 'FAST', complexity: 'LOW', behavioralGuidance: 'You are Qandeel.',
    context: [{ role: 'USER', content: 'مرحبا' }], locale: 'ar', modality: 'TEXT',
    latencyBudgetMs: CALL_CONTEXT_POLICY.latencyBudgetMs, costBudget: 'LOW', safetyLevel: 'STANDARD',
  };
  const released: { piece: string; at: number }[] = [];
  /** Runs one reply on the fake clock to its end; returns its outcome, when it ended, and the released pieces. */
  async function run(signal?: AbortSignal, advanceMs = 20_000) {
    const started = Date.now();
    let settledAt: number | null = null;
    const outcome = runWithAiUsageAttribution({ userId: USER }, () => router.stream(request, {
      safetyGuided: false, signal, onRelease: (piece) => { released.push({ piece, at: Date.now() - started }); },
    })).then(
      (result) => ({ result, error: null as unknown }),
      (error: unknown) => ({ result: null, error }),
    ).finally(() => { settledAt = Date.now() - started; });
    await jest.advanceTimersByTimeAsync(advanceMs);
    const { result, error } = await outcome;
    return { result, error, endedAtMs: settledAt!, attempts: create.mock.calls.length, opened: opened.map((at) => at - started) };
  }
  return { run, settled, released, create };
}

const failureKind = (error: unknown) => (error instanceof ModelRouterProviderError ? error.failure : 'NOT_A_PROVIDER_ERROR');

describe('RECOVERY-01 Task 9.1 (T91-X1) — the live call brain deadlines on GPT-6 Luna, at the production bounds', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'], now: 1_000_000 });
    jest.spyOn(Math, 'random').mockReturnValue(0); // the SDK's default first-retry pause at its longest: 500 ms
  });
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

  it('the bounds: 2 000 ms to the first token, 5 000 ms whole, through a 5 000 ms call budget', () => {
    expect(OPENAI_LIVE_CALL).toEqual({ maxOutputTokens: 160, timeoutMs: 5_000, firstTokenTimeoutMs: 2_000 });
    expect(CALL_CONTEXT_POLICY.latencyBudgetMs).toBe(5_000);
  });

  it('1. a first token later than 2 000 ms is a stall: the attempt ends at 2 000 ms and ONE fresh attempt (first token at 600 ms) answers at 3 100 ms', async () => {
    const h = harness([firstTokenAfter(2_500), firstTokenAfter(600)]);
    const { result, attempts, opened } = await h.run();
    expect(result?.kind).toBe('COMPLETE');
    expect([attempts, opened]).toEqual([2, [0, 2_500]]);
    expect(h.released[0]!.at).toBe(3_100);
    expect(h.settled.map((r) => `${r.outcome}/${r.end?.termination}`)).toEqual(['FAILED/TIMED_OUT', 'SUCCEEDED/COMPLETED']);
  });

  it('2. headers and no token ever, twice: TIMEOUT at 4 500 ms (2 000 + 500 + 2 000), two attempts, never a third; each row settled not-succeeded', async () => {
    const h = harness([NO_TOKEN_EVER, NO_TOKEN_EVER, firstTokenAfter(100)]);
    const { error, endedAtMs, attempts } = await h.run();
    expect(failureKind(error)).toBe('TIMEOUT');
    expect([endedAtMs, attempts, h.released.length]).toEqual([4_500, 2, 0]);
    expect(h.settled.map((r) => r.end?.termination)).toEqual(['TIMED_OUT', 'TIMED_OUT']);
  });

  it('3. a transient disconnect before the first token is retried once, and the retry answers', async () => {
    const h = harness([{ reject: connectionReset(), afterMs: 300 }, firstTokenAfter(900)]);
    const { result, attempts, opened } = await h.run();
    expect(result?.kind).toBe('COMPLETE');
    expect([attempts, opened]).toEqual([2, [0, 800]]);
    expect(h.settled.map((r) => r.outcome)).toEqual([expect.not.stringMatching(/^SUCCEEDED$/u), 'SUCCEEDED']);
  });

  it('4. a slow but healthy first token (1 900 ms, above the slowest measured 1 275 ms), then a normal stream: one attempt, nothing duplicated', async () => {
    const h = harness([firstTokenAfter(1_900)]);
    const { result, attempts } = await h.run();
    expect(result?.kind).toBe('COMPLETE');
    expect(attempts).toBe(1);
    expect(h.released.map((r) => r.piece).join('')).not.toContain('[[speech');
    expect(new Set(h.released.map((r) => r.piece)).size).toBe(h.released.length);
  });

  it('5. a pause after valid output: the first-token bound no longer applies and nothing is retried; the whole bound keeps the released part (WITHHELD_TAIL at 5 000 ms)', async () => {
    const h = harness([{ steps: [{ wait: 1_000 }, { event: textDelta(FIRST) }, { hang: true }] }]);
    const { result, endedAtMs, attempts } = await h.run();
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'PROVIDER_FAILED' });
    expect([endedAtMs, attempts]).toEqual([5_000, 1]);
    expect(h.released.length).toBeGreaterThan(0);
  });

  it('6. a stream that ends without its terminal event: nothing released → FAILED (UNKNOWN, not retried); released → WITHHELD_TAIL', async () => {
    const empty = harness([{ steps: [{ wait: 500 }] }]);
    const first = await empty.run();
    expect(failureKind(first.error)).toBe('UNKNOWN');
    expect(first.attempts).toBe(1);
    const partial = harness([{ steps: [{ wait: 500 }, { event: textDelta(FIRST) }, { event: textDelta(SECOND) }] }]);
    const second = await partial.run();
    expect(second.result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'TRUNCATED' });
    expect(second.attempts).toBe(1);
  });

  it('7. the person interrupts while the brain is still waiting: INTERRUPTED at once, not a timeout, not retried', async () => {
    const h = harness([NO_TOKEN_EVER]);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 1_200);
    const { error, endedAtMs, attempts } = await h.run(controller.signal);
    expect(failureKind(error)).toBe('INTERRUPTED');
    expect([endedAtMs, attempts]).toEqual([1_200, 1]);
  });

  it('8. the call drops during the stall\'s retry pause (2 000 – 2 500 ms): the pause ends then, no second attempt, no orphan ledger row', async () => {
    const h = harness([firstTokenAfter(3_000), firstTokenAfter(100)]);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 2_200);
    const { error, endedAtMs, attempts } = await h.run(controller.signal);
    expect(failureKind(error)).toBe('INTERRUPTED');
    expect([endedAtMs, attempts]).toEqual([2_200, 1]);
    expect(h.settled).toHaveLength(1);
    expect(h.released).toEqual([]);
  });

  it('9. retry recovery after a 503 with Retry-After 1 000 ms that leaves a full first-token window', async () => {
    const h = harness([{ reject: http(503, { 'retry-after-ms': '1000' }), afterMs: 1_500 }, firstTokenAfter(1_000)]);
    const { result, opened } = await h.run();
    expect(result?.kind).toBe('COMPLETE');
    expect(opened).toEqual([0, 2_500]);
  });

  it('9′. an attempt that starts just inside the budget is still bounded by the whole budget: worst case 5 000 ms', async () => {
    // Failed at 1 600 ms, paused 1 400 ms: 2 000 ms remain, exactly the first-token bound, so one retry is allowed; it
    // never answers and ends at the request's 5 000 ms deadline (its first-token bound and the remaining budget coincide).
    const h = harness([{ reject: http(503, { 'retry-after-ms': '1400' }), afterMs: 1_600 }, NO_TOKEN_EVER]);
    const { error, endedAtMs, opened } = await h.run();
    expect(failureKind(error)).toBe('TIMEOUT');
    expect(opened).toEqual([0, 3_000]);
    expect(endedAtMs).toBe(5_000);
  });

  it('10. exhausted recovery: no window left for a full first-token wait → no retry; two failures → one retry only', async () => {
    const late = harness([{ reject: http(503, { 'retry-after-ms': '1400' }), afterMs: 1_700 }, firstTokenAfter(100)]);
    const first = await late.run();
    expect(failureKind(first.error)).toBe('TRANSIENT');
    expect([first.attempts, first.endedAtMs]).toEqual([1, 1_700]);
    const twice = harness([{ reject: connectionReset(), afterMs: 100 }, { reject: connectionReset(), afterMs: 100 }, firstTokenAfter(100)]);
    const second = await twice.run();
    expect(failureKind(second.error)).toBe('TRANSIENT');
    expect(second.attempts).toBe(2);
    // A transient failure, then a stall: still two attempts in all (the stall is not a third chance).
    const mixed = harness([{ reject: connectionReset(), afterMs: 100 }, NO_TOKEN_EVER, firstTokenAfter(100)]);
    const third = await mixed.run();
    expect(failureKind(third.error)).toBe('TIMEOUT');
    expect(third.attempts).toBe(2);
  });

  it('10′. a Retry-After longer than the budget is honoured by NOT retrying (no request inside the provider\'s back-off)', async () => {
    const h = harness([{ reject: http(429, { 'retry-after': '30' }), afterMs: 200 }, firstTokenAfter(100)]);
    const { error, attempts, endedAtMs } = await h.run();
    expect(failureKind(error)).toBe('TRANSIENT');
    expect([attempts, endedAtMs]).toEqual([1, 200]);
  });

  it('11. the conversation continues after a failure: the next reply on the same router answers normally', async () => {
    const h = harness([NO_TOKEN_EVER, NO_TOKEN_EVER, firstTokenAfter(600)]);
    const failed = await h.run();
    expect(failureKind(failed.error)).toBe('TIMEOUT');
    const next = await h.run();
    expect(next.result?.kind).toBe('COMPLETE');
    expect(h.settled.map((r) => r.outcome)).toEqual(['FAILED', 'FAILED', 'SUCCEEDED']);
  });

  it('12. a deadline is never a stall: an answer that started and then hangs ends at the whole bound and is never retried', async () => {
    const h = harness([{ steps: [{ wait: 300 }, { event: textDelta('أهلًا') }, { hang: true }] }, firstTokenAfter(100)]);
    const { error, attempts, endedAtMs } = await h.run();
    expect(failureKind(error)).toBe('TIMEOUT');
    expect([attempts, endedAtMs]).toEqual([1, 5_000]);
  });
});
