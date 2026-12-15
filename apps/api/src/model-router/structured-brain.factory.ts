import type { AiFeatureFamily } from '../ai-usage/ai-usage.types';
import type { AiProviderCallAccounting } from '../ai-usage/ai-provider-call-accounting';
import { accountedDeepSeekChatCompletionsClient, accountedOpenAIResponsesClient } from '../ai-usage/accounted-provider-clients';
import { BRAIN_ROLES, type BrainRole, type BrainRoleConfig } from './brain-provider';
import { bindStructuredBrainToConsent, productionCognitiveProviderCoverage, type CognitiveProviderCoverage } from './cognitive-provider-binding';
import { createDeepSeekClient } from './providers/deepseek/deepseek-client';
import { deepSeekStructuredBrain } from './providers/deepseek/deepseek-structured-brain';
import { createOpenAIClient, OPENAI_LUNA_MODEL, openAIStructuredBrain } from './providers/openai/openai-client';
import type { StructuredBrainClient } from './structured-brain-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the ONE composition of a structured brain client. Every composition root
// builds its adapter's client here, so the accounting boundary (AI-COST-01) wraps the provider's RAW transport under the
// selected provider's own usage normalizer, and no adapter can reach a provider unaccounted or through a provider that was
// not selected. One raw client per composition; the raw client itself is never handed to an adapter.
//
// ISR-01 (B-3 / DEC-18, 2026-12-15): a COGNITIVE_ANALYSIS role (brain-provider.ts) is bound here to the provider the
// person's consent in force names: every attempt asks 0258 first and a provider it does not name is refused BEFORE the
// accounted transport is reached (no ledger row, no request). `coverage` is for tests; production asks the database.

export function createStructuredBrain(
  role: BrainRole,
  config: BrainRoleConfig,
  featureFamily: AiFeatureFamily,
  accounting: AiProviderCallAccounting,
  coverage?: CognitiveProviderCoverage,
): StructuredBrainClient {
  const client = composeStructuredBrain(role, config, featureFamily, accounting);
  if (BRAIN_ROLES[role].consent !== 'COGNITIVE_ANALYSIS') return client;
  return bindStructuredBrainToConsent(client, config.provider, () => coverage ?? productionCognitiveProviderCoverage());
}

function composeStructuredBrain(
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
