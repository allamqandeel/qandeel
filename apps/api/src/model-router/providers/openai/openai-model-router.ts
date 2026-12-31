import { renderModelRequest, type RenderedModelRequest } from '../../personal-request';
import { noteProviderAbortCause } from '../../../ai-usage/ai-provider-call-accounting';
import {
  ModelRouterProviderError,
  type ModelRouter,
  type ModelRouterRequest,
  type ModelRouterResult,
  type ModelRouterStreamOptions,
  type ModelRouterStreamResult,
  type ModelRouterStreamUsage,
  type ModelRouterStreamWithheldReason,
} from '../../model-router.types';
import { releaseModelOutput } from '../../model-output-release-guard';
import { IncrementalReleaseGuard, type IncrementalReleaseOutcome } from '../../incremental-release-guard';
import { LiveReplyProgress } from '../../live-reply-completion';
import { slicePerformance } from '../../../speech-rendering/speech-performance';
import { loadOpenAILiveCallConfig, loadOpenAIModelRouterConfig, type OpenAIModelRouterConfig } from './openai-model-router.config';
import { createOpenAIClient, openAIMaxOutputTokens, type OpenAIInputText, type OpenAIResponseShape, type OpenAIResponsesClient, type OpenAIResponsesRequest } from './openai-client';
import { TelemetryService } from '../../../observability/telemetry.service';
import { assertForegroundProviderBudget } from '../../../conversation/foreground-turn-work';
import type { AiProviderCallAccounting } from '../../../ai-usage/ai-provider-call-accounting';
import {
  accountedOpenAIResponsesClient,
  accountedOpenAIResponsesStream,
  type OpenAIStreamedResponse,
  type OpenAIStreamingResponsesClient,
} from '../../../ai-usage/accounted-provider-clients';
import { runWithAiUsageProcessingPath } from '../../../ai-usage/ai-usage-attribution';
import {
  classifyProviderFailure,
  decideStoppedStream,
  pause,
  providerFailureOutcome,
  retryDecision,
  type ProviderAbortCause,
  type ProviderFailure,
  type StreamAttemptOutcome,
} from '../../provider-failure';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04): the
// conversational reply on GPT-6 Luna through the Responses API, the mirror of the DeepSeek router (S8A-01 / S8B-04 CP2 /
// S8B-05 CP2): the ONE server guidance as `instructions`, the history as the input items, `store: false`, zero retries, the
// request bounded by min(its latency budget, the ceiling), only the answer text ever read (a reasoning summary is never
// requested, read, kept, logged or sent back; no tools are sent, so no reasoning item is ever owed to a later turn), no
// end-user identifier while qualification-only.

export class OpenAIModelRouter implements ModelRouter {
  /** AI-COST-01: there is no unaccounted OpenAI composition; every reply attempt is one ledger row. */
  static fromEnvironment(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting): OpenAIModelRouter {
    const config = loadOpenAIModelRouterConfig();
    // One raw client feeds the accounted create and the accounted stream (one ledger row per attempt each).
    const client = createOpenAIClient(config);
    return new OpenAIModelRouter(
      config,
      accountedOpenAIResponsesClient(client, 'CONVERSATION_REPLY', accounting),
      telemetry,
      accountedOpenAIResponsesStream(client, 'CONVERSATION_REPLY', accounting),
    );
  }

  /** The Public ANDEEL reply (S8A-05 CP4, A-5(d)): the same router under its own family, paid by the human who invoked @qandeel. */
  static forPublicAndeel(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting): OpenAIModelRouter {
    const config = loadOpenAIModelRouterConfig();
    const client = createOpenAIClient(config);
    return new OpenAIModelRouter(
      config,
      accountedOpenAIResponsesClient(client, 'PUBLIC_QANDEEL_REPLY', accounting),
      telemetry,
      accountedOpenAIResponsesStream(client, 'PUBLIC_QANDEEL_REPLY', accounting),
    );
  }

  /** The live call's reply (S8B-05 CP2 §5, REALTIME): the call's own budgets and keep-alive transport (L1), same family. */
  static forLiveCall(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting, fetchImpl: typeof fetch): OpenAIModelRouter {
    const config = loadOpenAILiveCallConfig();
    const client = createOpenAIClient(config, fetchImpl);
    return new OpenAIModelRouter(
      config,
      accountedOpenAIResponsesClient(client, 'CONVERSATION_REPLY', accounting),
      telemetry,
      accountedOpenAIResponsesStream(client, 'CONVERSATION_REPLY', accounting),
    );
  }

  constructor(
    private readonly config: OpenAIModelRouterConfig,
    private readonly client: OpenAIResponsesClient,
    private readonly telemetry?: TelemetryService,
    /** The accounted streaming transport; without it `stream` fails exactly as a failed generation. */
    private readonly streamingClient?: OpenAIStreamingResponsesClient,
  ) {}

  generate(request: ModelRouterRequest, options?: { readonly signal?: AbortSignal }): Promise<ModelRouterResult> {
    return runWithAiUsageProcessingPath(request.path, () => this.generateWithinBudget(request, options?.signal));
  }

  /**
   * CTKL-01 (§5, 2026-12-05): at most two attempts inside the request's ONE latency budget (provider-failure.ts): a second
   * only after a TRANSIENT failure and only when the provider's retry guidance still fits. Each attempt is its own
   * accounted ledger row; a permanent, refused, timed-out or interrupted attempt is final.
   */
  private async generateWithinBudget(request: ModelRouterRequest, signal?: AbortSignal): Promise<ModelRouterResult> {
    const deadline = Date.now() + request.latencyBudgetMs;
    for (let attempt = 1; ; attempt += 1) {
      const outcome = await this.generateOnce(request, deadline - Date.now(), signal);
      if (outcome.kind === 'RESULT') return outcome.result;
      const decision = retryDecision({ failure: outcome.failure, attempt, answerStarted: false, remainingMs: deadline - Date.now() });
      this.telemetry?.recordOperationalOutcome('MODEL_PROVIDER_ATTEMPT', 'fail', providerFailureOutcome(outcome.failure, decision.retry));
      if (!decision.retry) throw new ModelRouterProviderError(undefined, outcome.failure.kind);
      if (!(await pause(decision.delayMs, signal))) throw new ModelRouterProviderError(undefined, 'INTERRUPTED');
    }
  }

  private async generateOnce(request: ModelRouterRequest, budgetMs: number, signal?: AbortSignal): Promise<{ kind: 'RESULT'; result: ModelRouterResult } | { kind: 'FAILED'; failure: ProviderFailure }> {
    assertForegroundProviderBudget();
    const modelConfiguration = this.config.resolveModel(request.path);
    const timeout = Math.max(1, Math.min(budgetMs, this.config.timeoutMs));
    const controller = new AbortController();
    let abortCause: ProviderAbortCause = null;
    const abortFor = (cause: Exclude<ProviderAbortCause, null>) => { abortCause ??= cause; noteProviderAbortCause(controller.signal, cause); controller.abort(); };
    const timer = setTimeout(() => abortFor('DEADLINE'), timeout);
    const stopped = () => abortFor('EXTERNAL');
    if (signal?.aborted) stopped();
    else signal?.addEventListener('abort', stopped, { once: true });
    const rendered = renderModelRequest(request);
    const serverGuidance = rendered.instructions;

    try {
      const call = () => this.client.responses.create(
        this.requestBody(request, rendered, modelConfiguration),
        { timeout, maxRetries: 0, signal: controller.signal },
      );
      let response: OpenAIResponseShape;
      try {
        response = this.telemetry
          ? await this.telemetry.withProvider('openai', modelConfiguration.model, request.path, timeout, call, (value) => {
            const usage = responseUsage(value);
            return usage.inputTokens !== null && usage.outputTokens !== null ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } : undefined;
          })
          : await call();
      } catch (error) {
        return { kind: 'FAILED', failure: classifyProviderFailure(error, abortCause) };
      }
      // One complete answer only: an incomplete (bound reached, filtered), failed or empty response is never a partial
      // reply. CTKL-01 (§5): a model's own refusal is its answer - released through the same guard as any answer, never
      // retried, never bypassed and never replaced; a refusal the provider filtered with no words is REFUSAL.
      const refusal = responseRefusal(response);
      const candidate = typeof response.output_text === 'string' && response.output_text.length > 0 ? response.output_text : refusal;
      if (response.status !== 'completed' || typeof candidate !== 'string' || candidate.length === 0) {
        return { kind: 'FAILED', failure: { kind: response.incomplete_details?.reason === 'content_filter' ? 'REFUSAL' : 'UNKNOWN', retryAfterMs: null } };
      }
      if (candidate === refusal) this.telemetry?.recordOperationalOutcome('MODEL_PROVIDER_ATTEMPT', 'answer', 'refusal_released');

      return {
        kind: 'RESULT',
        result: {
          content: releaseModelOutput(candidate, serverGuidance),
          routingMetadata: { path: request.path },
          // AI-COST-01: a usage the provider did not report is unknown, never zero.
          usage: responseUsage(response),
        },
      };
    } catch {
      return { kind: 'FAILED', failure: { kind: 'UNKNOWN', retryAfterMs: null } };
    } finally {
      signal?.removeEventListener('abort', stopped);
      clearTimeout(timer);
    }
  }

  /**
   * A VOICE NOTE or live-call reply, streamed (S8B-04 CP2 D-S2 / S8B-05 CP2): each answer text delta goes through the
   * incremental release guard and every released piece reaches `onRelease` before the reply is complete.
   */
  stream(request: ModelRouterRequest, options: ModelRouterStreamOptions): Promise<ModelRouterStreamResult> {
    return runWithAiUsageProcessingPath(request.path, () => this.streamWithinBudget(request, options));
  }

  /**
   * CTKL-01 (§5, 2026-12-05): the streamed reply's bounded retry - the same rule as `generate`, and only while NOTHING of
   * the answer has arrived (no delta, so nothing was released, spoken or generated): a reply that has started is never
   * replayed; its released part stands (WITHHELD_TAIL) exactly as before. An interruption ends the backoff at once.
   */
  private async streamWithinBudget(request: ModelRouterRequest, options: ModelRouterStreamOptions): Promise<ModelRouterStreamResult> {
    const deadline = Date.now() + request.latencyBudgetMs;
    for (let attempt = 1; ; attempt += 1) {
      const outcome = await this.streamOnce(request, options, deadline - Date.now());
      if (outcome.kind === 'RESULT') return outcome.result;
      const decision = retryDecision({
        failure: outcome.failure, attempt, answerStarted: outcome.answerStarted, remainingMs: deadline - Date.now(),
        firstTokenTimeoutMs: this.config.firstTokenTimeoutMs,
      });
      this.telemetry?.recordOperationalOutcome('MODEL_PROVIDER_ATTEMPT', 'fail', providerFailureOutcome(outcome.failure, decision.retry));
      if (!decision.retry) throw new ModelRouterProviderError(undefined, outcome.failure.kind);
      // An interruption during the pause ends it at once: no second attempt, and the failure is the interruption.
      if (!(await pause(decision.delayMs, options.signal))) throw new ModelRouterProviderError(undefined, 'INTERRUPTED');
    }
  }

  private async streamOnce(request: ModelRouterRequest, options: ModelRouterStreamOptions, budgetMs: number): Promise<StreamAttemptOutcome> {
    assertForegroundProviderBudget();
    const streamingClient = this.streamingClient;
    if (!streamingClient) throw new ModelRouterProviderError();
    const modelConfiguration = this.config.resolveModel(request.path);
    const policy = this.config.completion;
    // RECOVERY-01 Task 9.1 v1.4 (QAN-BL-VOICE-15): with a dynamic completion policy the latency budget decides only whether
    // an attempt may START (the one stall retry); a started reply is bounded by its stall timer and the attempt's ceiling.
    const timeout = policy !== undefined ? this.config.timeoutMs : Math.max(1, Math.min(budgetMs, this.config.timeoutMs));
    const controller = new AbortController();
    let abortCause: ProviderAbortCause = null;
    const abortFor = (cause: Exclude<ProviderAbortCause, null>) => {
      if (abortCause === null) abortCause = cause;
      noteProviderAbortCause(controller.signal, cause);
      controller.abort();
    };
    const timer = setTimeout(() => abortFor('DEADLINE'), timeout);
    const progress = policy === undefined ? undefined : new LiveReplyProgress(policy, () => abortFor('DEADLINE'));
    let firstToken = this.config.firstTokenTimeoutMs === undefined ? undefined : setTimeout(() => abortFor('FIRST_TOKEN'), this.config.firstTokenTimeoutMs);
    const abortOnExternal = () => abortFor('EXTERNAL');
    if (options.signal?.aborted) abortFor('EXTERNAL');
    else options.signal?.addEventListener('abort', abortOnExternal, { once: true });
    const rendered = renderModelRequest(request);
    const serverGuidance = rendered.instructions;
    const guard = new IncrementalReleaseGuard({ serverGuidance, safetyGuided: options.safetyGuided, ...(options.memoryQuestionOpen ? { memoryQuestionOpen: true } : {}) });
    const routingMetadata = { path: request.path };
    let answerStarted = false;

    const withheld = (reason: ModelRouterStreamWithheldReason, usage: ModelRouterStreamUsage, failure: ProviderFailure = { kind: 'UNKNOWN', retryAfterMs: null }): StreamAttemptOutcome => {
      const released = guard.releasedText;
      if (released.length === 0) return { kind: 'FAILED', failure, answerStarted };
      return { kind: 'RESULT', result: { kind: 'WITHHELD_TAIL', released, reason, routingMetadata, usage } };
    };

    const onDelta = (content: string): void => {
      // A stopped attempt reads nothing more (the transport may still deliver a delta already in flight).
      if (abortCause !== null) return;
      if (content.length > 0) answerStarted = true;
      if (firstToken !== undefined && content.length > 0) {
        clearTimeout(firstToken);
        firstToken = undefined;
      }
      if (content.length > 0 && progress !== undefined) {
        progress.progress();
        // v1.4 (QAN-BL-VOICE-15): the words' own budget; once the intent channel is open, only the action reserve is spent.
        if (progress.beforeDelta(guard.intentChannelOpened) === 'BOUND') {
          abortFor('BOUND');
          return;
        }
      }
      const before = guard.releasedText.length;
      const piece = guard.push(content);
      if (piece.length > 0) {
        const { performance, hints } = guard.releasedSpeech;
        options.onRelease(piece, {
          performance: slicePerformance(performance, before, guard.releasedText.length),
          hints: hints.filter((hint) => hint.at > before).map((hint) => ({ word: hint.word, at: hint.at - before })),
        });
      }
      // v1.4 (QAN-BL-VOICE-14): the reply's one message has ended; what the model writes after it never reaches the person,
      // so it is not read (nor paid for, nor waited on): the reply completes at once.
      if (guard.messageEnded) abortFor('MESSAGE_END');
    };

    let completion: OpenAIStreamedResponse | undefined;
    try {
      const call = () => streamingClient.stream(
        { ...this.requestBody(request, rendered, modelConfiguration), stream: true, stream_options: { include_obfuscation: false } },
        { timeout, maxRetries: 0, signal: controller.signal },
        onDelta,
      );
      completion = this.telemetry
        ? await this.telemetry.withProvider('openai', modelConfiguration.model, request.path, timeout, call, (value) => {
          const usage = responseUsage(value);
          return usage.inputTokens !== null && usage.outputTokens !== null ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } : undefined;
        })
        : await call();
    } catch (error) {
      controller.abort();
      // v1.4: a throw caused by the router's own completion stop (or a stall after the message had ended) is decided below.
      const routerStop = abortCause === 'MESSAGE_END' || abortCause === 'BOUND' || (abortCause === 'DEADLINE' && guard.messageWholeAtBound);
      if (!routerStop) return withheld('PROVIDER_FAILED', UNKNOWN_USAGE, classifyProviderFailure(error, abortCause));
    } finally {
      clearTimeout(timer);
      if (firstToken !== undefined) clearTimeout(firstToken);
      progress?.dispose();
      options.signal?.removeEventListener('abort', abortOnExternal);
    }

    const usage = completion === undefined ? UNKNOWN_USAGE : responseUsage(completion);
    if (completion?.refused === true) this.telemetry?.recordOperationalOutcome('MODEL_PROVIDER_ATTEMPT', 'answer', 'refusal_released');
    // v1.4: the speech budget's stop is decided by its cause even when events already buffered in the same network chunk
    // (the terminal event among them) still arrived after the abort: the words past the budget were never used.
    if (abortCause === 'BOUND' || completion?.status !== 'completed') {
      // RECOVERY-01 Task 9.1 (T91-X1): once the headers have arrived, the SDK's stream iterator ENDS SILENTLY when this
      // router's own controller aborts it (openai core/streaming.js returns on an AbortError), so the stream comes back
      // without its terminal event instead of throwing; it is decided by the abort's cause, never as UNKNOWN. T91-X2 and
      // v1.4 (QAN-BL-VOICE-14 / 15): a bound, a stall or the router's own stop that came when the words were already whole
      // (inside the intent channel, or after the message's end) cut nothing the person hears: the reply completes with its
      // valid action (decideStoppedStream, the one rule both routers apply).
      const decision = decideStoppedStream({
        abortCause,
        providerBound: completion?.incomplete_details?.reason === 'max_output_tokens',
        contentFilter: completion?.incomplete_details?.reason === 'content_filter',
        messageWhole: guard.messageWholeAtBound,
      });
      if (!decision.complete) return withheld(decision.reason, usage, decision.failure);
    }
    let outcome: IncrementalReleaseOutcome;
    try {
      outcome = guard.end();
    } catch {
      return withheld('PROVIDER_FAILED', usage);
    }
    switch (outcome.kind) {
      case 'COMPLETE':
        return { kind: 'RESULT', result: { kind: 'COMPLETE', text: outcome.text, tail: outcome.tail, performance: outcome.performance, hints: outcome.hints, intents: outcome.intents, routingMetadata, usage } };
      case 'WITHHELD_TAIL':
        return { kind: 'RESULT', result: { kind: 'WITHHELD_TAIL', released: outcome.released, reason: outcome.reason, routingMetadata, usage } };
      default:
        throw new ModelRouterProviderError();
    }
  }

  /** The request both paths share; `stream` adds the streaming fields. */
  private requestBody(
    request: ModelRouterRequest,
    rendered: RenderedModelRequest,
    modelConfiguration: ReturnType<OpenAIModelRouterConfig['resolveModel']>,
  ): OpenAIResponsesRequest {
    return {
      model: modelConfiguration.model,
      ...conversationInput(rendered),
      max_output_tokens: openAIMaxOutputTokens(request.answerTokens ?? this.config.maxOutputTokens[request.path], modelConfiguration.reasoningEffort),
      reasoning: { effort: modelConfiguration.reasoningEffort },
      store: false,
    };
  }
}

/** Stage 5: server-supplied data is a `developer` item, never something the person said. */
const OPENAI_ROLE = { USER: 'user', ASSISTANT: 'assistant', DATA: 'developer' } as const;

const marked = (text: string): OpenAIInputText => ({ type: 'input_text', text, prompt_cache_breakpoint: { mode: 'explicit' } });

/**
 * A World reply: the instructions and the conversation, as before. The Personal reply is the same text in the same order with
 * its reusable ends marked, because the provider reuses only up to a mark and `instructions` cannot carry one: the
 * instructions, what is held as central, and the person's last two earlier messages (the older one is where the previous
 * request's mark stood, the newer one is the next request's). What belongs to this turn alone is not written to the cache.
 */
function conversationInput(rendered: RenderedModelRequest): Pick<OpenAIResponsesRequest, 'instructions' | 'input' | 'prompt_cache_options'> {
  if (!rendered.prefix) return { instructions: rendered.instructions, input: rendered.messages.map(({ role, content }) => ({ role: OPENAI_ROLE[role], content })) };
  const said = rendered.messages.flatMap(({ role }, index) => (role === 'USER' && index < rendered.messages.length - 1 ? [index] : [])).slice(-2);
  return {
    prompt_cache_options: { mode: 'explicit' },
    input: [
      { role: 'developer', content: rendered.prefix.filter((part) => part !== '').map(marked) },
      ...rendered.messages.map(({ role, content }, index) => ({ role: OPENAI_ROLE[role], content: said.includes(index) ? [marked(content)] : content })),
    ],
  };
}

const UNKNOWN_USAGE: ModelRouterStreamUsage = { inputTokens: null, outputTokens: null };

/** CTKL-01 (§5): the model's own refusal words in a completed Response (a `refusal` content part), or undefined. */
function responseRefusal(response: OpenAIResponseShape): string | undefined {
  const parts = (response.output ?? []).flatMap((item) => (item?.type === 'message' && Array.isArray(item.content) ? item.content : []));
  const words = parts.filter((part) => part?.type === 'refusal' && typeof part.refusal === 'string').map((part) => part.refusal as string).join('');
  return words.length > 0 ? words : undefined;
}

/** AI-COST-01: a usage the provider did not report is unknown, never zero. */
function responseUsage(response: Pick<OpenAIResponseShape, 'usage'> | OpenAIStreamedResponse): ModelRouterStreamUsage {
  const usage = (response as { usage?: { input_tokens?: unknown; output_tokens?: unknown } | null }).usage;
  const count = (value: unknown): number | null => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null);
  return { inputTokens: count(usage?.input_tokens), outputTokens: count(usage?.output_tokens) };
}
