// T-03B2b3 - the lazy Thread-provider binding seam, mirroring T-03B1b2's
// focus binding and T-03A2's segmentation seam.
//
// The real brain adapter is constructed on FIRST ACTUAL NEED inside one
// establishment run - never at module import, never at API bootstrap, never at
// service construction, never for a complete replay, an invalid exchange or a
// partial / legacy exchange, and never before it is semantically needed.
// Starting the application, or running any unrelated test, never requires
// DEEPSEEK_API_KEY. Tests inject a deterministic fake through the same seam,
// and CI makes no live provider request.
//
// No B2a semantic meaning is changed (S8A-03 changes the provider only).

import { loadThreadEstablishmentBrainConfig } from './thread-establishment-provider.config';
import type { ThreadEstablishmentProvider } from './thread-establishment-provider.types';
import { BrainThreadEstablishmentProvider } from './brain-thread-establishment.provider';
import type { AiProviderCallAccounting } from '../ai-usage/ai-provider-call-accounting';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { withRetryReplay } from '../model-router/retry-replay-brain-client';

/** The Thread-establishment binding actually used for one exchange. */
export interface ThreadEstablishmentBinding {
  readonly provider: ThreadEstablishmentProvider;
  readonly providerName: string;
  readonly providerModel: string;
}

export type ThreadEstablishmentBindingFactory = () => ThreadEstablishmentBinding;

/**
 * The production factory. Calling the returned function - not creating it -
 * reads the environment and constructs the adapter.
 */
export function brainThreadEstablishmentBinding(
  environment: NodeJS.ProcessEnv,
  // AI-COST-01: the composition root passes the provider-call accounting; the adapter's client is built through the ONE
  // structured-brain factory (CROSS-TOPIC-KNOWLEDGE-LINKS-01), so no composition of this binding can reach a brain
  // unaccounted or through a provider that was not selected.
  accounting: AiProviderCallAccounting,
): ThreadEstablishmentBindingFactory {
  return () => {
    const config = loadThreadEstablishmentBrainConfig(environment);
    return {
      provider: new BrainThreadEstablishmentProvider(config, withRetryReplay('THREAD_FORMATION', createStructuredBrain('THREAD_ESTABLISHMENT', config, 'THREAD_FORMATION', accounting))),
      providerName: config.provider,
      providerModel: config.model,
    };
  };
}
