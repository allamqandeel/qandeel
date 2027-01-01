import { RemindersService } from '../reminders/reminders.service';
import { randomUUID } from 'node:crypto';
import type { ReplyDisclosureAnswer, ReplyDisclosureGate } from '../model-router/provider-disclosure-binding';
import { Inject, Injectable, Optional, type OnModuleInit } from '@nestjs/common';
import { AiKnowledgeChangedError } from '../ai-usage/ai-provider-call-accounting';
import { currentKnowledgeEpoch, renewKnowledge, runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { InteractionPreferencesService } from '../interaction-preferences/interaction-preferences.service';
import { ModelRouterProviderError, type ModelRouter, type ModelRouterContextMessage } from '../model-router/model-router.types';
import { plainPerformance, slicePerformance } from '../speech-rendering/speech-performance';
import { inEffectPerformance, SpokenLanguageContinuity } from '../speech-rendering/spoken-language-continuity';
import { callRetrievalTerms } from '../voice/call-turn/call-reply';
import {
  LiveCallConversationBinding, type LiveCallConversation, type LiveCallReleasedSpeech, type LiveCallReplyOutcome, type LiveCallReplyRequest,
  type LiveCallSafetyRequest,
} from '../voice/call-turn/live-call-conversation.port';
import { NOW_LABEL } from './earlier-words';
import { PersonalReplyRequestService, type AssembledPersonalReply } from './personal-reply-request.service';
import { SAFETY_RESPONSE_GATE, type SafetyResponseGate, type SafetyResponseGateResult } from './safety-response-gate.types';
import { SupabaseDataApiService } from './supabase-data-api.service';
import { ConversationRepository } from './conversation.repository';
import type { SuppliedHandle } from '../model-router/personal-reply-context.types';
import { estimateInputTokens } from '../model-router/input-token-estimate';
import { ReplyIntentsService, UNREAD_TURN_CAPABILITIES } from '../reply-intents/reply-intents.service';
import { CallCapabilityRead, type CallCapabilities } from './live-call-capability-read';
import { actionAttempted } from '../reply-intents/reply-intents';
import { personCachePurge, type PersonUse } from '../cognition/person-cache-purge';
import { MemoryControlService } from '../memory/memory-control.service';
import type { OpenMemoryQuestion } from '../memory/memory-control.types';
import type { RawMemoryAnswer, ReplyIntents } from '../reply-intents/reply-intent-markup';
import { VoiceNotesRepository } from '../voice-media/voice-notes.repository';

/** S8B-05 CP2 (contract §5, L1): the live call's own streaming router (REALTIME); null where no call reply may be generated. */
export const LIVE_CALL_MODEL_ROUTER = Symbol('LIVE_CALL_MODEL_ROUTER');

/**
 * D-05-08 (A1 §4) as ISR-01 Stage 5 amends it (CA-S5-09). `safety*` is the window the Safety gate has always read and it does
 * not change. The reply's window is a token budget with no count of exchanges: 1,500 is today's budget, and the first-word
 * probe decides whether 3,000 or 4,096 keeps the first word within tolerance (`ANDEEL_LIVE_CALL_HISTORY_TOKENS`).
 */
export const CALL_CONTEXT_POLICY = {
  safetyMaxExchanges: 12,
  safetyMaxEstimatedTokens: 1_500,
  safetyMinExchanges: 4,
  historyTokens: 1_500,
  historyTokenChoices: [1_500, 3_000, 4_096],
  /** One read page per kind (a transport bound, 0293): the token budget decides what is sent. */
  readLimit: 200,
  retrievalTimeoutMs: 80,
  retrievalMaxBytes: 1_536,
  /**
   * The REALTIME request's whole budget (VA-4); the router also holds its own 5 000 ms ceiling and 2 000 ms first token.
   * RECOVERY-01 Task 9.1 (T91-X1): inside it, one fresh attempt after a first-token stall (2 000 ms + its pause leaves
   * ~2 500 ms, a full first-token window).
   */
  latencyBudgetMs: 5_000,
} as const;

/** The call's history budget: one of the three probed sizes, else today's. */
export function callHistoryTokens(environment: NodeJS.ProcessEnv = process.env): number {
  const chosen = Number(environment.ANDEEL_LIVE_CALL_HISTORY_TOKENS);
  return CALL_CONTEXT_POLICY.historyTokenChoices.find((size) => size === chosen) ?? CALL_CONTEXT_POLICY.historyTokens;
}

/**
 * CTKL-01 / QIR-004 Amendment A3 (QAN-BL-INTEL-11): the call's history and retrieval budgets spend ESTIMATED TOKENS (the one
 * script-aware estimator, which errs high against Luna's reported counts), never UTF-8 bytes ÷ 4 - an Arabic letter is not
 * charged its two bytes.
 */
export const estimateCallTokens = (text: string): number => estimateInputTokens(text);

interface ContextRow { exchange_kind: 'PRE_CALL' | 'CALL'; call_turn_index: number | null; user_content: string; reply_content: string | null }
interface RetrievalRow { call_turn_index: number; user_content: string; reply_content: string | null; matched_terms: number }
/** `earlier`: the exchange precedes this call (typed, or an earlier call) - historical context, never the current intent. */
interface Exchange { readonly user: string; readonly reply: string; readonly earlier?: boolean }

export type CallRetrievalOutcome = 'HIT' | 'NONE' | 'NOT_ASKED' | 'TIMEOUT' | 'FAILED';

interface CallWindow { readonly exchanges: readonly Exchange[]; readonly oldestCallIndex: number | null }

function windowOf(preCall: readonly ContextRow[], call: readonly ContextRow[]): CallWindow {
  return {
    exchanges: [...[...preCall].reverse(), ...[...call].reverse()]
      .map((row) => ({ user: row.user_content, reply: row.reply_content ?? '', ...(row.exchange_kind === 'PRE_CALL' ? { earlier: true } : {}) })),
    oldestCallIndex: call.length === 0 ? null : call[call.length - 1]!.call_turn_index,
  };
}

function rowsNewestFirst(rows: readonly ContextRow[]): { readonly call: ContextRow[]; readonly preCall: ContextRow[] } {
  const valid = rows.filter((row) => typeof row.user_content === 'string');
  return {
    call: valid.filter((row) => row.exchange_kind === 'CALL' && row.call_turn_index !== null).sort((a, b) => b.call_turn_index! - a.call_turn_index!),
    preCall: valid.filter((row) => row.exchange_kind === 'PRE_CALL'),
  };
}

const rowTokens = (row: ContextRow): number => estimateCallTokens(row.user_content) + estimateCallTokens(row.reply_content ?? '');

/**
 * The Safety gate's window, unchanged (C2 + D-05-08): the call's own exchanges, newest first, until 12 or ~1 500 estimated
 * tokens, never fewer than four while there are four; pre-call exchanges only fill up to those four. C3: a reply's content
 * is what was heard.
 */
export function selectCallSafetyWindow(rows: readonly ContextRow[]): CallWindow {
  const { call, preCall } = rowsNewestFirst(rows);
  const chosen: ContextRow[] = [];
  let tokens = 0;
  for (const row of call) {
    const cost = rowTokens(row);
    if (chosen.length >= CALL_CONTEXT_POLICY.safetyMaxExchanges) break;
    if (chosen.length >= CALL_CONTEXT_POLICY.safetyMinExchanges && tokens + cost > CALL_CONTEXT_POLICY.safetyMaxEstimatedTokens) break;
    chosen.push(row);
    tokens += cost;
  }
  return windowOf(preCall.slice(0, Math.max(0, CALL_CONTEXT_POLICY.safetyMinExchanges - chosen.length)), chosen);
}

/**
 * CA-S5-09: the reply's window - the call's exchanges newest first, then what came before the call, to the token budget and
 * with no count. It never holds less than the Safety gate read of the same rows.
 */
export function selectCallWindow(rows: readonly ContextRow[], budgetTokens: number): CallWindow {
  const { call, preCall } = rowsNewestFirst(rows);
  let tokens = 0;
  let count = 0;
  for (const row of [...call, ...preCall]) {
    tokens += rowTokens(row);
    if (tokens > budgetTokens) break;
    count += 1;
  }
  const read = selectCallSafetyWindow(rows);
  if (count <= read.exchanges.length) return read;
  return windowOf(preCall.slice(0, Math.max(0, count - call.length)), call.slice(0, count));
}

/** INTEL-RECOVERY-01 (O-2): how unanswered words from before this call are set apart from what is said now. */
export const EARLIER_UNANSWERED_LABEL = '[Earlier, before this call, left unanswered - context only, not the current request]';
export { NOW_LABEL };

/**
 * Contract §3 (empty heard reply): the user's words stay in the context and an empty reply is not inserted. The model's
 * history alternates USER / ASSISTANT, so a user turn whose reply was empty is joined, in order, to the next user message
 * (the current turn included). Returns the messages and the current user content they end with.
 *
 * INTEL-RECOVERY-01 (QRE-01 O-2, QAN-BL-INTEL-07): words left unanswered BEFORE this call (a typed exchange or an earlier
 * call) are no longer merged into the call's words as if they were the current intent. They stay in the same position -
 * every word still reaches the model and the Safety gate - but in a block labelled as earlier, unanswered context,
 * followed by the words of now. Folding within the call itself is unchanged.
 */
export function foldCallExchanges(exchanges: readonly Exchange[], current: string): { readonly messages: ModelRouterContextMessage[]; readonly currentUserContent: string } {
  const messages: ModelRouterContextMessage[] = [];
  let earlier: string[] = [];
  let pending: string[] = [];
  const content = (now: readonly string[]) =>
    earlier.length === 0 ? now.join('\n') : [EARLIER_UNANSWERED_LABEL, ...earlier, NOW_LABEL, ...now].join('\n');
  for (const exchange of exchanges) {
    if (exchange.earlier === true) {
      if (exchange.reply.trim() === '') { earlier.push(exchange.user); continue; }
      messages.push({ role: 'USER', content: [...earlier, exchange.user].join('\n') }, { role: 'ASSISTANT', content: exchange.reply });
      earlier = [];
      continue;
    }
    pending.push(exchange.user);
    if (exchange.reply.trim() === '') continue;
    messages.push({ role: 'USER', content: content(pending) }, { role: 'ASSISTANT', content: exchange.reply });
    earlier = [];
    pending = [];
  }
  const currentUserContent = content([...pending, current]);
  messages.push({ role: 'USER', content: currentUserContent });
  return { messages, currentUserContent };
}

/** Within 1.5 KB, in call order; an exchange that does not fit whole is left out. */
export function boundRetrieved(rows: readonly RetrievalRow[]): Exchange[] {
  const kept: RetrievalRow[] = [];
  let bytes = 0;
  for (const row of rows) {
    const size = Buffer.byteLength(row.user_content, 'utf8') + Buffer.byteLength(row.reply_content ?? '', 'utf8');
    if (bytes + size > CALL_CONTEXT_POLICY.retrievalMaxBytes) continue;
    kept.push(row);
    bytes += size;
  }
  return kept.sort((a, b) => a.call_turn_index - b.call_turn_index).map((row) => ({ user: row.user_content, reply: row.reply_content ?? '' }));
}

/**
 * S8B-05 CP2 (contract §5, §10) — the Orchestrator's LIVE_CALL REALTIME path. Voice owns the audio; this owns the
 * generation of one committed spoken turn's reply:
 *
 *   1. S1 / S2: the ONE Safety gate, unchanged, over exactly the messages the reply receives (C2 window, folded, the turn
 *      last; in-call retrieval is never shown to it), stored once before anything is generated. BLOCK: the deterministic
 *      response is the reply, spoken whole and CALM, with no provider call.
 *   2. In parallel: the window, the in-call retrieval (80 ms, zero provider calls; a late or failed read is skipped and
 *      counted), the durable preferences and the bounded Memory foreground gather.
 *   3. Guidance: the turn's text guidance then TM-02 (VA-7). The ONE assembler. The REALTIME router (FAST, no thinking,
 *      first token 2 000 ms, 5 000 ms, max_tokens 160) through the incremental release guard; GUIDED keeps early release
 *      off (the guard's own rule). Every released piece reaches the call's reply sink while the rest is generated.
 *
 * Its words never leave the request it builds: nothing here logs content, and the outcome carries only counts and times.
 */
/** How long a call reply waits for a disclosure answer that is still in flight; then nothing is sent (fail-closed). */
const DISCLOSURE_WAIT_MS = 1_000;
async function settledDisclosure(gate: ReplyDisclosureGate): Promise<ReplyDisclosureAnswer | 'PENDING'> {
  const now = gate.now();
  if (now !== 'PENDING') return now;
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<'PENDING'>((resolve) => { timer = setTimeout(() => resolve('PENDING'), DISCLOSURE_WAIT_MS); });
  try { return await Promise.race([gate.answer, late]); } finally { clearTimeout(timer); }
}

@Injectable()
export class LiveCallReplyService implements LiveCallConversation, OnModuleInit {
  constructor(
    private readonly binding: LiveCallConversationBinding,
    private readonly dataApi: SupabaseDataApiService,
    @Inject(SAFETY_RESPONSE_GATE) private readonly safetyGate: SafetyResponseGate,
    private readonly interactionPreferences: InteractionPreferencesService,
    private readonly personalReply: PersonalReplyRequestService,
    @Optional() @Inject(LIVE_CALL_MODEL_ROUTER) private readonly router: ModelRouter | null = null,
    // CTKL-01 CP-2 (D-CTKL-11, the live-call supply path): what the call's reply received is recorded for the call's USER
    // half exactly as for a written turn (record_turn_reading_supply_v2; the half is a GENERATING USER turn while its reply
    // streams). Optional: a runtime without it (unit tests) records nothing.
    @Optional() @Inject(ConversationRepository) private readonly readingSupply: Pick<ConversationRepository, 'recordReadingSupply' | 'recordMemorySupply' | 'recordGivenNothing'> | null = null,
    // RECOVERY-01 Task 9: the capability truth and the reply intents ledger; absent (unit tests), every gated capability is
    // UNKNOWN and nothing a call reply prepares is recorded (its markers are still removed by the release guard).
    @Optional() private readonly replyIntents: ReplyIntentsService | null = null,
    // ISR-01 Stage 5 (CA-S5-11): a Memory request confirmed by voice. Absent (unit tests), a call changes no Memory on request.
    @Optional() private readonly memoryControl: MemoryControlService | null = null,
    @Optional() @Inject(ConversationRepository) private readonly memoryExecutor: Pick<ConversationRepository, 'finalizeMemoryControlTurn'> | null = null,
    @Optional() private readonly voiceNotes: VoiceNotesRepository | null = null,
    // R3 WP5: absent (unit tests), a reminder a call's reply writes is removed and nothing is made of it.
    @Optional() private readonly reminders: RemindersService | null = null,
  ) {
    // RECOVERY-01 Task 9.1 v1.4 §4: the call's capability read is bounded; a slow Data API never delays the first words.
    const intents = this.replyIntents;
    this.callCapabilities = intents ? new CallCapabilityRead((token, sessionId) => intents.readCapabilities(token, sessionId)) : null;
  }

  private readonly callCapabilities: CallCapabilityRead | null;

  /**
   * RECOVERY-01 Task 10 (QRE-02 correction, Workstream A): the spoken language in effect in each conversation, so a reply
   * whose brain declared none is still spoken in the conversation's language (never left to the speech provider's guess).
   */
  private readonly spokenLanguage = new SpokenLanguageContinuity();

  onModuleInit(): void {
    if (this.router?.stream) this.binding.bind(this);
  }

  /** S3: the same reader, the same fold, the same gate as the reply; stored once (STORED, or SAME when it was). No provider. */
  async settleSafety(request: LiveCallSafetyRequest): Promise<void> {
    const evaluated = await this.evaluateSafety(request);
    if (!evaluated) throw new Error('CALL_CONTEXT_UNAVAILABLE');
    await request.storeSafety(evaluated.safety.disposition);
  }

  /**
   * S8B-05 CP3, S3 after the call ended (A3.1, R5′): the turn's Safety was never stored and no connection is left to read
   * as the owner, so the call analysis sweep reads the SAME context reader through its service wrapper (0191's
   * `server_read_call_context_v1`, which calls `call_context_exchanges_v1` for the owner) and the SAME fold and gate run
   * here. Stored once; rejects, storing nothing, when the context cannot be read now - never a default disposition.
   */
  async settleEndedCallSafety(request: {
    readonly content: string;
    readonly readContext: () => Promise<unknown>;
    readonly storeSafety: (disposition: 'ALLOW' | 'GUIDED' | 'BLOCK') => Promise<void>;
  }): Promise<void> {
    const evaluated = await this.evaluateSafetyOver(request.readContext, request.content);
    if (!evaluated) throw new Error('CALL_CONTEXT_UNAVAILABLE');
    await request.storeSafety(evaluated.safety.disposition);
  }

  reply(request: LiveCallReplyRequest): Promise<LiveCallReplyOutcome> {
    return runWithAiUsageAttribution({ userId: request.userId, sessionId: request.sessionId, sourceTurnId: request.userTurnId }, () => this.replyStanding(request));
  }

  /** 0317: what is refused because the person withdrew, deleted or forgot something meanwhile is prepared once more; never once words were heard. */
  private async replyStanding(request: LiveCallReplyRequest): Promise<LiveCallReplyOutcome> {
    let heard = false;
    const watched: LiveCallReplyRequest = { ...request, release: (piece, speech) => { heard = true; request.release(piece, speech); } };
    const first = await this.replyOnce(watched);
    if (first.kind !== 'FAILED' || heard || request.signal.aborted || !renewKnowledge()) return first;
    personCachePurge.purgePerson(request.userId);
    return this.replyOnce(watched);
  }

  private async replyOnce(request: LiveCallReplyRequest): Promise<LiveCallReplyOutcome> {
    const started = performance.now();
    const stages: Record<string, number> = {};
    const mark = (stage: string): void => { stages[stage] = Math.round(performance.now() - started); };
    const router = this.router;
    if (!router?.stream) return { kind: 'FAILED', failure: 'UNAVAILABLE', stages };

    const evaluation = this.evaluateSafety(request);
    const preferencesRead = this.interactionPreferences.readForTurn(request.accessToken, request.userId);
    preferencesRead.catch(() => undefined);
    // RECOVERY-01 Task 9: fail-soft by construction (UNKNOWN, never AVAILABLE, never the reply's failure). Task 9.1 v1.4 §4:
    // bounded; a recent reading of the same person and conversation stands in only for a failed or late read, never a refusal.
    const capabilitiesRead: Promise<CallCapabilities> = this.callCapabilities
      ? this.callCapabilities.forTurn({ userId: request.userId, accessToken: request.accessToken, sessionId: request.sessionId })
      : Promise.resolve({ capabilities: UNREAD_TURN_CAPABILITIES, source: 'UNREAD' as const });

    const evaluated = await evaluation;
    if (!evaluated) return { kind: 'FAILED', failure: 'UNAVAILABLE', stages };
    mark('context_read');
    const { window, safety } = evaluated;
    try {
      await request.storeSafety(safety.disposition);
    } catch {
      return { kind: 'FAILED', failure: 'UNAVAILABLE', stages };
    }
    mark('safety_stored');
    if (request.signal.aborted) return { kind: 'FAILED', failure: 'INTERRUPTED', stages };
    if (safety.disposition === 'BLOCK') {
      request.release(safety.deterministicResponse!, { performance: plainPerformance(true), hints: [] });
      return { kind: 'COMPLETE', stages, context: { windowExchanges: window.exchanges.length, retrievedExchanges: 0, estimatedTokens: 0 } };
    }

    // The retrieval and Memory start only for a turn Safety lets through (a blocked turn reads nothing more).
    const retrievalPromise = this.retrieve(request, window.oldestCallIndex);
    // Beside those reads: the question about what is kept of them that is open here (0320). Luna reads whether these words settle it.
    const questionPromise = safety.disposition === 'ALLOW' && this.memoryControl && this.memoryExecutor
      ? this.memoryControl.openQuestion({ userId: request.userId, sessionId: request.sessionId, sourceTurnId: request.userTurnId }) : Promise.resolve(null);
    // ISR-01 Stage 5: the shared builder's reads (what is known, the shared history, consent coverage, the provider disclosure).
    const personalReply = this.personalReply.open({
      userId: request.userId, accessToken: request.accessToken, sessionId: request.sessionId, turnId: request.userTurnId, content: request.content, role: 'LIVE_CALL',
      ...(request.timeZone !== undefined ? { timeZone: request.timeZone } : {}), ...(request.heardUnsurely ? { heardUnsurely: request.heardUnsurely } : {}),
    });

    const [preferenceRead, retrieval, openQuestion] = await Promise.all([preferencesRead.catch(() => null), retrievalPromise, questionPromise]);
    mark('context_ready');

    if (preferenceRead === null) return { kind: 'FAILED', failure: request.signal.aborted ? 'INTERRUPTED' : 'UNAVAILABLE', stages };
    const { preferences, version: preferenceVersion } = preferenceRead;

    const { messages, currentUserContent } = foldCallExchanges([...await personalReply.withoutForgotten(retrieval.exchanges), ...window.exchanges], request.content);
    // QAN-BL-INTEL-52: the call's window alone, read again; an older part found by a search is not looked for twice.
    const readAgain = async () => {
      const now = await this.evaluateSafety(request);
      if (!now) throw new Error('CALL_CONTEXT_UNAVAILABLE');
      return foldCallExchanges(now.window.exchanges, request.content).messages;
    };
    const { capabilities, source: capabilitySource } = await capabilitiesRead;
    mark('capabilities_ready');
    // Task 10 (Workstream A): what the voice speaks when this reply declares no language: the conversation's last declared
    // language, else the person's durable reply-language preference, else nothing (the identity follows the text).
    const languageInEffect = request.channel === 'TEXT' ? null : this.spokenLanguage.inEffect(request.sessionId, preferences.replyLanguage);
    let assembled;
    try {
      assembled = await personalReply.assemble({
        // S8B-05 CP4 (D-05-07): a message typed during the call is answered in text.
        surface: request.channel === 'TEXT' ? 'TEXT' : 'CALL', messages, readAgain, currentUserContent, preferences, capabilities, languageInEffect, openQuestion,
        safety: { disposition: safety.disposition, ...(safety.safetyGuidance ? { guidance: safety.safetyGuidance } : {}) },
        latencyBudgetMs: CALL_CONTEXT_POLICY.latencyBudgetMs,
      });
      mark('assembled');
    } catch {
      return { kind: 'FAILED', failure: 'UNAVAILABLE', stages };
    }
    const context = {
      windowExchanges: window.exchanges.length,
      retrievedExchanges: retrieval.exchanges.length,
      retrieval: retrieval.outcome,
      capabilities: capabilitySource,
      estimatedTokens: assembled.request.context.reduce((sum, message) => sum + estimateCallTokens(message.content), 0),
    };
    if (request.signal.aborted) return { kind: 'FAILED', failure: 'INTERRUPTED', stages, context };
    // ISR-01 AI-01 (0265): no reply request is sent unless the REPLY disclosure in force names the selected provider - read
    // without a wait once it is there: not covered, PROVIDER_NOT_COVERED (its own class, never a technical failure; the
    // call's existing recovery line, no new words); no answer at all, a technical UNAVAILABLE (fail-closed). QAN-BL-INTEL-48:
    // an answer still in flight is waited for, briefly. A person without analysis has no knowledge to read, so their reply is
    // ready before it, and the turn used to go unanswered for that alone.
    const disclosure = personalReply.disclosure === undefined ? 'COVERED' : await settledDisclosure(personalReply.disclosure);
    if (request.signal.aborted) return { kind: 'FAILED', failure: 'INTERRUPTED', stages, context };
    if (disclosure === 'NOT_COVERED') return { kind: 'FAILED', failure: 'PROVIDER_NOT_COVERED', stages, context };
    if (disclosure !== 'COVERED') return { kind: 'FAILED', failure: 'UNAVAILABLE', stages, context };

    let first = true;
    // What they paused, withdrew, deleted or had forgotten while it is being written: nothing more of it is said (what was given to the voice before may have been heard).
    const use = personCachePurge.useOf(request.userId);
    const releaseWritten = (piece: string, speech: LiveCallReleasedSpeech): void => {
      if (!use.stands()) throw new AiKnowledgeChangedError();
      release(piece, speech);
    };
    const release = (piece: string, speech: LiveCallReleasedSpeech): void => {
      if (first) {
        first = false;
        mark('first_release');
      }
      // A declared language is in effect from this reply on; an omitted one never resets the conversation's language.
      if (request.channel !== 'TEXT') this.spokenLanguage.declare(request.sessionId, speech.performance.language);
      request.release(piece, { ...speech, performance: inEffectPerformance(speech.performance, languageInEffect), use: { stands: use.stands, end: use.end, epoch: currentKnowledgeEpoch() } });
    };
    try {
      const written = await router.stream(assembled.request, { safetyGuided: safety.disposition === 'GUIDED', ...(openQuestion ? { memoryQuestionOpen: true } : {}), onRelease: releaseWritten, signal: request.signal });
      mark('generation_end');
      // R3 WP5: nothing written after a reminder was released; it is carried out first. Interrupted before that, it is not made.
      const streamed = written.kind === 'COMPLETE' && this.reminders && !request.signal.aborted
        ? await this.reminders.settleSpoken({
          userId: request.userId, sourceTurnId: request.userTurnId, content: request.content, ...(request.timeZone !== undefined ? { timeZone: request.timeZone } : {}),
        }, assembled.reminders, written) : written;
      if (streamed.kind === 'WITHHELD_TAIL' && first && !use.stands()) return { kind: 'FAILED', failure: 'UNKNOWN', stages, context };
      if (streamed.kind === 'WITHHELD_TAIL') return { kind: 'WITHHELD_TAIL', stages, context };
      // 0320: nothing of a reply that begins with an answer was released: what was really done is said first, then the rest, whole.
      if (streamed.intents.answer && first && !request.signal.aborted) {
        const told = await this.answerMemoryQuestion(request, openQuestion, streamed.intents.answer, streamed.text, assembled, use);
        if (told !== null) {
          release(told, { performance: plainPerformance(true), hints: [] });
          await this.openMemoryRequest(request, streamed.intents, safety.disposition, assembled);
          return { kind: 'COMPLETE', stages, context };
        }
        if (streamed.text.trim() === '' && !openQuestion) return { kind: 'FAILED', failure: 'UNKNOWN', stages, context };
      }
      // R3 WP4-A: nothing was settled and the reply did not say so: it first says that nothing was changed, and the question waits.
      const unsettled = openQuestion !== null && this.memoryControl !== null && first && !request.signal.aborted && !streamed.intents.leftOpen && (!streamed.intents.memory || streamed.intents.answer !== undefined);
      if (unsettled) {
        release(this.memoryControl!.unsettledReply(request, openQuestion!, streamed.text), { performance: plainPerformance(true), hints: [] });
      }
      if (!unsettled && streamed.tail.trim() !== '' && !request.signal.aborted) {
        const tailStart = streamed.text.length - streamed.tail.length;
        release(streamed.tail, {
          performance: slicePerformance(streamed.performance, tailStart, streamed.text.length),
          hints: streamed.hints.filter((hint) => hint.at > tailStart).map((hint) => ({ word: hint.word, at: hint.at - tailStart })),
        });
      }
      // 0320: written after words that were heard already, it is carried out all the same, and its result said after them.
      if (streamed.intents.answer && !unsettled && !first && !request.signal.aborted) {
        const told = await this.answerMemoryQuestion(request, openQuestion, streamed.intents.answer, '', assembled, use).catch(() => null);
        if (told !== null) {
          release(`\n${told}`, { performance: plainPerformance(true), hints: [] });
          await this.openMemoryRequest(request, streamed.intents, safety.disposition, assembled);
          return { kind: 'COMPLETE', stages, context };
        }
      }
      // CTKL-01 CP-2 (D-CTKL-11): only a COMPLETE reply, only the Readings the FINAL request carried (the QIR-004 rule), and
      // fail-soft: the reply stands. Retrieval forms nothing; the record is read only once the half completed.
      await this.recordSupply(request, assembled);
      // RECOVERY-01 Task 9: what the reply prepared waits in the conversation (no call protocol change); best effort.
      if (this.replyIntents && (actionAttempted(streamed.intents) || streamed.intents.preferences.length > 0)) {
        await this.replyIntents.record(request.userId, request.userTurnId, streamed.intents, capabilities.states, safety.disposition === 'GUIDED', preferenceVersion);
      }
      await this.openMemoryRequest(request, streamed.intents, safety.disposition, assembled);
      return { kind: 'COMPLETE', stages, context };
    } catch (error) {
      mark('generation_end');
      // CTKL-01 (QAN-BL-VOICE-10): the brain's own failure kind travels to the call, which chooses its recovery line by it.
      const failure = request.signal.aborted ? 'INTERRUPTED' : error instanceof ModelRouterProviderError ? error.failure : 'UNKNOWN';
      return { kind: 'FAILED', failure, stages, context };
    }
  }

  /** What the reply asked the person to confirm, put to them; beside an answer it is a request of its own (R3 WP4-B, 0332). Nothing is changed by it. */
  private async openMemoryRequest(request: LiveCallReplyRequest, intents: ReplyIntents, disposition: string, assembled: AssembledPersonalReply): Promise<void> {
    if (!this.memoryControl || !intents.memory || disposition !== 'ALLOW') return;
    try {
      await this.memoryControl.openConfirmation({
        accessToken: request.accessToken, userId: request.userId, sourceTurnId: request.userTurnId, intent: intents.memory, supplied: assembled.supplied,
      });
    } catch { /* best effort: nothing was changed and nothing says it was */ }
  }

  /**
   * CA-S5-11, 0320: what Luna understood these words to answer, carried out by the EXISTING command (its hearing rules read this turn's band in the database).
   * Returns what the app says for the outcome really committed, with her words beside it; null when it answers no open question. The command is one
   * transaction: when it fails, nothing was changed and nothing says it was.
   */
  private async answerMemoryQuestion(request: LiveCallReplyRequest, question: OpenMemoryQuestion | null, answer: RawMemoryAnswer, beside: string, assembled: AssembledPersonalReply, use: PersonUse): Promise<string | null> {
    if (!this.memoryControl || !this.memoryExecutor) return null;
    const plan = await this.memoryControl.planAnswer({
      accessToken: request.accessToken, userId: request.userId, sessionId: request.sessionId, sourceTurnId: request.userTurnId, content: request.content,
      ...(this.voiceNotes ? { readVoiceSource: (answersCommandId: string | undefined) => this.voiceNotes!.memoryCommandVoice(request.userId, request.sessionId, request.userTurnId, answersCommandId) } : {}),
    }, question, answer, beside, false, assembled.request.context.slice(0, -1));
    if (!plan || request.signal.aborted) return null;
    await this.recordSupply(request, assembled);
    const done = await this.memoryExecutor.finalizeMemoryControlTurn({
      sessionId: request.sessionId, userId: request.userId, sourceTurnId: request.userTurnId, assistantTurnId: randomUUID(), plan, generated: true,
    });
    if (done?.outcome === 'FORGOTTEN' || (plan.kind === 'FORGET' && done?.outcome === 'TARGET_NOT_FOUND')) use.endedByReply();
    return done?.assistantTurn.content ?? null;
  }

  private async recordSupply({ userId, userTurnId }: LiveCallReplyRequest, { supplied, givenNothing }: Pick<AssembledPersonalReply, 'supplied' | 'givenNothing'>): Promise<void> {
    if (!this.readingSupply) return;
    const readings = supplied.flatMap(({ readingId }) => (readingId === undefined ? [] : [readingId]));
    const memories = [...new Set(supplied.flatMap(({ memoryId }) => (memoryId === undefined ? [] : [memoryId])))];
    await Promise.allSettled([
      ...(readings.length > 0 ? [this.readingSupply.recordReadingSupply({ sourceTurnId: userTurnId, hypothesisIds: readings })] : []),
      ...(memories.length > 0 ? [this.readingSupply.recordMemorySupply({ sourceTurnId: userTurnId, memoryIds: memories })] : []),
      ...(givenNothing ? [this.readingSupply.recordGivenNothing(userId, userTurnId)] : []),
    ]);
  }

  /**
   * S1: the call's context (C2 + the D-05-08 window, read by the owner) folded as the reply receives it, the turn last, and
   * the ONE gate over it. Null when the context cannot be read (the turn is then neither answered nor judged by default).
   */
  private evaluateSafety(request: LiveCallSafetyRequest): Promise<{ readonly window: CallWindow; readonly safety: SafetyResponseGateResult } | null> {
    return this.evaluateSafetyOver(() => this.dataApi.request<ContextRow[]>(request.accessToken, 'rpc/call_context_exchanges_v1', {
      method: 'POST', body: JSON.stringify({ p_session_id: request.sessionId, p_call_id: request.callId, p_limit: CALL_CONTEXT_POLICY.readLimit }),
    }), request.content);
  }

  /** The ONE fold and the ONE gate over the call's context rows, however they were read (S1, and S3 after the end). */
  private async evaluateSafetyOver(
    readContext: () => Promise<unknown>,
    content: string,
  ): Promise<{ readonly window: CallWindow; readonly safety: SafetyResponseGateResult } | null> {
    let rows: unknown;
    try {
      rows = await readContext();
    } catch {
      return null;
    }
    if (!Array.isArray(rows)) return null;
    const read = selectCallSafetyWindow(rows as ContextRow[]);
    return {
      window: selectCallWindow(rows as ContextRow[], callHistoryTokens()),
      safety: this.safetyGate.evaluate(content, foldCallExchanges(read.exchanges, content).messages),
    };
  }

  /** In-call retrieval (A1 §4): one owner-scoped indexed read, raced against 80 ms; never an error for the reply. */
  private async retrieve(request: LiveCallReplyRequest, oldestCallIndex: number | null): Promise<{ readonly outcome: CallRetrievalOutcome; readonly exchanges: Exchange[] }> {
    // No cue phrase decides whether an earlier part may be found (R-3): any shared term may, and it adds to the window only.
    const terms = callRetrievalTerms(request.content);
    if (terms.length === 0) return { outcome: 'NOT_ASKED', exchanges: [] };
    const read = this.dataApi.request<RetrievalRow[]>(request.accessToken, 'rpc/call_turn_retrieval_v1', {
      method: 'POST',
      body: JSON.stringify({ p_call_id: request.callId, p_terms: terms, p_recall_cue: true, p_before_index: oldestCallIndex ?? request.callTurnIndex }),
    }).then((rows) => ({ rows }), () => 'FAILED' as const);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<'TIMEOUT'>((resolve) => { timer = setTimeout(() => resolve('TIMEOUT'), CALL_CONTEXT_POLICY.retrievalTimeoutMs); });
    const settled = await Promise.race([read, late]);
    clearTimeout(timer);
    if (settled === 'TIMEOUT' || settled === 'FAILED') return { outcome: settled, exchanges: [] };
    if (!Array.isArray(settled.rows)) return { outcome: 'FAILED', exchanges: [] };
    const exchanges = boundRetrieved(settled.rows);
    return { outcome: exchanges.length > 0 ? 'HIT' : 'NONE', exchanges };
  }
}

/**
 * Defers the live call router's SELECTION to its first generation (as `deferredModelRouter` does for the text reply), so a
 * process without a provider still starts; an unconfigured provider then fails the reply closed, never silently.
 */
export function deferredLiveCallRouter(resolve: () => ModelRouter): ModelRouter {
  let resolved: ModelRouter | undefined;
  const router = (): ModelRouter => (resolved ??= resolve());
  return {
    generate: async (request) => router().generate(request),
    stream: async (request, options) => {
      const target = router();
      if (!target.stream) throw new Error('LIVE_CALL_ROUTER_CANNOT_STREAM');
      return target.stream(request, options);
    },
  };
}
