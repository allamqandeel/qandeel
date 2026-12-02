import type { EvidenceItem } from '../memory/evidence.types';
import type { HypothesisGenerationTriggerClassification } from './hypothesis-generation-trigger-classification.types';

export const HYPOTHESIS_GENERATION_ELIGIBILITY_REASONS = [
  'TRIGGER_AND_EVIDENCE_AVAILABLE',
  'NO_TRIGGER',
  'AMBIGUOUS_TRIGGER',
  'SAFETY_INELIGIBLE',
  'NO_ELIGIBLE_EVIDENCE',
  'REPLAY_OR_DUPLICATE',
  'EVALUATION_FAILED',
  // INTEL-RECOVERY-01: the message is longer than the Intent input bound (structural, never meaning).
  'INPUT_BOUND_EXCEEDED',
] as const;

export type HypothesisGenerationEligibilityReason =
  (typeof HYPOTHESIS_GENERATION_ELIGIBILITY_REASONS)[number];

export type HypothesisGenerationEligibilityResult =
  | { status: 'ELIGIBLE'; reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' }
  | {
      status: 'NOT_ELIGIBLE';
      reason: Exclude<
        HypothesisGenerationEligibilityReason,
        'TRIGGER_AND_EVIDENCE_AVAILABLE'
      >;
    };

export type HypothesisGenerationEligibilityAssessment =
  | { eligibility: Exclude<HypothesisGenerationEligibilityResult, { status: 'ELIGIBLE' }> }
  | {
      eligibility: Extract<HypothesisGenerationEligibilityResult, { status: 'ELIGIBLE' }>;
      triggerClassification: Extract<HypothesisGenerationTriggerClassification, { classification: 'TRIGGER' }>;
      eligibleEvidence: ReadonlyArray<EvidenceItem>;
    };
