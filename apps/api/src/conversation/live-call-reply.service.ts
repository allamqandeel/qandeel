import { Inject, Injectable, Optional, type OnModuleInit } from '@nestjs/common';
import { replyKnowledgeTopics } from '../cognition/cognition-gate.service';
import { ProviderDisclosureGateService } from '../cognition/provider-disclosure.service';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { BoundedForegroundIntelligenceGathererService } from '../intelligence-runtime/bounded-foreground-intelligence-gatherer.service';
import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';
import { InteractionPreferencesService } from '../interaction-preferences/interaction-preferences.service';
import { ModelRouterProviderError, type ModelRouter, type ModelRouterContextMessage } from '../model-router/model-router.types';
import { plainPerformance, slicePerformance } from '../speech-rendering/speech-performance';
import { inEffectPerformance, SpokenLanguageContinuity, withSpokenLanguageInEffect } from '../speech-rendering/spoken-language-continuity';
import { callRetrievalTerms } from '../voice/call-turn/call-reply';
import {
  LiveCallConversationBinding, type LiveCallConversation, type LiveCallReleasedSpeech, type LiveCallReplyOutcome, type LiveCallReplyRequest,
  type LiveCallSafetyRequest,
} from '../voice/call-turn/live-call-conversation.port';
import { withSpokenCallReply } from './behavioral-response-policy.service';
import { BEHAVIORAL_RESPONSE_POLICY, type BehavioralResponsePolicy } from './behavioral-response-policy.types';
import { resolveConversationLocale } from './conversation-turn-locale';
import { SAFETY_RESPONSE_GATE, type SafetyResponseGate, type SafetyResponseGateResult } from './safety-response-gate.types';
import { SupabaseDataApiService } from './supabase-data-api.service';
import { ConversationRepository } from './conversation.repository';
import type { HypothesisReasoningContextResult } from '../hypothesis/hypothesis-reasoning-context.types';
import { estimateInputTokens } from '../model-router/input-token-estimate';
import { withQandeelSelfKnowledge } from '../capabilities/qandeel-self-knowledge';
import { ReplyIntentsService, UNREAD_TURN_CAPABILITIES } from '../reply-intents/reply-intents.service';
import { CallCapabilityRead, type CallCapabilities } from './live-call-capability-read';
import { actionAttempted } from '../reply-intents/reply-intents';

/** S8B-05 CP2 (contract §5, L1): the live call's own streaming router (REALTIME); null where no call reply may be generated. */
export const LIVE_CALL_MODEL_ROUTER = Symbol('LIVE_CALL_MODEL_ROUTER');

/**
 * D-05-08 (A1 §4): the spoken path's context window and its in-call retrieval. Tokens are an ESTIMATE (UTF-8 bytes / 4,
 * which over-counts Arabic, so the window errs short); the provider's reported usage is measured in S8B-08.
 */
export const CALL_CONTEXT_POLICY = {
  maxExchanges: 12,
  maxEstimatedTokens: 1_500,
  minExchanges: 4,
  /** Rows read per kind: enough to fill the window when some pairs fold. */
  readLimit: 16,
  retrievalTimeoutMs: 80,
  retrievalMaxExchanges: 2,
  retrievalMaxBytes: 1_536,
  /**
   * The REALTIME request's whole budget (VA-4); the router also holds its own 5 000 ms ceiling and 2 000 ms first token.
   * RECOVERY-01 Task 9.1 (T91-X1): inside it, one fresh attempt after a first-token stall (2 000 ms + its pause leaves
   * ~2 500 ms, a full first-token window).
   */
  latencyBudgetMs: 5_000,
} as const;

/** The recall cues of A1 §4: with one of them, one shared term is enough to retrieve an earlier exchange. */
export const CALL_RECALL_CUES = ['فاكر', 'قلتلك', 'زي ما قلت'] as const;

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

/**
 * C2 + D-05-08: the call's own exchanges, newest first, until 12 or ~1 500 estimated tokens, never fewer than four while
 * there are four; the Session's pre-call exchanges only fill up to those four (the text path's window). Returned in
 * conversation order: pre-call, then the call by `call_turn_index`. C3: a reply's content is what was heard.
 */
export function selectCallWindow(rows: readonly ContextRow[]): { readonly exchanges: readonly Exchange[]; readonly oldestCallIndex: number | null } {
  const valid = rows.filter((row) => typeof row.user_content === 'string');
  const call = valid.filter((row) => row.exchange_kind === 'CALL' && row.call_turn_index !== null)
    .sort((a, b) => b.call_turn_index! - a.call_turn_index!);
  const preCall = valid.filter((row) => row.exchange_kind === 'PRE_CALL');
  const chosenCall: ContextRow[] = [];
  let tokens = 0;
  for (const row of call) {
    const cost = estimateCallTokens(row.user_content) + estimateCallTokens(row.reply_content ?? '');
    if (chosenCall.length >= CALL_CONTEXT_POLICY.maxExchanges) break;
    if (chosenCall.length >= CALL_CONTEXT_POLICY.minExchanges && tokens + cost > CALL_CONTEXT_POLICY.maxEstimatedTokens) break;
    chosenCall.push(row);
    tokens += cost;
  }
  const chosenPre = preCall.slice(0, Math.max(0, CALL_CONTEXT_POLICY.minExchanges - chosenCall.length));
  const ordered = [...chosenPre.reverse(), ...chosenCall.reverse()];
  return {
    exchanges: ordered.map((row) => ({ user: row.user_content, reply: row.reply_content ?? '', ...(row.exchange_kind === 'PRE_CALL' ? { earlier: true } : {}) })),
    oldestCallIndex: chosenCall.length === 0 ? null : chosenCall[0]!.call_turn_index,
  };
}

/** INTEL-RECOVERY-01 (O-2): how unanswered words from before this call are set apart from what is said now. */
export const EARLIER_UNANSWERED_LABEL = '[Earlier, before this call, left unanswered - context only, not the current request]';
export const NOW_LABEL = '[Now]';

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

/** A1 §4: two distinct shared terms, or one with a recall cue. */
export function retrievalAsk(content: string): { readonly terms: string[]; readonly recallCue: boolean } | null {
  const terms = callRetrievalTerms(content);
  const recallCue = CALL_RECALL_CUES.some((cue) => content.includes(cue));
  return terms.length >= 2 || (terms.length >= 1 && recallCue) ? { terms, recallCue } : null;
}

/** At most two exchanges and 1.5 KB, in call order; an exchange that does not fit whole is left out. */
export function boundRetrieved(rows: readonly RetrievalRow[]): Exchange[] {
  const kept: RetrievalRow[] = [];
  let bytes = 0;
  for (const row of rows.slice(0, CALL_CONTEXT_POLICY.retrievalMaxExchanges)) {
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
@Injectable()
export class LiveCallReplyService implements LiveCallConversation, OnModuleInit {
  constructor(
    private readonly binding: LiveCallConversationBinding,
    private readonly dataApi: SupabaseDataApiService,
    @Inject(SAFETY_RESPONSE_GATE) private readonly safetyGate: SafetyResponseGate,
    @Inject(BEHAVIORAL_RESPONSE_POLICY) private readonly behavioralPolicy: BehavioralResponsePolicy,
    private readonly interactionPreferences: InteractionPreferencesService,
    private readonly foregroundIntelligenceGatherer: BoundedForegroundIntelligenceGathererService,
    private readonly integratedContextBudget: IntegratedContextBudgetAssemblerService,
    @Optional() @Inject(LIVE_CALL_MODEL_ROUTER) private readonly router: ModelRouter | null = null,
    // CTKL-01 CP-2 (D-CTKL-11, the live-call supply path): what the call's reply received is recorded for the call's USER
    // half exactly as for a written turn (record_turn_reading_supply_v2; the half is a GENERATING USER turn while its reply
    // streams). Optional: a runtime without it (unit tests) records nothing.
    @Optional() @Inject(ConversationRepository) private readonly readingSupply: Pick<ConversationRepository, 'recordReadingSupply'> | null = null,
    // RECOVERY-01 Task 9: the capability truth and the reply intents ledger; absent (unit tests), every gated capability is
    // UNKNOWN and nothing a call reply prepares is recorded (its markers are still removed by the release guard).
    @Optional() private readonly replyIntents: ReplyIntentsService | null = null,
    // ISR-01 AI-01 (0265): the Personal reply's disclosure gate; absent (unit tests), nothing is asked.
    @Optional() private readonly providerDisclosure: ProviderDisclosureGateService | null = null,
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
    return runWithAiUsageAttribution({ userId: request.userId, sessionId: request.sessionId, sourceTurnId: request.userTurnId }, () => this.replyOnce(request));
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
    // CTKL-01 (D-CTKL-04): the call's own conversation grounds the Hypothesis read (0213); D-CTKL-05: read on the person's
    // clock when the call's upgrade carried their zone.
    // ISR-01 G2 Closure §3: the turn's ONE reply-knowledge answer (one coverage read, launched with the gather, never awaited
    // here): it gates the gather's two sources and, below, this conversation's topic names in the call's guidance.
    const replyKnowledge = this.foregroundIntelligenceGatherer.replyKnowledgeGate?.(request.userId);
    // ISR-01 AI-01 (0265): the turn's ONE reply-disclosure read, launched here with the gather and never awaited (it never
    // rejects); read below, before the request is sent, WITHOUT waiting.
    const replyDisclosure = this.providerDisclosure?.replyGate(request.userId);
    const gatherPromise = this.foregroundIntelligenceGatherer.gather({ userId: request.userId, accessToken: request.accessToken, content: request.content, path: 'FAST', sessionId: request.sessionId, knowledgeRole: 'LIVE_CALL', ...(request.timeZone !== undefined ? { timeZone: request.timeZone } : {}), ...(replyKnowledge ? { replyKnowledge } : {}) });
    gatherPromise.catch(() => undefined);

    let preferences;
    let preferenceVersion = 0;
    let gathered;
    try {
      ({ preferences, version: preferenceVersion } = await preferencesRead);
      gathered = await gatherPromise;
    } catch {
      return { kind: 'FAILED', failure: request.signal.aborted ? 'INTERRUPTED' : 'UNAVAILABLE', stages };
    }
    const retrieval = await retrievalPromise;
    mark('context_ready');

    const { messages, currentUserContent } = foldCallExchanges([...retrieval.exchanges, ...window.exchanges], request.content);
    // RECOVERY-01 Task 9: QANDEEL's self-knowledge after the text guidance; a spoken call reply also learns that a prepared
    // action waits in the conversation (ID-T9-06). A message typed during the call is answered as text (D-05-07).
    const { capabilities, source: capabilitySource } = await capabilitiesRead;
    mark('capabilities_ready');
    const textGuidance = withQandeelSelfKnowledge(this.behavioralPolicy.buildTextGuidance({ preferences, safetyGuided: safety.disposition === 'GUIDED' }),
      { capabilities: capabilities.states, topics: replyKnowledgeTopics(capabilities.topics, replyKnowledge), surface: request.channel === 'TEXT' ? 'TEXT' : 'CALL', safetyGuided: safety.disposition === 'GUIDED' });
    const memoryContext = gathered.memory.state === 'AVAILABLE' ? gathered.memory.value : [];
    const hypothesis = gathered.hypothesis.state === 'AVAILABLE' ? gathered.hypothesis.value : undefined;
    // Task 10 (Workstream A): what the voice speaks when this reply declares no language: the conversation's last declared
    // language, else the person's durable reply-language preference, else nothing (the identity follows the text).
    const languageInEffect = request.channel === 'TEXT' ? null : this.spokenLanguage.inEffect(request.sessionId, preferences.replyLanguage);
    let assembled;
    try {
      assembled = this.integratedContextBudget.assemble({
        task: 'CONVERSATIONAL_RESPONSE', path: 'FAST', complexity: 'LOW',
        // S8B-05 CP4 (D-05-07): a message typed during the call is answered in text, without the spoken-reply guidance.
        behavioralGuidance: request.channel === 'TEXT' ? textGuidance : withSpokenLanguageInEffect(withSpokenCallReply(textGuidance), languageInEffect),
        ...(safety.safetyGuidance ? { safetyGuidance: safety.safetyGuidance } : {}),
        messages, currentUserContent, memoryContext,
        ...(hypothesis?.coverageState === 'AVAILABLE' ? { hypothesisContext: hypothesis.context } : {}),
        locale: resolveConversationLocale({ currentUserContent: request.content, preferences }),
        modality: 'TEXT', latencyBudgetMs: CALL_CONTEXT_POLICY.latencyBudgetMs, costBudget: 'LOW', safetyLevel: 'STANDARD',
      });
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
    // without a new await (d2's pattern): not covered, PROVIDER_NOT_COVERED (its own class, never a technical failure; the
    // call's existing recovery line, no new words); no answer yet or none at all, a technical UNAVAILABLE (fail-closed).
    const disclosure = replyDisclosure?.now() ?? 'COVERED';
    if (disclosure === 'NOT_COVERED') return { kind: 'FAILED', failure: 'PROVIDER_NOT_COVERED', stages, context };
    if (disclosure !== 'COVERED') return { kind: 'FAILED', failure: 'UNAVAILABLE', stages, context };

    let first = true;
    const release = (piece: string, speech: LiveCallReleasedSpeech): void => {
      if (first) {
        first = false;
        mark('first_release');
      }
      // A declared language is in effect from this reply on; an omitted one never resets the conversation's language.
      if (request.channel !== 'TEXT') this.spokenLanguage.declare(request.sessionId, speech.performance.language);
      request.release(piece, { ...speech, performance: inEffectPerformance(speech.performance, languageInEffect) });
    };
    try {
      const streamed = await router.stream(assembled.request, { safetyGuided: safety.disposition === 'GUIDED', onRelease: release, signal: request.signal });
      mark('generation_end');
      if (streamed.kind === 'WITHHELD_TAIL') return { kind: 'WITHHELD_TAIL', stages, context };
      if (streamed.tail.trim() !== '' && !request.signal.aborted) {
        const tailStart = streamed.text.length - streamed.tail.length;
        release(streamed.tail, {
          performance: slicePerformance(streamed.performance, tailStart, streamed.text.length),
          hints: streamed.hints.filter((hint) => hint.at > tailStart).map((hint) => ({ word: hint.word, at: hint.at - tailStart })),
        });
      }
      // CTKL-01 CP-2 (D-CTKL-11): only a COMPLETE reply, only the Readings the FINAL request carried (the QIR-004 rule), and
      // fail-soft: the reply stands. Retrieval forms nothing; the record is read only once the half completed.
      await this.recordReadingSupply(request.userTurnId, hypothesis, assembled.request.hypothesisContext !== undefined);
      // RECOVERY-01 Task 9: what the reply prepared waits in the conversation (no call protocol change); best effort.
      if (this.replyIntents && (actionAttempted(streamed.intents) || streamed.intents.preferences.length > 0)) {
        await this.replyIntents.record(request.userId, request.userTurnId, streamed.intents, capabilities.states, safety.disposition === 'GUIDED', preferenceVersion);
      }
      return { kind: 'COMPLETE', stages, context };
    } catch (error) {
      mark('generation_end');
      // CTKL-01 (QAN-BL-VOICE-10): the brain's own failure kind travels to the call, which chooses its recovery line by it.
      const failure = request.signal.aborted ? 'INTERRUPTED' : error instanceof ModelRouterProviderError ? error.failure : 'UNKNOWN';
      return { kind: 'FAILED', failure, stages, context };
    }
  }

  private async recordReadingSupply(userTurnId: string, hypothesis: HypothesisReasoningContextResult | undefined, sent: boolean): Promise<void> {
    if (!this.readingSupply || !sent || hypothesis?.coverageState !== 'AVAILABLE' || hypothesis.selection === undefined) return;
    const included = hypothesis.selection.filter((item) => item.included).map((item) => item.hypothesisId);
    if (included.length === 0) return;
    try { await this.readingSupply.recordReadingSupply({ sourceTurnId: userTurnId, hypothesisIds: included }); } catch { /* fail-soft: the reply stands */ }
  }

  /**
   * S1: the call's context (C2 + the D-05-08 window, read by the owner) folded as the reply receives it, the turn last, and
   * the ONE gate over it. Null when the context cannot be read (the turn is then neither answered nor judged by default).
   */
  private evaluateSafety(request: LiveCallSafetyRequest): Promise<{ readonly window: ReturnType<typeof selectCallWindow>; readonly safety: SafetyResponseGateResult } | null> {
    return this.evaluateSafetyOver(() => this.dataApi.request<ContextRow[]>(request.accessToken, 'rpc/call_context_exchanges_v1', {
      method: 'POST', body: JSON.stringify({ p_session_id: request.sessionId, p_call_id: request.callId, p_limit: CALL_CONTEXT_POLICY.readLimit }),
    }), request.content);
  }

  /** The ONE fold and the ONE gate over the call's context rows, however they were read (S1, and S3 after the end). */
  private async evaluateSafetyOver(
    readContext: () => Promise<unknown>,
    content: string,
  ): Promise<{ readonly window: ReturnType<typeof selectCallWindow>; readonly safety: SafetyResponseGateResult } | null> {
    let rows: unknown;
    try {
      rows = await readContext();
    } catch {
      return null;
    }
    if (!Array.isArray(rows)) return null;
    const window = selectCallWindow(rows as ContextRow[]);
    return { window, safety: this.safetyGate.evaluate(content, foldCallExchanges(window.exchanges, content).messages) };
  }

  /** In-call retrieval (A1 §4): one owner-scoped indexed read, raced against 80 ms; never an error for the reply. */
  private async retrieve(request: LiveCallReplyRequest, oldestCallIndex: number | null): Promise<{ readonly outcome: CallRetrievalOutcome; readonly exchanges: Exchange[] }> {
    const ask = retrievalAsk(request.content);
    if (!ask) return { outcome: 'NOT_ASKED', exchanges: [] };
    const read = this.dataApi.request<RetrievalRow[]>(request.accessToken, 'rpc/call_turn_retrieval_v1', {
      method: 'POST',
      body: JSON.stringify({ p_call_id: request.callId, p_terms: ask.terms, p_recall_cue: ask.recallCue, p_before_index: oldestCallIndex ?? request.callTurnIndex }),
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
