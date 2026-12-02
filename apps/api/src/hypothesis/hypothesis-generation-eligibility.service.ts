import { Injectable } from '@nestjs/common';
import type { SafetyDisposition } from '../conversation/safety-response-gate.types';
import { EvidenceService, MAX_ELIGIBLE_EVIDENCE } from '../memory/evidence.service';
import type {
  HypothesisGenerationEligibilityAssessment,
  HypothesisGenerationEligibilityResult,
} from './hypothesis-generation-eligibility.types';
import { MAX_HYPOTHESIS_TRIGGER_INPUT_CHARS } from './hypothesis-generation-trigger-classification.types';

/**
 * INTEL-RECOVERY-01 (P9): eligibility is structural only - Safety, a bounded message, and Evidence to ground in. Whether
 * the message invites understanding is no longer decided here by keyword patterns (they silently refused Egyptian Arabic
 * and every phrasing they did not list); it is the Intent model's judgement, which may answer "no reflective intent".
 */
@Injectable()
export class HypothesisGenerationEligibilityService {
  constructor(private readonly evidence: EvidenceService) {}

  async evaluate(
    userId: string,
    accessToken: string,
    text: string,
    safetyDisposition: SafetyDisposition,
  ): Promise<HypothesisGenerationEligibilityResult> {
    return (await this.evaluateWithContext(userId, accessToken, text, safetyDisposition)).eligibility;
  }

  async evaluateWithContext(
    userId: string,
    accessToken: string,
    text: string,
    safetyDisposition: SafetyDisposition,
  ): Promise<HypothesisGenerationEligibilityAssessment> {
    if (safetyDisposition !== 'ALLOW') {
      return { eligibility: { status: 'NOT_ELIGIBLE', reason: 'SAFETY_INELIGIBLE' } };
    }

    try {
      const evidence = await this.evidence.listEligibleForUser(userId, accessToken);
      if (!this.isBoundedEvidenceProjection(evidence)) {
        return { eligibility: { status: 'NOT_ELIGIBLE', reason: 'EVALUATION_FAILED' } };
      }

      const bounded = hypothesisInputBounded(text);
      if (bounded !== null) return { eligibility: { status: 'NOT_ELIGIBLE', reason: bounded } };
      if (evidence.length === 0) {
        return { eligibility: { status: 'NOT_ELIGIBLE', reason: 'NO_ELIGIBLE_EVIDENCE' } };
      }
      return {
        eligibility: { status: 'ELIGIBLE', reason: 'TRIGGER_AND_EVIDENCE_AVAILABLE' },
        triggerClassification: { classification: 'TRIGGER', reason: 'MODEL_JUDGED' },
        eligibleEvidence: evidence,
      };
    } catch {
      return { eligibility: { status: 'NOT_ELIGIBLE', reason: 'EVALUATION_FAILED' } };
    }
  }

  private isBoundedEvidenceProjection(value: unknown): value is ReadonlyArray<{ evidenceId: string }> {
    if (!Array.isArray(value) || value.length > MAX_ELIGIBLE_EVIDENCE) return false;
    const ids = value.map((item) => item?.evidenceId);
    return ids.every((id) => typeof id === 'string' && id.startsWith('memory:') && id.length > 7) &&
      new Set(ids).size === ids.length;
  }
}

/** INTEL-RECOVERY-01: the only text checks left - structural bounds, never meaning. Null when the text may be judged. */
export function hypothesisInputBounded(text: unknown): 'NO_TRIGGER' | 'INPUT_BOUND_EXCEEDED' | null {
  if (typeof text !== 'string') return 'NO_TRIGGER';
  if (text.length > MAX_HYPOTHESIS_TRIGGER_INPUT_CHARS * 2) return 'INPUT_BOUND_EXCEEDED';
  const normalized = text.normalize('NFKC').trim();
  if (normalized.length === 0) return 'NO_TRIGGER';
  return [...normalized].length > MAX_HYPOTHESIS_TRIGGER_INPUT_CHARS ? 'INPUT_BOUND_EXCEEDED' : null;
}
