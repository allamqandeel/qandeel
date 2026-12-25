// ISR-01 (WP2.2 / WP2.3; one path since Stage 6A, WP6A.1) - the vocabulary of changes of topics made after the fact.
//
// Two things propose such changes, in this one shape: a REFLECTION (reflection/reflection-topics.ts), and the RECONCILIATION of what a call
// heard live with what it was read as afterwards. Both pass the same validator and the database's own writers. Nothing here is a criterion
// of understanding: what counts as support is the ownership rule the interpretation is held to (CA-06).
//
// The model is shown refs only (U#, T#, D#); every identity stays on the server.

import type { FocusTopicRelationKind } from '../../conversational-focus/conversational-focus.types';
import type { FocusResolutionProviderErrorCode } from '../../conversational-focus/focus-resolution-provider.types';
import type { EvidenceOwner } from '../interpretation.types';

export const CONSOLIDATION_SCHEMA_VERSION = 2 as const;
/**
 * v6 (Stage 3 candidate B, "Maximum Cognitive Freedom"): the objective and the options, without conservative defaults.
 * v7 (Stage 6A, A4): the disagreements of a call are judged together, each with its own decision; only the reconciliation asks.
 */
export const CONSOLIDATION_PROMPT_VERSION = 'isr-01-consolidation-v7';

/** FIX-03 / CA-05: what a reconciliation of a live reading against the durable one may conclude. */
export const RECONCILIATION_VERDICTS = Object.freeze(['DURABLE_STANDS', 'LIVE_ADOPTED', 'BOTH_REFINED', 'STILL_OPEN'] as const);
export type ReconciliationVerdict = (typeof RECONCILIATION_VERDICTS)[number];
/** The verdicts that write revisions; the other two write none (0271 `server_decide_reconciliation_v1`). */
export const REVISING_VERDICTS: readonly ReconciliationVerdict[] = Object.freeze(['LIVE_ADOPTED', 'BOTH_REFINED']);

export const CONSOLIDATION_SETTLE_OUTCOMES = Object.freeze(['DONE', 'RETRY', 'FAILED', 'DISCARDED'] as const);
export type ConsolidationSettleOutcome = (typeof CONSOLIDATION_SETTLE_OUTCOMES)[number];

// ------------------------------------------------------------------------------------------------ the scope as read

/** One committed unit of the scope, with the topic it is CURRENTLY attributed to (null: none). */
export interface ScopeUnit {
  readonly cuId: string;
  readonly speaker: 'USER' | 'ASSISTANT';
  readonly text: string;
  readonly sessionId: string;
  readonly threadId: string | null;
  /** The turn the unit was cut from; null when the read did not say. */
  readonly turnId: string | null;
  /**
   * The unit's COMMITTED hearing is doubtful (0275: rule UNIT_HEARING_V1 of the committed summary, behind its read fence).
   * A written unit, ANDEEL's unit, or a unit with no usable summary is not doubtful.
   */
  readonly hearingDoubtful: boolean;
}

/** One topic of the person as the scope read gives it. `headRevisionId` undefined: the read did not state the head. */
export interface ScopeTopic {
  readonly threadId: string;
  readonly name: string | null;
  readonly gist: string | null;
  readonly headRevisionId?: string | null;
}

/** The provisional live reading that disagreed with the durable one. A hint, never a fact. */
export interface ScopeLiveReading {
  readonly label: string;
  readonly kind: string | null;
  readonly confidence: string | null;
  readonly threadId: string | null;
}

/** What the changes are judged on: the units, and the person's current topics. */
export interface ConsolidationScope {
  readonly units: readonly ScopeUnit[];
  readonly topics: readonly ScopeTopic[];
}

/** One disagreement of a call as it was claimed and read (0304): its own work row, its turn, and what was heard live. */
export interface CallDisagreement {
  readonly workId: string;
  readonly itemId: string;
  readonly turnId: string | null;
  readonly live: ScopeLiveReading | null;
}

// ------------------------------------------------------------------------------------------------ request / proposal

export interface ConsolidationRequestUnit {
  readonly ref: string;
  readonly cuId: string;
  readonly speaker: 'USER' | 'ASSISTANT';
  readonly text: string;
  readonly sessionId: string;
  /** The T# the unit is currently attributed to, or null. */
  readonly topicRef: string | null;
  /** As `InterpretationUnit.hearingDoubtful`: doubtfully heard words may say where talk belongs, never state a fact. */
  readonly hearingDoubtful: boolean;
}

export interface ConsolidationRequestTopic {
  readonly ref: string;
  readonly threadId: string;
  readonly name: string | null;
  readonly gist: string | null;
}

export interface ConsolidationRequest {
  readonly schemaVersion: typeof CONSOLIDATION_SCHEMA_VERSION;
  /** A decision on a disagreement: it carries a verdict, and establishes a topic or records none. */
  readonly reconciling: boolean;
  readonly topics: readonly ConsolidationRequestTopic[];
  readonly units: readonly ConsolidationRequestUnit[];
}

/** What the reconciliation of a call is asked: the shared material, and each disagreement by its own ref. */
export interface ReconciliationRequest extends ConsolidationRequest {
  readonly disagreements: readonly {
    readonly ref: string;
    /** The U# of the disputed message. */
    readonly units: readonly string[];
    readonly live: { readonly label: string; readonly kind: string | null; readonly confidence: string | null; readonly topicRef: string | null } | null;
  }[];
}

/** UNTRUSTED model output. Every field is checked by `validateConsolidation`, proposal by proposal. */
export interface EvidenceCitationProposal {
  readonly unit: string;
  readonly owner: EvidenceOwner;
}
export interface TopicConsolidationProposal {
  readonly topic: string;
  readonly name: string | null;
  readonly gist: string | null;
  readonly relations: readonly { readonly topic: string; readonly relation: FocusTopicRelationKind }[];
  readonly evidence: readonly EvidenceCitationProposal[];
}
export interface ReattributionProposal {
  readonly unit: string;
  /** A T#, or `NONE`. */
  readonly to: string;
  readonly evidence: readonly EvidenceCitationProposal[];
}
/** P-5: a matter of the person's own life these units hold that belongs to no known topic. */
export interface OpenMatterProposal {
  /** Focused completion (D-2): the matter already is a topic of the person's; `name` is then its first name. */
  readonly establish?: boolean;
  readonly name?: string | null;
  readonly gist: string;
  readonly evidence: readonly EvidenceCitationProposal[];
}
export interface ConsolidationProposal {
  readonly openMatters?: readonly OpenMatterProposal[];
  /** RECONCILIATION only; null otherwise. */
  readonly verdict: ReconciliationVerdict | null;
  readonly topics: readonly TopicConsolidationProposal[];
  readonly reattributions: readonly ReattributionProposal[];
}

/** One disagreement's decision; `settledWith` names the decision that already makes its change. */
export interface DisagreementProposal extends ConsolidationProposal {
  readonly disagreement: string;
  readonly settledWith: string | null;
}

export interface ConsolidationProvider {
  /** Every disagreement of the request, each with its own decision. Untrusted: one may be missing. */
  reconcile(request: ReconciliationRequest): Promise<readonly DisagreementProposal[]>;
}

/** The same content-free failure vocabulary as every structured adapter. */
export type ConsolidationProviderErrorCode = FocusResolutionProviderErrorCode;
export class ConsolidationProviderError extends Error {
  constructor(readonly code: ConsolidationProviderErrorCode) {
    super(code);
    this.name = 'ConsolidationProviderError';
  }
}
