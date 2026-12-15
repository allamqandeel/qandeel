import type { ConfidenceMissingInformationCode } from './confidence.types';
import type { HypothesisDomain, HypothesisOrigin, HypothesisReadingDoor, HypothesisReadingSelection, HypothesisStatus, HypothesisType } from './hypothesis.types';
import type { ReadingContextRole } from './reading-context-budget';

export const HYPOTHESIS_REASONING_CONTEXT_CONTRACT_VERSION = 1 as const;
// CTKL-01 Adaptive Knowledge Context (0215; the Product Owner's directive of 2026-12-05, §3): the fixed eight-item and
// 24,000-character bounds are retired. How much reaches the model is the asking role's token budget
// (reading-context-budget.ts); the structural bound of a context is the read's own (MAX_READING_CONTEXT_CANDIDATES).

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
   * D-CTKL-05: all three days are read in the context's `timeZone` (one clock): `formedOn` / `lastRevisedOn` from the
   * Reading's instants, `fromConversationOn` from its conversation's start instant (0218 v4).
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
  /**
   * CTKL-01 (0227): present when the meaning door CONSIDERED this Reading - its rank among the person's nearest current
   * Readings, its margin (how many of the person's own standard deviations its similarity stands above their own centre for
   * this turn; null with fewer than two scored Readings or no spread) and whether the door OFFERED it on its own (its
   * evidence head, else the nearest alone). A considered Reading not offered is here only because another door brought it.
   */
  readonly meaning?: { readonly rank: number; readonly margin: number | null; readonly offered: boolean };
  /**
   * CTKL-01 (0215): what became of it - INCLUDED; BUDGET (the role's token budget was spent before it); REDUNDANT (the same
   * statement was already included); WITHHELD (QANDEEL may not rely on it: PG-02).
   */
  readonly outcome: HypothesisReadingOutcome;
}
export type HypothesisReadingOutcome = 'INCLUDED' | 'BUDGET' | 'REDUNDANT' | 'WITHHELD';

/** CTKL-01 (0215): the token budget a grounded context was built under, and what it spent - beside the context, never in it. */
export interface HypothesisReasoningBudget {
  readonly role: ReadingContextRole;
  /** The role's configured token budget (estimated tokens, QIR-004 Amendment A3). */
  readonly tokens: number;
  /** A3: what the role may spend on the rendered package, in estimated tokens: its budget, never more than the slice. */
  readonly limitTokens: number;
  /** A3: the package's upper-bound estimated tokens as built (fixed part + every included item) - the admission unit. */
  readonly usedTokens: number;
  /** The slice's byte RESOURCE ceiling (QIR-004 A3) - never the admission rule. */
  readonly limitBytes: number;
  /** The package's upper-bound bytes as built (fixed part + every included item). */
  readonly usedBytes: number;
  /** Doors whose rows reached the read's technical bound - more Readings were behind them (never silent). */
  readonly saturatedDoors: readonly HypothesisReadingDoor[];
}

/**
 * CTKL-01 (0214): whether the meaning door was asked this turn - OFF (no embedder), NO_QUERY, UNCALIBRATED (the operator gate
 * READING_MEANING_DOOR is closed: nothing embedded, the lexical path only), QUERIED or DEGRADED. Since 0227 the door has no k:
 * open, its breadth is the door bound and what it offers is its evidence head.
 */
export type HypothesisMeaningDoorState = 'OFF' | 'NO_QUERY' | 'UNCALIBRATED' | 'QUERIED' | 'DEGRADED'
  // ISR-01 G2 Closure §3: the query embedding was refused before sending (the cognitive-analysis consent does not cover it).
  | 'NOT_COVERED';

/** CTKL-01: the turn a grounded context is built for - the conversation it belongs to and the words just said. */
export interface HypothesisReasoningTurn {
  readonly sessionId: string;
  readonly content: string;
  /** CTKL-01 (0215): whose token budget the context is built under; the text reply's when absent. */
  readonly role?: ReadingContextRole;
  /**
   * CTKL-01 (D-CTKL-05): the person's IANA time zone as their phone sent it (the `X-Qandeel-Time-Zone` header of the turn's
   * request, or of the call's upgrade). Validated where it is used; absent or invalid, the context is read in UTC, stated.
   */
  readonly timeZone?: string;
}

export interface HypothesisReasoningContext {
  contractVersion: 1;
  source: 'QANDEEL_HYPOTHESIS_REASONING_CONTEXT';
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

export type HypothesisReasoningContextResult =
  | { coverageState: 'EMPTY'; candidateHypothesisCount: 0;
      /** ISR-01 G2 Closure §3: the reply's provider is not covered - no analysed knowledge is supplied (the foreground gate). */
      meaningDoor?: 'NOT_COVERED' }
  /** `selection` (CTKL-01, D-CTKL-09): present only on a grounded context; the orchestrators hand the model `context` alone. */
  | { coverageState: 'AVAILABLE'; context: HypothesisReasoningContext; selection?: readonly HypothesisReasoningSelectionDiagnostic[]; meaningDoor?: HypothesisMeaningDoorState; budget?: HypothesisReasoningBudget };

export class HypothesisReasoningInvariantError extends Error {
  constructor() { super('HYPOTHESIS_REASONING_CONTEXT_INVARIANT'); this.name = 'HypothesisReasoningInvariantError'; }
}
