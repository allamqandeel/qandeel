// T-03B1b2 - the lazy focus-provider binding seam, mirroring T-03A2's
// segmentation seam.
//
// The real brain adapter is constructed on FIRST ACTUAL NEED inside one
// establishment run - never at module import, never at service construction,
// never for a complete replay, an invalid exchange or partial/legacy semantic
// history. Starting the application, or running any unrelated test, never
// requires DEEPSEEK_API_KEY. Tests inject a deterministic fake through the same
// seam, and CI makes no live provider request.

import { loadFocusResolutionBrainConfig } from './focus-resolution-provider.config';
import type { FocusResolutionProvider } from './focus-resolution-provider.types';
import { BrainFocusResolutionProvider } from './brain-focus-resolution.provider';
import type { AiProviderCallAccounting } from '../ai-usage/ai-provider-call-accounting';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { withRetryReplay } from '../model-router/retry-replay-brain-client';

/** The focus-resolution binding actually used for one exchange. */
export interface FocusResolutionBinding {
  readonly provider: FocusResolutionProvider;
  readonly providerName: string;
  readonly providerModel: string;
}

export type FocusResolutionBindingFactory = () => FocusResolutionBinding;

/**
 * The production factory. Calling the returned function - not creating it -
 * reads the environment and constructs the adapter.
 */
export function brainFocusResolutionBinding(
  environment: NodeJS.ProcessEnv,
  // AI-COST-01: the composition root passes the provider-call accounting; the adapter's client is built through the ONE
  // structured-brain factory (CROSS-TOPIC-KNOWLEDGE-LINKS-01), so no composition of this binding can reach a brain
  // unaccounted or through a provider that was not selected.
  accounting: AiProviderCallAccounting,
): FocusResolutionBindingFactory {
  return () => {
    const config = loadFocusResolutionBrainConfig(environment);
    return {
      provider: new BrainFocusResolutionProvider(config, withRetryReplay('FOCUS_RESOLUTION', createStructuredBrain('FOCUS_RESOLUTION', config, 'FOCUS_RESOLUTION', accounting))),
      providerName: config.provider,
      providerModel: config.model,
    };
  };
}
