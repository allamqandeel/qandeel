// T-03D - the FINAL post-finalization semantic establishment: B1 + B2 + B3 +
// effective Live Focus, the ONE production authority after the cutover.
//
// Turns ONE durable COMPLETED USER -> ASSISTANT finalized exchange into
// canonical Session time PLUS its reference / focus semantics PLUS the FINAL
// Thread layer PLUS the effective Live Focus, per Moment, through the
// integrated coordinator of migration 0071:
//
//   A  relation gate (zero providers, zero mutation on an invalid pair)
//   B  stable automatic batch identities (exactly T-03A2's derivation)
//   C  FINAL-chain snapshots BEFORE any provider: COMPLETE + COMPLETE is
//      canonical replay with zero calls; ABSENT + ABSENT is a new exchange;
//      every other combination fails closed with no repair and no backfill
//   D  ONE authoritative FINAL context + Session-clock token + user/world
//      Thread identity version + current effective LF, read outside any lock
//   E  USER and ASSISTANT segmentation, separately (T-03A2 semantics kept)
//   F  exact prepared CurrentCu inputs from the proposed spans (code points)
//   G  sequential whole-exchange B1 focus evaluation, no hindsight
//   H  ONE whole-exchange B1 canonicalization, then an exact split
//   I  for each CU in sequence, strictly sequential, the frozen T-03B3
//      Thread-layer walk (same-Session binding, exhaustive cross-Session
//      continuity, B2 establishment if DISTINCT_NEW, lifecycle), THEN the
//      deterministic LF reduction AFTER that CU's FINAL Thread-layer result:
//      no later CU may alter an earlier LF, and an earlier same-exchange LF
//      is the prior LF of every later CU
//   J  ONE whole-exchange Thread (B2), ONE final Thread-layer (B3) and ONE
//      LF canonicalization, then exact splits
//   K  one 0071 coordinator commit against BOTH exact tokens
//   L  the additive live delivery: LH, current LF, committed events and the
//      LF transitions of this exchange, in SP order
//
// Bounded recovery: on any evaluation / commit failure, re-read the FINAL
// snapshots first (a canonical winner is returned, partial history fails
// closed); only the two exact typed stale conditions - the Session Semantic
// Clock token and the user/world Thread identity version - earn ONE shared
// semantic re-evaluation against a re-read context and re-read dossiers. LF
// introduces no third stale authority. Segmentation is never repeated. A
// second stale failure is retryable unavailability. A generic 40001 or PT409
// never qualifies.
//
// It is a POST-FINALIZATION phase: it never marks a completed turn FAILED,
// never calls failTurn, regenerates nothing, and a technical failure is
// never reinterpreted as NONE / NO_THREAD_ACTION / DISTINCT_NEW. It surfaces
// as a retryable service-unavailable response while the durable completed
// turns stay completed; an idempotent replay re-enters establishment.
//
// LF has NO provider: the reducer is pure (D-01). The four existing lazy
// bindings (segmentation, focus, Thread, continuity) are reused exactly; no
// credential is read at construction.
//
// S8B-05 CP3 (contract v1.2, CA-05-01): a live call is established ONE HALF at
// a time, in the session's analysis order, through the half coordinator of
// migration 0191 (`establishCallHalf`). It reuses every step above for the
// one half - the same gate shape, identities, snapshots, context, segmentation,
// sequential B1 / Thread layer / LF walk, canonicalizations, tokens and bounded
// recovery - with no hindsight: a half is evaluated against the committed
// history before it and nothing after it. A text exchange's establishment
// after its reply asks for ONE shared background permit before it reads its
// context (A1 §3); its semantics and its reply are unchanged.

import { createHash } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import { CognitionKnowledgeDiscardedError } from '../cognition/cognition-discard';
import type { ConversationLiveDelivery, ConversationalUnitsCommittedWireEvent, LiveFocusTransitionWireEvent } from '@andeel/runtime';
import type { ConversationTurn, OrchestratedTurnResult } from '../conversation/conversation.types';
import { assertForegroundProviderBudget, enterForegroundTurnWork, ForegroundTurnDeadlineExceededError, heldForegroundTurnWorkLease } from '../conversation/foreground-turn-work';
import { ConversationUnitCommitmentService } from '../conversation-unit/conversation-unit-commitment.service';
import type { CuSegmentationBinding, CuSegmentationBindingFactory } from '../conversation-unit/conversation-temporal-establishment.service';
import { CuSegmentationProviderError } from '../conversation-unit/cu-segmentation-provider.types';
import type { SourceAnchor } from '../conversation-unit/cu-anchor-mapper';
import { changesNothing, type ReadUpdates } from '../interpretation/reading-updates';
import { CommitmentRejectedError, type CommitConversationUnitsRequest, type CommittedConversationUnitEventRow } from '../conversation-unit/conversation-unit.types';
import { automaticCommitBatchId, automaticCommitUnitId } from '../conversation-unit/deterministic-runtime-id';
import { toCommittedWireEvent } from '../conversation-unit/temporal-delivery.repository';
import { ConversationalFocusEvaluatorService, orderFinalizedExchange } from '../conversational-focus/conversational-focus-evaluator.service';
import {
  FOCUS_EVALUATOR_VERSION,
  FOCUS_POLICY_VERSION,
  FocusEvaluationRejectedError,
  type FocusTopicRelation,
  type PreparedConversationalFocusResult,
  type PriorContext,
} from '../conversational-focus/conversational-focus.types';
import { canonicalizePreparedFocusSequence } from '../conversational-focus/durable-focus-canonicalizer';
import type { CanonicalCuFocusSemanticPayload, CanonicalFocusBatchProvenance } from '../conversational-focus/durable-focus-payload.types';
import { FOCUS_RESOLUTION_PROMPT_VERSION } from '../conversational-focus/focus-resolution-provider.config';
import { FOCUS_RESOLUTION_SCHEMA_VERSION, FocusResolutionProviderError } from '../conversational-focus/focus-resolution-provider.types';
import type { FocusResolutionBinding, FocusResolutionBindingFactory } from '../conversational-focus/focus-resolution-binding';
import { StaleConversationalFocusContextError } from '../conversational-focus/conversation-focus-runtime.types';
import { assertThreadProvenanceAgreement, buildPreparedThreadCuInputs } from '../thread-establishment/conversation-thread-establishment.service';
import { ConversationThreadIntegrityError } from '../thread-establishment/conversation-thread-runtime.types';
import type { PreparedConversationalOrigin } from '../thread-establishment/durable-thread-payload.types';
import { canonicalizePreparedThreadSequence } from '../thread-establishment/durable-thread-canonicalizer';
import type { CanonicalThreadBatchProvenance } from '../thread-establishment/durable-thread-payload.types';
import { THREAD_ESTABLISHMENT_PROMPT_VERSION } from '../thread-establishment/thread-establishment-provider.config';
import { THREAD_ESTABLISHMENT_SCHEMA_VERSION, ThreadEstablishmentProviderError } from '../thread-establishment/thread-establishment-provider.types';
import type { ThreadEstablishmentBinding, ThreadEstablishmentBindingFactory } from '../thread-establishment/thread-establishment-binding';
import {
  THREAD_ESTABLISHMENT_EVALUATOR_VERSION,
  THREAD_ESTABLISHMENT_POLICY_VERSION,
  ThreadEstablishmentRejectedError,
  type PreparedThreadEstablishmentResult,
} from '../thread-establishment/thread-establishment.types';
import { assertContinuityProvenanceAgreement, ThreadLayerWalk } from '../thread-lifecycle/conversation-thread-lifecycle-establishment.service';
import { sessionThreadStates } from '../thread-lifecycle/conversation-thread-lifecycle-runtime-mapper';
import {
  ConversationThreadLifecycleIntegrityError,
  StaleThreadIdentityContextError,
} from '../thread-lifecycle/conversation-thread-lifecycle-runtime.types';
import { canonicalizePreparedThreadLayerSequence, type PreparedThreadLayerDecision } from '../thread-lifecycle/durable-thread-lifecycle-canonicalizer';
import type { CanonicalThreadLifecycleBatchProvenance } from '../thread-lifecycle/durable-thread-lifecycle-payload.types';
import type { ThreadContinuityBinding, ThreadContinuityBindingFactory } from '../thread-lifecycle/thread-continuity-binding';
import { THREAD_CONTINUITY_PROMPT_VERSION } from '../thread-lifecycle/thread-continuity-provider.config';
import { THREAD_CONTINUITY_SCHEMA_VERSION, ThreadContinuityProviderError } from '../thread-lifecycle/thread-continuity-provider.types';
import { THREAD_CONTINUITY_EVALUATOR_VERSION, ThreadContinuityRejectedError } from '../thread-lifecycle/thread-continuity.types';
import { THREAD_LIFECYCLE_POLICY_VERSION, THREAD_LIFECYCLE_REDUCER_VERSION, ThreadLifecycleRejectedError } from '../thread-lifecycle/thread-lifecycle.types';
import { UNGATED_BACKGROUND_PERMITS, type BackgroundPermitGate } from '../live-analysis/background-permits';
import type { ConversationSemanticRuntimeBoundary } from './conversation-semantic-runtime.repository';
import {
  CallHalfOrderError,
  ConversationSemanticIntegrityError,
  ConversationSemanticUnavailableError,
  MAX_SEMANTIC_STALE_CONTEXT_RETRIES,
  type CallHalf,
  type CallHalfWithFullSemanticChainResult,
  type CommitCallHalfWithFullSemanticChainRequest,
  type ConversationSemanticRuntimeContext,
  type FinalizedExchangeWithFullSemanticChainResult,
  type IntegratedFullSemanticBatchSnapshot,
  type StoredLiveFocusTransition,
} from './conversation-semantic-runtime.types';
import { canonicalizePreparedLiveFocusSequence, type PreparedLiveFocusDecision } from './durable-live-focus-canonicalizer';
import { LiveFocusCanonicalizationError, type CanonicalLiveFocusBatchProvenance, type CanonicalLiveFocusPayload } from './durable-live-focus-payload.types';
import { reduceLiveFocus } from './live-focus-reducer';
import { LIVE_FOCUS_REDUCER_VERSION, LiveFocusRejectedError, type EffectiveLiveFocus } from './live-focus.types';
import { toLiveFocusTransitionWireEvent, toLiveFocusWireValue } from './live-focus-wire';
import type { FocusEvaluationMode } from '../conversational-focus/conversational-focus-evaluator.service';
import { PAID_SEMANTIC_ATTEMPTS, PROVIDER_FREE_AFTER, diagnosticCodes, semanticFailureClass, type SemanticFailureClass } from './semantic-failure-class';
// ISR-01 Stage 2 (WP2.1): the ONE interpretation that, for a person whose INTERPRETATION responsibility is ACTIVE, answers
// what the three judges above answer - through their own three provider interfaces, so every frozen validator, reducer
// and the atomic commit keep their guarantees.
import { interpretationJudges } from '../interpretation/interpretation-judges';
import { cognitiveOutcomeOf, isOwed } from '../interpretation/interpretation-outcome';
import { loadInterpretationBrainConfig } from '../interpretation/interpretation-provider.config';
import type { InterpretationContextInput, InterpretationRuntime, InterpretedItem } from '../interpretation/interpretation-runtime';
import { compareWithLegacy, interpretationKnowledge, type LegacyUnitDecision } from '../interpretation/interpretation-shadow';
import type { ValidatedSignalSubject } from '../interpretation/interpretation-validator';
import { consolidationTriggers } from '../interpretation/interpretation-signals';
import { InterpretationProviderError } from '../interpretation/interpretation.types';

/** The prepared, provider-independent segmentation of one half of the exchange. */
interface SegmentedHalf {
  readonly turn: ConversationTurn;
  readonly batch: CommitConversationUnitsRequest;
  readonly sourceFrontier: number;
}

/** The semantic result of ONE half, split from its sequence by its exact CU count. */
interface EvaluatedHalf {
  readonly focusUnits: readonly CanonicalCuFocusSemanticPayload[];
  readonly threadUnits: ReturnType<typeof canonicalizePreparedThreadSequence>['units'];
  readonly lifecycleUnits: ReturnType<typeof canonicalizePreparedThreadLayerSequence>['units'];
  readonly liveFocusUnits: readonly CanonicalLiveFocusPayload[];
}

/** The provenance of one evaluation, identical for every half it produced. */
interface EvaluationProvenance {
  readonly focusProvenance: CanonicalFocusBatchProvenance;
  readonly threadProvenance: CanonicalThreadBatchProvenance;
  readonly lifecycleProvenance: CanonicalThreadLifecycleBatchProvenance;
  readonly liveFocusProvenance: CanonicalLiveFocusBatchProvenance;
}

/** S8B-05 CP3: the analysis item a call half belongs to (migration 0191's queue key). */
export interface CallHalfItem {
  readonly callId: string;
  readonly callTurnIndex: number;
  readonly half: CallHalf;
}

/** S8B-05 CP3: one established call half - committed now, or replayed from storage - and its additive live delivery. */
export interface CallHalfEstablishment {
  readonly outcome: 'COMMITTED' | 'REPLAYED';
  readonly delivery: ConversationLiveDelivery;
}

/**
 * INTEL-RECOVERY-01: how one establishment runs. PROVIDER_FREE asks no provider: every unit is kept whole and recorded as
 * uncertain (the bounded completion of a paid or internal failure). `analysisPath` and `attempt` only label the
 * content-free diagnostics.
 */
export interface SemanticEstablishmentOptions {
  readonly mode?: FocusEvaluationMode;
  readonly analysisPath?: 'TEXT' | 'CALL_HALF' | 'CALL_EXCHANGE';
  readonly attempt?: number;
  /**
   * CTKL-01 T6-B (migration 0226): the call analysis worker's claim token for the item it establishes. The commit is
   * fenced by it: a worker whose claim lapsed or was transferred commits nothing (CallHalfOrderError NOT_HOLDER).
   * Absent on the written request path.
   */
  readonly claimToken?: string;
}

/** INTEL-RECOVERY-01: the content-free codes one establishment collected (whole-turn units, focus repairs, holds). */
class DiagnosticNotes {
  readonly codes: string[] = [];
  /**
   * INTEL-RECOVERY-01 (C1 / C2 / D1): what the LAST evaluation understood about Threads - the name and relations of each
   * Thread it established, and the relation discoveries or corrections its focus judgements made - each with the unit
   * whose words made it clear. Replaced, never appended, by every evaluation, so a stale-context re-evaluation leaves only
   * its own.
   */
  understood: readonly PositionedUnderstanding[] = [];
  /**
   * ISR-01 Stage 2 (WP2.1): who judges this item. LEGACY - the three present judges, exactly as before (every person
   * today). SHADOW - the present judges write; the ONE interpretation then reads the same item and only its comparison is
   * recorded. ACTIVE - the ONE interpretation judges and the interpretation writer commits. Decided once per establishment
   * from the person's activation mode (0235); a provider-free completion is always LEGACY (nothing judges).
   */
  use: InterpretationUse = 'LEGACY';
  /** ACTIVE: what the LAST evaluation's interpretation read and what the frozen chain made of it. Replaced by every evaluation. */
  interpreted: InterpretedEvaluation | null = null;
  /**
   * ISR-01 Stage 2 (WP2.1): the interpretation this establishment already PAID for, and the digest of the input it read.
   * A stale-context re-evaluation whose rebuilt input is identical reuses it (the model's own answer to this exact
   * input); any difference in the input asks again. Lives only as long as this one establishment.
   */
  paidInterpretation: { readonly inputDigest: string; readonly item: InterpretedItem } | null = null;
  /** SHADOW: the exact input the present judges saw, and what they decided, for the comparison after the commit. */
  shadow: ShadowEvaluation | null = null;
  /** A call half under establishment: the numbered call turn whose provisional live reading the interpretation may see. */
  callHalf: CallHalfItem | null = null;
  /** ISR-01 Stage 5, Step 2: the person's knowledge is on the unified path - one request finds the units and reads them. */
  unified = false;
  /** Step 2: what the unified reading of this item found changed in the stored knowledge; applied after the commit. */
  updates: ReadUpdates | null = null;
  add(code: string): void { this.codes.push(code); }
}

/** Stage 6A (0303): each focus of the conversation with the topic it belongs to now (what a reading is shown), not the one it was bound to. */
const currentTopics = (context: ConversationSemanticRuntimeContext) =>
  context.sessionFocusThreadBindings.map((binding) => ({ emergingFocusId: binding.emergingFocusId, threadId: binding.currentThreadId ?? binding.threadId }));

export type InterpretationUse = 'LEGACY' | 'SHADOW' | 'ACTIVE';

/** ISR-01 Stage 2: one ACTIVE evaluation - the interpretation, and the Thread each unit ended on in the frozen chain. */
interface InterpretedEvaluation {
  readonly item: InterpretedItem;
  readonly sourceTurnId: string;
  readonly unitThreads: readonly LegacyUnitDecision[];
  readonly heldCodes: readonly string[];
}

/** ISR-01 Stage 2: one SHADOW evaluation - the interpretation's input, and what the present judges decided per unit. */
interface ShadowEvaluation {
  readonly input: InterpretationContextInput;
  readonly legacy: readonly LegacyUnitDecision[];
}

/** INTEL-RECOVERY-01 (D1): one understanding about a Thread and the committed unit whose words made it clear. */
interface PositionedUnderstanding {
  readonly cuId: string;
  readonly threadId: string;
  readonly topicName: string | null;
  readonly relations: readonly { readonly relatedThreadId: string; readonly relation: string }[];
  readonly promptVersion: string;
}

/**
 * INTEL-RECOVERY-01: the failure classes a WRITTEN exchange completes provider-free at once. The input or the context is
 * the problem, not the provider, so asking it again cannot help; the exchange is kept, uncertain, instead of refused.
 */
const TEXT_PROVIDER_FREE_NOW: ReadonlySet<SemanticFailureClass> = new Set(['INTERNAL', 'STALE']);

/** CTKL-01 T6-B R3: what a request states about an exchange the durable analysis order owns. */
type QueuedStatement = Pick<OrchestratedTurnResult, 'semanticEstablishment' | 'temporal'>;

/**
 * TASK 11 (PO directive: the next message never waits for the previous message's knowledge analysis). `handOffToAnalysisOrder`:
 * a completed written exchange that is not yet established is handed to the session's durable analysis order (0221) and the
 * request answers PENDING at once, with no provider call; the call analysis worker establishes it, in order. OFF unless the
 * wiring says a worker drains that order in this process (ConversationModule: callAnalysisWorkerEnabled) - with no worker
 * the request establishes inline, exactly as before, so nothing is left undrained.
 */
export interface SemanticEstablishmentWiring {
  readonly handOffToAnalysisOrder?: boolean;
  /**
   * ISR-01 Stage 2 (WP2.1): the unified interpretation. Absent (unit tests, a process that does not compose it): every
   * person is judged by the present three judges, exactly as before. Present: the person's INTERPRETATION activation mode
   * (0235; LEGACY for everyone until an operator changes it) decides - see `DiagnosticNotes.use`.
   */
  readonly interpretation?: InterpretationRuntime;
  /**
   * ISR-01 Stage 2 (P-2): the longest ONE interpretation can take (its provider timeout, asked at most twice). Inside a
   * request (the exceptional inline path of `establish`) an interpretation is asked only while that much of the request's
   * foreground deadline is left; otherwise it is not asked at all and the exchange is handed to the durable order, owed.
   * Absent (unit tests): only a deadline that has already passed refuses. Inert outside a request (the analysis worker).
   */
  readonly interpretationWorstCaseMs?: () => number;
}

/**
 * ISR-01 Stage 2 (P-2): one interpretation is ONE model call with ONE possible re-ask (InterpretationRuntime.interpret) and
 * no transport retry, so it ends within twice its configured timeout. Configuration that cannot be read answers the
 * longest the configuration allows (60 s per call), never a shorter guess. The environment is the caller's (the module,
 * the composition root): the runtime reads no credential or configuration of its own.
 */
export function interpretationWorstCaseMs(environment: NodeJS.ProcessEnv): number {
  try {
    return 2 * loadInterpretationBrainConfig(environment).timeoutMs;
  } catch {
    return 2 * 60_000;
  }
}

/** S8B-05 CP3 (A1 §3): how long a text exchange's establishment waits for a shared background permit before deferring. */
export const TEXT_SEMANTIC_PERMIT_WAIT_MS = 5_000;

/** The whole-exchange semantic result, already split by exact USER / ASSISTANT counts. */
interface EvaluatedExchange {
  readonly userFocusUnits: readonly CanonicalCuFocusSemanticPayload[];
  readonly assistantFocusUnits: readonly CanonicalCuFocusSemanticPayload[];
  readonly userThreadUnits: ReturnType<typeof canonicalizePreparedThreadSequence>['units'];
  readonly assistantThreadUnits: ReturnType<typeof canonicalizePreparedThreadSequence>['units'];
  readonly userLifecycleUnits: ReturnType<typeof canonicalizePreparedThreadLayerSequence>['units'];
  readonly assistantLifecycleUnits: ReturnType<typeof canonicalizePreparedThreadLayerSequence>['units'];
  readonly userLiveFocusUnits: readonly CanonicalLiveFocusPayload[];
  readonly assistantLiveFocusUnits: readonly CanonicalLiveFocusPayload[];
  readonly focusProvenance: CanonicalFocusBatchProvenance;
  readonly threadProvenance: CanonicalThreadBatchProvenance;
  readonly lifecycleProvenance: CanonicalThreadLifecycleBatchProvenance;
  readonly liveFocusProvenance: CanonicalLiveFocusBatchProvenance;
}

/** One turn of the item under establishment. */
interface ItemPart { readonly turn: ConversationTurn; readonly batchId: string; readonly frontier: number; readonly liveCallHalf?: CallHalf }

/** The WHOLE input, byte for byte: the units, the prior context, the attention history, the bindings, the call half. */
const digestOf = (input: InterpretationContextInput): string => createHash('sha256').update(JSON.stringify(input)).digest('hex');

export class ConversationSemanticEstablishmentService {
  private segmentation: CuSegmentationBinding | undefined;
  private focus: FocusResolutionBinding | undefined;
  private thread: ThreadEstablishmentBinding | undefined;
  private continuity: ThreadContinuityBinding | undefined;

  constructor(
    private readonly repository: ConversationSemanticRuntimeBoundary,
    private readonly createSegmentationBinding: CuSegmentationBindingFactory,
    private readonly createFocusBinding: FocusResolutionBindingFactory,
    private readonly createThreadBinding: ThreadEstablishmentBindingFactory,
    private readonly createContinuityBinding: ThreadContinuityBindingFactory,
    // S8B-05 CP3 (A1 §3): the shared background permits; a runtime without them (unit tests) is ungated.
    private readonly permits: BackgroundPermitGate = UNGATED_BACKGROUND_PERMITS,
    // TASK 11: OFF by default (unit tests, a process with no worker): the request establishes inline.
    private readonly wiring: SemanticEstablishmentWiring = {},
  ) {}

  /**
   * The same entry shape as T-03A2: a result that is not yet a completed pair
   * is returned untouched; a completed pair gains the additive `temporal`
   * delivery. A failure surfaces as a retryable service-unavailable response;
   * it never touches the conversation lifecycle.
   */
  async establish(userId: string, result: OrchestratedTurnResult): Promise<OrchestratedTurnResult> {
    const { userTurn, assistantTurn } = result;
    if (!assistantTurn) return result;
    if (userTurn.status !== 'COMPLETED' || assistantTurn.status !== 'COMPLETED') return result;
    try {
      // INTEL-RECOVERY-01 (QRE-01 P16): one analysis order for written and spoken messages. A written exchange that
      // completes while earlier items of its session (a call's halves) are still open joins the END of that order; the
      // call analysis worker establishes it after them, so it is never analysed ahead of them, nor with their hindsight.
      const deferred = await this.deferBehindOpenItems(userId, userTurn, assistantTurn);
      if (deferred) return { ...result, ...deferred };
      // TASK 11: the request does not wait for this exchange's analysis. Not yet established: the durable order takes it
      // (with every earlier unestablished written exchange, oldest first) and the worker establishes it; the answer is the
      // reply, PENDING. Anything else (already stored, not owned, refused, unavailable, OFF) continues inline below.
      const handedOff = await this.handOff(userId, userTurn, assistantTurn);
      if (handedOff) return { ...result, ...handedOff };
      // ISR-01 Stage 2 (P-2): from here the request itself is the executor - the EXCEPTIONAL path (no worker in this
      // process, or the order did not take the exchange). It is bounded by the request's foreground deadline for every
      // judge: the four present ones through their guarded bindings (PROD-SEC-02), the unified interpretation through
      // `interpret`, which is not even started unless it can END inside the deadline. Refused, nothing is asked and
      // nothing is committed: the catch below hands this exchange, with every earlier unestablished one, oldest first, to
      // the durable order (PENDING) - owed, never lost, never out of order, never with hindsight.
      // INTEL-RECOVERY-01 (C3): an earlier written exchange of this session that a provider failure left unanalysed is
      // analysed FIRST, in order, so it is never lost and never overtaken. If it still cannot be analysed, this one waits
      // with it (the same retryable unavailability) - nothing is analysed out of order or with hindsight.
      await this.catchUpWrittenExchanges(userId, userTurn);
      return { ...result, temporal: await this.establishWritten(userId, userTurn, assistantTurn), semanticEstablishment: 'COMPLETED' };
    } catch (error) {
      // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221, QAN-BL-INTEL-13): the failed exchange (with every earlier unestablished one of
      // its session) is handed to the durable analysis order, so it is established whether or not the person ever sends
      // another message. Once it is durably owned, the request answers like the deferral above: the reply, no temporal.
      // T6-B5 (PO Q5): a success that says so (PENDING) only when the durable acceptance landed; otherwise the 503 below.
      const recovered = await this.recoverDurably(userId, userTurn, assistantTurn);
      if (recovered) return { ...result, ...recovered };
      if (error instanceof ConversationSemanticIntegrityError || error instanceof ConversationThreadLifecycleIntegrityError || error instanceof ConversationThreadIntegrityError) {
        throw new ServiceUnavailableException('Conversation semantic establishment failed an integrity check.', { cause: error });
      }
      throw new ServiceUnavailableException('Conversation semantic establishment is unavailable.', { cause: error });
    }
  }

  /**
   * TASK 11: the hand-off of a not-yet-established written exchange to the durable analysis order, or null when the request
   * must establish it itself. It asks no provider and never throws. Null when the hand-off is OFF; when the exchange is
   * already stored (the inline path replays it, zero providers) or its stored state cannot be read or is partial (the inline
   * path fails closed as before); and when the order did not take it - another request's live work lease (IN_PROGRESS:
   * nothing was queued, so PENDING would be untrue), ALREADY_ESTABLISHED, a live call, an enqueue that did not land.
   */
  private async handOff(userId: string, userTurn: ConversationTurn, assistantTurn: ConversationTurn): Promise<QueuedStatement | null> {
    if (this.wiring.handOffToAnalysisOrder !== true) return null;
    try {
      if (await this.replayStored(userId, userTurn, assistantTurn) !== null) return null;
    } catch {
      return null;
    }
    return this.recoverDurably(userId, userTurn, assistantTurn);
  }

  /**
   * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221): true when the durable order now owns the exchange (ENQUEUED, or ALREADY_QUEUED).
   * The request names its own work lease, so the database passes over it. Anything else (another request still working,
   * an exchange already established, a live call, an enqueue that did not land) keeps today's retryable unavailability.
   */
  private async recoverDurably(userId: string, userTurn: ConversationTurn, assistantTurn: ConversationTurn): Promise<QueuedStatement | null> {
    const enqueue = this.repository.enqueueTextExchangeRecovery?.bind(this.repository);
    if (!enqueue) return null;
    let outcome: string;
    try {
      outcome = await enqueue({
        userId, sessionId: userTurn.session_id, userTurnId: userTurn.id, assistantTurnId: assistantTurn.id,
        ownWorkLeaseId: heldForegroundTurnWorkLease(userTurn.id),
      });
    } catch {
      return null;
    }
    if (outcome === 'ENQUEUED') return this.pending(userId, userTurn);
    if (outcome !== 'ALREADY_QUEUED') return null;
    try {
      return await this.queuedStatement(userId, userTurn, assistantTurn);
    } catch {
      // The state could not be read or replayed: not stated at all (the retryable unavailability below), never guessed.
      return null;
    }
  }

  /** INTEL-RECOVERY-01: the exchange joined (or was already in) the session's analysis order - stated accurately. */
  private async deferBehindOpenItems(userId: string, userTurn: ConversationTurn, assistantTurn: ConversationTurn): Promise<QueuedStatement | null> {
    const defer = this.repository.deferTextExchangeToAnalysisOrder?.bind(this.repository);
    if (!defer) return null;
    const outcome = await defer({ userId, sessionId: userTurn.session_id, userTurnId: userTurn.id, assistantTurnId: assistantTurn.id });
    if (outcome === 'NOT_DEFERRED') return null;
    if (outcome === 'DEFERRED') return this.pending(userId, userTurn);
    return this.queuedStatement(userId, userTurn, assistantTurn);
  }

  /** The order owns the exchange and has not established it yet: PENDING, recorded as DEFERRED (codes only). */
  private async pending(userId: string, userTurn: ConversationTurn): Promise<QueuedStatement> {
    await this.record(userId, userTurn, 'TEXT', 'DEFERRED', null, [], null);
    return { semanticEstablishment: 'PENDING' };
  }

  /**
   * CTKL-01 T6-B R3 (review B5): ALREADY_QUEUED names an item in ANY state, so its state is read. COMPLETE: the stored
   * establishment is replayed from storage (zero provider calls; a replay that would need a provider is refused, never
   * run) and stated COMPLETED with its temporal. ABANDONED_INTEGRITY: it will never be established - stated ABANDONED, not
   * PENDING. Every other state is genuinely pending.
   */
  private async queuedStatement(userId: string, userTurn: ConversationTurn, assistantTurn: ConversationTurn): Promise<QueuedStatement> {
    const read = this.repository.readTextExchangeAnalysisState?.bind(this.repository);
    const state = read ? await read({ userId, sessionId: userTurn.session_id, userTurnId: userTurn.id }) : 'PENDING';
    if (state === 'COMPLETE') {
      const temporal = await this.replayStored(userId, userTurn, assistantTurn);
      if (temporal) return { semanticEstablishment: 'COMPLETED', temporal };
      throw new ConversationSemanticIntegrityError('INCOMPLETE_FULL_SEMANTIC_CAPTURE');
    }
    if (state === 'ABANDONED_INTEGRITY') return { semanticEstablishment: 'ABANDONED' };
    return this.pending(userId, userTurn);
  }

  /** The stored, canonical establishment of a completed exchange, or null: it reads storage only and never asks a provider. */
  private async replayStored(userId: string, userTurn: ConversationTurn, assistantTurn: ConversationTurn): Promise<ConversationLiveDelivery | null> {
    assertFinalizedExchangeRelation(userTurn, assistantTurn);
    const snapshots = await this.readSnapshots(userId, userTurn, assistantTurn, automaticCommitBatchId(userTurn.id), automaticCommitBatchId(assistantTurn.id));
    return this.canonicalDelivery(userTurn.session_id, snapshots) ?? null;
  }

  /**
   * INTEL-RECOVERY-01: the written path. A failure whose cause is ANDEEL's own input or a context that kept moving is
   * not retried against the provider: the exchange is completed provider-free at once (kept whole, uncertain). An
   * outage or a paid provider failure stays a retryable unavailability, as before.
   */
  private async establishWritten(userId: string, userTurn: ConversationTurn, assistantTurn: ConversationTurn): Promise<ConversationLiveDelivery> {
    try {
      return await this.establishExchange(userId, userTurn, assistantTurn, { analysisPath: 'TEXT' });
    } catch (error) {
      // CTKL-01 T6-B (0226): an order refusal (the exchange belongs to the durable order, or an earlier item is open) is
      // never retried here, provider-free or otherwise: the request hands the exchange to the order (recoverDurably).
      if (error instanceof CallHalfOrderError) throw error;
      const failureClass = semanticFailureClass(error);
      if (!TEXT_PROVIDER_FREE_NOW.has(failureClass) && !(await this.paidAttemptsSpent(userId, userTurn, failureClass))) throw error;
      return this.establishExchange(userId, userTurn, assistantTurn, { analysisPath: 'TEXT', mode: 'PROVIDER_FREE' });
    }
  }

  /**
   * INTEL-RECOVERY-01 (C3): a written exchange whose provider answer was refused or timed out `PAID_SEMANTIC_ATTEMPTS`
   * times (counted from its own content-free diagnostics) is completed provider-free: kept whole and uncertain, never
   * asked again and never lost. An unreachable provider is never counted - it is waited for, unpaid.
   */
  /**
   * ISR-01 WP1.0 (migration 0236): analysis the write fence would refuse - a turn of a paused or not-permitted period, an
   * epoch a later command changed, a barred conversation - asks no provider. It completes PROVIDER_FREE: its units are kept
   * whole with the explicit uncertain outcome and nothing of the interpretation layers is recorded (no backfill later: a
   * retry, a recovery reader or the call queue meets the same answer). Unanswerable is a refusal (fail-closed). A precheck
   * only: the commit's own fence decides, in its own transaction.
   */
  private async cognitionMode(userId: string, evidenceIds: readonly string[], mode: FocusEvaluationMode, notes: DiagnosticNotes): Promise<FocusEvaluationMode> {
    const read = this.repository.readCognitionEvidence?.bind(this.repository);
    if (mode === 'PROVIDER_FREE' || !read) return mode;
    // ISR-01 Stage 5 (0297): the reading begins now (evidence said before a forgetting may be read by work begun after it), and
    // a message holding withheld words is never read: it is kept whole, provider-free. Unanswerable: the same.
    const begun = this.repository.beginRead ? await this.repository.beginRead({ userId, turnIds: evidenceIds }).catch(() => null) : { unified: false, withheld: false };
    if (begun === null || begun.withheld) {
      notes.add('COGNITION_NOT_PERMITTED');
      return 'PROVIDER_FREE';
    }
    notes.unified = begun.unified;
    const outcome = await read({ userId, evidenceIds }).catch(() => 'UNAVAILABLE');
    // ISR-01 Stage 2 (WP2.1): who judges. The precheck answered for the PRESENT writer; the person's INTERPRETATION mode
    // (0235) says whether the ONE interpretation only watches (SHADOW: the present writer still writes) or judges and
    // writes (ACTIVE: the present writer is stopped - 0252 - and the precheck says exactly that, every consent, epoch and
    // suppression check having passed before it). HELD, an unreadable mode, or no interpretation composed: as before.
    const interpretation = this.wiring.interpretation;
    if (outcome === 'PROCEED') {
      if (interpretation && (await interpretation.mode(userId).catch(() => 'HELD')) === 'SHADOW') notes.use = 'SHADOW';
      return mode;
    }
    if (outcome === 'DISCARD_LEGACY_WRITER_STOPPED' && interpretation && this.repository.interpretationWriter === true
      && (await interpretation.mode(userId).catch(() => 'HELD')) === 'ACTIVE') {
      notes.use = 'ACTIVE';
      return mode;
    }
    notes.add('COGNITION_NOT_PERMITTED');
    return 'PROVIDER_FREE';
  }

  private async paidAttemptsSpent(userId: string, turn: ConversationTurn, failureClass: SemanticFailureClass): Promise<boolean> {
    if (!PROVIDER_FREE_AFTER.has(failureClass)) return false;
    const read = this.repository.readSemanticFailureHistory?.bind(this.repository);
    if (!read) return false;
    const history = await read({ userId, sourceTurnId: turn.id }).catch(() => null);
    return history !== null && history.paidFailures >= PAID_SEMANTIC_ATTEMPTS;
  }

  /**
   * INTEL-RECOVERY-01 (C3): the written path's recovery of unanalysed knowledge. A text session has no call queue, so a
   * written exchange a provider failure left unanalysed was dropped from understanding unless the client replayed it.
   * Now every later exchange of the session first analyses the earlier ones, oldest first, through the same written path
   * (the same three paid attempts, then provider-free). It is triggered only by the person's own next message: there is
   * no timer, no periodic retry, and an unreachable provider costs nothing.
   *
   * D2 (the Product Owner's final decisions): an exchange STRANDED behind a later analysed one can no longer be analysed
   * in its own historical place - that would be understanding it earlier than ANDEEL did. It is kept now, whole and
   * uncertain, at the current semantic position, with no provider call (its words, its turns and their order are
   * untouched). Its knowledge is acquired when later conversation makes it relevant: the next judgement sees its units as
   * kept but not understood and may understand them from its own words, at its own position (prompt v3 / v4), with the
   * earlier units as evidence. Nothing forces that, and an exchange nothing returns to simply stays unresolved.
   */
  private async catchUpWrittenExchanges(userId: string, userTurn: ConversationTurn): Promise<void> {
    const read = this.repository.readUnanalysedWrittenExchanges?.bind(this.repository);
    if (!read) return;
    for (const earlier of await read({ userId, sessionId: userTurn.session_id, beforeUserTurnId: userTurn.id })) {
      if (earlier.stranded) {
        await this.establishExchange(userId, earlier.userTurn, earlier.assistantTurn, { analysisPath: 'TEXT', mode: 'PROVIDER_FREE' });
        continue;
      }
      await this.establishWritten(userId, earlier.userTurn, earlier.assistantTurn);
    }
  }

  /**
   * `backgroundPermitHeld`: S8B-05 CP3, the call analysis worker establishing a pre-call exchange (O3b) already holds
   * this unit's background permit, so the text path's own permit is not asked for twice.
   */
  async establishExchange(
    userId: string,
    userTurn: ConversationTurn,
    assistantTurn: ConversationTurn,
    options: { readonly backgroundPermitHeld?: boolean } & SemanticEstablishmentOptions = {},
  ): Promise<ConversationLiveDelivery> {
    // A. The ONE relation gate, including both COMPLETED statuses: before any
    // read, any binding construction, any provider call and any write. It
    // throws outside the try, so an invalid pair is never unavailability.
    assertFinalizedExchangeRelation(userTurn, assistantTurn);
    const notes = new DiagnosticNotes();
    const path = options.analysisPath ?? 'TEXT';
    try {
      const delivery = await this.run(userId, userTurn, assistantTurn, options.backgroundPermitHeld === true, options.mode ?? 'PROVIDER', notes, options.claimToken);
      await this.recordEstablished(userId, userTurn, path, options, notes);
      return delivery;
    } catch (error) {
      return await this.recordFailure(userId, userTurn, path, options, notes, error);
    }
  }

  /** INTEL-RECOVERY-01: content-free diagnostics of an established analysis, written only when there is something to say. */
  private async recordEstablished(userId: string, turn: ConversationTurn, path: NonNullable<SemanticEstablishmentOptions['analysisPath']>,
    options: SemanticEstablishmentOptions, notes: DiagnosticNotes): Promise<void> {
    if (options.mode === 'PROVIDER_FREE') {
      notes.add('PROVIDER_FREE_COMPLETION');
      await this.recordOwedInterpretation(userId, turn);
    }
    if (notes.codes.length === 0) return;
    await this.record(userId, turn, path, 'ESTABLISHED', null, notes.codes, options.attempt ?? null);
  }

  /** INTEL-RECOVERY-01: classifies the failure truthfully, records its class (codes only), and rethrows it. */
  private async recordFailure(userId: string, turn: ConversationTurn, path: NonNullable<SemanticEstablishmentOptions['analysisPath']>,
    options: SemanticEstablishmentOptions, notes: DiagnosticNotes, error: unknown): Promise<never> {
    let classified: unknown = error;
    try {
      classifyEstablishmentFailure(error);
    } catch (thrown) {
      classified = thrown;
    }
    if (!(classified instanceof CallHalfOrderError)) {
      await this.record(userId, turn, path, 'FAILED', semanticFailureClass(classified), notes.codes, options.attempt ?? null);
      // ISR-01 Stage 2 (WP2.5): an ACTIVE person's interpretation that a provider failed is recorded as failed and owed,
      // and the database's automatic-hold rule counts it (0241); a consent refusal is its own outcome and never counts.
      if (notes.use === 'ACTIVE' && error instanceof FocusResolutionProviderError && error.code !== 'PROVIDER_NOT_COVERED') {
        await this.wiring.interpretation?.recordFailure({ userId, sessionId: turn.session_id, sourceTurnId: turn.id, reasonCode: `INTERPRETATION_${error.code}`.slice(0, 64) },
          error);
      }
    } else if (classified.reason === 'NOT_HOLDER' && options.claimToken !== undefined && (options.mode ?? 'PROVIDER') === 'PROVIDER') {
      // CTKL-01 T6-B R3 (review item 7): the worker's claim was lost while this attempt asked the provider - a paid attempt
      // that ran out of time, recorded as such so the paid bound (provider-free completion) applies to it. An ORDER refusal
      // (OUT_OF_ORDER, or a written request's NOT_HOLDER) is never a failure and records nothing.
      notes.add('CALL_ANALYSIS_CLAIM_LOST');
      await this.record(userId, turn, path, 'FAILED', 'PROVIDER_TIMEOUT', notes.codes, options.attempt ?? null);
    }
    throw classified;
  }

  /**
   * ISR-01 Stage 2 (WP2.5, CA-07): an item of an ACTIVE person completed provider-free - its units are kept whole and
   * uncertain because the paid-attempt bound was reached (or its place in the order was lost). That is not "understood
   * nothing": the outcome is FAILED_OWED and the item is offered to consolidation, which may still understand it from its
   * own words within its own bounded attempts. Never an endless retry; never fails the completion it follows.
   */
  private async recordOwedInterpretation(userId: string, turn: ConversationTurn): Promise<void> {
    const interpretation = this.wiring.interpretation;
    if (!interpretation || this.repository.interpretationWriter !== true) return;
    try {
      if ((await interpretation.mode(userId)) !== 'ACTIVE') return;
      await interpretation.recordOutcome({ userId, sessionId: turn.session_id, sourceTurnId: turn.id, mode: 'ACTIVE', outcome: 'FAILED_OWED' });
      await interpretation.enqueueConsolidation(userId, turn.session_id, [{ scopeKind: 'ITEM', scopeId: turn.id, trigger: 'OWED', signals: [] }]);
    } catch {
      // The completion stands; the owed record is offered again by the unsettled-analysis reader's next pass.
    }
  }

  /**
   * INTEL-RECOVERY-01 (C1 / C2 / D1): records what this commit's judgements understood about Threads AFTER the canonical
   * commit, each at the committed semantic position of the unit whose words made it clear - never earlier, so Replay keeps
   * no hindsight. A name's first record wins; a relation is appended only when it changes the pair's understanding (an
   * equivalent judgement writes nothing). It never fails the analysis: an understanding that does not land leaves the
   * person's own grounding wording as the topic's name and is noted as a content-free code.
   */
  private async recordUnderstandings(userId: string, sessionId: string, notes: DiagnosticNotes, positions: ReadonlyMap<string, number>): Promise<void> {
    const write = this.repository.recordThreadUnderstanding?.bind(this.repository);
    if (!write) return;
    for (const { cuId, ...understanding } of notes.understood) {
      if (understanding.topicName === null && understanding.relations.length === 0) continue;
      const sp = positions.get(cuId);
      try {
        if (sp === undefined) throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
        await write({ userId, ...understanding, sessionId, sp, ...(notes.interpreted === null ? {} : { interpretationWriter: true }) });
      } catch {
        notes.add('THREAD_UNDERSTANDING_NOT_RECORDED');
      }
    }
  }

  /** Never fails the analysis it describes: a diagnostics write that does not land is dropped. */
  private async record(userId: string, turn: ConversationTurn, path: NonNullable<SemanticEstablishmentOptions['analysisPath']>,
    outcome: 'ESTABLISHED' | 'FAILED' | 'DEFERRED', failureClass: SemanticFailureClass | null, codes: readonly string[], attempt: number | null): Promise<void> {
    const write = this.repository.recordSemanticAnalysisDiagnostics?.bind(this.repository);
    if (!write) return;
    await write({ userId, sessionId: turn.session_id, sourceTurnId: turn.id, analysisPath: path, outcome, failureClass, codes: diagnosticCodes(codes), attempt })
      .catch(() => undefined);
  }

  private async run(userId: string, userTurn: ConversationTurn, assistantTurn: ConversationTurn, backgroundPermitHeld: boolean,
    mode: FocusEvaluationMode, notes: DiagnosticNotes, claimToken?: string): Promise<ConversationLiveDelivery> {
    // B. Stable automatic identities: technical idempotency, exactly T-03A2's.
    const userBatchId = automaticCommitBatchId(userTurn.id);
    const assistantBatchId = automaticCommitBatchId(assistantTurn.id);

    // C. FINAL-chain snapshots before any provider.
    const snapshots = await this.readSnapshots(userId, userTurn, assistantTurn, userBatchId, assistantBatchId);
    const replayed = this.canonicalDelivery(userTurn.session_id, snapshots);
    if (replayed) return replayed;
    // ISR-01 WP1.0 (0236): analysis the write fence would refuse asks no provider (completed provider-free).
    const cognitionMode = await this.cognitionMode(userId, [userTurn.id, assistantTurn.id], mode, notes);

    // PROD-SEC-02: an exchange that is not yet established is provider-bearing work, so it runs only under the
    // exchange's database work lease (migration 0131). The request that generated the reply already holds it; a
    // replay must take it, and never starts a second concurrent walk of the same exchange. A deferral changes no
    // semantics: nothing was evaluated, the completed turns stay completed, and a later replay re-enters here.
    const work = await enterForegroundTurnWork(userTurn.session_id, userTurn.id);
    if (work === 'LIMITED' || work === 'IN_PROGRESS') throw new ConversationSemanticUnavailableError('FOREGROUND_WORK_DEFERRED');

    // S8B-05 CP3 (A1 §3): ONE shared background permit for this unit, before its context is read. Its timing may be
    // delayed; its semantics are not. Not granted in time: deferred exactly like PROD-SEC-02's deferral, nothing evaluated.
    const permit = backgroundPermitHeld ? null
      : await this.permits.acquire(userId, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: false, maxWaitMs: TEXT_SEMANTIC_PERMIT_WAIT_MS });
    if (!backgroundPermitHeld && permit === null) throw new ConversationSemanticUnavailableError('BACKGROUND_CAPACITY_DEFERRED');
    try {
      return await this.runEstablishment(userId, userTurn, assistantTurn, snapshots, userBatchId, assistantBatchId, cognitionMode, notes, claimToken);
    } finally {
      await permit?.release();
    }
  }

  private async runEstablishment(
    userId: string,
    userTurn: ConversationTurn,
    assistantTurn: ConversationTurn,
    snapshots: readonly [IntegratedFullSemanticBatchSnapshot, IntegratedFullSemanticBatchSnapshot],
    userBatchId: string,
    assistantBatchId: string,
    mode: FocusEvaluationMode,
    notes: DiagnosticNotes,
    claimToken?: string,
  ): Promise<ConversationLiveDelivery> {
    // D. One authoritative context, read outside any database lock.
    let context = await this.repository.readRuntimeContext({ sessionId: userTurn.session_id, userId });

    // E. Segmentation, USER and ASSISTANT separately (may run concurrently).
    // ISR-01 Stage 5, Step 2: a unified person's exchange is read once, whole (units and meaning together).
    const parts = [
      { turn: userTurn, batchId: userBatchId, frontier: snapshots[0].source_frontier },
      { turn: assistantTurn, batchId: assistantBatchId, frontier: snapshots[1].source_frontier },
    ] as const;
    let halves = await this.readItem(userId, parts, context, mode, notes) as readonly [SegmentedHalf, SegmentedHalf] | null;
    if (halves === null) {
      const userHalf = this.segment(userId, userTurn, userBatchId, snapshots[0].source_frontier, { mode, notes });
      const assistantHalf = this.segment(userId, assistantTurn, assistantBatchId, snapshots[1].source_frontier, { mode, notes });
      userHalf.catch(() => undefined);
      assistantHalf.catch(() => undefined);
      halves = await Promise.all([userHalf, assistantHalf]);
    }

    let retriesLeft = MAX_SEMANTIC_STALE_CONTEXT_RETRIES;
    let rereadsLeft = notes.unified ? 1 : 0;
    let evaluationMode = mode;
    for (;;) {
      try {
        // F -> J: prepared inputs, sequential B1, one B1 canonicalization,
        // sequential Thread layer + LF, one Thread, one final Thread-layer and
        // one LF canonicalization.
        const evaluated = await this.evaluateExchange(userTurn.session_id, userId, halves, context, evaluationMode, notes);
        // K. One integrated commit against the context's exact input versions (current_sp and the world Thread identity
        // version; CTKL-01 0222: the Same-SP sequence is no input).
        const committed = await this.repository.commitFinalizedExchangeWithFullSemanticChain({
          sessionId: userTurn.session_id,
          userId,
          userSourceTurnId: userTurn.id,
          userBatchId,
          userUnits: halves[0].batch.units,
          userFocusUnits: evaluated.userFocusUnits,
          userThreadUnits: evaluated.userThreadUnits,
          userLifecycleUnits: evaluated.userLifecycleUnits,
          userLiveFocusUnits: evaluated.userLiveFocusUnits,
          assistantSourceTurnId: assistantTurn.id,
          assistantBatchId,
          assistantUnits: halves[1].batch.units,
          assistantFocusUnits: evaluated.assistantFocusUnits,
          assistantThreadUnits: evaluated.assistantThreadUnits,
          assistantLifecycleUnits: evaluated.assistantLifecycleUnits,
          assistantLiveFocusUnits: evaluated.assistantLiveFocusUnits,
          ...segmentationProvenanceOf(halves[0].batch, halves[1].batch),
          ...evaluated.focusProvenance,
          ...evaluated.threadProvenance,
          ...evaluated.lifecycleProvenance,
          ...evaluated.liveFocusProvenance,
          expectedCurrentSp: context.token.currentSp,
          expectedWorldThreadIdentityVersion: context.worldThreadIdentityVersion,
          // CTKL-01 T6-B (0226): the worker's claim fences its commit; the written request path has none.
          ...(claimToken === undefined ? {} : { claimToken }),
          // ISR-01 Stage 2 (0270): an ACTIVE person's interpretation commits through the interpretation writer.
          ...(notes.interpreted === null ? {} : { interpretationWriter: true }),
        });
        await this.recordUnderstandings(userId, userTurn.session_id, notes,
          new Map([...committed.user_units, ...committed.assistant_units].map((unit) => [unit.id, unit.session_position])));
        await this.afterInterpretedCommit(userId, userTurn.session_id, notes);
        this.shadowAfterCommit(userId, userTurn.session_id, notes);
        // L. The additive live delivery.
        return this.deliveryFromCommit(userTurn.session_id, committed);
      } catch (error) {
        // Recovery step 1: the database is authoritative. A canonical winner is
        // returned as is; partial or legacy history fails closed.
        const fresh = await this.readSnapshots(userId, userTurn, assistantTurn, userBatchId, assistantBatchId);
        const winner = this.canonicalDelivery(userTurn.session_id, fresh);
        if (winner) return winner;
        // ISR-01 WP1.0 (0236): the write fence refused the interpretation - TERMINAL for it, never retried. The same
        // segmentation is completed provider-free at once (units kept, uncertain), so the evidence commits, the session's
        // order moves on, and no provider is asked again.
        if (error instanceof CognitionKnowledgeDiscardedError) {
          if (evaluationMode === 'PROVIDER_FREE') throw new ConversationSemanticIntegrityError('INCOMPLETE_FULL_SEMANTIC_CAPTURE');
          // Stage 5 (0297): a forgetting confirmed while this was being read refuses the reading, not the message. It is read
          // again, once, by a reading that begins after the forgetting and is given what remains.
          if (rereadsLeft > 0) {
            rereadsLeft -= 1;
            const again = await this.readAgain(userId, parts, notes);
            if (again !== null) { halves = again.halves as unknown as readonly [SegmentedHalf, SegmentedHalf]; context = again.context; continue; }
          }
          evaluationMode = 'PROVIDER_FREE';
          notes.use = 'LEGACY';
          notes.add('COGNITION_KNOWLEDGE_DISCARDED');
          continue;
        }
        // Recovery step 2: only the two exact typed stale conditions, with
        // neither batch present, earn ONE shared semantic re-evaluation.
        // Segmentation is reused; the source frontiers must not have moved.
        const stale = error instanceof StaleConversationalFocusContextError || error instanceof StaleThreadIdentityContextError;
        if (!stale) throw error;
        if (retriesLeft === 0) throw new ConversationSemanticUnavailableError('STALE_CONTEXT_RETRY_EXHAUSTED', { cause: error });
        retriesLeft -= 1;
        if (fresh[0].source_frontier !== halves[0].sourceFrontier || fresh[1].source_frontier !== halves[1].sourceFrontier) {
          throw new ConversationSemanticIntegrityError('SEGMENTATION_FRONTIER_MOVED');
        }
        context = await this.repository.readRuntimeContext({ sessionId: userTurn.session_id, userId });
      }
    }
  }

  /**
   * S8B-05 CP3, CA-05-01: establishes ONE half of a numbered call turn - the item the call analysis worker claimed - in
   * the session's analysis order, through the half coordinator of migration 0191. The USER half is analyzable while its
   * turn is still GENERATING (INPUT-01 as amended); a reply of which nothing was heard is the zero-unit batch, with no
   * segmentation call. A half already established is replayed from storage with zero providers. The caller holds the
   * unit's background permit. Failures keep the establishment vocabulary; an ordering refusal is a CallHalfOrderError.
   */
  async establishCallHalf(userId: string, item: CallHalfItem, turn: ConversationTurn, options: SemanticEstablishmentOptions = {}): Promise<CallHalfEstablishment> {
    assertCallHalfRelation(item, turn);
    const notes = new DiagnosticNotes();
    try {
      const established = await this.runCallHalf(userId, item, turn, options.mode ?? 'PROVIDER', notes, options.claimToken);
      if (established.outcome === 'COMMITTED') await this.recordEstablished(userId, turn, 'CALL_HALF', options, notes);
      return established;
    } catch (error) {
      // An order refusal is never a failure; a lost claim after a paid attempt is recorded by recordFailure (R3).
      if (error instanceof CallHalfOrderError && error.reason !== 'NOT_HOLDER') throw error;
      return await this.recordFailure(userId, turn, 'CALL_HALF', options, notes, error);
    }
  }

  private async runCallHalf(userId: string, item: CallHalfItem, turn: ConversationTurn, mode: FocusEvaluationMode, notes: DiagnosticNotes,
    claimToken?: string): Promise<CallHalfEstablishment> {
    const commit = this.repository.commitCallHalfWithFullSemanticChain?.bind(this.repository);
    if (!commit) throw new ConversationSemanticIntegrityError('INVALID_CALL_HALF_RELATION');
    // B. The stable automatic identity, exactly T-03A2's.
    const batchId = automaticCommitBatchId(turn.id);
    // CTKL-01 T6-B (0226): the worker's claim token rides with every commit of the half, the replay included (fenced).
    const coordinates = { sessionId: turn.session_id, userId, callId: item.callId, callTurnIndex: item.callTurnIndex, half: item.half, sourceTurnId: turn.id, batchId,
      ...(claimToken === undefined ? {} : { claimToken }) };
    // A half already in storage is replayed through the coordinator, which settles its item; nothing is evaluated.
    const replay = async (): Promise<CallHalfEstablishment> => this.halfFrom(turn.session_id, await commit({ ...coordinates, ...EMPTY_HALF_REPLAY }));

    // C. The half's FINAL-chain snapshot before any provider.
    const snapshot = await this.repository.readIntegratedBatchSnapshot({ sessionId: turn.session_id, userId, sourceTurnId: turn.id, batchId });
    if (halfState(snapshot) === 'COMPLETE') return replay();
    // ISR-01 WP1.0 (0236): analysis the write fence would refuse asks no provider (completed provider-free).
    const cognitionMode = await this.cognitionMode(userId, [turn.id], mode, notes);
    notes.callHalf = item;

    // D. One authoritative context, read outside any database lock, and E. the half's segmentation (the zero-unit batch
    // for an empty reply), concurrently: the segmentation reads no context and the context read waits on no provider, so
    // neither waits for the other (both precede F, and the commit still checks the context's exact tokens).
    const contextRead = this.repository.readRuntimeContext({ sessionId: turn.session_id, userId });
    contextRead.catch(() => undefined);
    // ISR-01 Stage 5, Step 2: a unified person's half is read once, whole; its reading needs the context first.
    const parts = [{ turn, batchId, frontier: snapshot.source_frontier, liveCallHalf: item.half }] as const;
    const read = notes.unified ? await this.readItem(userId, parts, await contextRead, cognitionMode, notes) : null;
    const segmented = read !== null ? Promise.resolve(read[0]) : this.segment(userId, turn, batchId, snapshot.source_frontier, { liveCallHalf: item.half, mode: cognitionMode, notes });
    segmented.catch(() => undefined);
    const [firstContext, firstHalf] = await Promise.all([contextRead, segmented]);
    let context = firstContext;
    let half = firstHalf;
    let rereadsLeft = notes.unified ? 1 : 0;

    let retriesLeft = MAX_SEMANTIC_STALE_CONTEXT_RETRIES;
    let evaluationMode = cognitionMode;
    for (;;) {
      try {
        // F -> J for the one half, against ONE context: no later turn is visible to it.
        const { halves: [evaluated], provenance } = await this.evaluateHalves(turn.session_id, userId, [half], context, evaluationMode, notes);
        // K. One half commit against the context's exact input versions (current_sp and the world Thread identity version).
        const committed = await commit({
          ...coordinates,
          units: half.batch.units,
          focusUnits: evaluated.focusUnits,
          threadUnits: evaluated.threadUnits,
          lifecycleUnits: evaluated.lifecycleUnits,
          liveFocusUnits: evaluated.liveFocusUnits,
          ...segmentationProvenanceOf(half.batch, half.batch),
          ...provenance.focusProvenance,
          ...provenance.threadProvenance,
          ...provenance.lifecycleProvenance,
          ...provenance.liveFocusProvenance,
          expectedCurrentSp: context.token.currentSp,
          expectedWorldThreadIdentityVersion: context.worldThreadIdentityVersion,
          // ISR-01 Stage 2 (0270): an ACTIVE person's interpretation commits through the interpretation writer.
          ...(notes.interpreted === null ? {} : { interpretationWriter: true }),
        });
        // A half's units take consecutive positions from its event's first SP, in unit order (0065's allocator).
        const firstSp = committed.outcome === 'COMMITTED' ? committed.unit_event?.first_sp ?? null : null;
        await this.recordUnderstandings(userId, turn.session_id, notes,
          new Map(firstSp === null ? [] : half.batch.units.map((unit, index) => [unit.unitId, firstSp + index])));
        if (committed.outcome === 'COMMITTED') {
          await this.afterInterpretedCommit(userId, turn.session_id, notes);
          this.shadowAfterCommit(userId, turn.session_id, notes);
        }
        // L. The additive live delivery.
        return this.halfFrom(turn.session_id, committed);
      } catch (error) {
        // Recovery step 1: the database is authoritative; a stored half is the answer, partial history fails closed.
        const fresh = await this.repository.readIntegratedBatchSnapshot({ sessionId: turn.session_id, userId, sourceTurnId: turn.id, batchId });
        if (halfState(fresh) === 'COMPLETE') return replay();
        // ISR-01 WP1.0 (0236): as the exchange - the refused half completes provider-free at once, never retried.
        if (error instanceof CognitionKnowledgeDiscardedError) {
          if (evaluationMode === 'PROVIDER_FREE') throw new ConversationSemanticIntegrityError('INCOMPLETE_FULL_SEMANTIC_CAPTURE');
          if (rereadsLeft > 0) {
            rereadsLeft -= 1;
            const again = await this.readAgain(userId, parts, notes);
            if (again !== null) { half = again.halves[0]; context = again.context; continue; }
          }
          evaluationMode = 'PROVIDER_FREE';
          notes.use = 'LEGACY';
          notes.add('COGNITION_KNOWLEDGE_DISCARDED');
          continue;
        }
        // Recovery step 2: only the two exact typed stale conditions earn ONE re-evaluation; segmentation is reused.
        const stale = error instanceof StaleConversationalFocusContextError || error instanceof StaleThreadIdentityContextError;
        if (!stale) throw error;
        if (retriesLeft === 0) throw new ConversationSemanticUnavailableError('STALE_CONTEXT_RETRY_EXHAUSTED', { cause: error });
        retriesLeft -= 1;
        if (fresh.source_frontier !== half.sourceFrontier) throw new ConversationSemanticIntegrityError('SEGMENTATION_FRONTIER_MOVED');
        context = await this.repository.readRuntimeContext({ sessionId: turn.session_id, userId });
      }
    }
  }

  private halfFrom(sessionId: string, committed: CallHalfWithFullSemanticChainResult): CallHalfEstablishment {
    const events = [committed.unit_event].filter(isPresent).map(toCommittedWireEvent);
    return {
      outcome: committed.outcome,
      delivery: this.delivery(sessionId, committed.live_head, committed.live_focus, committed.live_focus_sp, events, committed.live_focus_transitions),
    };
  }

  private readSnapshots(
    userId: string,
    userTurn: ConversationTurn,
    assistantTurn: ConversationTurn,
    userBatchId: string,
    assistantBatchId: string,
  ): Promise<[IntegratedFullSemanticBatchSnapshot, IntegratedFullSemanticBatchSnapshot]> {
    const user = this.repository.readIntegratedBatchSnapshot({ sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, batchId: userBatchId });
    const assistant = this.repository.readIntegratedBatchSnapshot({ sessionId: assistantTurn.session_id, userId, sourceTurnId: assistantTurn.id, batchId: assistantBatchId });
    user.catch(() => undefined);
    assistant.catch(() => undefined);
    return Promise.all([user, assistant]);
  }

  /**
   * Resolves an ALREADY canonical, full-chain-complete exchange, or
   * `undefined` when the exchange is absent at all five capture layers. Every
   * other combination fails closed BEFORE any provider is called:
   *
   *   COMPLETE + COMPLETE  canonical replay, stored delivery, zero providers
   *   ABSENT   + ABSENT    a new exchange
   *   PARTIAL involved     INCOMPLETE_FULL_SEMANTIC_CAPTURE (legacy
   *                        T-03A2-only, B1-only, B2-only and B3-only history
   *                        land here; never upgraded)
   *   ABSENT / COMPLETE    PARTIAL_INTEGRATED_EXCHANGE (never "finished")
   */
  private canonicalDelivery(sessionId: string, [user, assistant]: readonly [IntegratedFullSemanticBatchSnapshot, IntegratedFullSemanticBatchSnapshot]): ConversationLiveDelivery | undefined {
    if (user.full_semantic_capture_state === 'PARTIAL' || assistant.full_semantic_capture_state === 'PARTIAL') {
      throw new ConversationSemanticIntegrityError('INCOMPLETE_FULL_SEMANTIC_CAPTURE');
    }
    if (user.full_semantic_capture_state === 'ABSENT' && assistant.full_semantic_capture_state === 'ABSENT') return undefined;
    if (user.full_semantic_capture_state !== 'COMPLETE' || assistant.full_semantic_capture_state !== 'COMPLETE') {
      throw new ConversationSemanticIntegrityError('PARTIAL_INTEGRATED_EXCHANGE');
    }
    const events = [verifiedEvent(user), verifiedEvent(assistant)].filter(isPresent);
    // LH and LF never retract, so the later of two concurrent authoritative
    // reads is the safe answer for both.
    const later = (assistant.session_live_focus_sp ?? 0) > (user.session_live_focus_sp ?? 0) ? assistant : user;
    return this.delivery(sessionId, maxLiveHead(user.live_head, assistant.live_head), later.session_live_focus, later.session_live_focus_sp, events,
      [...user.live_focus_transitions, ...assistant.live_focus_transitions]);
  }

  private deliveryFromCommit(sessionId: string, committed: FinalizedExchangeWithFullSemanticChainResult): ConversationLiveDelivery {
    const events = [committed.user_event, committed.assistant_event].filter(isPresent).map(toCommittedWireEvent);
    return this.delivery(sessionId, committed.live_head, committed.live_focus, committed.live_focus_sp, events, committed.live_focus_transitions);
  }

  /**
   * The additive live delivery, proven coherent before it leaves: LH covers
   * every committed event, every LF transition lies inside this exchange's
   * committed range and at most one per SP, LF is NONE before the first SP,
   * and the current LF is never older than the last transition delivered.
   */
  private delivery(
    sessionId: string,
    liveHead: number | null,
    liveFocus: EffectiveLiveFocus,
    liveFocusSp: number | null,
    events: readonly ConversationalUnitsCommittedWireEvent[],
    transitions: readonly StoredLiveFocusTransition[],
  ): ConversationLiveDelivery {
    const ordered = [...events].sort((a, b) => a.firstSp - b.firstSp);
    const highest = ordered.reduce((max, event) => Math.max(max, event.lastSp), 0);
    if (ordered.length > 0 && (liveHead === null || liveHead < highest)) {
      throw new ConversationSemanticIntegrityError('LIVE_HEAD_NOT_ESTABLISHED');
    }
    const liveFocusTransitions: LiveFocusTransitionWireEvent[] = [...transitions]
      .sort((a, b) => a.sessionPosition - b.sessionPosition)
      .map((transition) => toLiveFocusTransitionWireEvent(sessionId, transition));
    if (liveHead === null && (liveFocus.kind !== 'NONE' || liveFocusSp !== null || liveFocusTransitions.length > 0)) {
      throw new ConversationSemanticIntegrityError('LIVE_FOCUS_DELIVERY_MISMATCH');
    }
    let lastSp = 0;
    for (const transition of liveFocusTransitions) {
      if (transition.atSp <= lastSp || !ordered.some((event) => event.firstSp <= transition.atSp && transition.atSp <= event.lastSp)) {
        throw new ConversationSemanticIntegrityError('LIVE_FOCUS_DELIVERY_MISMATCH');
      }
      lastSp = transition.atSp;
    }
    if (liveFocusSp !== null && ((liveHead !== null && liveFocusSp > liveHead) || liveFocusSp < lastSp)) {
      throw new ConversationSemanticIntegrityError('LIVE_FOCUS_DELIVERY_MISMATCH');
    }
    return { liveHead, liveFocus: toLiveFocusWireValue(liveFocus), committedEvents: ordered, liveFocusTransitions };
  }

  /**
   * E. One half of the exchange through the T-03A2 commitment evaluator, unchanged in meaning. S8B-05 CP3: a live call's
   * USER half is committable while its turn is GENERATING, and an empty reply half is the zero-unit batch, segmented by
   * no provider.
   */
  private async segment(
    userId: string,
    turn: ConversationTurn,
    batchId: string,
    sourceFrontier: number,
    options: { readonly liveCallHalf?: CallHalf; readonly mode?: FocusEvaluationMode; readonly notes?: DiagnosticNotes;
      /** Step 2: the excerpts the unified reading found (null: unusable, the turn is one whole unit) and who read them. */
      readonly read?: { readonly anchors: readonly SourceAnchor[] | null; readonly by: { readonly providerName: string; readonly providerModel: string; readonly promptVersion: string } } } = {},
  ): Promise<SegmentedHalf> {
    const { read } = options;
    if (read === undefined) this.segmentation ??= this.createSegmentationBinding();
    const commitment = read === undefined
      ? new ConversationUnitCommitmentService(this.segmentation!.provider, this.segmentation!.providerName, this.segmentation!.providerModel)
      : new ConversationUnitCommitmentService({ propose: async () => {
        if (read.anchors === null) throw new CuSegmentationProviderError('INVALID_STRUCTURED_OUTPUT');
        return { units: [...read.anchors] };
      } }, read.by.providerName, read.by.providerModel);
    const source = {
      sessionId: turn.session_id,
      userId,
      turnId: turn.id,
      role: turn.role,
      status: turn.status,
      channel: 'TEXT' as const,
      content: turn.content,
      sourceFrontier,
    };
    const identity = { batchId, newUnitId: (unit: { readonly index: number; readonly spanStart: number; readonly spanEnd: number }) => automaticCommitUnitId(batchId, unit) };
    const batch = options.liveCallHalf === 'ASSISTANT' && turn.content.length === 0
      ? commitment.emptyReplyBatch(source, identity)
      : await commitment.evaluate(source, {
        ...identity,
        liveCallUserTurn: options.liveCallHalf === 'USER',
        mode: options.mode,
        ...(read === undefined ? {} : { promptVersion: read.by.promptVersion }),
        // INTEL-RECOVERY-01: a segmentation that could not be used keeps the whole turn; the cause is a code.
        onWholeTurn: (cause) => options.notes?.add(`WHOLE_TURN_${cause}`),
      });
    return { turn, batch, sourceFrontier };
  }

  /**
   * ISR-01 Stage 5, Step 2: the ONE reading of the item. ANDEEL is given the exact words, the units are cut from its
   * excerpts exactly as a segmentation's are, and the same answer - validated against the committed units - is the item's
   * interpretation (`paidInterpretation`: the evaluation that follows reads the very same input and asks nothing). Null: not
   * a unified, ACTIVE item, or nothing to read; the present path runs.
   */
  private async readItem(userId: string, parts: readonly ItemPart[], context: ConversationSemanticRuntimeContext, mode: FocusEvaluationMode,
    notes: DiagnosticNotes): Promise<SegmentedHalf[] | null> {
    const interpretation = this.wiring.interpretation;
    if (!notes.unified || notes.use !== 'ACTIVE' || mode !== 'PROVIDER' || !interpretation || parts.some((part) => part.frontier !== 0)) return null;
    const worded = parts.filter((part) => part.turn.content.length > 0);
    if (worded.length === 0) return null;
    assertForegroundProviderBudget(this.wiring.interpretationWorstCaseMs?.() ?? 0);
    const read = await interpretation.read({
      userId, sessionId: parts[0].turn.session_id, sourceTurnId: parts[0].turn.id, priorContext: context.priorContext,
      focusAttentionHistory: context.focusAttentionHistory, focusThreadBindings: currentTopics(context),
      ...(notes.callHalf === null ? {} : { callHalf: notes.callHalf }),
      sources: worded.map((part) => ({ turnId: part.turn.id, cu: { cuId: part.turn.id, sourceTurnId: part.turn.id, sourceRole: part.turn.role as 'USER' | 'ASSISTANT',
        committedText: part.turn.content, ordinalWithinTurn: 0 } })),
    }).catch((error: unknown) => {
      if (error instanceof InterpretationProviderError) throw new FocusResolutionProviderError(error.code);
      throw error;
    });
    if (read === null) return null;
    const halves = await Promise.all(parts.map((part) => {
      const index = worded.indexOf(part);
      return this.segment(userId, part.turn, part.batchId, part.frontier, { mode, notes, liveCallHalf: part.liveCallHalf,
        read: { anchors: index < 0 ? [] : read.anchors[index], by: read.by } });
    }));
    const input = this.interpretationInput(userId, parts[0].turn.session_id, halves, context, notes);
    const finished = input.sequence.length === 0 ? null : await read.finish(input);
    if (finished === null) notes.add('READING_UNITS_NOT_AS_READ');
    else {
      notes.paidInterpretation = { inputDigest: digestOf(input), item: finished.item };
      notes.updates = finished.updates;
    }
    return halves;
  }

  /** The reading of the item begun again after a forgetting (0297); null when it is no longer to be read. */
  private async readAgain(userId: string, parts: readonly ItemPart[], notes: DiagnosticNotes): Promise<{ halves: SegmentedHalf[]; context: ConversationSemanticRuntimeContext } | null> {
    notes.use = 'LEGACY';
    notes.updates = null;
    notes.paidInterpretation = null;
    if (await this.cognitionMode(userId, parts.map((part) => part.turn.id), 'PROVIDER', notes) !== 'PROVIDER') return null;
    const context = await this.repository.readRuntimeContext({ sessionId: parts[0].turn.session_id, userId });
    const halves = await this.readItem(userId, parts, context, 'PROVIDER', notes);
    return halves === null ? null : { halves, context };
  }

  /** What the interpretation of these units reads, exactly. */
  private interpretationInput(userId: string, sessionId: string, segmented: readonly SegmentedHalf[], context: ConversationSemanticRuntimeContext, notes: DiagnosticNotes): InterpretationContextInput {
    const cus = segmented.map((half) => buildPreparedThreadCuInputs(half.turn, half.batch.units, context.priorContext));
    const of = (role: 'USER' | 'ASSISTANT') => segmented.flatMap((half, index) => (half.turn.role === role ? cus[index] : []));
    return {
      userId, sessionId, sourceTurnId: segmented[0].turn.id, sequence: orderFinalizedExchange(of('USER'), of('ASSISTANT')), priorContext: context.priorContext,
      focusAttentionHistory: context.focusAttentionHistory, focusThreadBindings: currentTopics(context),
      ...(notes.callHalf === null ? {} : { callHalf: notes.callHalf }),
      // ISR-01 Stage 2 corrective (9.2): where each person unit lies in its turn, so the interpretation can be told
      // which units were doubtfully heard before any of them is committed.
      unitSpans: segmented.flatMap((half) => (half.turn.role === 'USER'
        ? half.batch.units.map((unit) => ({ cuId: unit.unitId, turnId: half.turn.id, spanStart: unit.spanStart, spanEnd: unit.spanEnd })) : [])),
    };
  }

  /**
   * INTEL-RECOVERY-01 (D1): the prior focus context plus the current understanding of how its topics relate, read from the
   * relation ledger for the Threads the session's focus candidates are bound to. Never fails the analysis: a read that
   * does not land leaves the judgement without that knowledge, noted as a content-free code.
   */
  private async withTopicRelations(userId: string, context: ConversationSemanticRuntimeContext, notes: DiagnosticNotes): Promise<PriorContext> {
    const read = this.repository.readThreadRelations?.bind(this.repository);
    const prior = context.priorContext;
    if (!read) return prior;
    const candidates = new Set(prior.focusCandidates.map((focus) => focus.focusCandidateId));
    const focusByThread = new Map<string, string>();
    for (const binding of currentTopics(context)) {
      if (candidates.has(binding.emergingFocusId)) focusByThread.set(binding.threadId, binding.emergingFocusId);
    }
    if (focusByThread.size < 2) return prior;
    let rows: Awaited<ReturnType<typeof read>>;
    try {
      rows = await read({ userId, threadIds: [...focusByThread.keys()] });
    } catch {
      notes.add('TOPIC_RELATIONS_NOT_READ');
      return prior;
    }
    const topicRelations: FocusTopicRelation[] = [];
    for (const row of rows) {
      const focusCandidateId = focusByThread.get(row.threadId);
      const relatedFocusCandidateId = focusByThread.get(row.relatedThreadId);
      if (focusCandidateId === undefined || relatedFocusCandidateId === undefined || focusCandidateId === relatedFocusCandidateId) continue;
      topicRelations.push({ focusCandidateId, relatedFocusCandidateId, relation: row.relation });
    }
    return topicRelations.length === 0 ? prior : { ...prior, topicRelations };
  }

  /**
   * F -> J for the whole exchange against ONE context. The focus and Thread
   * bindings are created here on first need (their identity is their
   * provenance); the continuity binding reads its identity only. LF has no
   * binding to create.
   */
  private async evaluateExchange(
    sessionId: string,
    userId: string,
    exchange: readonly [SegmentedHalf, SegmentedHalf],
    context: ConversationSemanticRuntimeContext,
    mode: FocusEvaluationMode = 'PROVIDER',
    notes: DiagnosticNotes = new DiagnosticNotes(),
  ): Promise<EvaluatedExchange> {
    const { halves: [user, assistant], provenance } = await this.evaluateHalves(sessionId, userId, exchange, context, mode, notes);
    return {
      userFocusUnits: user.focusUnits,
      assistantFocusUnits: assistant.focusUnits,
      userThreadUnits: user.threadUnits,
      assistantThreadUnits: assistant.threadUnits,
      userLifecycleUnits: user.lifecycleUnits,
      assistantLifecycleUnits: assistant.lifecycleUnits,
      userLiveFocusUnits: user.liveFocusUnits,
      assistantLiveFocusUnits: assistant.liveFocusUnits,
      ...provenance,
    };
  }

  /**
   * ISR-01 Stage 2 (WP2.1): the ONE interpretation of an ACTIVE person's item. A provider failure (or two unusable
   * envelopes) surfaces in the focus judge's own failure class: retryable unavailability, counted by the existing paid
   * bound, owned by the durable order - never a semantic answer, never an endless retry (CA-07).
   *
   * A stale-context re-evaluation (the ONE bounded retry) does not pay for a second interpretation when the input the
   * interpretation reads did not change: the answer already paid for is the model's answer to that exact input.
   */
  private async interpretOnce(input: InterpretationContextInput, notes: DiagnosticNotes): Promise<InterpretedItem> {
    // The WHOLE input, byte for byte: the units, the prior context, the attention history, the bindings, the call half.
    const inputDigest = digestOf(input);
    if (notes.paidInterpretation?.inputDigest === inputDigest) return notes.paidInterpretation.item;
    const item = await this.interpret(input);
    notes.paidInterpretation = { inputDigest, item };
    return item;
  }

  private async interpret(input: InterpretationContextInput): Promise<InterpretedItem> {
    const interpretation = this.wiring.interpretation;
    if (!interpretation) throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
    // ISR-01 Stage 2 (P-2): inside a request, never past its foreground deadline (FOREGROUND_DEADLINE_EXHAUSTED: class
    // DEFERRED - not a provider failure, not a paid attempt, not counted by the automatic hold). Inert in the worker.
    assertForegroundProviderBudget(this.wiring.interpretationWorstCaseMs?.() ?? 0);
    try {
      return await interpretation.interpret(input);
    } catch (error) {
      if (error instanceof InterpretationProviderError) throw new FocusResolutionProviderError(error.code);
      throw error;
    }
  }

  /**
   * ISR-01 Stage 2 (WP2.2 / WP2.4 / WP2.5), ACTIVE, after the canonical commit: the names, gists and relations the
   * interpretation understood are recorded as revisions resting on owned evidence (each its own proposal); the item's
   * cognitive outcome is recorded; and only a knowledge-bearing signal - or an owed outcome - asks for consolidation, for
   * the affected topics only. It never fails the analysis it follows: the units and their attribution are committed.
   */
  private async afterInterpretedCommit(userId: string, sessionId: string, notes: DiagnosticNotes): Promise<void> {
    const interpretation = this.wiring.interpretation;
    const evaluated = notes.interpreted;
    if (!interpretation || evaluated === null) return;
    try {
      const { item, unitThreads } = evaluated;
      const threadOfUnit = new Map(unitThreads.map((unit) => [unit.cuId, unit.threadId]));
      const established = new Set(unitThreads.filter((unit) => unit.established && unit.threadId !== null).map((unit) => unit.threadId as string));
      const knowledge = interpretationKnowledge(item.validated, item.request, (cuId) => threadOfUnit.get(cuId) ?? null);
      const written = await interpretation.recordKnowledge({
        userId, sessionId, item, knowledge, established,
        sourceCuIdOf: (threadId) => unitThreads.find((unit) => unit.threadId === threadId)?.cuId ?? unitThreads[0]?.cuId ?? null,
      });
      for (const code of new Set(written.refused)) notes.add(`INTERPRETATION_${code}`.slice(0, 64));
      const changed = written.applied > 0 || unitThreads.some((unit) => unit.threadId !== null);
      const outcome = cognitiveOutcomeOf({ validated: item.validated, failed: false, changed, heldCodes: [...evaluated.heldCodes, ...written.refused] });
      await interpretation.recordOutcome({ userId, sessionId, sourceTurnId: evaluated.sourceTurnId, mode: 'ACTIVE', outcome, item });
      // The Thread a signal's subject is after the commit: the Thread of a unit of this item that points at it.
      const subjectThread = (subject: ValidatedSignalSubject): string | null => {
        if (subject.kind === 'TOPIC') return subject.threadId;
        const reading = item.validated.units.find((unit) => (subject.kind === 'NEW' ? unit.subject.kind === 'NEW' && unit.subject.subjectRef === subject.subjectRef
          : unit.subject.kind === 'STRAND' && unit.subject.focusCandidateId === subject.focusCandidateId) && (threadOfUnit.get(unit.cuId) ?? null) !== null);
        return reading === undefined ? null : threadOfUnit.get(reading.cuId) ?? null;
      };
      // Stage 5, Step 3: a unified person's knowledge is reflected on in one operation, which finds what was read by itself.
      if (!notes.unified) await interpretation.enqueueConsolidation(userId, sessionId, [
        ...consolidationTriggers(item.validated, subjectThread).map((trigger) => ({ ...trigger, trigger: 'SIGNAL' as const })),
        ...(isOwed(outcome) ? [{ scopeKind: 'ITEM' as const, scopeId: evaluated.sourceTurnId, trigger: 'OWED' as const, signals: [] }] : []),
      ]);
    } catch {
      notes.add('INTERPRETATION_AFTER_COMMIT_NOT_RECORDED');
    }
    // Stage 5, Step 2 (0298): what the person put right, or said is over, is so from now on. Its own step; a refusal costs itself
    // only (Reflection reads the same message beside the same fact).
    if (notes.updates !== null && !changesNothing(notes.updates)) {
      const applied = await interpretation.applyUpdates(userId, evaluated.sourceTurnId, notes.updates).catch(() => 'NOT_RECORDED');
      if (applied !== 'APPLIED' && applied !== 'WAITING') notes.add(`READ_UPDATES_${applied}`.slice(0, 64));
    }
    // ISR-01 Stage 3 (§2.6): the person's natural correction and their answer to an open confirmation, after everything
    // above (its own step: it never costs the outcome or the consolidation). Content-free codes only.
    try {
      const routed = typeof interpretation.routeCorrection === 'function' ? await interpretation.routeCorrection({ userId, sessionId, item: evaluated.item }) : [];
      for (const code of new Set(routed)) notes.add(code.slice(0, 64));
    } catch {
      notes.add('CORRECTION_NOT_RECORDED');
    }
  }

  /**
   * ISR-01 Stage 2 (WP2.1), SHADOW, after the present path committed: the ONE interpretation reads the very input the
   * present judges read and ONE content-free comparison is recorded (counts in a code; never a name, a text or a topic).
   * DETACHED: it delays neither the delivery nor the session's order, holds no lease, writes no knowledge, and its failure
   * is a recorded code. It runs under its own background permit and never inside the reply's critical window; no permit
   * in time means no comparison for this item, recorded as such.
   */
  private shadowAfterCommit(userId: string, sessionId: string, notes: DiagnosticNotes): void {
    const interpretation = this.wiring.interpretation;
    const shadow = notes.shadow;
    if (!interpretation || shadow === null) return;
    const sourceTurnId = shadow.input.sourceTurnId;
    void (async () => {
      const permit = await this.permits.acquire(userId, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: true, maxWaitMs: TEXT_SEMANTIC_PERMIT_WAIT_MS });
      if (permit === null) return interpretation.recordShadow({ userId, sessionId, sourceTurnId, reasonCode: 'SHADOW_NO_CAPACITY', outcome: 'NO_CHANGE' });
      try {
        const item = await interpretation.interpret(shadow.input);
        const compared = compareWithLegacy(item.validated, item.request, shadow.legacy);
        await interpretation.recordShadow({ userId, sessionId, sourceTurnId, reasonCode: compared.reasonCode, item });
      } catch (error) {
        const code = error instanceof InterpretationProviderError ? `SHADOW_FAILED_${error.code}`.slice(0, 64) : 'SHADOW_FAILED';
        await interpretation.recordShadow({ userId, sessionId, sourceTurnId, reasonCode: code, outcome: 'NO_CHANGE' });
      } finally {
        await permit.release();
      }
    })().catch(() => undefined);
  }

  /**
   * F -> J over the given halves IN ORDER (the whole exchange, or S8B-05 CP3's ONE call half) against ONE context, then
   * the exact split by each half's CU count. A USER half precedes an ASSISTANT half; nothing later is visible to either.
   */
  private async evaluateHalves(
    sessionId: string,
    userId: string,
    segmented: readonly SegmentedHalf[],
    context: ConversationSemanticRuntimeContext,
    mode: FocusEvaluationMode = 'PROVIDER',
    notes: DiagnosticNotes = new DiagnosticNotes(),
  ): Promise<{ readonly halves: readonly EvaluatedHalf[]; readonly provenance: EvaluationProvenance }> {
    if (segmented.length === 0 || segmented.length > 2 || (segmented.length === 2 && (segmented[0].turn.role !== 'USER' || segmented[1].turn.role !== 'ASSISTANT'))) {
      throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
    }
    // F. Exact prepared CurrentCu inputs from the proposed spans (T-03B2b3's derivation, reused).
    const cusByHalf = segmented.map((half) => buildPreparedThreadCuInputs(half.turn, half.batch.units, context.priorContext));
    const userCus = segmented.flatMap((half, index) => (half.turn.role === 'USER' ? cusByHalf[index] : []));
    const assistantCus = segmented.flatMap((half, index) => (half.turn.role === 'ASSISTANT' ? cusByHalf[index] : []));
    const sequence = orderFinalizedExchange(userCus, assistantCus);

    // ISR-01 Stage 2 (WP2.1): for an ACTIVE person the ONE interpretation reads the whole item once, here, and answers
    // through the three judges' own interfaces; the three present adapters are then never constructed. A provider failure
    // keeps the focus judge's failure class, so the paid-attempt bound and the durable order apply unchanged (CA-07).
    notes.interpreted = null;
    notes.shadow = null;
    const interpretationInput = this.interpretationInput(userId, sessionId, segmented, context, notes);
    const item = mode === 'PROVIDER' && notes.use === 'ACTIVE' && sequence.length > 0 ? await this.interpretOnce(interpretationInput, notes) : null;
    const judges = item === null ? null : interpretationJudges(item.validated, item.request);
    const judgedBy = item === null ? null : { providerName: item.binding.providerName, providerModel: item.binding.providerModel };
    const focusBinding: FocusResolutionBinding = judges && judgedBy ? { provider: judges.focus, ...judgedBy } : (this.focus ??= this.createFocusBinding());
    const threadBinding: ThreadEstablishmentBinding = judges && judgedBy ? { provider: judges.establishment, ...judgedBy } : (this.thread ??= this.createThreadBinding());
    const continuityBinding: ThreadContinuityBinding = judges && judgedBy ? { provider: judges.continuity, ...judgedBy } : (this.continuity ??= this.createContinuityBinding());
    const focusProvenance: CanonicalFocusBatchProvenance = {
      focusEvaluatorVersion: FOCUS_EVALUATOR_VERSION,
      focusPolicyVersion: FOCUS_POLICY_VERSION,
      focusProvider: focusBinding.providerName,
      focusModel: focusBinding.providerModel,
      focusPromptVersion: FOCUS_RESOLUTION_PROMPT_VERSION,
      focusSchemaVersion: FOCUS_RESOLUTION_SCHEMA_VERSION,
    };
    const threadProvenance: CanonicalThreadBatchProvenance = {
      threadEvaluatorVersion: THREAD_ESTABLISHMENT_EVALUATOR_VERSION,
      threadPolicyVersion: THREAD_ESTABLISHMENT_POLICY_VERSION,
      threadProvider: threadBinding.providerName,
      threadModel: threadBinding.providerModel,
      threadPromptVersion: THREAD_ESTABLISHMENT_PROMPT_VERSION,
      threadSchemaVersion: THREAD_ESTABLISHMENT_SCHEMA_VERSION,
    };
    const lifecycleProvenance: CanonicalThreadLifecycleBatchProvenance = {
      continuityEvaluatorVersion: THREAD_CONTINUITY_EVALUATOR_VERSION,
      continuityPolicyVersion: THREAD_LIFECYCLE_POLICY_VERSION,
      continuityProvider: continuityBinding.providerName,
      continuityModel: continuityBinding.providerModel,
      continuityPromptVersion: THREAD_CONTINUITY_PROMPT_VERSION,
      continuitySchemaVersion: THREAD_CONTINUITY_SCHEMA_VERSION,
      lifecycleReducerVersion: THREAD_LIFECYCLE_REDUCER_VERSION,
    };
    const liveFocusProvenance: CanonicalLiveFocusBatchProvenance = { lfReducerVersion: LIVE_FOCUS_REDUCER_VERSION };

    // G. USER CUs in source order, then ASSISTANT CUs; strictly sequential.
    let focusResults: readonly PreparedConversationalFocusResult[] = [];
    if (sequence.length > 0) {
      const evaluator = new ConversationalFocusEvaluatorService(focusBinding.provider, focusBinding.providerName, focusBinding.providerModel);
      // D1: the focus judgement also sees how the session's known topics are currently understood to relate. In
      // PROVIDER_FREE mode no judgement reads them, so they are not read.
      const history = mode === 'PROVIDER_FREE' ? context.priorContext : await this.withTopicRelations(userId, context, notes);
      focusResults = (await evaluator.evaluateSequence(sessionId, sequence, history, mode)).results;
    }
    // INTEL-RECOVERY-01: what the focus evaluator repaired or left uncertain, as codes.
    for (const result of focusResults) {
      for (const repair of result.diagnostics?.repairs ?? []) notes.add(repair);
      if (result.diagnostics?.outcome === 'UNCERTAIN') notes.add(`FOCUS_UNCERTAIN_${result.diagnostics.uncertainCause ?? 'UNKNOWN'}`);
    }

    // H. ONE B1 canonicalization across the whole exchange, before any Thread-layer or LF work.
    const canonicalFocus = canonicalizePreparedFocusSequence(focusResults, { sessionId, priorFocusCandidates: context.priorContext.focusCandidates });
    if (canonicalFocus.units.length !== sequence.length) throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');

    // I. Sequential whole-exchange FINAL Thread-layer evaluation (the frozen
    // T-03B3 walk), then the LF reduction AFTER each CU's final Thread-layer
    // result. The LF of CU i is the prior LF of CU i+1; no later CU can alter
    // an earlier LF.
    const walk = new ThreadLayerWalk(sessionId, userId, context, threadBinding, continuityBinding, this.repository);
    const understood: PositionedUnderstanding[] = [];
    const threadResults: PreparedThreadEstablishmentResult[] = [];
    const decisions: PreparedThreadLayerDecision[] = [];
    const liveFocusDecisions: PreparedLiveFocusDecision[] = [];
    const originsByCuId = new Map<string, PreparedConversationalOrigin>();
    const semanticsByCuId = new Map<string, CanonicalCuFocusSemanticPayload>(context.priorFocusSemantics.map((bundle) => [bundle.unit_id, bundle]));
    const focusThreadBindings = new Map<string, string>(context.sessionFocusThreadBindings.map((binding) => [binding.emergingFocusId, binding.threadId]));
    // R1-01: the frozen B3 Session lifecycle states (ACTIVE baseline through
    // the binding, then the durable history), advanced by each CU's own
    // FINAL Thread-layer transitions BEFORE that CU's LF is reduced, so a
    // departure can only be as stable as the lifecycle of the same Moment says.
    const threadStates = sessionThreadStates(context);
    // Stage 6A (0303): the chain goes on from what was committed; what is learned is about the topic a subject belongs to now.
    const movedTo = new Map(context.sessionFocusThreadBindings.flatMap((binding) => (binding.currentThreadId ? [[binding.threadId, binding.currentThreadId] as const] : [])));
    const topicNow = (threadId: string | null | undefined) => (threadId ? movedTo.get(threadId) ?? threadId : null);
    let liveFocus: EffectiveLiveFocus = context.currentLiveFocus;
    for (const [index, cu] of sequence.entries()) {
      const bundle = canonicalFocus.units[index];
      if (bundle.unit_id !== cu.cuId) throw new ConversationSemanticIntegrityError('FOCUS_SEMANTICS_MISMATCH');
      const step = await walk.evaluate(cu, bundle);
      threadResults.push(step.threadResult);
      decisions.push(step.decision);
      if (step.origin !== null) originsByCuId.set(cu.cuId, step.origin);
      if (step.understanding !== null) understood.push({ ...step.understanding, cuId: cu.cuId, promptVersion: item?.binding.promptVersion ?? THREAD_ESTABLISHMENT_PROMPT_VERSION });
      // A binding created at this CU is visible to this CU's own LF (the same-Moment promotion rule) and to every later CU.
      if ((step.decision.outcome === 'ESTABLISH_NEW' || step.decision.outcome === 'ACTIVATE_EXISTING_IN_SESSION')
        && step.decision.emergingFocusId !== null && step.decision.threadId !== null) {
        focusThreadBindings.set(step.decision.emergingFocusId, step.decision.threadId);
        threadStates.set(step.decision.threadId, 'ACTIVE');
      }
      for (const transition of step.decision.transitions) threadStates.set(transition.threadId, transition.toState);
      // D1: what this unit's focus judgement made clear about how known topics relate, resolved to their Threads now that
      // this unit's own bindings exist. A focus that never became a Thread has no relation to record.
      for (const statement of focusResults[index].topicRelations ?? []) {
        const threadOf = (focusId: string) => topicNow(focusThreadBindings.get(canonicalFocus.emergingFocusIds.get(focusId) ?? focusId));
        const threadId = threadOf(statement.focusCandidateId);
        const relatedThreadId = threadOf(statement.relatedFocusCandidateId);
        if (threadId === null || relatedThreadId === null || threadId === relatedThreadId) {
          notes.add('TOPIC_RELATION_UNBOUND');
          continue;
        }
        understood.push({
          cuId: cu.cuId, threadId, topicName: null, relations: [{ relatedThreadId, relation: statement.relation }], promptVersion: item?.binding.promptVersion ?? FOCUS_RESOLUTION_PROMPT_VERSION,
        });
      }
      const reduction = reduceLiveFocus({
        currentFocusSemantics: bundle,
        currentThreadLayer: { outcome: step.decision.outcome, emergingFocusId: step.decision.emergingFocusId, threadId: step.decision.threadId },
        priorLiveFocus: liveFocus,
        semanticsByCuId,
        focusThreadBindings,
        priorThreadLifecycleState: liveFocus.kind === 'THREAD' ? threadStates.get(liveFocus.threadId) ?? null : null,
      });
      liveFocusDecisions.push({ cuId: cu.cuId, reduction });
      liveFocus = reduction.effective;
      semanticsByCuId.set(cu.cuId, bundle);
    }
    for (const hold of walk.holds) notes.add(hold);
    notes.understood = understood;
    // ISR-01 Stage 2: what each unit ended on in the frozen chain - the interpretation's result (ACTIVE), or the present
    // judges' decisions the interpretation is compared with after the commit (SHADOW). Ids and flags only.
    const unitThreads: LegacyUnitDecision[] = sequence.map((cu, index) => {
      const decision = decisions[index];
      const focusId = canonicalFocus.units[index].attention.emerging_focus_id ?? null;
      return { cuId: cu.cuId, threadId: topicNow(decision.threadId ?? (focusId === null ? null : focusThreadBindings.get(focusId))), established: decision.outcome === 'ESTABLISH_NEW' };
    });
    // Stage 2 targeted correction: an establishment the interpretation read that the chain was never offered is NOTED with
    // its content-free reason, and what the validator refused by its closed code, so a lost subject is always traceable to
    // its stage. They are diagnostics, not holds: consolidation cannot establish a topic today, so owing the item to it
    // would buy a call that cannot act (the gap is reported for a Product Owner decision, not worked around here).
    const declines = judges?.establishmentDeclines() ?? [];
    for (const code of declines) notes.add(code);
    if (item !== null && item.validated.outcome === 'VALID') {
      for (const code of new Set(item.validated.rejections.map((rejection) => rejection.code))) notes.add(`INTERPRETATION_REJ_${code}`.slice(0, 64));
      const read = item.validated.subjects.filter((subject) => subject.establish).length;
      if (read > 0) notes.add(`INTERPRETATION_TOPICS_READ_${Math.min(read, 99)}`);
    }
    if (item !== null) notes.interpreted = { item, sourceTurnId: interpretationInput.sourceTurnId, unitThreads, heldCodes: [...walk.holds] };
    else if (mode === 'PROVIDER' && notes.use === 'SHADOW' && sequence.length > 0) notes.shadow = { input: interpretationInput, legacy: unitThreads };
    assertThreadProvenanceAgreement(threadResults, threadProvenance);
    assertContinuityProvenanceAgreement(walk.continuityResults, lifecycleProvenance);

    // J. ONE Thread, ONE final Thread-layer and ONE LF canonicalization, then the splits.
    const canonicalThread = canonicalizePreparedThreadSequence(threadResults, { userId, originsByCuId });
    if (canonicalThread.units.length !== sequence.length) throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
    const canonicalLifecycle = canonicalizePreparedThreadLayerSequence(decisions, { sessionId });
    if (canonicalLifecycle.units.length !== sequence.length) throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');
    const canonicalLiveFocus = canonicalizePreparedLiveFocusSequence(liveFocusDecisions, { sessionId });
    if (canonicalLiveFocus.units.length !== sequence.length) throw new ConversationSemanticIntegrityError('INVALID_SEMANTIC_RUNTIME_CONTEXT');

    let offset = 0;
    const halves = cusByHalf.map((cus) => {
      const range = [offset, offset + cus.length] as const;
      offset += cus.length;
      return {
        focusUnits: canonicalFocus.units.slice(...range),
        threadUnits: canonicalThread.units.slice(...range),
        lifecycleUnits: canonicalLifecycle.units.slice(...range),
        liveFocusUnits: canonicalLiveFocus.units.slice(...range),
      };
    });
    // ISR-01 Stage 2 corrective (9.1): WHO JUDGED is recorded truthfully. The agreement checks above ran against what the
    // frozen evaluators stamped (they did run: they validated, reduced and canonicalized the interpretation's answer).
    // What is COMMITTED for an ACTIVE person names the judge that actually answered: the ONE interpretation - its prompt
    // version, its schema version and (already above) its binding's provider and model - on the focus, Thread and
    // continuity provenance alike. The evaluator / policy / reducer versions stay the frozen chain's own, because that
    // deterministic code is exactly what ran. LEGACY and SHADOW: `item` is null and nothing here changes.
    if (item === null) return { halves, provenance: { focusProvenance, threadProvenance, lifecycleProvenance, liveFocusProvenance } };
    const judged = { promptVersion: item.binding.promptVersion, schemaVersion: item.request.schemaVersion };
    return {
      halves,
      provenance: {
        focusProvenance: { ...focusProvenance, focusPromptVersion: judged.promptVersion, focusSchemaVersion: judged.schemaVersion },
        threadProvenance: { ...threadProvenance, threadPromptVersion: judged.promptVersion, threadSchemaVersion: judged.schemaVersion },
        lifecycleProvenance: { ...lifecycleProvenance, continuityPromptVersion: judged.promptVersion, continuitySchemaVersion: judged.schemaVersion },
        liveFocusProvenance,
      },
    };
  }
}

/**
 * The establishment failure vocabulary, shared by an exchange and a call half: integrity stays integrity, every provider
 * outage or rejection is retryable unavailability, and nothing is ever reinterpreted as a semantic answer.
 */
// S8B-05 CP3's integrity reader lives with the INTEL-RECOVERY-01 failure classes; the worker still imports it from here.
export { establishmentIntegrityReason } from './semantic-failure-class';

/** INTEL-RECOVERY-01: the rejection reasons that are about ANDEEL's own input, never about a provider or its answer. */
const INPUT_REJECTION_REASONS: ReadonlySet<string> = new Set([
  'SOURCE_TURN_NOT_COMMITTABLE', 'UNSUPPORTED_SOURCE_ROLE', 'UNSUPPORTED_SOURCE_MODALITY',
  'INVALID_EVALUATION_INPUT', 'FUTURE_CONTEXT_FORBIDDEN', 'PRIOR_GROUNDING_NOT_AVAILABLE', 'FOCUS_GROUNDING_REQUIRED',
  'FOCUS_SEMANTICS_MISMATCH', 'PRIOR_EVIDENCE_NOT_AVAILABLE', 'INVALID_ATTENTION_HISTORY', 'NO_INDEPENDENT_FOCUS', 'INVALID_DOSSIER',
]);

function classifyEstablishmentFailure(error: unknown): never {
  if (error instanceof ConversationSemanticIntegrityError || error instanceof ConversationSemanticUnavailableError) throw error;
  // CTKL-01 T6-B (0226): an order refusal of the fenced exchange commit (NOT_HOLDER, OUT_OF_ORDER) stays what it is: the
  // worker releases the item uncounted, the written request hands the exchange to the order. Never an outage.
  if (error instanceof CallHalfOrderError) throw error;
  // The reused T-03B2b3 / T-03B3 mappers report their integrity failures in their own classes; they stay integrity.
  if (error instanceof ConversationThreadIntegrityError || error instanceof ConversationThreadLifecycleIntegrityError) throw error;
  // PROD-SEC-02: the request's foreground deadline stopped the walk before a further provider call. Nothing
  // was committed (the commit is one integrated write), so this is retryable, never a semantic answer.
  if (error instanceof ForegroundTurnDeadlineExceededError) throw new ConversationSemanticUnavailableError('FOREGROUND_DEADLINE_EXHAUSTED', { cause: error });
  // A segmentation outage or rejection (T-03A1), a focus provider outage
  // or rejected focus proposal (T-03B1a), a Thread provider outage or
  // rejected promotion (T-03B2a), or a continuity provider outage or
  // rejected proposal (T-03B3): retryable, never a lifecycle failure of
  // the completed turns, and never reinterpreted as NONE, DISTINCT_NEW,
  // NO_THREAD_ACTION or NO_ESTABLISHMENT.
  //
  // INTEL-RECOVERY-01: a rejection of ANDEEL's OWN evaluation input is not the provider's: it is reported as
  // SEMANTIC_INPUT_REJECTED (class INTERNAL), so it is never retried as if the provider were down.
  if (error instanceof CommitmentRejectedError || error instanceof FocusEvaluationRejectedError
    || error instanceof ThreadEstablishmentRejectedError || error instanceof ThreadContinuityRejectedError) {
    if (INPUT_REJECTION_REASONS.has(error.reason)) throw new ConversationSemanticUnavailableError('SEMANTIC_INPUT_REJECTED', { cause: error });
    throw new ConversationSemanticUnavailableError('PROVIDER_UNAVAILABLE', { cause: error });
  }
  if (error instanceof FocusResolutionProviderError || error instanceof ThreadEstablishmentProviderError
    || error instanceof ThreadContinuityProviderError) {
    throw new ConversationSemanticUnavailableError('PROVIDER_UNAVAILABLE', { cause: error });
  }
  // A malformed lifecycle or LF context is a runtime integrity failure, never "no transition" and never NONE.
  if (error instanceof ThreadLifecycleRejectedError) throw new ConversationThreadLifecycleIntegrityError('LIFECYCLE_CONTEXT_NOT_CLOSED');
  if (error instanceof LiveFocusRejectedError) throw new ConversationSemanticIntegrityError('LIVE_FOCUS_CONTEXT_NOT_CLOSED');
  if (error instanceof LiveFocusCanonicalizationError) throw new ConversationSemanticIntegrityError('LIVE_FOCUS_NOT_CANONICAL');
  throw new ConversationSemanticUnavailableError('TRANSPORT_UNAVAILABLE', { cause: error });
}

/**
 * S8B-05 CP3: the call half's relation gate, before any read: a USER half is a USER turn that is GENERATING or COMPLETED
 * with no source turn; an ASSISTANT half is a COMPLETED reply to a source turn. The half coordinator re-proves the rest
 * (the numbered call turn, its call, its index, its channel) under its locks.
 */
function assertCallHalfRelation(item: CallHalfItem, turn: ConversationTurn): void {
  const valid = item.half === 'USER'
    ? turn.role === 'USER' && (turn.status === 'GENERATING' || turn.status === 'COMPLETED') && turn.source_turn_id === null
    : turn.role === 'ASSISTANT' && turn.status === 'COMPLETED' && turn.source_turn_id !== null;
  if (!valid || !Number.isSafeInteger(item.callTurnIndex) || item.callTurnIndex < 1) {
    throw new ConversationSemanticIntegrityError('INVALID_CALL_HALF_RELATION');
  }
}

/** One half's FINAL-chain state: PARTIAL fails closed (never completed, replayed or repaired). */
function halfState(snapshot: IntegratedFullSemanticBatchSnapshot): 'ABSENT' | 'COMPLETE' {
  if (snapshot.full_semantic_capture_state === 'PARTIAL') throw new ConversationSemanticIntegrityError('INCOMPLETE_FULL_SEMANTIC_CAPTURE');
  return snapshot.full_semantic_capture_state;
}

/**
 * The payload of a REPLAY through the half coordinator: the stored half is returned and its item settled without a token
 * check or a write of semantics, so nothing here is evaluated and no binding is constructed for it.
 */
const EMPTY_HALF_REPLAY: Omit<CommitCallHalfWithFullSemanticChainRequest, 'sessionId' | 'userId' | 'callId' | 'callTurnIndex' | 'half' | 'sourceTurnId' | 'batchId'> = Object.freeze({
  units: [], focusUnits: [], threadUnits: [], lifecycleUnits: [], liveFocusUnits: [],
  evaluatorVersion: '', policyVersion: '', segmentationProvider: '', segmentationModel: '', segmentationPromptVersion: '',
  focusEvaluatorVersion: '', focusPolicyVersion: '', focusProvider: '', focusModel: '', focusPromptVersion: '', focusSchemaVersion: 0,
  threadEvaluatorVersion: '', threadPolicyVersion: '', threadProvider: '', threadModel: '', threadPromptVersion: '', threadSchemaVersion: 0,
  continuityEvaluatorVersion: '', continuityPolicyVersion: '', continuityProvider: '', continuityModel: '', continuityPromptVersion: '',
  continuitySchemaVersion: 0, lifecycleReducerVersion: '', lfReducerVersion: '',
  expectedCurrentSp: null, expectedWorldThreadIdentityVersion: 0,
});

/**
 * FIX-T03A2-01 / FIX-T03B2B3-01, applied to this boundary: the ONE gate proves
 * the WHOLE finalized-exchange relation, including that BOTH turns are already
 * COMPLETED, before any read, any binding construction and any mutation. It
 * mutates no turn state, never calls `failTurn`, regenerates nothing, and
 * stays an integrity failure: never provider or transport unavailability.
 */
function assertFinalizedExchangeRelation(userTurn: ConversationTurn, assistantTurn: ConversationTurn): void {
  if (
    userTurn.role !== 'USER'
    || assistantTurn.role !== 'ASSISTANT'
    || userTurn.status !== 'COMPLETED'
    || assistantTurn.status !== 'COMPLETED'
    || userTurn.session_id !== assistantTurn.session_id
    || assistantTurn.source_turn_id !== userTurn.id
  ) {
    throw new ConversationSemanticIntegrityError('INVALID_FINALIZED_EXCHANGE_RELATION');
  }
}

function isPresent<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

function maxLiveHead(left: number | null, right: number | null): number | null {
  if (left === null) return right;
  if (right === null) return left;
  return Math.max(left, right);
}

function verifiedEvent(snapshot: IntegratedFullSemanticBatchSnapshot): ConversationalUnitsCommittedWireEvent | undefined {
  const event: CommittedConversationUnitEventRow | null = snapshot.commit_event;
  if (snapshot.committed_unit_count === 0) {
    if (event) throw new ConversationSemanticIntegrityError('DELIVERY_RANGE_MISMATCH');
    return undefined;
  }
  if (!event) throw new ConversationSemanticIntegrityError('COMMITTED_WITHOUT_DELIVERY_EVENT');
  const positions = snapshot.units.map((unit) => unit.session_position);
  if (
    positions.length !== snapshot.committed_unit_count
    || event.unit_count !== snapshot.committed_unit_count
    || event.last_sp - event.first_sp + 1 !== snapshot.committed_unit_count
    || event.first_sp !== Math.min(...positions)
    || event.last_sp !== Math.max(...positions)
  ) {
    throw new ConversationSemanticIntegrityError('DELIVERY_RANGE_MISMATCH');
  }
  return toCommittedWireEvent(event);
}

/** Both halves segment through ONE binding, so their provenance is identical by construction. */
function segmentationProvenanceOf(user: CommitConversationUnitsRequest, assistant: CommitConversationUnitsRequest) {
  const fields = ['evaluatorVersion', 'policyVersion', 'segmentationProvider', 'segmentationModel', 'segmentationPromptVersion'] as const;
  if (fields.some((field) => user[field] !== assistant[field])) throw new ConversationSemanticIntegrityError('PROVENANCE_DISAGREEMENT');
  return {
    evaluatorVersion: user.evaluatorVersion,
    policyVersion: user.policyVersion,
    segmentationProvider: user.segmentationProvider,
    segmentationModel: user.segmentationModel,
    segmentationPromptVersion: user.segmentationPromptVersion,
  };
}
