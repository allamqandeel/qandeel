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
import { slicePerformance } from '../../../speech-rendering/speech-performance';
import { loadDeepSeekLiveCallConfig, loadDeepSeekModelRouterConfig, type DeepSeekModelRouterConfig } from './deepseek-model-router.config';
import { createDeepSeekClient } from './deepseek-client';
import { TelemetryService } from '../../../observability/telemetry.service';
import { assertForegroundProviderBudget } from '../../../conversation/foreground-turn-work';
import type { AiProviderCallAccounting } from '../../../ai-usage/ai-provider-call-accounting';
import {
  accountedDeepSeekChatCompletionsClient,
  accountedDeepSeekStreamingChatCompletions,
  type DeepSeekStreamedCompletion,
  type DeepSeekStreamingChatCompletionsClient,
} from '../../../ai-usage/accounted-provider-clients';
import { runWithAiUsageProcessingPath } from '../../../ai-usage/ai-usage-attribution';
import {
  decideStoppedStream,
  classifyProviderFailure,
  pause,
  providerFailureOutcome,
  retryDecision,
  type ProviderAbortCause,
  type ProviderFailure,
  type StreamAttemptOutcome,
} from '../../provider-failure';

// S8A-01: DeepSeek through its OpenAI-format Chat Completions API. Only `message.content` is ever read: the reasoning
// trace DeepSeek returns beside it in thinking mode is not part of the reply, so it is never read, kept, logged or sent
// back. No `tools` are sent, so DeepSeek never requires a reasoning trace to be returned in a later turn. No end-user
// identifier is sent while DeepSeek is qualification-only.
interface DeepSeekChatCompletion {
  choices?: Array<{ finish_reason?: string | null; message?: { content?: string | null } | null }> | null;
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}

/** The request both paths send; only `stream` (and, when streaming, `stream_options`) differs. */
interface DeepSeekChatCompletionsBody {
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  max_tokens: number;
  thinking: { type: 'enabled' | 'disabled' };
  reasoning_effort?: 'low';
}

interface DeepSeekChatCompletionsClient {
  chat: {
    completions: {
      create(
        body: DeepSeekChatCompletionsBody & { stream: false },
        options: { timeout: number; maxRetries: 0; signal: AbortSignal },
      ): Promise<DeepSeekChatCompletion>;
    };
  };
}

export class DeepSeekModelRouter implements ModelRouter {
  /** AI-COST-01: there is no unaccounted DeepSeek composition; every reply attempt is one ledger row. */
  static fromEnvironment(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting): DeepSeekModelRouter {
    const config = loadDeepSeekModelRouterConfig();
    // S8B-04 CP2: the same raw client feeds the accounted create and the accounted stream (one ledger row per attempt each).
    const client = createDeepSeekClient(config);
    return new DeepSeekModelRouter(
      config,
      accountedDeepSeekChatCompletionsClient(client, 'CONVERSATION_REPLY', accounting),
      telemetry,
      accountedDeepSeekStreamingChatCompletions(client, 'CONVERSATION_REPLY', accounting),
    );
  }

  /**
   * S8A-05 CP4 (Controlled Amendment A-5(d)): the Public ANDEEL reply — the same router, the same SYNTHETIC_ONLY gate and
   * the same accounting boundary, under its own family (migration 0182), paid by the human who invoked @qandeel.
   */
  static forPublicAndeel(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting): DeepSeekModelRouter {
    const config = loadDeepSeekModelRouterConfig();
    const client = createDeepSeekClient(config);
    return new DeepSeekModelRouter(
      config,
      accountedDeepSeekChatCompletionsClient(client, 'PUBLIC_QANDEEL_REPLY', accounting),
      telemetry,
      accountedDeepSeekStreamingChatCompletions(client, 'PUBLIC_QANDEEL_REPLY', accounting),
    );
  }

  /**
   * S8B-05 CP2 (contract §5, REALTIME): the live call's reply — the same router, gate and accounting family as the
   * conversation reply (the call's turns are the Session's turns), with the call's own budgets and its own keep-alive
   * transport (L1), never shared with background work.
   */
  static forLiveCall(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting, fetchImpl: typeof fetch): DeepSeekModelRouter {
    const config = loadDeepSeekLiveCallConfig();
    const client = createDeepSeekClient(config, fetchImpl);
    return new DeepSeekModelRouter(
      config,
      accountedDeepSeekChatCompletionsClient(client, 'CONVERSATION_REPLY', accounting),
      telemetry,
      accountedDeepSeekStreamingChatCompletions(client, 'CONVERSATION_REPLY', accounting),
    );
  }

  constructor(
    private readonly config: DeepSeekModelRouterConfig,
    private readonly client: DeepSeekChatCompletionsClient,
    private readonly telemetry?: TelemetryService,
    /** S8B-04 CP2: the accounted streaming transport; without it `stream` fails exactly as a failed generation. */
    private readonly streamingClient?: DeepSeekStreamingChatCompletionsClient,
  ) {}

  generate(request: ModelRouterRequest, options?: { readonly signal?: AbortSignal }): Promise<ModelRouterResult> {
    return runWithAiUsageProcessingPath(request.path, () => this.generateWithinBudget(request, options?.signal));
  }

  /**
   * CTKL-01 (§5, 2026-12-05): at most two attempts inside the request's ONE latency budget (provider-failure.ts), exactly
   * as the OpenAI router: a second only after a TRANSIENT failure whose retry guidance still fits; each attempt its own
   * ledger row; a permanent, filtered (REFUSAL), timed-out or interrupted attempt is final.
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
      const call = () => this.client.chat.completions.create(
        { ...this.requestBody(request, rendered, modelConfiguration), stream: false },
        { timeout, maxRetries: 0, signal: controller.signal },
      );
      let response: Awaited<ReturnType<typeof call>>;
      try {
        response = this.telemetry
          ? await this.telemetry.withProvider('deepseek', modelConfiguration.model, request.path, timeout, call, value => value.usage && typeof value.usage.prompt_tokens === 'number' && typeof value.usage.completion_tokens === 'number' ? { inputTokens: value.usage.prompt_tokens, outputTokens: value.usage.completion_tokens } : undefined)
          : await call();
      } catch (error) {
        return { kind: 'FAILED', failure: classifyProviderFailure(error, abortCause) };
      }
      // One complete answer only: a filtered, truncated, aborted or resource-starved completion is never a partial
      // reply. CTKL-01 (§5): a filtered completion (`content_filter`) is a REFUSAL - never retried or substituted.
      const choice = response.choices?.length === 1 ? response.choices[0] : undefined;
      const candidate = choice?.message?.content;
      if (choice?.finish_reason !== 'stop' || typeof candidate !== 'string') {
        return { kind: 'FAILED', failure: { kind: choice?.finish_reason === 'content_filter' ? 'REFUSAL' : 'UNKNOWN', retryAfterMs: null } };
      }

      return {
        kind: 'RESULT',
        result: {
          content: releaseModelOutput(candidate, serverGuidance),
          routingMetadata: { path: request.path },
          // AI-COST-01: a usage the provider did not report is unknown, never zero.
          usage: {
            inputTokens: response.usage?.prompt_tokens ?? null,
            outputTokens: response.usage?.completion_tokens ?? null,
          },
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
   * S8B-04 CP2 (Fast Voice Path, D-S2): a VOICE NOTE reply, streamed. Each content delta goes through the incremental
   * release guard and every released piece reaches `onRelease` before the reply is complete. The request is the one
   * `generate` sends, plus `stream: true` and the usage chunk. Only `delta.content` is read: a reasoning trace never is.
   */
  stream(request: ModelRouterRequest, options: ModelRouterStreamOptions): Promise<ModelRouterStreamResult> {
    return runWithAiUsageProcessingPath(request.path, () => this.streamWithinBudget(request, options));
  }

  /** CTKL-01 (§5): the streamed reply's bounded retry, only while nothing of the answer has arrived (as the OpenAI router). */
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
    // S8B-05 CP2: the live call's first-token budget; the first content delta clears it.
    let firstToken = this.config.firstTokenTimeoutMs === undefined ? undefined : setTimeout(() => abortFor('FIRST_TOKEN'), this.config.firstTokenTimeoutMs);
    const abortOnExternal = () => abortFor('EXTERNAL');
    if (options.signal?.aborted) abortFor('EXTERNAL');
    else options.signal?.addEventListener('abort', abortOnExternal, { once: true });
    const rendered = renderModelRequest(request);
    const serverGuidance = rendered.instructions;
    const guard = new IncrementalReleaseGuard({ serverGuidance, safetyGuided: options.safetyGuided, ...(options.memoryQuestionOpen ? { memoryQuestionOpen: true } : {}) });
    const routingMetadata = { path: request.path };
    let answerStarted = false;

    // Nothing released: the attempt failed (and may be retried, provider-failure.ts). Something released: it is kept as
    // what it is (it may already have been heard) and the rest is withheld - never replayed.
    const withheld = (reason: ModelRouterStreamWithheldReason, usage: ModelRouterStreamUsage, failure: ProviderFailure = { kind: 'UNKNOWN', retryAfterMs: null }): StreamAttemptOutcome => {
      const released = guard.releasedText;
      if (released.length === 0) return { kind: 'FAILED', failure, answerStarted };
      return { kind: 'RESULT', result: { kind: 'WITHHELD_TAIL', released, reason, routingMetadata, usage } };
    };

    // Synchronous and in order; an onRelease that throws ends the stream as a provider failure.
    const onDelta = (content: string): void => {
      // A stopped attempt reads nothing more (the transport may still deliver a delta already in flight).
      if (abortCause !== null) return;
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
      // RECOVERY-01 Task 9.1 v1.4 (QAN-BL-VOICE-14): the reply's one message has ended; nothing more is read (openai-model-router.ts).
      if (guard.messageEnded) abortFor('MESSAGE_END');
    };

    let completion: DeepSeekStreamedCompletion | undefined;
    try {
      const call = () => streamingClient.stream(
        { ...this.requestBody(request, rendered, modelConfiguration), stream: true, stream_options: { include_usage: true } },
        { timeout, maxRetries: 0, signal: controller.signal },
        onDelta,
      );
      completion = this.telemetry
        ? await this.telemetry.withProvider('deepseek', modelConfiguration.model, request.path, timeout, call, (value) => {
          const usage = streamedUsage(value);
          return usage.inputTokens !== null && usage.outputTokens !== null
            ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens }
            : undefined;
        })
        : await call();
    } catch (error) {
      controller.abort();
      // v1.4: a throw caused by the router's own stop at the message's end is decided below (openai-model-router.ts).
      const routerStop = abortCause === 'MESSAGE_END' || (abortCause === 'DEADLINE' && guard.messageWholeAtBound);
      if (!routerStop) return withheld('PROVIDER_FAILED', UNKNOWN_USAGE, classifyProviderFailure(error, abortCause));
    } finally {
      clearTimeout(timer);
      if (firstToken !== undefined) clearTimeout(firstToken);
      options.signal?.removeEventListener('abort', abortOnExternal);
    }

    const usage = completion === undefined ? UNKNOWN_USAGE : streamedUsage(completion);
    // One complete answer only: a filtered, truncated or resource-starved stream is never a complete reply.
    const finish = completion?.choices[0]?.finish_reason;
    // RECOVERY-01 Task 9.1 (T91-X1 / T91-X2, v1.4 QAN-BL-VOICE-14): a stream that did not stop on its own is decided by the
    // ONE rule both routers apply (provider-failure.ts decideStoppedStream): the abort's cause, and whether the words were
    // already whole (inside the intent channel, or after the message's end) when it stopped.
    if (finish !== 'stop') {
      const decision = decideStoppedStream({ abortCause, providerBound: finish === 'length', contentFilter: finish === 'content_filter', messageWhole: guard.messageWholeAtBound });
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

  /** The request body both paths share; `generate` adds `stream: false`, `stream` adds the streaming fields. */
  private requestBody(
    request: ModelRouterRequest,
    rendered: RenderedModelRequest,
    modelConfiguration: ReturnType<DeepSeekModelRouterConfig['resolveModel']>,
  ): DeepSeekChatCompletionsBody {
    return {
      model: modelConfiguration.model,
      messages: [
        { role: 'system', content: rendered.instructions },
        ...rendered.messages.map((message) => ({
          role: DEEPSEEK_ROLE[message.role],
          content: message.content,
        })),
      ],
      max_tokens: request.answerTokens ?? this.config.maxOutputTokens[request.path],
      thinking: { type: modelConfiguration.thinking },
      ...('reasoningEffort' in modelConfiguration ? { reasoning_effort: modelConfiguration.reasoningEffort } : {}),
    };
  }
}

const DEEPSEEK_ROLE = { USER: 'user', ASSISTANT: 'assistant', DATA: 'system' } as const;

const UNKNOWN_USAGE: ModelRouterStreamUsage = { inputTokens: null, outputTokens: null };

/** AI-COST-01: a usage the provider did not report is unknown, never zero. */
function streamedUsage(completion: DeepSeekStreamedCompletion): ModelRouterStreamUsage {
  const count = (value: unknown): number | null => (typeof value === 'number' ? value : null);
  return { inputTokens: count(completion.usage?.prompt_tokens), outputTokens: count(completion.usage?.completion_tokens) };
}
