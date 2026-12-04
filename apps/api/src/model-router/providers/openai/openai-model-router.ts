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
    return runWithAiUsageProcessingPath(request.path, () => this.generateOnce(request));
  }

  private async generateOnce(request: ModelRouterRequest): Promise<ModelRouterResult> {
    assertForegroundProviderBudget();
    const modelConfiguration = this.config.resolveModel(request.path);
    const timeout = Math.min(request.latencyBudgetMs, this.config.timeoutMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const serverGuidance = composeServerGuidance(request);

    try {
      const call = () => this.client.responses.create(
        this.requestBody(request, serverGuidance, modelConfiguration),
        { timeout, maxRetries: 0, signal: controller.signal },
      );
      const response = this.telemetry
        ? await this.telemetry.withProvider('openai', modelConfiguration.model, request.path, timeout, call, (value) => {
          const usage = responseUsage(value);
          return usage.inputTokens !== null && usage.outputTokens !== null ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } : undefined;
        })
        : await call();
      // One complete answer only: an incomplete (bound reached, filtered), failed or empty response is a refusal to
      // answer, never a partial reply.
      const candidate = response.output_text;
      if (response.status !== 'completed' || typeof candidate !== 'string') throw new ModelRouterProviderError();

      return {
        content: releaseModelOutput(candidate, serverGuidance),
        routingMetadata: { path: request.path },
        // AI-COST-01: a usage the provider did not report is unknown, never zero.
        usage: responseUsage(response),
      };
    } catch {
      throw new ModelRouterProviderError();
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * A VOICE NOTE or live-call reply, streamed (S8B-04 CP2 D-S2 / S8B-05 CP2): each answer text delta goes through the
   * incremental release guard and every released piece reaches `onRelease` before the reply is complete.
   */
  stream(request: ModelRouterRequest, options: ModelRouterStreamOptions): Promise<ModelRouterStreamResult> {
    return runWithAiUsageProcessingPath(request.path, () => this.streamOnce(request, options));
  }

  private async streamOnce(request: ModelRouterRequest, options: ModelRouterStreamOptions): Promise<ModelRouterStreamResult> {
    assertForegroundProviderBudget();
    const streamingClient = this.streamingClient;
    if (!streamingClient) throw new ModelRouterProviderError();
    const modelConfiguration = this.config.resolveModel(request.path);
    const timeout = Math.min(request.latencyBudgetMs, this.config.timeoutMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let firstToken = this.config.firstTokenTimeoutMs === undefined ? undefined : setTimeout(() => controller.abort(), this.config.firstTokenTimeoutMs);
    const abortOnExternal = () => controller.abort();
    if (options.signal?.aborted) controller.abort();
    else options.signal?.addEventListener('abort', abortOnExternal, { once: true });
    const serverGuidance = composeServerGuidance(request);
    const guard = new IncrementalReleaseGuard({ serverGuidance, safetyGuided: options.safetyGuided });
    const routingMetadata = { path: request.path };

    const withheld = (reason: ModelRouterStreamWithheldReason, usage: ModelRouterStreamUsage): ModelRouterStreamResult => {
      const released = guard.releasedText;
      if (released.length === 0) throw new ModelRouterProviderError();
      return { kind: 'WITHHELD_TAIL', released, reason, routingMetadata, usage };
    };

    const onDelta = (content: string): void => {
      if (firstToken !== undefined && content.length > 0) {
        clearTimeout(firstToken);
        firstToken = undefined;
      }
      const before = guard.releasedText.length;
      const piece = guard.push(content);
      if (piece.length > 0) {
        const { expression, hints } = guard.releasedSpeech;
        options.onRelease(piece, {
          expression,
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
    } catch {
      controller.abort();
      return withheld('PROVIDER_FAILED', UNKNOWN_USAGE);
    } finally {
      clearTimeout(timer);
      if (firstToken !== undefined) clearTimeout(firstToken);
      options.signal?.removeEventListener('abort', abortOnExternal);
    }

    const usage = responseUsage(completion);
    if (completion.status !== 'completed') return withheld('TRUNCATED', usage);
    let outcome: IncrementalReleaseOutcome;
    try {
      outcome = guard.end();
    } catch {
      return withheld('PROVIDER_FAILED', usage);
    }
    switch (outcome.kind) {
      case 'COMPLETE':
        return { kind: 'COMPLETE', text: outcome.text, tail: outcome.tail, expression: outcome.expression, hints: outcome.hints, routingMetadata, usage };
      case 'WITHHELD_TAIL':
        return { kind: 'WITHHELD_TAIL', released: outcome.released, reason: outcome.reason, routingMetadata, usage };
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

/** AI-COST-01: a usage the provider did not report is unknown, never zero. */
function responseUsage(response: Pick<OpenAIResponseShape, 'usage'> | OpenAIStreamedResponse): ModelRouterStreamUsage {
  const usage = (response as { usage?: { input_tokens?: unknown; output_tokens?: unknown } | null }).usage;
  const count = (value: unknown): number | null => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null);
  return { inputTokens: count(usage?.input_tokens), outputTokens: count(usage?.output_tokens) };
}
