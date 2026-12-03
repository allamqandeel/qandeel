import type { ConfidenceMissingInformationCode } from './confidence.types';
import type { HypothesisDomain, HypothesisOrigin, HypothesisReadingSelection, HypothesisStatus, HypothesisType } from './hypothesis.types';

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
   * anything the Reading is about), the present name of the topic it is bound to, the day the conversation it belongs to
   * began, and why it is in this context at all (recent, the turn's topic continuity, the turn's own words).
   */
  formedOn?: string;
  lastRevisedOn?: string;
  topic?: string | null;
  fromConversationOn?: string | null;
  selectedBy?: HypothesisReadingSelection;
}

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
  | { coverageState: 'AVAILABLE'; context: HypothesisReasoningContext };

export class HypothesisReasoningInvariantError extends Error {
  constructor() { super('HYPOTHESIS_REASONING_CONTEXT_INVARIANT'); this.name = 'HypothesisReasoningInvariantError'; }
}
