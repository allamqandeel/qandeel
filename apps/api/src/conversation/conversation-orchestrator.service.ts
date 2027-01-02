import { RemindersService } from '../reminders/reminders.service';
import type { ReminderTurn } from '../reminders/reminders.types';
import { VoiceNotesRepository } from '../voice-media/voice-notes.repository';
import { ReplySpeechRepository } from '../voice-media/reply-speech.repository';
import {
  assertNoSpeechMarkup, plainPerformance, slicePerformance, SPEECH_HINT_POLICY, SpeechMarkupLeakError, stripSpeechMarkup,
  toStoredHints, validateSpeechHints, type SpeechHintCandidate, type SpeechPerformance, type StoredSpeechHint,
} from '../speech-rendering';
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, ServiceUnavailableException, Optional } from '@nestjs/common';
import { MODEL_ROUTER, type ModelRouter, type ModelRouterRequest, type ProcessingPath } from '../model-router/model-router.types';
import type { LiveReplySink } from '../voice/live-reply/live-reply.service';
import { ConversationRepository } from './conversation.repository';
import type { ConversationTurn, OrchestratedTurnResult } from './conversation.types';
import { enterForegroundTurnWork } from './foreground-turn-work';
import { CONTEXT_BUILDER, type ContextBuilder } from './context-builder.types';
import { PersonalReplyRequestService, type AssembledPersonalReply } from './personal-reply-request.service';
import { SAFETY_RESPONSE_GATE, type SafetyResponseGate } from './safety-response-gate.types';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import type { SuppliedHandle } from '../model-router/personal-reply-context.types';
import { PERSONAL_REPLY_ROUTE } from '../intelligence-runtime/fast-deep-runtime-decision-policy-v2';
import { CorrectionConfirmationService } from '../knowledge-corrections/correction-confirmation.service';
import { MemoryControlService } from '../memory/memory-control.service';
import type { MemoryControlOutcome, MemoryControlPlan } from '../memory/memory-control.types';
import { InteractionPreferencesService } from '../interaction-preferences/interaction-preferences.service';
import { interpretInteractionPreferenceCommand } from '../interaction-preferences/interaction-preference-command.interpreter';
import { saysNothingOfQuestion, assertNoReplyIntentMarkup, ReplyIntentLeakError, stripReplyIntentMarkup, type ReplyIntents } from '../reply-intents/reply-intent-markup';
import { ReplyIntentsService, UNREAD_TURN_CAPABILITIES, type CapabilityStates, type TurnCapabilities } from '../reply-intents/reply-intents.service';

/** RECOVERY-01 Task 9 v1.1: what recording a reply's intents needs from its turn (availability, the preference version read). */
interface ReplyIntentTurn {
  readonly states: CapabilityStates;
  readonly preferenceVersion: number;
}
import type { ReplyIntentsView } from '../reply-intents/reply-intents.types';
import { actionAttempted } from '../reply-intents/reply-intents';
import { AiKnowledgeChangedError } from '../ai-usage/ai-provider-call-accounting';
import { currentKnowledgeEpoch, currentAiUsageAttribution, renewKnowledge, runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { personCachePurge, type PersonUse } from '../cognition/person-cache-purge';

/**
 * The Safety gate reads what it always read: the person's message and the four exchanges before it. Stage 5 gives the reply
 * more of the conversation; it does not change what Safety is decided over.
 */
const SAFETY_CONTEXT_MESSAGES = 4 * 2 + 1;
/** CA-S5-08: the one Personal profile's request bound, for every written turn and voice note. */
const PERSONAL_REPLY_LATENCY_BUDGET_MS = 25_000;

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
  /** R3 WP3 (`QAN-BL-CONV-01`): the written replies this process is generating now, by the message they answer. */
  private readonly writing = new Map<string, AbortController>();

  constructor(
    private readonly repository: ConversationRepository,
    @Inject(CONTEXT_BUILDER) private readonly contextBuilder: ContextBuilder,
    @Inject(SAFETY_RESPONSE_GATE) private readonly safetyGate: SafetyResponseGate,
    private readonly personalReply: PersonalReplyRequestService,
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
    // ISR-01 Stage 3 (§2.6): the reply intent CONFIRM_CORRECTION; absent (tests) or its flag off, the guidance is unchanged.
    @Optional() private readonly correctionConfirmation?: CorrectionConfirmationService,
    // R3 WP5: absent (tests), a reminder a reply writes is removed and nothing is made of it.
    @Optional() private readonly reminders?: RemindersService,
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

    // ISR-01 Stage 5 (CA-S5-08): one profile for every Personal reply; no text rule chooses how much Luna may think.
    const selection = PERSONAL_REPLY_ROUTE;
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

    // 0317: what is refused because the person withdrew, deleted or forgot something meanwhile is prepared once more, from its first read;
    // never when words of the reply were already heard.
    const heard = { any: false };
    const stop = new AbortController();
    if (options.modality !== 'VOICE_NOTE') this.writing.set(userTurn.id, stop);
    let askedTopic: string | null = null;
    const answer = async (): Promise<OrchestratedTurnResult> => {
      // S8B-03 (E8): the voice source is read only once a Memory command is planned; the database re-checks the band under its locks.
      const memoryTurn = (previousUserContent?: string) => ({
        accessToken, userId, sessionId: userTurn.session_id, sourceTurnId: userTurn.id, content: userTurn.content,
        ...(previousUserContent !== undefined ? { previousUserContent } : {}),
        ...(this.voiceNotes ? { readVoiceSource: (answersCommandId: string | undefined) => this.voiceNotes!.memoryCommandVoice(userId, userTurn.session_id, userTurn.id, answersCommandId) } : {}),
      });
      const context = await this.engine('context_builder',selection.path,()=>this.contextBuilder.build(accessToken, userId, userTurn));
      const safety = await this.engine('safety_gate',selection.path,()=>this.safetyGate.evaluate(userTurn.content, context.slice(-SAFETY_CONTEXT_MESSAGES)));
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
        const memoryControl = await this.engine('memory_control',selection.path,()=>this.memoryControl.plan(memoryTurn(previousUserContent)));
        if (memoryControl) {
          const finalized = await this.repository.finalizeMemoryControlTurn({
            sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, assistantTurnId: randomUUID(), plan: memoryControl,
          });
          if (!finalized) { options.liveReply?.end({ kind: 'FAILED' }); return this.currentResult(accessToken, userId, claimed); }
          this.settledMemoryCommand(userId, memoryControl, finalized.outcome);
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
      // 0320: the question about what is kept of them that is open here, beside the same reads. Luna reads whether this message settles it.
      const openQuestionPromise = safety.disposition === 'ALLOW' ? this.memoryControl.openQuestion(memoryTurn()) : Promise.resolve(null);
      const capabilitiesPromise: Promise<TurnCapabilities> = this.replyIntents
        ? this.replyIntents.capabilities(accessToken, userTurn.session_id) : Promise.resolve(UNREAD_TURN_CAPABILITIES);
      // ISR-01 Stage 5: the shared builder's reads (what is known, the shared history, consent coverage, the provider
      // disclosure) start here, beside the lanes above and only for a turn Safety let through.
      const personalReply = this.personalReply.open({
        userId, accessToken, sessionId: userTurn.session_id, turnId: userTurn.id, content: userTurn.content, role: 'REPLY',
        ...(options.timeZone !== undefined ? { timeZone: options.timeZone } : {}),
      });
      const interactionPreferences = await interactionPreferencesPromise;
      const turnCapabilities = await capabilitiesPromise;
      // The reply's intents are recorded against the preference version THIS turn read (the closed grammar's rule).
      const capabilities: ReplyIntentTurn = { states: turnCapabilities.states, preferenceVersion: interactionPreferences.version };
      // ISR-01 Stage 3 (§2.6 item 4): reply intent CONFIRM_CORRECTION - ONE short confirmation question, never on a Safety
      // GUIDED turn.
      const confirmation = safety.disposition === 'GUIDED' ? null : await confirmationPromise;
      const openQuestion = await openQuestionPromise;
      const voiceNote = options.modality === 'VOICE_NOTE';
      // The ONE builder and the ONE budget (personal-reply-request.service.ts). A structural failure rejects here, before the
      // model_router span, and fails the turn closed with no provider call.
      const assembled = await personalReply.assemble({
        surface: voiceNote ? 'VOICE_NOTE' : 'TEXT', messages: context, currentUserContent: userTurn.content, preferences: interactionPreferences.preferences,
        safety: { disposition: safety.disposition, ...(safety.safetyGuidance ? { guidance: safety.safetyGuidance } : {}) }, capabilities: turnCapabilities,
        ...(confirmation ? { turnInstruction: confirmation.guidance } : {}), openQuestion,
        readAgain: () => this.contextBuilder.build(accessToken, userId, userTurn),
        latencyBudgetMs: PERSONAL_REPLY_LATENCY_BUDGET_MS,
      });
      // ISR-01 AI-01 (0265): no reply request is sent unless the REPLY disclosure in force - the current text, which this
      // person agreed to - names the selected provider. Not covered: PROVIDER_NOT_COVERED, the turn fails through the
      // existing failure path below (existing copy, no new words) and nothing is recorded as a cognitive failure (no HELD).
      // Independent of the cognitive-analysis consent. Until a text is installed: covered, unchanged.
      await personalReply.disclosure?.require();
      // The question travels in this final request: the person's answer can only come from a later turn (0282).
      if (confirmation && assembled.instructed) askedTopic = confirmation.pendingId;
      // 0320: carries out what Luna understood the message to answer. The app's words for what was really done are saved with it, before hers.
      const use = personCachePurge.useOf(userId);
      // R3 WP4-B (0332): what the same message asks for besides its answer is a request of its own: it is put to the person, and waits for its own confirmation.
      const requestBeside = async (intents: ReplyIntents): Promise<void> => {
        if (safety.disposition === 'ALLOW') await this.openMemoryConfirmation(accessToken, userId, userTurn.id, intents, assembled.supplied);
      };
      const answered = async (intents: ReplyIntents, beside: string, alreadyHeard = false): Promise<OrchestratedTurnResult | null> => {
        const plan = intents.answer ? await this.memoryControl.planAnswer(memoryTurn(), openQuestion, intents.answer, beside, alreadyHeard, assembled.request.context.slice(0, -1)) : null;
        if (plan === null && (openQuestion === null || intents.leftOpen || (intents.memory && !intents.answer) || alreadyHeard)) return null;
        await this.recordSupply(userId, userTurn, assembled);
        if (plan === null) { // R3 WP4-A: nothing was settled and the reply did not say so: an ordinary reply, which first says that nothing was changed
          const kept = await this.repository.finalizeTurn({
            sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, generated: true, assistantTurnId: randomUUID(),
            content: this.memoryControl.unsettledReply(memoryTurn(), openQuestion!, beside), safetyDisposition: safety.disposition,
          });
          if (!kept) { options.liveReply?.end({ kind: 'FAILED' }); return this.currentResult(accessToken, userId, claimed); }
          const replyIntents = await this.recordReplyIntents(userId, userTurn.id, intents, capabilities, false);
          await requestBeside(intents);
          this.telemetry.recordTurnOutcome('completed', selection.path);
          return { userTurn: kept.userTurn, assistantTurn: kept.assistantTurn, ...(replyIntents ? { replyIntents } : {}) };
        }
        const done = await this.repository.finalizeMemoryControlTurn({
          sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, assistantTurnId: randomUUID(), plan, generated: true,
        });
        if (!done) { options.liveReply?.end({ kind: 'FAILED' }); return this.currentResult(accessToken, userId, claimed); }
        this.settledMemoryCommand(userId, plan, done.outcome, use);
        const replyIntents = await this.recordReplyIntents(userId, userTurn.id, intents, capabilities, false);
        await requestBeside(intents);
        this.telemetry.recordTurnOutcome('completed', selection.path);
        return { userTurn: done.userTurn, assistantTurn: done.assistantTurn, ...(replyIntents ? { replyIntents } : {}) };
      };
      const live = voiceNote && options.liveReply && this.router.stream ? options.liveReply : undefined;
      if (live) return await this.streamVoiceNoteReply(live, assembled.request, safety.disposition, selection.path, accessToken, userId, userTurn, claimed,
        assembled, capabilities, heard, use, answered, openQuestion !== null, options.timeZone);
      if (stop.signal.aborted) throw new Error('REPLY_STOPPED');
      const candidate = await this.engine('model_router',selection.path,()=>this.router.generate(assembled.request, { signal: stop.signal }));
      // S8B-04 (CP1, item C): a VOICE_NOTE reply's speech channel is separated here, and ONLY here; a typed turn's output
      // never passes through the parser and is stored exactly as generated. A reply whose markers cannot be separated
      // with certainty throws into the existing failure path below (the turn fails, nothing is stored or shown, no extra
      // model call, no substitute wording).
      // RECOVERY-01 Task 9: the reply's intent channel is separated FIRST, on every path (typed included), by its ONE
      // parser; a reply without markers is unchanged byte for byte. Uncertain markers fail the turn closed (no text).
      const parted = this.separateReplyIntents(candidate.content, openQuestion !== null);
      // R3 WP5: the reminders it asks for are carried out first; its words stand only when they were.
      const reminding: ReminderTurn = { userId, sourceTurnId: userTurn.id, content: userTurn.content, ...(options.timeZone !== undefined ? { timeZone: options.timeZone } : {}) };
      const separated = this.reminders ? { ...parted, text: await this.reminders.settle(reminding, assembled.reminders, parted.intents, parted.text) } : parted;
      if (separated.intents.answer || (openQuestion && saysNothingOfQuestion(separated.intents))) {
        const beside = voiceNote && separated.text.trim() !== '' ? this.separateVoiceNoteChannel(separated.text, false).text : separated.text;
        const settled = await answered(separated.intents, beside);
        if (settled) {
          if (settled.assistantTurn) this.speakWhole(options.liveReply, settled.assistantTurn);
          return settled;
        }
        if (separated.text.trim() === '') throw new ReplyIntentMalformedError();
      }
      const voiceReply = voiceNote ? this.separateVoiceNoteChannel(separated.text, safety.disposition === 'GUIDED') : null;
      await this.recordSupply(userId, userTurn, assembled);
      const finalized = await this.repository.finalizeTurn({
        sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, generated: true,
        assistantTurnId: randomUUID(), content: voiceReply ? voiceReply.text : separated.text, safetyDisposition: safety.disposition,
      });
      if (!finalized) { options.liveReply?.end({ kind: 'FAILED' }); return this.currentResult(accessToken, userId, claimed); }
      if (voiceReply) await this.recordVoiceReplyChannel(userId, finalized.assistantTurn.id, voiceReply);
      const replyIntents = await this.recordReplyIntents(userId, userTurn.id, separated.intents, capabilities, safety.disposition === 'GUIDED');
      if (safety.disposition === 'ALLOW') await this.openMemoryConfirmation(accessToken, userId, userTurn.id, separated.intents, assembled.supplied);
      this.telemetry.recordTurnOutcome('completed',selection.path);
      return { userTurn: finalized.userTurn, assistantTurn: finalized.assistantTurn, ...(replyIntents ? { replyIntents } : {}) };
    };
    // QAN-BL-INTEL-52 (l): a question about their topics was asked only when the reply that carries it is theirs; one refused or stopped leaves it to the next.
    const asked = async (result: OrchestratedTurnResult): Promise<OrchestratedTurnResult> => {
      if (askedTopic !== null && result.assistantTurn?.content.trim()) await this.correctionConfirmation?.markAsked(userId, askedTopic, userTurn.id);
      return result;
    };
    const execute = async () => { try {
      try {
        return await asked(await answer());
      } catch (error) {
        if (stop.signal.aborted || heard.any || !renewKnowledge()) throw error;
        personCachePurge.purgePerson(userId);
        askedTopic = null;
        return await asked(await answer());
      }
    } catch {
      // The person stopped it: the exchange is already closed, and this request answers what is stored.
      if (stop.signal.aborted) return this.currentResult(accessToken, userId, claimed);
      options.liveReply?.end({ kind: 'FAILED' });
      this.telemetry.recordTurnOutcome('failed',selection.path);
      await this.repository.failTurn(userTurn.session_id, userId, userTurn.id);
      throw new ServiceUnavailableException('Conversation generation failed.');
    } finally {
      this.writing.delete(userTurn.id);
    }};
    // Every request of this turn names the turn, so its permission is asked under the turn's own stamp.
    const attributed = currentAiUsageAttribution();
    const run = () => (attributed ? runWithAiUsageAttribution({ ...attributed, sessionId: claimed.session_id, sourceTurnId: claimed.id }, execute) : execute());
    if(!this.correlation.current())return run();this.correlation.bindCanonical(claimed.session_id,claimed.id);return this.correlation.withOrchestration(run);
  }

  /**
   * R3 WP3 (`QAN-BL-CONV-01`; contract v2, D5): the person stopped a written reply before it was shown. The exchange is closed
   * with a reply of no words - as a call reply nobody heard is (0190) - by the ONE finalization, so a reply finished later
   * is refused by the database, wherever it was being written, and the person's message is learned from as any other. The
   * provider request of this process is then ended. A reply that is already there stays, and a Safety reply is never stopped.
   */
  async stop(accessToken: string, userId: string, userTurn: ConversationTurn): Promise<OrchestratedTurnResult> {
    const claimed = userTurn.status !== 'RECEIVED' ? undefined : await this.repository.claimTurn(userTurn.session_id, userId, userTurn.id,
      { path: PERSONAL_REPLY_ROUTE.path, reason: PERSONAL_REPLY_ROUTE.reason });
    const context = await this.contextBuilder.build(accessToken, userId, userTurn);
    const safety = this.safetyGate.evaluate(userTurn.content, context.slice(-SAFETY_CONTEXT_MESSAGES));
    if (safety.disposition !== 'BLOCK' || claimed) {
      const closed = await this.repository.finalizeTurn({
        sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, assistantTurnId: randomUUID(),
        content: safety.disposition === 'BLOCK' ? safety.deterministicResponse! : '', safetyDisposition: safety.disposition,
      });
      if (closed) {
        this.writing.get(userTurn.id)?.abort();
        return { userTurn: closed.userTurn, assistantTurn: closed.assistantTurn };
      }
    }
    return this.currentResult(accessToken, userId, userTurn);
  }

  /**
   * RECOVERY-01 Task 9: the visible reply and its intent channel. A reply without markers is returned unchanged; with
   * markers, the visible text is what the one parser leaves (its trailing whitespace trimmed). Throws (into the turn's
   * failure path) when the markers cannot be separated with certainty, when nothing visible is left, or when the
   * tripwire finds an opener the parser left. Counted by class only; never the text.
   */
  private separateReplyIntents(raw: string, questionOpen = false): { readonly text: string; readonly intents: ReplyIntents } {
    const parsed = stripReplyIntentMarkup(raw, { final: true });
    // (0320: with an answer to the open question, the app's own words may be the whole reply)
    if (parsed.kind !== 'OK' || (parsed.text.trim() === '' && !parsed.intents.answer && !(this.reminders && parsed.intents.reminders) && !(questionOpen && saysNothingOfQuestion(parsed.intents)))) {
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

  /** What a committed Memory command asks of this process. */
  private settledMemoryCommand(userId: string, plan: MemoryControlPlan, outcome: MemoryControlOutcome, use?: PersonUse): void {
    if (plan.outcome === 'NOT_HEARD_CLEARLY') this.telemetry.recordOperationalOutcome('VOICE_MEMORY_COMMAND_NOT_HEARD', 'memory_command', 'not_heard');
    // ISR-01 A1-P4 (§4.6 step 6): the FORGET and its suppression committed together (0249); this process's caches of the
    // person are purged at once, before the turn is answered.
    // (0310: also a yes to a question no stored fact stood behind; from here on what may be the matter is held.)
    if (outcome === 'FORGOTTEN' || (plan.kind === 'FORGET' && outcome === 'TARGET_NOT_FOUND')) {
      if (use) use.endedByReply(); else personCachePurge.endUse(userId);
    }
  }

  /**
   * ISR-01 Stage 5 (CA-S5-11): the reply asked the person to confirm a forget or a correction; the EXISTING pending question
   * is opened for their next turn. Nothing in Memory changes here. Best effort: a question that could not be opened leaves
   * the next turn ordinary conversation, and no reply ever says a change was made that `<now>` does not show.
   */
  private async openMemoryConfirmation(accessToken: string, userId: string, sourceTurnId: string, intents: ReplyIntents, supplied: readonly SuppliedHandle[]): Promise<void> {
    if (!intents.memory) return;
    try {
      const outcome = await this.memoryControl.openConfirmation({ accessToken, userId, sourceTurnId, intent: intents.memory, supplied });
      this.telemetry.recordOperationalOutcome('REPLY_INTENTS', 'record', outcome === 'OPENED' ? 'success' : 'rejected');
    } catch {
      this.telemetry.recordOperationalOutcome('REPLY_INTENTS', 'record', 'transport_failure');
    }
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
  // CTKL-01 Step B (§12 / D-CTKL-11): what the reply received - the Readings and the Memories the FINAL request carried - recorded for the OPEN
  // turn before it completes (the completion event starts the background that may develop them). Fail-soft: a refused or
  // failed record changes nothing about the reply. Nothing is shown and nothing is formed by it.
  private async recordSupply(userId: string, userTurn: ConversationTurn, { supplied, givenNothing }: Pick<AssembledPersonalReply, 'supplied' | 'givenNothing'>): Promise<void> {
    const readings = supplied.flatMap(({ readingId }) => (readingId === undefined ? [] : [readingId]));
    const memories = [...new Set(supplied.flatMap(({ memoryId }) => (memoryId === undefined ? [] : [memoryId])))];
    await Promise.allSettled([
      ...(readings.length > 0 ? [this.repository.recordReadingSupply({ sourceTurnId: userTurn.id, hypothesisIds: readings })] : []),
      ...(memories.length > 0 ? [this.repository.recordMemorySupply({ sourceTurnId: userTurn.id, memoryIds: memories })] : []),
      ...(givenNothing ? [this.repository.recordGivenNothing(userId, userTurn.id)] : []),
    ]);
  }

  private async streamVoiceNoteReply(live: LiveReplySink, request: ModelRouterRequest, disposition: 'ALLOW' | 'GUIDED', path: ProcessingPath,
    accessToken: string, userId: string, userTurn: ConversationTurn, claimed: ConversationTurn,
    assembled: AssembledPersonalReply, capabilities: ReplyIntentTurn, heard: { any: boolean }, use: PersonUse,
    answered: (intents: ReplyIntents, beside: string, alreadyHeard?: boolean) => Promise<OrchestratedTurnResult | null>, questionOpen: boolean, timeZone?: string): Promise<OrchestratedTurnResult> {
    const { supplied } = assembled;
    let releasedText = '';
    // What they paused, withdrew, deleted or had forgotten while it is being written: nothing more of it is said (what was given to the voice before may have been heard).
    const speech = <T extends object>(one: T) => ({ ...one, use: { stands: use.stands, end: use.end, epoch: currentKnowledgeEpoch() } });
    const written = await this.engine('model_router', path, () => this.router.stream!(request, {
      safetyGuided: disposition === 'GUIDED', ...(questionOpen ? { memoryQuestionOpen: true } : {}),
      onRelease: (piece, said) => {
        if (!use.stands()) throw new AiKnowledgeChangedError();
        releasedText += piece;
        heard.any = true;
        live.release(piece, speech(said));
      },
    }));
    // R3 WP5: nothing written after a reminder was released; it is carried out first.
    const streamed = written.kind === 'COMPLETE' && this.reminders
      ? await this.reminders.settleSpoken({ userId, sourceTurnId: userTurn.id, content: userTurn.content, ...(timeZone !== undefined ? { timeZone } : {}) }, assembled.reminders, written)
      : written;
    if (streamed.kind === 'WITHHELD_TAIL' && releasedText === '' && !use.stands()) throw new AiKnowledgeChangedError();
    let channel: VoiceReplyChannel | null = null;
    // 0320: nothing of a reply that begins with an answer was released: what was done is told first, then the rest, whole.
    if (streamed.kind === 'COMPLETE' && (streamed.intents.answer || (questionOpen && saysNothingOfQuestion(streamed.intents))) && releasedText === '') {
      const settled = await answered(streamed.intents, streamed.text);
      if (settled) {
        if (settled.assistantTurn) { heard.any = true; this.speakWhole(live, settled.assistantTurn); }
        return settled;
      }
    }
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
        heard.any = true;
        live.release(streamed.tail, speech({
          performance: slicePerformance(streamed.performance, tailStart, streamed.text.length),
          hints: streamed.hints.filter((hint) => hint.at > tailStart).map((hint) => ({ word: hint.word, at: hint.at - tailStart })),
        }));
      }
      // 0320: an answer written after words that were heard already: it is carried out, and its result told after them.
      if (streamed.intents.answer && releasedText !== '') {
        const settled = await answered(streamed.intents, channel.text, true).catch(() => null);
        if (settled) {
          const told = settled.assistantTurn?.content ?? '';
          if (told.startsWith(channel.text)) live.release(told.slice(channel.text.length), speech({ performance: plainPerformance(false), hints: [] }));
          if (settled.assistantTurn) live.end({ kind: 'COMPLETE', assistantTurnId: settled.assistantTurn.id });
          return settled;
        }
      }
      await this.recordSupply(userId, userTurn, assembled);
      const finalized = await this.repository.finalizeTurn({
        sessionId: userTurn.session_id, userId, sourceTurnId: userTurn.id, generated: true, assistantTurnId: randomUUID(), content: channel.text, safetyDisposition: disposition,
      });
      if (!finalized) {
        live.end({ kind: 'FAILED' });
        return this.currentResult(accessToken, userId, claimed);
      }
      await this.recordVoiceReplyChannel(userId, finalized.assistantTurn.id, channel);
      live.end({ kind: 'COMPLETE', assistantTurnId: finalized.assistantTurn.id });
      const replyIntents = await this.recordReplyIntents(userId, userTurn.id, streamed.intents, capabilities, disposition === 'GUIDED');
      if (disposition === 'ALLOW') await this.openMemoryConfirmation(accessToken, userId, userTurn.id, streamed.intents, supplied);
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
    // 0323: what was done may name what it was done to, so its sentences are asked for like any other; the Safety line rests on nothing.
    live.release(assistantTurn.content, { performance: plainPerformance(sensitive), hints: [], ...(sensitive ? {} : { onRecord: true }) });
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

  private async currentResult(accessToken: string, userId: string, turn: ConversationTurn): Promise<OrchestratedTurnResult> {
    const userTurn = await this.repository.findTurn(accessToken, turn.session_id, userId, turn.id) ?? turn;
    const assistantTurn = await this.repository.findAssistantForSource(accessToken, turn.session_id, userId, turn.id);
    return { userTurn, ...(assistantTurn ? { assistantTurn } : {}) };
  }

}
