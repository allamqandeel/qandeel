import { VoiceNotesRepository } from '../voice-media/voice-notes.repository';
import { replyKnowledgeTopics } from '../cognition/cognition-gate.service';
import { ReplySpeechRepository } from '../voice-media/reply-speech.repository';
import {
  assertNoSpeechMarkup, plainPerformance, slicePerformance, SPEECH_HINT_POLICY, SpeechMarkupLeakError, stripSpeechMarkup,
  toStoredHints, validateSpeechHints, type SpeechHintCandidate, type SpeechPerformance, type StoredSpeechHint,
} from '../speech-rendering';
import { withVoiceNoteChannel } from './behavioral-response-policy.service';
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, ServiceUnavailableException, Optional } from '@nestjs/common';
import { MODEL_ROUTER, type ModelRouter, type ModelRouterRequest, type ProcessingPath } from '../model-router/model-router.types';
import type { LiveReplySink } from '../voice/live-reply/live-reply.service';
import { ConversationRepository } from './conversation.repository';
import type { ConversationTurn, OrchestratedTurnResult } from './conversation.types';
import { enterForegroundTurnWork } from './foreground-turn-work';
import { CONTEXT_BUILDER, type ContextBuilder } from './context-builder.types';
import {
  BEHAVIORAL_RESPONSE_POLICY,
  type BehavioralResponsePolicy,
} from './behavioral-response-policy.types';
import { SAFETY_RESPONSE_GATE, type SafetyResponseGate } from './safety-response-gate.types';
import { HimTurnContextSelectionService } from '../human-model/him-turn-context-selection.service';
import { HimIntelligenceSnapshotService } from '../human-model/him-intelligence-snapshot.service';
import type { HimIntelligenceSnapshot } from '../human-model/him-intelligence-snapshot.types';
import { HimReasoningConsumptionService } from '../human-model/him-reasoning-consumption.service';
import { HimFastDeepConsumptionService } from '../human-model/him-fast-deep-consumption.service';
import type { HimModelContext } from '../human-model/him-fast-deep-consumption.types';
import { HimInteractionAdaptationService } from '../human-model/him-interaction-adaptation.service';
import type { HimInteractionAdaptation } from '../human-model/him-interaction-adaptation.types';
import { HimContextualCurrentIntelligenceService } from '../human-model/him-contextual-current-intelligence.service';
import { HimSessionReflectionConsumptionService } from '../human-model/him-session-reflection-consumption.service';
import type { HimSessionReflectionGuidance } from '../human-model/him-session-reflection-consumption.types';
import { HimCrossContextForegroundAggregationService } from '../human-model/him-cross-context-foreground-aggregation.service';
import type { HimCrossContextForegroundGuidance } from '../human-model/him-cross-context-foreground.types';
import { HimBrainContextService } from '../human-model/him-brain-context.service';
import type { HimBrainContext } from '../human-model/him-brain-context.types';
import { buildHumanIntelligenceProviderSemantics } from '../model-router/human-intelligence-provider-semantics';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import type { HypothesisReasoningContextResult } from '../hypothesis/hypothesis-reasoning-context.types';
import { RecommendationGroundingService } from '../recommendation/recommendation-grounding.service';
import { decideFastDeepRoute } from '../intelligence-runtime/fast-deep-runtime-decision-policy-v2';
import { BoundedForegroundIntelligenceGathererService } from '../intelligence-runtime/bounded-foreground-intelligence-gatherer.service';
import { CorrectionConfirmationService } from '../knowledge-corrections/correction-confirmation.service';
import { ProviderDisclosureGateService } from '../cognition/provider-disclosure.service';
import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';
import { QuestionForegroundSelectionService } from '../question/question-foreground-selection.service';
import { MemoryControlService } from '../memory/memory-control.service';
import { InteractionPreferencesService } from '../interaction-preferences/interaction-preferences.service';
import { interpretInteractionPreferenceCommand } from '../interaction-preferences/interaction-preference-command.interpreter';
import { resolveConversationLocale } from './conversation-turn-locale';
import { withAndeelSelfKnowledge } from '../capabilities/andeel-self-knowledge';
import { assertNoReplyIntentMarkup, ReplyIntentLeakError, stripReplyIntentMarkup, type ReplyIntents } from '../reply-intents/reply-intent-markup';
import { ReplyIntentsService, UNREAD_TURN_CAPABILITIES, type CapabilityStates, type TurnCapabilities } from '../reply-intents/reply-intents.service';

/** RECOVERY-01 Task 9 v1.1: what recording a reply's intents needs from its turn (availability, the preference version read). */
interface ReplyIntentTurn {
  readonly states: CapabilityStates;
  readonly preferenceVersion: number;
}
import type { ReplyIntentsView } from '../reply-intents/reply-intents.types';
import { actionAttempted } from '../reply-intents/reply-intents';
import { personCachePurge } from '../cognition/person-cache-purge';

// QHIA-005 amendment (PR #164), generalized by QHIA-014A: the ONE shared
// maximum foreground orchestration time spent waiting for OPTIONAL Human
// Intelligence enrichment. This is not a database/provider SLA and does not
// change the shared 5000 ms Data API transport timeout - it only stops a
// slow-but-not-failed Human Intelligence read from holding the foreground turn
// hostage. On expiry the foreground treats that channel as UNAVAILABLE and
// proceeds without it.
//
// QHIA-014A: the HSE Snapshot budget and the QHIA-005 Session Reflection budget
// are the SAME constant, deliberately. Both bounded reads are launched in the
// same synchronous HIM launch step and joined by the same single barrier, so
// the awaited Human Intelligence hold is
//
//   max(snapshot bounded hold, reflection bounded hold) <= 300 ms
//
// and never their 600 ms sum. There is no second stage, no serial Snapshot-then
// -Reflection wait, and no 5-second fallback.
const HUMAN_INTELLIGENCE_FOREGROUND_WAIT_BUDGET_MS = 300;

// QHIA-014A: the Snapshot foreground outcome is a bounded two-state answer.
//
// UNAVAILABLE is OMISSION, never a measurement answer: it is not an EMPTY
// snapshot, not UNKNOWN metrics, not zero/moderate metrics, not a placeholder
// ordinal category, not a fabricated generatedAt, and never a stale or older
// snapshot from any previous turn. There is no cross-turn cache on this path.
type HimSnapshotForegroundRead =
  | { state: 'AVAILABLE'; value: HimIntelligenceSnapshot }
  | { state: 'UNAVAILABLE' };

// QHIA-014A: the module-private, structurally typed Snapshot budget expiry.
//
// Budget expiry is classified by CONSTRUCTOR IDENTITY, never by substring
// matching against an arbitrary upstream error message, so no upstream failure
// can ever impersonate it and no expiry can ever be mistaken for an authority
// answer. It is never exported, never thrown across a service boundary, and
// never reaches the caller: the wrapper converts it into UNAVAILABLE at the one
// place it is created.
class HimSnapshotForegroundWaitBudgetExceededError extends Error {
  constructor() { super('HIM_SNAPSHOT_FOREGROUND_WAIT_BUDGET_EXCEEDED'); }
}

/** S8B-04 (CP1): how the turn reached ANDEEL. Only the Voice Note runner passes VOICE_NOTE; absent means typed. */
export interface OrchestrateOptions {
  readonly modality?: 'VOICE_NOTE';
  /**
   * S8B-04 (CP2, Fast Voice Path, D-S2/D-S3): the automatic voice reply of a VOICE_NOTE turn. When present (and the
   * router streams), the reply is generated through the incremental release guard and every released piece is handed
   * to it to be spoken while the rest is still generated; its end is told on every outcome. Absent, the turn runs exactly
   * as before. Never passed for a typed turn.
   */
  readonly liveReply?: LiveReplySink;
  /**
   * CTKL-01 (D-CTKL-05): the person's IANA zone as their phone sent it with the typed turn (`X-Andeel-Time-Zone`). It only
   * sets the clock the grounded reading context is read in (validated there; absent or invalid, UTC, stated).
   */
  readonly timeZone?: string;
}

interface VoiceReplyChannel {
  readonly text: string;
  /** RECOVERY-01 Task 8: the brain's performance, directions at offsets in `text` (kept speech-only, for Listen). */
  readonly performance: SpeechPerformance;
  readonly hints: readonly StoredSpeechHint[];
}

/** RECOVERY-01 Task 9: a reply whose intent markers could not be separated with certainty, or with nothing else left. */
export class ReplyIntentMalformedError extends Error {
  constructor() {
    super('REPLY_INTENT_MALFORMED');
    this.name = 'ReplyIntentMalformedError';
  }
}

/** A voice-note reply whose speech markers could not be separated with certainty (S8B-04 CP1, item C3). No text. */
export class SpeechMarkupMalformedError extends Error {
  constructor() {
    super('SPEECH_MARKUP_MALFORMED');
    this.name = 'SpeechMarkupMalformedError';
  }
}

@Injectable()
export class ConversationOrchestratorService {
  constructor(
    private readonly repository: ConversationRepository,
    @Inject(CONTEXT_BUILDER) private readonly contextBuilder: ContextBuilder,
    @Inject(SAFETY_RESPONSE_GATE) private readonly safetyGate: SafetyResponseGate,
    @Inject(BEHAVIORAL_RESPONSE_POLICY) private readonly behavioralPolicy: BehavioralResponsePolicy,
    private readonly himContextSelector: HimTurnContextSelectionService,
    private readonly himSnapshot: HimIntelligenceSnapshotService,
    private readonly himReasoningConsumption: HimReasoningConsumptionService,
    private readonly himFastDeepConsumption: HimFastDeepConsumptionService,
    private readonly himInteractionAdaptation: HimInteractionAdaptationService,
    private readonly himContextualCurrentIntelligence: HimContextualCurrentIntelligenceService,
    private readonly himSessionReflectionConsumption: HimSessionReflectionConsumptionService,
    private readonly himCrossContextForeground: HimCrossContextForegroundAggregationService,
    private readonly himBrainContext: HimBrainContextService,
    private readonly foregroundIntelligenceGatherer: BoundedForegroundIntelligenceGathererService,
    private readonly questionForegroundSelection: QuestionForegroundSelectionService,
    private readonly integratedContextBudget: IntegratedContextBudgetAssemblerService,
    private readonly recommendationGrounding: RecommendationGroundingService,
    @Inject(MODEL_ROUTER) private readonly router: ModelRouter,
    private readonly correlation:CorrelationService,
    private readonly telemetry:TelemetryService,
    private readonly memoryControl: MemoryControlService,
    private readonly interactionPreferences: InteractionPreferencesService,
    // S8B-03 (CP1, E8): the voice source of a Memory command; absent (tests, no voice module), every turn is typed.
    @Optional() private readonly voiceNotes?: VoiceNotesRepository,
    // S8B-04 (CP1): where a voice-note reply's speech channel (performance + validated hints) is kept; absent, nothing is kept.
    @Optional() private readonly replySpeech?: ReplySpeechRepository,
    // RECOVERY-01 Task 9: the capability truth and the reply intents ledger; absent (tests), every gated capability is
    // UNKNOWN and nothing a reply prepares is recorded (its markers are still removed).
    @Optional() private readonly replyIntents?: ReplyIntentsService,
    // ISR-01 AI-01 (0265): the Personal reply's disclosure gate; absent (tests), nothing is asked.
    @Optional() private readonly providerDisclosure?: ProviderDisclosureGateService,
    // ISR-01 Stage 3 (§2.6): the reply intent CONFIRM_CORRECTION; absent (tests) or its flag off, the guidance is unchanged.
    @Optional() private readonly correctionConfirmation?: CorrectionConfirmationService,
  ) {}

  async orchestrate(accessToken: string, userId: string, userTurn: ConversationTurn, options: OrchestrateOptions = {}): Promise<OrchestratedTurnResult> {
    if (userTurn.status === 'COMPLETED') {
      return this.currentResult(accessToken, userId, userTurn);
    }

    // A GENERATING replay is a liveness check, never new work: the bounded
    // server-side recovery runs exactly once, and whether the lease is live
    // (no-op) or expired (canonical FAILED), the caller gets current canonical
    // state with zero downstream engine or provider calls and no re-claim.
    if (userTurn.status === 'GENERATING') {
      const recovered = await this.repository.recoverExpiredGeneratingTurn(userTurn.session_id, userId, userTurn.id);
      return this.currentResult(accessToken, userId, recovered ?? userTurn);
    }

    // QIR-002: the FAST/DEEP decision is taken EXACTLY ONCE here, by the pure
    // deterministic v2 policy, on the eligible RECEIVED path and BEFORE the
    // canonical claim. It is CPU-only: no database, network, provider, model
    // registry, Memory, HIM, Hypothesis, Confidence, Recommendation, Question or
    // Safety read participates in choosing the path, so routing adds zero
    // intelligence-read latency and zero LLM calls. The claim boundary carries
    // only the durable route PAIR; the signals and score stay in process as
    // explanatory execution metadata and never reach persistence, the provider,
    // or any semantic subsystem.
    const selection = decideFastDeepRoute(userTurn.content);
    // PROD-SEC-02: provider-bearing generation starts only under this exchange's database work lease (migration
    // 0131), taken BEFORE the claim so a RECEIVED turn admitted earlier - by a crashed request or a direct RPC
    // caller - can never be generated beside the user's other live work. The turn is already committed, so a
    // deferral never fails it: it stays RECEIVED, recoverable by a later replay, and the answer is retryable.
    const work = await enterForegroundTurnWork(userTurn.session_id, userTurn.id);
    if (work === 'LIMITED') throw new ServiceUnavailableException('Conversation turn work is temporarily deferred.');
    if (work === 'IN_PROGRESS') {
      // Another live request owns this exchange's work: this one reports canonical state and starts nothing.
      const current = await this.repository.findTurn(accessToken, userTurn.session_id, userId, userTurn.id);
      return this.currentResult(accessToken, userId, current ?? userTurn);
    }
    const claimed = await this.repository.claimTurn(userTurn.session_id, userId, userTurn.id,
      { path: selection.path, reason: selection.reason });
    if (!claimed) {
      // Claim lost: another request/process won RECEIVED -> GENERATING (or the
      // turn is already terminal). The loser applies the same bounded recovery
      // check on a canonical GENERATING reread and never starts provider work.
      // It also records NO canonical routing decision: the winner alone owns
      // the durable route, so the loser's identical computation stays local and
      // never becomes a competing canonical route or a duplicate metric.
      const current = await this.repository.findTurn(accessToken, userTurn.session_id, userId, userTurn.id);
      if (current?.status === 'GENERATING') {
        const recovered = await this.repository.recoverExpiredGeneratingTurn(current.session_id, userId, current.id);
        return this.currentResult(accessToken, userId, recovered ?? current);
      }
      return this.currentResult(accessToken, userId, current ?? userTurn);
    }
    // Only the canonical claim WINNER records the routing decision, and the
    // metric is fail-soft: telemetry can never alter routing or the outcome.
    this.telemetry.recordRoutingDecision(selection);

    const execute=async()=>{try {
      const context = await this.engine('context_builder',selection.path,()=>this.contextBuilder.build(accessToken, userId, userTurn));
      const safety = await this.engine('safety_gate',selection.path,()=>this.safetyGate.evaluate(userTurn.content, context));
      if (safety.disposition === 'BLOCK') {
        const finalized = await this.repository.finalizeTurn({
          sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id,
          assistantTurnId: randomUUID(), content: safety.deterministicResponse!, safetyDisposition: safety.disposition,
        });
        if (!finalized) { options.liveReply?.end({ kind: 'FAILED' }); return this.currentResult(accessToken, userId, claimed); }
        this.telemetry.recordTurnOutcome('blocked',selection.path);
        this.speakWhole(options.liveReply, finalized.assistantTurn, true);
        return { userTurn: finalized.userTurn, assistantTurn: finalized.assistantTurn };
      }
      // W3-MEGA-M (E2E-D-13): an explicit conversational Memory request (P1 §9) - what ANDEEL remembers, remember,
      // correct, forget, stop relying on - is answered from canonical Memory truth, never by the provider. Only an
      // ALLOW turn is eligible: a GUIDED turn keeps its Safety guidance on the ordinary provider path. The boundary is
      // deterministic and reads only the caller's own Memory; `null` means "not a Memory request" and the turn
      // continues below untouched. A plan is committed by ONE database transaction that applies the Memory change,
      // records the command and finalizes this turn with the reply for the outcome actually committed, so the change
      // and the reply that reports it exist together or not at all. It launches no Human Intelligence, Memory
      // retrieval, Hypothesis, Question or provider work; a failure here fails the turn closed like any other stage.
      // IP-IMP-01 (WP2): an EXPLICIT DURABLE interaction-preference command (the closed deterministic grammar; no model,
      // no classifier) is answered from the canonical record, never by the provider. Like a Memory command it is
      // eligible on an ALLOW turn only: a GUIDED turn keeps its Safety guidance on the ordinary provider path and stores
      // nothing. ONE database transaction applies the one-field compare-and-set and finalizes this turn with the reply
      // for the outcome actually committed (SAVED / UNCHANGED / STALE), so a stale or failed command is never
      // acknowledged as saved. No Memory is written: the record is the only durable preference authority. A temporary
      // request carries no durable marker, is not a command, and continues below as ordinary conversation.
      const preferenceCommand = safety.disposition === 'ALLOW' ? interpretInteractionPreferenceCommand(userTurn.content) : null;
      if (preferenceCommand) {
        const plan = await this.engine('interaction_preferences',selection.path,()=>this.interactionPreferences.planCommand(accessToken, userId, preferenceCommand));
        const finalized = await this.repository.finalizeInteractionPreferenceTurn({
          sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, assistantTurnId: randomUUID(), plan,
        });
        if (!finalized) { options.liveReply?.end({ kind: 'FAILED' }); return this.currentResult(accessToken, userId, claimed); }
        this.telemetry.recordTurnOutcome('completed',selection.path);
        this.speakWhole(options.liveReply, finalized.assistantTurn);
        return { userTurn: finalized.userTurn, assistantTurn: finalized.assistantTurn };
      }
      if (safety.disposition === 'ALLOW') {
        const previousUserContent = [...context].slice(0, -1).reverse().find(({ role }) => role === 'USER')?.content;
        const memoryControl = await this.engine('memory_control',selection.path,()=>this.memoryControl.plan({
          accessToken, userId, sessionId: userTurn.session_id, sourceTurnId: userTurn.id, content: userTurn.content,
          ...(previousUserContent !== undefined ? { previousUserContent } : {}),
          // S8B-03 (E8): read only once a Memory command is planned; the database re-checks the band under its locks.
          ...(this.voiceNotes ? { readVoiceSource: (answersCommandId: string | undefined) => this.voiceNotes!.memoryCommandVoice(userId, userTurn.session_id, userTurn.id, answersCommandId) } : {}),
        }));
        if (memoryControl) {
          const finalized = await this.repository.finalizeMemoryControlTurn({
            sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, assistantTurnId: randomUUID(), plan: memoryControl,
          });
          if (!finalized) { options.liveReply?.end({ kind: 'FAILED' }); return this.currentResult(accessToken, userId, claimed); }
          if (memoryControl.outcome === 'NOT_HEARD_CLEARLY') this.telemetry.recordOperationalOutcome('VOICE_MEMORY_COMMAND_NOT_HEARD', 'memory_command', 'not_heard');
          // ISR-01 A1-P4 (§4.6 step 6): the FORGET and its suppression committed together (0249); this process's caches of the
          // person are purged at once, before the turn is answered.
          if (finalized.outcome === 'FORGOTTEN') personCachePurge.purgePerson(userId);
          this.telemetry.recordTurnOutcome('completed',selection.path);
          this.speakWhole(options.liveReply, finalized.assistantTurn);
          return { userTurn: finalized.userTurn, assistantTurn: finalized.assistantTurn };
        }
      }
      // IP-IMP-01 (WP4): the ONE bounded owner-scoped read of the canonical Interaction Preferences record, launched
      // beside the lanes below and joined before the Behavioral Runtime renders its guidance. It never degrades: a failed
      // or malformed read is NOT "no preference" - it rejects at the join and fails the turn closed through the outer
      // failure path with zero provider calls. The swallow handler only prevents an unhandled rejection meanwhile.
      const interactionPreferencesPromise = this.engine('interaction_preferences',selection.path,()=>this.interactionPreferences.readForTurn(accessToken, userId));
      interactionPreferencesPromise.catch(() => undefined);
      // RECOVERY-01 Task 9: the person's capability availability NOW (0233, the existing gates composed), launched beside the
      // preference read. Fail-soft by construction: an unreadable answer is UNKNOWN for every gated capability, never
      // AVAILABLE, and never the turn's failure.
      // ISR-01 Stage 3 (§2.6 item 4): the one open, not yet asked correction of this conversation, launched beside the reads
      // above. Fail-soft (null); its flag off, no read at all.
      const confirmationPromise = this.correctionConfirmation ? this.correctionConfirmation.prepare(userId, userTurn.session_id).catch(() => null) : Promise.resolve(null);
      const capabilitiesPromise: Promise<TurnCapabilities> = this.replyIntents
        ? this.replyIntents.capabilities(accessToken, userTurn.session_id) : Promise.resolve(UNREAD_TURN_CAPABILITIES);
      // QIR-003: the frozen Human Intelligence foreground lane is LAUNCHED
      // HERE - byte-identical inside - and is no longer awaited inline. Its
      // ONE barrier, its shared 300 ms wait class, its zero-required-wait
      // optional channels, its relevance/non-inference/privacy rules and its
      // fail-closed integrity behavior are exactly as QHIA froze them; the
      // join below simply awaits this already-running lane.
      const himForegroundLanePromise = this.engine('him_context',selection.path,async()=>{const himSelection = this.himContextSelector.select(claimed);
      // QHIA-005: the HSE Intelligence Snapshot read and the one-metric
      // hbs.reflection selective read (QHIA-004 boundary, exactly one batch
      // request) are LAUNCHED CONCURRENTLY for the same authoritative session
      // selection - Reflection is never a serial network stage after the
      // Snapshot, and never a second full contextual read.
      //
      // QHIA-014A: the Snapshot read is STARTED here, synchronously and exactly
      // once, and is then handed to its own foreground budget boundary. The
      // foreground never awaits the raw read again: a slow, hung, or
      // transport-unavailable Snapshot can no longer inherit the shared 5000 ms
      // Data API timeout, hold the turn past the shared 300 ms Human
      // Intelligence budget, or fail the turn on a transport that simply could
      // not answer.
      const snapshotReadPromise = this.withSnapshotForegroundBudget(this.himSnapshot.getSnapshot(
        accessToken,
        himSelection.contextKind,
        himSelection.contextId,
      ));
      // Reflection is optional enrichment: a failed read, or a read still
      // pending when the foreground wait budget expires, stays visible as a
      // rejection through its nested engine span but degrades to no guidance
      // instead of failing the turn - fail-closed consumption, never invented
      // fallback data.
      const reflectionReadPromise = this.engine('him_reflection_context',selection.path,()=>this.withSessionReflectionForegroundBudget(()=>this.himContextualCurrentIntelligence.getCurrentSelection(
        userId,
        accessToken,
        'CONVERSATION_SESSION',
        himSelection.contextId,
        ['hbs.reflection'],
      ))).then(
        (value) => ({ state: 'AVAILABLE' as const, value }),
        () => ({ state: 'UNAVAILABLE' as const }),
      );
      // QHIA-009: the ONE cross-context foreground read is LAUNCHED HERE, in
      // the same synchronous step as the Snapshot and Reflection reads, so it
      // begins concurrently with them and never after either one finishes.
      //
      // It replaces the two independent QHIA-007 and QHIA-008 launches that
      // preceded it. It is exactly ONE external Data API request against the
      // migration-0060 aggregate-v3 RPC, which WRAPS the unchanged
      // migration-0059 aggregate v2 - itself wrapping the unchanged
      // migration-0058 aggregate v1 and the unchanged migration-0059
      // Goal-motivation authority - plus the unchanged migration-0060
      // Relationship-communication authority: the orchestrator calls no
      // direct read, issues no backup request, keeps no aggregate-v1 or
      // aggregate-v2 fallback, and never races one transport against another.
      // QHIA-011 therefore adds ZERO external foreground requests and ZERO
      // incremental foreground wait. All four channels share one external
      // settlement - intentional - so a still-pending aggregate means no
      // channel is used for this turn rather than a fallback fan-out.
      //
      // It carries ZERO INCREMENTAL FOREGROUND WAIT: no new timeout is
      // introduced, the existing 300 ms QHIA-005 Reflection budget is neither
      // reused nor extended, and the foreground never awaits this promise.
      // The settlement handler below is attached IMMEDIATELY (so a rejection
      // is always handled and can never become an unhandled rejection) and
      // simply records the decoded guidance if - and only if - the read
      // settles successfully BEFORE the existing foreground barrier closes.
      // Anything that settles later is discarded for good: it cannot delay
      // dispatch, mutate an in-flight provider request, be consumed by this
      // turn, or be carried into any other turn or session, and no cross-turn
      // cache exists anywhere on this path.
      let crossContextForegroundSettled: HimCrossContextForegroundGuidance | undefined;
      let crossContextForegroundBarrierClosed = false;
      const crossContextForegroundReadPromise = this.engine('him_cross_context_foreground',selection.path,()=>this.himCrossContextForeground.read(
        userId,
        accessToken,
        himSelection.contextId,
      ));
      crossContextForegroundReadPromise.then(
        (value) => { if (!crossContextForegroundBarrierClosed) crossContextForegroundSettled = value; },
        () => undefined,
      );
      // QHIA-012: the ONE optional Brain Context read is LAUNCHED HERE, in the
      // same synchronous step as the Snapshot, Reflection and aggregate-v3
      // reads, so it begins concurrently with them and never after any of them
      // finishes.
      //
      // It is exactly ONE external Data API request against the migration-0061
      // authenticated RPC, which resolves the immediately preceding canonical
      // USER turn, that turn's durable typed Brain Context materialization, and
      // the CURRENT QHIA-006 binding revalidation server-side, in one round
      // trip. The heavy Human Intelligence work happened in the PREVIOUS turn's
      // post-response background path; this turn only collects it.
      //
      // It carries ZERO INCREMENTAL FOREGROUND WAIT. No new timeout is
      // introduced, the existing 300 ms QHIA-005 Reflection budget is neither
      // reused nor extended, no sleep is added, no new barrier is created, and
      // the foreground NEVER awaits this promise. The settlement handler below
      // is attached IMMEDIATELY (so a rejection is always handled and can never
      // become an unhandled rejection) and simply records the decoded context if
      // - and only if - the read settles successfully BEFORE the existing
      // foreground barrier closes. Anything that settles later is discarded for
      // good: it cannot delay dispatch, mutate an in-flight provider request,
      // trigger a second provider call, be consumed by this turn, or be carried
      // into any other turn or session, and no cross-turn cache exists anywhere
      // on this path.
      let brainContextSettled: HimBrainContext | undefined;
      let brainContextBarrierClosed = false;
      const brainContextReadPromise = this.engine('him_brain_context',selection.path,()=>this.himBrainContext.read(
        userId,
        accessToken,
        himSelection.contextId,
        claimed.id,
      ));
      brainContextReadPromise.then(
        (value) => { if (!brainContextBarrierClosed) brainContextSettled = value; },
        () => undefined,
      );
      const [snapshotRead, reflectionRead] = await Promise.all([snapshotReadPromise, reflectionReadPromise]);
      // The existing foreground barrier - and the ONLY one. Reading the
      // recorded values here adds no await of any kind: an already-settled
      // aggregate yields all four existing guidance contracts, an
      // already-settled Brain Context read yields this turn's advisory Brain
      // Context, and a still-pending or rejected one of either is simply absent
      // for this turn.
      crossContextForegroundBarrierClosed = true;
      brainContextBarrierClosed = true;
      const situationStressGuidance = crossContextForegroundSettled?.situationStress;
      const decisionAttentionGuidance = crossContextForegroundSettled?.decisionAttention;
      const goalMotivationGuidance = crossContextForegroundSettled?.goalMotivation;
      const relationshipCommunicationGuidance = crossContextForegroundSettled?.relationshipCommunication;
      // QHIA-014A: the ENTIRE Snapshot-derived lane runs only on a real
      // canonical Snapshot. When the Snapshot is UNAVAILABLE nothing here is
      // called on a fabricated input: no reasoning transform, no QHIA-001
      // adaptation, no FAST/DEEP projection. The lane is simply absent for this
      // turn, and the next turn performs its own read.
      //
      // The chain itself is unchanged: transform -> derive -> project, with the
      // adaptation derived from the reasoning context BEFORE the FAST/DEEP
      // density projection, so it stays path-independent and never selects the
      // path. Every integrity failure inside it still propagates and fails the
      // turn closed before provider generation.
      let snapshotModelContext: HimModelContext | undefined;
      let adaptation: HimInteractionAdaptation | undefined;
      if (snapshotRead.state === 'AVAILABLE') {
        const himReasoningContext = this.himReasoningConsumption.transform(snapshotRead.value);
        adaptation = this.himInteractionAdaptation.derive(himReasoningContext);
        snapshotModelContext = this.himFastDeepConsumption.project(selection.path, himReasoningContext);
      }
      // The pure Reflection consumption boundary fails closed on a malformed
      // selection; on this optional enrichment path that failure also degrades
      // to omitted guidance and never alters the HSE adaptation or the turn.
      let reflectionGuidance: HimSessionReflectionGuidance | undefined;
      if (reflectionRead.state === 'AVAILABLE') {
        try { reflectionGuidance = this.himSessionReflectionConsumption.consume(reflectionRead.value); } catch { reflectionGuidance = undefined; }
      }
      return {himContext:snapshotModelContext,himInteractionAdaptation:adaptation,himSessionReflectionGuidance:reflectionGuidance,himSituationStressGuidance:situationStressGuidance,himDecisionAttentionGuidance:decisionAttentionGuidance,himGoalMotivationGuidance:goalMotivationGuidance,himRelationshipCommunicationGuidance:relationshipCommunicationGuidance,himBrainContext:brainContextSettled};});
      // QIR-003: the bounded Memory + Hypothesis foreground gather is LAUNCHED
      // HERE, in the SAME synchronous post-Safety stage as the frozen Human
      // Intelligence lane above and BEFORE either lane is awaited. Memory and
      // Hypothesis do not depend on Human Intelligence or on each other, so
      // all three independent foreground lanes start together: Memory is never
      // a serial stage after the Human Intelligence barrier, and Hypothesis is
      // never a serial stage after Memory. Inside the gatherer both sources
      // share ONE absolute 5000 ms non-HI foreground ceiling that starts at
      // this launch - a structural safety ceiling derived from the canonical
      // Data API transport boundary, NOT the QHIA 300 ms Human Intelligence
      // budget (untouched, and never applied to these sources), NOT a
      // whole-turn budget, and NOT a provider latency budget. Safety has
      // already authorized this turn: the BLOCK short-circuit returns above
      // before any of these launches, so a blocked turn performs zero Memory,
      // Hypothesis, Recommendation and provider work.
      // ISR-01 G2 Closure §3: the turn's ONE reply-knowledge answer (one coverage read, launched here with the gather): it
      // gates the gather's two sources and, below, this conversation's topic names in the capability guidance.
      const replyKnowledge = this.foregroundIntelligenceGatherer.replyKnowledgeGate?.(userId);
      // ISR-01 AI-01 (0265): the turn's ONE reply-disclosure read, launched here with the gather (it never rejects); it is
      // awaited right before the reply request is sent.
      const replyDisclosure = this.providerDisclosure?.replyGate(userId);
      const foregroundGatherPromise = this.foregroundIntelligenceGatherer.gather({
        // CTKL-01 (D-CTKL-04): the turn's own conversation grounds the Hypothesis read (0213).
        userId, accessToken, content: userTurn.content, path: selection.path, sessionId: userTurn.session_id,
        // CTKL-01 (D-CTKL-05): the clock of that read - the person's zone, when their phone sent one.
        ...(options.timeZone !== undefined ? { timeZone: options.timeZone } : {}),
        ...(replyKnowledge ? { replyKnowledge } : {}),
      });
      // The swallow handler is attached IMMEDIATELY so a hard gather failure
      // that settles while the Human Intelligence lane is still being awaited
      // can never become an unhandled rejection. It changes nothing else: the
      // ORIGINAL rejection still propagates through the gather join below and
      // fails the turn closed through the existing outer failure path before
      // any provider generation.
      foregroundGatherPromise.catch(() => undefined);
      // QIR-006: the bounded formal Question selection lane is LAUNCHED HERE,
      // in the SAME synchronous post-Safety stage as the frozen Human
      // Intelligence lane and the QIR-003 gather above and BEFORE any lane is
      // awaited - so Question selection never waits behind Memory, Hypothesis
      // or Human Intelligence, and none of them ever waits behind Question
      // selection. It is launched ONLY on a Safety ALLOW disposition: a GUIDED
      // turn (like the BLOCK short-circuit above) performs ZERO formal
      // Question selection - no reservation, no selection RPC, no
      // QuestionContext. The service owns its frozen 300 ms QIR-006 foreground
      // wait ceiling internally (its own module, its own timer - this
      // orchestrator gains no new timer and no new barrier), and its swallow
      // handler is attached IMMEDIATELY so a hard selection failure that
      // settles while an earlier lane is still being awaited can never become
      // an unhandled rejection: the ORIGINAL rejection still propagates
      // through the question join below and fails the turn closed before any
      // provider generation.
      const questionSelectionPromise = safety.disposition === 'ALLOW'
        ? this.questionForegroundSelection.select({ userId, sessionId: userTurn.session_id, sourceTurnId: userTurn.id, path: selection.path })
        : undefined;
      questionSelectionPromise?.catch(() => undefined);
      // The join: both lanes are ALREADY RUNNING, so awaiting them in sequence
      // waits for the slower of the frozen Human Intelligence lane and the
      // shared Memory/Hypothesis gather deadline - never their serial sum -
      // and introduces no new barrier construct and no new timer into this
      // orchestrator.
      const {himContext,himInteractionAdaptation,himSessionReflectionGuidance,himSituationStressGuidance,himDecisionAttentionGuidance,himGoalMotivationGuidance,himRelationshipCommunicationGuidance,himBrainContext}=await himForegroundLanePromise;
      // QHIA-013: the ONE Human Intelligence provider boundary conversion.
      //
      // Every value above already exists in memory at this point - this is pure
      // synchronous CPU-only object normalization that runs ONCE per
      // provider-generating turn. It issues no network request, no database
      // request, no provider call and no LLM call; it awaits nothing, creates no
      // Promise, no timer, no sleep, no retry, no barrier and no engine span;
      // and it reads no metric, no binding and no numeric value to derive
      // behavior. The zero-wait topology above - the Snapshot read, the 300 ms
      // Reflection budget, the aggregate-v3 read, the Brain Context read, the
      // one Promise.all and the single barrier-close point - is untouched.
      //
      // QHIA-014A: `humanIntelligence` is NOT all-or-nothing around the
      // Snapshot. When the Snapshot lane is absent, the compiler simply
      // receives no session reasoning and no QHIA-001 adaptation, and the
      // independent Reflection, aggregate-v3 and Brain Context channels still
      // compile into the same one envelope exactly as they always did. Only if
      // every channel is absent does the compiler return undefined and the
      // envelope stay off the request entirely.
      const humanIntelligence = buildHumanIntelligenceProviderSemantics({
        ...(himContext ? { himContext } : {}),
        ...(himInteractionAdaptation?.adaptationState === 'ACTIVE' ? { himInteractionAdaptation } : {}),
        ...(himSessionReflectionGuidance ? { himSessionReflectionGuidance } : {}),
        ...(himSituationStressGuidance ? { himSituationStressGuidance } : {}),
        ...(himDecisionAttentionGuidance ? { himDecisionAttentionGuidance } : {}),
        ...(himGoalMotivationGuidance ? { himGoalMotivationGuidance } : {}),
        ...(himRelationshipCommunicationGuidance ? { himRelationshipCommunicationGuidance } : {}),
        ...(himBrainContext ? { himBrainContext } : {}),
      });
      // QIR-003 gather join: a hard Memory or Hypothesis failure rejects here
      // with its ORIGINAL error and fails the turn closed through the existing
      // outer failure path; every approved degradation arrives as a typed
      // outcome instead. The gatherer has already emitted the bounded
      // per-source outcome telemetry and, for a hard Hypothesis failure, the
      // pre-existing hypothesis-context rejected/failed outcome metric.
      const { memory: memoryForeground, hypothesis: hypothesisForeground } = await foregroundGatherPromise;
      // QIR-006 question join: the selection lane was already running, so this
      // sequential await keeps slower-of semantics with the joins above and
      // introduces no new barrier. SELECTED carries the reservation identity
      // plus the sanitized QuestionContext; LEGITIMATE_EMPTY, availability
      // degradation and budget expiry all simply yield no Question for this
      // turn (never a fabricated opportunity, never a stale reservation from
      // another turn); a HARD selection failure rejects here with its ORIGINAL
      // error and fails the turn closed through the existing outer failure
      // path. A GUIDED turn never launched the lane at all.
      const questionForeground = questionSelectionPromise ? await questionSelectionPromise : undefined;
      // Provider-envelope Memory semantics: AVAILABLE carries the actual
      // retrieved Memory context; LEGITIMATE_EMPTY, OPTIONAL_AVAILABILITY_FAILURE
      // and FOREGROUND_BUDGET_EXPIRY all OMIT the Memory field (assemble drops
      // an empty array) while remaining fully distinguished internally and in
      // telemetry. Unavailable or expired Memory is OMISSION: never an
      // empty-memory assertion, never a remembered older answer, and never
      // fabricated content.
      const memoryContext = memoryForeground.state === 'AVAILABLE' ? memoryForeground.value : [];
      // Hypothesis is consumed ONLY from a legitimate typed outcome. An
      // unavailable or expired Hypothesis is never converted into a fabricated
      // canonical EMPTY result: it simply yields no Hypothesis field and no
      // Recommendation for this turn.
      let hypothesisResult: HypothesisReasoningContextResult | undefined;
      if (hypothesisForeground.state === 'AVAILABLE' || hypothesisForeground.state === 'LEGITIMATE_EMPTY') hypothesisResult = hypothesisForeground.value;
      if (hypothesisResult?.coverageState === 'EMPTY') this.telemetry.recordHypothesisContext('empty', selection.path);
      else if (hypothesisResult) this.telemetry.recordHypothesisContext('available', selection.path, hypothesisResult.context.contractVersion, hypothesisResult.context.candidateHypothesisCount, hypothesisResult.context.includedHypothesisCount);
      // Recommendation grounding stays deterministic, read-only and
      // Hypothesis-owned: it runs on an AVAILABLE result, may run on the
      // canonical legitimate EMPTY result, and is NEVER called for an
      // unavailable or expired Hypothesis. There is no Recommendation
      // fallback and no provider-generated replacement; a grounding invariant
      // failure still fails the turn closed before any provider generation.
      const recommendationGrounding = hypothesisResult ? this.recommendationGrounding.ground(hypothesisResult) : undefined;
      // IP-IMP-01 (WP4): the owner's durable preferences render inside the Behavioral Runtime's guidance (QIR-004
      // Mandatory Core, the ONE composeServerGuidance). All DEFAULT leaves the guidance exactly the Personal Text v2
      // (ACE-01: frozen Text v1 + the approved personality core).
      const interactionPreferences = await interactionPreferencesPromise;
      // RECOVERY-01 Task 9 (WP-A/B/C/D/F): ANDEEL's self-knowledge follows the Behavioral Runtime's text guidance - who it
      // is, initiative, capability truth with this person's availability, prepared actions and standing preferences (a
      // Safety GUIDED turn: identity and capability truth only, the humour suspension still last).
      // v1.1: this conversation's topics travel with the knowledge (a Replay part or a target is named, then grounded by the
      // server); the reply's intents are recorded against the preference version THIS turn read (the closed grammar's rule).
      const turnCapabilities = await capabilitiesPromise;
      const capabilities: ReplyIntentTurn = { states: turnCapabilities.states, preferenceVersion: interactionPreferences.version };
      const selfKnowledgeGuidance = withAndeelSelfKnowledge(this.behavioralPolicy.buildTextGuidance({
        preferences: interactionPreferences.preferences, safetyGuided: safety.disposition === 'GUIDED',
      }), { capabilities: turnCapabilities.states, topics: replyKnowledgeTopics(turnCapabilities.topics, replyKnowledge), surface: options.modality === 'VOICE_NOTE' ? 'VOICE_NOTE' : 'TEXT', safetyGuided: safety.disposition === 'GUIDED' });
      // ISR-01 Stage 3 (§2.6 item 4): reply intent CONFIRM_CORRECTION - ONE short confirmation question, never on a Safety
      // GUIDED turn. Without an open correction the guidance is byte for byte what it was.
      const confirmation = safety.disposition === 'GUIDED' ? null : await confirmationPromise;
      const textGuidance = confirmation ? `${selfKnowledgeGuidance}

${confirmation.guidance}` : selfKnowledgeGuidance;
      // S8B-04 (CP1, §7.3), RECOVERY-01 Task 8: a VOICE_NOTE turn's guidance is its own text guidance plus TM-04 (the brain's
      // performance direction; TM-01 is retired), and TM-03 only when the hint channel is on (CP1: OFF). Every other turn's guidance is exactly the text guidance, byte for byte.
      const voiceNote = options.modality === 'VOICE_NOTE';
      const behavioralGuidance = voiceNote ? withVoiceNoteChannel(textGuidance, { hints: SPEECH_HINT_POLICY !== 'OFF' }) : textGuidance;
      // ACE-01 (WP2): the request locale from deterministic facts only - an explicit language request in this message,
      // else the durable reply-language preference, else a conservative script indication, else `und`. Pure CPU work;
      // it names a language, never a dialect or a tone, and no provider renders it.
      const locale = resolveConversationLocale({ currentUserContent: userTurn.content, preferences: interactionPreferences.preferences });
      // QIR-004: the ONE final normalized provider-request assembly boundary.
      //
      // Everything that may reach the provider passes through here exactly
      // once. The assembler validates the canonical conversation shape, holds
      // Mandatory Core (hard Behavioral Guidance, Safety Guidance when present,
      // the always-present integration authority charter and the canonical
      // CURRENT USER turn) non-truncatable, and gives History, Memory, Human
      // Intelligence and the Hypothesis/Recommendation package ISOLATED
      // deterministic UTF-8 byte slices with no borrowing - so one oversized
      // optional subsystem can never evict another subsystem's independent
      // slice, and source SIZE never becomes source AUTHORITY.
      //
      // The Orchestrator no longer builds a competing final request: it hands
      // over these already-decided values and passes the ONE assembled request
      // straight to the router. A QIR-004 structural/integrity failure rejects
      // HERE, before the model_router engine span, and fails the turn closed
      // through the existing outer failure path with zero provider generation.
      //
      // This is pure synchronous CPU work: no await, no timer, no barrier, no
      // network, no database, no persistence, and no extra LLM or provider
      // call. The QIR-003 gather topology and the frozen QHIA lane above are
      // untouched - QIR-004 acts only AFTER their legitimate outcomes exist.
      const assembled = this.integratedContextBudget.assemble({
        task: 'CONVERSATIONAL_RESPONSE', path: selection.path,
        complexity: selection.path === 'DEEP' ? 'HIGH' : 'LOW',
        behavioralGuidance, ...(safety.safetyGuidance ? { safetyGuidance: safety.safetyGuidance } : {}),
        messages: context, currentUserContent: userTurn.content,
        memoryContext,
        // QHIA-013: exactly ONE Human Intelligence provider field. The eight
        // legacy Human Intelligence request fields are gone - not aliased, not
        // duplicated, not kept for compatibility. Brain Context still travels as
        // its own separate data lane INSIDE this envelope, never merged into the
        // session reasoning lane, and is still present only when its read
        // settled successfully before the existing barrier AND carried at least
        // one surviving signal.
        ...(humanIntelligence ? { humanIntelligence } : {}),
        ...(hypothesisResult?.coverageState === 'AVAILABLE' ? { hypothesisContext: hypothesisResult.context } : {}),
        ...(recommendationGrounding?.coverageState === 'AVAILABLE' ? { recommendationContext: recommendationGrounding.context } : {}),
        // QIR-006: the sanitized QuestionContext is OFFERED to the atomic
        // 8 KiB Question slice only when a formal opportunity was actually
        // SELECTED for this turn. The assembler includes it whole or omits it
        // whole; an omitted or never-selected Question changes presence only.
        ...(questionForeground?.state === 'SELECTED' ? { questionContext: questionForeground.questionContext } : {}),
        locale, modality: 'TEXT',
        // S8A-01 (Product Owner, 2026-10-21): DEEP 20 s, a controlled change measured at CP4 (a full DEEP completion with
        // thinking needs about 15 s). S8A-02 CP3 correction (Product Owner, 2026-10-22): FAST 10 s, measured on the 111
        // uncensored CP3 Round 8 FAST replies (provider time = 1.33 s + 7.2 ms per token; 3 s cut every reply over ~230
        // tokens, 27 / 111 complete useful replies); 10 s covers a FAST reply up to its own 1024-token ceiling (~8.7 s, ~9.4 s
        // at +2 SD). A reply is never slower for it: only a reply that would have been discarded now arrives. Each provider
        // still caps the request with its own ceiling. S8A-02 CP3 Final Correction Approval (Product Owner, 2026-10-22):
        // Personal DEEP 25 s (was 20 s), with the DeepSeek router ceiling raised to match; DEEP max_tokens 2800 needs ~19.3 s,
        // so 25 s leaves the margin a slow provider response needs. Nothing above blocks it: foreground deadline 90 s (min 30 s),
        // GENERATING recovery 120 s, mobile window 120 s. The Shared / Public budgets are their own and unchanged.
        latencyBudgetMs: selection.path === 'DEEP' ? 25000 : 10000,
        costBudget: 'LOW', safetyLevel: 'STANDARD',
      });
      // ISR-01 AI-01 (0265): no reply request is sent unless the REPLY disclosure in force - the current text, which this
      // person agreed to - names the selected provider. Not covered: PROVIDER_NOT_COVERED, the turn fails through the
      // existing failure path below (existing copy, no new words) and nothing is recorded as a cognitive failure (no HELD).
      // Independent of the cognitive-analysis consent. Until a text is installed: covered, unchanged.
      await replyDisclosure?.require();
      // The question travels in this final request: the person's answer can only come from a later turn (0282).
      if (confirmation) await this.correctionConfirmation?.markAsked(userId, confirmation.pendingId, userTurn.id);
      const live = voiceNote && options.liveReply && this.router.stream ? options.liveReply : undefined;
      if (live) return await this.streamVoiceNoteReply(live, assembled.request, safety.disposition, selection.path, accessToken, userId, userTurn, claimed,
        assembled.request.questionContext !== undefined && questionForeground?.state === 'SELECTED' ? questionForeground.bindingId : undefined, hypothesisResult, capabilities);
      const candidate = await this.engine('model_router',selection.path,()=>this.router.generate(assembled.request));
      // QIR-004 Fix 01: `consumed` is authorized by the FINAL NORMALIZED
      // REQUEST the provider actually received - never by the pre-budget
      // upstream Hypothesis result.
      //
      // Before QIR-004 the two were the same thing: every legitimate AVAILABLE
      // Hypothesis reaching this point was sent to the provider. That is no
      // longer total. A legitimately AVAILABLE Hypothesis can now be omitted by
      // the QIR-004 atomic 24 KiB Hypothesis+Recommendation package budget, in
      // which case the upstream `available` outcome stays correct, QIR-004
      // records HYPOTHESIS_RECOMMENDATION = OMITTED_BUDGET, and the provider
      // never saw the Hypothesis - so no `consumed` outcome may be emitted.
      //
      // Placement is deliberately unchanged: still AFTER successful provider
      // generation, so a failed provider call still records no `consumed`. No
      // new outcome is introduced and the existing telemetry contract keeps its
      // exact name and dimensions.
      if (assembled.request.hypothesisContext !== undefined) this.telemetry.recordHypothesisContext('consumed', selection.path, assembled.request.hypothesisContext.contractVersion, assembled.request.hypothesisContext.candidateHypothesisCount, assembled.request.hypothesisContext.includedHypothesisCount);
      // S8B-04 (CP1, item C): a VOICE_NOTE reply's speech channel is separated here, and ONLY here; a typed turn's output
      // never passes through the parser and is stored exactly as generated. A reply whose markers cannot be separated
      // with certainty throws into the existing failure path below (the turn fails, nothing is stored or shown, no extra
      // model call, no substitute wording).
      // RECOVERY-01 Task 9: the reply's intent channel is separated FIRST, on every path (typed included), by its ONE
      // parser; a reply without markers is unchanged byte for byte. Uncertain markers fail the turn closed (no text).
      const separated = this.separateReplyIntents(candidate.content);
      const voiceReply = voiceNote ? this.separateVoiceNoteChannel(separated.text, safety.disposition === 'GUIDED') : null;
      await this.recordReadingSupply(userTurn, hypothesisResult, assembled.request.hypothesisContext !== undefined);
      const finalized = await this.repository.finalizeTurn({
        sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id,
        assistantTurnId: randomUUID(), content: voiceReply ? voiceReply.text : separated.text, safetyDisposition: safety.disposition,
        // QIR-006: the reservation is BOUND when and only when the sanitized
        // QuestionContext actually survived final provider-request assembly -
        // authorized by the FINAL NORMALIZED REQUEST the provider received,
        // exactly like the QIR-004 Fix 01 `consumed` rule, never by the
        // pre-budget selection outcome. A budget-omitted Question sends no
        // binding identity, so the same atomic finalization RELEASES the
        // unconsumed reservation instead.
        ...(assembled.request.questionContext !== undefined && questionForeground?.state === 'SELECTED'
          ? { questionBindingId: questionForeground.bindingId } : {}),
      });
      if (!finalized) { options.liveReply?.end({ kind: 'FAILED' }); return this.currentResult(accessToken, userId, claimed); }
      if (voiceReply) await this.recordVoiceReplyChannel(userId, finalized.assistantTurn.id, voiceReply);
      const replyIntents = await this.recordReplyIntents(userId, userTurn.id, separated.intents, capabilities, safety.disposition === 'GUIDED');
      this.telemetry.recordTurnOutcome('completed',selection.path);
      return { userTurn: finalized.userTurn, assistantTurn: finalized.assistantTurn, ...(replyIntents ? { replyIntents } : {}) };
    } catch {
      options.liveReply?.end({ kind: 'FAILED' });
      this.telemetry.recordTurnOutcome('failed',selection.path);
      await this.repository.failTurn(userTurn.session_id, userId, userTurn.id);
      throw new ServiceUnavailableException('Conversation generation failed.');
    }};
    if(!this.correlation.current())return execute();this.correlation.bindCanonical(claimed.session_id,claimed.id);return this.correlation.withOrchestration(execute);
  }

  /**
   * RECOVERY-01 Task 9: the visible reply and its intent channel. A reply without markers is returned unchanged; with
   * markers, the visible text is what the one parser leaves (its trailing whitespace trimmed). Throws (into the turn's
   * failure path) when the markers cannot be separated with certainty, when nothing visible is left, or when the
   * tripwire finds an opener the parser left. Counted by class only; never the text.
   */
  private separateReplyIntents(raw: string): { readonly text: string; readonly intents: ReplyIntents } {
    const parsed = stripReplyIntentMarkup(raw, { final: true });
    if (parsed.kind !== 'OK' || parsed.text.trim() === '') {
      this.telemetry.recordOperationalOutcome('REPLY_INTENTS', 'separate', 'malformed');
      throw new ReplyIntentMalformedError();
    }
    // v1.2 (FIX-2): an unusable trailing marker was dropped and the reply before it kept (counted by class, never text).
    if (parsed.counts.truncatedTail > 0) this.telemetry.recordOperationalOutcome('REPLY_INTENTS', 'separate', 'rejected');
    const text = parsed.counts.markers > 0 ? parsed.text.trimEnd() : parsed.text;
    try {
      assertNoReplyIntentMarkup(text);
    } catch (error) {
      if (error instanceof ReplyIntentLeakError) this.telemetry.recordOperationalOutcome('REPLY_INTENTS', 'separate', 'leak');
      throw error;
    }
    if (parsed.counts.markers > 0) this.telemetry.recordOperationalOutcome('REPLY_INTENTS', 'separate', 'success');
    return { text, intents: parsed.intents };
  }

  /**
   * RECOVERY-01 Task 9: after the reply is committed, what it prepared is validated and recorded (0233). Best effort: the
   * reply is already the person's, so a failure here never fails the turn; nothing unrecorded is ever shown as prepared.
   * v1.2 (FIX-5): an action the reply tried to prepare that was not prepared — or whose record failed — comes back as
   * `notPrepared`, so the app states the truth beneath the reply.
   */
  private async recordReplyIntents(userId: string, sourceTurnId: string, intents: ReplyIntents, capabilities: ReplyIntentTurn,
    safetyGuided: boolean): Promise<ReplyIntentsView | undefined> {
    if (!this.replyIntents || (!actionAttempted(intents) && intents.preferences.length === 0)) return undefined;
    const recorded = await this.replyIntents.record(userId, sourceTurnId, intents, capabilities.states, safetyGuided, capabilities.preferenceVersion);
    if (recorded.outcome !== 'NONE') this.telemetry.recordOperationalOutcome('REPLY_INTENTS', 'record', recorded.outcome === 'RECORDED' ? 'success' : 'transport_failure');
    return recorded.outcome === 'NONE' ? undefined : recorded.view;
  }

  /**
   * S8B-04 (CP1, item C / §7.4): the visible reply and its speech channel. Throws (into the turn's failure path) when the
   * markers cannot be separated with certainty, when nothing visible is left, or when the tripwire finds an opener the
   * parser left (a parser defect). Counted by class only; never the text, a word or a hint.
   */
  private separateVoiceNoteChannel(raw: string, safetyGuided: boolean): VoiceReplyChannel {
    const parsed = stripSpeechMarkup(raw, { safetyGuided });
    if (parsed.kind !== 'OK') {
      this.telemetry.recordOperationalOutcome('VOICE_REPLY_CHANNEL', 'separate', 'malformed');
      throw new SpeechMarkupMalformedError();
    }
    return this.voiceNoteChannel(parsed.text, parsed.performance, parsed.hints);
  }

  /** The visible reply and its validated hints from the one parser's reading (whole or streamed). Same checks, same throws. */
  private voiceNoteChannel(text: string, performance: SpeechPerformance, parsedHints: readonly SpeechHintCandidate[]): VoiceReplyChannel {
    const parsed = { text, performance, hints: parsedHints };
    const visible = parsed.text.trim();
    if (visible === '') {
      this.telemetry.recordOperationalOutcome('VOICE_REPLY_CHANNEL', 'separate', 'malformed');
      throw new SpeechMarkupMalformedError();
    }
    try {
      assertNoSpeechMarkup(visible);
    } catch (error) {
      if (error instanceof SpeechMarkupLeakError) this.telemetry.recordOperationalOutcome('VOICE_REPLY_CHANNEL', 'separate', 'leak');
      throw error;
    }
    const lead = parsed.text.length - parsed.text.trimStart().length;
    const candidates = parsed.hints.map((h) => ({ word: h.word, at: Math.max(0, h.at - lead) }));
    const hints = validateSpeechHints(visible, candidates, SPEECH_HINT_POLICY === 'OFF' ? 'OFF' : 'B_ALL').hints;
    this.telemetry.recordOperationalOutcome('VOICE_REPLY_CHANNEL', 'separate', 'success');
    // The stored reply is trimmed: the directions move with it (one in the leading whitespace starts the reply).
    const trimmed = slicePerformance(parsed.performance, lead, lead + visible.length);
    return { text: visible, performance: trimmed, hints: toStoredHints(hints) };
  }

  /**
   * S8B-04 (CP2, Fast Voice Path, D-S2 as the Product Owner approved it on 2026-11-01) — a VOICE_NOTE reply generated
   * through the incremental release guard. Everything before this step (claim, context, Safety, Memory and preference
   * commands, guidance, budget) ran exactly as for any turn; only the provider call streams.
   *
   *   - Each released piece goes to the automatic voice reply while the rest is still generated. Nothing that is not
   *     released (a held sentence, a marker, an unfinished part) ever reaches it.
   *   - COMPLETE: the stored reply is exactly what the non-streaming path stores (the guard's contract); the unreleased
   *     tail is spoken after it; finalize, speech channel and the completed event are the ordinary ones.
   *   - The whole failed AFTER something was released (or the visible reply cannot be separated after a release): what
   *     was released may already have been heard, so it is never erased or treated as unspoken. It is stored as the
   *     reply, marked WITHHELD_TAIL, and no completed event is emitted, so no Memory or later intelligence ever treats
   *     an incomplete reply as complete. Nothing released and no complete reply: the turn fails exactly as today.
   */
  // CTKL-01 Step B (§12 / D-CTKL-11): what the reply received - the Readings the grounded context included for this turn,
  // recorded for the OPEN turn before it completes (the completion event starts the background that may develop them),
  // only when the provider actually received the context. Fail-soft: a refused or failed record changes nothing about
  // the reply. Retrieval is not knowledge formation (D-CTKL-11): nothing is shown, nothing is formed.
  private async recordReadingSupply(userTurn: ConversationTurn, hypothesisResult: HypothesisReasoningContextResult | undefined, sent: boolean): Promise<void> {
    if (!sent || hypothesisResult?.coverageState !== 'AVAILABLE' || hypothesisResult.selection === undefined) return;
    const included = hypothesisResult.selection.filter((item) => item.included).map((item) => item.hypothesisId);
    if (included.length === 0) return;
    try { await this.repository.recordReadingSupply({ sourceTurnId: userTurn.id, hypothesisIds: included }); } catch { /* fail-soft: the reply stands */ }
  }

  private async streamVoiceNoteReply(live: LiveReplySink, request: ModelRouterRequest, disposition: 'ALLOW' | 'GUIDED', path: ProcessingPath,
    accessToken: string, userId: string, userTurn: ConversationTurn, claimed: ConversationTurn, questionBindingId: string | undefined,
    hypothesisResult: HypothesisReasoningContextResult | undefined, capabilities: ReplyIntentTurn): Promise<OrchestratedTurnResult> {
    let releasedText = '';
    const streamed = await this.engine('model_router', path, () => this.router.stream!(request, {
      safetyGuided: disposition === 'GUIDED',
      onRelease: (piece, speech) => {
        releasedText += piece;
        live.release(piece, speech);
      },
    }));
    if (request.hypothesisContext !== undefined) this.telemetry.recordHypothesisContext('consumed', path, request.hypothesisContext.contractVersion, request.hypothesisContext.candidateHypothesisCount, request.hypothesisContext.includedHypothesisCount);
    let channel: VoiceReplyChannel | null = null;
    if (streamed.kind === 'COMPLETE') {
      try {
        channel = this.voiceNoteChannel(streamed.text, streamed.performance, streamed.hints);
      } catch (error) {
        if (releasedText === '') throw error;
      }
    }
    if (streamed.kind === 'COMPLETE' && channel) {
      const tailStart = streamed.text.length - streamed.tail.length;
      if (streamed.tail.trim() !== '') {
        live.release(streamed.tail, {
          performance: slicePerformance(streamed.performance, tailStart, streamed.text.length),
          hints: streamed.hints.filter((hint) => hint.at > tailStart).map((hint) => ({ word: hint.word, at: hint.at - tailStart })),
        });
      }
      await this.recordReadingSupply(userTurn, hypothesisResult, request.hypothesisContext !== undefined);
      const finalized = await this.repository.finalizeTurn({
        sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, assistantTurnId: randomUUID(), content: channel.text, safetyDisposition: disposition,
        ...(questionBindingId !== undefined ? { questionBindingId } : {}),
      });
      if (!finalized) {
        live.end({ kind: 'FAILED' });
        return this.currentResult(accessToken, userId, claimed);
      }
      await this.recordVoiceReplyChannel(userId, finalized.assistantTurn.id, channel);
      live.end({ kind: 'COMPLETE', assistantTurnId: finalized.assistantTurn.id });
      const replyIntents = await this.recordReplyIntents(userId, userTurn.id, streamed.intents, capabilities, disposition === 'GUIDED');
      this.telemetry.recordTurnOutcome('completed', path);
      return { userTurn: finalized.userTurn, assistantTurn: finalized.assistantTurn, ...(replyIntents ? { replyIntents } : {}) };
    }
    const kept = releasedText.trim();
    const reason = streamed.kind === 'WITHHELD_TAIL' ? streamed.reason : 'MARKUP_MALFORMED';
    const finalized = await this.repository.finalizeVoiceNoteWithheldTail({
      sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, assistantTurnId: randomUUID(), content: kept, safetyDisposition: disposition, reason,
    });
    if (!finalized) {
      live.end({ kind: 'FAILED' });
      return this.currentResult(accessToken, userId, claimed);
    }
    live.end({ kind: 'WITHHELD_TAIL', assistantTurnId: finalized.assistantTurn.id });
    this.telemetry.recordOperationalOutcome('VOICE_REPLY_STREAM', 'withheld_tail', reason === 'PROVIDER_FAILED' || reason === 'TRUNCATED' ? 'provider' : 'guard');
    this.telemetry.recordTurnOutcome('completed', path);
    return { userTurn: finalized.userTurn, assistantTurn: finalized.assistantTurn };
  }

  /**
   * A reply ANDEEL wrote without the provider (Safety BLOCK, a Memory or preference command): spoken whole, with the
   * identity alone (there is no brain direction); a Safety BLOCK reply carries the Safety line.
   */
  private speakWhole(live: LiveReplySink | undefined, assistantTurn: ConversationTurn, sensitive = false): void {
    if (!live) return;
    live.release(assistantTurn.content, { performance: plainPerformance(sensitive), hints: [] });
    live.end({ kind: 'COMPLETE', assistantTurnId: assistantTurn.id });
  }

  /**
   * S8B-04 (CP1, §7.1), RECOVERY-01 Task 8: keeps the reply's performance and validated hints for Listen, after the reply
   * is committed. Best effort: the reply is already the user's, so a failure here never fails the turn; Listen then speaks
   * it with the identity alone, unhinted.
   */
  private async recordVoiceReplyChannel(userId: string, assistantTurnId: string, reply: VoiceReplyChannel): Promise<void> {
    if (!this.replySpeech) return;
    try {
      await this.replySpeech.recordChannel(userId, assistantTurnId, reply.performance, reply.hints);
      this.telemetry.recordOperationalOutcome('VOICE_REPLY_CHANNEL', 'record', 'success');
    } catch {
      this.telemetry.recordOperationalOutcome('VOICE_REPLY_CHANNEL', 'record', 'transport_failure');
    }
  }

  private engine<T>(name:string,path:ProcessingPath|undefined,work:()=>Promise<T>|T):Promise<T>{return this.correlation.current()?this.telemetry.withEngine(name,path,work):Promise.resolve().then(work);}

  // QHIA-005 amendment: bounded foreground wait for the optional Reflection
  // enrichment. Rejects INSIDE the him_reflection_context engine work when the
  // budget expires, so telemetry records a failed enrichment rather than a
  // false success. The timer is always cleared on the read's own settlement
  // (no timer leak on a fast read), and the underlying Data API request keeps
  // its handlers attached, so a late fulfillment or rejection after the budget
  // settles into this already-settled promise as a no-op: no unhandled
  // rejection, no late consumption, no second provider call, and no mutation
  // of the completed turn. No transport cancellation is introduced here.
  //
  // QHIA-014A changes exactly one thing here: the numeric budget now comes from
  // the ONE shared Human Intelligence constant. The exact budget-expiry error
  // string, the engine placement, the degradation handler and every other
  // Reflection semantic are unchanged.
  private withSessionReflectionForegroundBudget<T>(read: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('SESSION_REFLECTION_FOREGROUND_WAIT_BUDGET_EXCEEDED')),
        HUMAN_INTELLIGENCE_FOREGROUND_WAIT_BUDGET_MS,
      );
      Promise.resolve().then(read).then(
        (value) => { clearTimeout(timer); resolve(value); },
        (error) => { clearTimeout(timer); reject(error); },
      );
    });
  }

  // QHIA-014A: the bounded foreground boundary for the HSE Intelligence
  // Snapshot, structurally mirroring the QHIA-005 Reflection budget above.
  //
  // The read is ALREADY RUNNING when it arrives here - it is started in the
  // same synchronous HIM launch step as Reflection, aggregate-v3 and Brain
  // Context - and this wrapper only bounds how long the foreground is willing
  // to wait for it. Exactly ONE Snapshot request exists per turn: there is no
  // retry, no fallback Snapshot, no per-metric read, no second call on expiry,
  // and no transport cancellation.
  //
  // It resolves rather than rejects for exactly two classified outcomes, and
  // rethrows everything else:
  //
  //   UNAVAILABLE  <- the shared 300 ms budget expired (typed, module-private
  //                   identity - never a substring match);
  //   UNAVAILABLE  <- the Snapshot service classified the failure as transport
  //                   unavailable and sanitized it into ServiceUnavailableException
  //                   (missing Data API configuration, fetch/network failure,
  //                   AbortSignal transport timeout, or an explicitly frozen
  //                   transient 408/429/502/503/504 infrastructure status);
  //   RETHROW      <- everything else, unchanged: UNSUPPORTED_CONTEXT,
  //                   INVALID_OR_UNOWNED_CONTEXT, INTEGRITY_FAILURE, an
  //                   unrecognized upstream database error, and any ordinary
  //                   unexpected Error. Unknown stays fail-closed and still
  //                   fails the turn through the existing outer failure path
  //                   before any provider generation.
  //
  // The timer is always cleared on the read's own settlement, and the
  // underlying read keeps its handlers attached, so a LATE fulfillment or
  // rejection after the budget settles into this already-settled promise as a
  // no-op: no unhandled rejection, no late consumption, no mutation of the
  // dispatched provider request, no second provider call, no second
  // finalization, and nothing stored for any later turn.
  private withSnapshotForegroundBudget(read: Promise<HimIntelligenceSnapshot>): Promise<HimSnapshotForegroundRead> {
    return new Promise<HimSnapshotForegroundRead>((resolve, reject) => {
      const settle = (error: unknown): void => {
        if (error instanceof HimSnapshotForegroundWaitBudgetExceededError || error instanceof ServiceUnavailableException) resolve({ state: 'UNAVAILABLE' });
        else reject(error);
      };
      const timer = setTimeout(
        () => settle(new HimSnapshotForegroundWaitBudgetExceededError()),
        HUMAN_INTELLIGENCE_FOREGROUND_WAIT_BUDGET_MS,
      );
      read.then(
        (value) => { clearTimeout(timer); resolve({ state: 'AVAILABLE', value }); },
        (error) => { clearTimeout(timer); settle(error); },
      );
    });
  }

  private async currentResult(accessToken: string, userId: string, turn: ConversationTurn): Promise<OrchestratedTurnResult> {
    const userTurn = await this.repository.findTurn(accessToken, turn.session_id, userId, turn.id) ?? turn;
    const assistantTurn = await this.repository.findAssistantForSource(accessToken, turn.session_id, userId, turn.id);
    return { userTurn, ...(assistantTurn ? { assistantTurn } : {}) };
  }

}
