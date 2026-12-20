// ISR-01 ARC 1 Stage 3 (WP3.1) - the lazy STEWARDSHIP provider binding seam, mirroring `consolidation-binding.ts`.
//
// The real brain adapter is constructed on FIRST ACTUAL NEED - the first signal that is asked - never at module import
// and never at worker start. Starting the application, or running any unrelated test, never requires a provider key.
// Tests inject a deterministic fake through the same seam, and CI makes no live provider request.
import type { AiProviderCallAccounting } from '../../ai-usage/ai-provider-call-accounting';
import { createStructuredBrain } from '../../model-router/structured-brain.factory';
import { BrainStewardshipProvider } from './brain-stewardship.provider';
import { loadStewardshipBrainConfig } from './stewardship-provider.config';
import type { StewardshipProvider } from './stewardship.types';

/** The stewardship binding actually used for one run. */
export interface StewardshipBinding {
  readonly provider: StewardshipProvider;
  readonly providerName: string;
  readonly providerModel: string;
  readonly promptVersion: string;
  readonly reasoningEffort: string;
}

export type StewardshipBindingFactory = () => StewardshipBinding;

/**
 * The production factory. Calling the returned function - not creating it - reads the environment and constructs the
 * adapter. The client is built through the ONE structured-brain factory under role `STEWARDSHIP`, so no composition of
 * this binding reaches a brain unaccounted, without the cognitive-analysis consent gate, or through a provider that was
 * not selected. No retry-replay wrapper: a signal is one call, and a failure is recorded as owed (0241), never retried here.
 *
 * Its ledger family is CONSOLIDATION: the cost ledger's family CHECK (0270, mirrored by `AI_FEATURE_FAMILIES`) has no
 * STEWARDSHIP family and a migration is not this lane's (docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_STEWARDSHIP_DB_READS_v1.md, item 4). Stewardship's calls are told
 * apart from consolidation's by the decision records' prompt version (`isr-01-stewardship-v2`) and the role.
 */
export function brainStewardshipBinding(environment: NodeJS.ProcessEnv, accounting: AiProviderCallAccounting): StewardshipBindingFactory {
  return () => {
    const config = loadStewardshipBrainConfig(environment);
    return {
      provider: new BrainStewardshipProvider(config, createStructuredBrain('STEWARDSHIP', config, 'CONSOLIDATION', accounting)),
      providerName: config.provider,
      providerModel: config.model,
      promptVersion: config.promptVersion,
      reasoningEffort: config.reasoningEffort,
    };
  };
}
