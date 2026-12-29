import * as transports from './accounted-provider-clients';
import { accountedDeepSeekChatCompletionsClient, accountedOpenAIEmbeddingsClient, accountedOpenAIResponsesClient, accountedOpenAIResponsesStream } from './accounted-provider-clients';
import { normalizeOpenAIEmbeddingsUsage } from './ai-usage-normalization';
import { noteProviderAbortCause, AiProviderCallAccounting, AiProviderCallAccountingUnavailableError, type AiProviderCallBeginRecord, type AiProviderCallSettleRecord } from './ai-provider-call-accounting';
import { runWithAiUsageAttribution } from './ai-usage-attribution';
import { SupabaseAiProviderCallLedger } from './ai-provider-call-ledger.repository';

const USER = '11111111-1111-4111-8111-111111111111';
const WORLD = '22222222-2222-4222-8222-222222222222';
const MATERIAL = '33333333-3333-4333-8333-333333333333';

function recordingAccounting(beginFails = false) {
  const begun: AiProviderCallBeginRecord[] = [];
  const settled: AiProviderCallSettleRecord[] = [];
  const accounting = new AiProviderCallAccounting({
    begin: async (record) => { if (beginFails) throw new Error('down'); begun.push(record); },
    settle: async (record) => { settled.push(record); },
  });
  return { accounting, begun, settled };
}
const attributed = <T>(work: () => Promise<T>) => runWithAiUsageAttribution({ userId: USER }, work);

describe('AI-COST-01 accounted provider transports', () => {
  it('CROSS-TOPIC-KNOWLEDGE-LINKS-01: two accounted brain transports, each with its streamed counterpart, and the one embeddings transport', () => {
    // RE-ANCHORED from S8A-03 (D1): DeepSeek Chat Completions was the only accounted transport (S8B-04 CP2 added its stream).
    // The Product Owner's OpenAI adoption (2026-12-04) adds the OpenAI Responses transport and its stream; nothing else.
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05): the same directive's hybrid retrieval adds
    // the OpenAI Embeddings transport (text-embedding-3-small), accounted under READING_RETRIEVAL_EMBEDDING.
    expect(Object.keys(transports).sort()).toEqual([
      'accountedDeepSeekChatCompletionsClient', 'accountedDeepSeekStreamingChatCompletions',
      'accountedOpenAIEmbeddingsClient', 'accountedOpenAIResponsesClient', 'accountedOpenAIResponsesStream',
    ]);
  });

  it('DeepSeek: a structured adapter request and its options reach the real client unchanged, the model comes from the server-built body', async () => {
    const r = recordingAccounting();
    const completion = { choices: [{ finish_reason: 'stop', message: { content: '{}' } }], usage: { prompt_tokens: 9, prompt_cache_hit_tokens: 4, prompt_cache_miss_tokens: 5, completion_tokens: 2 } };
    const create = jest.fn(async (_body: unknown, _options?: unknown) => completion);
    const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create } } }, 'FOCUS_RESOLUTION', r.accounting);
    const body = { model: 'deepseek-flash', messages: [], response_format: { type: 'json_object' }, thinking: { type: 'disabled' } };
    const options = { timeout: 5, maxRetries: 0 as const, signal: new AbortController().signal };
    await expect(attributed(() => client.chat.completions.create(body as never, options as never))).resolves.toBe(completion);
    expect(create).toHaveBeenCalledWith(body, options);
    expect(r.begun[0]).toMatchObject({ provider: 'DEEPSEEK', operation: 'DEEPSEEK_CHAT_COMPLETIONS_CREATE', requestedModel: 'deepseek-flash', featureFamily: 'FOCUS_RESOLUTION' });
    expect(r.settled[0]).toMatchObject({ outcome: 'SUCCEEDED', usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 5, CACHE_READ_INPUT_TOKEN: 4, OUTPUT_TOKEN: 2 } } });
  });

  it('DeepSeek: one accounted attempt per chat.completions.create, intent before the request, its own usage partition', async () => {
    const r = recordingAccounting();
    const completion = { choices: [{ finish_reason: 'stop', message: { content: '{}' } }], usage: { prompt_tokens: 12, prompt_cache_hit_tokens: 8, prompt_cache_miss_tokens: 4, completion_tokens: 3 } };
    const create = jest.fn(async (_body: unknown, _options?: unknown) => { expect(r.begun).toHaveLength(1); return completion; });
    const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create } } }, 'CONVERSATION_REPLY', r.accounting);
    const body = { model: 'deepseek-flash', messages: [] };
    await runWithAiUsageAttribution({ userId: USER, processingPath: 'FAST' }, () => client.chat.completions.create(body as never));
    expect(create).toHaveBeenCalledWith(body, undefined);
    expect(r.begun[0]).toMatchObject({ provider: 'DEEPSEEK', operation: 'DEEPSEEK_CHAT_COMPLETIONS_CREATE', requestedModel: 'deepseek-flash', featureFamily: 'CONVERSATION_REPLY', processingPath: 'FAST' });
    expect(r.settled[0]).toMatchObject({ outcome: 'SUCCEEDED', end: { termination: 'COMPLETED', outputReceived: true }, usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 4, CACHE_READ_INPUT_TOKEN: 8, OUTPUT_TOKEN: 3 } } });
  });

  it('CTKL-01 F-5: a returned completion is a success only when DeepSeek finished it; its reported usage is kept on a failure', async () => {
    const r = recordingAccounting();
    const usage = { prompt_tokens: 12, prompt_cache_hit_tokens: 8, prompt_cache_miss_tokens: 4, completion_tokens: 3 };
    const answers = [
      { choices: [{ finish_reason: 'length', message: { content: 'x' } }], usage },
      { choices: [{ finish_reason: 'content_filter', message: { content: '' } }], usage },
      { choices: [{ finish_reason: 'insufficient_system_resource', message: { content: '' } }], usage },
      { choices: [], usage },
    ];
    for (const answer of answers) {
      const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create: jest.fn(async (_body: unknown) => answer) } } }, 'CU_SEGMENTATION', r.accounting);
      await attributed(() => client.chat.completions.create({ model: 'deepseek-flash' } as never));
    }
    expect(r.settled.map((s) => [s.outcome, s.end?.termination, s.end?.outputReceived, s.usage.completeness])).toEqual([
      ['FAILED', 'INCOMPLETE', true, 'COMPLETE'], ['FAILED', 'INCOMPLETE', false, 'COMPLETE'],
      ['FAILED', 'PROVIDER_FAILED', false, 'COMPLETE'], ['FAILED', 'PROVIDER_FAILED', false, 'COMPLETE'],
    ]);
  });

  it('DeepSeek: no durable intent, no request - the adapter sees the 503-shaped refusal its classifier maps to UNAVAILABLE', async () => {
    const r = recordingAccounting(true);
    const create = jest.fn(async (_body: unknown) => ({}));
    const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create } } }, 'CU_SEGMENTATION', r.accounting);
    const refusal = attributed(() => client.chat.completions.create({ model: 'deepseek-flash' } as never));
    await expect(refusal).rejects.toBeInstanceOf(AiProviderCallAccountingUnavailableError);
    await expect(refusal).rejects.toMatchObject({ status: 503 });
    expect(create).not.toHaveBeenCalled();
  });

  it('DeepSeek: no attribution, no request', async () => {
    const r = recordingAccounting();
    const create = jest.fn(async (_body: unknown) => ({}));
    const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create } } }, 'HYPOTHESIS_EVIDENCE_ASSOCIATION', r.accounting);
    await expect(client.chat.completions.create({ model: 'deepseek-flash' } as never)).rejects.toBeInstanceOf(AiProviderCallAccountingUnavailableError);
    expect(create).not.toHaveBeenCalled();
    expect(r.begun).toHaveLength(0);
  });

  it('DeepSeek: a provider failure is a FAILED attempt with unknown usage and is re-thrown as it was', async () => {
    const r = recordingAccounting();
    const failure = Object.assign(new Error('bad gateway'), { status: 502 });
    const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create: jest.fn(async (_body: unknown) => { throw failure; }) } } }, 'HYPOTHESIS_CANDIDATE_GENERATION', r.accounting);
    await expect(attributed(() => client.chat.completions.create({ model: 'deepseek-flash' } as never))).rejects.toBe(failure);
    expect(r.begun[0]).toMatchObject({ provider: 'DEEPSEEK', featureFamily: 'HYPOTHESIS_CANDIDATE_GENERATION' });
    expect(r.settled[0]).toMatchObject({ outcome: 'FAILED', usage: { completeness: 'ABSENT' } });
  });
});

describe('CROSS-TOPIC-KNOWLEDGE-LINKS-01 the accounted OpenAI Responses transport (GPT-6 Luna)', () => {
  const LUNA_USAGE = { input_tokens: 30, input_tokens_details: { cached_tokens: 10, cache_write_tokens: 4 }, output_tokens: 7, output_tokens_details: { reasoning_tokens: 3 } };
  const body = { model: 'gpt-6-luna', instructions: 'x', input: [{ role: 'user', content: '{}' }], max_output_tokens: 25_512, reasoning: { effort: 'low' }, store: false };
  const options = { timeout: 5, maxRetries: 0 as const, signal: new AbortController().signal };

  it('a structured request and its options reach the real client unchanged; the model comes from the server-built body; OpenAI\'s own usage partition', async () => {
    const r = recordingAccounting();
    const response = { status: 'completed', output_text: '{}', usage: LUNA_USAGE };
    const create = jest.fn(async (_body: unknown, _options?: unknown) => response);
    const client = accountedOpenAIResponsesClient({ responses: { create } }, 'FOCUS_RESOLUTION', r.accounting);
    await expect(attributed(() => client.responses.create(body as never, options as never))).resolves.toBe(response);
    expect(create).toHaveBeenCalledWith(body, options);
    expect(r.begun[0]).toMatchObject({ provider: 'OPENAI', operation: 'OPENAI_RESPONSES_CREATE', requestedModel: 'gpt-6-luna', featureFamily: 'FOCUS_RESOLUTION' });
    // input_tokens INCLUDES the cached and cache-written shares; reasoning tokens are inside output_tokens and are never added again.
    expect(r.settled[0]).toMatchObject({ outcome: 'SUCCEEDED', usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 16, CACHE_READ_INPUT_TOKEN: 10, CACHE_WRITE_INPUT_TOKEN: 4, OUTPUT_TOKEN: 7 } } });
  });

  it('a usage without cache_write_tokens is INCOMPLETE: the uncached input is not guessed (a real-provider verification item, never a silent zero)', async () => {
    const r = recordingAccounting();
    const create = jest.fn(async (_body: unknown, _options?: unknown) => ({ status: 'completed', output_text: '{}', usage: { input_tokens: 30, input_tokens_details: { cached_tokens: 10 }, output_tokens: 7 } }));
    const client = accountedOpenAIResponsesClient({ responses: { create } }, 'CU_SEGMENTATION', r.accounting);
    await attributed(() => client.responses.create(body as never, options as never));
    expect(r.settled[0]).toMatchObject({ outcome: 'SUCCEEDED', usage: { completeness: 'INCOMPLETE', quantities: { CACHE_READ_INPUT_TOKEN: 10, OUTPUT_TOKEN: 7 } } });
    expect(r.settled[0]!.usage).not.toMatchObject({ quantities: { INPUT_TOKEN: expect.anything() } });
  });

  it('no durable intent, no request; no attribution, no request', async () => {
    const down = recordingAccounting(true);
    const create = jest.fn(async (_body: unknown, _options?: unknown) => ({}));
    const refusal = attributed(() => accountedOpenAIResponsesClient({ responses: { create } }, 'CU_SEGMENTATION', down.accounting).responses.create(body as never, options as never));
    await expect(refusal).rejects.toBeInstanceOf(AiProviderCallAccountingUnavailableError);
    await expect(refusal).rejects.toMatchObject({ status: 503 });
    const r = recordingAccounting();
    await expect(accountedOpenAIResponsesClient({ responses: { create } }, 'CU_SEGMENTATION', r.accounting).responses.create(body as never, options as never)).rejects.toBeInstanceOf(AiProviderCallAccountingUnavailableError);
    expect(create).not.toHaveBeenCalled();
    expect(r.begun).toHaveLength(0);
  });

  it('a provider failure is a FAILED attempt with unknown usage and is re-thrown as it was (a credential refusal and an exhausted balance included)', async () => {
    for (const failure of [
      Object.assign(new Error('bad gateway'), { status: 502 }),
      Object.assign(new Error('invalid api key'), { status: 401 }),
      Object.assign(new Error('insufficient_quota'), { status: 429, code: 'insufficient_quota' }),
    ]) {
      const r = recordingAccounting();
      const client = accountedOpenAIResponsesClient({ responses: { create: jest.fn(async (_body: unknown, _options?: unknown) => { throw failure; }) } }, 'HYPOTHESIS_CANDIDATE_GENERATION', r.accounting);
      await expect(attributed(() => client.responses.create(body as never, options as never))).rejects.toBe(failure);
      expect(r.begun[0]).toMatchObject({ provider: 'OPENAI', featureFamily: 'HYPOTHESIS_CANDIDATE_GENERATION' });
      expect(r.settled[0]).toMatchObject({ outcome: 'FAILED', usage: { completeness: 'ABSENT' } });
    }
  });

  it('the stream: every answer text delta in order, one ledger row settled with the terminal event\'s usage; nothing else is read', async () => {
    const r = recordingAccounting();
    const events = [
      { type: 'response.created', response: { status: 'in_progress' } },
      { type: 'response.reasoning_summary_text.delta', delta: 'PRIVATE' },
      { type: 'response.output_text.delta', delta: 'أهلاً ' },
      { type: 'response.output_text.delta', delta: '' },
      { type: 'response.output_text.delta', delta: 'بك' },
      { type: 'response.output_text.done', text: 'أهلاً بك' },
      { type: 'response.completed', response: { status: 'completed', usage: LUNA_USAGE } },
    ];
    const create = jest.fn(async () => (async function* () { for (const event of events) yield event; })());
    const deltas: string[] = [];
    const stream = accountedOpenAIResponsesStream({ responses: { create } }, 'CONVERSATION_REPLY', r.accounting);
    const result = await attributed(() => stream.stream({ ...body, stream: true }, options, (delta) => { deltas.push(delta); }));
    expect(result).toEqual({ status: 'completed', incomplete_details: null, output_text: 'أهلاً بك', usage: LUNA_USAGE });
    expect(deltas).toEqual(['أهلاً ', 'بك']);
    expect(r.begun).toEqual([expect.objectContaining({ provider: 'OPENAI', operation: 'OPENAI_RESPONSES_CREATE', requestedModel: 'gpt-6-luna', featureFamily: 'CONVERSATION_REPLY' })]);
    expect(r.settled).toEqual([expect.objectContaining({ outcome: 'SUCCEEDED', usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 16, CACHE_READ_INPUT_TOKEN: 10, CACHE_WRITE_INPUT_TOKEN: 4, OUTPUT_TOKEN: 7 } } })]);
  });

  it('the stream: an incomplete terminal event keeps its reason and usage; an error event or a non-stream is a FAILED attempt', async () => {
    const r = recordingAccounting();
    const incomplete = [{ type: 'response.output_text.delta', delta: 'x' }, { type: 'response.incomplete', response: { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, usage: LUNA_USAGE } }];
    const stream = (events: unknown[]) => accountedOpenAIResponsesStream({ responses: { create: jest.fn(async () => (async function* () { for (const event of events) yield event; })()) } }, 'CONVERSATION_REPLY', r.accounting);
    await expect(attributed(() => stream(incomplete).stream({ ...body, stream: true }, options, () => undefined)))
      .resolves.toEqual({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output_text: 'x', usage: LUNA_USAGE });
    await expect(attributed(() => stream([{ type: 'error', message: 'x' }]).stream({ ...body, stream: true }, options, () => undefined))).rejects.toThrow('The provider reported a failure.');
    const plain = accountedOpenAIResponsesStream({ responses: { create: jest.fn(async () => ({ status: 'completed' })) } }, 'CONVERSATION_REPLY', r.accounting);
    await expect(attributed(() => plain.stream({ ...body, stream: true }, options, () => undefined))).rejects.toThrow('The provider did not return a stream.');
    // CTKL-01 F-5: an incomplete answer is never a success; its reported usage is kept (rated) and the partial output recorded.
    expect(r.settled.map((record) => [record.outcome, record.end?.termination, record.end?.outputReceived, record.usage.completeness])).toEqual([
      ['FAILED', 'INCOMPLETE', true, 'COMPLETE'], ['FAILED', 'PROVIDER_FAILED', false, 'ABSENT'], ['FAILED', 'TRANSPORT_FAILED', false, 'ABSENT'],
    ]);
  });

  it('CTKL-01 F-5: each end of a streamed Response - completed, refused, failed, unterminated, stopped by the caller, timed out', async () => {
    const r = recordingAccounting();
    const run = async (events: unknown[], onDelta: (d: string) => void = () => undefined, signal = new AbortController().signal) => {
      const s = accountedOpenAIResponsesStream({ responses: { create: jest.fn(async () => (async function* () { for (const event of events) yield event; })()) } }, 'CONVERSATION_REPLY', r.accounting);
      return attributed(() => s.stream({ ...body, stream: true }, { ...options, signal }, onDelta)).catch(() => 'THREW');
    };
    await run([{ type: 'response.output_text.delta', delta: 'a' }, { type: 'response.completed', response: { status: 'completed', usage: LUNA_USAGE } }]);
    await run([{ type: 'response.refusal.delta', delta: 'لا' }, { type: 'response.completed', response: { status: 'completed', usage: LUNA_USAGE } }]);
    await run([{ type: 'response.failed', response: { status: 'failed', usage: LUNA_USAGE } }]);
    await run([{ type: 'response.output_text.delta', delta: 'a' }]);
    await run([{ type: 'response.output_text.delta', delta: 'a' }], () => { throw new Error('release refused'); });
    const deadline = new AbortController();
    noteProviderAbortCause(deadline.signal, 'DEADLINE');
    await run([{ type: 'response.output_text.delta', delta: 'a' }], () => { deadline.abort(); throw Object.assign(new Error('aborted'), { name: 'AbortError' }); }, deadline.signal);
    const external = new AbortController();
    await run([], () => undefined, external.signal).then(() => undefined);
    expect(r.settled.map((record) => [record.outcome, record.end?.termination, record.end?.outputReceived])).toEqual([
      ['SUCCEEDED', 'COMPLETED', true], ['SUCCEEDED', 'REFUSED', true], ['FAILED', 'PROVIDER_FAILED', false],
      ['FAILED', 'UNTERMINATED', true], ['FAILED', 'CANCELLED', true], ['FAILED', 'CANCELLED', true],
      ['FAILED', 'UNTERMINATED', false],
    ]);
  });

  it('CTKL-01 F-5: a deadline the router noted ends TIMED_OUT, a cancellation CANCELLED (the cause noted on its signal)', async () => {
    const r = recordingAccounting();
    for (const cause of ['DEADLINE', 'FIRST_TOKEN', 'EXTERNAL', null] as const) {
      const controller = new AbortController();
      let reached!: () => void;
      const providerReached = new Promise<void>((resolve) => { reached = resolve; });
      const create = jest.fn(async (_b: unknown, o?: { signal?: AbortSignal }) => {
        reached();
        await new Promise((resolve) => o?.signal?.addEventListener('abort', resolve, { once: true }));
        throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      });
      const s = accountedOpenAIResponsesStream({ responses: { create } }, 'CONVERSATION_REPLY', r.accounting);
      const pending = attributed(() => s.stream({ ...body, stream: true }, { ...options, signal: controller.signal }, () => undefined)).catch(() => 'THREW');
      await providerReached;
      if (cause) noteProviderAbortCause(controller.signal, cause);
      controller.abort();
      await pending;
    }
    expect(r.settled.map((record) => [record.outcome, record.end?.termination])).toEqual([
      ['FAILED', 'TIMED_OUT'], ['FAILED', 'TIMED_OUT'], ['FAILED', 'CANCELLED'], ['FAILED', 'CANCELLED'],
    ]);
  });
});

describe('AI-COST-01 ledger repository (service-role channel)', () => {
  const begin = { callId: 'c', userId: USER, sessionId: null, sourceTurnId: null, provider: 'DEEPSEEK', requestedModel: 'm', operation: 'DEEPSEEK_CHAT_COMPLETIONS_CREATE', featureFamily: 'HYPOTHESIS_CANDIDATE_GENERATION', processingPath: 'FAST' } as const;
  it('sends identities and numbers only, and accepts only the defined outcomes', async () => {
    const rpc = jest.fn().mockResolvedValueOnce([{ begin_outcome: 'BEGUN', attempt_number: 1 }]).mockResolvedValueOnce([{ settle_outcome: 'ALREADY_SETTLED' }]);
    const ledger = new SupabaseAiProviderCallLedger({ rpc });
    await ledger.begin(begin);
    await ledger.settle({ callId: 'c', userId: USER, outcome: 'SUCCEEDED', usage: { completeness: 'INCOMPLETE', quantities: { OUTPUT_TOKEN: 3 } }, end: { termination: 'COMPLETED', outputReceived: true } });
    expect(rpc).toHaveBeenNthCalledWith(1, 'begin_ai_provider_call_v4', {
      p_call_id: 'c', p_user_id: USER, p_session_id: null, p_source_turn_id: null, p_provider: 'DEEPSEEK', p_requested_model: 'm',
      p_operation: 'DEEPSEEK_CHAT_COMPLETIONS_CREATE', p_feature_family: 'HYPOTHESIS_CANDIDATE_GENERATION', p_processing_path: 'FAST', p_knowledge_epoch: null,
    });
    // CTKL-01 F-5 (0217): every attempt settles through v3, with how it ended.
    expect(rpc).toHaveBeenNthCalledWith(2, 'settle_ai_provider_call_v3', {
      p_call_id: 'c', p_user_id: USER, p_outcome: 'SUCCEEDED', p_usage_completeness: 'INCOMPLETE', p_usage: { OUTPUT_TOKEN: 3 },
      p_usage_source: 'PROVIDER_REPORTED', p_termination: 'COMPLETED', p_output_received: true,
    });
  });
  it('an absent usage is sent as an empty object, never as zeros', async () => {
    const rpc = jest.fn().mockResolvedValue([{ settle_outcome: 'SETTLED' }]);
    await new SupabaseAiProviderCallLedger({ rpc }).settle({ callId: 'c', userId: USER, outcome: 'FAILED', usage: { completeness: 'ABSENT' }, end: { termination: 'TRANSPORT_FAILED', outputReceived: false } });
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_usage_completeness: 'ABSENT', p_usage: {}, p_termination: 'TRANSPORT_FAILED', p_output_received: false });
    await new SupabaseAiProviderCallLedger({ rpc }).settle({ callId: 'd', userId: USER, outcome: 'CANCELLED_BEFORE_PROVIDER', usage: { completeness: 'ABSENT' } });
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_outcome: 'CANCELLED_BEFORE_PROVIDER', p_termination: null, p_output_received: null });
  });
  it('S8A-04 CP2 (0175): Shared World work begins through v2 with its World and causing message, never a session or turn', async () => {
    const rpc = jest.fn().mockResolvedValue([{ begin_outcome: 'BEGUN', attempt_number: 1 }]);
    await new SupabaseAiProviderCallLedger({ rpc }).begin({ ...begin, featureFamily: 'SHARED_KNOWLEDGE_RECALL', sourceWorldId: WORLD, sourceSharedMaterialId: MATERIAL });
    expect(rpc).toHaveBeenCalledWith('begin_ai_provider_call_v2', {
      p_call_id: 'c', p_user_id: USER, p_source_world_id: WORLD, p_source_shared_material_id: MATERIAL, p_provider: 'DEEPSEEK', p_requested_model: 'm',
      p_operation: 'DEEPSEEK_CHAT_COMPLETIONS_CREATE', p_feature_family: 'SHARED_KNOWLEDGE_RECALL', p_processing_path: 'FAST',
    });
  });
  it('anything else is an integrity failure', async () => {
    await expect(new SupabaseAiProviderCallLedger({ rpc: jest.fn().mockResolvedValue([{ begin_outcome: 'MAYBE' }]) }).begin(begin)).rejects.toThrow('AI_PROVIDER_CALL_BEGIN_INTEGRITY');
    await expect(new SupabaseAiProviderCallLedger({ rpc: jest.fn().mockResolvedValue([]) }).settle({ callId: 'c', userId: USER, outcome: 'FAILED', usage: { completeness: 'ABSENT' } })).rejects.toThrow('AI_PROVIDER_CALL_SETTLE_INTEGRITY');
  });
});

describe('S8A-04 CP2 — AI-COST-01 Shared correlation (Controlled Amendment §5)', () => {
  const completion = { choices: [{ finish_reason: 'stop', message: { content: '{}' } }], usage: { prompt_tokens: 3, prompt_cache_hit_tokens: 0, prompt_cache_miss_tokens: 3, completion_tokens: 1 } };
  // S8A-04 CP3 (0176): the Shared disclosure judge too, paid by the sender of the answered message.
  it.each(['SHARED_SEMANTIC_READING', 'SHARED_KNOWLEDGE_RECALL', 'SHARED_SPATIAL_PLACEMENT', 'SHARED_DISCLOSURE_JUDGE'] as const)('%s: the begin record carries the payer, the World and the causing message', async (family) => {
    const r = recordingAccounting();
    const create = jest.fn(async (_body: unknown, _options?: unknown) => completion);
    const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create } } }, family, r.accounting);
    await runWithAiUsageAttribution({ userId: USER, sourceWorldId: WORLD, sourceSharedMaterialId: MATERIAL }, () => client.chat.completions.create({ model: 'deepseek-flash' } as never));
    expect(r.begun[0]).toMatchObject({ userId: USER, sessionId: null, sourceTurnId: null, sourceWorldId: WORLD, sourceSharedMaterialId: MATERIAL, featureFamily: family });
    expect(create).toHaveBeenCalledTimes(1);
  });
  it('Personal work keeps the v1 record exactly: no Shared field at all', async () => {
    const r = recordingAccounting();
    const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create: jest.fn(async (_body: unknown) => completion) } } }, 'CONVERSATION_REPLY', r.accounting);
    await attributed(() => client.chat.completions.create({ model: 'deepseek-flash' } as never));
    expect(Object.keys(r.begun[0])).not.toContain('sourceWorldId');
    expect(Object.keys(r.begun[0])).not.toContain('sourceSharedMaterialId');
  });
  // S8A-05 CP3 (0181): the Public semantic interpretation is paid by the publisher who asked, on the v1 record — it has no
  // World, no Shared message, no session and no turn; one attempt is one record.
  it('PUBLIC_SEMANTIC_INTERPRETATION: the begin record carries the publisher and nothing Shared', async () => {
    const r = recordingAccounting();
    const create = jest.fn(async (_body: unknown) => completion);
    const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create } } }, 'PUBLIC_SEMANTIC_INTERPRETATION', r.accounting);
    await attributed(() => client.chat.completions.create({ model: 'deepseek-flash' } as never));
    expect(r.begun).toEqual([expect.objectContaining({ userId: USER, sessionId: null, sourceTurnId: null, featureFamily: 'PUBLIC_SEMANTIC_INTERPRETATION' })]);
    expect(Object.keys(r.begun[0])).not.toContain('sourceWorldId');
    expect(create).toHaveBeenCalledTimes(1);
  });
  it.each([
    ['only the World', { sourceWorldId: WORLD }],
    ['only the message', { sourceSharedMaterialId: MATERIAL }],
    ['with a session', { sourceWorldId: WORLD, sourceSharedMaterialId: MATERIAL, sessionId: '44444444-4444-4444-8444-444444444444' }],
    ['not identities', { sourceWorldId: 'world', sourceSharedMaterialId: 'message' }],
  ])('%s: no attribution, so no request', async (_case, extra) => {
    const r = recordingAccounting();
    const create = jest.fn(async (_body: unknown) => completion);
    const client = accountedDeepSeekChatCompletionsClient({ chat: { completions: { create } } }, 'SHARED_KNOWLEDGE_RECALL', r.accounting);
    await expect(runWithAiUsageAttribution({ userId: USER, ...extra } as never, () => client.chat.completions.create({ model: 'deepseek-flash' } as never)))
      .rejects.toBeInstanceOf(AiProviderCallAccountingUnavailableError);
    expect(create).not.toHaveBeenCalled();
    expect(r.begun).toHaveLength(0);
  });
});

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214): an embedding is one accounted attempt of its own operation, family and
// usage partition (INPUT_TOKEN only), settled through settle v2 - never v1, which partitions by provider and refuses it.
describe('CTKL-01 — accounted OpenAI embeddings (0214)', () => {
  const response = { object: 'list', data: [{ index: 0, embedding: [0.6, 0.8] }], model: 'text-embedding-3-small', usage: { prompt_tokens: 7, total_tokens: 7 } };
  it('begins the embeddings operation under the person\'s attribution before the request and settles INPUT_TOKEN only', async () => {
    const r = recordingAccounting();
    const create = jest.fn(async (_body: unknown, _options?: unknown) => { expect(r.begun).toHaveLength(1); return response; });
    const client = accountedOpenAIEmbeddingsClient({ embeddings: { create } }, r.accounting);
    const body = { model: 'text-embedding-3-small', input: ['a'], dimensions: 512, encoding_format: 'float' };
    const options = { timeout: 5, maxRetries: 0 as const };
    await expect(attributed(() => client.embeddings.create(body as never, options as never))).resolves.toBe(response);
    expect(create).toHaveBeenCalledWith(body, options);
    expect(r.begun[0]).toMatchObject({ provider: 'OPENAI', operation: 'OPENAI_EMBEDDINGS_CREATE', requestedModel: 'text-embedding-3-small', featureFamily: 'READING_RETRIEVAL_EMBEDDING', userId: USER });
    expect(r.settled[0]).toMatchObject({ outcome: 'SUCCEEDED', operation: 'OPENAI_EMBEDDINGS_CREATE', usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 7 } } });
  });
  it('without a durable intent there is no request', async () => {
    const r = recordingAccounting(true);
    const create = jest.fn(async (_body: unknown, _options?: unknown) => response);
    const client = accountedOpenAIEmbeddingsClient({ embeddings: { create } }, r.accounting);
    await expect(attributed(() => client.embeddings.create({ model: 'text-embedding-3-small', input: ['a'] } as never))).rejects.toBeDefined();
    expect(create).not.toHaveBeenCalled();
  });
  it('normalizes the provider report: prompt_tokens is the input; a missing or contradictory report is ABSENT, never zero', () => {
    expect(normalizeOpenAIEmbeddingsUsage(response)).toMatchObject({ completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 7 } });
    expect(normalizeOpenAIEmbeddingsUsage({ usage: { prompt_tokens: 7 } })).toMatchObject({ completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 7 } });
    for (const bad of [{}, { usage: null }, { usage: { total_tokens: 7 } }, { usage: { prompt_tokens: 7, total_tokens: 9 } }, { usage: { prompt_tokens: -1 } }, { usage: { prompt_tokens: 1.5 } }]) {
      expect(normalizeOpenAIEmbeddingsUsage(bad)).toMatchObject({ completeness: 'ABSENT' });
    }
  });
  it('the ledger settles an embedding and every other attempt through settle v3 (the operation partition, the provider-reported source, the end)', async () => {
    const rpc = jest.fn().mockResolvedValue([{ settle_outcome: 'SETTLED' }]);
    const ledger = new SupabaseAiProviderCallLedger({ rpc });
    const completed = { termination: 'COMPLETED', outputReceived: false } as const;
    await ledger.settle({ callId: 'e', userId: USER, outcome: 'SUCCEEDED', operation: 'OPENAI_EMBEDDINGS_CREATE', usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 7 } }, end: completed });
    await ledger.settle({ callId: 't', userId: USER, outcome: 'SUCCEEDED', usage: { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 1, OUTPUT_TOKEN: 1 } }, end: completed });
    expect(rpc).toHaveBeenNthCalledWith(1, 'settle_ai_provider_call_v3', {
      p_call_id: 'e', p_user_id: USER, p_outcome: 'SUCCEEDED', p_usage_completeness: 'COMPLETE', p_usage: { INPUT_TOKEN: 7 }, p_usage_source: 'PROVIDER_REPORTED',
      p_termination: 'COMPLETED', p_output_received: false,
    });
    expect(rpc.mock.calls[1][0]).toBe('settle_ai_provider_call_v3');
    expect(rpc.mock.calls.map((call) => call[0])).not.toContain('settle_ai_provider_call_v1');
  });
});
