// ISR-01 Stage 2 (WP2.2 / WP2.3, package D) - the vocabulary of scoped consolidation and of reconciliation.
//
// FIX-01 step 2: a signal (or owed work, a backstop, an episode boundary, a live / durable disagreement) enqueues ONE work
// row for the affected scope only (0271). The worker claims one row, reads that scope's content from the database - bar,
// consent and suppression already applied there - asks the CONSOLIDATION role ONCE, and offers each proposal to the
// database's own writers. Nothing here is a criterion of understanding: the bounds are the database's (attempts, lease,
// backstop), and what counts as support is the ownership rule the interpretation is held to (CA-06).
//
// The model is shown refs only (U#, T#); every identity stays on the server.

import type { FocusTopicRelationKind } from '../../conversational-focus/conversational-focus.types';
import type { FocusResolutionProviderErrorCode } from '../../conversational-focus/focus-resolution-provider.types';
import type { CognitiveOutcome, EvidenceOwner, KnowledgeSignal } from '../interpretation.types';

export const CONSOLIDATION_SCHEMA_VERSION = 1 as const;
/**
 * v2 (0275): the units carry `hearingDoubtful`; a reconsidered reconciliation carries its later units. v5 (0287, Modified
 * Option B): a reconciliation may establish the topic a live reading named without a reference, through `openMatters`.
 * v6 (Stage 3 candidate B, "Maximum Cognitive Freedom"): objective and options only; the conservative defaults ("only when
 * the units make it clear", "[] is the normal answer", "leave it out rather than guessing") are removed, and the person's
 * later words (a correction included) are named as what decides a reconciliation. Schema and validator unchanged.
 */
export const CONSOLIDATION_PROMPT_VERSION = 'isr-01-consolidation-v6';

export const CONSOLIDATION_SCOPE_KINDS = Object.freeze(['TOPIC', 'ITEM', 'EPISODE', 'RECONCILIATION'] as const);
export type ConsolidationScopeKind = (typeof CONSOLIDATION_SCOPE_KINDS)[number];

export const CONSOLIDATION_TRIGGERS = Object.freeze(['SIGNAL', 'BACKSTOP', 'OWED', 'EPISODE_BOUNDARY', 'DISAGREEMENT'] as const);
export type ConsolidationTriggerKind = (typeof CONSOLIDATION_TRIGGERS)[number];

/** FIX-03 / CA-05: what a reconciliation of a live reading against the durable one may conclude. */
export const RECONCILIATION_VERDICTS = Object.freeze(['DURABLE_STANDS', 'LIVE_ADOPTED', 'BOTH_REFINED', 'STILL_OPEN'] as const);
export type ReconciliationVerdict = (typeof RECONCILIATION_VERDICTS)[number];
/** The verdicts that write revisions; the other two write none (0271 `server_decide_reconciliation_v1`). */
export const REVISING_VERDICTS: readonly ReconciliationVerdict[] = Object.freeze(['LIVE_ADOPTED', 'BOTH_REFINED']);

export const CONSOLIDATION_SETTLE_OUTCOMES = Object.freeze(['DONE', 'RETRY', 'FAILED', 'DISCARDED'] as const);
export type ConsolidationSettleOutcome = (typeof CONSOLIDATION_SETTLE_OUTCOMES)[number];

/** One claimed work row (0271 `server_claim_consolidation_work_v1`). Content-free. */
export interface ConsolidationWork {
  readonly workId: string;
  readonly userId: string;
  readonly sessionId: string | null;
  readonly scopeKind: ConsolidationScopeKind;
  readonly scopeId: string;
  readonly trigger: ConsolidationTriggerKind;
  readonly signals: readonly KnowledgeSignal[];
  readonly attempts: number;
  readonly consentEpoch: number;
  readonly mode: 'SHADOW' | 'ACTIVE';
}

// ------------------------------------------------------------------------------------------------ the scope as read

/** One committed unit of the scope, with the topic it is CURRENTLY attributed to (null: none). */
export interface ScopeUnit {
  readonly cuId: string;
  readonly speaker: 'USER' | 'ASSISTANT';
  readonly text: string;
  readonly sessionId: string;
  readonly threadId: string | null;
  /** The turn the unit was cut from (0275); null when the read did not say. */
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

/** RECONCILIATION: the provisional live reading that disagreed with the durable one. A hint, never a fact. */
export interface ScopeLiveReading {
  readonly label: string;
  readonly kind: string | null;
  readonly confidence: string | null;
  readonly threadId: string | null;
}

/** The content one consolidation judges on, exactly as the database released it (0271 `server_read_consolidation_scope_v1`). */
export interface ConsolidationScope {
  readonly scopeKind: ConsolidationScopeKind;
  /** TOPIC: the topic under consolidation. Other scopes: null. */
  readonly topic: ScopeTopic | null;
  readonly units: readonly ScopeUnit[];
  /** TOPIC: how the topic is currently understood to relate to others. */
  readonly related: readonly { readonly threadId: string; readonly name: string | null; readonly relation: string }[];
  /** The person's other current topics. */
  readonly others: readonly ScopeTopic[];
  /** RECONCILIATION: the reconciliation item's id (= the work's scope id) and the live reading. */
  readonly live: ScopeLiveReading | null;
  /**
   * RECONCILIATION (0275): the disputed turn, and how many times the item has been offered again on new evidence (0: the
   * first judgement). A reconsidered item's units are the disputed turn's and, after them, what was said since. Other
   * scopes: null.
   */
  readonly reconciliation: { readonly turnId: string | null; readonly reconsiderations: number } | null;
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
  /** A reconsidered reconciliation only: the unit is not of the disputed turn - it is the evidence that came since. */
  readonly later: boolean;
}

export interface ConsolidationRequestTopic {
  readonly ref: string;
  readonly threadId: string;
  readonly name: string | null;
  readonly gist: string | null;
  /** The topic this work row is about (TOPIC scope). */
  readonly focus: boolean;
}

export interface ConsolidationRequest {
  readonly schemaVersion: typeof CONSOLIDATION_SCHEMA_VERSION;
  readonly scopeKind: ConsolidationScopeKind;
  readonly trigger: ConsolidationTriggerKind;
  readonly signals: readonly KnowledgeSignal[];
  readonly topics: readonly ConsolidationRequestTopic[];
  readonly related: readonly { readonly topicRef: string; readonly relation: string }[];
  readonly units: readonly ConsolidationRequestUnit[];
  readonly live: { readonly label: string; readonly kind: string | null; readonly confidence: string | null; readonly topicRef: string | null } | null;
  /** RECONCILIATION: how many times this disagreement has been offered again on new evidence (0275); 0 otherwise. */
  readonly reconsideration: number;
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

export interface ConsolidationProvider {
  consolidate(request: ConsolidationRequest): Promise<ConsolidationProposal>;
}

/** The same content-free failure vocabulary as every structured adapter. */
export type ConsolidationProviderErrorCode = FocusResolutionProviderErrorCode;
export class ConsolidationProviderError extends Error {
  constructor(readonly code: ConsolidationProviderErrorCode) {
    super(code);
    this.name = 'ConsolidationProviderError';
  }
}

/** What one processed work row came to. Content-free. */
export interface ConsolidationResult {
  readonly workId: string;
  /** What the row came to: the settlement asked for, or the database's own word where it says more (the attempt bound). */
  readonly settled: ConsolidationSettleOutcome | 'NOT_HOLDER' | 'FAILED_OWED';
  readonly cognitiveOutcome: CognitiveOutcome | null;
  readonly applied: number;
  /** The content-free codes of the proposals the validator or the database refused (each cost only itself). */
  readonly refused: readonly string[];
}
