// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the streamed VOICE NOTE reply (S8B-04 CP2, D-S2) and the live call's
// REALTIME reply (S8B-05 CP2 §5) on GPT-6 Luna through the Responses API stream, the mirror of the DeepSeek stream and
// live-call specs. A fake streaming client only: no network, no OpenAI call, no paid call.
import { ModelRouterProviderError, composeServerGuidance, type ModelRouterReleasedSpeech, type ModelRouterRequest } from '../../model-router.types';
import { releaseModelOutput } from '../../model-output-release-guard';
import { stripSpeechMarkup } from '../../../speech-rendering/speech-markup';
import { OpenAIModelRouter } from './openai-model-router';
import { OPENAI_MAX_OUTPUT_TOKENS, loadOpenAILiveCallConfig, type OpenAIModelRouterConfig } from './openai-model-router.config';
import { resolveOpenAIModel } from '../../model-profile.registry';
import { accountedOpenAIResponsesStream } from '../../../ai-usage/accounted-provider-clients';
import {
  AiProviderCallAccounting,
  type AiProviderCallBeginRecord,
  type AiProviderCallSettleRecord,
} from '../../../ai-usage/ai-provider-call-accounting';
import { runWithAiUsageAttribution } from '../../../ai-usage/ai-usage-attribution';

const USER = '11111111-1111-4111-8111-111111111111';
const ECHO = 'Keep ordinary conversation concise and never lecture the person about anything at all.';
const REPLY = '[[speech:ar-EG | bright, glad, an easy smile]]\nأهلًا بك! سعيد أنك كتبت لي اليوم. كيف كان يومك؟ أخبرني بما حدث.';
// The chunk (3 characters each) after which the first sentence has been released: the old 15-character delivery line
// plus 12 chunks, moved by the longer RECOVERY-01 Task 8 opening line (language and direction) so the failure still
// comes after a release.
const AFTER_FIRST_RELEASE = 12 + Math.ceil((REPLY.indexOf('\n') - '[[speech:JOY]]'.length) / 3);
const USAGE = { input_tokens: 40, input_tokens_details: { cached_tokens: 10, cache_write_tokens: 0 }, output_tokens: 12, output_tokens_details: { reasoning_tokens: 0 } };

const request = (path: 'FAST' | 'DEEP' = 'FAST', latencyBudgetMs = 3_000): ModelRouterRequest => ({
  task: 'CONVERSATIONAL_RESPONSE', path, complexity: path === 'FAST' ? 'LOW' : 'HIGH',
  behavioralGuidance: `You are Qandeel. ${ECHO}`,
  context: [
    { role: 'USER', content: 'first' },
    { role: 'ASSISTANT', content: 'second' },
    { role: 'USER', content: 'third' },
  ],
  locale: 'ar', modality: 'TEXT', latencyBudgetMs,
  costBudget: 'LOW', safetyLevel: 'STANDARD',
});

const config: OpenAIModelRouterConfig = {
  apiKey: 'test-only', resolveModel: (path) => resolveOpenAIModel(path, {}), maxOutputTokens: OPENAI_MAX_OUTPUT_TOKENS,
  timeoutMs: 25_000, maxRetries: 0,
};

function chunks(text: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

type Event = Record<string, unknown>;
const textDelta = (delta: string): Event => ({ type: 'response.output_text.delta', delta });
const reasoningDelta = (delta: string): Event => ({ type: 'response.reasoning_summary_text.delta', delta });
const refusalDelta = (delta: string): Event => ({ type: 'response.refusal.delta', delta });
const completed = (usage: unknown = USAGE): Event => ({ type: 'response.completed', response: { status: 'completed', usage } });
const incomplete = (reason: string, usage: unknown = USAGE): Event => ({ type: 'response.incomplete', response: { status: 'incomplete', incomplete_details: { reason }, usage } });
const failed = (): Event => ({ type: 'response.failed', response: { status: 'failed', usage: null } });

/** The events OpenAI would stream for this reply: text deltas, then the terminal event carrying the usage. */
const streamOf = (text: string, size = 3, terminal: Event = completed()): Event[] => [...chunks(text, size).map(textDelta), terminal];

interface Script {
  readonly events: readonly Event[];
  /** Thrown after this many events were yielded. */
  readonly failAfter?: number;
  /** After this many events, wait until the request's signal aborts (then fail as the SDK does). */
  readonly hangAfter?: number;
}

function harness(script: Script, routerConfig: OpenAIModelRouterConfig = config) {
  const seen: string[] = [];
  const begun: AiProviderCallBeginRecord[] = [];
  const settled: AiProviderCallSettleRecord[] = [];
  const accounting = new AiProviderCallAccounting({
    begin: async (record) => { begun.push(record); },
    settle: async (record) => { settled.push(record); },
  });
  const track = jest.spyOn(accounting, 'track');
  const create = jest.fn(async (_body: Record<string, unknown>, options: { signal: AbortSignal; timeout?: number }) => {
    async function* generate(): AsyncGenerator<Event> {
      let index = 0;
      for (const event of script.events) {
        if (script.failAfter === index) throw new Error('stream broke');
        if (script.hangAfter === index) {
          await new Promise((_resolve, reject) => {
            if (options.signal.aborted) reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
            options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
          });
        }
        seen.push(`event:${index}`);
        yield event;
        index += 1;
      }
      seen.push('end');
    }
    return generate();
  });
  const streaming = accountedOpenAIResponsesStream({ responses: { create } }, 'CONVERSATION_REPLY', accounting);
  const unusedCreate = jest.fn();
  const router = new OpenAIModelRouter(routerConfig, { responses: { create: unusedCreate } }, undefined, streaming);
  const pieces: string[] = [];
  const speeches: ModelRouterReleasedSpeech[] = [];
  const run = (options: { safetyGuided?: boolean; signal?: AbortSignal; onRelease?: (piece: string) => void } = {}, req = request()) =>
    runWithAiUsageAttribution({ userId: USER }, () => router.stream(req, {
      safetyGuided: options.safetyGuided ?? false,
      signal: options.signal,
      onRelease: (piece, speech) => {
        seen.push(`release:${piece}`);
        pieces.push(piece);
        speeches.push(speech);
        options.onRelease?.(piece);
      },
    }));
  return { run, create, unusedCreate, speeches, seen, pieces, begun, settled, track };
}

/** What the non-streaming path stores for this full candidate (the whole-candidate guard, then the markup parser). */
function stored(raw: string, guidance = composeServerGuidance(request())): string {
  const parsed = stripSpeechMarkup(releaseModelOutput(raw, guidance), { safetyGuided: false });
  if (parsed.kind !== 'OK') throw new Error('malformed');
  return parsed.text;
}

describe('OpenAIModelRouter.stream (S8B-04 CP2 D-S2 on GPT-6 Luna)', () => {
  it('sends the generate request plus stream: true without obfuscation, through ONE accounted attempt', async () => {
    const h = harness({ events: streamOf(REPLY) });
    await h.run();
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.unusedCreate).not.toHaveBeenCalled();
    const [body, options] = h.create.mock.calls[0];
    expect(body).toEqual({
      model: 'gpt-6-luna',
      instructions: composeServerGuidance(request()),
      input: [
        { role: 'user', content: 'first' },
        { role: 'assistant', content: 'second' },
        { role: 'user', content: 'third' },
      ],
      max_output_tokens: 1024 + 25_000,
      reasoning: { effort: 'low' },
      store: false,
      stream: true,
      stream_options: { include_obfuscation: false },
    });
    expect(options).toEqual({ timeout: 3_000, maxRetries: 0, signal: expect.any(AbortSignal) });
    expect(h.track).toHaveBeenCalledTimes(1);
    expect(h.begun).toEqual([expect.objectContaining({ provider: 'OPENAI', operation: 'OPENAI_RESPONSES_CREATE', requestedModel: 'gpt-6-luna', featureFamily: 'CONVERSATION_REPLY', processingPath: 'FAST' })]);
    expect(h.settled).toEqual([expect.objectContaining({ outcome: 'SUCCEEDED' })]);
  });

  it('DEEP: the same model, effort and budget resolution as generate', async () => {
    const h = harness({ events: streamOf(REPLY) });
    await h.run({}, request('DEEP', 25_000));
    const [body, options] = h.create.mock.calls[0];
    expect(body).toMatchObject({ model: 'gpt-6-luna', reasoning: { effort: 'medium' }, max_output_tokens: 2800 + 25_000, stream: true });
    expect(options.timeout).toBe(25_000);
  });

  it('releases pieces before the stream ends, and released + tail is exactly what the non-streaming path stores', async () => {
    const h = harness({ events: streamOf(REPLY) });
    const result = await h.run();
    expect(result.kind).toBe('COMPLETE');
    if (result.kind !== 'COMPLETE') return;
    expect(result.text).toBe(stored(REPLY));
    expect(h.pieces.join('') + result.tail).toBe(result.text);
    expect(result.performance).toEqual({ language: 'ar-EG', directions: [{ at: 0, text: 'bright, glad, an easy smile' }], sensitive: false });
    // RECOVERY-01 Task 8: each piece carries the performance in effect over it (the opening direction, carried to 0).
    for (const speech of h.speeches) expect(speech.performance).toEqual({ language: 'ar-EG', directions: [{ at: 0, text: 'bright, glad, an easy smile' }], sensitive: false });
    expect(result.routingMetadata).toEqual({ path: 'FAST' });
    expect(h.pieces.length).toBeGreaterThan(0);
    const firstRelease = h.seen.findIndex((event) => event.startsWith('release:'));
    expect(firstRelease).toBeGreaterThanOrEqual(0);
    expect(firstRelease).toBeLessThan(h.seen.indexOf('end'));
    for (const piece of h.pieces) expect(piece).not.toMatch(/\[\[|\]\]/u);
  });

  it('reads the usage from the terminal event into the ledger\'s partition; an unreported usage stays unknown, never zero', async () => {
    const h = harness({ events: streamOf(REPLY) });
    await expect(h.run()).resolves.toMatchObject({ usage: { inputTokens: 40, outputTokens: 12 } });
    expect(h.settled[0]).toMatchObject({ usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 30, CACHE_READ_INPUT_TOKEN: 10, CACHE_WRITE_INPUT_TOKEN: 0, OUTPUT_TOKEN: 12 } } });

    const none = harness({ events: streamOf(REPLY, 5, completed(null)) });
    await expect(none.run()).resolves.toMatchObject({ kind: 'COMPLETE', usage: { inputTokens: null, outputTokens: null } });
    expect(none.settled[0]).toMatchObject({ outcome: 'SUCCEEDED', usage: { completeness: 'ABSENT' } });
  });

  it('never reads a reasoning summary into the reply', async () => {
    const h = harness({ events: [reasoningDelta('PRIVATE CHAIN OF THOUGHT. '), reasoningDelta('MORE PRIVATE.'), ...streamOf(REPLY)] });
    const result = await h.run({}, request('DEEP', 25_000));
    expect(result.kind).toBe('COMPLETE');
    expect(JSON.stringify(result)).not.toMatch(/PRIVATE/u);
    expect(h.pieces.join('')).not.toMatch(/PRIVATE/u);
    if (result.kind === 'COMPLETE') expect(result.text).toBe(stored(REPLY));
  });

  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (§5-B of the Product Owner's Corrective Execution directive, 2026-12-05):
  // a refusal is the model's own answer, handled naturally - its words pass the same release guard as any answer and are
  // the reply; it is never retried, never bypassed and never replaced (was: a refusal was never read, so a refusing model
  // produced a failed turn and silence).
  it('releases a refusal as the answer, through the same guard, with no second attempt', async () => {
    const h = harness({ events: [reasoningDelta('PRIVATE. '), refusalDelta('لا أستطيع المساعدة في هذا.'), completed()] });
    const result = await h.run({}, request('DEEP', 25_000));
    expect(result).toMatchObject({ kind: 'COMPLETE' });
    if (result.kind === 'COMPLETE') expect(h.pieces.join('') + result.tail).toContain('لا أستطيع');
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(result)).not.toMatch(/PRIVATE/u);
  });

  it('a guidance echo after a release is WITHHELD_TAIL; with nothing released it throws', async () => {
    const leaked = `أهلًا بك! ${ECHO} تمام.`;
    const h = harness({ events: streamOf(leaked) });
    const result = await h.run();
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'GUIDANCE_ECHO', released: 'أهلًا بك!' });
    expect(h.pieces.join('')).toBe('أهلًا بك!');
    expect(h.pieces.join('')).not.toContain('Keep ordinary');

    const whole = harness({ events: streamOf(`${ECHO} تمام.`) });
    await expect(whole.run()).rejects.toBeInstanceOf(ModelRouterProviderError);
    expect(whole.pieces).toEqual([]);
  });

  it('an incomplete stream (the output bound, a filter) after a release is WITHHELD_TAIL TRUNCATED; before any release it throws', async () => {
    const h = harness({ events: streamOf(REPLY, 3, incomplete('max_output_tokens')) });
    const result = await h.run();
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'TRUNCATED', usage: { inputTokens: 40, outputTokens: 12 } });
    if (result.kind === 'WITHHELD_TAIL') expect(result.released).toBe(h.pieces.join(''));
    expect(h.pieces.length).toBeGreaterThan(0);

    const filtered = harness({ events: streamOf(REPLY, 3, incomplete('content_filter')) });
    await expect(filtered.run()).resolves.toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'TRUNCATED' });
    const early = harness({ events: streamOf('أهلًا', 3, incomplete('max_output_tokens')) });
    await expect(early.run()).rejects.toBeInstanceOf(ModelRouterProviderError);
    const unfinished = harness({ events: chunks('أهلًا', 2).map(textDelta) });
    await expect(unfinished.run()).rejects.toBeInstanceOf(ModelRouterProviderError);
    const failedLate = harness({ events: streamOf(REPLY, 3, failed()) });
    await expect(failedLate.run()).resolves.toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'TRUNCATED', usage: { inputTokens: null, outputTokens: null } });
  });

  it('a provider failure mid-stream after a release is WITHHELD_TAIL PROVIDER_FAILED, settled FAILED with unknown usage', async () => {
    const h = harness({ events: streamOf(REPLY, 3), failAfter: AFTER_FIRST_RELEASE });
    const result = await h.run();
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'PROVIDER_FAILED', usage: { inputTokens: null, outputTokens: null } });
    if (result.kind === 'WITHHELD_TAIL') expect(result.released).toBe(h.pieces.join(''));
    expect(h.pieces.length).toBeGreaterThan(0);
    expect(h.track).toHaveBeenCalledTimes(1);
    expect(h.settled).toEqual([expect.objectContaining({ outcome: 'FAILED', usage: { completeness: 'ABSENT' } })]);

    const errored = harness({ events: [...chunks(REPLY, 3).map(textDelta), { type: 'error', message: 'server error' }] });
    await expect(errored.run()).resolves.toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'PROVIDER_FAILED' });
    expect(errored.settled).toEqual([expect.objectContaining({ outcome: 'FAILED' })]);
  });

  it('a provider failure before any release throws ModelRouterProviderError', async () => {
    const broken = harness({ events: streamOf(REPLY, 3), failAfter: 2 });
    await expect(broken.run()).rejects.toEqual(new ModelRouterProviderError());
    expect(broken.pieces).toEqual([]);
    expect(broken.settled).toEqual([expect.objectContaining({ outcome: 'FAILED' })]);

    const refused = harness({ events: [] });
    refused.create.mockRejectedValueOnce(Object.assign(new Error('429 insufficient_quota'), { status: 429, code: 'insufficient_quota' }));
    await expect(refused.run()).rejects.toBeInstanceOf(ModelRouterProviderError);
    expect(refused.create).toHaveBeenCalledTimes(1);
  });

  it('an external abort stops the stream: after a release it is WITHHELD_TAIL PROVIDER_FAILED', async () => {
    const external = new AbortController();
    const h = harness({ events: streamOf(REPLY, 3), hangAfter: AFTER_FIRST_RELEASE });
    const result = await h.run({ signal: external.signal, onRelease: () => external.abort() });
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'PROVIDER_FAILED' });
    expect(h.create.mock.calls[0][1].signal.aborted).toBe(true);
    expect(h.seen).not.toContain('end');
  });

  it('an already-aborted signal never reaches the provider', async () => {
    const external = new AbortController();
    external.abort();
    const h = harness({ events: streamOf(REPLY) });
    await expect(h.run({ signal: external.signal })).rejects.toBeInstanceOf(ModelRouterProviderError);
    expect(h.create).not.toHaveBeenCalled();
    expect(h.settled).toEqual([expect.objectContaining({ outcome: 'CANCELLED_BEFORE_PROVIDER' })]);
  });

  it('the latency budget aborts a hanging stream', async () => {
    const h = harness({ events: streamOf(REPLY, 3), hangAfter: 0 });
    await expect(h.run({}, request('FAST', 20))).rejects.toBeInstanceOf(ModelRouterProviderError);
    expect(h.create.mock.calls[0][1].signal.aborted).toBe(true);
  });

  it('an onRelease that throws ends the stream as a provider failure after release', async () => {
    const h = harness({ events: streamOf(REPLY, 3) });
    const result = await h.run({ onRelease: () => { throw new Error('playback refused'); } });
    expect(result).toMatchObject({ kind: 'WITHHELD_TAIL', reason: 'PROVIDER_FAILED' });
    expect(h.pieces).toHaveLength(1);
    expect(h.seen).not.toContain('end');
    expect(h.settled).toEqual([expect.objectContaining({ outcome: 'FAILED' })]);
  });

  it('a GUIDED turn releases nothing early: the whole reply comes back as the tail, with the Safety line', async () => {
    const h = harness({ events: streamOf(REPLY) });
    const result = await h.run({ safetyGuided: true });
    expect(h.pieces).toEqual([]);
    expect(result).toMatchObject({ kind: 'COMPLETE', performance: { sensitive: true } });
    if (result.kind === 'COMPLETE') expect(result.tail).toBe(result.text);
  });
});

describe('S8B-05 CP2 the live call REALTIME router on GPT-6 Luna (VA-1 / VA-4)', () => {
  const ENV = { NODE_ENV: 'development', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'test-only' } as NodeJS.ProcessEnv;
  const liveRequest = (): ModelRouterRequest => ({
    task: 'CONVERSATIONAL_RESPONSE', path: 'FAST', complexity: 'LOW', behavioralGuidance: 'You are Qandeel.',
    context: [{ role: 'USER', content: 'مرحبا' }], locale: 'ar', modality: 'TEXT', latencyBudgetMs: 5_000, costBudget: 'LOW', safetyLevel: 'STANDARD',
  });

  function live(firstDelayMs: number | 'NEVER', firstTokenTimeoutMs = 60) {
    const settled: AiProviderCallSettleRecord[] = [];
    const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async (record) => { settled.push(record); } });
    const create = jest.fn(async (_body: Record<string, unknown>, options: { signal: AbortSignal }) => {
      async function* generate(): AsyncGenerator<Event> {
        await new Promise<void>((resolve, reject) => {
          const abort = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          if (options.signal.aborted) return abort();
          options.signal.addEventListener('abort', abort);
          if (firstDelayMs !== 'NEVER') setTimeout(resolve, firstDelayMs);
        });
        yield textDelta('أهلًا بك، كيف حالك اليوم؟ ');
        yield textDelta('أنا هنا.');
        yield completed({ input_tokens: 9, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 }, output_tokens: 4 });
      }
      return generate();
    });
    const liveConfig: OpenAIModelRouterConfig = { ...loadOpenAILiveCallConfig(ENV), firstTokenTimeoutMs };
    const router = new OpenAIModelRouter(liveConfig, { responses: { create: jest.fn() } }, undefined,
      accountedOpenAIResponsesStream({ responses: { create } }, 'CONVERSATION_REPLY', accounting));
    const run = () => runWithAiUsageAttribution({ userId: USER }, () => router.stream(liveRequest(), { safetyGuided: false, onRelease: () => undefined }));
    return { run, create, settled };
  }

  it('sends 320 speech + 1 000 action-completion answer tokens with no reasoning (no reserve) and the 15 000 ms ceiling (v1.4, QAN-BL-VOICE-15), and a first token inside its budget completes', async () => {
    const h = live(10);
    const result = await h.run();
    expect(result.kind).toBe('COMPLETE');
    const [body, options] = h.create.mock.calls[0]!;
    expect(body).toMatchObject({ model: 'gpt-6-luna', max_output_tokens: 1_320, reasoning: { effort: 'none' }, store: false, stream: true });
    expect(options).toMatchObject({ timeout: 15_000, maxRetries: 0 });
    expect(h.settled).toEqual([expect.objectContaining({ outcome: 'SUCCEEDED', usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 9, CACHE_READ_INPUT_TOKEN: 0, CACHE_WRITE_INPUT_TOKEN: 0, OUTPUT_TOKEN: 4 } } })]);
  });

  it('no first token within the budget aborts the stream: nothing released, ONE fresh attempt (T91-X1 stall), then the reply fails; one ledger row per attempt', async () => {
    const h = live('NEVER', 40);
    const started = Date.now();
    await expect(h.run()).rejects.toBeInstanceOf(ModelRouterProviderError);
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(h.settled).toHaveLength(2);
    expect(h.settled.map((r) => r.outcome)).not.toContain('SUCCEEDED');
  });
});
