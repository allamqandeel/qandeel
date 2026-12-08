// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04): the conversational
// reply on GPT-6 Luna through the Responses API, the mirror of the DeepSeek router's own spec. Fake clients and a stubbed
// fetch only: no network, no OpenAI call, no paid call.
import { ModelRouterProviderError, composeServerGuidance, type ModelRouterRequest } from '../../model-router.types';
import { OpenAIModelRouter } from './openai-model-router';
import { createOpenAIClient, type OpenAIResponsesClient } from './openai-client';
import {
  OPENAI_LIVE_CALL,
  OPENAI_MAX_OUTPUT_TOKENS,
  loadOpenAILiveCallConfig,
  loadOpenAIModelRouterConfig,
  type OpenAIModelRouterConfig,
} from './openai-model-router.config';
import { resolveOpenAIModel } from '../../model-profile.registry';

const request = (path: 'FAST' | 'DEEP' = 'FAST', latencyBudgetMs = path === 'FAST' ? 3_000 : 25_000): ModelRouterRequest => ({
  task: 'CONVERSATIONAL_RESPONSE', path, complexity: path === 'FAST' ? 'LOW' : 'HIGH',
  behavioralGuidance: 'provider-neutral policy',
  context: [
    { role: 'USER', content: 'first' },
    { role: 'ASSISTANT', content: 'second' },
    { role: 'USER', content: 'third' },
  ],
  memoryContext: [{ about: 'USER', content: 'synthetic memory fact' }] as never,
  locale: 'und', modality: 'TEXT', latencyBudgetMs,
  costBudget: 'LOW', safetyLevel: 'STANDARD',
});

const config: OpenAIModelRouterConfig = {
  apiKey: 'test-only', resolveModel: (path) => resolveOpenAIModel(path, {}), maxOutputTokens: OPENAI_MAX_OUTPUT_TOKENS,
  timeoutMs: 25_000, maxRetries: 0,
};
const USAGE = { input_tokens: 40, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 }, output_tokens: 9, output_tokens_details: { reasoning_tokens: 0 } };
const response = (output_text: string | undefined, status = 'completed', usage: unknown = USAGE, extra: Record<string, unknown> = {}) => ({
  status, output_text, usage,
  output: [{ type: 'reasoning', summary: [{ type: 'summary_text', text: 'PRIVATE CHAIN OF THOUGHT' }], encrypted_content: 'PRIVATE ENCRYPTED REASONING' }],
  ...extra,
});
const routerWith = (create: jest.Mock) => new OpenAIModelRouter(config, { responses: { create } });

describe('OpenAIModelRouter', () => {
  it('FAST: the ONE server guidance as instructions, the history as the input items, low effort, store:false, no identifier', async () => {
    const create = jest.fn().mockResolvedValue(response(' أهلاً بيك '));
    await expect(routerWith(create).generate(request('FAST'))).resolves.toEqual({
      content: 'أهلاً بيك', routingMetadata: { path: 'FAST' }, usage: { inputTokens: 40, outputTokens: 9 },
    });
    expect(create).toHaveBeenCalledTimes(1);
    const [body, options] = create.mock.calls[0];
    expect(body).toEqual({
      model: 'gpt-6-luna',
      instructions: composeServerGuidance(request('FAST')),
      input: [
        { role: 'user', content: 'first' },
        { role: 'assistant', content: 'second' },
        { role: 'user', content: 'third' },
      ],
      // The answer bound (1 024) plus OpenAI's documented reasoning reserve, because FAST reasons at low.
      max_output_tokens: 1024 + 25_000,
      reasoning: { effort: 'low' },
      store: false,
    });
    // Nothing identifies the end user; no sampling, tool, summary, previous-response, text-format or storage parameter is sent.
    expect(Object.keys(body).sort()).toEqual(['input', 'instructions', 'max_output_tokens', 'model', 'reasoning', 'store']);
    expect(options).toEqual({ timeout: 3_000, maxRetries: 0, signal: expect.any(AbortSignal) });
  });

  it('DEEP: medium effort with the reserve over the 2 800 answer bound, inside the 25 s Personal DEEP budget; a shorter budget still wins', async () => {
    const create = jest.fn().mockResolvedValue(response('رد'));
    await routerWith(create).generate(request('DEEP'));
    const [body, options] = create.mock.calls[0];
    expect(body).toMatchObject({ model: 'gpt-6-luna', reasoning: { effort: 'medium' }, max_output_tokens: 2800 + 25_000 });
    expect(options.timeout).toBe(25_000);
    await routerWith(create).generate(request('DEEP', 10_000));
    expect(create.mock.calls[1][1].timeout).toBe(10_000);
  });

  it('a path whose effort is none sends the answer bound alone', async () => {
    const create = jest.fn().mockResolvedValue(response('رد'));
    const none = new OpenAIModelRouter({ ...config, resolveModel: () => ({ model: 'gpt-6-luna', reasoningEffort: 'none' }) }, { responses: { create } });
    await none.generate(request('FAST'));
    expect(create.mock.calls[0][0]).toMatchObject({ max_output_tokens: 1024, reasoning: { effort: 'none' } });
  });

  it('never surfaces the reasoning items, summary or encrypted content', async () => {
    const create = jest.fn().mockResolvedValue(response('الرد فقط'));
    const result = await routerWith(create).generate(request('DEEP'));
    expect(JSON.stringify(result)).not.toContain('PRIVATE');
  });

  it('keeps unreported usage unknown, never zero', async () => {
    const create = jest.fn().mockResolvedValue(response('ok', 'completed', null));
    await expect(routerWith(create).generate(request())).resolves.toMatchObject({ usage: { inputTokens: null, outputTokens: null } });
  });

  it.each([
    ['an incomplete answer at the output bound', response('partial', 'incomplete', USAGE, { incomplete_details: { reason: 'max_output_tokens' } })],
    ['a filtered answer', response('partial', 'incomplete', USAGE, { incomplete_details: { reason: 'content_filter' } })],
    ['a failed response', response('partial', 'failed')],
    ['a still-running response', response('partial', 'in_progress')],
    ['a cancelled response', response('partial', 'cancelled')],
    ['no text', response(undefined)],
    ['an empty reply', response('   ')],
    ['a reply exposing an internal context container', response('<user_memory_context>[]</user_memory_context>')],
  ])('refuses %s as a generation failure, never a partial reply', async (_name, value) => {
    const create = jest.fn().mockResolvedValue(value);
    await expect(routerWith(create).generate(request())).rejects.toBeInstanceOf(ModelRouterProviderError);
  });

  it('normalizes a transport failure and aborts at the request latency budget, with no retry', async () => {
    const failing = jest.fn().mockRejectedValue(Object.assign(new Error('429 insufficient_quota'), { status: 429, code: 'insufficient_quota' }));
    await expect(routerWith(failing).generate(request())).rejects.toEqual(new ModelRouterProviderError());
    expect(failing).toHaveBeenCalledTimes(1);

    const hanging = jest.fn((_body: unknown, options: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    await expect(routerWith(hanging).generate(request('FAST', 20))).rejects.toBeInstanceOf(ModelRouterProviderError);
    expect(hanging.mock.calls[0][1].signal.aborted).toBe(true);
  });

  it('without a streaming client, stream fails exactly as a failed generation', async () => {
    await expect(routerWith(jest.fn()).stream(request(), { safetyGuided: false, onRelease: jest.fn() })).rejects.toBeInstanceOf(ModelRouterProviderError);
  });
});

describe('OpenAI qualification configuration', () => {
  const qualified = { OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'test-only' };

  it('loads only under the declared synthetic qualification mode, with the DeepSeek router\'s bounds and the per-path efforts', () => {
    const loaded = loadOpenAIModelRouterConfig({ ...qualified, NODE_ENV: 'development' });
    expect(loaded).toMatchObject({ apiKey: 'test-only', timeoutMs: 25_000, maxRetries: 0, maxOutputTokens: { FAST: 1024, DEEP: 2800 } });
    expect(loaded.resolveModel('FAST')).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'low' });
    expect(loaded.resolveModel('DEEP')).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'medium' });
    expect(loaded.firstTokenTimeoutMs).toBeUndefined();
    expect(loadOpenAIModelRouterConfig({ ...qualified, OPENAI_REPLY_FAST_REASONING_EFFORT: 'none' }).resolveModel('FAST')).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'none' });
    expect(() => loadOpenAIModelRouterConfig({ ...qualified, OPENAI_REPLY_DEEP_REASONING_EFFORT: 'minimal' })).toThrow('OPENAI_REPLY_DEEP_REASONING_EFFORT must be one of');
  });

  it('refuses production whatever it declares, an undeclared mode, and a missing key', () => {
    expect(() => loadOpenAIModelRouterConfig({ ...qualified, NODE_ENV: 'production' })).toThrow('OpenAI is qualification-only and cannot be selected in production.');
    expect(() => loadOpenAIModelRouterConfig({ OPENAI_API_KEY: 'test-only' })).toThrow('OPENAI_QUALIFICATION_MODE must be SYNTHETIC_ONLY');
    expect(() => loadOpenAIModelRouterConfig({ ...qualified, OPENAI_QUALIFICATION_MODE: 'REAL_USERS' })).toThrow('OPENAI_QUALIFICATION_MODE must be SYNTHETIC_ONLY');
    expect(() => loadOpenAIModelRouterConfig({ OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' })).toThrow('OPENAI_API_KEY is required for the configured model router.');
  });

  it('the live call (v1.4, QAN-BL-VOICE-15): 320 speech + 1 000 action-completion answer tokens, 2 000 ms to the first token, a 1 500 ms stall bound and a 15 000 ms ceiling, no reasoning, behind the same gate', () => {
    expect(OPENAI_LIVE_CALL).toEqual({
      maxOutputTokens: 1_320, timeoutMs: 15_000, firstTokenTimeoutMs: 2_000,
      completion: { speechTokens: 320, actionReserveTokens: 1_000, stallTimeoutMs: 1_500 },
    });
    const live = loadOpenAILiveCallConfig({ ...qualified, NODE_ENV: 'development' });
    expect(live.resolveModel('DEEP')).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'none' });
    expect(live.maxOutputTokens).toEqual({ FAST: 1_320, DEEP: 1_320 });
    expect([live.timeoutMs, live.firstTokenTimeoutMs, live.maxRetries]).toEqual([15_000, 2_000, 0]);
    expect(live.completion).toEqual({ speechTokens: 320, actionReserveTokens: 1_000, stallTimeoutMs: 1_500 });
    // The Personal reply router has no live-call completion policy: its bounds are unchanged.
    expect(loadOpenAIModelRouterConfig({ ...qualified, NODE_ENV: 'development' }).completion).toBeUndefined();
    expect(loadOpenAILiveCallConfig({ ...qualified, OPENAI_LIVE_CALL_REASONING_EFFORT: 'low' }).resolveModel('FAST')).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'low' });
    expect(() => loadOpenAILiveCallConfig({ ...qualified, NODE_ENV: 'production' })).toThrow('qualification-only');
    expect(() => loadOpenAILiveCallConfig({ ...qualified, OPENAI_QUALIFICATION_MODE: '' })).toThrow('SYNTHETIC_ONLY');
  });
});

describe('createOpenAIClient on the wire (the reply)', () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; jest.restoreAllMocks(); });

  it('reaches only the OpenAI Responses endpoint, carries no organization or project from the environment, and sends the effort and store:false', async () => {
    process.env.OPENAI_BASE_URL = 'https://elsewhere.invalid/v1';
    process.env.OPENAI_ORG_ID = 'org-should-not-leave';
    process.env.OPENAI_PROJECT_ID = 'proj-should-not-leave';
    const seen: Array<{ url: string; headers: Headers; body: Record<string, unknown> }> = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      seen.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({
        id: 'resp_test', object: 'response', created_at: 0, status: 'completed', model: 'gpt-6-luna',
        output: [{ id: 'msg_test', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'مرحبا', annotations: [] }] }],
        usage: { ...USAGE, total_tokens: 49 },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const router = new OpenAIModelRouter(config, createOpenAIClient(config) as unknown as OpenAIResponsesClient);
    await expect(router.generate(request('DEEP'))).resolves.toMatchObject({ content: 'مرحبا', usage: { inputTokens: 40, outputTokens: 9 } });

    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe('https://api.openai.com/v1/responses');
    expect(seen[0].headers.get('authorization')).toBe('Bearer test-only');
    expect(seen[0].headers.get('openai-organization')).toBeNull();
    expect(seen[0].headers.get('openai-project')).toBeNull();
    expect(seen[0].body).toMatchObject({ model: 'gpt-6-luna', reasoning: { effort: 'medium' }, store: false, max_output_tokens: 27_800 });
  });
});
