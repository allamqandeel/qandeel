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
/**
 * CTKL-01 Adaptive Knowledge Context (migration 0215; the Product Owner's directive of 2026-12-05, §3): the read v3 has six
 * doors - recent (revised since the person's previous conversation began), topic, evidence terms, Reading terms, meaning
 * (0218, v4: the k nearest, rank-only; 0227, v5: it CONSIDERS the nearest up to this same bound and OFFERS only its evidence
 * head, else the nearest - no k) and related (Option R, one hop) - each with its own technical bound of 64 rows (a transport
 * and latency bound, measured in the 0215 verifier; a door that fills it is reported saturated, never silent). The rows
 * are their union, so at most 6 x 64. How many reach the model is decided by the role's token budget, not by a count.
 */
export const MAX_READING_CONTEXT_DOOR = 64;
export const HYPOTHESIS_READING_DOORS = ['RECENT', 'TOPIC_CONTINUITY', 'EVIDENCE_TERMS', 'READING_TERMS', 'MEANING', 'RELATED'] as const;
export const MAX_READING_CONTEXT_CANDIDATES = HYPOTHESIS_READING_DOORS.length * MAX_READING_CONTEXT_DOOR;
export type HypothesisReadingSelection = 'RECENT' | 'TOPIC_CONTINUITY' | 'EVIDENCE_TERMS' | 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS' | 'READING_TERMS' | 'MEANING' | 'RELATED';
export type HypothesisReadingDoor = typeof HYPOTHESIS_READING_DOORS[number];
export interface HypothesisReadingContextRow extends HypothesisRecord {
  selection: HypothesisReadingSelection;
  topic_thread_id: string | null;
  topic_name: string | null;
  /** The instant the conversation this Reading belongs to began (0218 v4; read in the person's zone, D-CTKL-05); null when none. */
  conversation_started_at: string | null;
  recent_rank: number | null;
  topic_rank: number | null;
  evidence_terms_rank: number | null;
  reading_terms_rank: number | null;
  meaning_rank: number | null;
  related_rank: number | null;
  /**
   * CTKL-01 (0227, v5): on a row the meaning door CONSIDERED (meaning_rank set) - its margin over the person's own similarity
   * distribution for the turn (null with fewer than two scored Readings or no spread) and whether the door OFFERED it on its
   * own (margin >= sqrt(2 ln n), else the nearest alone), and meaning_scored - n, the person's current Readings the door
   * scored for the turn (when n exceeds the door bound, the door's breadth was saturated: reported, never silent). All three
   * null on a row without a meaning rank.
   */
  meaning_margin: number | null;
  meaning_offered: boolean | null;
  meaning_scored: number | null;
}
/**
 * ISR-01 WP1.7 (0251): one row of the reply's UNIFIED Reading context (get_my_unified_reading_context_v1) - the Reading, the
 * grounding columns v5 gives (its topic's present name, its conversation's start) and the unified search's explanation: its
 * place in the engine's own order (no fusion), the stages that matched (WORDS / MEANING / STRUCTURE / TIME), the word hits,
 * pgvector's cosine similarity and, when the meaning stage considered it, its rank, margin and whether it was offered.
 */
export interface UnifiedReadingContextRow extends HypothesisRecord {
  topic_thread_id: string | null;
  topic_name: string | null;
  conversation_started_at: string | null;
  retrieval_rank: number;
  retrieval_stages: string[];
  word_hits: number;
  similarity: number | null;
  meaning_rank: number | null;
  meaning_margin: number | null;
  meaning_offered: boolean | null;
  structure_match: boolean;
}
/** CTKL-01 (0214): the turn's embedding, of the one configuration the index holds; the meaning door opens only with it. */
export interface ReadingContextQuery {
  readonly embedding: readonly number[];
  readonly model: string;
  readonly dimensions: number;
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
