// The rendered shape of the Recommendation section of composeServerGuidance (Shared World and Public World requests). Nothing
// derives one for a Personal reply: Recommendation is retired there (ISR-01 Stage 5, CA-S5-03).

/** Canonical output order; calibration state is deliberately not an actionable code. */
export const RECOMMENDATION_ACTIONABLE_MISSING_INFORMATION_CODES = [
  'NO_ELIGIBLE_EVIDENCE',
  'UNVERIFIED_ASSUMPTIONS',
  'COMPETING_HYPOTHESES_UNASSESSED',
] as const;
export type RecommendationActionableMissingInformationCode =
  (typeof RECOMMENDATION_ACTIONABLE_MISSING_INFORMATION_CODES)[number];

export type RecommendationConfidenceCoverage = 'NONE' | 'PARTIAL' | 'FULL';

/**
 * Minimized structural decision-support constraints derived from the canonical
 * HypothesisReasoningContext. Coverage is not confidence strength; booleans are
 * structural presence only. No IDs, statements, counts, scores, or ranks.
 */
export interface RecommendationGroundingContext {
  readonly contractVersion: 1;
  readonly source: 'ANDEEL_HYPOTHESIS_REASONING_CONTEXT';
  readonly sourceContractVersion: 1;
  readonly currentVersionConfidenceCoverage: RecommendationConfidenceCoverage;
  readonly actionableMissingInformationCodes: readonly RecommendationActionableMissingInformationCode[];
  readonly unverifiedAssumptionsPresent: boolean;
  readonly contradictingEvidencePresent: boolean;
  readonly sourceTruncated: boolean;
}
