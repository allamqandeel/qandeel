// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the retained DeepSeek JSON Output transport behind the provider-neutral
// structured brain seam. The DeepSeek wire shape is asserted HERE, once; the adapters' specs assert the neutral request.
// A fake client only: no network, no DeepSeek call, no paid call.
import { DEEPSEEK_JSON_OUTPUT_INSTRUCTION, DeepSeekUnavailableError } from './deepseek-client';
import { deepSeekResponseUsage, deepSeekStructuredBrain } from './deepseek-structured-brain';

const SCHEMA = { type: 'object', properties: { a: { type: 'string' } }, required: ['a'], additionalProperties: false };
const REQUEST = { instructions: 'Read the unit.', schema: SCHEMA, data: '{"a":"\\u003cx\\u003e"}', maxTokens: 512 };
const OPTIONS = { timeout: 1_000, maxRetries: 0 as const, signal: new AbortController().signal };
const USAGE = { prompt_tokens: 30, prompt_cache_hit_tokens: 10, prompt_cache_miss_tokens: 20, completion_tokens: 7, completion_tokens_details: { reasoning_tokens: 0 } };
const wire = (content: string | null, finish_reason = 'stop', usage: unknown = USAGE) => ({ choices: [{ finish_reason, message: { content } }], usage });
const brainOf = (create: jest.Mock) => deepSeekStructuredBrain({ chat: { completions: { create } } });

describe('CROSS-TOPIC-KNOWLEDGE-LINKS-01 the DeepSeek structured brain', () => {
  it('sends exactly S8A-03\'s JSON Output request: system = instructions + the JSON instruction + the schema, user = the data, thinking off, no stream', async () => {
    const create = jest.fn().mockResolvedValue(wire('{"a":"x"}'));
    await expect(brainOf(create).complete(REQUEST, OPTIONS)).resolves.toEqual({
      content: '{"a":"x"}',
      usage: { inputTokens: 30, cachedInputTokens: 10, outputTokens: 7, reasoningTokens: 0 },
    });
    expect(create).toHaveBeenCalledTimes(1);
    const [body, options] = create.mock.calls[0];
    expect(body).toEqual({
      model: 'deepseek-flash',
      messages: [
        { role: 'system', content: `Read the unit.\n\n${DEEPSEEK_JSON_OUTPUT_INSTRUCTION}\n${JSON.stringify(SCHEMA)}` },
        { role: 'user', content: '{"a":"\\u003cx\\u003e"}' },
      ],
      response_format: { type: 'json_object' },
      thinking: { type: 'disabled' },
      max_tokens: 512,
      stream: false,
    });
    expect(Object.keys(body).sort()).toEqual(['max_tokens', 'messages', 'model', 'response_format', 'stream', 'thinking']);
    expect(options).toBe(OPTIONS);
  });

  it.each([
    ['a truncated completion', wire('{"a":', 'length')],
    ['a filtered completion', wire('{"a":"x"}', 'content_filter')],
    ['an aborted completion', wire('{"a":"x"}', 'aborted')],
    ['no content', wire(null)],
    ['a blank content', wire('   ')],
    ['no choice', { choices: [], usage: USAGE }],
    ['two choices', { choices: [wire('{}').choices[0], wire('{}').choices[0]], usage: USAGE }],
    ['no choices array', { usage: USAGE }],
  ])('%s is no answer: content undefined (the adapter\'s parser refuses it), usage still read', async (_name, response) => {
    const create = jest.fn().mockResolvedValue(response);
    await expect(brainOf(create).complete(REQUEST, OPTIONS)).resolves.toEqual({
      content: undefined,
      usage: { inputTokens: 30, cachedInputTokens: 10, outputTokens: 7, reasoningTokens: 0 },
    });
  });

  it('insufficient_system_resource is DeepSeek\'s own transient condition, raised as DeepSeekUnavailableError (classified UNAVAILABLE by the seam)', async () => {
    const create = jest.fn().mockResolvedValue(wire('{"a":"x"}', 'insufficient_system_resource'));
    await expect(brainOf(create).complete(REQUEST, OPTIONS)).rejects.toBeInstanceOf(DeepSeekUnavailableError);
  });

  it('a transport failure is re-thrown as it was, after exactly one attempt', async () => {
    const failure = Object.assign(new Error('bad gateway'), { status: 502 });
    const create = jest.fn().mockRejectedValue(failure);
    await expect(brainOf(create).complete(REQUEST, OPTIONS)).rejects.toBe(failure);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('usage is read without guessing: null is unknown, never zero', () => {
    expect(deepSeekResponseUsage({ choices: [] })).toBeNull();
    expect(deepSeekResponseUsage({ choices: [], usage: null })).toBeNull();
    expect(deepSeekResponseUsage({ choices: [], usage: {} })).toEqual({ inputTokens: null, cachedInputTokens: null, outputTokens: null, reasoningTokens: null });
    expect(deepSeekResponseUsage({ choices: [], usage: { prompt_tokens: 12, completion_tokens: '3', prompt_cache_hit_tokens: -1, completion_tokens_details: { reasoning_tokens: 2.5 } } }))
      .toEqual({ inputTokens: 12, cachedInputTokens: null, outputTokens: null, reasoningTokens: null });
    expect(deepSeekResponseUsage(wire('x', 'stop', { prompt_tokens: 5, prompt_cache_hit_tokens: 0, completion_tokens: 9, completion_tokens_details: { reasoning_tokens: 4 } }) as never))
      .toEqual({ inputTokens: 5, cachedInputTokens: 0, outputTokens: 9, reasoningTokens: 4 });
  });
});
