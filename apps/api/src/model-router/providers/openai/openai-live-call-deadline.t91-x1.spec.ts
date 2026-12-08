// RECOVERY-01 Task 9.1 (T91-X1, evidence review): the live call's brain deadlines on GPT-6 Luna at the PRODUCTION bounds
// (OPENAI_LIVE_CALL, CALL_CONTEXT_POLICY.latencyBudgetMs), by controlled substitution: a scripted fake provider behind the
// real accounted stream (one ledger row per attempt), the real router, the real release guard and the real failure
// classification, on Jest's fake clock. No network, no OpenAI call, no paid call.
//
// What each bound limits (record §17; Directive v1.4 §2, QAN-BL-VOICE-15, record §20):
// - first token: from the request to the first answer delta. Headers alone do not stop it. Cleared by the first answer
//   text. Its expiry with no answer text is a first-token STALL: one fresh attempt follows inside the same budget when a
//   full first-token window remains.
// - stall (v1.4): after the first answer text, 1 500 ms with no new text is a stall (TIMEOUT, never retried); a reply
//   that is still writing is never cut by time before the attempt's 15 000 ms ceiling.
// - speech / action (v1.4): the words may use 320 answer deltas before the intent channel opens (BOUND, like the
//   provider's own bound); the action line then has its own 1 000-token reserve (the provider's bound is 1 320).
// - the call budget (5 000 ms): whether the one stall retry may START; an attempt is bounded by its first-token, stall and
//   ceiling bounds.
// - message end (v1.4, QAN-BL-VOICE-14): once the reply's one message has ended, the router stops reading at once.
// The same cases through the real SDK and a real socket: openai-live-call.transport.t91-x1.spec.ts.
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

  it('the bounds (v1.4): 2 000 ms to the first token, a 1 500 ms stall bound, 320 speech + 1 000 action tokens, a 15 000 ms ceiling, through a 5 000 ms call budget', () => {
    expect(OPENAI_LIVE_CALL).toEqual({
      maxOutputTokens: 1_320, timeoutMs: 15_000, firstTokenTimeoutMs: 2_000,
      completion: { speechTokens: 320, actionReserveTokens: 1_000, stallTimeoutMs: 1_500 },
    });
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

  it('5. a pause after valid output: the first-token bound no longer applies and nothing is retried; the stall bound keeps the released part (WITHHELD_TAIL 1 500 ms after the last text)', async () => {
    const h = harness([{ steps: [{ wait: 1_000 }, { event: textDelta(FIRST) }, { hang: true }] }]);
    const { result, endedAtMs, attempts } = await h.run();
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'PROVIDER_FAILED' });
    expect([endedAtMs, attempts]).toEqual([2_500, 1]);
    expect(h.released.length).toBeGreaterThan(0);
    expect(h.settled.map((r) => r.end?.termination)).toEqual(['TIMED_OUT']);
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

  it('12. a started answer that then hangs is a stall AFTER output: it ends at the stall bound and is never retried', async () => {
    const h = harness([{ steps: [{ wait: 300 }, { event: textDelta('أهلًا') }, { hang: true }] }, firstTokenAfter(100)]);
    const { error, attempts, endedAtMs } = await h.run();
    expect(failureKind(error)).toBe('TIMEOUT');
    expect([attempts, endedAtMs]).toEqual([1, 1_800]);
  });

  // Directive v1.4 §2 (QAN-BL-VOICE-15): progress is not a stall; the speech and action budgets are separate.
  const sentence = (i: number) => `جملة رقم ${i} في الشرح. `;
  const steady = (count: number, gapMs: number, tail: Step[] = [{ event: completed }]): Attempt =>
    ({ steps: [...Array.from({ length: count }, (_, i): Step[] => [{ wait: gapMs }, { event: textDelta(sentence(i)) }]).flat(), ...tail] });

  it('13. a healthy reply still writing past the 5 000 ms target is NOT cut: text every 1 400 ms until 8 400 ms completes whole', async () => {
    const h = harness([steady(6, 1_400)]);
    const { result, endedAtMs, attempts } = await h.run();
    expect(result?.kind).toBe('COMPLETE');
    expect([endedAtMs, attempts]).toEqual([8_400, 1]);
    expect(result?.kind === 'COMPLETE' ? result.text : '').toBe(Array.from({ length: 6 }, (_, i) => sentence(i)).join(''));
  });

  it('14. continuation is bounded: a reply still writing at the 15 000 ms ceiling ends there, its released sentences kept, never retried', async () => {
    const h = harness([steady(40, 1_000)]);
    const { result, endedAtMs, attempts } = await h.run(undefined, 30_000);
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'PROVIDER_FAILED' });
    expect([endedAtMs, attempts]).toEqual([15_000, 1]);
    expect(h.released.map((r) => r.piece).join('')).toContain(sentence(12).trim());
    expect(h.released.map((r) => r.piece).join('')).not.toContain(sentence(14).trim());
  });

  it('15. the speech budget: the 321st answer delta before any intent line ends the reply like the provider bound (TRUNCATED, ledger INCOMPLETE); the delta past it is never used', async () => {
    // Deltas 1–320 are "كلمة", every tenth ending a sentence; from the 321st on, "زيادة": never used.
    const words = Array.from({ length: 400 }, (_, i): Step => ({ event: textDelta(`${i < 320 ? 'كلمة' : 'زيادة'}${i % 10 === 9 ? '. ' : ' '}`) }));
    const spaced = words.flatMap((step): Step[] => [{ wait: 5 }, step]);
    const h = harness([{ steps: [...spaced, { event: completed }] }]);
    const { result, attempts } = await h.run();
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'TRUNCATED' });
    expect(attempts).toBe(1);
    const heard = h.released.map((r) => r.piece).join('');
    // The released sentences stand (the 32nd ends on delta 320, whose trailing space was still held): 31 whole sentences.
    expect(heard.split('كلمة').length - 1).toBe(310);
    expect(heard).not.toContain('زيادة');
    expect(h.settled.map((r) => r.end?.termination)).toEqual(['INCOMPLETE']);
    // Events already buffered in the same network chunk (the terminal event among them) may still arrive after the stop:
    // the reply is still decided by the stop (TRUNCATED, nothing past the budget used); the ledger keeps the provider's own report.
    const buffered = harness([{ steps: [...words, { event: completed }] }]);
    const again = await buffered.run();
    expect(again.result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'TRUNCATED' });
    expect(buffered.released.map((r) => r.piece).join('')).not.toContain('زيادة');
    expect(buffered.settled.map((r) => r.end?.termination)).toEqual(['COMPLETED']);
  });

  it('16. the action-completion budget: words within the speech budget, then an action line longer than the rest of it, completes with its action', async () => {
    const words = Array.from({ length: 300 }, (_, i): Step => ({ event: textDelta(i % 10 === 9 ? 'كلمة. ' : 'كلمة ') }));
    const line = ['\n[[act:PUBLIC_DRAFT | title: مسودة | text: ', ...Array.from({ length: 200 }, () => 'سطر '), 'أخير]]'];
    const h = harness([{ steps: [...words, ...line.map((piece): Step => ({ event: textDelta(piece) })), { event: completed }] }]);
    const { result } = await h.run();
    expect(result?.kind).toBe('COMPLETE');
    if (result?.kind !== 'COMPLETE') return;
    expect(result.intents.action?.kind).toBe('PUBLIC_DRAFT');
    expect(result.text).not.toMatch(/\[\[|act:/u);
  });

  it('17. a stall inside the action line keeps the whole words and states that nothing was prepared (no silent claim), never retried', async () => {
    const h = harness([{ steps: [{ event: textDelta('هجهزلك مسودة تراجعها.') }, { event: textDelta('\n[[act:PUBLIC_DRAFT | title: س') }, { hang: true }] }]);
    const { result, endedAtMs, attempts } = await h.run();
    expect(result?.kind).toBe('COMPLETE');
    if (result?.kind !== 'COMPLETE') return;
    expect([endedAtMs, attempts]).toEqual([1_500, 1]);
    expect(result.text).toBe('هجهزلك مسودة تراجعها.');
    expect(result.intents).toEqual({ action: null, preferences: [], rejectedActions: 1 });
  });

  it('18. barge-in during the action line is an interruption, never a completed reply', async () => {
    const h = harness([{ steps: [{ event: textDelta('تمام.') }, { event: textDelta('\n[[act:OPEN_MY_WORLD') }, { hang: true }] }]);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 700);
    const { result, error, endedAtMs } = await h.run(controller.signal);
    expect(result === null ? failureKind(error) : result.kind).not.toBe('COMPLETE');
    expect(endedAtMs).toBe(700);
  });
});

// Directive v1.4 §1 (QAN-BL-VOICE-14): the router reads the reply's one message only.
describe('RECOVERY-01 Task 9.1 v1.4 (QAN-BL-VOICE-14) — the router stops at the end of the reply\'s message', () => {
  beforeEach(() => { jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'], now: 1_000_000 }); });
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

  it('the C05#4 shape: words, a valid action line, a closing role token and a restarted reply: the words and the action are kept, nothing after is read or heard', async () => {
    const after: Step[] = [{ event: textDelta('[[/assistant]] (analysis: internal') }, { wait: 50 }, { event: textDelta(' more internal text.\n[[speech:ar-EG | Warm,') }, { hang: true }];
    const h = harness([{ steps: [{ event: textDelta(FIRST) }, { event: textDelta(SECOND) }, { event: textDelta('\n[[act:SHARED_WORLD_INVITE | name: إخوة | purpose: كلام]]\n') }, ...after] }]);
    const { result, endedAtMs } = await h.run();
    expect(result?.kind).toBe('COMPLETE');
    if (result?.kind !== 'COMPLETE') return;
    expect(endedAtMs).toBe(0);
    expect(result.intents.action).toEqual({ kind: 'SHARED_WORLD_INVITE', fields: { name: 'إخوة', purpose: 'كلام' } });
    const heard = h.released.map((r) => r.piece).join('') + result.tail;
    expect(heard).not.toMatch(/assistant|analysis|internal|\[\[|\]\]/u);
    expect(heard.trim()).toBe(result.text.trim());
    expect(h.settled.map((r) => r.end?.termination)).toEqual(['CANCELLED']);
  });

  it('the C04#7 shape: an inline action with a glued escaped channel token and a repeated reply: the first message only, its action once', async () => {
    const h = harness([{ steps: [{ event: textDelta('ممكن تجرّب التعارف. [[act:OPEN_INTRODUCTIONS]]') }, { event: textDelta('\\|final\n[[speech:ar-EG | x]]\nممكن تجرّب التعارف. [[act:OPEN_INTRODUCTIONS]]') }, { hang: true }] }]);
    const { result } = await h.run();
    expect(result?.kind).toBe('COMPLETE');
    if (result?.kind !== 'COMPLETE') return;
    expect(result.text).toBe('ممكن تجرّب التعارف.');
    expect(result.intents.action).toEqual({ kind: 'OPEN_INTRODUCTIONS', fields: {} });
    expect(h.released.map((r) => r.piece).join('') + result.tail).not.toMatch(/final|\|/u);
  });
});
