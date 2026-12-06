import type { AiProviderCallAccounting } from '../ai-usage/ai-provider-call-accounting';
import type { TelemetryService } from '../observability/telemetry.service';
import { selectBrainProvider } from './brain-provider';
import type { ModelRouter } from './model-router.types';
import { DeepSeekModelRouter } from './providers/deepseek/deepseek-model-router';
import { OpenAIModelRouter } from './providers/openai/openai-model-router';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the ONE selection of the conversational reply's router. The three
// compositions (the application router, the Public QANDEEL reply, the live call) select the same way: `MODEL_PROVIDER`
// names OPENAI (GPT-6 Luna, the primary brain) or DEEPSEEK (retained); nothing else, no default, no fallback. Each
// router's own factory keeps its qualification gate and its accounting family.

export interface ReplyRouterFactories {
  fromEnvironment(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting): ModelRouter;
  forPublicQandeel(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting): ModelRouter;
  forLiveCall(telemetry: TelemetryService | undefined, accounting: AiProviderCallAccounting, fetchImpl: typeof fetch): ModelRouter;
}

export function replyRouterFor(environment: NodeJS.ProcessEnv): ReplyRouterFactories {
  switch (selectBrainProvider(environment)) {
    case 'OPENAI': return OpenAIModelRouter;
    case 'DEEPSEEK': return DeepSeekModelRouter;
  }
}
