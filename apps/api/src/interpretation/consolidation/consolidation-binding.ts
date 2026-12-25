// ISR-01 Stage 2 (WP2.2 / WP2.3, package D) - the lazy consolidation binding seam, mirroring `interpretation-binding.ts`.
//
// The real brain adapter is constructed on FIRST ACTUAL NEED - the first claimed call - never
// at module import and never at worker start. Starting the application, or running any unrelated test, never requires a
// provider key. Tests inject a deterministic fake through the same seam, and CI makes no live provider request.
import type { AiProviderCallAccounting } from '../../ai-usage/ai-provider-call-accounting';
import { createStructuredBrain } from '../../model-router/structured-brain.factory';
import { BrainConsolidationProvider } from './brain-consolidation.provider';
import { loadConsolidationBrainConfig } from './consolidation-provider.config';
import type { ConsolidationProvider } from './consolidation.types';

/** The binding actually used for the disagreements of one call. */
export interface ConsolidationBinding {
  readonly provider: ConsolidationProvider;
  readonly providerName: string;
  readonly providerModel: string;
  readonly promptVersion: string;
  readonly reasoningEffort: string;
  readonly maxOutputTokens: number;
}

export type ConsolidationBindingFactory = () => ConsolidationBinding;

/**
 * The production factory. Calling the returned function - not creating it - reads the environment and constructs the
 * adapter. The client is built through the ONE structured-brain factory (role and feature family `CONSOLIDATION`), so no
 * composition of this binding reaches a brain unaccounted, without the consent gate, or through a provider that was not
 * selected. No retry-replay wrapper: a work row is one call, and a failed row is asked again by the database's own
 * bounded attempts with the scope as it then stands.
 */
export function brainConsolidationBinding(environment: NodeJS.ProcessEnv, accounting: AiProviderCallAccounting): ConsolidationBindingFactory {
  return () => {
    const config = loadConsolidationBrainConfig(environment);
    return {
      provider: new BrainConsolidationProvider(config, createStructuredBrain('CONSOLIDATION', config, 'CONSOLIDATION', accounting)),
      providerName: config.provider,
      providerModel: config.model,
      promptVersion: config.promptVersion,
      reasoningEffort: config.reasoningEffort,
      maxOutputTokens: config.maxOutputTokens,
    };
  };
}
