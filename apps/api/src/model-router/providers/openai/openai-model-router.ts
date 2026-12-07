import { noteProviderAbortCause } from '../../../ai-usage/ai-provider-call-accounting';
import {
  ModelRouterProviderError,
  composeServerGuidance,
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
import { slicePerformance } from '../../../speech-rendering/speech-performance';
import { loadOpenAILiveCallConfig, loadOpenAIModelRouterConfig, type OpenAIModelRouterConfig } from './openai-model-router.config';
import { createOpenAIClient, openAIMaxOutputTokens, type OpenAIResponseShape, type OpenAIResponsesClient, type OpenAIResponsesRequest } from './openai-client';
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
  abortedAttemptFailure,
  classifyProviderFailure,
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

  /** The Public QANDEEL reply (S8A-05 CP4, A-5(d)): the same router under its own family, paid by the human who invoked @qandeel. */
  static forPublicQandeel(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting): OpenAIModelRouter {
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

  generate(request: ModelRouterRequest): Promise<ModelRouterResult> {
    return runWithAiUsageProcessingPath(request.path, () => this.generateWithinBudget(request));
  }

  /**
   * CTKL-01 (§5, 2026-12-05): at most two attempts inside the request's ONE latency budget (provider-failure.ts): a second
   * only after a TRANSIENT failure and only when the provider's retry guidance still fits. Each attempt is its own
   * accounted ledger row; a permanent, refused, timed-out or interrupted attempt is final.
   */
  private async generateWithinBudget(request: ModelRouterRequest): Promise<ModelRouterResult> {
    const deadline = Date.now() + request.latencyBudgetMs;
    for (let attempt = 1; ; attempt += 1) {
      const outcome = await this.generateOnce(request, deadline - Date.now());
      if (outcome.kind === 'RESULT') return outcome.result;
      const decision = retryDecision({ failure: outcome.failure, attempt, answerStarted: false, remainingMs: deadline - Date.now() });
      this.telemetry?.recordOperationalOutcome('MODEL_PROVIDER_ATTEMPT', 'fail', providerFailureOutcome(outcome.failure, decision.retry));
      if (!decision.retry) throw new ModelRouterProviderError(undefined, outcome.failure.kind);
      await pause(decision.delayMs);
    }
  }

  private async generateOnce(request: ModelRouterRequest, budgetMs: number): Promise<{ kind: 'RESULT'; result: ModelRouterResult } | { kind: 'FAILED'; failure: ProviderFailure }> {
    assertForegroundProviderBudget();
    const modelConfiguration = this.config.resolveModel(request.path);
    const timeout = Math.max(1, Math.min(budgetMs, this.config.timeoutMs));
    const controller = new AbortController();
    let abortCause: ProviderAbortCause = null;
    const timer = setTimeout(() => { abortCause = 'DEADLINE'; noteProviderAbortCause(controller.signal, 'DEADLINE'); controller.abort(); }, timeout);
    const serverGuidance = composeServerGuidance(request);

    try {
      const call = () => this.client.responses.create(
        this.requestBody(request, serverGuidance, modelConfiguration),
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
    const timeout = Math.max(1, Math.min(budgetMs, this.config.timeoutMs));
    const controller = new AbortController();
    let abortCause: ProviderAbortCause = null;
    const abortFor = (cause: Exclude<ProviderAbortCause, null>) => {
      if (abortCause === null) abortCause = cause;
      noteProviderAbortCause(controller.signal, cause);
      controller.abort();
    };
    const timer = setTimeout(() => abortFor('DEADLINE'), timeout);
    let firstToken = this.config.firstTokenTimeoutMs === undefined ? undefined : setTimeout(() => abortFor('FIRST_TOKEN'), this.config.firstTokenTimeoutMs);
    const abortOnExternal = () => abortFor('EXTERNAL');
    if (options.signal?.aborted) abortFor('EXTERNAL');
    else options.signal?.addEventListener('abort', abortOnExternal, { once: true });
    const serverGuidance = composeServerGuidance(request);
    const guard = new IncrementalReleaseGuard({ serverGuidance, safetyGuided: options.safetyGuided });
    const routingMetadata = { path: request.path };
    let answerStarted = false;

    const withheld = (reason: ModelRouterStreamWithheldReason, usage: ModelRouterStreamUsage, failure: ProviderFailure = { kind: 'UNKNOWN', retryAfterMs: null }): StreamAttemptOutcome => {
      const released = guard.releasedText;
      if (released.length === 0) return { kind: 'FAILED', failure, answerStarted };
      return { kind: 'RESULT', result: { kind: 'WITHHELD_TAIL', released, reason, routingMetadata, usage } };
    };

    const onDelta = (content: string): void => {
      if (content.length > 0) answerStarted = true;
      if (firstToken !== undefined && content.length > 0) {
        clearTimeout(firstToken);
        firstToken = undefined;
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
    };

    let completion: OpenAIStreamedResponse;
    try {
      const call = () => streamingClient.stream(
        { ...this.requestBody(request, serverGuidance, modelConfiguration), stream: true, stream_options: { include_obfuscation: false } },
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
      const failure = classifyProviderFailure(error, abortCause);
      controller.abort();
      return withheld('PROVIDER_FAILED', UNKNOWN_USAGE, failure);
    } finally {
      clearTimeout(timer);
      if (firstToken !== undefined) clearTimeout(firstToken);
      options.signal?.removeEventListener('abort', abortOnExternal);
    }

    const usage = responseUsage(completion);
    if (completion.refused === true) this.telemetry?.recordOperationalOutcome('MODEL_PROVIDER_ATTEMPT', 'answer', 'refusal_released');
    if (completion.status !== 'completed') {
      // RECOVERY-01 Task 9.1 (T91-X1): once the headers have arrived, the SDK's stream iterator ENDS SILENTLY when this
      // router's own controller aborts it (openai core/streaming.js returns on an AbortError), so the stream comes back
      // without its terminal event instead of throwing. That stream ended because of the abort: it is classified by the
      // abort's cause (first token or deadline: TIMEOUT; the caller's signal: INTERRUPTED), never as UNKNOWN.
      const aborted = abortedAttemptFailure(abortCause);
      if (aborted) return withheld('PROVIDER_FAILED', usage, aborted);
      // RECOVERY-01 Task 9.1 (T91-X2): the output bound reached INSIDE an unclosed intent marker cut the intent channel only;
      // the words before it are the whole reply (Task 9's rule 3), so they are completed, never withheld.
      const boundInIntent = completion.incomplete_details?.reason === 'max_output_tokens' && guard.endsInsideIntentMarker;
      if (!boundInIntent) return withheld('TRUNCATED', usage, { kind: completion.incomplete_details?.reason === 'content_filter' ? 'REFUSAL' : 'UNKNOWN', retryAfterMs: null });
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
    serverGuidance: string,
    modelConfiguration: ReturnType<OpenAIModelRouterConfig['resolveModel']>,
  ): OpenAIResponsesRequest {
    return {
      model: modelConfiguration.model,
      instructions: serverGuidance,
      input: request.context.map((message) => ({
        role: message.role === 'USER' ? 'user' as const : 'assistant' as const,
        content: message.content,
      })),
      max_output_tokens: openAIMaxOutputTokens(this.config.maxOutputTokens[request.path], modelConfiguration.reasoningEffort),
      reasoning: { effort: modelConfiguration.reasoningEffort },
      store: false,
    };
  }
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
