// T-03B3 - the lazy Thread Continuity provider binding seam, mirroring the
// T-03B1b2 focus binding and the T-03B2b3 Thread binding - and stricter.
//
// The real brain adapter is constructed on the FIRST ACTUAL CALL - never at
// module import, never at API bootstrap, never at service construction, never
// for a complete replay, an invalid exchange, a partial / legacy exchange, a
// same-Session already-bound focus, a CU with no independent focus or a
// zero-CU exchange. The binding itself reads only the provider IDENTITY
// (name + model), so recording capture provenance never needs
// DEEPSEEK_API_KEY. Starting the application, or running any unrelated test,
// never requires the key. Tests inject a deterministic fake through the same
// seam, and CI makes no live provider request.

import { loadThreadContinuityBrainConfig, loadThreadContinuityProviderIdentity } from './thread-continuity-provider.config';
import type {
  ThreadContinuityProvider,
  ThreadContinuityResolutionProposal,
  ThreadContinuityResolutionRequest,
  ThreadContinuityScreeningProposal,
  ThreadContinuityScreeningRequest,
} from './thread-continuity-provider.types';
import { BrainThreadContinuityProvider } from './brain-thread-continuity.provider';
import type { AiProviderCallAccounting } from '../ai-usage/ai-provider-call-accounting';
import { createStructuredBrain } from '../model-router/structured-brain.factory';
import { withRetryReplay } from '../model-router/retry-replay-brain-client';

/** The Thread-continuity binding actually used for one exchange. */
export interface ThreadContinuityBinding {
  readonly provider: ThreadContinuityProvider;
  readonly providerName: string;
  readonly providerModel: string;
}

export type ThreadContinuityBindingFactory = () => ThreadContinuityBinding;

/**
 * The production factory. Calling the returned function reads the provider
 * identity only; the adapter (and the credential) is constructed on the first
 * real screening or resolution call.
 */
export function brainThreadContinuityBinding(
  environment: NodeJS.ProcessEnv,
  // AI-COST-01: the composition root passes the provider-call accounting; the adapter's client is built through the ONE
  // structured-brain factory (CROSS-TOPIC-KNOWLEDGE-LINKS-01), so no composition of this binding can reach a brain
  // unaccounted or through a provider that was not selected.
  accounting: AiProviderCallAccounting,
): ThreadContinuityBindingFactory {
  return () => {
    const identity = loadThreadContinuityProviderIdentity(environment);
    let adapter: BrainThreadContinuityProvider | undefined;
    const real = (): BrainThreadContinuityProvider => {
      if (adapter === undefined) {
        const config = loadThreadContinuityBrainConfig(environment);
        adapter = new BrainThreadContinuityProvider(config, withRetryReplay('THREAD_CONTINUITY', createStructuredBrain('THREAD_CONTINUITY', config, 'THREAD_CONTINUITY', accounting)));
      }
      return adapter;
    };
    return {
      provider: {
        screen: async (request: ThreadContinuityScreeningRequest): Promise<ThreadContinuityScreeningProposal> => real().screen(request),
        resolve: async (request: ThreadContinuityResolutionRequest): Promise<ThreadContinuityResolutionProposal> => real().resolve(request),
      },
      providerName: identity.provider,
      providerModel: identity.model,
    };
  };
}
