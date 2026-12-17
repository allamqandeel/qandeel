import type { EvidenceKind } from '../memory/evidence.types';
import type { HypothesisDomain } from './hypothesis.types';
import type { HypothesisTriggerReason } from './hypothesis-generation-trigger-classification.types';

export const HYPOTHESIS_INTENT_EXTRACTION_PROVIDER = Symbol('HYPOTHESIS_INTENT_EXTRACTION_PROVIDER');
export const HYPOTHESIS_INTENT_EXTRACTION_SCHEMA_VERSION = 1 as const;
export const MAX_EXTRACTION_EVIDENCE_UNIVERSE = 64;
export const MAX_EXTRACTION_EVIDENCE_TEXT_CHARS = 1_000;
export const MAX_EXTRACTION_TOTAL_EVIDENCE_TEXT_CHARS = 16_000;

export interface HypothesisIntentExtractionProviderRequest {
  currentUserText: string;
  triggerReason: HypothesisTriggerReason;
  allowedDomains: ReadonlyArray<HypothesisDomain>;
  eligibleEvidence: ReadonlyArray<{
    evidenceId: string;
    evidenceKind: EvidenceKind;
    statement: string;
    /** S8B-03 (E5): present on a MACHINE_ASR item only, with its typed confirmation. */
    source?: 'MACHINE_ASR';
    confirmedByTyping?: boolean;
  }>;
  maxSelectedEvidence: number;
  schemaVersion: typeof HYPOTHESIS_INTENT_EXTRACTION_SCHEMA_VERSION;
}

export interface HypothesisIntentExtractionProviderIntent {
  problemText: string;
  domain: HypothesisDomain;
  selectedEvidenceIds: string[];
}
/**
 * INTEL-RECOVERY-01 (P9): the model may answer that the message does not invite understanding. Eligibility no longer
 * pre-judges that with keyword patterns, so this answer is how an ordinary message produces no Hypothesis work.
 */
export interface HypothesisIntentExtractionProviderNoIntent {
  readonly reflectiveIntent: false;
}
export type HypothesisIntentExtractionProviderOutput = HypothesisIntentExtractionProviderIntent | HypothesisIntentExtractionProviderNoIntent;

export interface HypothesisIntentExtractionProvider {
  extract(
    request: HypothesisIntentExtractionProviderRequest,
  ): Promise<HypothesisIntentExtractionProviderOutput>;
}

export type HypothesisIntentExtractionProviderErrorCode =
  | 'UNAVAILABLE'
  | 'TIMEOUT'
  | 'INVALID_STRUCTURED_OUTPUT'
  | 'PROVIDER_ERROR'
  // ISR-01 G2 Closure (decisions §3): refused BEFORE any request - the consent in force does not name the provider.
  | 'PROVIDER_NOT_COVERED';

export class HypothesisIntentExtractionProviderError extends Error {
  constructor(readonly code: HypothesisIntentExtractionProviderErrorCode) {
    super('Hypothesis intent extraction provider failed.');
    this.name = 'HypothesisIntentExtractionProviderError';
  }
}
