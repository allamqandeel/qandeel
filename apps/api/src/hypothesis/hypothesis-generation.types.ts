import type { EvidenceItem } from '../memory/evidence.types';
import type { HimHypothesisGenerationContext } from './him-hypothesis-generation-context';
import type { AuthorizedSubjectGroundingCandidate, SubjectGroundingRejectionReason } from './hypothesis-subject-grounding.types';
import type { ReadingRelationshipRejectionReason } from './hypothesis-reading-relationship.types';
import type { HypothesisDomain, HypothesisRecord, HypothesisType } from './hypothesis.types';

export const MAX_GENERATED_HYPOTHESIS_CANDIDATES = 5;
export const MAX_GENERATION_EVIDENCE_ITEMS = 32;

export interface HypothesisGenerationInput {
  problem: string;
  domain: HypothesisDomain;
  scope: string;
  evidenceIds: string[];
}

/** Server-created, user-scoped input. Generators must not receive broader runtime context. */
export interface HypothesisGenerationRequest {
  userId: string;
  problem: string;
  domain: HypothesisDomain;
  scope: string;
  eligibleEvidence: ReadonlyArray<EvidenceItem>;
  existingActiveHypotheses: ReadonlyArray<HypothesisRecord>;
  maxCandidateCount: number;
  /**
   * HIM Runtime Consumption v1: minimized advisory HIM structured state.
   * Optional ONLY to preserve frozen callers/tests that do not yet supply HIM;
   * the production background generation path supplies it for every fresh
   * Candidate Generator call. It is input context only - never Evidence, never
   * part of the proposal/output schema, never persisted.
   */
  himContext?: HimHypothesisGenerationContext;
  /**
   * T-03C R2: the SERVER-built, durably stored subject-grounding universe of
   * this generation - the committed conversational focuses a candidate may be
   * grounded to, each as an opaque server-issued handle with its committed
   * wording. Optional ONLY to preserve frozen callers/tests; the production
   * background generation path supplies it for every fresh Candidate
   * Generator call. A provider never receives a focus, Thread or Session
   * identity and may return only handles from this list.
   */
  eligibleSubjectGroundings?: ReadonlyArray<AuthorizedSubjectGroundingCandidate>;
  /**
   * CTKL-01 Step B (D-CTKL-10, Option R): the ids of the Readings in `existingActiveHypotheses` a candidate may relate to
   * - exactly the person's reliable current Readings the server shows the model, nothing more. The provider sees each as
   * `readingId` on the Reading it already sees, and may return only ids from this list. Optional ONLY to preserve frozen
   * callers/tests; the production background generation path supplies it whenever it shows a Reading at all.
   */
  relatableReadingIds?: ReadonlyArray<string>;
}

export interface HypothesisCandidateProposal {
  statement: string;
  type: HypothesisType;
  domain: HypothesisDomain;
  scope: string;
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
  assumptions: string[];
  disconfirmingConditions: string[];
  /**
   * T-03C R2: the proposal's subject grounding - a subset of the handles in
   * `eligibleSubjectGroundings` naming the focus(es) the hypothesis is
   * substantively about. Absent or empty means the candidate grounds nothing
   * (and therefore never appears in a Thread). Any handle outside the
   * supplied universe, any duplicate and any malformed list REJECTS the
   * candidate; the server never repairs, reparses or infers a grounding.
   */
  subjectGroundingHandles?: string[];
  /**
   * CTKL-01 Step B (D-CTKL-10): the Readings this proposal bears on - a subset of `relatableReadingIds`. Absent or empty
   * means it relates to nothing. Any id outside the offered Readings, any duplicate and any malformed list REJECTS the
   * candidate; the server never repairs or infers a relation.
   */
  relatedReadingIds?: string[];
  /** CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214): retrieval aid written in the same call; the server keeps only lawful keys. */
  retrievalKeys?: string[];
}

export interface HypothesisCandidateGenerator {
  generate(request: HypothesisGenerationRequest): Promise<ReadonlyArray<HypothesisCandidateProposal>>;
}

export type HypothesisCandidateRejectionReason =
  | 'INVALID_CANDIDATE'
  | 'CANDIDATE_LIMIT_EXCEEDED'
  | 'DUPLICATE_IN_BATCH'
  | 'DUPLICATE_ACTIVE_HYPOTHESIS'
  | 'EVIDENCE_OUTSIDE_REQUEST'
  | 'EVIDENCE_ROLE_CONFLICT'
  /** MEM-AR-01C CC-H1: the candidate cites no eligible supporting Evidence. */
  | 'NO_SUPPORTING_EVIDENCE'
  /** ISR-01 B-4: the candidate names a sensitive matter its supporting Evidence (the person's own words) does not state. */
  | 'SENSITIVE_INFERENCE_NOT_STATED'
  | SubjectGroundingRejectionReason
  | ReadingRelationshipRejectionReason;

export interface HypothesisGenerationResult {
  accepted: HypothesisRecord[];
  rejected: Array<{ candidateIndex: number; reason: HypothesisCandidateRejectionReason }>;
}
