import type { ConfidenceMissingInformationCode } from './confidence.types';
import type { HypothesisDomain, HypothesisOrigin, HypothesisReadingDoor, HypothesisReadingSelection, HypothesisStatus, HypothesisType } from './hypothesis.types';

export const HYPOTHESIS_REASONING_CONTEXT_CONTRACT_VERSION = 1 as const;
export const MAX_MODEL_HYPOTHESES = 8;
export const MAX_HYPOTHESIS_CONTEXT_STRING_CHARS = 24_000;

export interface HypothesisReasoningItem {
  statement: string;
  type: HypothesisType;
  domain: HypothesisDomain;
  scope: string;
  origin: HypothesisOrigin;
  status: HypothesisStatus;
  hypothesisVersion: number;
  currentlyEligibleSupportingEvidenceCount: number;
  currentlyEligibleContradictingEvidenceCount: number;
  assumptions: readonly string[];
  disconfirmingConditions: readonly string[];
  confidence: {
    state: 'EXACT_CURRENT_VERSION_EVALUATED'; targetVersion: number; numericScore: null;
    confidenceBand: null; calibrationState: 'UNCALIBRATED'; stability: 'UNASSESSED';
    missingInformationCodes: readonly ConfidenceMissingInformationCode[]; policyVersion: string;
  } | { state: 'NOT_EVALUATED_FOR_CURRENT_VERSION'; targetVersion: number };
  /** W3-MEGA-U U2: present only on the ONE item the reader chose, from QANDEEL Understanding, to talk about. */
  userDiscussion?: 'OPENED_FROM_UNDERSTANDING';
  /** W3-MEGA-U U3 (PG-01): present only on an item the reader explicitly disagreed with — Contested / Under Review. */
  userContest?: 'UNDER_REVIEW';
  /**
   * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (D-CTKL-04, migration 0213) - present only on a grounded context (one built for a turn
   * of a conversation): the day QANDEEL first formed this Reading and the day it last revised it (never the day of
   * anything the Reading is about), the present name of the topic it is bound to, and the day the conversation it belongs
   * to began. Why the item is here at all is NOT sent to the model (D-CTKL-09): it is the result's `selection`.
   */
  formedOn?: string;
  lastRevisedOn?: string;
  topic?: string | null;
  fromConversationOn?: string | null;
}

/**
 * CTKL-01 (D-CTKL-09): retrieval provenance, kept OUT of the model-visible context - for every candidate of a grounded
 * context, why the database selected it (recent, the turn's topic continuity, the turn's own words) and whether it
 * reached the model. Read by retrieval tests, the context-selection diagnostics and the limited real-provider
 * evaluation; never serialized into a provider request.
 */
export interface HypothesisReasoningSelectionDiagnostic {
  readonly hypothesisId: string;
  readonly selectedBy: HypothesisReadingSelection;
  readonly included: boolean;
  /** CTKL-01 (0214): every door the Reading came through, and its 1-based place in the fused order. */
  readonly retrievedBy: readonly HypothesisReadingDoor[];
  readonly fusedRank: number;
}

/** CTKL-01 (0214): whether the meaning door was asked this turn - OFF (no embedder), NO_QUERY, QUERIED or DEGRADED. */
export type HypothesisMeaningDoorState = 'OFF' | 'NO_QUERY' | 'QUERIED' | 'DEGRADED';

/** CTKL-01: the turn a grounded context is built for - the conversation it belongs to and the words just said. */
export interface HypothesisReasoningTurn { readonly sessionId: string; readonly content: string }

export interface HypothesisReasoningContext {
  contractVersion: 1;
  source: 'QANDEEL_HYPOTHESIS_REASONING_CONTEXT';
  coverageState: 'AVAILABLE';
  candidateHypothesisCount: number;
  includedHypothesisCount: number;
  truncated: boolean;
  hypotheses: readonly HypothesisReasoningItem[];
  /** CTKL-01: on a grounded context, the day it was built (the one day to reason from) and the clock it is read in. */
  today?: string;
  timeZone?: 'UTC';
}

export type HypothesisReasoningContextResult =
  | { coverageState: 'EMPTY'; candidateHypothesisCount: 0 }
  /** `selection` (CTKL-01, D-CTKL-09): present only on a grounded context; the orchestrators hand the model `context` alone. */
  | { coverageState: 'AVAILABLE'; context: HypothesisReasoningContext; selection?: readonly HypothesisReasoningSelectionDiagnostic[]; meaningDoor?: HypothesisMeaningDoorState };

export class HypothesisReasoningInvariantError extends Error {
  constructor() { super('HYPOTHESIS_REASONING_CONTEXT_INVARIANT'); this.name = 'HypothesisReasoningInvariantError'; }
}
