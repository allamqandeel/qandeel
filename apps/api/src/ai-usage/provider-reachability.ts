import type { AiProviderCallAccountingSignals } from './ai-provider-call-accounting';
import type { AiProvider } from './ai-usage.types';

// CTKL-01 TASK 6 OC-B (QAN-BL-INTEL-14) - "the provider answered", as process-local evidence.
//
// A call analysis item parked because its provider path was unreachable (0225: PROVIDER_UNREACHABLE / DEFERRED) waits for
// the provider to be reachable again. The event that actually says so is an answer of that provider. The accounting
// boundary (AI-COST-01) is the one place every production provider attempt passes through and settles from the
// provider's own terminal signal (F-5, 0217), so its SUCCEEDED settlement is the evidence - whoever's work it was: the
// person's own live reply, their post-response stages, another session's analysis. Nothing else is carried: a provider
// identity, never an account, a session, a turn, a model string or any content.
//
// Fail-soft in both directions: a listener that throws is ignored, and no listener at all changes nothing (the parked item
// keeps its own backoff). Listening changes no Product answer and no accounting row; it only lets a waiting probe run
// sooner, once per item (0225's recovery mark).

export type ProviderAnsweredListener = (provider: AiProvider) => void;

const listeners = new Set<ProviderAnsweredListener>();

/** Registers a listener for this process; returns its removal. */
export function onProviderAnswered(listener: ProviderAnsweredListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Told by the production accounting composition after a SUCCEEDED settlement. Synchronous, never throws. */
export function providerAnswered(provider: AiProvider): void {
  for (const listener of [...listeners]) {
    try {
      listener(provider);
    } catch {
      // A listener never fails the provider call it heard about.
    }
  }
}

/**
 * The production accounting composition's signals: the given telemetry, unchanged, and - after a SUCCEEDED settlement - the
 * provider's answer told to this process. A telemetry failure never hides the answer, and the answer never fails the
 * settlement (both are fail-soft).
 */
export function withProviderReachability(telemetry: AiProviderCallAccountingSignals): AiProviderCallAccountingSignals {
  return {
    recordAiProviderCallAccounting: (stage, outcome) => telemetry.recordAiProviderCallAccounting(stage, outcome),
    recordAiProviderCallSettlement: (provider, featureFamily, outcome, usage) => {
      try {
        telemetry.recordAiProviderCallSettlement(provider, featureFamily, outcome, usage);
      } finally {
        if (outcome === 'SUCCEEDED') providerAnswered(provider);
      }
    },
  };
}
