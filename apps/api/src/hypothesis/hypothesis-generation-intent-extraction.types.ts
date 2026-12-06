import type { EvidenceItem } from '../memory/evidence.types';
import type {
  AuthorizedHypothesisGenerationIntent,
  HypothesisGenerationIntentRejectionReason,
} from './hypothesis-generation-intent-authority.types';
import type { HypothesisTriggerReason } from './hypothesis-generation-trigger-classification.types';

// CTKL-01 Task 6 (PO-A1): PROVIDER_UNAVAILABLE and PROVIDER_TIMEOUT are retired - a transport failure is re-thrown as the
// provider's typed error (a recoverable interruption), never settled as NOT_AUTHORIZED.
export type HypothesisGenerationIntentExtractionFailureReason =
  | 'INVALID_PROVIDER_OUTPUT'
  | 'PROVIDER_FAILED'
  | 'AUTHORITY_REJECTED'
  // INTEL-RECOVERY-01 (P9): the Intent model judged that the message does not invite understanding.
  | 'NO_REFLECTIVE_INTENT';

export type HypothesisGenerationIntentExtractionResult =
  | { status: 'AUTHORIZED'; intent: AuthorizedHypothesisGenerationIntent }
  | {
      status: 'NOT_AUTHORIZED';
      reason: HypothesisGenerationIntentExtractionFailureReason;
      authorityReason?: HypothesisGenerationIntentRejectionReason;
    };

export interface HypothesisGenerationIntentExtractionInput {
  currentTurn: {
    id: string;
    sessionId: string;
    role: 'USER';
    status: 'COMPLETED';
    text: string;
  };
  eligibility: { status: 'ELIGIBLE'; reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' };
  triggerReason: HypothesisTriggerReason;
  eligibleEvidence: ReadonlyArray<EvidenceItem>;
}
