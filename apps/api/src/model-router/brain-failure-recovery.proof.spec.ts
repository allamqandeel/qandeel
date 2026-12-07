// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (§5 / §6 of the Product Owner's Corrective Execution directive, 2026-12-05): the
// mandatory reliability proof - "brain failure must not terminate the conversation" - by DETERMINISTIC failure injection.
// Real OpenAI SDK error classes, the real accounted transports (one ledger row per attempt), the real routers, the real
// release guard; a fake provider only: no network, no paid call. Each scenario records what the directive asks to be
// measured: time to the first released speech piece (the point where audio can begin), recovery latency, attempts and
// retries, extra cost (ledger rows and their settled outcome), duplicate prevention and ledger attribution.
//
// Scenario 7 (a structured-analysis failure while the reply stays available) is not a router scenario: it is proved by
// conversation.service.spec.ts ("post-finalization semantic establishment") - a finalized reply whose establishment is
// unavailable keeps its lifecycle and is read back by the client's reconcile (apps/mobile conversation-controller).
// This file records it as a cross-reference, never as a pass of its own.
import { writeFileSync } from 'node:fs';
import { APIConnectionError, APIError } from 'openai';
import { ModelRouterProviderError, type ModelRouterRequest } from './model-router.types';
import { classifyProviderFailure, retryAfterMs, retryDecision } from './provider-failure';
import { OpenAIModelRouter } from './providers/openai/openai-model-router';
import { OPENAI_LIVE_CALL, OPENAI_MAX_OUTPUT_TOKENS, type OpenAIModelRouterConfig } from './providers/openai/openai-model-router.config';
import { DeepSeekModelRouter } from './providers/deepseek/deepseek-model-router';
import { DEEPSEEK_MAX_OUTPUT_TOKENS, type DeepSeekModelRouterConfig } from './providers/deepseek/deepseek-model-router.config';
import { resolveDeepSeekModel, resolveOpenAIModel } from './model-profile.registry';
import { accountedOpenAIResponsesClient, accountedOpenAIResponsesStream } from '../ai-usage/accounted-provider-clients';
import { AiProviderCallAccounting, type AiProviderCallBeginRecord, type AiProviderCallSettleRecord } from '../ai-usage/ai-provider-call-accounting';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { readingQueryEmbedding } from '../hypothesis/reading-query-embedding';
import type { ReadingEmbedder } from './embeddings/reading-embedder';

const USER = '11111111-1111-4111-8111-111111111111';
const SESSION = '22222222-2222-4222-8222-222222222222';
const TURN = '33333333-3333-4333-8333-333333333333';
const REPLY = 'أهلًا بك! سعيد أنك كتبت لي اليوم. كيف كان يومك؟ أخبرني بما حدث.';
const USAGE = { input_tokens: 40, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 }, output_tokens: 12, output_tokens_details: { reasoning_tokens: 0 } };

const request = (latencyBudgetMs: number, modality: 'TEXT' | 'VOICE' = 'VOICE'): ModelRouterRequest => ({
  task: 'CONVERSATIONAL_RESPONSE', path: 'FAST', complexity: 'LOW',
  behavioralGuidance: 'You are Qandeel. Keep ordinary conversation concise.',
  context: [{ role: 'USER', content: 'كيف حالك؟' }],
  locale: 'ar', modality: modality === 'VOICE' ? 'VOICE' : 'TEXT', latencyBudgetMs,
  costBudget: 'LOW', safetyLevel: 'STANDARD',
} as ModelRouterRequest);

// The live call's own budgets (S8B-05 CP2 §5): 5 s for the request, 2 s for the first token.
const liveConfig: OpenAIModelRouterConfig = {
  apiKey: 'test-only', resolveModel: (path) => resolveOpenAIModel(path, {}), maxOutputTokens: OPENAI_MAX_OUTPUT_TOKENS,
  timeoutMs: OPENAI_LIVE_CALL.timeoutMs, maxRetries: 0, firstTokenTimeoutMs: OPENAI_LIVE_CALL.firstTokenTimeoutMs,
};
const textConfig: OpenAIModelRouterConfig = { ...liveConfig, timeoutMs: 25_000, firstTokenTimeoutMs: undefined };

type Event = Record<string, unknown>;
const chunks = (text: string, size = 4) => Array.from({ length: Math.ceil(text.length / size) }, (_, i) => text.slice(i * size, i * size + size));
const textDelta = (delta: string): Event => ({ type: 'response.output_text.delta', delta });
const refusalDelta = (delta: string): Event => ({ type: 'response.refusal.delta', delta });
const completed = (): Event => ({ type: 'response.completed', response: { status: 'completed', usage: USAGE } });
const streamOf = (text: string): Event[] => [...chunks(text).map(textDelta), completed()];

const headers = (entries: Record<string, string> = {}) => new Headers(entries);
const http = (status: number, code?: string, h: Record<string, string> = {}) =>
  APIError.generate(status, code ? { error: { code, message: 'injected' } } : { error: { message: 'injected' } }, 'injected', headers(h));
const connectionFailure = () => new APIConnectionError({ message: 'injected', cause: new Error('ECONNRESET') });

/** One attempt's script: throw before streaming, or stream events (optionally breaking or hanging part-way). */
type Attempt =
  | { readonly reject: unknown }
  | { readonly events: readonly Event[]; readonly breakAfter?: { index: number; error: unknown }; readonly hang?: boolean; readonly endWithoutTerminal?: boolean };

interface Measured {
  scenario: string;
  outcome: string;
  attempts: number;
  retries: number;
  ledgerRows: number;
  ledgerOutcomes: string[];
  ledgerAttributedToTurn: boolean;
  firstReleaseMs: number | null;
  totalMs: number;
  extraLedgerRows: number;
  duplicatePieces: boolean;
  failureKind?: string;
}
const METRICS: Measured[] = [];

function providerHarness(attempts: readonly Attempt[], config: OpenAIModelRouterConfig) {
  const begun: AiProviderCallBeginRecord[] = [];
  const settled: AiProviderCallSettleRecord[] = [];
  const accounting = new AiProviderCallAccounting({ begin: async (r) => { begun.push(r); }, settle: async (r) => { settled.push(r); } });
  let index = 0;
  const create = jest.fn(async (body: Record<string, unknown>, options: { signal: AbortSignal }) => {
    const attempt = attempts[Math.min(index, attempts.length - 1)];
    index += 1;
    if ('reject' in attempt) throw attempt.reject;
    if (body.stream !== true) {
      // The non-streaming path: one Response.
      return { status: 'completed', output_text: attempt.events.filter((e) => e.type === 'response.output_text.delta').map((e) => e.delta).join(''), usage: USAGE,
        output: attempt.events.some((e) => e.type === 'response.refusal.delta')
          ? [{ type: 'message', content: [{ type: 'refusal', refusal: attempt.events.filter((e) => e.type === 'response.refusal.delta').map((e) => e.delta).join('') }] }] : [] };
    }
    const script = attempt;
    async function* generate(): AsyncGenerator<Event> {
      let i = 0;
      for (const event of script.events) {
        if (script.breakAfter?.index === i) throw script.breakAfter.error;
        if (script.endWithoutTerminal && event.type === 'response.completed') return;
        yield event;
        i += 1;
      }
      if (script.hang) {
        await new Promise((_resolve, reject) => {
          const fail = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          if (options.signal.aborted) fail();
          options.signal.addEventListener('abort', fail);
        });
      }
    }
    if (attempt.hang && attempt.events.length === 0) {
      // Hang BEFORE the stream opens (the provider never answers).
      await new Promise((_resolve, reject) => {
        const fail = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        if (options.signal.aborted) fail();
        options.signal.addEventListener('abort', fail);
      });
    }
    return generate();
  });
  const raw = { responses: { create } };
  const router = new OpenAIModelRouter(config, accountedOpenAIResponsesClient(raw as never, 'CONVERSATION_REPLY', accounting), undefined,
    accountedOpenAIResponsesStream(raw as never, 'CONVERSATION_REPLY', accounting));
  return { router, create, begun, settled };
}

async function measure(scenario: string, h: ReturnType<typeof providerHarness>, run: (onRelease: (piece: string) => void) => Promise<unknown>, streamedText = REPLY): Promise<{ result: unknown; error: unknown; m: Measured; pieces: string[] }> {
  const pieces: string[] = [];
  const started = performance.now();
  let firstReleaseMs: number | null = null;
  let result: unknown;
  let error: unknown;
  try {
    result = await runWithAiUsageAttribution({ userId: USER, sessionId: SESSION, sourceTurnId: TURN }, () => run((piece) => {
      if (firstReleaseMs === null) firstReleaseMs = performance.now() - started;
      pieces.push(piece);
    }));
  } catch (caught) {
    error = caught;
  }
  const totalMs = performance.now() - started;
  const attempts = h.create.mock.calls.length;
  const kind = (result as { kind?: string } | undefined)?.kind ?? (result !== undefined ? 'RESULT' : 'FAILED');
  const m: Measured = {
    scenario, outcome: kind, attempts, retries: Math.max(0, attempts - 1),
    ledgerRows: h.begun.length, ledgerOutcomes: h.settled.map((s) => s.outcome),
    ledgerAttributedToTurn: h.begun.every((b) => b.userId === USER && b.sessionId === SESSION && b.sourceTurnId === TURN),
    firstReleaseMs: firstReleaseMs === null ? null : Math.round(firstReleaseMs), totalMs: Math.round(totalMs),
    extraLedgerRows: Math.max(0, h.begun.length - 1),
    // No replay: everything released is a prefix of ONE attempt's answer, released once (a replayed start would break it).
    duplicatePieces: !streamedText.startsWith(pieces.join('')),
    ...(error instanceof ModelRouterProviderError ? { failureKind: error.failure } : {}),
  };
  METRICS.push(m);
  return { result, error, m, pieces };
}

const stream = (h: ReturnType<typeof providerHarness>, budget: number, signal?: AbortSignal) =>
  (onRelease: (piece: string) => void) => h.router.stream(request(budget), { safetyGuided: false, onRelease, signal });
const generate = (h: ReturnType<typeof providerHarness>, budget: number) => () => h.router.generate(request(budget, 'TEXT'));

afterAll(() => {
  const out = process.env.RELIABILITY_METRICS_OUT;
  if (out) writeFileSync(out, `${JSON.stringify({ generatedAt: new Date().toISOString(), scenarios: METRICS }, null, 2)}\n`);
});

describe('CTKL-01 §5 failure classification (constructor identity, numeric status, the provider code field; never message text)', () => {
  it('classifies every directive class', () => {
    expect(classifyProviderFailure(connectionFailure(), null).kind).toBe('TRANSIENT');
    expect(classifyProviderFailure(http(503), null).kind).toBe('TRANSIENT');
    expect(classifyProviderFailure(http(500), null).kind).toBe('TRANSIENT');
    expect(classifyProviderFailure(http(429, 'rate_limit_exceeded', { 'retry-after': '2' }), null)).toEqual({ kind: 'TRANSIENT', retryAfterMs: 2000 });
    expect(classifyProviderFailure(http(429, 'insufficient_quota'), null).kind).toBe('PERMANENT');
    expect(classifyProviderFailure(http(401), null).kind).toBe('PERMANENT');
    expect(classifyProviderFailure(http(403), null).kind).toBe('PERMANENT');
    expect(classifyProviderFailure(http(400), null).kind).toBe('PERMANENT');
    expect(classifyProviderFailure(new Error('whatever 503 says'), null).kind).toBe('UNKNOWN');
    expect(classifyProviderFailure(http(503), 'FIRST_TOKEN').kind).toBe('TIMEOUT');
    expect(classifyProviderFailure(http(503), 'EXTERNAL').kind).toBe('INTERRUPTED');
  });

  it('reads the provider retry guidance and never retries past the budget', () => {
    expect(retryAfterMs(headers({ 'retry-after-ms': '150' }))).toBe(150);
    expect(retryAfterMs(headers({ 'retry-after': new Date(Date.now() + 3000).toUTCString() }), Date.now())).toBeGreaterThan(1000);
    expect(retryAfterMs(headers())).toBeNull();
    const transient = { kind: 'TRANSIENT' as const, retryAfterMs: 60_000 };
    expect(retryDecision({ failure: transient, attempt: 1, answerStarted: false, remainingMs: 4_800 })).toEqual({ retry: false });
    expect(retryDecision({ failure: { kind: 'TRANSIENT', retryAfterMs: 100 }, attempt: 1, answerStarted: false, remainingMs: 4_800, firstTokenTimeoutMs: 2_000 })).toEqual({ retry: true, delayMs: 100 });
    expect(retryDecision({ failure: { kind: 'TRANSIENT', retryAfterMs: 100 }, attempt: 1, answerStarted: false, remainingMs: 1_500, firstTokenTimeoutMs: 2_000 })).toEqual({ retry: false });
    expect(retryDecision({ failure: { kind: 'TRANSIENT', retryAfterMs: 100 }, attempt: 2, answerStarted: false, remainingMs: 4_800 })).toEqual({ retry: false });
    expect(retryDecision({ failure: { kind: 'TRANSIENT', retryAfterMs: 100 }, attempt: 1, answerStarted: true, remainingMs: 4_800 })).toEqual({ retry: false });
    for (const kind of ['PERMANENT', 'TIMEOUT', 'INTERRUPTED', 'REFUSAL', 'UNKNOWN'] as const) {
      expect(retryDecision({ failure: { kind, retryAfterMs: null }, attempt: 1, answerStarted: false, remainingMs: 4_800 })).toEqual({ retry: false });
    }
  });
});

describe('CTKL-01 §6 the 12-scenario deterministic failure-injection proof (live-call budgets: 5 s request, 2 s first token)', () => {
  it('S1 network failure before any answer: ONE bounded retry, the reply arrives, two attempts = two ledger rows', async () => {
    const h = providerHarness([{ reject: connectionFailure() }, { events: streamOf(REPLY) }], liveConfig);
    const { result, m } = await measure('S1 network failure', h, stream(h, 5_000));
    expect(result).toMatchObject({ kind: 'COMPLETE' });
    expect(m).toMatchObject({ attempts: 2, retries: 1, ledgerRows: 2, ledgerOutcomes: ['FAILED', 'SUCCEEDED'], ledgerAttributedToTurn: true, duplicatePieces: false });
  });

  it('S2 provider 5xx before any answer: ONE bounded retry, the reply arrives', async () => {
    const h = providerHarness([{ reject: http(503) }, { events: streamOf(REPLY) }], liveConfig);
    const { result, m } = await measure('S2 provider 503', h, stream(h, 5_000));
    expect(result).toMatchObject({ kind: 'COMPLETE' });
    expect(m).toMatchObject({ attempts: 2, retries: 1, ledgerOutcomes: ['FAILED', 'SUCCEEDED'] });
  });

  it('S3 rate limit: the Retry-After pause is honoured when it fits; a pause past the budget is never waited (no storm)', async () => {
    const fits = providerHarness([{ reject: http(429, 'rate_limit_exceeded', { 'retry-after-ms': '120' }) }, { events: streamOf(REPLY) }], liveConfig);
    const { result, m } = await measure('S3a rate limit, Retry-After 120 ms', fits, stream(fits, 5_000));
    expect(result).toMatchObject({ kind: 'COMPLETE' });
    expect(m.totalMs).toBeGreaterThanOrEqual(115);
    expect(m.attempts).toBe(2);

    const tooLong = providerHarness([{ reject: http(429, 'rate_limit_exceeded', { 'retry-after': '30' }) }, { events: streamOf(REPLY) }], liveConfig);
    const second = await measure('S3b rate limit, Retry-After 30 s > budget', tooLong, stream(tooLong, 5_000));
    expect(second.error).toBeInstanceOf(ModelRouterProviderError);
    expect(second.m).toMatchObject({ attempts: 1, retries: 0, failureKind: 'TRANSIENT' });
    expect(second.m.totalMs).toBeLessThan(1_000);
  });

  // RECOVERY-01 Task 9.1 (T91-X1 evidence review; declared re-anchor, candidate amendment A-9): a first-token STALL - the
  // bound expired with no answer text - is replaced by ONE fresh request inside the same budget. It was "never retried".
  // A stall that repeats is TIMEOUT after the two attempts; a deadline after the answer started is never retried.
  it('S4 first-token stall (no first token inside its bound): ONE fresh attempt answers; a repeated stall is TIMEOUT after two', async () => {
    const config = { ...liveConfig, firstTokenTimeoutMs: 150 };
    const h = providerHarness([{ events: [], hang: true }, { events: streamOf(REPLY) }], config);
    const { result, m } = await measure('S4 first-token stall, recovered', h, stream(h, 5_000));
    expect(result).toMatchObject({ kind: 'COMPLETE' });
    expect(m).toMatchObject({ attempts: 2, retries: 1, ledgerRows: 2, ledgerOutcomes: ['FAILED', 'SUCCEEDED'], duplicatePieces: false });
    const twice = providerHarness([{ events: [], hang: true }, { events: [], hang: true }, { events: streamOf(REPLY) }], config);
    const again = await measure('S4 first-token stall, repeated', twice, stream(twice, 5_000));
    expect(again.error).toBeInstanceOf(ModelRouterProviderError);
    expect(again.m).toMatchObject({ attempts: 2, retries: 1, ledgerRows: 2, failureKind: 'TIMEOUT' });
    expect(again.m.totalMs).toBeLessThan(1_500);
  });

  it('S5 refusal: the model\'s own words are the answer - one attempt, no retry, no bypass, no substitute', async () => {
    const h = providerHarness([{ events: [refusalDelta('لا أستطيع المساعدة في هذا، لكن يسعدني الحديث عن شيء آخر.'), completed()] }, { events: streamOf(REPLY) }], liveConfig);
    const { result, m, pieces } = await measure('S5 refusal (streamed)', h, stream(h, 5_000));
    expect(result).toMatchObject({ kind: 'COMPLETE' });
    expect(pieces.join('') + (result as { tail: string }).tail).toContain('لا أستطيع');
    expect(m).toMatchObject({ attempts: 1, retries: 0, ledgerRows: 1 });

    const text = providerHarness([{ events: [refusalDelta('لا أستطيع المساعدة في هذا.')] }], textConfig);
    const typed = await measure('S5 refusal (typed)', text, generate(text, 10_000));
    expect((typed.result as { content: string }).content).toContain('لا أستطيع');
    expect(typed.m.attempts).toBe(1);
  });

  it('S6 authentication / quota: PERMANENT - one attempt, failed at once, never retried', async () => {
    for (const [name, error] of [['S6a auth 401', http(401)], ['S6b quota 429 insufficient_quota', http(429, 'insufficient_quota')]] as const) {
      const h = providerHarness([{ reject: error }, { events: streamOf(REPLY) }], liveConfig);
      const { error: thrown, m } = await measure(name, h, stream(h, 5_000));
      expect(thrown).toBeInstanceOf(ModelRouterProviderError);
      expect(m).toMatchObject({ attempts: 1, retries: 0, failureKind: 'PERMANENT' });
      expect(m.totalMs).toBeLessThan(200);
    }
  });

  it('S7 structured-analysis failure while the reply stays available: cross-referenced, not re-proved here', () => {
    METRICS.push({ scenario: 'S7 structured-analysis failure (see conversation.service.spec.ts post-finalization semantic establishment)', outcome: 'CROSS_REFERENCE', attempts: 0, retries: 0, ledgerRows: 0, ledgerOutcomes: [], ledgerAttributedToTurn: true, firstReleaseMs: null, totalMs: 0, extraLedgerRows: 0, duplicatePieces: false });
    expect(true).toBe(true);
  });

  it('S8 embedding failure: the meaning door is DEGRADED at once (or at its own bound) and the lexical doors run unchanged', async () => {
    const failing: ReadingEmbedder = {
      configuration: { model: 'text-embedding-3-small', dimensions: 768 },
      embed: jest.fn(async () => { throw http(503); }),
    } as unknown as ReadingEmbedder;
    const started = performance.now();
    expect(await readingQueryEmbedding(failing, 800, 'OPEN').embedQuery('كيف كان شغلك اليوم؟')).toEqual({ state: 'DEGRADED' });
    const hanging: ReadingEmbedder = {
      configuration: { model: 'text-embedding-3-small', dimensions: 768 },
      embed: jest.fn(() => new Promise(() => undefined)),
    } as unknown as ReadingEmbedder;
    expect(await readingQueryEmbedding(hanging, 120, 'OPEN').embedQuery('كيف كان شغلك اليوم؟')).toEqual({ state: 'DEGRADED' });
    const totalMs = Math.round(performance.now() - started);
    METRICS.push({ scenario: 'S8 embedding failure (503, then a hang past its 120 ms bound)', outcome: 'DEGRADED_TO_LEXICAL', attempts: 2, retries: 0, ledgerRows: 0, ledgerOutcomes: [], ledgerAttributedToTurn: true, firstReleaseMs: null, totalMs, extraLedgerRows: 0, duplicatePieces: false });
    expect(totalMs).toBeLessThan(1_000);
  });

  it('S9 incomplete stream: before any answer it fails once (UNKNOWN, not retried); after a release its released part stands', async () => {
    const empty = providerHarness([{ events: [completed()], endWithoutTerminal: true }, { events: streamOf(REPLY) }], liveConfig);
    const first = await measure('S9a stream ended with nothing', empty, stream(empty, 5_000));
    expect(first.error).toBeInstanceOf(ModelRouterProviderError);
    expect(first.m).toMatchObject({ attempts: 1, failureKind: 'UNKNOWN' });

    const partial = providerHarness([{ events: streamOf(`${REPLY} ${REPLY}`), endWithoutTerminal: true }], liveConfig);
    const second = await measure('S9b stream ended without its terminal event after a release', partial, stream(partial, 5_000), `${REPLY} ${REPLY}`);
    expect(second.result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'TRUNCATED' });
    expect(second.m).toMatchObject({ attempts: 1, duplicatePieces: false });
  });

  it('S10 failure after audio started: no replay, no duplicate piece, one ledger row; the heard part stands', async () => {
    const events = streamOf(`${REPLY} ${REPLY}`);
    const h = providerHarness([{ events, breakAfter: { index: events.length - 4, error: http(503) } }, { events: streamOf(REPLY) }], liveConfig);
    const { result, m, pieces } = await measure('S10 503 mid-stream after a release', h, stream(h, 5_000), `${REPLY} ${REPLY}`);
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'PROVIDER_FAILED' });
    expect(pieces.length).toBeGreaterThan(0);
    expect(m).toMatchObject({ attempts: 1, retries: 0, ledgerRows: 1, ledgerOutcomes: ['FAILED'], duplicatePieces: false });
    expect(m.firstReleaseMs).not.toBeNull();
  });

  it('S11 the person interrupts during recovery: the backoff ends at once, no second attempt', async () => {
    const controller = new AbortController();
    const h = providerHarness([{ reject: http(503) }, { events: streamOf(REPLY) }], liveConfig);
    setTimeout(() => controller.abort(), 30);
    const { error, m } = await measure('S11 barge-in during the retry pause', h, stream(h, 5_000, controller.signal));
    expect(error).toBeInstanceOf(ModelRouterProviderError);
    expect(m).toMatchObject({ attempts: 1, retries: 0, ledgerRows: 1, failureKind: 'INTERRUPTED' });
    expect(m.totalMs).toBeLessThan(300);
  });

  it('S12 next-turn continuation: after a permanent failure the same router answers the next turn normally', async () => {
    const h = providerHarness([{ reject: http(401) }, { events: streamOf(REPLY) }], liveConfig);
    const failed = await measure('S12a turn n fails permanently', h, stream(h, 5_000));
    expect(failed.error).toBeInstanceOf(ModelRouterProviderError);
    h.begun.length = 0; h.settled.length = 0; h.create.mockClear();
    const next = await measure('S12b turn n+1 answers', h, stream(h, 5_000));
    expect(next.result).toMatchObject({ kind: 'COMPLETE' });
    expect(next.m).toMatchObject({ attempts: 1, ledgerOutcomes: ['SUCCEEDED'] });
  });

  it('parity: the DeepSeek router applies the same bounded retry and the same permanent rule (the integration is preserved)', async () => {
    const deepseekConfig: DeepSeekModelRouterConfig = { apiKey: 'test-only', resolveModel: resolveDeepSeekModel, maxOutputTokens: DEEPSEEK_MAX_OUTPUT_TOKENS, timeoutMs: 25_000, maxRetries: 0 };
    const ok = { choices: [{ finish_reason: 'stop', message: { content: REPLY } }], usage: { prompt_tokens: 40, completion_tokens: 9 } };
    const transient = jest.fn().mockRejectedValueOnce(http(502)).mockResolvedValueOnce(ok);
    await expect(new DeepSeekModelRouter(deepseekConfig, { chat: { completions: { create: transient } } } as never).generate(request(10_000, 'TEXT'))).resolves.toMatchObject({ content: expect.any(String) });
    expect(transient).toHaveBeenCalledTimes(2);
    const permanent = jest.fn().mockRejectedValueOnce(http(401)).mockResolvedValueOnce(ok);
    await expect(new DeepSeekModelRouter(deepseekConfig, { chat: { completions: { create: permanent } } } as never).generate(request(10_000, 'TEXT'))).rejects.toMatchObject({ failure: 'PERMANENT' });
    expect(permanent).toHaveBeenCalledTimes(1);
    const filtered = jest.fn().mockResolvedValue({ choices: [{ finish_reason: 'content_filter', message: { content: null } }] });
    await expect(new DeepSeekModelRouter(deepseekConfig, { chat: { completions: { create: filtered } } } as never).generate(request(10_000, 'TEXT'))).rejects.toMatchObject({ failure: 'REFUSAL' });
    expect(filtered).toHaveBeenCalledTimes(1);
  });
});
