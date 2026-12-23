// T-03D - the FINAL Semantic Runtime Repository: the ONE application seam
// over the 0071 reads (integrated snapshot, runtime context), the 0070
// exhaustive dossier paging and the ONE 0071 coordinator.
//
// It runs through the explicit server-authority channel, sends only
// identity, coordinates, canonical semantic payloads, provenance and the two
// expected optimistic tokens, and maps exactly TWO database conditions to
// typed domain errors:
//
//   SQLSTATE PT409 (0150; 40001 before it) + message EXACTLY 'STALE_CONVERSATIONAL_FOCUS_CONTEXT'
//   -> StaleConversationalFocusContextError   (predicate REUSED from T-03B1b2)
//   SQLSTATE PT409 (0150; 40001 before it) + message EXACTLY 'STALE_THREAD_IDENTITY_CONTEXT'
//   -> StaleThreadIdentityContextError        (predicate REUSED from T-03B3)
//
// LF introduces NO third stale authority and no new mutation RPC beyond the
// final coordinator. Any other serialization failure, any other status and
// any status-only transport error stay what they are. No Home coordinate,
// LF label, SP or same-SP sequence crosses this boundary as authority.

import { DataApiError, readDataApiUpstreamIdentity, type DataApiUpstreamIdentity } from '../conversation/supabase-data-api.service';
import { CognitionKnowledgeDiscardedError, isCognitionDiscardIdentity } from '../cognition/cognition-discard';
import type { ConversationTurn } from '../conversation/conversation.types';
import type { SemanticFailureClass } from './semantic-failure-class';
import type { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { isStaleConversationalFocusContext } from '../conversational-focus/conversation-focus-runtime.repository';
import { StaleConversationalFocusContextError } from '../conversational-focus/conversation-focus-runtime.types';
import { isStaleThreadIdentityContext } from '../thread-lifecycle/conversation-thread-lifecycle-runtime.repository';
import { mapThreadIdentityDossierPage } from '../thread-lifecycle/conversation-thread-lifecycle-runtime-mapper';
import {
  StaleThreadIdentityContextError,
  type ProposedLifecycleUnit,
  type ThreadIdentityDossierPage,
  type ThreadIdentityDossierPageRequest,
} from '../thread-lifecycle/conversation-thread-lifecycle-runtime.types';
import {
  mapCallHalfWithFullSemanticChainResult,
  mapConversationSemanticRuntimeContext,
  mapFinalizedExchangeWithFullSemanticChainResult,
  mapIntegratedFullSemanticBatchSnapshot,
} from './conversation-semantic-runtime-mapper';
import {
  CallHalfOrderError,
  ConversationSemanticIntegrityError,
  type CallHalfWithFullSemanticChainResult,
  type CommitCallHalfWithFullSemanticChainRequest,
  type CommitFinalizedExchangeWithFullSemanticChainRequest,
  type ConversationSemanticRuntimeContext,
  type FinalizedExchangeWithFullSemanticChainResult,
  type IntegratedFullSemanticBatchSnapshot,
} from './conversation-semantic-runtime.types';

/** The narrow boundary the FINAL establishment service depends on; tests inject a fake. */
export interface ConversationSemanticRuntimeBoundary {
  /**
   * ISR-01 Stage 2 (WP2.1, migration 0270): this boundary can commit through the INTERPRETATION WRITER - the same frozen
   * coordinators, entered through 0270's wrappers, which refuse unless the person's INTERPRETATION responsibility is
   * ACTIVE. Absent (a fake in a unit test): no item is ever interpreted; every person is judged as before.
   */
  readonly interpretationWriter?: boolean;
  readIntegratedBatchSnapshot(request: { sessionId: string; userId: string; sourceTurnId: string; batchId: string }): Promise<IntegratedFullSemanticBatchSnapshot>;
  readRuntimeContext(request: { sessionId: string; userId: string }): Promise<ConversationSemanticRuntimeContext>;
  readIdentityDossierPage(request: ThreadIdentityDossierPageRequest): Promise<ThreadIdentityDossierPage>;
  commitFinalizedExchangeWithFullSemanticChain(request: CommitFinalizedExchangeWithFullSemanticChainRequest): Promise<FinalizedExchangeWithFullSemanticChainResult>;
  /** S8B-05 CP3: the ONE half of a numbered call turn, through the half coordinator of migration 0191. */
  commitCallHalfWithFullSemanticChain?(request: CommitCallHalfWithFullSemanticChainRequest): Promise<CallHalfWithFullSemanticChainResult>;
  /** INTEL-RECOVERY-01 (0210, P16): a completed written exchange joins the END of its session's open analysis order. */
  deferTextExchangeToAnalysisOrder?(request: TextExchangeDeferralRequest): Promise<TextExchangeDeferral>;
  /**
   * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221, QAN-BL-INTEL-13): a written exchange whose establishment failed is handed to the
   * durable analysis order (the call analysis worker establishes it through the same establishExchange), with every
   * earlier unestablished exchange of its session, oldest first. IN_PROGRESS: another live work lease of the session
   * exists (the caller's own is passed over). ALREADY_ESTABLISHED: nothing is queued and nothing is paid again.
   */
  enqueueTextExchangeRecovery?(request: TextExchangeRecoveryRequest): Promise<TextExchangeRecovery>;
  /**
   * CTKL-01 T6-B R3 (0226 R3-B5): the queue state of a written exchange's item (NONE when the order holds none), so an
   * ALREADY_QUEUED answer is stated accurately (COMPLETED, ABANDONED or PENDING).
   */
  readTextExchangeAnalysisState?(request: { readonly userId: string; readonly sessionId: string; readonly userTurnId: string }): Promise<TextExchangeAnalysisState>;
  /** INTEL-RECOVERY-01 (0210): content-free diagnostics of one analysis (codes only). */
  recordSemanticAnalysisDiagnostics?(request: SemanticAnalysisDiagnosticsRecord): Promise<void>;
  /**
   * INTEL-RECOVERY-01 (0210, C1 / C2 / D1): what a judgement understood about one Thread at one committed position - a
   * name (its first record wins) and relation discoveries or corrections (append-only, only when they change the pair).
   */
  recordThreadUnderstanding?(request: ThreadUnderstandingRecord): Promise<void>;
  /** INTEL-RECOVERY-01 (0210, D1): the latest understood relations among the given Threads, as they are now. */
  readThreadRelations?(request: { userId: string; threadIds: readonly string[] }): Promise<readonly ThreadRelationRecord[]>;
  /**
   * INTEL-RECOVERY-01 (0210, C3 / D2): the completed written exchanges of the session BEFORE the given USER turn that are not
   * yet analysed, oldest first, so none is analysed out of order. `stranded` marks one that precedes an already analysed
   * exchange: its analysis can no longer take its own historical place.
   */
  readUnanalysedWrittenExchanges?(request: { userId: string; sessionId: string; beforeUserTurnId: string }): Promise<readonly UnanalysedWrittenExchange[]>;
  /** INTEL-RECOVERY-01 (0210, C3): how many paid provider attempts a turn's analysis has failed, and the latest class. */
  readSemanticFailureHistory?(request: { userId: string; sourceTurnId: string }): Promise<SemanticFailureHistory>;
  /**
   * ISR-01 WP1.0 (0236): may analysis resting on these turns begin now (PROCEED), or would the write fence of the commit
   * refuse it? A precheck before any provider request; the commit's own fence decides. Never content.
   * ISR-01 B-6.1 (0258): mode-aware - while INTERPRETATION is ACTIVE or HELD for the person its present writer is stopped
   * (DISCARD_LEGACY_WRITER_STOPPED), so the analysis completes provider-free and pays nothing.
   */
  readCognitionEvidence?(request: { userId: string; evidenceIds: readonly string[] }): Promise<string>;
  /** ISR-01 Stage 5 (0297): the reading of these messages begins now. `withheld`: one of them holds words the person had forgotten. */
  beginRead?(request: { userId: string; turnIds: readonly string[] }): Promise<{ readonly unified: boolean; readonly withheld: boolean }>;
}

export interface ThreadUnderstandingRecord {
  readonly userId: string;
  readonly threadId: string;
  readonly topicName: string | null;
  /** PART_OF / CONTAINS / RELATED, or NOT_RELATED to withdraw an earlier understanding (D1). */
  readonly relations: readonly { readonly relatedThreadId: string; readonly relation: string }[];
  /** The committed semantic position the judgement understood this at: never earlier than the words that made it clear. */
  readonly sessionId: string;
  readonly sp: number;
  /** The prompt identity of the judgement that understood it. */
  readonly promptVersion: string;
  /** ISR-01 Stage 2 (0270): recorded by the interpretation writer (an ACTIVE person's interpretation). */
  readonly interpretationWriter?: boolean;
}

/** One current relation: `threadId` is `relation` of `relatedThreadId` (NOT_RELATED never appears). */
export interface ThreadRelationRecord {
  readonly threadId: string;
  readonly relatedThreadId: string;
  readonly relation: 'PART_OF' | 'CONTAINS' | 'RELATED';
}

export interface UnanalysedWrittenExchange {
  readonly userTurn: ConversationTurn;
  readonly assistantTurn: ConversationTurn;
  /** D2: an earlier analysed exchange already follows it. */
  readonly stranded: boolean;
}

export interface SemanticFailureHistory {
  /** FAILED analyses of the turn whose class more attempts would pay for without helping (PROVIDER_FREE_AFTER: PROVIDER_TIMEOUT, PROVIDER_REJECTED, INTERNAL, STALE). */
  readonly paidFailures: number;
  readonly latestClass: SemanticFailureClass | null;
}

export interface TextExchangeDeferralRequest {
  readonly userId: string;
  readonly sessionId: string;
  readonly userTurnId: string;
  readonly assistantTurnId: string;
}
export type TextExchangeDeferral = 'DEFERRED' | 'ALREADY_QUEUED' | 'NOT_DEFERRED';

export interface TextExchangeRecoveryRequest {
  readonly userId: string;
  readonly sessionId: string;
  readonly userTurnId: string;
  /** The reply, or null for the one finalized for the USER turn (the post-response safety net knows only the turn). */
  readonly assistantTurnId: string | null;
  /** The 0131 work lease the caller itself holds (the request whose establishment failed), or null. */
  readonly ownWorkLeaseId: string | null;
}
export type TextExchangeRecovery = 'ENQUEUED' | 'ALREADY_QUEUED' | 'ALREADY_ESTABLISHED' | 'IN_PROGRESS';
/** CTKL-01 T6-B R3: a written exchange's item in the durable analysis order (0191 / 0221 queue states), or NONE. */
export type TextExchangeAnalysisState = 'NONE' | 'PENDING' | 'CLAIMED' | 'RETRY_WAIT' | 'PARKED' | 'COMPLETE' | 'ABANDONED_INTEGRITY';
const TEXT_EXCHANGE_ANALYSIS_STATES: ReadonlySet<string> = new Set(['NONE', 'PENDING', 'CLAIMED', 'RETRY_WAIT', 'PARKED', 'COMPLETE', 'ABANDONED_INTEGRITY']);

export interface SemanticAnalysisDiagnosticsRecord {
  readonly userId: string;
  readonly sessionId: string;
  readonly sourceTurnId: string;
  readonly analysisPath: 'TEXT' | 'CALL_HALF' | 'CALL_EXCHANGE';
  readonly outcome: 'ESTABLISHED' | 'FAILED' | 'DEFERRED';
  readonly failureClass: string | null;
  readonly codes: readonly string[];
  readonly attempt: number | null;
}

function wireUnits(units: readonly ProposedLifecycleUnit[]) {
  return units.map((unit) => ({ unit_id: unit.unitId, span_start: unit.spanStart, span_end: unit.spanEnd }));
}

// S8B-05 CP3: the half coordinator's ordering and relation refusals (0191), each with nothing written. Anything else stays
// what it is (the two stale conditions are typed by `typedStale`).
const CALL_HALF_ORDER: Readonly<Record<string, CallHalfOrderError['reason']>> = {
  CALL_HALF_OUT_OF_ORDER: 'OUT_OF_ORDER',
  CALL_HALF_PREDECESSOR_ABANDONED: 'PREDECESSOR_ABANDONED',
  SEMANTIC_ITEM_ABANDONED: 'ITEM_ABANDONED',
  // CTKL-01 T6-B (0226): the commit fence - the caller does not hold the item's live claim.
  CALL_ANALYSIS_NOT_HOLDER: 'NOT_HOLDER',
};
// CTKL-01 T6-B (0226): the fenced exchange commit's two refusals, each with nothing written. Its other refusals stay what they
// were (the two stale conditions typed by `typedStale`, the rest as raised).
const EXCHANGE_ORDER: Readonly<Record<string, CallHalfOrderError['reason']>> = {
  CALL_ANALYSIS_NOT_HOLDER: 'NOT_HOLDER',
  EXCHANGE_OUT_OF_ORDER: 'OUT_OF_ORDER',
};
/** The upstream identity of a Data API refusal, read in ONE place (the repository's single reader). */
function upstreamIdentity(error: unknown): DataApiUpstreamIdentity | null {
  return error instanceof DataApiError ? readDataApiUpstreamIdentity(error) : null;
}
function typedExchange(error: unknown): never {
  const identity = upstreamIdentity(error);
  if (identity) {
    const { databaseCode, databaseMessage } = identity;
    // ISR-01 WP1.0 (0236): the write fence refused the interpretation; nothing was written (terminal, never retried).
    if (isCognitionDiscardIdentity(databaseCode, databaseMessage)) throw new CognitionKnowledgeDiscardedError();
    if (databaseCode === '55000' && databaseMessage !== undefined && Object.hasOwn(EXCHANGE_ORDER, databaseMessage)) {
      throw new CallHalfOrderError(EXCHANGE_ORDER[databaseMessage]);
    }
  }
  return typedStale(error);
}
function typedCallHalf(error: unknown): never {
  const identity = upstreamIdentity(error);
  if (identity) {
    const { databaseCode, databaseMessage } = identity;
    if (isCognitionDiscardIdentity(databaseCode, databaseMessage)) throw new CognitionKnowledgeDiscardedError();
    if (databaseCode === '55000' && databaseMessage !== undefined && Object.hasOwn(CALL_HALF_ORDER, databaseMessage)) {
      throw new CallHalfOrderError(CALL_HALF_ORDER[databaseMessage]);
    }
    if (databaseCode === '55000' && databaseMessage === 'FULL_SEMANTIC_BATCH_INTEGRITY') throw new ConversationSemanticIntegrityError('INCOMPLETE_FULL_SEMANTIC_CAPTURE');
    if (databaseCode === '22023' && (databaseMessage === 'CALL_HALF_NOT_QUEUED' || databaseMessage === 'CALL_HALF_RELATION')) {
      throw new ConversationSemanticIntegrityError('INVALID_CALL_HALF_RELATION');
    }
  }
  return typedStale(error);
}

function typedStale(error: unknown): never {
  if (isStaleConversationalFocusContext(error)) throw new StaleConversationalFocusContextError();
  if (isStaleThreadIdentityContext(error)) throw new StaleThreadIdentityContextError();
  throw error;
}

export class ConversationSemanticRuntimeRepository implements ConversationSemanticRuntimeBoundary {
  readonly interpretationWriter = true;

  constructor(private readonly serviceApi: SupabaseServiceRoleApiService) {}

  async deferTextExchangeToAnalysisOrder(request: TextExchangeDeferralRequest): Promise<TextExchangeDeferral> {
    const outcome = await this.serviceApi.rpc<unknown>('server_defer_text_exchange_to_analysis_order_v1', {
      p_user_id: request.userId,
      p_session_id: request.sessionId,
      p_user_turn_id: request.userTurnId,
      p_assistant_turn_id: request.assistantTurnId,
    });
    if (outcome === 'DEFERRED' || outcome === 'ALREADY_QUEUED' || outcome === 'NOT_DEFERRED') return outcome;
    throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
  }

  async enqueueTextExchangeRecovery(request: TextExchangeRecoveryRequest): Promise<TextExchangeRecovery> {
    const outcome = await this.serviceApi.rpc<unknown>('server_enqueue_text_exchange_recovery_v1', {
      p_user_id: request.userId,
      p_session_id: request.sessionId,
      p_user_turn_id: request.userTurnId,
      p_assistant_turn_id: request.assistantTurnId,
      p_own_work_lease_id: request.ownWorkLeaseId,
    });
    if (outcome === 'ENQUEUED' || outcome === 'ALREADY_QUEUED' || outcome === 'ALREADY_ESTABLISHED' || outcome === 'IN_PROGRESS') return outcome;
    throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
  }

  async readTextExchangeAnalysisState(request: { readonly userId: string; readonly sessionId: string; readonly userTurnId: string }): Promise<TextExchangeAnalysisState> {
    const state = await this.serviceApi.rpc<unknown>('server_read_text_exchange_analysis_state_v1', {
      p_user_id: request.userId,
      p_session_id: request.sessionId,
      p_user_turn_id: request.userTurnId,
    });
    if (typeof state === 'string' && TEXT_EXCHANGE_ANALYSIS_STATES.has(state)) return state as TextExchangeAnalysisState;
    throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
  }

  async recordThreadUnderstanding(request: ThreadUnderstandingRecord): Promise<void> {
    await this.serviceApi.rpc<unknown>(request.interpretationWriter === true ? 'server_record_interpreted_thread_knowledge_v1' : 'server_record_thread_semantic_knowledge_v1', {
      p_user_id: request.userId,
      p_thread_id: request.threadId,
      p_topic_name: request.topicName,
      p_relations: request.relations.map((relation) => ({ relatedThreadId: relation.relatedThreadId, relation: relation.relation })),
      p_prompt_version: request.promptVersion,
      p_session_id: request.sessionId,
      p_sp: request.sp,
    });
  }

  async readThreadRelations(request: { userId: string; threadIds: readonly string[] }): Promise<readonly ThreadRelationRecord[]> {
    if (request.threadIds.length < 2) return [];
    const rows = await this.serviceApi.rpc<{ thread_id: string; related_thread_id: string; relation: string }[]>('server_read_thread_relations_v1', {
      p_user_id: request.userId, p_thread_ids: [...request.threadIds], p_as_of_session_id: null, p_as_of_sp: null,
    });
    const relations: ThreadRelationRecord[] = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      if (row.relation !== 'PART_OF' && row.relation !== 'CONTAINS' && row.relation !== 'RELATED') {
        throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
      }
      relations.push({ threadId: row.thread_id, relatedThreadId: row.related_thread_id, relation: row.relation });
    }
    return relations;
  }

  async readUnanalysedWrittenExchanges(request: { userId: string; sessionId: string; beforeUserTurnId: string }): Promise<readonly UnanalysedWrittenExchange[]> {
    const rows = await this.serviceApi.rpc<(ConversationTurn & { stranded?: boolean })[]>('server_read_unanalysed_written_exchanges_v1', {
      p_user_id: request.userId, p_session_id: request.sessionId, p_before_user_turn_id: request.beforeUserTurnId,
    });
    const turns = Array.isArray(rows) ? rows : [];
    const exchanges: UnanalysedWrittenExchange[] = [];
    // The flag is the reader's, not the turn's: it never travels on as part of a turn.
    const turnOf = ({ stranded: _stranded, ...turn }: ConversationTurn & { stranded?: boolean }): ConversationTurn => turn;
    for (const row of turns) {
      if (row.role !== 'USER') continue;
      const assistantRow = turns.find((turn) => turn.role === 'ASSISTANT' && turn.source_turn_id === row.id);
      if (!assistantRow) throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
      exchanges.push({ userTurn: turnOf(row), assistantTurn: turnOf(assistantRow), stranded: row.stranded === true });
    }
    return exchanges;
  }

  async readSemanticFailureHistory(request: { userId: string; sourceTurnId: string }): Promise<SemanticFailureHistory> {
    const rows = await this.serviceApi.rpc<{ paid_failures: number; latest_class: SemanticFailureClass | null }[]>('server_read_semantic_failure_history_v1', {
      p_user_id: request.userId, p_source_turn_id: request.sourceTurnId,
    });
    const row = Array.isArray(rows) ? rows[0] : undefined;
    if (!row || !Number.isSafeInteger(row.paid_failures) || row.paid_failures < 0) throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
    return { paidFailures: row.paid_failures, latestClass: row.latest_class ?? null };
  }

  async readCognitionEvidence(request: { userId: string; evidenceIds: readonly string[] }): Promise<string> {
    // ISR-01 B-6.1 (0258): 0236's precheck, then the stop of the present interpretation writer (INTERPRETATION ACTIVE / HELD).
    const outcome = await this.serviceApi.rpc<unknown>('server_cognition_legacy_evidence_v1', {
      p_user_id: request.userId, p_responsibility: 'INTERPRETATION', p_evidence_ids: [...new Set(request.evidenceIds)],
    });
    return typeof outcome === 'string' ? outcome : 'UNAVAILABLE';
  }

  async beginRead(request: { userId: string; turnIds: readonly string[] }): Promise<{ readonly unified: boolean; readonly withheld: boolean }> {
    const begun = await this.serviceApi.rpc<{ unified?: unknown; withheld?: unknown } | null>('server_read_begin_v1', { p_user_id: request.userId, p_turn_ids: [...new Set(request.turnIds)] });
    if (typeof begun?.unified !== 'boolean' || typeof begun.withheld !== 'boolean') throw new Error('READ_BEGIN_INTEGRITY');
    return { unified: begun.unified, withheld: begun.withheld };
  }

  async recordSemanticAnalysisDiagnostics(request: SemanticAnalysisDiagnosticsRecord): Promise<void> {
    await this.serviceApi.rpc<unknown>('server_record_semantic_analysis_diagnostics_v1', {
      p_user_id: request.userId,
      p_session_id: request.sessionId,
      p_source_turn_id: request.sourceTurnId,
      p_analysis_path: request.analysisPath,
      p_outcome: request.outcome,
      p_failure_class: request.failureClass,
      p_codes: request.codes,
      p_attempt: request.attempt,
    });
  }

  async readIntegratedBatchSnapshot(request: { sessionId: string; userId: string; sourceTurnId: string; batchId: string }): Promise<IntegratedFullSemanticBatchSnapshot> {
    const rows = await this.serviceApi.rpc<unknown[]>('get_conversation_full_semantic_integrated_batch_snapshot_v1', {
      p_session_id: request.sessionId,
      p_user_id: request.userId,
      p_source_turn_id: request.sourceTurnId,
      p_batch_id: request.batchId,
    });
    return mapIntegratedFullSemanticBatchSnapshot(Array.isArray(rows) ? rows[0] : undefined);
  }

  async readRuntimeContext(request: { sessionId: string; userId: string }): Promise<ConversationSemanticRuntimeContext> {
    const rows = await this.serviceApi.rpc<unknown[]>('get_conversation_full_semantic_runtime_context_v1', {
      p_session_id: request.sessionId,
      p_user_id: request.userId,
    });
    return mapConversationSemanticRuntimeContext(Array.isArray(rows) ? rows[0] : undefined, request);
  }

  async readIdentityDossierPage(request: ThreadIdentityDossierPageRequest): Promise<ThreadIdentityDossierPage> {
    try {
      const rows = await this.serviceApi.rpc<unknown[]>('get_conversation_thread_identity_dossier_page_v1', {
        p_user_id: request.userId,
        p_expected_world_thread_identity_version: request.expectedWorldThreadIdentityVersion,
        p_after_thread_id: request.afterThreadId,
        p_limit: request.limit,
      });
      return mapThreadIdentityDossierPage(rows, request);
    } catch (error) {
      return typedStale(error);
    }
  }

  // CTKL-01 (migration 0222, Addendum D): both commits revalidate exactly their analysis inputs - current_sp and the world
  // Thread identity version - never the Same-SP event sequence, which post-response captures advance without changing any
  // input; v1 is retired (no role may call it).
  // CTKL-01 T6-B (migration 0226): both commits go through the FENCED commands, which take the Session clock first, refuse
  // a caller that does not hold the item's live claim (and a written exchange that is not the head of its session's
  // analysis order), then run 0222's v2 coordinator unchanged in the same transaction. The API calls nothing else.
  async commitFinalizedExchangeWithFullSemanticChain(request: CommitFinalizedExchangeWithFullSemanticChainRequest): Promise<FinalizedExchangeWithFullSemanticChainResult> {
    try {
      const rows = await this.serviceApi.rpc<unknown[]>(request.interpretationWriter === true ? 'server_commit_interpreted_exchange_v1' : 'server_commit_finalized_exchange_v1', {
        p_claim_token: request.claimToken ?? null,
        p_session_id: request.sessionId,
        p_user_id: request.userId,
        p_user_source_turn_id: request.userSourceTurnId,
        p_user_batch_id: request.userBatchId,
        p_user_units: wireUnits(request.userUnits),
        p_user_focus_units: request.userFocusUnits,
        p_user_thread_units: request.userThreadUnits,
        p_user_lifecycle_units: request.userLifecycleUnits,
        p_user_live_focus_units: request.userLiveFocusUnits,
        p_assistant_source_turn_id: request.assistantSourceTurnId,
        p_assistant_batch_id: request.assistantBatchId,
        p_assistant_units: wireUnits(request.assistantUnits),
        p_assistant_focus_units: request.assistantFocusUnits,
        p_assistant_thread_units: request.assistantThreadUnits,
        p_assistant_lifecycle_units: request.assistantLifecycleUnits,
        p_assistant_live_focus_units: request.assistantLiveFocusUnits,
        p_evaluator_version: request.evaluatorVersion,
        p_policy_version: request.policyVersion,
        p_segmentation_provider: request.segmentationProvider,
        p_segmentation_model: request.segmentationModel,
        p_segmentation_prompt_version: request.segmentationPromptVersion,
        p_focus_evaluator_version: request.focusEvaluatorVersion,
        p_focus_policy_version: request.focusPolicyVersion,
        p_focus_provider: request.focusProvider,
        p_focus_model: request.focusModel,
        p_focus_prompt_version: request.focusPromptVersion,
        p_focus_schema_version: request.focusSchemaVersion,
        p_thread_evaluator_version: request.threadEvaluatorVersion,
        p_thread_policy_version: request.threadPolicyVersion,
        p_thread_provider: request.threadProvider,
        p_thread_model: request.threadModel,
        p_thread_prompt_version: request.threadPromptVersion,
        p_thread_schema_version: request.threadSchemaVersion,
        p_continuity_evaluator_version: request.continuityEvaluatorVersion,
        p_continuity_policy_version: request.continuityPolicyVersion,
        p_continuity_provider: request.continuityProvider,
        p_continuity_model: request.continuityModel,
        p_continuity_prompt_version: request.continuityPromptVersion,
        p_continuity_schema_version: request.continuitySchemaVersion,
        p_lifecycle_reducer_version: request.lifecycleReducerVersion,
        p_lf_reducer_version: request.lfReducerVersion,
        p_expected_current_sp: request.expectedCurrentSp,
        p_expected_world_thread_identity_version: request.expectedWorldThreadIdentityVersion,
      });
      return mapFinalizedExchangeWithFullSemanticChainResult(Array.isArray(rows) ? rows[0] : undefined);
    } catch (error) {
      return typedExchange(error);
    }
  }

  async commitCallHalfWithFullSemanticChain(request: CommitCallHalfWithFullSemanticChainRequest): Promise<CallHalfWithFullSemanticChainResult> {
    try {
      const rows = await this.serviceApi.rpc<unknown[]>(request.interpretationWriter === true ? 'server_commit_interpreted_call_half_v1' : 'server_commit_call_analysis_half_v1', {
        p_claim_token: request.claimToken ?? null,
        p_session_id: request.sessionId,
        p_user_id: request.userId,
        p_call_id: request.callId,
        p_call_turn_index: request.callTurnIndex,
        p_half: request.half,
        p_source_turn_id: request.sourceTurnId,
        p_batch_id: request.batchId,
        p_units: wireUnits(request.units),
        p_focus_units: request.focusUnits,
        p_thread_units: request.threadUnits,
        p_lifecycle_units: request.lifecycleUnits,
        p_live_focus_units: request.liveFocusUnits,
        p_evaluator_version: request.evaluatorVersion,
        p_policy_version: request.policyVersion,
        p_segmentation_provider: request.segmentationProvider,
        p_segmentation_model: request.segmentationModel,
        p_segmentation_prompt_version: request.segmentationPromptVersion,
        p_focus_evaluator_version: request.focusEvaluatorVersion,
        p_focus_policy_version: request.focusPolicyVersion,
        p_focus_provider: request.focusProvider,
        p_focus_model: request.focusModel,
        p_focus_prompt_version: request.focusPromptVersion,
        p_focus_schema_version: request.focusSchemaVersion,
        p_thread_evaluator_version: request.threadEvaluatorVersion,
        p_thread_policy_version: request.threadPolicyVersion,
        p_thread_provider: request.threadProvider,
        p_thread_model: request.threadModel,
        p_thread_prompt_version: request.threadPromptVersion,
        p_thread_schema_version: request.threadSchemaVersion,
        p_continuity_evaluator_version: request.continuityEvaluatorVersion,
        p_continuity_policy_version: request.continuityPolicyVersion,
        p_continuity_provider: request.continuityProvider,
        p_continuity_model: request.continuityModel,
        p_continuity_prompt_version: request.continuityPromptVersion,
        p_continuity_schema_version: request.continuitySchemaVersion,
        p_lifecycle_reducer_version: request.lifecycleReducerVersion,
        p_lf_reducer_version: request.lfReducerVersion,
        p_expected_current_sp: request.expectedCurrentSp,
        p_expected_world_thread_identity_version: request.expectedWorldThreadIdentityVersion,
      });
      return mapCallHalfWithFullSemanticChainResult(Array.isArray(rows) ? rows[0] : undefined);
    } catch (error) {
      return typedCallHalf(error);
    }
  }
}
