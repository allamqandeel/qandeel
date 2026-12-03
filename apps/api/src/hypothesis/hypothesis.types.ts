export const HYPOTHESIS_TYPES = ['CAUSAL', 'BEHAVIORAL', 'MOTIVATIONAL', 'SITUATIONAL', 'RELATIONAL', 'DECISION', 'PREDICTIVE', 'INTERPRETIVE', 'STRATEGIC'] as const;
export type HypothesisType = (typeof HYPOTHESIS_TYPES)[number];
export const HYPOTHESIS_DOMAINS = ['GENERAL', 'RELATIONSHIP', 'WORK', 'DECISION', 'GOAL', 'INTERACTION'] as const;
export type HypothesisDomain = (typeof HYPOTHESIS_DOMAINS)[number];
export const HYPOTHESIS_ORIGINS = ['SYSTEM_GENERATED', 'HUMAN_REVIEWED', 'USER_PROPOSED', 'ADMIN_CONTROLLED'] as const;
export type HypothesisOrigin = (typeof HYPOTHESIS_ORIGINS)[number];
export const HYPOTHESIS_STATUSES = ['CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REJECTED', 'RETIRED', 'REOPENED'] as const;
export type HypothesisStatus = (typeof HYPOTHESIS_STATUSES)[number];
export const MAX_ACTIVE_HYPOTHESES = 32;
export const MAX_EVIDENCE_LINKS_PER_ROLE = 32;
export const MAX_COMPETING_HYPOTHESES = 16;
export const MAX_ASSUMPTIONS = 8;
export const MAX_DISCONFIRMING_CONDITIONS = 8;
export const MAX_STATEMENT_LENGTH = 2000;
export const MAX_SCOPE_LENGTH = 500;
export const MAX_STRUCTURED_TEXT_LENGTH = 500;

export interface HypothesisRecord {
  id: string; user_id: string; statement: string; type: HypothesisType; domain: HypothesisDomain;
  scope: string; origin: HypothesisOrigin; status: HypothesisStatus; version: number;
  supporting_evidence_ids: string[]; contradicting_evidence_ids: string[];
  competing_hypothesis_ids: string[]; assumptions: string[]; disconfirming_conditions: string[];
  created_at: string; updated_at: string;
}
/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (D-CTKL-04, migration 0213): the caller's Readings for ONE turn of one of their
 * conversations - the most recently revised ones and the ones in the turn's context - each with how it was selected, its
 * topic's present name and its conversation's day. The record's own columns are the repository's, unchanged.
 */
export const MAX_READING_CONTEXT_RECENT = 32;
export const MAX_READING_CONTEXT_RELATED = 16;
export const MAX_READING_CONTEXT_CANDIDATES = MAX_READING_CONTEXT_RECENT + MAX_READING_CONTEXT_RELATED;
export type HypothesisReadingSelection = 'RECENT' | 'TOPIC_CONTINUITY' | 'EVIDENCE_TERMS' | 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS';
export interface HypothesisReadingContextRow extends HypothesisRecord {
  selection: HypothesisReadingSelection;
  topic_thread_id: string | null;
  topic_name: string | null;
  /** The day (YYYY-MM-DD) the conversation this Reading belongs to began; null when it belongs to none. */
  conversation_started_on: string | null;
}
export interface CreateHypothesisInput {
  statement: string; type: HypothesisType; domain: HypothesisDomain; scope: string; origin: HypothesisOrigin;
  assumptions?: string[]; disconfirmingConditions?: string[];
}
export interface HypothesisView extends HypothesisRecord {
  currentlyEligibleSupportingEvidenceIds: string[];
  currentlyEligibleContradictingEvidenceIds: string[];
}
export type EvidenceRole = 'SUPPORTING' | 'CONTRADICTING';
