// T-03D - the FINAL semantic-chain runtime boundary types.
//
// These describe exactly what crosses the ONE application mutation authority
// after the cutover: the 0071 integrated snapshot (commitment, B1, B2, B3 and
// LF), the 0071 runtime context (the 0070 context plus the current effective
// LF), the 0071 coordinator request / result, and the fail-closed error
// vocabulary. No Home coordinate, LF label, Thread name, committed text or
// analytical content is representable on the way out; no SP, same-SP
// sequence or LF `from` value is representable on the way in.

import type { CommitFinalizedExchangeWithThreadLifecycleRequest, ConversationThreadLifecycleRuntimeContext, FinalizedExchangeWithThreadLifecycleResult, IntegratedThreadLifecycleBatchSnapshot } from '../thread-lifecycle/conversation-thread-lifecycle-runtime.types';
import type { ThreadCaptureState } from '../thread-establishment/conversation-thread-runtime.types';
import type { CanonicalLiveFocusBatchProvenance, CanonicalLiveFocusPayload } from './durable-live-focus-payload.types';
import type { EffectiveLiveFocus } from './live-focus.types';

/** One durable LF transition as the database delivers it: the SP and the target reference identity only. */
export interface StoredLiveFocusTransition {
  readonly sessionPosition: number;
  readonly to: EffectiveLiveFocus;
}

/**
 * The narrow integrated batch read model, exactly as
 * `get_conversation_full_semantic_integrated_batch_snapshot_v1` returns it:
 * the T-03B3 snapshot plus the full-chain completeness authority, the
 * technical LF capture counters, this batch's LF transitions and the
 * Session's current LF. Nothing semantic beyond LF reference identity.
 */
export interface IntegratedFullSemanticBatchSnapshot extends IntegratedThreadLifecycleBatchSnapshot {
  /** The 0071 full-chain completeness authority's verdict over all five capture layers. */
  readonly full_semantic_capture_state: ThreadCaptureState;
  readonly live_focus_batch_exists: boolean;
  readonly live_focus_unit_count: number;
  readonly live_focus_transition_count: number;
  /** This batch's LF transitions in SP order (empty when absent or unchanged). */
  readonly live_focus_transitions: readonly StoredLiveFocusTransition[];
  /** The Session's current effective LF and the SP at which it became effective (null for NONE with no transition). */
  readonly session_live_focus: EffectiveLiveFocus;
  readonly session_live_focus_sp: number | null;
}

/** The strictly mapped FINAL runtime context: the T-03B3 context plus the current effective LF. */
export interface ConversationSemanticRuntimeContext extends ConversationThreadLifecycleRuntimeContext {
  readonly currentLiveFocus: EffectiveLiveFocus;
  readonly currentLiveFocusSp: number | null;
}

/**
 * The exact payload of `commit_finalized_exchange_with_full_semantic_chain_v2` (CTKL-01, migration 0222): the commit
 * revalidates exactly its inputs - current_sp and the world Thread identity version - so it carries no Same-SP sequence.
 */
export interface CommitFinalizedExchangeWithFullSemanticChainRequest
  extends Omit<CommitFinalizedExchangeWithThreadLifecycleRequest, 'expectedSameSpEventSequence'>, CanonicalLiveFocusBatchProvenance {
  readonly userLiveFocusUnits: readonly CanonicalLiveFocusPayload[];
  readonly assistantLiveFocusUnits: readonly CanonicalLiveFocusPayload[];
  /**
   * CTKL-01 T6-B (migration 0226): the call analysis worker's claim token for the EXCHANGE item it holds; absent on the
   * written request path. The fenced commit refuses a token that no longer holds a live claim (CALL_ANALYSIS_NOT_HOLDER).
   */
  readonly claimToken?: string;
  /** ISR-01 Stage 2 (0270): commit through the interpretation writer (an ACTIVE person's interpretation). */
  readonly interpretationWriter?: boolean;
}

/** The single row the FINAL coordinator returns. */
export interface FinalizedExchangeWithFullSemanticChainResult extends FinalizedExchangeWithThreadLifecycleResult {
  readonly live_focus: EffectiveLiveFocus;
  readonly live_focus_sp: number | null;
  /** The LF transitions created or replayed for BOTH halves, in SP order. */
  readonly live_focus_transitions: readonly StoredLiveFocusTransition[];
}

/**
 * Fail-closed integrity conditions of the FINAL post-finalization chain. None
 * of them marks a completed turn FAILED or regenerates anything, and none of
 * them is ever reported as NONE, NO_THREAD_ACTION or DISTINCT_NEW.
 */
export type ConversationSemanticIntegrityReason =
  | 'INVALID_FINALIZED_EXCHANGE_RELATION'
  | 'PARTIAL_INTEGRATED_EXCHANGE'
  | 'INCOMPLETE_FULL_SEMANTIC_CAPTURE'
  | 'INVALID_INTEGRATED_SNAPSHOT'
  | 'INVALID_SEMANTIC_RUNTIME_CONTEXT'
  | 'LIVE_FOCUS_CONTEXT_NOT_CLOSED'
  | 'LIVE_FOCUS_NOT_CANONICAL'
  | 'LIVE_FOCUS_DELIVERY_MISMATCH'
  | 'FOCUS_SEMANTICS_MISMATCH'
  | 'PROVENANCE_DISAGREEMENT'
  | 'COMMITTED_WITHOUT_DELIVERY_EVENT'
  | 'DELIVERY_RANGE_MISMATCH'
  | 'LIVE_HEAD_NOT_ESTABLISHED'
  | 'SEGMENTATION_FRONTIER_MOVED'
  // S8B-05 CP3: a call half that is not the numbered call turn its analysis item names, or a malformed half commit result.
  | 'INVALID_CALL_HALF_RELATION'
  | 'CALL_HALF_DELIVERY_MISMATCH';

export class ConversationSemanticIntegrityError extends Error {
  constructor(readonly reason: ConversationSemanticIntegrityReason) {
    super(`Conversation semantic establishment integrity failed: ${reason}.`);
    this.name = 'ConversationSemanticIntegrityError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * A retryable post-finalization failure: provider outage, transport failure,
 * or the ONE shared stale-context retry exhausted. The durable USER /
 * ASSISTANT turns remain COMPLETED. Integrity is never collapsed into
 * unavailability, and unavailability is never collapsed into integrity.
 */
export class ConversationSemanticUnavailableError extends Error {
  constructor(
    readonly reason:
      | 'PROVIDER_UNAVAILABLE'
      | 'TRANSPORT_UNAVAILABLE'
      | 'STALE_CONTEXT_RETRY_EXHAUSTED'
      // PROD-SEC-02: the exchange's work lease is held by another live request, or the user is at the bound.
      | 'FOREGROUND_WORK_DEFERRED'
      // PROD-SEC-02: the request's foreground deadline passed, so no further provider call was started.
      | 'FOREGROUND_DEADLINE_EXHAUSTED'
      // S8B-05 CP3 (A1 §3): no shared background permit within the bounded wait; nothing was evaluated or written.
      | 'BACKGROUND_CAPACITY_DEFERRED'
      // INTEL-RECOVERY-01: QANDEEL refused its own evaluation input (a defect, never the provider's).
      | 'SEMANTIC_INPUT_REJECTED',
    options?: { cause?: unknown },
  ) {
    super(`Conversation semantic establishment is unavailable: ${reason}.`, options);
    this.name = 'ConversationSemanticUnavailableError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** The bounded stale-context recovery: exactly ONE semantic re-evaluation per request, shared by BOTH authorities. LF adds none. */
export const MAX_SEMANTIC_STALE_CONTEXT_RETRIES = 1;

/** S8B-05 CP3: the half of ONE numbered call turn that one call analysis item establishes. */
export type CallHalf = 'USER' | 'ASSISTANT';

/** The exact payload of `commit_conversation_units_call_half_v2` (migrations 0191 / 0222): ONE half, the FINAL chain, both exact input versions. */
export interface CommitCallHalfWithFullSemanticChainRequest
  extends Pick<CommitFinalizedExchangeWithFullSemanticChainRequest,
    | 'sessionId' | 'userId' | 'evaluatorVersion' | 'policyVersion' | 'segmentationProvider' | 'segmentationModel'
    | 'segmentationPromptVersion' | 'focusEvaluatorVersion' | 'focusPolicyVersion' | 'focusProvider' | 'focusModel'
    | 'focusPromptVersion' | 'focusSchemaVersion' | 'threadEvaluatorVersion' | 'threadPolicyVersion' | 'threadProvider'
    | 'threadModel' | 'threadPromptVersion' | 'threadSchemaVersion' | 'continuityEvaluatorVersion' | 'continuityPolicyVersion'
    | 'continuityProvider' | 'continuityModel' | 'continuityPromptVersion' | 'continuitySchemaVersion'
    | 'lifecycleReducerVersion' | 'lfReducerVersion' | 'expectedCurrentSp'
    | 'expectedWorldThreadIdentityVersion'> {
  readonly callId: string;
  readonly callTurnIndex: number;
  readonly half: CallHalf;
  readonly sourceTurnId: string;
  readonly batchId: string;
  readonly units: CommitFinalizedExchangeWithFullSemanticChainRequest['userUnits'];
  readonly focusUnits: CommitFinalizedExchangeWithFullSemanticChainRequest['userFocusUnits'];
  readonly threadUnits: CommitFinalizedExchangeWithFullSemanticChainRequest['userThreadUnits'];
  readonly lifecycleUnits: CommitFinalizedExchangeWithFullSemanticChainRequest['userLifecycleUnits'];
  readonly liveFocusUnits: CommitFinalizedExchangeWithFullSemanticChainRequest['userLiveFocusUnits'];
  /** CTKL-01 T6-B (0226): the worker's claim token for this half's item; the fenced commit refuses any other. */
  readonly claimToken?: string;
  /** ISR-01 Stage 2 (0270): commit through the interpretation writer (an ACTIVE person's interpretation). */
  readonly interpretationWriter?: boolean;
}

/** The single row the half coordinator returns: COMMITTED now, or REPLAYED from storage (no token check). */
export interface CallHalfWithFullSemanticChainResult {
  readonly outcome: 'COMMITTED' | 'REPLAYED';
  readonly live_head: number | null;
  readonly live_focus: EffectiveLiveFocus;
  readonly live_focus_sp: number | null;
  readonly unit_event: FinalizedExchangeWithFullSemanticChainResult['user_event'];
  readonly live_focus_transitions: readonly StoredLiveFocusTransition[];
}

/**
 * S8B-05 CP3: the ordering conditions of the session's call analysis order (0191), each with nothing written. OUT_OF_ORDER
 * is retryable once the earlier items settle; PREDECESSOR_ABANDONED and ITEM_ABANDONED mean the exchange was abandoned
 * for integrity (B3) and is never established later. None of them is a semantic answer.
 *
 * CTKL-01 T6-B (0226): NOT_HOLDER - the commit was refused because the caller does not hold the item's live claim (a
 * lapsed or transferred worker claim, or a written request committing an exchange the durable order holds); OUT_OF_ORDER
 * also answers a written exchange committed while an earlier item of its session is open. Nothing was written either way.
 */
export class CallHalfOrderError extends Error {
  constructor(readonly reason: 'OUT_OF_ORDER' | 'PREDECESSOR_ABANDONED' | 'ITEM_ABANDONED' | 'NOT_HOLDER') {
    super(`Call half establishment refused by the analysis order: ${reason}.`);
    this.name = 'CallHalfOrderError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
