// AI-COST-01 - the transport seam. Each production adapter receives its client by injection, so the accounting boundary
// wraps THAT client, at the one place each production adapter is composed. The adapter classes still build their own
// request, keep their own timeout and classification, and never learn about accounting. One call of the wrapped
// transport is one external provider attempt, and therefore one ledger row.
//
// S8A-03 (D1): DeepSeek Chat Completions was the only production transport. CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product
// Owner's OpenAI Intelligence Adoption decision, 2026-12-04): the OpenAI Responses transport (GPT-6 Luna, the primary
// brain) is the second and the selected one; DeepSeek is retained, not the default, and nothing falls back between them.
// The ledger itself stays provider-neutral (its vocabulary and normalizers are those of migrations 0135 / 0170); each
// wrapper fixes its provider and reads that provider's own usage shape.
//
// Provider and model identity come from server authority only: the provider is fixed by the wrapper, and the model is
// the one the adapter's server configuration put in the request. Nothing is read from a client request body.

import { AiProviderReportedFailure, markCallerStopped, type AiProviderCallAccounting } from './ai-provider-call-accounting';
import { normalizeDeepSeekChatCompletionsUsage, normalizeOpenAIEmbeddingsUsage, normalizeOpenAIResponsesUsage } from './ai-usage-normalization';
import { AI_EMBEDDING_OPERATION, type AiFeatureFamily, type AiProviderCallEnd, type AiProviderCallTermination } from './ai-usage.types';

function modelOf(body: unknown): string {
  const model = (body as { model?: unknown } | null)?.model;
  return typeof model === 'string' ? model : '';
}

function signalOf(options: unknown): AbortSignal | undefined {
  const signal = (options as { signal?: unknown } | null | undefined)?.signal;
  return signal instanceof AbortSignal ? signal : undefined;
}

// CTKL-01 (F-5, 0217): how a returned value ended, from the provider's own terminal signal. A value is a success only when
// the provider said it completed (exactly what each router accepts as an answer); anything else is FAILED with its end.

/** DeepSeek's finish reason: `stop` completed; `length` / `content_filter` incomplete; no reason (a stream with no final chunk) unterminated. */
function deepSeekTermination(finishReason: unknown, streamed: boolean): AiProviderCallTermination {
  if (finishReason === 'stop') return 'COMPLETED';
  if (finishReason === 'length' || finishReason === 'content_filter') return 'INCOMPLETE';
  if ((finishReason === null || finishReason === undefined) && streamed) return 'UNTERMINATED';
  return 'PROVIDER_FAILED';
}

function deepSeekUnaryEnd(value: unknown): AiProviderCallEnd {
  const choice = (value as { choices?: Array<{ finish_reason?: unknown; message?: { content?: unknown } | null }> | null } | null)?.choices?.[0];
  const content = choice?.message?.content;
  return { termination: deepSeekTermination(choice?.finish_reason, false), outputReceived: typeof content === 'string' && content.length > 0 };
}

/** OpenAI's response status: `completed` (REFUSED when the only answer is the model's refusal); `incomplete`; `cancelled`; anything else failed. */
function openAITermination(status: unknown, refusedOnly: boolean): AiProviderCallTermination {
  if (status === 'completed') return refusedOnly ? 'REFUSED' : 'COMPLETED';
  if (status === 'incomplete') return 'INCOMPLETE';
  if (status === 'cancelled') return 'CANCELLED';
  return 'PROVIDER_FAILED';
}

function openAIUnaryEnd(value: unknown): AiProviderCallEnd {
  const response = value as { status?: unknown; output_text?: unknown; output?: Array<{ content?: Array<{ type?: unknown }> | null }> | null } | null;
  const text = typeof response?.output_text === 'string' && response.output_text.length > 0;
  const refusal = (response?.output ?? []).some((item) => (item?.content ?? []).some((part) => part?.type === 'refusal'));
  return { termination: openAITermination(response?.status, refusal && !text), outputReceived: text || refusal };
}

/** The caller's `onDelta`, marked so an attempt it stopped ends CANCELLED (the caller's own decision, not a transport failure). */
function callerDelta(onDelta: (content: string) => void): (content: string) => void {
  return (content) => {
    try { onDelta(content); } catch (error) { throw markCallerStopped(error); }
  };
}

interface ChatCompletionsCreateClient {
  chat: { completions: { create(...args: never[]): Promise<unknown> } };
}

/** S8A-01: a DeepSeek Chat Completions client whose every `chat.completions.create` is one accounted attempt. */
export function accountedDeepSeekChatCompletionsClient<C extends ChatCompletionsCreateClient>(
  client: C,
  featureFamily: AiFeatureFamily,
  accounting: AiProviderCallAccounting,
): C {
  const create = (body: unknown, options?: unknown) => accounting.track(
    { provider: 'DEEPSEEK', requestedModel: modelOf(body), featureFamily },
    () => (client.chat.completions.create as (b: unknown, o?: unknown) => Promise<unknown>)(body, options),
    normalizeDeepSeekChatCompletionsUsage,
    signalOf(options),
    deepSeekUnaryEnd,
  );
  return { chat: { completions: { create } } } as unknown as C;
}

/**
 * S8B-04 CP2 (D-S2): one streamed DeepSeek completion, aggregated in the non-streaming shape so the unchanged usage
 * normaliser reads it. Only `delta.content` of the one choice is kept: `reasoning_content` is never read.
 */
export interface DeepSeekStreamedCompletion {
  readonly choices: readonly [{ readonly finish_reason: string | null; readonly message: { readonly content: string } }];
  readonly usage: { readonly prompt_tokens?: unknown; readonly completion_tokens?: unknown } | null;
}

/** A streamed Chat Completions attempt: every `delta.content` goes to `onDelta` in order, then the aggregate resolves. */
export interface DeepSeekStreamingChatCompletionsClient {
  stream(
    body: object,
    options: { timeout: number; maxRetries: 0; signal: AbortSignal },
    onDelta: (content: string) => void,
  ): Promise<DeepSeekStreamedCompletion>;
}

interface StreamedChunk {
  choices?: Array<{ index?: number; finish_reason?: string | null; delta?: { content?: string | null } | null }> | null;
  usage?: DeepSeekStreamedCompletion['usage'];
}

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return typeof (value as { [Symbol.asyncIterator]?: unknown } | null)?.[Symbol.asyncIterator] === 'function';
}

/**
 * S8B-04 CP2 (D-S2): the streaming counterpart of accountedDeepSeekChatCompletionsClient. The WHOLE stream is consumed
 * inside ONE accounted invoke, so one streamed attempt is one ledger row, settled after the stream ends with the usage the
 * provider reported in its final chunk. A stream that fails part-way (an abort included, or an `onDelta` that throws)
 * settles FAILED with unknown usage and the error is re-thrown as it was.
 */
export function accountedDeepSeekStreamingChatCompletions(
  client: ChatCompletionsCreateClient,
  featureFamily: AiFeatureFamily,
  accounting: AiProviderCallAccounting,
): DeepSeekStreamingChatCompletionsClient {
  const stream = (body: object, options: { timeout: number; maxRetries: 0; signal: AbortSignal }, onDelta: (content: string) => void) => {
    let received = false;
    const deliver = callerDelta(onDelta);
    return accounting.track(
      { provider: 'DEEPSEEK', requestedModel: modelOf(body), featureFamily },
      async (): Promise<DeepSeekStreamedCompletion> => {
        const chunks: unknown = await (client.chat.completions.create as (b: unknown, o?: unknown) => Promise<unknown>)(body, options);
        if (!isAsyncIterable(chunks)) throw new Error('The provider did not return a stream.');
        let content = '';
        let finishReason: string | null = null;
        let usage: DeepSeekStreamedCompletion['usage'] = null;
        for await (const value of chunks) {
          const chunk = value as StreamedChunk | null;
          if (chunk?.usage && typeof chunk.usage === 'object') usage = chunk.usage;
          // No `n` is sent, so the reply is choice 0; any other choice is never read into it.
          const choice = chunk?.choices?.find((candidate) => candidate?.index === undefined || candidate.index === 0);
          const delta = choice?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            content += delta;
            received = true;
            deliver(delta);
          }
          if (typeof choice?.finish_reason === 'string') finishReason = choice.finish_reason;
        }
        return { choices: [{ finish_reason: finishReason, message: { content } }], usage };
      },
      normalizeDeepSeekChatCompletionsUsage,
      options.signal,
      (value) => ({ termination: deepSeekTermination(value.choices[0].finish_reason, true), outputReceived: received }),
      () => received,
    );
  };
  return { stream };
}

// ---------------------------------------------------------------------------------------------------------------
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the OpenAI Responses transport - GPT-6 Luna, the selected primary brain.
// ---------------------------------------------------------------------------------------------------------------

interface ResponsesCreateClient {
  responses: { create(...args: never[]): Promise<unknown> };
}

/** An OpenAI Responses client whose every `responses.create` is one accounted attempt. */
export function accountedOpenAIResponsesClient<C extends ResponsesCreateClient>(
  client: C,
  featureFamily: AiFeatureFamily,
  accounting: AiProviderCallAccounting,
): C {
  const create = (body: unknown, options?: unknown) => accounting.track(
    { provider: 'OPENAI', requestedModel: modelOf(body), featureFamily },
    () => (client.responses.create as (b: unknown, o?: unknown) => Promise<unknown>)(body, options),
    normalizeOpenAIResponsesUsage,
    signalOf(options),
    openAIUnaryEnd,
  );
  return { responses: { create } } as unknown as C;
}

/**
 * One streamed Response, aggregated in the non-streaming shape (`status`, `incomplete_details`, `output_text`, `usage`) so
 * the unchanged usage normaliser reads it. Only the text deltas of the answer are kept: a reasoning summary, a refusal or
 * any other item kind is never read into the reply.
 */
export interface OpenAIStreamedResponse {
  readonly status: 'completed' | 'incomplete' | 'failed' | 'unknown';
  readonly incomplete_details: { reason?: string } | null;
  readonly output_text: string;
  readonly usage: object | null;
  /** CTKL-01 (§5): the answer was the model's own refusal (its words were streamed to `onDelta` like answer text). */
  readonly refused?: boolean;
}

/** A streamed Responses attempt: every answer text delta goes to `onDelta` in order, then the aggregate resolves. */
export interface OpenAIStreamingResponsesClient {
  stream(
    body: object,
    options: { timeout: number; maxRetries: 0; signal: AbortSignal },
    onDelta: (content: string) => void,
  ): Promise<OpenAIStreamedResponse>;
}

interface ResponsesStreamEvent {
  type?: string;
  delta?: unknown;
  response?: { status?: unknown; incomplete_details?: unknown; usage?: unknown } | null;
  message?: unknown;
}

/**
 * The streaming counterpart of accountedOpenAIResponsesClient: the WHOLE stream is consumed inside ONE accounted invoke,
 * so one streamed attempt is one ledger row, settled after the stream ends with the usage the provider reported in its
 * terminal event. A stream that fails part-way (an abort included, an `error` event, or an `onDelta` that throws) settles
 * FAILED with unknown usage and the error is re-thrown as it was.
 */
export function accountedOpenAIResponsesStream(
  client: ResponsesCreateClient,
  featureFamily: AiFeatureFamily,
  accounting: AiProviderCallAccounting,
): OpenAIStreamingResponsesClient {
  const stream = (body: object, options: { timeout: number; maxRetries: 0; signal: AbortSignal }, onDelta: (content: string) => void) => {
    let received = false;
    const deliver = callerDelta(onDelta);
    return accounting.track(
      { provider: 'OPENAI', requestedModel: modelOf(body), featureFamily },
      async (): Promise<OpenAIStreamedResponse> => {
        const events: unknown = await (client.responses.create as (b: unknown, o?: unknown) => Promise<unknown>)(body, options);
        if (!isAsyncIterable(events)) throw new Error('The provider did not return a stream.');
        let text = '';
        let status: OpenAIStreamedResponse['status'] = 'unknown';
        let incomplete: OpenAIStreamedResponse['incomplete_details'] = null;
        let usage: object | null = null;
        let refused = false;
        const terminal = (event: ResponsesStreamEvent, kind: OpenAIStreamedResponse['status']) => {
          status = kind;
          const response = event.response;
          if (response && typeof response.usage === 'object' && response.usage !== null) usage = response.usage;
          if (response && typeof response.incomplete_details === 'object' && response.incomplete_details !== null) {
            incomplete = response.incomplete_details as { reason?: string };
          }
        };
        for await (const value of events) {
          const event = value as ResponsesStreamEvent | null;
          switch (event?.type) {
            case 'response.output_text.delta':
              if (typeof event.delta === 'string' && event.delta.length > 0) {
                text += event.delta;
                received = true;
                deliver(event.delta);
              }
              break;
            // CTKL-01 (§5, 2026-12-05): a refusal is the model's own answer - its words reach the same release guard as
            // answer text (never retried, never bypassed, never replaced).
            case 'response.refusal.delta':
              if (typeof event.delta === 'string' && event.delta.length > 0) {
                refused = true;
                text += event.delta;
                received = true;
                deliver(event.delta);
              }
              break;
            case 'response.completed': terminal(event, 'completed'); break;
            case 'response.incomplete': terminal(event, 'incomplete'); break;
            case 'response.failed': terminal(event, 'failed'); break;
            case 'error': throw new AiProviderReportedFailure();
            default: break;
          }
        }
        return { status, incomplete_details: incomplete, output_text: text, usage, ...(refused ? { refused } : {}) };
      },
      normalizeOpenAIResponsesUsage,
      options.signal,
      // A stream with no terminal event (`unknown`) is UNTERMINATED, never a success; a completed refusal is REFUSED.
      (value) => ({ termination: value.status === 'unknown' ? 'UNTERMINATED' : openAITermination(value.status, value.refused === true), outputReceived: received }),
      () => received,
    );
  };
  return { stream };
}

// ---------------------------------------------------------------------------------------------------------------
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214): the OpenAI Embeddings transport - text-embedding-3-small, the Reading
// index and the turn's meaning-door query. Its own operation (OPENAI_EMBEDDINGS_CREATE) and family
// (READING_RETRIEVAL_EMBEDDING): one attempt, one ledger row, settled through settle v2 with exactly INPUT_TOKEN.
// ---------------------------------------------------------------------------------------------------------------

interface EmbeddingsCreateClient {
  embeddings: { create(...args: never[]): Promise<unknown> };
}

/** An OpenAI Embeddings client whose every `embeddings.create` is one accounted attempt. */
export function accountedOpenAIEmbeddingsClient<C extends EmbeddingsCreateClient>(client: C, accounting: AiProviderCallAccounting): C {
  const create = (body: unknown, options?: unknown) => accounting.track(
    { provider: 'OPENAI', requestedModel: modelOf(body), featureFamily: 'READING_RETRIEVAL_EMBEDDING', operation: AI_EMBEDDING_OPERATION },
    () => (client.embeddings.create as (b: unknown, o?: unknown) => Promise<unknown>)(body, options),
    normalizeOpenAIEmbeddingsUsage,
    signalOf(options),
  );
  return { embeddings: { create } } as unknown as C;
}
