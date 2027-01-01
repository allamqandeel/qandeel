// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04): the ONE OpenAI
// transport - GPT-6 Luna through the Responses API. Fake clients and a stubbed fetch only: no network, no OpenAI call,
// no paid call.
import { BrainUnavailableError } from '../../structured-brain-client';
import {
  assertOpenAILunaSelection,
  createOpenAIClient,
  OPENAI_API_BASE_URL,
  OPENAI_EMBEDDING_MODEL,
  OPENAI_LUNA_MODEL,
  OPENAI_REASONING_EFFORTS,
  OPENAI_REASONING_RESERVE_TOKENS,
  openAIMaxOutputTokens,
  openAIResponseContent,
  openAIResponseUsage,
  openAIStructuredBrain,
  openAIStructuredRequest,
  readOpenAIReasoningEffort,
  requireOpenAIQualification,
  type OpenAIResponseShape,
  type OpenAIResponsesClient,
} from './openai-client';

const SCHEMA = { type: 'object', properties: { a: { type: 'string' } }, required: ['a'], additionalProperties: false };
const REQUEST = { instructions: 'Read the unit.', schema: SCHEMA, data: '{"a":"\\u003cx\\u003e"}', maxTokens: 512 };
const OPTIONS = { timeout: 1_000, maxRetries: 0 as const, signal: new AbortController().signal };
const ROLE = { model: OPENAI_LUNA_MODEL, reasoningEffort: 'low', schemaName: 'cu_segmentation' } as const;
const USAGE = { input_tokens: 30, input_tokens_details: { cached_tokens: 10, cache_write_tokens: 0 }, output_tokens: 7, output_tokens_details: { reasoning_tokens: 3 } };
const response = (output_text: string | undefined, status = 'completed', usage: unknown = USAGE): OpenAIResponseShape => ({ status, output_text, usage } as OpenAIResponseShape);
const QUALIFIED = { NODE_ENV: 'development', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: ' test-only ' } as NodeJS.ProcessEnv;

describe('CROSS-TOPIC-KNOWLEDGE-LINKS-01 the OpenAI transport', () => {
  it('fixes the endpoint, the selected models and the documented efforts as constants: no variable redirects a request or selects another model', () => {
    expect(OPENAI_API_BASE_URL).toBe('https://api.openai.com/v1');
    expect(OPENAI_LUNA_MODEL).toBe('gpt-6-luna');
    expect(OPENAI_EMBEDDING_MODEL).toBe('text-embedding-3-small');
    expect(OPENAI_REASONING_EFFORTS).toEqual(['none', 'low', 'medium', 'high', 'xhigh', 'max']);
    expect(OPENAI_REASONING_RESERVE_TOKENS).toBe(25_000);
  });

  it('the qualification gate: production refused whatever is declared, SYNTHETIC_ONLY declared, the key present and trimmed', () => {
    expect(requireOpenAIQualification(QUALIFIED, 'x')).toBe('test-only');
    expect(() => requireOpenAIQualification({ ...QUALIFIED, NODE_ENV: 'production' }, 'x')).toThrow('OpenAI is qualification-only and cannot be selected in production.');
    expect(() => requireOpenAIQualification({ OPENAI_API_KEY: 'k' }, 'x')).toThrow('OPENAI_QUALIFICATION_MODE must be SYNTHETIC_ONLY: OpenAI may process synthetic qualification data only.');
    expect(() => requireOpenAIQualification({ ...QUALIFIED, OPENAI_QUALIFICATION_MODE: 'REAL_USERS' }, 'x')).toThrow('OPENAI_QUALIFICATION_MODE must be SYNTHETIC_ONLY');
    expect(() => requireOpenAIQualification({ OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' }, 'the configured model router')).toThrow('OPENAI_API_KEY is required for the configured model router.');
    expect(() => requireOpenAIQualification({ OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: '  ' }, 'x')).toThrow('OPENAI_API_KEY is required');
  });

  it('a role\'s provider / model variable may only agree: another provider or another paid OpenAI model is refused, never substituted', () => {
    expect(() => assertOpenAILunaSelection({}, 'FOCUS_RESOLUTION')).not.toThrow();
    expect(() => assertOpenAILunaSelection({ FOCUS_RESOLUTION_PROVIDER: 'openai', FOCUS_RESOLUTION_MODEL: 'gpt-6-luna' }, 'FOCUS_RESOLUTION')).not.toThrow();
    expect(() => assertOpenAILunaSelection({ FOCUS_RESOLUTION_PROVIDER: 'DEEPSEEK' }, 'FOCUS_RESOLUTION')).toThrow('FOCUS_RESOLUTION_PROVIDER must be OPENAI.');
    for (const other of ['gpt-5-mini', 'gpt-6', 'o4-mini', 'deepseek-flash']) {
      expect(() => assertOpenAILunaSelection({ FOCUS_RESOLUTION_MODEL: other }, 'FOCUS_RESOLUTION')).toThrow('FOCUS_RESOLUTION_MODEL must be gpt-6-luna.');
    }
  });

  it('a reasoning effort is one of the six documented values, exactly, or the role\'s default', () => {
    expect(readOpenAIReasoningEffort(undefined, 'medium', 'X')).toBe('medium');
    expect(readOpenAIReasoningEffort('  ', 'none', 'X')).toBe('none');
    for (const effort of OPENAI_REASONING_EFFORTS) expect(readOpenAIReasoningEffort(` ${effort} `, 'medium', 'X')).toBe(effort);
    for (const bad of ['minimal', 'Low', 'MAX', '2', 'auto']) {
      expect(() => readOpenAIReasoningEffort(bad, 'medium', 'X')).toThrow('X must be one of none, low, medium, high, xhigh, max.');
    }
  });

  it('the output bound is the answer bound, plus the documented reasoning reserve whenever the role reasons at all', () => {
    expect(openAIMaxOutputTokens(512, 'none')).toBe(512);
    for (const effort of ['low', 'medium', 'high', 'xhigh', 'max'] as const) expect(openAIMaxOutputTokens(512, effort)).toBe(25_512);
  });

  it('one structured request: instructions, the data as the one user input, the strict JSON Schema format, the role\'s effort, store:false', () => {
    const body = openAIStructuredRequest(REQUEST, ROLE);
    expect(body).toEqual({
      model: 'gpt-6-luna',
      instructions: 'Read the unit.',
      input: [{ role: 'user', content: '{"a":"\\u003cx\\u003e"}' }],
      max_output_tokens: 25_512,
      reasoning: { effort: 'low' },
      text: { format: { type: 'json_schema', name: 'cu_segmentation', schema: SCHEMA, strict: true } },
      store: false,
    });
    // Nothing identifies the end user; no tool, sampling, summary, previous-response or storage parameter is sent.
    expect(Object.keys(body).sort()).toEqual(['input', 'instructions', 'max_output_tokens', 'model', 'reasoning', 'store', 'text']);
    expect(openAIStructuredRequest(REQUEST, { ...ROLE, reasoningEffort: 'none' }).max_output_tokens).toBe(512);
  });

  it('exactly one COMPLETED, non-empty answer is content; incomplete, running, cancelled or empty is no answer; failed is unavailability', () => {
    expect(openAIResponseContent(response('{"a":"x"}'))).toBe('{"a":"x"}');
    expect(openAIResponseContent(response('   '))).toBeUndefined();
    expect(openAIResponseContent(response(undefined))).toBeUndefined();
    expect(openAIResponseContent({ ...response('{"a":"x"}', 'incomplete'), incomplete_details: { reason: 'max_output_tokens' } } as never)).toBeUndefined();
    expect(openAIResponseContent({ ...response('{"a":"x"}', 'incomplete'), incomplete_details: { reason: 'content_filter' } } as never)).toBeUndefined();
    for (const status of ['in_progress', 'queued', 'cancelled']) expect(openAIResponseContent(response('{"a":"x"}', status))).toBeUndefined();
    expect(openAIResponseContent({ output_text: '{"a":"x"}' } as OpenAIResponseShape)).toBeUndefined();
    expect(() => openAIResponseContent(response('{"a":"x"}', 'failed'))).toThrow(BrainUnavailableError);
  });

  it('usage is read without guessing: null is unknown, never zero; reasoning tokens are a share of the output, never added', () => {
    expect(openAIResponseUsage({ status: 'completed', output_text: 'x' } as OpenAIResponseShape)).toBeNull();
    expect(openAIResponseUsage(response('x', 'completed', null))).toBeNull();
    expect(openAIResponseUsage(response('x'))).toEqual({ inputTokens: 30, cachedInputTokens: 10, outputTokens: 7, reasoningTokens: 3 });
    expect(openAIResponseUsage(response('x', 'completed', {}))).toEqual({ inputTokens: null, cachedInputTokens: null, outputTokens: null, reasoningTokens: null });
    expect(openAIResponseUsage(response('x', 'completed', { input_tokens: 12, output_tokens: '3', input_tokens_details: { cached_tokens: -1 }, output_tokens_details: { reasoning_tokens: 2.5 } })))
      .toEqual({ inputTokens: 12, cachedInputTokens: null, outputTokens: null, reasoningTokens: null });
  });

  it('the structured brain sends the request and the caller\'s options unchanged, once, and returns content and usage', async () => {
    const create = jest.fn().mockResolvedValue(response('{"a":"x"}'));
    const brain = openAIStructuredBrain({ responses: { create } }, ROLE);
    await expect(brain.complete(REQUEST, OPTIONS)).resolves.toEqual({ content: '{"a":"x"}', usage: { inputTokens: 30, cachedInputTokens: 10, outputTokens: 7, reasoningTokens: 3 } });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]).toEqual([openAIStructuredRequest(REQUEST, ROLE), OPTIONS]);
    const failure = Object.assign(new Error('rate limited'), { status: 429 });
    await expect(openAIStructuredBrain({ responses: { create: jest.fn().mockRejectedValue(failure) } }, ROLE).complete(REQUEST, OPTIONS)).rejects.toBe(failure);
  });

  describe('createOpenAIClient on the wire', () => {
    const saved = { ...process.env };
    afterEach(() => { process.env = { ...saved }; jest.restoreAllMocks(); });

    it('reaches only the OpenAI Responses endpoint with the key alone: no organization, project or base URL from the environment, no retry', async () => {
      process.env.OPENAI_BASE_URL = 'https://elsewhere.invalid/v1';
      process.env.OPENAI_ORG_ID = 'org-should-not-leave';
      process.env.OPENAI_PROJECT_ID = 'proj-should-not-leave';
      const seen: Array<{ url: string; headers: Headers; body: Record<string, unknown> }> = [];
      jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
        seen.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
        return new Response(JSON.stringify({
          id: 'resp_test', object: 'response', created_at: 0, status: 'completed', model: 'gpt-6-luna',
          output: [{ id: 'msg_test', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '{"a":"x"}', annotations: [] }] }],
          usage: { ...USAGE, total_tokens: 37 },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      });
      const client = createOpenAIClient({ apiKey: 'test-only', timeoutMs: 1_000 }) as unknown as OpenAIResponsesClient;
      await expect(openAIStructuredBrain(client, ROLE).complete(REQUEST, OPTIONS)).resolves.toMatchObject({ content: '{"a":"x"}', usage: { inputTokens: 30, outputTokens: 7 } });
      expect(seen).toHaveLength(1);
      expect(seen[0].url).toBe('https://api.openai.com/v1/responses');
      expect(seen[0].headers.get('authorization')).toBe('Bearer test-only');
      expect(seen[0].headers.get('openai-organization')).toBeNull();
      expect(seen[0].headers.get('openai-project')).toBeNull();
      expect(seen[0].body).toMatchObject({ model: 'gpt-6-luna', store: false, reasoning: { effort: 'low' }, text: { format: { type: 'json_schema', strict: true } } });
      // No end-user identifier, tool, previous-response or sampling parameter leaves the process.
      expect(Object.keys(seen[0].body).sort()).toEqual(['input', 'instructions', 'max_output_tokens', 'model', 'reasoning', 'store', 'text']);
    });

    it('takes the caller\'s own fetch (the live call\'s keep-alive transport, L1) when given one', async () => {
      const urls: string[] = [];
      const own = (async (input: string | URL | Request) => {
        urls.push(String(input));
        return new Response(JSON.stringify({ id: 'resp_test', object: 'response', status: 'completed', output: [], usage: USAGE }), { status: 200, headers: { 'content-type': 'application/json' } });
      }) as typeof fetch;
      const client = createOpenAIClient({ apiKey: 'test-only', timeoutMs: 1_000 }, own);
      await client.responses.create({ model: 'gpt-6-luna', input: 'x', store: false });
      expect(urls).toEqual(['https://api.openai.com/v1/responses']);
    });
  });
});

// R3 WP4-B: what a request and the next one have in common is marked; the words themselves are the same, in the same order.
describe('a structured request that says where its reusable parts end', () => {
  const text = (request: ReturnType<typeof openAIStructuredRequest>, role: string) => (request.input as { role: string; content: string | { text: string }[] }[])
    .filter((message) => message.role === role)
    .flatMap(({ content }) => (typeof content === 'string' ? [content] : content.map((part) => part.text))).join('');
  const marks = (request: ReturnType<typeof openAIStructuredRequest>) => JSON.stringify(request.input).split('"prompt_cache_breakpoint"').length - 1;

  it('is the plain request when nothing is named', () => {
    for (const reusableTo of [undefined, [], [0], [REQUEST.data.length]]) {
      const request = openAIStructuredRequest({ ...REQUEST, ...(reusableTo ? { reusableTo } : {}) }, ROLE);
      expect(request).toEqual(openAIStructuredRequest(REQUEST, ROLE));
      expect(request.prompt_cache_options).toBeUndefined();
    }
  });

  it('keeps every word and every order, and never marks more than four places', () => {
    const data = 'abcdefghij'.repeat(20);
    for (const reusableTo of [[10], [10, 50], [5, 10, 50, 90, 90, 120]]) {
      const request = openAIStructuredRequest({ ...REQUEST, data, reusableTo }, ROLE);
      expect(text(request, 'developer')).toBe(REQUEST.instructions);
      expect(text(request, 'user')).toBe(data);
      expect(marks(request)).toBe(Math.min(3, new Set(reusableTo).size) + 1);
      expect(request.prompt_cache_options).toEqual({ mode: 'explicit' });
      expect(request.instructions).toBeUndefined();
    }
  });
});
