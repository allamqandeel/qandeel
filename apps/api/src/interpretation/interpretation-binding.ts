// ISR-01 Stage 2 (WP2.1) - the lazy interpretation binding seam, mirroring the focus-resolution seam it replaces.
//
// The real brain adapter is constructed on FIRST ACTUAL NEED - never at module import, never at service construction, and
// never for a person whose INTERPRETATION responsibility is LEGACY or HELD (nothing asks for it then). Starting the
// application, or running any unrelated test, never requires a provider key. Tests inject a deterministic fake through the
// same seam, and CI makes no live provider request.
import type { AiProviderCallAccounting } from '../ai-usage/ai-provider-call-accounting';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { withRetryReplay } from '../model-router/retry-replay-brain-client';
import { BrainInterpretationProvider } from './brain-interpretation.provider';
import { loadInterpretationBrainConfig } from './interpretation-provider.config';
import type { InterpretationProvider } from './interpretation.types';

/** The interpretation binding actually used for one analysed item. */
export interface InterpretationBinding {
  readonly provider: InterpretationProvider;
  readonly providerName: string;
  readonly providerModel: string;
  readonly promptVersion: string;
  readonly reasoningEffort: string;
}

export type InterpretationBindingFactory = () => InterpretationBinding;

/**
 * The production factory. Calling the returned function - not creating it - reads the environment and constructs the
 * adapter. The client is built through the ONE structured-brain factory (role and feature family `INTERPRETATION`), so no
 * composition of this binding reaches a brain unaccounted, without the consent gate, or through a provider that was not
 * selected.
 */
export function brainInterpretationBinding(environment: NodeJS.ProcessEnv, accounting: AiProviderCallAccounting): InterpretationBindingFactory {
  return () => {
    const config = loadInterpretationBrainConfig(environment);
    return {
      provider: new BrainInterpretationProvider(config, withRetryReplay('INTERPRETATION', createStructuredBrain('INTERPRETATION', config, 'INTERPRETATION', accounting))),
      providerName: config.provider,
      providerModel: config.model,
      promptVersion: config.promptVersion,
      reasoningEffort: config.reasoningEffort,
    };
  };
}
