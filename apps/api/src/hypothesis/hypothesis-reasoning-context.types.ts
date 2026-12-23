import type { ConfidenceMissingInformationCode } from './confidence.types';
import type { HypothesisDomain, HypothesisOrigin, HypothesisStatus, HypothesisType } from './hypothesis.types';

// The rendered shape of the Hypothesis section of composeServerGuidance (Shared World and Public World requests, model-router).
// The Personal reply no longer builds one: what it knows is supplied by PersonalReplyKnowledgeService (ISR-01 Stage 5, CA-S5-07).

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
  /** W3-MEGA-U U2: present only on the ONE item the reader chose, from ANDEEL Understanding, to talk about. */
  userDiscussion?: 'OPENED_FROM_UNDERSTANDING';
  /** W3-MEGA-U U3 (PG-01): present only on an item the reader explicitly disagreed with — Contested / Under Review. */
  userContest?: 'UNDER_REVIEW';
  /**
   * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (D-CTKL-04, migration 0213) - present only on a grounded context (one built for a turn
   * of a conversation): the day ANDEEL first formed this Reading and the day it last revised it (never the day of
   * anything the Reading is about), the present name of the topic it is bound to, and the day the conversation it belongs
   * to began. Why the item is here at all is NOT sent to the model (D-CTKL-09).
   * D-CTKL-05: all three days are read in the context's `timeZone` (one clock): `formedOn` / `lastRevisedOn` from the
   * Reading's instants, `fromConversationOn` from its conversation's start instant (0218 v4).
   */
  formedOn?: string;
  lastRevisedOn?: string;
  topic?: string | null;
  fromConversationOn?: string | null;
}

export interface HypothesisReasoningContext {
  contractVersion: 1;
  source: 'ANDEEL_HYPOTHESIS_REASONING_CONTEXT';
  coverageState: 'AVAILABLE';
  candidateHypothesisCount: number;
  includedHypothesisCount: number;
  truncated: boolean;
  hypotheses: readonly HypothesisReasoningItem[];
  /**
   * CTKL-01: on a grounded context, the day it was built (the one day to reason from) and the clock it is read in.
   * D-CTKL-05: `today` is the person's local date - server time read in `timeZone`, which is the zone their phone sent when
   * it is a valid IANA zone, else 'UTC' (stated, never guessed). Each item's `formedOn` and `lastRevisedOn` are read on the
   * same clock; instants stay UTC in storage.
   */
  today?: string;
  timeZone?: string;
}
