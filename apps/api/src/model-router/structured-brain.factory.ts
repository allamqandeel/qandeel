import type { AiFeatureFamily } from '../ai-usage/ai-usage.types';
import type { AiProviderCallAccounting } from '../ai-usage/ai-provider-call-accounting';
import { accountedDeepSeekChatCompletionsClient, accountedOpenAIResponsesClient } from '../ai-usage/accounted-provider-clients';
import type { BrainRole, BrainRoleConfig } from './brain-provider';
import { createDeepSeekClient } from './providers/deepseek/deepseek-client';
import { deepSeekStructuredBrain } from './providers/deepseek/deepseek-structured-brain';
import { createOpenAIClient, OPENAI_LUNA_MODEL, openAIStructuredBrain } from './providers/openai/openai-client';
import type { StructuredBrainClient } from './structured-brain-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the ONE composition of a structured brain client. Every composition root
// builds its adapter's client here, so the accounting boundary (AI-COST-01) wraps the provider's RAW transport under the
// selected provider's own usage normalizer, and no adapter can reach a provider unaccounted or through a provider that was
// not selected. One raw client per composition; the raw client itself is never handed to an adapter.

export function createStructuredBrain(
  role: BrainRole,
  config: BrainRoleConfig,
  featureFamily: AiFeatureFamily,
  accounting: AiProviderCallAccounting,
): StructuredBrainClient {
  switch (config.provider) {
    case 'OPENAI':
      return openAIStructuredBrain(
        accountedOpenAIResponsesClient(createOpenAIClient(config), featureFamily, accounting),
        { model: OPENAI_LUNA_MODEL, reasoningEffort: config.reasoningEffort, schemaName: role.toLowerCase() },
      );
    case 'DEEPSEEK':
      return deepSeekStructuredBrain(accountedDeepSeekChatCompletionsClient(createDeepSeekClient(config), featureFamily, accounting));
    default: {
      const never: never = config.provider;
      throw new Error(`Unknown brain provider ${String(never)}.`);
    }
  }
}
