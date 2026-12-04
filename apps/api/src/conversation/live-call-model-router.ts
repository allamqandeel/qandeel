import { productionAiProviderCallAccounting } from '../ai-usage/production-ai-provider-call-accounting';
import { liveCallFetch } from '../http-transport/live-call-keep-alive-fetch';
import type { ModelRouter } from '../model-router/model-router.types';
import { replyRouterFor } from '../model-router/reply-router.factory';
import type { TelemetryService } from '../observability/telemetry.service';
import { deferredLiveCallRouter } from './live-call-reply.service';

/**
 * S8B-05 CP2 (contract §5, L1): the live call's production REALTIME router — the selected brain's own live-call router
 * (CROSS-TOPIC-KNOWLEDGE-LINKS-01, 2026-12-04: OPENAI, GPT-6 Luna without reasoning, or DEEPSEEK Flash without thinking;
 * first token 2 000 ms, 5 000 ms, 160 output tokens) over the call's keep-alive transport, every attempt through the one
 * AI-COST-01 boundary. Selected at its first generation, like the text reply's: composing it reads nothing.
 */
export function productionLiveCallRouter(telemetry: TelemetryService): ModelRouter {
  return deferredLiveCallRouter(() => {
    return replyRouterFor(process.env).forLiveCall(telemetry, productionAiProviderCallAccounting(), liveCallFetch());
  });
}
