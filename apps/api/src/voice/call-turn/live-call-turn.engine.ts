import { Inject, Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TelemetryService } from '../../observability/telemetry.service';
import { AUDIO_PACKET_MS } from '../call/live-call.protocol';
import type { RefusalReason } from '../call/live-call.protocol';
import {
  NULL_LIVE_CALL_SPEECH_SINK, type LiveCallConversationReading, type LiveCallConversationState, type LiveCallSpeechSink, type LiveCallSpeechStream, type LiveCallTurnChannel,
  type PlayoutVerdict, type TextTurnVerdict,
} from '../call/live-call-speech.port';
import type { ListenSynthesisRoute } from '../listen/listen-synthesis.route';
import { DEFAULT_ASR_BAND_THRESHOLDS } from '../asr-confidence/asr-confidence';
import { buildHeardWordMap, wordsHeardUnsurely } from '../asr-confidence/heard-word-map';
import type { RecognizedWord } from '../batch-transcription-jobs.port';
import { LIVE_VOICE_NOTE_MODEL } from '../live-note/live-voice-note.repository';
import type { FinalizableRecognitionSession, RecognizedSpeech, SpeechRecognitionUsage, StreamingRecognitionEvent } from '../speech-recognition.adapter';
import { LIVE_NOTE_BYTES_PER_MS, type RealtimeRecognition } from '../live-note/live-voice-note.service';
import { CallEndpointer, CALL_ENDPOINTING, type EndpointerEvent } from './call-endpointer';
import { CallReply, callRetrievalTerms, type CallReplyEvent } from './call-reply';
import { LIVE_CALL_FAILURE_LINE, failureLineFor, type CallFailureLine } from './call-failure-line';
import { CALL_TURN_STORE, type CallTurnStore, type CommitResult, type DeliveryState, type TextReplyState } from './call-turn.store';
import { LiveCallAnalysisSignal } from './live-call-analysis.signal';
import { LiveCallConversationBinding, type LiveCallReplyOutcome } from './live-call-conversation.port';
import { LiveCallAttentionBinding, type LiveCallAttention, type LiveCallAttentionSession } from './live-call-attention.port';
import { nextRecoveryDelay, RECOGNIZER_RECOVERY, type RecognizerRecoveryPolicy } from './recognizer-recovery';

/**
 * S8B-05 CP2 (§3) — the call's realtime recognizer, bound by VoiceModule when the Speechmatics server key is set, INDEPENDENT of
 * VOICE_NOTE_LIVE_TRANSCRIPT (which stays OFF and governs Voice Notes only). Absent, a call records but no turn is taken.
 */
export const LIVE_CALL_RECOGNITION = Symbol('LIVE_CALL_RECOGNITION');
/**
 * The call's reply synthesis: the Listen route's model, voice (`en-us-cruz`, RECOVERY-01 Task 8), limits and admission,
 * over the call's own keep-alive transport (L1). Null without a configured project: a committed turn is then not answered.
 */
export const LIVE_CALL_SYNTHESIS_ROUTE = Symbol('LIVE_CALL_SYNTHESIS_ROUTE');
/**
 * ISR-01 WP1.4 (0239): T_HIGH in force for the call's recognizer (VOICE_ASR_BAND_HIGH), the value its FINAL bands were
 * judged against; the hearing map of a committed turn records it. Unbound: the approved default.
 */
export const LIVE_CALL_HEARING_THRESHOLD = Symbol('LIVE_CALL_HEARING_THRESHOLD');
/**
 * ISR-01 G2 Closure §5: the recognizer recovery's values. Unbound in production (RECOGNIZER_RECOVERY, the one place they
 * are set); a test binds the same shape scaled down in time.
 */
export const LIVE_CALL_RECOGNIZER_RECOVERY = Symbol('LIVE_CALL_RECOGNIZER_RECOVERY');

/** Uplink waiting for the recognizer to open (or for its send to accept), at most this much; beyond it the turn path stops. */
const MAX_PENDING_RECOGNITION_MS = 10_000;
/**
 * A new turn waits at most this long for the previous exchange's Safety to be stored by its generation; then S3 recomputes
 * it (N1 never closes an exchange without it).
 */
const SAFETY_WAIT_MS = 5_000;
/** A turn held because the previous exchange's Safety could not be recovered yet is retried after 250 ms, doubling to 4 s. */
const HELD_RETRY_FIRST_MS = 250;
const HELD_RETRY_MAX_MS = 4_000;
/**
 * S8B-05 CP4: how long a connection that is going may take to commit what the person said (the utterance in progress, the
 * turns waiting) and store the open exchange's Safety, before its tracks close. Within the 30 s grace, well before it.
 */
const DRAIN_MS = 3_000;
/**
 * RECOVERY-01 Task 10 (QRE-02, silent replies): how long after a barge-in the engine waits before it records that no turn
 * followed it (the person is not speaking, nothing recognized waits for its commit, no newer turn was committed). A short
 * word said over ANDEEL (measured: 0.3 s) cuts the reply on the phone and may be recognized as nothing; the reply is then
 * gone and both sides wait. This is the diagnosis of that case, not a pause added to any turn.
 */
export const BARGE_IN_FOLLOW_MS = 3_000;
const BAND_ORDER = { LOW: 0, MEDIUM: 1, HIGH: 2 } as const;

/** What a proof or a test may observe of a call's turns: instants and counts only, never a word. */
export type CallTurnObservation =
  | CallReplyEvent
  | { readonly kind: 'ENDPOINT'; readonly event: EndpointerEvent['kind']; readonly atCaptureMs: number; readonly at: number }
  | { readonly kind: 'FINAL_ACCEPTED'; readonly answered: boolean; readonly at: number }
  | { readonly kind: 'COMMITTED'; readonly callTurnIndex: number; readonly at: number; readonly closed: DeliveryState | null }
  | { readonly kind: 'COMMIT_REFUSED'; readonly outcome: string; readonly at: number }
  | { readonly kind: 'COMMIT_HELD'; readonly attempt: number; readonly finals: number; readonly at: number }
  | { readonly kind: 'REPLY_OUTCOME'; readonly callTurnIndex: number; readonly outcome: LiveCallReplyOutcome; readonly at: number }
  // S8B-05 CP4
  | { readonly kind: 'BARGE_IN'; readonly callTurnIndex: number; readonly outcome: string; readonly at: number }
  | { readonly kind: 'ECHO_EXCLUDED'; readonly words: number; readonly at: number }
  // RECOVERY-01 Task 10 (QRE-02): a reply the person heard nothing of, and why (a class, never a word).
  // RECOVERY-01 Task 10 (reversible interruption): what became of a speech onset over a reply. PROVISIONAL: the reply is
  // held; RESUMED: no turn followed and it plays on; CONFIRMED: a turn followed (or the call is going) and it is stopped.
  | { readonly kind: 'INTERRUPTION'; readonly callTurnIndex: number; readonly phase: 'PROVISIONAL' | 'RESUMED' | 'CONFIRMED'; readonly cause: InterruptionCause | null; readonly at: number }
  /** Task 10: the recognition exactly as it came (text, band, where and how long on the call clock), kept for diagnosis. */
  | { readonly kind: 'FALSE_NUMERIC'; readonly outcome: FalseNumericOutcome; readonly callTurnIndex: number | null; readonly text: string; readonly band: RecognizedSpeech['band'];
      readonly startMs: number; readonly speechMs: number; readonly at: number }
  | { readonly kind: 'REPLY_UNHEARD'; readonly callTurnIndex: number; readonly cause: ReplyUnheardCause; readonly at: number }
  | { readonly kind: 'DRAINED'; readonly outcome: 'DRAINED' | 'TIMEOUT'; readonly waiting: number; readonly at: number }
  // RECOVERY-01 Task 11: the protocol version this connection's phone negotiated (1 – 4), once, when the connection opens.
  | { readonly kind: 'PROTOCOL'; readonly version: number; readonly at: number };

/**
 * RECOVERY-01 Task 10 (QRE-02, silent replies) — why a reply ended without the person hearing any of it:
 *   - `person_continued`: the person spoke over it as it began (a barge-in) and their words became the next turn;
 *   - `next_turn_before_audio`: the next turn was committed before any of its audio was sent (the reply was too slow, or
 *     the person spoke again at once);
 *   - `next_turn_before_heard`: its audio was sent, none was confirmed heard before the next turn closed it;
 *   - `barge_in_no_turn`: the phone cut it for a speech onset and no turn followed (BARGE_IN_FOLLOW_MS): nothing resumes it;
 *   - `withheld_person_speaking` (RECOVERY-01 Task 11): the person was speaking when it was about to start, so none of it
 *     was sent, and their words became the next turn. Deliberate, not a silent or failed reply.
 */
/**
 * RECOVERY-01 Task 10 — why a provisional interruption ended as it did. RESUMED: `no_turn` (the utterance ended and nothing
 * was recognized) or `no_speech` (the server heard no speech at all after the onset: a false detection). CONFIRMED:
 * `turn` (the person's words are the next turn), `text` (a typed message), `closing` (the connection or the call is going)
 * or `cannot_resume` (the reply or the phone could not take it up again: the old, final behaviour). RECOVERY-01 Task 11
 * (final call reliability): RESUMED `no_words` (a sound the server heard ended, and a recognizer that gives words as it
 * hears them gave none for it, so the reply plays on without waiting for the commit silence and the final).
 */
export type InterruptionCause = 'no_turn' | 'no_speech' | 'no_words' | 'muted' | 'false_numeric' | 'turn' | 'text' | 'closing' | 'cannot_resume';

/** Task 10: a reply held for a speech onset whose turn is not yet known. */
type HeldReply = { readonly callTurnIndex: number; readonly reply: CallReply; readonly onsetMs: number };

/**
 * RECOVERY-01 Task 10 (false numeric transcription) — the longest speech, on the call clock, of an utterance that may be
 * weighed as an unintended sound over ANDEEL's reply when its whole transcript is a bare numeral. MEASURED, not a rule
 * of language: the three recorded incidents (the recognizer writing a 240 / 300 / 320 ms voiced sound as "0.", band HIGH)
 * all lie under it. It is one of three conditions that must hold together (see `falseNumeric`), never a filter by itself.
 */
export const FALSE_NUMERIC_MAX_SPEECH_MS = 400;

/** What became of a short numeral-only utterance: the held reply resumed, the playing reply went on, or it is a turn. */
export type FalseNumericOutcome = 'resumed' | 'reply_continued' | 'kept_turn';

/** A transcript that is digits and punctuation only (ASCII or Arabic-Indic digits), with at least one digit. */
const NUMERAL_ONLY = /^(?=.*\p{Nd})[\p{Nd}\p{P}\s]+$/u;

export type ReplyUnheardCause = 'person_continued' | 'next_turn_before_audio' | 'next_turn_before_heard' | 'barge_in_no_turn' | 'withheld_person_speaking';

/** A finished utterance not yet committed: its FINAL words in order and its place on the call clock. */
interface SpokenTurn {
  readonly words: readonly RecognizedSpeech[];
  readonly turnStart: number;
  readonly speechEnd: number;
}

/**
 * RECOVERY-01 Task 11 (acceptance correction, 2026-12-12) — the evidence that holds a reply's START while sound is heard
 * (`personSpeaking`). The values come from measurements, not taste:
 *   - `unconfirmedMs` 2500: the recognizer's first words after speech onset, p95 2417 ms (S8B-01 provider evidence, 20
 *     Egyptian recordings): sound that is real speech has words by then;
 *   - `wordsFreshMs` 2500: the same bound for words that stopped coming while the sound goes on;
 *   - `denseShare` 0.5: the endpointer's own speech threshold met by at least half of the sound's frames from its start.
 *     Scattered room noise stays below half; a voice that has not yet been recognized is held only while it is young
 *     (`unconfirmedMs`), so sound without words never holds a ready reply longer than that.
 */
export const WITHHOLD_EVIDENCE = Object.freeze({ unconfirmedMs: 2_500, wordsFreshMs: 2_500, denseShare: 0.5 });

const floor20 = (ms: number) => Math.floor(ms / AUDIO_PACKET_MS) * AUDIO_PACKET_MS;
const ceil20 = (ms: number) => Math.ceil(ms / AUDIO_PACKET_MS) * AUDIO_PACKET_MS;

/**
 * S8B-05 CP2 — the call turn engine: the live call's speech sink (`voice/call/live-call-speech.port.ts`). One session per
 * connection, from the decoded uplink to ANDEEL's reply heard on the phone:
 *
 *   - the uplink streams, without a break, to the call's realtime recognizer (Speechmatics Enhanced ar_en, PCM 16 kHz); its
 *     one ledger row per session is settled with the gateway-measured audio (AI-COST-01);
 *   - the endpointer (D-A1) asks ForceEndOfUtterance after 500 ms of silence and allows the commit after 800 ms, once the
 *     final is accepted (its last FINAL, or the 1000 ms timeout). Speech that resumes before the commit is the SAME turn;
 *   - partials never leave the recognizer: only FINAL words make a turn. INTEL-LIVE-01 (D-2, the controlled amendment of
 *     §5.1): each FINAL segment, and each piece of ANDEEL's speech once heard, is also evidence for the call's provisional
 *     attention (`live-call-attention.port.ts`), handed synchronously and never awaited on the way to ANDEEL's voice; the
 *     turn's reply still reaches DeepSeek only after the commit;
 *   - the commit (0190) writes the USER turn with its anchor inside the USER track (written first), and closes the open
 *     exchange in the same transaction (N1); the phone gets TURN_COMMITTED, and REPLY_END for the exchange it closed;
 *   - the conversation generates the reply (the orchestrator's REALTIME path, bound through LiveCallConversationBinding);
 *     the reply plays and is recorded as the phone confirms it (CallReply).
 *
 * S8B-05 CP4 adds the rest of the call's turns (P4 / P5, D-05-07, §5.2):
 *   - BARGE_IN stops ANDEEL's voice at once and records its onset; the person's words are kept from it, and the reply's
 *     residual echo before it is never taken as theirs (§5.2 step 5); the next commit closes the reply INTERRUPTED (N1);
 *   - TEXT_TURN, a message typed during the call, is a turn in the same order (one backlog with speech), committed once by
 *     its clientTurnId and answered in text through the same conversation;
 *   - a connection that is going drains first: the utterance in progress and every waiting turn are committed, and the open
 *     exchange's Safety stored, so the next connection (on any instance) closes it by N1 and loses no word;
 *   - a reply that produced nothing plays the fixed line F-01 when its files are installed, then closes FAILED.
 *
 * Nothing is logged: no audio, no transcript, no identifier.
 */
@Injectable()
export class LiveCallTurnEngine implements LiveCallSpeechSink {
  private observer: ((observation: CallTurnObservation) => void) | null = null;

  constructor(
    @Inject(CALL_TURN_STORE) private readonly store: CallTurnStore,
    private readonly binding: LiveCallConversationBinding,
    @Optional() @Inject(LIVE_CALL_RECOGNITION) private readonly recognizer?: RealtimeRecognition | null,
    @Optional() @Inject(LIVE_CALL_SYNTHESIS_ROUTE) private readonly route?: ListenSynthesisRoute | null,
    @Optional() private readonly telemetry?: TelemetryService,
    // S8B-05 CP3: the call analysis worker's kick (in memory; no database call on the voice path).
    @Optional() private readonly analysis?: LiveCallAnalysisSignal,
    // S8B-05 CP4: F-01's reply packets, null while its files are NOT_INSTALLED (D-05-02).
    @Optional() @Inject(LIVE_CALL_FAILURE_LINE) private readonly failureLine?: CallFailureLine | null,
    // INTEL-LIVE-01 CP1: the provisional attention lane, registered by its owner at start; unbound, nothing is handed.
    @Optional() private readonly attention?: LiveCallAttentionBinding,
    // ISR-01 WP1.4: T_HIGH of the call's recognizer, for the committed turn's hearing map (bookkeeping only).
    @Optional() @Inject(LIVE_CALL_HEARING_THRESHOLD) private readonly hearingThresholdHigh?: number | null,
    // ISR-01 G2 Closure §5: the recognizer recovery's values (unbound: RECOGNIZER_RECOVERY).
    @Optional() @Inject(LIVE_CALL_RECOGNIZER_RECOVERY) private readonly recoveryPolicy?: RecognizerRecoveryPolicy | null,
  ) {}

  /** A proof's or a test's observer of instants and counts (no words); one at a time. */
  observe(observer: ((observation: CallTurnObservation) => void) | null): void {
    this.observer = observer;
  }

  open(channel: LiveCallTurnChannel): LiveCallSpeechStream {
    const conversation = this.binding.conversation;
    // RECOVERY-01 Task 11: which protocol this connection's phone negotiated (a version number only), for a proof to read.
    const version = channel.protocolVersion ?? 1;
    this.observer?.({ kind: 'PROTOCOL', version, at: Date.now() });
    if (!this.recognizer || !this.route || !conversation) {
      this.signal('open', 'not_configured');
      return NULL_LIVE_CALL_SPEECH_SINK.open(channel);
    }
    return new CallTurnSession(channel, {
      store: this.store, recognizer: this.recognizer, route: this.route, conversation: () => this.binding.conversation,
      signal: (op, outcome) => this.signal(op, outcome), observe: (o) => {
        this.observer?.(o);
        this.kickAnalysis(channel.sessionId, o);
      },
      failureLine: this.failureLine ?? null,
      attention: this.attention?.attention ?? null,
      hearingThresholdHigh: this.hearingThresholdHigh ?? DEFAULT_ASR_BAND_THRESHOLDS.high,
      recovery: this.recoveryPolicy ?? RECOGNIZER_RECOVERY,
    });
  }

  /**
   * S8B-05 CP3: the instants at which the session's analysis order can move - a committed turn (its USER half is queued,
   * and an N1 close queued the previous reply's), the reply's first audio (L2's critical window ends) and the reply's
   * close (its half is queued) - kick the worker. Synchronous and in memory; never awaited, never a failure of the call.
   */
  private kickAnalysis(sessionId: string, observation: CallTurnObservation): void {
    if (observation.kind === 'COMMITTED') this.analysis?.kick(sessionId, 'TURN_COMMITTED');
    else if (observation.kind === 'FIRST_AUDIO') this.analysis?.kick(sessionId, 'FIRST_AUDIO');
    else if (observation.kind === 'REPLY_END') this.analysis?.kick(sessionId, 'EXCHANGE_CLOSED');
  }

  private signal(op: string, outcome: string): void {
    try {
      this.telemetry?.recordOperationalOutcome('VOICE_LIVE_CALL_TURN', op, outcome);
    } catch {
      // Observability is best-effort.
    }
  }
}

interface SessionDeps {
  readonly store: CallTurnStore;
  readonly recognizer: RealtimeRecognition;
  readonly route: ListenSynthesisRoute;
  readonly conversation: () => ReturnType<() => LiveCallConversationBinding['conversation']>;
  readonly signal: (op: string, outcome: string) => void;
  readonly observe: (observation: CallTurnObservation) => void;
  readonly failureLine: CallFailureLine | null;
  readonly attention: LiveCallAttention | null;
  /** ISR-01 WP1.4: T_HIGH the committed turn's hearing map records. */
  readonly hearingThresholdHigh: number;
  /** ISR-01 G2 Closure §5: the recognizer's in-connection recovery (RECOGNIZER_RECOVERY unless a test scales it). */
  readonly recovery: RecognizerRecoveryPolicy;
}

/**
 * ISR-01 G2 Closure §5 — one recognizer session of a connection. Its generation names it: a result or a failure of a lease
 * that is no longer the current one is late and set aside. `baseMs`: where its own stream time 0 lies on the connection's
 * recognizer timeline (0 for the first; for a reopened one, the first frame replayed into it).
 */
interface RecognizerLease {
  readonly generation: number;
  readonly abort: AbortController;
  providerCallId: string | null;
  session: FinalizableRecognitionSession | null;
  baseMs: number;
  sentBytes: number;
  sending: Promise<void>;
  /** Closed by this connection (failed and disposed, or ended with it): nothing it says is used any more. */
  disposed: boolean;
  /** Its one bound (`stableMs`): its opening, then (in a recovery) its stability. */
  watch: ReturnType<typeof setTimeout> | null;
}

/** ISR-01 G2 Closure §5: what a session streamed, as the gateway measured it (D-2), else unknown (never zero). */
function measuredUsage(lease: RecognizerLease): SpeechRecognitionUsage {
  return lease.sentBytes > 0
    ? { completeness: 'COMPLETE', audioInputMs: Math.round(lease.sentBytes / LIVE_NOTE_BYTES_PER_MS), source: 'GATEWAY_MEASURED' }
    : { completeness: 'ABSENT' };
}

/** ISR-01 G2 Closure §5: a reopened session's result, its times placed at `baseMs` on the connection's recognizer timeline. */
function onTimeline(event: StreamingRecognitionEvent, baseMs: number): StreamingRecognitionEvent {
  if (baseMs === 0) return event;
  const speech = event.speech as RecognizedSpeech & { readonly words?: readonly RecognizedWord[] };
  const words = speech.words?.map((w) => ({ ...w, startMs: w.startMs + baseMs, endMs: w.endMs + baseMs }));
  return { kind: event.kind, speech: { ...speech, startMs: speech.startMs + baseMs, endMs: speech.endMs + baseMs, ...(words ? { words } : {}) } };
}

/** ISR-01 G2 Closure §5 — a recovery under way: since when, the attempts made, its one timer (backoff, open or stability). */
interface RecoveryEpisode {
  readonly startedAt: number;
  attempts: number;
  timer: ReturnType<typeof setTimeout> | null;
}

/** S8B-05 CP4: a turn waiting for its commit, in the call's order: a finished utterance, or a message typed during the call. */
type PendingTurn =
  | { readonly kind: 'SPEECH'; readonly turn: SpokenTurn }
  | { readonly kind: 'TEXT'; readonly clientTurnId: string; readonly text: string; readonly done: (verdict: TextTurnVerdict) => void };

/** What a commit needs of the exchange it may close (N1): a spoken reply or a text reply. */
interface OpenReply {
  readonly closed: boolean;
  readonly safetySettled: Promise<void>;
  settleSafety(): Promise<boolean>;
  closedBy(deliveryState: DeliveryState): void;
}

const REFUSAL_OF_COMMIT: Readonly<Partial<Record<string, RefusalReason>>> = {
  FENCED: 'FENCED', NOT_FOUND: 'NOT_FOUND', CONSENT_REQUIRED: 'CONSENT_REQUIRED', NOT_AVAILABLE_NOW: 'NOT_AVAILABLE_NOW', CALL_TURN_LIMIT: 'NOT_AVAILABLE_NOW',
};

class CallTurnSession implements LiveCallSpeechStream {
  private readonly endpointer = new CallEndpointer();
  /**
   * ISR-01 G2 Closure §5: the ONE recognizer session of this connection (its generation, its own abort, ledger row, sends
   * and place on the recognizer timeline). A new one is made only once the previous one is closed and disposed.
   */
  private lease: RecognizerLease | null = null;
  /** The generation of the current lease; a result or a failure of any other generation is late and set aside. */
  private generation = 0;
  /** The current lease failed and no new one is open yet: the single-flight guard of a failure (see claimFailure). */
  private recognitionFailed = false;
  /** ISR-01 G2 Closure §5: the recovery under way (null: none). */
  private recovery: RecoveryEpisode | null = null;
  /** Recoveries begun on this connection (RECOGNIZER_RECOVERY.maxRecoveriesPerConnection). */
  private recoveries = 0;
  /** The recognizer could not be recovered: the call is being ended; no recognizer opens again on this connection. */
  private recognitionLost = false;
  /** Who waits for the next recognizer session (a finalize asked in the reopen gap). */
  private sessionWaiters: Array<() => void> = [];
  /**
   * Uplink received while no recognizer session can take it (before the first one opened, or in a recovery's reopen gap),
   * sent to the next one in order. `pendingFromMs`: where its first frame lies on the recognizer timeline.
   */
  private pending: Buffer[] = [];
  private pendingFromMs = 0;
  /**
   * S8B-05 CP4: where the recognizer's stream time lies on the call's clock. The stream is fed frames back to back; a
   * break is kept wherever the fed capture instants are not contiguous (a mute, a resend gap), so a word's end maps back.
   * ISR-01 G2 Closure §5: this is one timeline across the connection's recognizer sessions; each session's own stream
   * time starts at its lease's `baseMs` on it (its results are placed back on it as they arrive).
   */
  private streamMs = 0;
  private readonly streamBreaks: Array<{ readonly streamMs: number; readonly captureMs: number }> = [];
  /** FINAL words not yet in a committed turn, in order. */
  private finals: RecognizedSpeech[] = [];
  private finalAccepted: Promise<void> = Promise.resolve();
  private turnChain: Promise<void> = Promise.resolve();
  private reply: OpenReply | null = null;
  private readonly replies = new Map<number, CallReply | CallTextReply>();
  /**
   * S8B-05 CP4: the turns waiting for their commit, in order (one backlog for speech and text). Normally empty between
   * commits; a turn stays at its head, uncommitted and unannounced, while the previous exchange's Safety cannot be
   * recovered (S3), and is retried (250 ms doubling to 4 s) until it is or the call goes.
   */
  private backlog: PendingTurn[] = [];
  private readonly texts = new Map<string, Promise<TextTurnVerdict>>();
  private heldRetry: ReturnType<typeof setTimeout> | null = null;
  private heldAttempts = 0;
  /** Task 10 (QRE-02): the pending checks that a barge-in was followed by a turn, by the exchange they watch. */
  private readonly bargeInFollow = new Map<number, ReturnType<typeof setTimeout>>();
  /** Task 10 (reversible interruption): the reply held for a speech onset whose turn is not yet known. */
  private provisional: HeldReply | null = null;
  /** Task 11 (reply #12): held words are being decided (one decision at a time). */
  private resolvingHeld = false;
  /** Task 11: this call's recognizer gives words as it hears them (an INTERIM with words was seen). */
  private interimsSeen = false;
  /** S8B-05 CP4 (P5): the open exchange an older connection left, settled once before this connection's first commit. */
  private inherited: Promise<boolean> | null = null;
  private draining = false;
  private closed = false;
  /** INTEL-LIVE-01 CP1: this connection's provisional attention (null when the lane is OFF). */
  private readonly attention: LiveCallAttentionSession | null;
  /**
   * INTEL-LIVE-01 CP1: FINAL segments that ended while ANDEEL was playing, held until it is known whether they were the
   * reply's residual echo (§5.2 step 5: a barge-in excludes what ended before its onset): released by the same rule as the
   * turn's words once the reply stopped playing, so echo is never evidence of what the person said.
   */
  private heldEvidence: Array<{ readonly text: string; readonly startMs: number; readonly endMs: number }> = [];
  /** RECOVERY-01 Task 11 (acceptance correction): the call clock just after the latest uplink frame. */
  private uplinkMs = 0;
  /**
   * RECOVERY-01 Task 11 (acceptance correction): where on the call clock the recognizer last gave words (an INTERIM or a
   * FINAL with text), as evidence that a person is speaking. Only the instant is kept: an INTERIM's words never leave the
   * recognizer loop.
   */
  private wordsAtMs: number | null = null;
  /** R3 WP1: the uplink instant at which words were last taken (into a turn, or as none). */
  private takenAtMs = 0;
  private releaseQueued = false;
  /** R3 WP1: the phone is muted: no uplink comes, so nothing may wait for it (see `decideWithoutUplink`). */
  private muted = false;

  constructor(private readonly channel: LiveCallTurnChannel, private readonly deps: SessionDeps) {
    let attention: LiveCallAttentionSession | null = null;
    try {
      attention = deps.attention?.open(channel) ?? null;
    } catch {
      deps.signal('attention', 'integrity_failure');
    }
    this.attention = attention;
    void this.openRecognition();
  }

  /** ISR-01 G2 Closure §5: whether a recovery of the recognizer is under way (the server's VAD bridges it meanwhile). */
  private get recovering(): boolean {
    return this.recovery !== null;
  }

  // ------------------------------------------------------------------ uplink
  push(pcm16k: Buffer, captureMs: number): void {
    if (this.closed || this.draining) return;
    this.feed(pcm16k, captureMs);
    this.uplinkMs = captureMs + AUDIO_PACKET_MS;
    for (const event of this.endpointer.push(pcm16k, captureMs)) {
      this.deps.observe({ kind: 'ENDPOINT', event: event.kind, atCaptureMs: event.atMs, at: Date.now() });
      // ISR-01 DEC-20: with the recognizer failed, the VAD's sound onset stands for the words it can no longer give: the
      // person may be speaking unheard, so the call's silence clock starts again from zero (a reading; nothing else moves).
      // ISR-01 G2 Closure §5: the same while the recognizer is being recovered (the VAD is the bridge).
      if ((this.recognitionFailed || this.recovering) && (event.kind === 'SPEECH_START' || event.kind === 'RESUMED')) this.channel.conversationActivity?.();
      if (event.kind === 'FINALIZE') this.forceEnd();
      if (event.kind === 'COMMIT_SILENCE') this.chain(() => this.commitTurn());
    }
    // Task 11 (acceptance correction): a start withheld for sound that the evidence no longer holds as speech (noise, or
    // speech that no recognizer words confirmed in time) is released now, never left waiting for the sound to stop.
    const open = this.reply;
    if (!this.releaseQueued && open instanceof CallReply && open.hearing.withheld && !this.personSpeaking()) {
      this.releaseQueued = true;
      void this.chain(async () => {
        this.releaseQueued = false;
        this.releaseWithheldReply();
      });
    }
    const held = this.provisional;
    if (!held || this.backlog.length > 0 || this.resolvingHeld) return;
    const wordsSinceOnset = this.wordsAtMs !== null && this.wordsAtMs > held.onsetMs;
    if (this.endpointer.state === 'IDLE') {
      // Task 10: the phone reported an onset the server's own endpointer never heard as speech (a false detection). Once
      // the commit silence has passed since that onset with no utterance open and nothing waiting, no turn can follow it.
      // Task 11 (final call reliability): unless the recognizer gave words since the onset (quiet speech, below the
      // endpointer's level): those are decided below, never resumed over.
      if (this.finals.length === 0 && !wordsSinceOnset) {
        if (captureMs + AUDIO_PACKET_MS - held.onsetMs >= CALL_ENDPOINTING.commitSilenceMs) {
          this.chain(async () => {
            if (this.provisional === held && this.endpointer.state === 'IDLE' && this.finals.length === 0 && this.backlog.length === 0) this.resumeProvisional('no_speech');
          });
        }
        return;
      }
      // Task 11 (reply #12): words the recognizer gave while the endpointer heard no speech (it opens no utterance for them,
      // so no commit would ever come, and the no-speech resume waited for them to leave: the held reply waited for ever).
      // Once no word came for the commit silence, they are decided now: the person's turn, or the reply plays on.
      if (this.wordsAtMs === null || this.uplinkMs - this.wordsAtMs >= CALL_ENDPOINTING.commitSilenceMs) this.decideHeldWords(held);
      return;
    }
    // Task 11 (audio continuity): the endpointer heard a sound after the onset and it has ended (FINALIZE: half a second of
    // silence). A recognizer that gives words as it hears them (INTERIMs seen in this call) gave none since the onset: no
    // turn is coming, and the reply plays on now instead of after the commit silence and the recognizer's final. Words
    // that still come later make the person's turn at the commit, as speech over a playing reply always does.
    // ISR-01 G2 Closure §5: not while the recognizer is being recovered: no recognizer gives words as it hears them then,
    // so its silence says nothing. The VAD holds the reply, and the recovered recognizer's words (or none) decide it at
    // the commit, as for any sound over a held reply.
    if (this.endpointer.state !== 'SPEAKING' && this.interimsSeen && !this.recovering && !wordsSinceOnset && this.finals.length === 0) {
      this.chain(async () => {
        if (this.provisional === held && this.endpointer.state !== 'SPEAKING' && this.finals.length === 0 && this.backlog.length === 0
          && !(this.wordsAtMs !== null && this.wordsAtMs > held.onsetMs)) this.resumeProvisional('no_words');
      });
    }
  }

  /**
   * Task 11 (reply #12): a held reply's onset was followed by recognized words the endpointer never heard as speech. The
   * recognizer is asked for its final now (ForceEndOfUtterance, bounded by its own timeout); its words, less the reply's
   * own echo, are the person's turn (the interruption is then confirmed at its commit, as for any turn), and nothing left
   * resumes the reply. One decision at a time; nothing is decided while an utterance is open or a turn waits.
   */
  private decideHeldWords(held: HeldReply): void {
    this.resolvingHeld = true;
    void this.chain(async () => {
      try {
        const still = () => this.provisional === held && this.endpointer.state === 'IDLE' && this.backlog.length === 0 && !this.closed && !this.draining;
        if (!still()) return;
        this.forceEnd();
        await this.finalAccepted;
        if (!still()) return;
        this.deps.signal('commit', 'held_words');
        this.takeHeldWords(held.onsetMs);
        await this.flush();
      } finally {
        this.resolvingHeld = false;
      }
    });
  }

  /** The words heard since a held reply's onset with no utterance open, as the person's turn (none: nothing was said). */
  private takeHeldWords(onsetMs: number): void {
    const words = this.finals;
    const turnStart = words.length === 0 ? null : Math.max(onsetMs, Math.min(...words.map((w) => this.captureOf(w.startMs))));
    const speechEnd = words.length === 0 ? 0 : Math.max(...words.map((w) => this.captureOf(w.endMs)));
    this.takeUtterance(turnStart === null ? null : { turnStart, speechEnd: Math.max(turnStart, speechEnd) });
  }

  /** R3 WP1: MUTE / UNMUTE. Unmuted, the uplink decides again as always. */
  uplinkMuted(muted: boolean): void {
    if (this.closed || this.draining) return;
    this.muted = muted;
    if (muted) this.decideWithoutUplink();
  }

  /**
   * R3 WP1 (the real call of 2026-12-30: replies stayed silent 2.3 – 3.3 s until the person unmuted): every decision about
   * a reply waiting for the person's sound was taken on an uplink frame, and a muted phone sends none. At the MUTE (or at
   * an onset that reaches the server after it) the sound is over: what was already sent is finalized by the recognizer
   * (its own bound), and it is the person's turn, as at any commit, or nothing and the reply plays on. An interruption
   * already made final (a turn, a typed message, the end) holds no reply any more, so it is never undone here.
   *
   * The Product Owner (2026-12-30): the MUTE is the end of what the person was saying, held reply or none: it is their turn
   * now, not when they unmute. Sound with no words is no turn, and the reply then playing plays on. Unmuted before the
   * recognizer's final came, the same turn goes on, as speech resumed before a commit always does (D-A1).
   */
  private decideWithoutUplink(): void {
    const waiting = () => this.provisional !== null || (this.reply instanceof CallReply && this.reply.hearing.withheld && !this.reply.closed);
    const said = () => this.endpointer.state !== 'IDLE' || this.quietWords();
    if (!waiting() && !said()) return;
    void this.chain(async () => {
      const still = () => this.muted && !this.closed && !this.draining && (waiting() || said());
      if (!still()) return;
      const onsetMs = this.provisional?.onsetMs ?? null;
      const state = this.endpointer.state;
      // Nothing of the sound was sent (it began after the MUTE): there is nothing to wait for.
      const heardSome = state !== 'IDLE' || this.finals.length > 0 || (onsetMs !== null && onsetMs < this.uplinkMs);
      if (heardSome) {
        if (state === 'IDLE' || state === 'SPEAKING') this.forceEnd();
        await this.finalAccepted;
        if (!still()) return;
      }
      if (this.endpointer.state !== 'IDLE') this.takeUtterance();
      else if (this.finals.length > 0 && (onsetMs !== null || this.quietWords())) this.takeHeldWords(onsetMs ?? 0);
      else if (this.backlog.length === 0) this.resumeProvisional('muted');
      await this.flush();
    });
  }

  /**
   * R3 WP1: words of theirs in no turn yet, said too softly for the endpointer to hold (it opens no utterance for them).
   * Only with no reply of ANDEEL's generating or playing: over one, such words may be its own echo, and they join the
   * person's next turn as always.
   */
  private quietWords(): boolean {
    if ([...this.replies.values()].some((reply) => reply.active)) return false;
    return this.finals.length > 0 || (this.wordsAtMs !== null && this.wordsAtMs > this.takenAtMs);
  }

  private chain(work: () => Promise<void>): Promise<void> {
    this.turnChain = this.turnChain.then(work).catch(() => this.deps.signal('commit', 'integrity_failure'));
    return this.turnChain;
  }

  private feed(pcm: Buffer, captureMs: number): void {
    if (this.recognitionLost) return;
    const last = this.streamBreaks[this.streamBreaks.length - 1];
    if (!last || last.captureMs + (this.streamMs - last.streamMs) !== captureMs) this.streamBreaks.push({ streamMs: this.streamMs, captureMs });
    const at = this.streamMs;
    this.streamMs += AUDIO_PACKET_MS;
    const lease = this.lease;
    if (!lease?.session || this.recognitionFailed) {
      if (this.pending.length === 0) this.pendingFromMs = at;
      this.pending.push(pcm);
      if (this.pending.length * AUDIO_PACKET_MS > MAX_PENDING_RECOGNITION_MS) {
        // ISR-01 G2 Closure §5: the bound keeps the most recent audio (the oldest goes first). Waiting this long for a
        // recognizer opening for the first time is its failure (the recovery takes over); in a recovery, its own attempts
        // and deadline bound the wait.
        this.pending.shift();
        this.pendingFromMs += AUDIO_PACKET_MS;
        if (!this.recovering) this.failRecognition(this.generation);
      }
      return;
    }
    this.send(lease, pcm);
  }

  private send(lease: RecognizerLease, pcm: Buffer): void {
    const session = lease.session!;
    lease.sentBytes += pcm.length;
    lease.sending = lease.sending.then(() => (lease.disposed ? undefined : session.send(pcm))).catch(() => this.failRecognition(lease.generation));
  }

  /** A recognizer stream instant on the call's clock. */
  private captureOf(streamMs: number): number {
    let low = 0;
    let high = this.streamBreaks.length - 1;
    if (high < 0) return streamMs;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (this.streamBreaks[mid]!.streamMs <= streamMs) low = mid;
      else high = mid - 1;
    }
    const at = this.streamBreaks[low]!;
    return at.captureMs + (streamMs - at.streamMs);
  }

  /**
   * Opens this connection's recognizer session: its ledger row, then the provider's stream. ISR-01 G2 Closure §5: each
   * opening is a new lease of a new generation, made only once the previous lease was closed and disposed (exactly one
   * session per connection at any time). Its opening is bounded (`stableMs`): one that has produced no session by then
   * has failed. The audio buffered meanwhile is replayed into it, in order.
   */
  private async openRecognition(): Promise<void> {
    if (this.closed || this.recognitionLost) return;
    this.generation += 1;
    const lease: RecognizerLease = {
      generation: this.generation, abort: new AbortController(), providerCallId: null, session: null, baseMs: 0, sentBytes: 0, sending: Promise.resolve(),
      disposed: false, watch: null,
    };
    this.lease = lease;
    this.recognitionFailed = false;
    this.watch(lease);
    const providerCallId = randomUUID();
    const begun = await this.deps.store.beginTranscription({
      userId: this.channel.userId, callId: this.channel.callId, epoch: this.channel.epoch, providerCallId, model: LIVE_VOICE_NOTE_MODEL,
    }).catch(() => 'UNAVAILABLE');
    if (begun === 'BEGUN') lease.providerCallId = providerCallId;
    // Closed, failed, or no longer the current lease while it opened: it is closed for good, its row settled.
    if (lease.disposed || this.closed || !this.current(lease.generation)) {
      this.dispose(lease);
      return;
    }
    if (begun !== 'BEGUN') {
      this.failRecognition(lease.generation, 'refused_expected');
      return;
    }
    let session: FinalizableRecognitionSession;
    try {
      session = await this.deps.recognizer.openStream({ language: 'ar_en', signal: lease.abort.signal });
    } catch {
      this.failRecognition(lease.generation);
      return;
    }
    if (lease.disposed || this.closed || !this.current(lease.generation)) {
      session.abort();
      this.dispose(lease);
      return;
    }
    lease.session = session;
    lease.baseMs = this.pending.length > 0 ? this.pendingFromMs : this.streamMs;
    for (const pcm of this.pending) this.send(lease, pcm);
    this.pending = [];
    void this.readEvents(lease, session);
    this.watch(lease);
    this.wakeSessionWaiters();
  }

  private async readEvents(lease: RecognizerLease, session: FinalizableRecognitionSession): Promise<void> {
    try {
      // Only FINAL words are kept; an INTERIM never leaves this loop (never DeepSeek, Memory or analysis).
      for await (const result of session.events) {
        // ISR-01 G2 Closure §5: a result of a recognizer this connection closed (failed and disposed, or past) is set aside.
        if (lease.disposed || !this.current(lease.generation)) {
          if (!this.closed) this.deps.signal('recognition_recovery', 'late_event_ignored');
          continue;
        }
        // ISR-01 G2 Closure §5: a reopened recognizer's times are placed back on the call's recognizer timeline; and any
        // result proves it alive.
        const event = onTimeline(result, lease.baseMs);
        this.confirmRecovered(lease);
        // Task 11 (acceptance correction): words, interim or final, are evidence that the person is speaking; only the instant.
        if (event.speech.text.trim() !== '') {
          this.wordsAtMs = this.uplinkMs;
          if (event.kind === 'INTERIM') this.interimsSeen = true;
          // ISR-01 DEC-02: recognised speech (partial or final) is activity: the call's silence clock starts again from zero.
          // Background noise the recognizer turns into words is activity too; sound it gives no words for is not.
          this.channel.conversationActivity?.();
        }
        if (event.kind !== 'FINAL' || event.speech.text.trim() === '') continue;
        this.finals.push(event.speech);
        this.attend(event.speech);
      }
    } catch {
      this.failRecognition(lease.generation);
      return;
    }
    // ISR-01 G2 Closure §5: a stream that ended by itself while this connection still used it has failed.
    if (!lease.disposed && !this.closed) this.failRecognition(lease.generation);
  }

  /** INTEL-LIVE-01 CP1: one FINAL segment as evidence, on the call clock (held while a reply plays: see heldEvidence). */
  private attend(speech: RecognizedSpeech): void {
    if (!this.attention) return;
    const startMs = this.captureOf(speech.startMs);
    const endMs = this.captureOf(speech.endMs);
    const playing = this.playingFromMs();
    if (playing !== null && endMs > playing) {
      this.heldEvidence.push({ text: speech.text, startMs, endMs });
      return;
    }
    if (!this.isEcho(endMs)) this.attention.evidence('USER', speech.text, startMs, endMs);
  }

  /** The turn's own echo rule (takeUtterance): a segment ending in a barged reply's (start, onset] was the reply's echo. */
  private isEcho(endMs: number): boolean {
    for (const reply of this.replies.values()) {
      const w = reply instanceof CallReply ? reply.bargedPlayback : null;
      if (w && endMs > w.startMs && endMs <= w.onsetMs) return true;
    }
    return false;
  }

  /** Where a reply still playing (not closed, not stopped) began on the call clock; null when none is. */
  private playingFromMs(): number | null {
    for (const reply of this.replies.values()) if (reply instanceof CallReply && reply.playingFromMs !== null) return reply.playingFromMs;
    return null;
  }

  /** Releases the held segments once no reply plays, by the turn's own echo rule (takeUtterance). */
  private releaseHeldEvidence(): void {
    if (!this.attention || this.heldEvidence.length === 0 || this.playingFromMs() !== null) return;
    const held = this.heldEvidence;
    this.heldEvidence = [];
    for (const h of held) if (!this.isEcho(h.endMs)) this.attention.evidence('USER', h.text, h.startMs, h.endMs);
  }

  /**
   * ISR-01 G2 Closure §5: the recognizer of `generation` failed (its stream broke or ended, a send or a finalize was
   * refused, it could not be opened). A failure of a past generation is late and set aside; of the current one, only the
   * first counts (single flight). The failed session is closed and disposed at once (its ledger row settled) before any
   * other opens; the recovery opens the next after its backoff, or ends the call when none is left.
   */
  private failRecognition(generation: number, outcome: 'provider_failure' | 'refused_expected' = 'provider_failure'): void {
    if (this.closed || this.recognitionLost) return;
    if (!this.current(generation)) {
      this.deps.signal('recognition_recovery', 'late_event_ignored');
      return;
    }
    if (!this.claimFailure()) return;
    if (this.lease) this.dispose(this.lease);
    this.deps.signal('recognition', outcome);
    this.recover();
  }

  /** ISR-01 G2 Closure §5: the generation (epoch) check: whether a recognizer event belongs to the current lease. */
  private current(generation: number): boolean {
    return generation === this.generation;
  }

  /** ISR-01 G2 Closure §5: the single-flight guard: the first failure of the current lease claims its recovery. */
  private claimFailure(): boolean {
    if (this.recognitionFailed) return false;
    this.recognitionFailed = true;
    return true;
  }

  /** Closes a failed lease for good: no result of it is used, its session and opening are aborted, its row is settled. */
  private dispose(lease: RecognizerLease): void {
    lease.disposed = true;
    if (lease.watch) clearTimeout(lease.watch);
    lease.watch = null;
    lease.abort.abort();
    lease.session?.abort();
    void this.settleLease(lease, measuredUsage(lease), 'FAILED');
  }

  /**
   * ISR-01 G2 Closure §5: the next step of the recovery (RECOGNIZER_RECOVERY). A failure with no recovery under way begins
   * one (at most `maxRecoveriesPerConnection` on a connection); each failure inside it waits its backoff and opens the
   * next recognizer, until `maxAttempts` or the deadline: then the recognizer is lost and the call is ended.
   */
  private recover(): void {
    const policy = this.deps.recovery;
    let episode = this.recovery;
    if (episode === null) {
      if (this.recoveries >= policy.maxRecoveriesPerConnection) return this.loseRecognition();
      this.recoveries += 1;
      episode = { startedAt: Date.now(), attempts: 0, timer: null };
      this.recovery = episode;
      this.deps.signal('recognition_recovery', 'started');
    }
    const delay = nextRecoveryDelay(policy, episode.attempts, Date.now() - episode.startedAt);
    if (delay === null) return this.loseRecognition();
    episode.attempts += 1;
    this.deps.signal('recognition_recovery', 'attempt');
    const current = episode;
    episode.timer = setTimeout(() => {
      current.timer = null;
      if (this.closed || this.recovery !== current) return;
      void this.openRecognition();
    }, delay);
  }

  /**
   * ISR-01 G2 Closure §5: a lease's one bound, `stableMs`: an opening that has produced no session by then has failed; a
   * reopened session that stayed healthy that long is recovered. A first session outside a recovery needs only the first.
   */
  private watch(lease: RecognizerLease): void {
    if (lease.watch) clearTimeout(lease.watch);
    lease.watch = null;
    if (lease.session !== null && !this.recovering) return;
    lease.watch = setTimeout(() => {
      lease.watch = null;
      if (lease.disposed || this.closed || !this.current(lease.generation)) return;
      if (lease.session === null) this.failRecognition(lease.generation);
      else this.confirmRecovered(lease);
    }, this.deps.recovery.stableMs);
  }

  /** ISR-01 G2 Closure §5: the reopened recognizer gave a result or stayed healthy: the recovery is over. */
  private confirmRecovered(lease: RecognizerLease): void {
    const episode = this.recovery;
    if (episode === null || lease.disposed || lease.session === null || !this.current(lease.generation)) return;
    if (lease.watch) clearTimeout(lease.watch);
    lease.watch = null;
    if (episode.timer) clearTimeout(episode.timer);
    this.recovery = null;
    this.deps.signal('recognition_recovery', 'recovered');
  }

  /**
   * ISR-01 G2 Closure §5: no recognizer could be recovered. ANDEEL must not go on unable to understand the person (the
   * VAD is never a permanent substitute): the connection is asked to end the call through its server end.
   */
  private loseRecognition(): void {
    if (this.recognitionLost) return;
    this.recognitionLost = true;
    if (this.recovery?.timer) clearTimeout(this.recovery.timer);
    this.recovery = null;
    this.pending = [];
    this.wakeSessionWaiters();
    this.deps.signal('recognition_recovery', 'exhausted');
    this.channel.recognitionLost?.();
  }

  /** The next recognizer session (or the recovery's end, or the close): a final asked in the reopen gap waits for it. */
  private nextSession(): Promise<void> {
    return new Promise<void>((resolve) => this.sessionWaiters.push(resolve));
  }

  private wakeSessionWaiters(): void {
    const waiters = this.sessionWaiters;
    this.sessionWaiters = [];
    for (const wake of waiters) wake();
  }

  /** ForceEndOfUtterance (500 ms of silence); the final is accepted on its answer or its own 1000 ms timeout. */
  private forceEnd(): void {
    if (this.recognitionLost) return;
    const lease = this.lease;
    if (lease?.session && !this.recognitionFailed) {
      this.finalAccepted = this.finalizeOn(lease);
      return;
    }
    // ISR-01 G2 Closure §5: in a recovery's reopen gap the final is asked of the next recognizer, once the audio buffered
    // for it (this utterance's) was replayed into it; the recovery's own bounds bound the wait.
    if (!this.recovering) return;
    this.finalAccepted = this.nextSession().then(() => {
      const next = this.lease;
      return next?.session && !this.recognitionFailed && !this.recognitionLost ? this.finalizeOn(next) : undefined;
    });
  }

  private finalizeOn(lease: RecognizerLease): Promise<void> {
    const session = lease.session!;
    // A reopened session is asked only after the replayed audio was handed to it (never ahead of it).
    const asked = this.recovering ? lease.sending.then(() => session.finalize()) : session.finalize();
    return asked.then(
      (answer) => {
        this.deps.observe({ kind: 'FINAL_ACCEPTED', answered: answer === 'ANSWERED', at: Date.now() });
        if (answer === 'ANSWERED') this.confirmRecovered(lease);
      },
      () => this.failRecognition(lease.generation),
    ).then(() => new Promise<void>((resolve) => setImmediate(resolve)));
  }

  // ------------------------------------------------------------------ the turn
  private async commitTurn(): Promise<void> {
    await this.finalAccepted;
    // The person spoke again while the final was awaited: the same turn goes on; a later silence commits it.
    if (this.closed || this.draining || this.endpointer.state !== 'PENDING_COMMIT') return;
    this.takeUtterance();
    await this.flush();
  }

  /**
   * The utterance the endpointer holds, as a turn waiting for its commit (none for noise or nothing recognized). S8B-05
   * CP4 (§5.2 step 5): FINAL words that end before a barge-in's onset, while the reply it stopped was playing, are the
   * reply's residual echo, never the person's: they are left out, and the turn starts at the onset.
   */
  private takeUtterance(span?: { readonly turnStart: number; readonly speechEnd: number } | null): void {
    // Task 11 (reply #12): held words carry their own span (the endpointer opened none); null = no words at all.
    let turnStart = span === undefined ? this.endpointer.turnStart : span?.turnStart ?? null;
    const speechEnd = span === undefined ? this.endpointer.speechEnd : span?.speechEnd ?? 0;
    const words = this.finals;
    this.finals = [];
    this.takenAtMs = this.uplinkMs;
    this.endpointer.reset();
    this.releaseHeldEvidence();
    const windows = [...this.replies.values()].flatMap((r) => (r instanceof CallReply && r.bargedPlayback ? [r.bargedPlayback] : []));
    const kept = windows.length === 0 ? words : words.filter((word) => {
      const endMs = this.captureOf(word.endMs);
      return !windows.some((w) => endMs > w.startMs && endMs <= w.onsetMs);
    });
    if (kept.length < words.length) {
      this.deps.observe({ kind: 'ECHO_EXCLUDED', words: words.length - kept.length, at: Date.now() });
      this.deps.signal('echo', 'excluded');
    }
    for (const w of windows) if (turnStart !== null && turnStart >= w.startMs && turnStart < w.onsetMs && w.onsetMs < speechEnd) turnStart = w.onsetMs;
    const content = kept.map((w) => w.text.trim()).filter((t) => t !== '').join(' ');
    if (content === '' || turnStart === null) {
      // Noise, or nothing recognized: no turn. A turn waiting at the head of the backlog goes on alone.
      this.deps.signal('commit', 'no_speech');
      // Task 10: the sound that cut ANDEEL's reply ended and was not a turn: the reply plays on (unless a turn waits).
      if (this.backlog.length === 0) this.resumeProvisional('no_turn');
      return;
    }
    // Task 10: a short numeral-only recognition over ANDEEL's reply that the reply can outlive is not a turn.
    if (this.backlog.length === 0 && this.falseNumeric(content, kept, turnStart, speechEnd)) return;
    // A spoken turn still waiting at the end of the backlog and the words said since are ONE turn, in order (as speech
    // resumed before a commit is, D-A1); after a typed turn they are a turn of their own.
    const last = this.backlog[this.backlog.length - 1];
    if (last?.kind === 'SPEECH') {
      this.backlog[this.backlog.length - 1] = { kind: 'SPEECH', turn: { words: [...last.turn.words, ...kept], turnStart: last.turn.turnStart, speechEnd } };
    } else {
      this.backlog.push({ kind: 'SPEECH', turn: { words: kept, turnStart, speechEnd } });
    }
  }

  /** Commits the backlog in order until it is empty or its head must wait (S3: held; or the person is speaking again). */
  private async flush(): Promise<void> {
    while (!this.closed && this.backlog.length > 0) {
      const head = this.backlog[0]!;
      // A spoken turn is not committed over the person: it stays, and joins the words said now at their commit (D-A1).
      if (head.kind === 'SPEECH' && this.endpointer.state !== 'IDLE') return;
      const outcome = head.kind === 'SPEECH' ? await this.commitSpoken(head.turn) : await this.commitText(head);
      if (outcome === 'HELD') {
        this.hold(head);
        return;
      }
      this.backlog.shift();
      this.heldAttempts = 0;
    }
    this.releaseWithheldReply();
  }

  /**
   * RECOVERY-01 Task 11: whether the person is speaking, so a reply must not START now. A turn of theirs waiting for its
   * commit always is. An utterance the endpointer holds (sound above its threshold) is only on evidence (the acceptance
   * correction: sound alone held replies for noise until the next turn):
   *   - the recognizer gave words during it, and not longer ago than WITHHOLD_EVIDENCE.wordsFreshMs; or
   *   - it is young (under WITHHOLD_EVIDENCE.unconfirmedMs, about the recognizer's measured first-words p95) and dense: at
   *     least `denseShare` of it, from its start, loud enough to be speech.
   * Anything else (scattered noise, an echo tail, a sound no words followed in time) is not speech for a reply's start.
   * FINAL words that arrived outside an utterance are not speech in progress either: nothing would ever end them.
   */
  private personSpeaking(): boolean {
    if (this.backlog.length > 0) return true;
    if (this.endpointer.state === 'IDLE') return false;
    // ISR-01 G2 Closure §5: while the recognizer is being recovered no words can confirm speech: the VAD stands in for
    // them (a sound it hears as speech now may be the person, unheard), only until the recognizer is back.
    if (this.recovering && this.endpointer.state === 'SPEAKING') return true;
    const start = this.endpointer.turnStart;
    if (start === null) return false;
    const now = this.uplinkMs;
    if (this.wordsAtMs !== null && this.wordsAtMs >= start && now - this.wordsAtMs <= WITHHOLD_EVIDENCE.wordsFreshMs) return true;
    const span = Math.max(now - start, AUDIO_PACKET_MS);
    return span <= WITHHOLD_EVIDENCE.unconfirmedMs && this.endpointer.speechMs >= span * WITHHOLD_EVIDENCE.denseShare;
  }

  /**
   * RECOVERY-01 Task 11: the person's speech ended and no turn of theirs waits (it was noise, nothing recognized, or its
   * commit did not happen), so the open reply whose start was withheld for it, if it still is, starts from its beginning.
   * Had their speech become a turn, its commit already closed that reply (N1). Runs after every utterance taken (`flush`).
   */
  private releaseWithheldReply(): void {
    if (this.closed || this.draining || this.personSpeaking()) return;
    if (this.reply instanceof CallReply) this.reply.releaseWithheld();
  }

  /**
   * S3: the previous exchange's Safety cannot be recovered now (its context unreadable). The turn is kept whole, neither
   * committed nor announced, and retried (250 ms doubling to 4 s) until the recovery succeeds or the call goes.
   */
  private hold(head: PendingTurn): void {
    if (this.heldRetry || this.closed || this.draining) return;
    this.deps.observe({ kind: 'COMMIT_HELD', attempt: this.heldAttempts, finals: head.kind === 'SPEECH' ? head.turn.words.length : 0, at: Date.now() });
    this.deps.signal('commit', 'held_safety_unsettled');
    const delay = Math.min(HELD_RETRY_MAX_MS, HELD_RETRY_FIRST_MS * 2 ** this.heldAttempts);
    this.heldAttempts += 1;
    this.heldRetry = setTimeout(() => {
      this.heldRetry = null;
      void this.chain(() => this.flush());
    }, delay);
  }

  /**
   * N1 closes the open exchange with its stored Safety: give the previous turn's generation a bounded moment to store it,
   * then S3 recomputes it (the same gate over the same reader). Never closed without it, never a default. S8B-05 CP4 (P5):
   * before this connection's first commit, the exchange an older connection left open is settled the same way.
   */
  private async previousReady(): Promise<boolean> {
    const previous = this.reply;
    if (!previous) return this.inheritedSettled();
    if (previous.closed) return true;
    let wait: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([previous.safetySettled, new Promise((resolve) => { wait = setTimeout(resolve, SAFETY_WAIT_MS); })]);
    clearTimeout(wait);
    if (!(await previous.settleSafety())) return false;
    await this.channel.settleAndeelTrack();
    return true;
  }

  private inheritedSettled(): Promise<boolean> {
    this.inherited ??= this.settleInherited().then((settled) => {
      if (!settled) this.inherited = null;
      return settled;
    });
    return this.inherited;
  }

  private async settleInherited(): Promise<boolean> {
    const channel = this.channel;
    const open = await this.deps.store.readOpenExchange({ userId: channel.userId, callId: channel.callId, epoch: channel.epoch }).catch(() => null);
    if (!open) return false;
    if (open.outcome !== 'OPEN' || open.safety !== null || open.callTurnIndex === null || !open.userTurnId || open.content === null) return true;
    const conversation = this.deps.conversation();
    if (!conversation) return false;
    const callTurnIndex = open.callTurnIndex;
    try {
      await conversation.settleSafety({
        userId: channel.userId, sessionId: channel.sessionId, callId: channel.callId, callTurnIndex, userTurnId: open.userTurnId, content: open.content,
        accessToken: channel.accessToken(), storeSafety: (disposition) => this.storeSafety(callTurnIndex, disposition),
      });
      this.deps.signal('resume', 'inherited_safety_settled');
      return true;
    } catch {
      return false;
    }
  }

  private async storeSafety(callTurnIndex: number, disposition: 'ALLOW' | 'GUIDED' | 'BLOCK'): Promise<void> {
    const channel = this.channel;
    const stored = await this.deps.store.storeSafety({ userId: channel.userId, callId: channel.callId, callTurnIndex, disposition });
    if (stored !== 'STORED' && stored !== 'SAME') throw new Error('CALL_SAFETY_NOT_STORED');
  }

  private async commitSpoken(turn: SpokenTurn): Promise<'DONE' | 'HELD'> {
    const { words, turnStart, speechEnd } = turn;
    const content = words.map((w) => w.text.trim()).filter((t) => t !== '').join(' ');
    const band = words.reduce<RecognizedSpeech['band']>((worst, w) => (BAND_ORDER[w.band] < BAND_ORDER[worst] ? w.band : worst), 'HIGH');
    await this.confirmProvisional('turn');
    if (!(await this.previousReady())) return this.closed ? 'DONE' : 'HELD';
    if (this.closed) return 'DONE';
    const userEnd = await this.channel.settleUserTrack();
    if (userEnd === null || this.closed) return 'DONE';
    const anchorStartMs = floor20(turnStart);
    const anchorEndMs = Math.min(ceil20(speechEnd), userEnd);
    if (anchorEndMs <= anchorStartMs) {
      this.deps.signal('commit', 'integrity_failure');
      return 'DONE';
    }
    const result = await this.deps.store.commit({
      userId: this.channel.userId, callId: this.channel.callId, epoch: this.channel.epoch, turnId: randomUUID(), commitId: randomUUID(), channel: 'SPEECH',
      content, band, anchorStartMs, anchorEndMs, terms: callRetrievalTerms(content), closeAssistantTurnId: randomUUID(), closeEventId: randomUUID(),
    }).catch(() => null);
    if (!this.committed(result, null)) return 'DONE';
    if (result!.outcome !== 'COMMITTED') return 'DONE';
    // A turn the connection drains as it goes is committed, never answered (no one would hear it): its Safety is stored so
    // the next commit can close its exchange (N1), on this call's next connection.
    if (this.draining) {
      this.recordHearing(result!.turnId!, content, words);
      await this.settleUnanswered(result!.callTurnIndex!, result!.turnId!, content);
    } else {
      this.answer(result!.callTurnIndex!, result!.turnId!, content, this.heardUnsurely(content, words));
      this.recordHearing(result!.turnId!, content, words);
    }
    return 'DONE';
  }

  /**
   * ISR-01 WP1.4 (0239) — the committed turn's hearing map: where each FINAL word lies in the committed content, with the
   * provider's confidence (numbers and offsets only), so each unit later cut from this turn gets its own hearing confidence.
   * A pure bookkeeping addition OFF the turn's path: scheduled after the reply has started, never awaited, never a failure
   * of the call, and it changes no order, permit, timer or reply. A FINAL without its words (a recognizer that reports
   * none) records nothing: the turn's units then carry the turn's band alone, as before. Nothing is logged.
   */
  private recordHearing(turnId: string, content: string, finals: readonly RecognizedSpeech[]): void {
    const record = this.deps.store.recordHeardWords;
    if (!record) return;
    const userId = this.channel.userId;
    const thresholdHigh = this.deps.hearingThresholdHigh;
    setImmediate(() => {
      try {
        const pieces = finals.map((final) => ({ text: final.text, words: (final as RecognizedSpeech & { words?: readonly RecognizedWord[] }).words }));
        const built = buildHeardWordMap(content, pieces, thresholdHigh);
        if (built.kind !== 'MAP') return;
        record.call(this.deps.store, { userId, turnId, map: built.map }).catch(() => undefined);
      } catch {
        // Bookkeeping only.
      }
    });
  }

  /** ISR-01 Stage 5 (0302): the words of the turn the recognizer was unsure of, told to the reply; none when it reports no words. */
  private heardUnsurely(content: string, finals: readonly RecognizedSpeech[]): readonly string[] {
    const pieces = finals.map((final) => ({ text: final.text, words: (final as RecognizedSpeech & { words?: readonly RecognizedWord[] }).words }));
    const built = buildHeardWordMap(content, pieces, this.deps.hearingThresholdHigh);
    return built.kind === 'MAP' ? wordsHeardUnsurely(content, built.map) : [];
  }

  /** D-05-07 / P4: the message typed during the call is its next turn, committed once by its clientTurnId and answered in text. */
  private async commitText(item: Extract<PendingTurn, { kind: 'TEXT' }>): Promise<'DONE' | 'HELD'> {
    await this.confirmProvisional('text');
    if (!(await this.previousReady())) {
      if (!this.closed) return 'HELD';
      item.done({ kind: 'REFUSED', reason: 'UNAVAILABLE' });
      return 'DONE';
    }
    const result = await this.deps.store.commit({
      userId: this.channel.userId, callId: this.channel.callId, epoch: this.channel.epoch, turnId: randomUUID(), commitId: item.clientTurnId,
      channel: 'TEXT', content: item.text, band: null, anchorStartMs: null, anchorEndMs: null, terms: callRetrievalTerms(item.text),
      closeAssistantTurnId: randomUUID(), closeEventId: randomUUID(),
    }).catch(() => null);
    if (!this.committed(result, item.clientTurnId)) {
      item.done({ kind: 'REFUSED', reason: REFUSAL_OF_COMMIT[result?.outcome ?? ''] ?? 'UNAVAILABLE' });
      return 'DONE';
    }
    item.done({ kind: 'COMMITTED' });
    // A text reply is the conversation's: it is generated and closed whatever becomes of this connection (a resend of the
    // same message answers ALREADY_COMMITTED from its commit and generates nothing twice).
    if (result!.outcome === 'COMMITTED') this.answerText(result!.callTurnIndex!, result!.turnId!, item.text);
    return 'DONE';
  }

  /** The commit's answer: on success the phone gets TURN_COMMITTED, and REPLY_END for the exchange it closed (N1). */
  private committed(result: CommitResult | null, clientTurnId: string | null): boolean {
    if (!result || (result.outcome !== 'COMMITTED' && result.outcome !== 'ALREADY_COMMITTED') || result.callTurnIndex === null || !result.turnId) {
      this.deps.observe({ kind: 'COMMIT_REFUSED', outcome: result?.outcome ?? 'UNAVAILABLE', at: Date.now() });
      this.deps.signal('commit', result ? 'refused_expected' : 'transport_failure');
      return false;
    }
    if (result.closed) {
      const closedReply = this.replies.get(result.closed.callTurnIndex);
      if (closedReply instanceof CallReply && !closedReply.closed) {
        const { bargedIn, audioSent, heardMs, withheld } = closedReply.hearing;
        // Task 11: a reply whose start was withheld for the person's speech is not a reply that came too late or was lost
        // (a barge-in the phone reported keeps its own cause, as before).
        if (heardMs === 0) this.unheard(result.closed.callTurnIndex, bargedIn ? 'person_continued' : withheld ? 'withheld_person_speaking' : audioSent ? 'next_turn_before_heard' : 'next_turn_before_audio');
      }
      this.forgetBargeInFollow(result.closed.callTurnIndex);
      closedReply?.closedBy(result.closed.deliveryState);
    }
    this.deps.observe({ kind: 'COMMITTED', callTurnIndex: result.callTurnIndex, at: Date.now(), closed: result.closed?.deliveryState ?? null });
    this.attention?.turnCommitted();
    this.deps.signal('commit', 'success');
    this.channel.send({ type: 'TURN_COMMITTED', callTurnIndex: result.callTurnIndex, role: 'USER', turnId: result.turnId, clientTurnId });
    return true;
  }

  /**
   * RECOVERY-01 Task 10 — the recurring false numeric transcription. The recognizer has written a brief voiced sound made
   * while ANDEEL spoke as a numeral ("0.", band HIGH), which then stood as the person's turn and ended the reply. This
   * weighs three things TOGETHER, and only inside the reversible interruption:
   *   1. the utterance's whole transcript is a bare numeral;
   *   2. its speech lasted under FALSE_NUMERIC_MAX_SPEECH_MS (measured on the recorded incidents);
   *   3. it was made over a reply of ANDEEL's that can go on: the reply held for this onset (it resumes, from what was
   *      heard, with the audio already produced), or a reply still playing that the phone never cut.
   * Anything else is the person's turn exactly as before: a numeral said while ANDEEL is silent (an answer), a longer one,
   * one with any other word, one after a turn already waiting, one over a reply that cannot be taken up again (an older
   * phone: dropping it there would leave silence). Speech that follows is a new utterance and interrupts as always. The
   * recognition is never discarded unseen: it is observed whole, and counted, whatever the outcome. True = not a turn.
   */
  private falseNumeric(content: string, words: readonly RecognizedSpeech[], turnStart: number, speechEnd: number): boolean {
    const speechMs = speechEnd - turnStart;
    if (speechMs >= FALSE_NUMERIC_MAX_SPEECH_MS || !NUMERAL_ONLY.test(content) || this.closed || this.draining) return false;
    const band = words.reduce<RecognizedSpeech['band']>((worst, w) => (BAND_ORDER[w.band] < BAND_ORDER[worst] ? w.band : worst), 'HIGH');
    const held = this.provisional;
    const playing = held ? null : [...this.replies.entries()].find(([, r]) => r instanceof CallReply && r.playingFromMs !== null && r.playingFromMs <= turnStart) ?? null;
    let outcome: FalseNumericOutcome = 'kept_turn';
    if (held && this.resumeProvisional('false_numeric')) outcome = 'resumed';
    else if (playing) outcome = 'reply_continued';
    this.deps.observe({ kind: 'FALSE_NUMERIC', outcome, callTurnIndex: held?.callTurnIndex ?? playing?.[0] ?? null, text: content, band, startMs: turnStart, speechMs, at: Date.now() });
    this.deps.signal('false_numeric', outcome);
    return outcome !== 'kept_turn';
  }

  /**
   * Task 10 (reversible interruption): no turn followed the onset, so the held reply plays on from what was heard. When it
   * cannot (the reply stopped meanwhile, or the phone cannot resume), the interruption is made final, as it always was.
   */
  private resumeProvisional(cause: 'no_turn' | 'no_speech' | 'no_words' | 'muted' | 'false_numeric'): boolean {
    const held = this.provisional;
    if (!held || this.closed || this.draining) return false;
    if (held.reply.resume()) {
      this.provisional = null;
      this.forgetBargeInFollow(held.callTurnIndex);
      this.deps.observe({ kind: 'INTERRUPTION', callTurnIndex: held.callTurnIndex, phase: 'RESUMED', cause, at: Date.now() });
      this.deps.signal('interruption', `resumed_${cause}`);
      return true;
    }
    // A numeral that cannot resume the reply is the person's turn: its commit confirms the interruption.
    if (cause !== 'false_numeric') void this.confirmProvisional('cannot_resume');
    return false;
  }

  /**
   * Task 10 (reversible interruption): the interruption is real (the person's turn, a typed message, the call going) or
   * cannot be undone. The reply stops for good exactly as a barge-in always stopped it, and the onset is recorded.
   */
  private async confirmProvisional(cause: Exclude<InterruptionCause, 'no_turn' | 'no_speech' | 'no_words' | 'muted' | 'false_numeric'>): Promise<void> {
    const held = this.provisional;
    if (!held) return;
    this.provisional = null;
    held.reply.interrupt(held.onsetMs);
    this.releaseHeldEvidence();
    this.deps.observe({ kind: 'INTERRUPTION', callTurnIndex: held.callTurnIndex, phase: 'CONFIRMED', cause, at: Date.now() });
    this.deps.signal('interruption', `confirmed_${cause}`);
    await this.recordBargeIn(held.callTurnIndex, held.onsetMs);
  }

  private async recordBargeIn(callTurnIndex: number, captureMs: number): Promise<'APPLIED' | 'IGNORED'> {
    const channel = this.channel;
    const result = await this.deps.store.recordBargeIn({ userId: channel.userId, callId: channel.callId, epoch: channel.epoch, callTurnIndex, captureMs }).catch(() => null);
    this.deps.observe({ kind: 'BARGE_IN', callTurnIndex, outcome: result?.outcome ?? 'UNAVAILABLE', at: Date.now() });
    if (!result) {
      this.deps.signal('barge_in', 'transport_failure');
      return 'IGNORED';
    }
    if (result.outcome === 'CLOSED') this.deps.observe({ kind: 'LATE', callTurnIndex, what: 'BARGE_IN' });
    this.deps.signal('barge_in', result.outcome === 'RECORDED' || result.outcome === 'ALREADY_RECORDED' ? 'success' : 'refused_expected');
    return result.outcome === 'RECORDED' || result.outcome === 'ALREADY_RECORDED' ? 'APPLIED' : 'IGNORED';
  }

  private unheard(callTurnIndex: number, cause: ReplyUnheardCause): void {
    this.deps.observe({ kind: 'REPLY_UNHEARD', callTurnIndex, cause, at: Date.now() });
    this.deps.signal('reply_unheard', cause);
  }

  private forgetBargeInFollow(callTurnIndex: number): void {
    const timer = this.bargeInFollow.get(callTurnIndex);
    if (timer) clearTimeout(timer);
    this.bargeInFollow.delete(callTurnIndex);
  }

  /**
   * Task 10 (QRE-02): a barge-in the server applied is watched once. When, BARGE_IN_FOLLOW_MS later, the person is not
   * speaking, nothing recognized waits for its commit and the reply is still the open one, no turn followed the cut.
   */
  private watchBargeInFollow(callTurnIndex: number, reply: CallReply): void {
    if (this.bargeInFollow.has(callTurnIndex)) return;
    const timer = setTimeout(() => {
      this.bargeInFollow.delete(callTurnIndex);
      if (this.closed || this.draining || reply.closed || this.reply !== reply || reply.playingFromMs !== null) return;
      if (this.endpointer.state !== 'IDLE' || this.finals.length > 0 || this.backlog.length > 0) return;
      this.unheard(callTurnIndex, 'barge_in_no_turn');
    }, BARGE_IN_FOLLOW_MS);
    timer.unref?.();
    this.bargeInFollow.set(callTurnIndex, timer);
  }

  private async settleUnanswered(callTurnIndex: number, userTurnId: string, content: string): Promise<void> {
    const conversation = this.deps.conversation();
    const channel = this.channel;
    await conversation?.settleSafety({
      userId: channel.userId, sessionId: channel.sessionId, callId: channel.callId, callTurnIndex, userTurnId, content, accessToken: channel.accessToken(),
      storeSafety: (disposition) => this.storeSafety(callTurnIndex, disposition),
    }).catch(() => this.deps.signal('drain', 'safety_unsettled'));
  }

  /** The REALTIME reply of one committed turn: Safety stored first, then generation released into the reply's audio. */
  private answer(callTurnIndex: number, userTurnId: string, content: string, heardUnsurely: readonly string[] = []): void {
    const conversation = this.deps.conversation();
    const channel = this.channel;
    const reply = new CallReply({
      store: this.deps.store, route: this.deps.route, channel, signal: this.deps.signal, now: Date.now,
      observe: (event) => {
        this.deps.observe(event);
        if (event.kind === 'REPLY_END') this.releaseHeldEvidence();
      },
      // INTEL-LIVE-01 CP1: a whole piece of ANDEEL's speech, once the phone confirmed it heard it, is evidence.
      heard: (text, clockStartMs, clockEndMs) => this.attention?.evidence('QANDEEL', text, clockStartMs, clockEndMs),
      // RECOVERY-01 Task 11: the reply's start waits while the person is speaking (asked only before its first packet).
      personSpeaking: () => this.personSpeaking(),
      // S3: the generation failed or stopped before storing the turn's Safety: the conversation recomputes and stores it.
      ensureSafety: () => {
        const bound = this.deps.conversation();
        if (!bound) return Promise.reject(new Error('LIVE_CALL_CONVERSATION_UNBOUND'));
        return bound.settleSafety({
          userId: channel.userId, sessionId: channel.sessionId, callId: channel.callId, callTurnIndex, userTurnId, content,
          accessToken: channel.accessToken(), storeSafety,
        });
      },
      // CTKL-01 (QAN-BL-VOICE-10): the line for why, only while the person is quiet (not speaking, nothing said waiting for
      // its commit): a person already speaking again is answered by their next turn, never talked over.
      failureLine: (cause) => {
        if (this.endpointer.state !== 'IDLE' || this.backlog.length > 0 || this.finals.length > 0) {
          this.deps.signal('failure_line', 'person_speaking');
          return null;
        }
        return failureLineFor(this.deps.failureLine, cause, content);
      },
    }, callTurnIndex);
    const storeSafety = async (disposition: 'ALLOW' | 'GUIDED' | 'BLOCK'): Promise<void> => {
      await this.storeSafety(callTurnIndex, disposition);
      reply.safetyStored();
    };
    this.reply = reply;
    this.replies.set(callTurnIndex, reply);
    if (!conversation) {
      reply.generationEnded('FAILED', 'UNAVAILABLE');
      return;
    }
    void conversation.reply({
      userId: channel.userId, sessionId: channel.sessionId, callId: channel.callId, callTurnIndex, userTurnId, content,
      ...(channel.timeZone !== undefined ? { timeZone: channel.timeZone } : {}), ...(heardUnsurely.length > 0 ? { heardUnsurely } : {}),
      accessToken: channel.accessToken(), signal: reply.signal, storeSafety,
      release: (piece, speech) => reply.release(piece, speech),
    }).then(
      (outcome) => {
        this.deps.observe({ kind: 'REPLY_OUTCOME', callTurnIndex, outcome, at: Date.now() });
        reply.generationEnded(outcome.kind, outcome.failure);
      },
      () => reply.generationEnded('FAILED', 'UNKNOWN'),
    );
  }

  /** D-05-07: the reply to a message typed during the call, in text (the same Safety, context and REALTIME generation). */
  private answerText(callTurnIndex: number, userTurnId: string, content: string): void {
    const conversation = this.deps.conversation();
    const channel = this.channel;
    const reply: CallTextReply = new CallTextReply({
      store: this.deps.store, channel, signal: this.deps.signal, observe: this.deps.observe,
      ensureSafety: () => {
        const bound = this.deps.conversation();
        if (!bound) return Promise.reject(new Error('LIVE_CALL_CONVERSATION_UNBOUND'));
        return bound.settleSafety({
          userId: channel.userId, sessionId: channel.sessionId, callId: channel.callId, callTurnIndex, userTurnId, content,
          accessToken: channel.accessToken(), storeSafety,
        });
      },
    }, callTurnIndex);
    const storeSafety = async (disposition: 'ALLOW' | 'GUIDED' | 'BLOCK'): Promise<void> => {
      await this.storeSafety(callTurnIndex, disposition);
      reply.safetyStored();
    };
    this.reply = reply;
    this.replies.set(callTurnIndex, reply);
    if (!conversation) {
      void reply.generationEnded('FAILED');
      return;
    }
    void conversation.reply({
      userId: channel.userId, sessionId: channel.sessionId, callId: channel.callId, callTurnIndex, userTurnId, content, channel: 'TEXT',
      ...(channel.timeZone !== undefined ? { timeZone: channel.timeZone } : {}),
      accessToken: channel.accessToken(), signal: reply.signal, storeSafety, release: (piece) => reply.release(piece),
    }).then(
      (outcome) => {
        this.deps.observe({ kind: 'REPLY_OUTCOME', callTurnIndex, outcome, at: Date.now() });
        return reply.generationEnded(outcome.kind);
      },
      () => reply.generationEnded('FAILED'),
    );
  }

  /**
   * ISR-01 DEC-02 (the compatibility note's definition of silence): whether anybody is active in the conversation now, for
   * the connection's conversational-silence clock. A reading only: no state, queue, permit or timing of the turn changes.
   * ACTIVE when there is
   *   - a technical delay: the recognizer still opening (its uplink waits); a failed recognizer is read through the VAD
   *     (DEC-20, below), so a call is never ended for silence over the server's own fault while sound arrives;
   *   - the person: recognised words not yet in a turn, a turn waiting for its commit (a held S3 retry included), held words
   *     being decided, or an utterance that carries recognised words (FINALIZING / PENDING_COMMIT wait for its final and
   *     its commit);
   *   - QANDEEL: a reply held for an onset, or any reply being generated, awaited, sent or played (CallReply / CallTextReply).
   * Sound with no word yet, younger than the recognizer's first-words window (WITHHOLD_EVIDENCE.unconfirmedMs, its measured
   * p95), is HEARING: not activity, only no end is decided over it. Anything else is QUIET: audio that carries no
   * recognised speech (silence, or noise the recognizer gives no words for) is not activity.
   *
   * ISR-01 DEC-20 (the PO's Final Corrective Round, binding over DEC-02 where they differ):
   *   - a failed recognizer is not real silence, and it no longer holds the clock for ever (it held the call to its 60-minute
   *     maximum: nothing in the call reopens a recognizer inside a connection; only a reconnect opens a new one). The
   *     server's own VAD (the endpointer, which runs on the decoded uplink whatever the recognizer does) stands in for it:
   *     any sound it hears is ACTIVE (it may be speech nobody can hear; its onset restarts the clock, see `push`), and only
   *     the VAD's silence, with nobody else active, is QUIET. The recognizer still opening stays a technical delay (ACTIVE),
   *     bounded by its own start timeout and MAX_PENDING_RECOGNITION_MS, after which it is failed;
   *   - MUTE (`reading.muted`): no uplink arrives, so what waits only on it - an open utterance, words awaiting its commit
   *     silence, a reply held for a speech onset - is not activity (R3 WP1: it is decided at the MUTE itself, at once). ANDEEL's own activity, a turn waiting
   *     for its commit and the technical delays still are;
   *   - a reply's playing is bounded in time (CallReply.active, CALL_PLAYOUT_BOUND): a lost playout-end confirmation never
   *     holds the clock.
   *
   * ISR-01 G2 Closure §5 (the PO's Final Decisions, binding over DEC-20 where they differ): a failed recognizer is now
   * recovered inside the connection (RECOGNIZER_RECOVERY). The recovery is a technical delay, like the opening: ACTIVE,
   * muted or not, so its time never counts as silence; it is bounded by its attempts and deadline. The VAD reading above
   * is left only for a recognizer that could not be recovered, while the call it ends is being ended.
   */
  conversationState(reading: LiveCallConversationReading = {}): LiveCallConversationState {
    if (this.closed || this.draining) return 'ACTIVE';
    if ((this.lease?.session == null && !this.recognitionFailed) || this.recovering) return 'ACTIVE';
    const muted = reading.muted === true;
    if (this.backlog.length > 0 || this.heldRetry !== null || this.resolvingHeld) return 'ACTIVE';
    if (!muted && (this.finals.length > 0 || this.provisional !== null)) return 'ACTIVE';
    for (const reply of this.replies.values()) {
      if (muted && reply instanceof CallReply && reply.provisional) continue;
      if (reply.active) return 'ACTIVE';
    }
    if (muted) return 'QUIET';
    const start = this.endpointer.turnStart;
    if (this.endpointer.state !== 'IDLE' && start !== null) {
      if (this.recognitionFailed) return 'ACTIVE';
      if (this.wordsAtMs !== null && this.wordsAtMs >= start) return 'ACTIVE';
      if (this.uplinkMs - start <= WITHHOLD_EVIDENCE.unconfirmedMs) return 'HEARING';
    }
    return 'QUIET';
  }

  // ------------------------------------------------------------------ the phone's commands
  async playout(input: { readonly callTurnIndex: number; readonly chunkSeq: number; readonly playedMs: number }): Promise<PlayoutVerdict> {
    const reply = this.replies.get(input.callTurnIndex);
    if (reply) return reply.playout(input);
    // S8B-05 CP4 (P5): a confirmation resent after a resume, for a reply an older connection sent. It is applied while the
    // exchange is open (the stored clock start; the heard mark stays bounded by the ANDEEL track at the close), else
    // rejected and counted (P3); this connection never had that audio, so nothing is written to the track.
    const channel = this.channel;
    const result = await this.deps.store.confirmPlayout({
      userId: channel.userId, callId: channel.callId, epoch: channel.epoch, callTurnIndex: input.callTurnIndex, playedMs: input.playedMs, clockStartMs: null,
    }).catch(() => null);
    return result?.outcome === 'ADVANCED' ? 'APPLIED' : 'IGNORED';
  }

  /**
   * S8B-05 CP4 (P4, §5.2): the person began to speak over ANDEEL. The reply stops at once (the one AbortController: the
   * generation, every synthesis attempt, no later chunk), never finished: the next turn's commit (N1) closes it with what
   * was heard (INTERRUPTED). The onset is recorded (the first one; a BARGE_IN for a closed exchange is late, P3).
   */
  async bargeIn(input: { readonly callTurnIndex: number; readonly captureMs: number }): Promise<'APPLIED' | 'IGNORED'> {
    const reply = this.replies.get(input.callTurnIndex);
    // RECOVERY-01 Task 10 (reversible interruption): towards a phone that can resume (protocol v4), the onset only HOLDS
    // the reply. Whether it stops for good is decided by what the person's sound becomes: a turn (confirmed, at its
    // commit) or nothing (resumed). The onset is recorded in the call's authority only when it is confirmed.
    // Task 11 (reply #5): the reply's recovery line, still to be heard after the exchange closed, is held the same way.
    if (reply instanceof CallReply && reply.canHold && this.channel.canResumeReply?.() === true && !this.closed && !this.draining) {
      if (this.provisional?.reply === reply) return 'APPLIED';
      if (reply.hold(input.captureMs)) {
        this.provisional = { callTurnIndex: input.callTurnIndex, reply, onsetMs: input.captureMs };
        this.watchBargeInFollow(input.callTurnIndex, reply);
        this.deps.observe({ kind: 'INTERRUPTION', callTurnIndex: input.callTurnIndex, phase: 'PROVISIONAL', cause: null, at: Date.now() });
        this.deps.signal('interruption', 'provisional');
        if (this.muted) this.decideWithoutUplink();
        return 'APPLIED';
      }
    }
    if (reply instanceof CallReply && !reply.closed) {
      reply.interrupt(input.captureMs);
      this.watchBargeInFollow(input.callTurnIndex, reply);
    }
    this.releaseHeldEvidence();
    return this.recordBargeIn(input.callTurnIndex, input.captureMs);
  }

  /**
   * S8B-05 CP4 (D-05-07 T1, P4): a message typed during the call. ANDEEL's voice stops at once (as a barge-in without an
   * onset), the message takes its place in the call's order behind any turn still waiting, and its commit closes the open
   * exchange (N1). One commit per clientTurnId: a resend settles with the first.
   */
  textTurn(input: { readonly clientTurnId: string; readonly text: string }): Promise<TextTurnVerdict> {
    const known = this.texts.get(input.clientTurnId);
    if (known) return known;
    if (this.closed || this.draining) return Promise.resolve({ kind: 'REFUSED', reason: 'UNAVAILABLE' });
    void this.confirmProvisional('text');
    if (this.reply instanceof CallReply && !this.reply.closed) this.reply.interrupt(null);
    this.releaseHeldEvidence();
    const verdict = new Promise<TextTurnVerdict>((resolve) => {
      this.backlog.push({ kind: 'TEXT', clientTurnId: input.clientTurnId, text: input.text, done: resolve });
    });
    this.texts.set(input.clientTurnId, verdict);
    void this.chain(() => this.flush());
    return verdict;
  }

  /**
   * S8B-05 CP4: the connection is going while it still holds the call. ANDEEL stops; the utterance in progress is
   * finalized and committed with every turn still waiting (no word the person said is lost); the open exchange's Safety is
   * stored so the next connection's first commit can close it. Bounded: what does not finish in time is left (a typed turn
   * not ACKed is resent by the phone after the resume).
   */
  async drain(): Promise<void> {
    if (this.closed || this.draining) return;
    this.draining = true;
    if (this.heldRetry) clearTimeout(this.heldRetry);
    this.heldRetry = null;
    // Task 10: a reply held for an onset stops with the connection, its onset recorded (the next connection never resumes it).
    void this.confirmProvisional('closing');
    for (const reply of this.replies.values()) if (reply instanceof CallReply && !reply.closed) reply.interrupt(null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bound = new Promise<'TIMEOUT'>((resolve) => { timer = setTimeout(() => resolve('TIMEOUT'), DRAIN_MS); });
    const drained = this.chain(async () => {
      if (this.endpointer.state === 'SPEAKING') this.forceEnd();
      if (this.endpointer.state !== 'IDLE') {
        await this.finalAccepted;
        this.takeUtterance();
      }
      await this.flush();
      if (this.reply && !this.reply.closed) await this.reply.settleSafety();
      // INTEL-LIVE-01 CP1 (A1 §3 rule 4): what this connection's attention did not cover is recorded MISSED_HANDOVER under
      // its own epoch, inside the same bounded flush.
      this.releaseHeldEvidence();
      await this.attention?.handover();
    }).then(() => 'DRAINED' as const);
    const outcome = await Promise.race([drained, bound]);
    clearTimeout(timer);
    this.deps.observe({ kind: 'DRAINED', outcome, waiting: this.backlog.length, at: Date.now() });
    this.deps.signal('drain', outcome === 'DRAINED' && this.backlog.length === 0 ? 'success' : 'incomplete');
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const timer of this.bargeInFollow.values()) clearTimeout(timer);
    this.bargeInFollow.clear();
    if (this.heldRetry) clearTimeout(this.heldRetry);
    this.heldRetry = null;
    // What is still waiting goes with the connection: a typed turn is refused (the phone resends it after the resume), a
    // spoken one was never committed nor announced (its audio stays on the USER track).
    for (const pending of this.backlog) {
      if (pending.kind === 'TEXT') pending.done({ kind: 'REFUSED', reason: 'UNAVAILABLE' });
      else this.deps.signal('commit', 'held_at_close');
    }
    this.backlog = [];
    if (this.provisional) {
      this.provisional.reply.interrupt(this.provisional.onsetMs);
      this.provisional = null;
    }
    // ANDEEL's voice stops with the connection; a text reply is the conversation's and goes on to its close.
    for (const reply of this.replies.values()) if (reply instanceof CallReply) reply.interrupt(null);
    this.attention?.close();
    // ISR-01 G2 Closure §5: a recovery under way stops with the connection (the next connection opens its own recognizer,
    // with a fresh count and a fresh silence clock); nothing it would have opened is left behind.
    if (this.recovery?.timer) clearTimeout(this.recovery.timer);
    this.recovery = null;
    this.pending = [];
    this.wakeSessionWaiters();
    void this.endRecognition();
  }

  private async endRecognition(): Promise<void> {
    const lease = this.lease;
    // A lease that failed was settled when it was disposed.
    if (!lease || lease.disposed) return;
    lease.disposed = true;
    if (lease.watch) clearTimeout(lease.watch);
    lease.watch = null;
    const session = lease.session;
    if (!session) {
      // Its opening, still under way, settles its own row when it lands.
      lease.abort.abort();
      return;
    }
    await lease.sending.catch(() => undefined);
    let usage: SpeechRecognitionUsage = { completeness: 'ABSENT' };
    let failed = false;
    try {
      usage = (await session.end()).usage;
    } catch {
      failed = true;
    }
    // The gateway measured what it streamed even when the provider's session broke (D-2: the bytes it sent).
    if (usage.completeness === 'ABSENT') usage = measuredUsage(lease);
    await this.settleLease(lease, usage, failed ? 'FAILED' : 'SUCCEEDED');
  }

  /** One recognizer session's ledger row, settled once (a row never begun, or already settled, is left as it is). */
  private async settleLease(lease: RecognizerLease, usage: SpeechRecognitionUsage, outcome: 'SUCCEEDED' | 'FAILED'): Promise<void> {
    if (!lease.providerCallId) return;
    const providerCallId = lease.providerCallId;
    lease.providerCallId = null;
    const measured = usage.completeness === 'COMPLETE' && 'audioInputMs' in usage;
    await this.deps.store.settle({
      userId: this.channel.userId, providerCallId, outcome, completeness: measured ? 'COMPLETE' : 'ABSENT',
      usage: measured ? { AUDIO_INPUT_MS: usage.audioInputMs } : {},
    }).catch(() => this.deps.signal('recognition', 'transport_failure'));
  }
}

interface TextReplyDeps {
  readonly store: CallTurnStore;
  readonly channel: LiveCallTurnChannel;
  readonly signal: (op: string, outcome: string) => void;
  readonly observe: (observation: CallTurnObservation) => void;
  readonly ensureSafety: () => Promise<void>;
}

/** The longest text reply a typed exchange stores (0190's turn bound). */
const MAX_TEXT_REPLY_CHARS = 4000;

/**
 * S8B-05 CP4 (D-05-07) — the text reply of ONE typed exchange of the call. Its released pieces are its text; once the
 * generation ends, it closes its exchange through the ONE close (0192 TEXT_REPLIED: COMPLETE / WITHHELD_TAIL with the text,
 * FAILED with none), never without the stored Safety (S3 recovers it first), and the phone gets TURN_COMMITTED (ASSISTANT,
 * when there is text to read) and REPLY_END (no chunks). The next committed turn may close it first (N1): its generation
 * stops and it is INTERRUPTED with no text. Not stopped by the connection going: the reply is the conversation's.
 */
class CallTextReply implements OpenReply {
  private readonly controller = new AbortController();
  readonly signal = this.controller.signal;
  private readonly pieces: string[] = [];
  private ended = false;
  private closedState: DeliveryState | null = null;
  private resolveSafety!: () => void;
  private safetyKnown = false;
  private safetyRecovery: Promise<boolean> | null = null;
  readonly safetySettled = new Promise<void>((resolve) => {
    this.resolveSafety = resolve;
  });

  constructor(private readonly deps: TextReplyDeps, readonly callTurnIndex: number) {}

  get closed(): boolean {
    return this.closedState !== null;
  }

  /** ISR-01 DEC-02 (a reading only): the text reply is still being generated or awaited (it has no audio). */
  get active(): boolean {
    return !this.ended && this.closedState === null && !this.signal.aborted;
  }

  safetyStored(): void {
    this.safetyKnown = true;
    this.resolveSafety();
  }

  settleSafety(): Promise<boolean> {
    if (this.safetyKnown) return Promise.resolve(true);
    this.safetyRecovery ??= this.deps.ensureSafety().then(() => {
      this.safetyKnown = true;
      return true;
    }, () => false).finally(() => {
      this.safetyRecovery = null;
    });
    return this.safetyRecovery;
  }

  release(piece: string): void {
    if (this.ended || this.signal.aborted) return;
    this.pieces.push(piece);
  }

  /** A text reply has no audio: a PLAYOUT for it names a chunk the server never sent. */
  async playout(_input: { readonly callTurnIndex: number; readonly chunkSeq: number; readonly playedMs: number }): Promise<PlayoutVerdict> {
    return 'VIOLATION';
  }

  closedBy(deliveryState: DeliveryState): void {
    this.controller.abort();
    this.resolveSafety();
    this.announce(deliveryState, null);
  }

  async generationEnded(kind: 'COMPLETE' | 'WITHHELD_TAIL' | 'FAILED'): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    this.resolveSafety();
    if (this.closed) return;
    let text = '';
    let state: TextReplyState = kind;
    for (const piece of this.pieces) {
      if (text.length + piece.length > MAX_TEXT_REPLY_CHARS) {
        state = 'WITHHELD_TAIL';
        break;
      }
      text += piece;
    }
    if (kind === 'FAILED' || text.trim() === '') {
      state = 'FAILED';
      text = '';
    }
    // S3: never closed without its stored Safety (recovered here when the generation failed before storing it).
    if (!(await this.settleSafety())) {
      this.deps.signal('close', 'safety_unsettled');
      return;
    }
    const channel = this.deps.channel;
    const result = await this.deps.store.closeText({
      userId: channel.userId, callId: channel.callId, callTurnIndex: this.callTurnIndex, state, text, terms: state === 'FAILED' ? [] : callRetrievalTerms(text),
      assistantTurnId: randomUUID(), eventId: randomUUID(),
    }).catch(() => null);
    if (!result || (result.outcome !== 'CLOSED' && result.outcome !== 'ALREADY_CLOSED') || !result.deliveryState) {
      this.deps.signal('close', 'transport_failure');
      return;
    }
    this.announce(result.deliveryState, result.deliveryState === 'COMPLETE' || result.deliveryState === 'WITHHELD_TAIL' ? result.assistantTurnId : null);
  }

  private announce(deliveryState: DeliveryState, assistantTurnId: string | null): void {
    if (this.closedState) return;
    this.closedState = deliveryState;
    const channel = this.deps.channel;
    if (assistantTurnId) channel.send({ type: 'TURN_COMMITTED', callTurnIndex: this.callTurnIndex, role: 'ASSISTANT', turnId: assistantTurnId, clientTurnId: null });
    channel.send({ type: 'REPLY_END', callTurnIndex: this.callTurnIndex, chunks: 0, deliveryState });
    this.deps.observe({ kind: 'REPLY_END', callTurnIndex: this.callTurnIndex, at: Date.now(), deliveryState, chunks: 0 });
  }
}

export { CALL_ENDPOINTING };
