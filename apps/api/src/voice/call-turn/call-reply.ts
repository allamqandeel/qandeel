import { departureOf, runWithDeparture } from '../../ai-usage/provider-departure';
import type { SpokenUse } from '../../cognition/person-cache-purge';
import { randomUUID } from 'node:crypto';
import { memoryRetrievalTerms } from '../../memory/memory-retrieval-terms';
import { DOWNLINK_OPUS, OpusPacketEncoder } from '../call/codec/opus-codec';
import { AUDIO_PACKET_MS, LIVE_CALL_LIMITS } from '../call/live-call.protocol';
import type { LiveCallTurnChannel, PlayoutVerdict } from '../call/live-call-speech.port';
import type { ListenSynthesisRoute } from '../listen/listen-synthesis.route';
import { releasedSegments, REPLY_SPEECH_MAX_AUDIO_BYTES } from '../listen/reply-listen.service';
import { WAV_HEADER_BYTES } from '../listen/wav';
import { SpeechAdmissionRefused } from '../speech-admission.guard';
import { abortableDelay } from '../speech-retry.policy';
import { SpeechSynthesisFailure, type SpeechSynthesisFailureKind, type SpeechSynthesisUsage } from '../speech-synthesis.adapter';
import type { CallRecoveryCause, CallRecoveryLineId } from './call-failure-line';
import type { CallTurnStore, CloseReason, DeliveryState, GenerationEnd, ProviderSettleOutcome } from './call-turn.store';
import type { LiveCallReleasedSpeech, LiveCallReplyFailure } from './live-call-conversation.port';

/** The route's PCM: signed 16-bit little-endian mono at 24 kHz, one 20 ms Opus frame = 480 samples = 960 bytes. */
const REPLY_SAMPLE_RATE = DOWNLINK_OPUS.rate;
const FRAME_BYTES = (REPLY_SAMPLE_RATE * AUDIO_PACKET_MS * 2) / 1000;
/**
 * RECOVERY-01 Task 9.1 (QAN-BL-VOICE-10; was two attempts after 200–600 ms) — a segment's synthesis is tried again, before
 * any audio only and never after UNKNOWN (each attempt its own ledger row, 0190), while the route's backoff
 * (`speech-retry.policy.ts`: 0.5–1 s, 1–2 s, 2–4 s, at least the provider's Retry-After) still ends inside the segment's
 * budget, counted from its first attempt. The first segment's is short: the person is waiting in silence, and past it the
 * recovery line serves them better than more silence. A later segment is prepared while the one before it plays, so it
 * can wait longer. A refused admission (full queue, open breaker) reached no provider and wrote nothing: it is waited out
 * the same way. Every value is PROPOSED (a governed setting, S8B-08 tunes it from real use).
 */
export const CALL_SPEECH_RETRY = Object.freeze({ maxAttempts: 4, firstSegmentBudgetMs: 3_000, laterSegmentBudgetMs: 7_000 });
/**
 * RECOVERY-01 Task 11 (final call reliability, audio continuity): a reply packet sent more than this after its playback
 * instant (counted from the reply's first packet sent at playback pace) is a gap the person hears. 100 ms: below it, the
 * network's own jitter; a diagnostic threshold only, it changes nothing that is sent.
 */
export const DOWNLINK_LATE_MS = 100;
/** At most two segments synthesize at once (the next one is prepared while the current one plays). */
const SEGMENT_CONCURRENCY = 2;
/**
 * RECOVERY-01 Task 9.1 (closure, QAN-BL-VOICE-10 / -15: Gemini TTS answered 429 to bursts). Synthesis is paced to playback:
 * a later segment starts only while the audio produced and not yet played is at most `lookaheadMs`. The first two
 * segments are never held (the start of the reply is as fast as before). 10 s covers a later segment's whole retry budget
 * (7 s) plus a slow synthesis (p95 2.9 s on the real route), so pacing adds no gap; a long reply then asks for speech at the
 * pace it is heard instead of all at once, and a reply the person interrupts has at most that much audio made for nothing.
 * Played time is the time since the first packet was sent (never a stall waiting for a confirmation). It shapes WHEN a
 * segment is asked for, never what is said or how much. `rateMarginMs`: a later segment waiting for the instance's request
 * rate (`speech-admission.guard.ts`) may wait while more than this much audio is still to play before it.
 */
export const CALL_SPEECH_PACING = Object.freeze({ lookaheadMs: 10_000, rateMarginMs: 2_000 });
/**
 * RECOVERY-01 Task 9.1 (closure; the real route, C02#3): a segment's synthesis is judged by its PROGRESS. Once its audio
 * has started, it fails only when no audio arrives for `stallMs`; the route's whole-segment bound (RTF 0.57 × its audio
 * + 2 s, which cut a stream still delivering faster than real time, and with it the reply's last sentence) is kept only
 * as a backstop, `wholeBackstopFactor` times longer. The first byte keeps the route's own 2 s bound. Pacing keeps the
 * audio ahead of playback, so a slow but progressing stream is heard whole instead of replaced by the recovery line.
 */
export const CALL_SPEECH_STREAM = Object.freeze({ stallMs: 3_000, wholeBackstopFactor: 3 });
/** The bounds of what one call reply keeps for the ANDEEL track (64 registered pieces, 0190's policy). */
const MAX_PIECES = 64;
const MAX_TERMS = 64;
const MAX_TERM_LENGTH = 48;
/**
 * CTKL-01 (QAN-BL-VOICE-10): the bounded retries of the exchange's finish and close when the authority cannot be reached -
 * the engine's own held-turn schedule (250 ms doubling, S8B-05 CP4), six attempts in all (~7.75 s). After the last one the
 * exchange is left to the close that always follows (N1, the call's end, the sweep); the person is never left without the
 * recovery line, which does not wait for the database.
 */
const SETTLE_RETRY_DELAYS_MS = [250, 500, 1_000, 2_000, 4_000] as const;

/**
 * ISR-01 DEC-20 (the PO's Final Corrective Round: "keeping the call up to 60 minutes because a playout-end confirmation was
 * lost" is NOT approved) — the independent, time-bounded reading of whether ANDEEL's audio can still be playing on the
 * phone, for the call's conversational-silence clock only. It decides no close, no mark, no track and no turn (P1 – P3 are
 * unchanged: only a confirmed PLAYOUT is ever "heard").
 *
 * What the protocol already carries is enough, and nothing is added to it:
 *   - the audio's known duration: every REPLY_AUDIO packet is one whole 20 ms Opus frame (offsetMs = chunkSeq × 20; a
 *     segment's last partial frame is padded), i.e. exactly bytes / (24 000 Hz × 2) of its PCM. The phone plays in real
 *     time from what it receives, so the sent audio can play no later than its real-time end on the server's clock: each
 *     packet sent at t extends the end to max(end, t) + 20 ms (a packet sent late, after the phone ran dry, plays from
 *     when it arrives);
 *   - the phone's own playout progress: every PLAYOUT it sends (each 200 ms of played audio, and at once when a reply
 *     drains or is cut) re-reads that end as now + (audio sent − playedMs), so a phone that plays late moves it later;
 *   - `marginMs` = LIVE_CALL_LIMITS.silenceTimeoutMs (3 s): on a live connection a frame from the phone reaches the server
 *     within it (otherwise the connection is lost, the call is RECONNECTING and the clock does not run), and it covers the
 *     phone's start of playback after the first packet. A playout-end confirmation not seen that long after the sent
 *     audio's real-time end was lost, not late.
 * A reply really still playing keeps the clock at zero anyway: each PLAYOUT the phone sends is activity at the connection.
 */
export const CALL_PLAYOUT_BOUND = Object.freeze({ marginMs: LIVE_CALL_LIMITS.silenceTimeoutMs });

/** The call's retrieval terms of a text (0190 `call_terms_valid_v1`: lower-case, 2 – 48 characters, at most 64). */
export function callRetrievalTerms(text: string): string[] {
  return [...new Set(memoryRetrievalTerms(text).map((t) => t.toLowerCase()))]
    .filter((t) => t.length >= 2 && t.length <= MAX_TERM_LENGTH)
    .slice(0, MAX_TERMS);
}

export type CallReplyEvent =
  | { readonly kind: 'FIRST_AUDIO'; readonly callTurnIndex: number; readonly at: number }
  | { readonly kind: 'REPLY_END'; readonly callTurnIndex: number; readonly at: number; readonly deliveryState: DeliveryState; readonly chunks: number }
  // RECOVERY-01 Task 10: a held reply taken up again from the first packet not heard (`resent` packets sent again).
  | { readonly kind: 'REPLY_RESUMED'; readonly callTurnIndex: number; readonly fromChunk: number; readonly resent: number; readonly at: number }
  // RECOVERY-01 Task 11: the reply's start was withheld because the person was speaking (WITHHELD, once), or the start
  // withheld is now sent from its first packet because their speech ended without a turn (RELEASED).
  | { readonly kind: 'REPLY_WITHHELD'; readonly callTurnIndex: number; readonly phase: 'WITHHELD' | 'RELEASED'; readonly at: number }
  | { readonly kind: 'LATE'; readonly callTurnIndex: number; readonly what: 'CHUNK' | 'PLAYOUT' | 'BARGE_IN' }
  | { readonly kind: 'FAILURE_LINE'; readonly callTurnIndex: number; readonly chunks: number; readonly at: number; readonly line: CallRecoveryLineId; readonly cause: CallRecoveryCause };

export interface CallReplyDeps {
  readonly store: CallTurnStore;
  readonly route: ListenSynthesisRoute;
  readonly channel: LiveCallTurnChannel;
  readonly signal: (op: string, outcome: string) => void;
  readonly observe: (event: CallReplyEvent) => void;
  readonly now: () => number;
  /**
   * S3: recompute and store the turn's Safety (the same gate over the same context reader) when the generation never
   * stored it. Rejects when it cannot be done now. Absent, an exchange without a stored Safety is never closed.
   */
  readonly ensureSafety?: () => Promise<void>;
  /**
   * CTKL-01 (QAN-BL-VOICE-10; supersedes S8B-05 CP4's single F-01): the recovery line for why nothing of the reply could be
   * spoken, as reply packets (Opus 24 kHz, 20 ms) in the language of this exchange; null when no line fits (the person
   * interrupted, or is already speaking again) or its files are not installed. Never synthesized, never reply speech.
   */
  readonly failureLine?: (cause: CallRecoveryCause) => { readonly id: CallRecoveryLineId; readonly packets: readonly Buffer[] } | null;
  /** The pause between two attempts of the finish or the close (a test injects its own). */
  readonly sleep?: (ms: number) => Promise<void>;
  /**
   * INTEL-LIVE-01 CP1: one whole piece of this reply, its VISIBLE text and its range on the call clock, once the phone
   * confirmed it played to its end (only what was heard is evidence). Synchronous; never awaited.
   */
  readonly heard?: (text: string, clockStartMs: number, clockEndMs: number) => void;
  /**
   * RECOVERY-01 Task 11: true while the person is speaking (the server's own endpointer holds an utterance of theirs) or a
   * turn of theirs waits for its commit. Asked only before this reply's first packet is sent: its start is then withheld
   * (see `withholdStart`). Absent, a reply's start is never withheld. No new analysis, threshold, timer or delay.
   */
  readonly personSpeaking?: () => boolean;
}

type Segment = { readonly text: string; readonly style: string; readonly piece: number; readonly first: boolean; readonly last: boolean; readonly use?: SpokenUse };

type Production = {
  readonly index: number;
  readonly chunks: Buffer[];
  bytes: number;
  settled: 'READY' | 'FAILED' | null;
  readonly listeners: Set<() => void>;
};

const floor20 = (ms: number) => Math.floor(ms / AUDIO_PACKET_MS) * AUDIO_PACKET_MS;

/**
 * S8B-05 CP2 (contract §6 – §8) — ANDEEL's spoken reply of ONE call exchange, from the released text to the recording.
 *
 *   - Each released piece is rendered for speech as Listen renders a reply and cut into segments; each segment is
 *     synthesized (Gemini TTS, the one route's voice, `en-us-cruz` since RECOVERY-01 Task 8), at most two at a time, in
 *     order, each with the style of the performance direction its sentence falls under. Every attempt is one
 *     ledger row on the exchange's USER turn (AI-COST-01, 0190 `server_begin_call_reply_speech_v1`); a known failure before
 *     any audio may be retried inside the segment's budget (CALL_SPEECH_RETRY); an UNKNOWN outcome or a failure after
 *     audio never is.
 *   - The PCM 24 kHz becomes Opus 24 kHz, 20 ms packets, sent as REPLY_AUDIO in order (chunkSeq = packet index, offsetMs =
 *     chunkSeq × 20). A failed segment ends the audio there: speech never skips a sentence. RECOVERY-01 Task 9.1
 *     (QAN-BL-VOICE-10): when speech was lost part-way, the recovery line for SPEECH follows what was spoken, in the same
 *     exchange (chunkSeq continuing); the exchange still keeps only what was heard of the reply (WITHHELD_TAIL).
 *   - A piece is registered once its whole audio was produced, with its VISIBLE text and its range in the reply
 *     (0190 `server_register_call_reply_segment_v1`), so the stored reply is never more than what was spoken.
 *   - PLAYOUT (P1 – P3): only a higher mark advances; the first one fixes the reply's clock start on the call's clock. The
 *     packets confirmed played go to the ANDEEL track at their clock instants, after a NOT_SPEAKING gap; nothing that was
 *     not confirmed is ever written.
 *   - The exchange closes once: PLAYED_OUT when the mark reaches the produced audio after the generation finished,
 *     GENERATION_FAILED when nothing was produced, or by the next committed turn (N1, in the database). REPLY_END carries
 *     the close's delivery state. After the close, every chunk and confirmation is late: dropped and counted.
 *   - The one AbortController stops the generation and every synthesis attempt at once.
 *
 * Nothing is logged: no text, no audio, no identifier; telemetry names classes only.
 */
export class CallReply {
  private readonly controller = new AbortController();
  readonly signal = this.controller.signal;
  private readonly segments: Segment[] = [];
  private readonly productions: Production[] = [];
  private readonly pieceTexts: string[] = [];
  private readonly waiters = new Set<() => void>();
  private readonly emitted: Buffer[] = [];
  private running = 0;
  private next = 0;
  private stopAt = Number.POSITIVE_INFINITY;
  private segmentFailed = false;
  /** RECOVERY-01 Task 11: the voice was lost because the speech provider (or the instance's pace for it) refused for capacity. */
  /** The earliest segment that failed, and whether it failed for capacity: the one that ended the audio decides the line. */
  private firstSpeechFailure: { index: number; capacity: boolean } | null = null;
  private generation: 'COMPLETE' | 'WITHHELD_TAIL' | 'FAILED' | null = null;
  private generationFailure: LiveCallReplyFailure | null = null;
  private emitEnded = false;
  private finishing = false;
  private finished: { readonly state: GenerationEnd; readonly producedMs: number } | null = null;
  /** The highest segment index admitted so far (a segment asks for admission only after the one before it was admitted). */
  private admittedUpTo = -1;
  private registrations: Promise<void> = Promise.resolve();
  private registrationFailed = false;
  private markMs = 0;
  private clockStartMs: number | null = null;
  /** Pacing (CALL_SPEECH_PACING): when the first packet was sent, and a pending re-check. */
  private firstSentAt: number | null = null;
  /** Task 11: where the downlink's playback pace is counted from (see `pace`), and how many packets left late. */
  private paceBase: { readonly at: number; readonly chunk: number } | null = null;
  private lateSends = 0;
  private paceWaiting = false;
  private written = 0;
  private closing = false;
  private closedState: DeliveryState | null = null;
  /**
   * S8B-05 CP4: stopped by the person (BARGE_IN) or by the connection going: the generation is never finished, so the
   * exchange stays open until the next turn (N1), the call's end or the sweep closes it with what was heard (INTERRUPTED).
   */
  private interrupted = false;
  private onsetMs: number | null = null;
  /**
   * RECOVERY-01 Task 10 (reversible interruption): the phone cut this reply for a speech onset and it is not yet known
   * whether a turn follows. Nothing is sent, no new synthesis starts and the generation is not finished while it holds;
   * what was produced is kept. `interrupt` makes it final; `resume` plays on from what was heard.
   */
  private held = false;
  /**
   * RECOVERY-01 Task 11: the person was speaking when this reply was about to start (no packet of it had been sent). Its
   * packets are kept unsent and no new synthesis is asked for, until `releaseWithheld` sends them from the first one (their
   * speech ended without a turn) or a close stops the reply (their speech became the next turn, N1; the call is going).
   * Once any packet was sent this is never set again: the phone's barge-in and the reversible interruption own that phase.
   */
  private withheld = false;
  /**
   * The resumed parts of this reply: from which packet, and how much later than the reply's own clock (its start + the
   * packet's offset) that part was heard. Null until the first playout mark of the part measures it.
   */
  private readonly resumedParts: Array<{ readonly fromChunk: number; shiftMs: number | null }> = [];
  /** F-01 packets sent after a reply that produced nothing (chunkSeq from 0: the reply sent none). */
  private readonly failurePackets: Buffer[] = [];
  private failureClockStartMs: number | null = null;
  private failureWritten = 0;
  /** Task 11: the recovery line was resumed after a hold: its next heard part is placed where it is really heard. */
  private lineResumed = false;
  /** INTEL-LIVE-01 CP1: each produced piece's range in the reply, and how many were reported heard. */
  private readonly pieceRanges: Array<{ readonly piece: number; readonly startMs: number; readonly endMs: number }> = [];
  private heardPieces = 0;
  /**
   * ISR-01 DEC-20 (CALL_PLAYOUT_BOUND): where, on the server's clock, the audio sent to the phone ends playing at the latest
   * known pace (null before any packet was sent), and how far into the reply's chunkSeq the phone was sent audio.
   */
  private playoutDueAt: number | null = null;
  private sentChunks = 0;
  /** ISR-01 DEC-20: an authority step of this reply (its finish, its close) is in progress: a bounded technical delay. */
  private settling = 0;
  private resolveSafety!: () => void;
  private safetyKnown = false;
  private safetyRecovery: Promise<boolean> | null = null;
  /** Resolves once the turn's Safety is stored, or once the generation settled without storing it. */
  readonly safetySettled = new Promise<void>((resolve) => {
    this.resolveSafety = resolve;
  });

  constructor(private readonly deps: CallReplyDeps, readonly callTurnIndex: number) {
    void this.emit();
  }

  get closed(): boolean {
    return this.closedState !== null;
  }

  /**
   * ISR-01 DEC-02 (a reading only; it changes nothing here): ANDEEL is busy with this reply - its generation awaited, its
   * audio produced, sent or playing, or it is held for a speech onset - until it closes. A reply the person stopped
   * (interrupted) is no longer ANDEEL's activity: what follows is the person's.
   *
   * ISR-01 DEC-20: once all of its audio is produced, it is busy only while that audio can still be playing on the phone
   * (CALL_PLAYOUT_BOUND: its real-time end, read from what was sent and from the phone's progress, plus the margin) or while
   * its finish or close is being written (bounded by SETTLE_RETRY_DELAYS_MS). A lost playout-end confirmation leaves the
   * exchange open as before (the next turn, the call's end or the sweep closes it), but no longer holds the call's clock.
   */
  get active(): boolean {
    if (this.closedState !== null) return false;
    if (this.held) return true;
    if (this.interrupted || this.signal.aborted) return false;
    if (this.withheld || this.generation === null || !this.emitEnded || this.running > 0) return true;
    if (this.settling > 0) return true;
    return this.playoutDueAt !== null && this.deps.now() < this.playoutDueAt + CALL_PLAYOUT_BOUND.marginMs;
  }

  /** ISR-01 DEC-20: `chunkSeq` was sent to the phone now; the sent audio's real-time end moves by its 20 ms. */
  private sentForPlayout(chunkSeq: number): void {
    const now = this.deps.now();
    this.playoutDueAt = Math.max(this.playoutDueAt ?? now, now) + AUDIO_PACKET_MS;
    this.sentChunks = Math.max(this.sentChunks, chunkSeq + 1);
  }

  /** ISR-01 DEC-20: the phone reports having played `playedMs` of this reply: the rest of what it was sent plays from now. */
  private playoutProgress(playedMs: number): void {
    const now = this.deps.now();
    const rest = Math.max(0, this.sentChunks * AUDIO_PACKET_MS - playedMs);
    this.playoutDueAt = Math.max(this.playoutDueAt ?? now, now + rest);
  }

  get producedMs(): number {
    return this.emitted.length * AUDIO_PACKET_MS;
  }

  /**
   * S8B-05 CP4 (§5.2 step 5): where this reply was playing when the person began to speak over it, on the call clock:
   * [clock start, onset). Null without a barge-in or before any playout was confirmed.
   */
  get bargedPlayback(): { readonly startMs: number; readonly onsetMs: number } | null {
    return this.onsetMs === null || this.clockStartMs === null ? null : { startMs: this.clockStartMs, onsetMs: this.onsetMs };
  }

  /**
   * RECOVERY-01 Task 10 (QRE-02, silent replies) — what the person got of this reply so far, for the engine's classification
   * of a reply that ended unheard: whether the person spoke over it, whether any audio was sent, how much was confirmed heard.
   */
  /** Task 10: held for a speech onset whose turn is not yet known (provisional), not interrupted. */
  get provisional(): boolean {
    return this.held && !this.interrupted && (this.closedState === null || this.failurePackets.length > 0);
  }

  /**
   * RECOVERY-01 Task 11 (final call reliability, reply #5): the recovery line is part of what the phone plays for this
   * exchange, and a speech onset can cut it after the exchange closed (a reply that produced nothing closes as soon as its
   * line is sent). While some of it is not heard, it is held and resumed like the reply's own speech.
   */
  private get lineUnheard(): boolean {
    return this.failurePackets.length > 0 && this.failureWritten < this.failurePackets.length;
  }

  /** Task 11: whether a speech onset can hold this reply now (its speech, or its recovery line, still to be heard). */
  get canHold(): boolean {
    if (this.interrupted) return false;
    return (this.closedState === null && !this.signal.aborted) || this.lineUnheard;
  }

  /**
   * RECOVERY-01 Task 10 (reversible interruption): the phone cut this reply at `onsetMs`. Nothing more is sent; the
   * generation, the synthesis already asked for and every packet produced are kept. False when it is already stopped.
   */
  hold(onsetMs: number): boolean {
    if (!this.canHold) return false;
    this.held = true;
    this.onsetMs = onsetMs;
    return true;
  }

  /**
   * RECOVERY-01 Task 10 (reversible interruption): no turn followed the onset. The phone is told to take this reply again
   * from the first packet it did not hear (REPLY_RESUME), the packets from there are sent again as they were produced (no
   * generation, no synthesis is repeated) and the reply goes on. False when it cannot (stopped, closed, or the phone
   * cannot resume): the caller then makes the interruption final.
   */
  resume(): boolean {
    if (!this.provisional) return false;
    // Task 11: a reply already stopped (closed after its line was sent) resumes only its recovery line.
    const lineOnly = this.signal.aborted;
    if (lineOnly && !this.lineUnheard) return false;
    const replyFrom = Math.min(Math.floor(this.markMs / AUDIO_PACKET_MS), this.emitted.length);
    // The reply's own speech was heard to its end and its recovery line was cut: the line goes on from its first packet not
    // heard (its packets follow the reply's in chunkSeq).
    const fromChunk = replyFrom === this.emitted.length && this.failurePackets.length > 0
      ? this.emitted.length + Math.min(this.failureWritten, this.failurePackets.length) : replyFrom;
    if (lineOnly && fromChunk < this.emitted.length) return false;
    const channel = this.deps.channel;
    if (channel.resumeReply?.(this.callTurnIndex, fromChunk) !== true) return false;
    this.held = false;
    this.withheld = false;
    this.onsetMs = null;
    if (fromChunk < this.emitted.length) {
      const last = this.resumedParts[this.resumedParts.length - 1];
      if (last && last.shiftMs === null) last.shiftMs = this.shiftAt(last.fromChunk - 1);
      this.resumedParts.push({ fromChunk, shiftMs: null });
    }
    // The line is heard later than where it was first placed on the ANDEEL track (failurePlayout places it again).
    if (this.failurePackets.length > 0) this.lineResumed = true;
    if (this.firstSentAt === null && this.emitted.length > 0) this.firstSentAt = this.deps.now();
    // Task 11: the phone plays again from here: the pace is counted from this instant.
    if (fromChunk < this.emitted.length) this.paceBase = { at: this.deps.now(), chunk: fromChunk };
    // ISR-01 DEC-20: the phone stopped playing at the onset and plays again from here: the bound is counted from now.
    this.playoutDueAt = null;
    for (let chunkSeq = fromChunk; chunkSeq < this.emitted.length; chunkSeq += 1) {
      this.sentForPlayout(chunkSeq);
      channel.sendReplyAudio({ callTurnIndex: this.callTurnIndex, chunkSeq, offsetMs: chunkSeq * AUDIO_PACKET_MS, packet: this.emitted[chunkSeq]! });
    }
    // Task 11: the recovery line already sent goes again after the reply's packets, from where it was cut (before, only the
    // reply's own packets were sent again: a line cut by the onset was lost, and the person was left in silence).
    for (let line = Math.max(0, fromChunk - this.emitted.length); line < this.failurePackets.length; line += 1) {
      const chunkSeq = this.emitted.length + line;
      this.sentForPlayout(chunkSeq);
      channel.sendReplyAudio({ callTurnIndex: this.callTurnIndex, chunkSeq, offsetMs: chunkSeq * AUDIO_PACKET_MS, packet: this.failurePackets[line]! });
    }
    const resent = this.emitted.length + this.failurePackets.length - fromChunk;
    this.deps.observe({ kind: 'REPLY_RESUMED', callTurnIndex: this.callTurnIndex, fromChunk, resent, at: this.deps.now() });
    if (lineOnly) return true;
    this.pump();
    this.wake();
    void this.maybeFinish().then(() => this.maybeClosePlayedOut());
    return true;
  }

  /** How much later than the reply's own clock packet `chunk` was heard (0 before any resume). */
  private shiftAt(chunk: number): number {
    let shift = 0;
    for (const part of this.resumedParts) if (part.fromChunk <= chunk && part.shiftMs !== null) shift = part.shiftMs;
    return shift;
  }

  get hearing(): { readonly bargedIn: boolean; readonly audioSent: boolean; readonly heardMs: number; readonly withheld: boolean } {
    return { bargedIn: this.onsetMs !== null, audioSent: this.emitted.length > 0, heardMs: this.markMs, withheld: this.withheld };
  }

  /**
   * RECOVERY-01 Task 11: true when this reply's start must wait: none of it has been sent to the phone and the person is
   * speaking. The first time, it is observed once. After the first packet was sent this is always false.
   */
  private withholdStart(): boolean {
    if (this.firstSentAt !== null || this.deps.personSpeaking?.() !== true) return false;
    if (!this.withheld) {
      this.withheld = true;
      this.deps.observe({ kind: 'REPLY_WITHHELD', callTurnIndex: this.callTurnIndex, phase: 'WITHHELD', at: this.deps.now() });
    }
    return true;
  }

  /**
   * RECOVERY-01 Task 11: the person's speech ended without becoming a turn. The reply starts from its beginning: every
   * packet kept goes to the phone in order from chunk 0 (it never received any, so no REPLY_RESUME), synthesis is asked
   * for again and the reply goes on as any other. False when nothing was withheld, or the reply is held, stopped or closed.
   */
  releaseWithheld(): boolean {
    if (!this.withheld || this.held || this.interrupted || this.closedState !== null || this.signal.aborted) return false;
    this.withheld = false;
    this.deps.observe({ kind: 'REPLY_WITHHELD', callTurnIndex: this.callTurnIndex, phase: 'RELEASED', at: this.deps.now() });
    for (let chunkSeq = 0; chunkSeq < this.emitted.length; chunkSeq += 1) this.transmit(chunkSeq);
    this.pump();
    this.wake();
    void this.maybeFinish().then(() => this.maybeClosePlayedOut());
    return true;
  }

  /** INTEL-LIVE-01 CP1: where this reply began playing on the call clock while it still plays (not closed, not stopped). */
  get playingFromMs(): number | null {
    return this.closedState === null && !this.interrupted && !this.held && this.clockStartMs !== null ? this.clockStartMs : null;
  }

  safetyStored(): void {
    this.safetyKnown = true;
    this.resolveSafety();
  }

  /**
   * S3: true once the turn's Safety is stored, recovering it first when the generation ended (or stopped) before storing it;
   * false when it cannot be recovered now (the context unreadable): the exchange then stays open, and nothing closes it
   * without its stored Safety. One recovery at a time.
   */
  settleSafety(): Promise<boolean> {
    if (this.safetyKnown) return Promise.resolve(true);
    const ensure = this.deps.ensureSafety;
    if (!ensure) return Promise.resolve(false);
    this.safetyRecovery ??= ensure().then(() => {
      this.safetyKnown = true;
      return true;
    }, () => false).finally(() => {
      this.safetyRecovery = null;
    });
    return this.safetyRecovery;
  }

  // ------------------------------------------------------------------ generation side
  release(piece: string, speech: LiveCallReleasedSpeech): void {
    if (this.generation || this.signal.aborted || piece.trim() === '') return;
    const segments = releasedSegments(piece, speech);
    if (segments === 'NOTHING_TO_SPEAK') return;
    if (typeof segments === 'string' || this.pieceTexts.length >= MAX_PIECES || piece.length > 2000) {
      // A piece that cannot be spoken faithfully ends the audio here.
      this.stopAt = Math.min(this.stopAt, this.segments.length);
      this.deps.signal('synthesis', 'refused_expected');
      this.wake();
      return;
    }
    const pieceIndex = this.pieceTexts.length;
    this.pieceTexts.push(piece);
    segments.forEach(({ text, style }, i) => this.segments.push({ text, style, piece: pieceIndex, first: i === 0, last: i === segments.length - 1, ...(speech.use ? { use: speech.use } : {}) }));
    this.pump();
    this.wake();
  }

  /** The conversation is done with this exchange (its generation outcome, and why it failed when it did). */
  generationEnded(kind: 'COMPLETE' | 'WITHHELD_TAIL' | 'FAILED', failure?: LiveCallReplyFailure): void {
    if (this.generation) return;
    this.generation = kind;
    if (kind === 'FAILED') this.generationFailure = failure ?? 'UNKNOWN';
    this.resolveSafety();
    this.wake();
    void this.maybeFinish();
  }

  /** The exchange was closed elsewhere (N1: the next committed turn): stop everything, tell the phone. */
  closedBy(deliveryState: DeliveryState): void {
    this.interrupted = true;
    this.abort();
    this.announceEnd(deliveryState);
  }

  /**
   * S8B-05 CP4 (P4, §5.2): the person spoke over ANDEEL (`onsetMs`, the first one kept) or the connection went (null): the
   * one AbortController stops the generation and every synthesis attempt, no later chunk is sent, and the generation is
   * left unfinished, so nothing closes the exchange as FAILED: the close that follows (N1, the call's end, the sweep) keeps
   * only what was heard. The uplink is untouched.
   */
  interrupt(onsetMs: number | null): void {
    if (onsetMs !== null && this.onsetMs === null) this.onsetMs = onsetMs;
    this.interrupted = true;
    this.abort();
  }

  /** Stops the generation and every synthesis attempt (the call is going, or the exchange is closed). */
  abort(): void {
    if (this.signal.aborted) return;
    this.controller.abort();
    this.stopAt = Math.min(this.stopAt, this.next);
    this.resolveSafety();
    this.wake();
  }

  // ------------------------------------------------------------------ playout side
  async playout(input: { readonly chunkSeq: number; readonly playedMs: number }): Promise<PlayoutVerdict> {
    const { chunkSeq, playedMs } = input;
    // The phone confirms only what it was sent, inside the chunk it names.
    if (chunkSeq >= this.emitted.length + this.failurePackets.length || playedMs < chunkSeq * AUDIO_PACKET_MS
      || playedMs > (chunkSeq + 1) * AUDIO_PACKET_MS) return 'VIOLATION';
    this.playoutProgress(playedMs);
    if (this.emitted.length === 0 && this.failurePackets.length > 0) return this.failurePlayout(playedMs);
    // RECOVERY-01 Task 9.1 (QAN-BL-VOICE-10): a mark inside the recovery line that followed the reply's speech. The reply was
    // heard to its end, so its mark is confirmed at the produced audio. The line's part goes to the ANDEEL track right after
    // it and never to the exchange, because it is not the reply's speech.
    if (this.failurePackets.length > 0 && playedMs > this.producedMs) {
      const reply = this.markMs < this.producedMs || this.clockStartMs === null
        ? await this.playout({ chunkSeq: this.emitted.length - 1, playedMs: this.producedMs }) : 'IGNORED';
      // Task 11: after the reply's resumed part (its shift included), never before the ANDEEL track's end.
      const line = this.failurePlayout(playedMs - this.producedMs,
        this.clockStartMs === null ? null : this.clockStartMs + this.producedMs + this.shiftAt(this.emitted.length - 1));
      return reply === 'APPLIED' || line === 'APPLIED' ? 'APPLIED' : 'IGNORED';
    }
    if (!this.closed && this.clockStartMs !== null && playedMs <= this.markMs) return 'IGNORED';
    const channel = this.deps.channel;
    const clockStartMs = this.clockStartMs
      ?? Math.max(channel.andeelEndMs(), floor20(Math.max(0, channel.latestCaptureMs() + AUDIO_PACKET_MS - playedMs)));
    const result = await this.deps.store.confirmPlayout({
      userId: channel.userId, callId: channel.callId, epoch: channel.epoch, callTurnIndex: this.callTurnIndex, playedMs, clockStartMs,
    }).catch(() => null);
    if (!result) return 'IGNORED';
    if (result.outcome === 'CLOSED') {
      this.deps.observe({ kind: 'LATE', callTurnIndex: this.callTurnIndex, what: 'PLAYOUT' });
      return 'IGNORED';
    }
    if (result.outcome !== 'ADVANCED' || result.markMs === null || result.clockStartMs === null) return 'IGNORED';
    this.markMs = result.markMs;
    this.clockStartMs = result.clockStartMs;
    // Task 10: the first mark inside a resumed part says when that part is really heard: later than the reply's own
    // clock by the time it was suspended. The ANDEEL track records it there (a NOT_SPEAKING gap in between).
    const part = this.resumedParts[this.resumedParts.length - 1];
    if (part && part.shiftMs === null && playedMs > part.fromChunk * AUDIO_PACKET_MS) {
      const before = this.shiftAt(part.fromChunk - 1);
      const heardAt = floor20(Math.max(0, channel.latestCaptureMs() + AUDIO_PACKET_MS - playedMs));
      part.shiftMs = Math.max(before, heardAt - this.clockStartMs, channel.andeelEndMs() - this.clockStartMs - part.fromChunk * AUDIO_PACKET_MS);
    }
    this.writeHeard();
    this.reportHeard();
    void this.maybeClosePlayedOut();
    return 'APPLIED';
  }

  /** The packets confirmed played, on the ANDEEL track at their clock instants (whole 20 ms packets only). */
  private writeHeard(): void {
    if (this.clockStartMs === null) return;
    const heard = Math.min(Math.floor(this.markMs / AUDIO_PACKET_MS), this.emitted.length);
    const channel = this.deps.channel;
    try {
      if (this.written === 0 && heard > 0) channel.andeelSilence(this.clockStartMs);
      for (; this.written < heard; this.written += 1) {
        const clockMs = this.clockStartMs + this.written * AUDIO_PACKET_MS + this.shiftAt(this.written);
        if (clockMs > channel.andeelEndMs()) channel.andeelSilence(clockMs);
        channel.andeelAppend(this.emitted[this.written]!, clockMs);
      }
    } catch {
      // The ANDEEL track moved past this reply's clock: nothing more is written for it (the heard mark stays bounded by
      // what the track holds, in the database).
      this.written = Number.POSITIVE_INFINITY;
      this.deps.signal('qandeel_track', 'integrity_failure');
    }
  }

  /**
   * S8B-05 CP4: F-01 heard on the phone goes to the ANDEEL track (what the person heard is recorded), never to the
   * exchange: it is not the reply's speech (CA-05-02: FAILED, heard mark 0, no anchor), so no mark is confirmed for it.
   */
  private failurePlayout(playedMs: number, clockStartMs: number | null = null): PlayoutVerdict {
    const channel = this.deps.channel;
    this.failureClockStartMs ??= clockStartMs
      ?? Math.max(channel.andeelEndMs(), floor20(Math.max(0, channel.latestCaptureMs() + AUDIO_PACKET_MS - playedMs)));
    const heard = Math.min(Math.floor(playedMs / AUDIO_PACKET_MS), this.failurePackets.length);
    if (heard <= this.failureWritten) return 'IGNORED';
    // Task 11: the first mark after the line was resumed says when its next packet was really heard (later than its first
    // placement by the time it was held): the rest of the line goes there, with a NOT_SPEAKING gap before it.
    if (this.lineResumed) {
      this.lineResumed = false;
      const heardAt = floor20(Math.max(0, channel.latestCaptureMs() + AUDIO_PACKET_MS - (playedMs - this.failureWritten * AUDIO_PACKET_MS)));
      this.failureClockStartMs = Math.max(this.failureClockStartMs, heardAt - this.failureWritten * AUDIO_PACKET_MS,
        channel.andeelEndMs() - this.failureWritten * AUDIO_PACKET_MS);
    }
    try {
      if (this.failureWritten === 0) channel.andeelSilence(this.failureClockStartMs);
      for (; this.failureWritten < heard; this.failureWritten += 1) {
        const clockMs = this.failureClockStartMs + this.failureWritten * AUDIO_PACKET_MS;
        if (clockMs > channel.andeelEndMs()) channel.andeelSilence(clockMs);
        channel.andeelAppend(this.failurePackets[this.failureWritten]!, clockMs);
      }
    } catch {
      this.failureWritten = Number.POSITIVE_INFINITY;
      this.deps.signal('qandeel_track', 'integrity_failure');
    }
    return 'APPLIED';
  }

  // ------------------------------------------------------------------ synthesis
  private wake(): void {
    for (const waiter of [...this.waiters]) waiter();
  }

  private waitChange(): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        this.waiters.delete(done);
        resolve();
      };
      this.waiters.add(done);
    });
  }

  /**
   * Audio produced and not yet played (CALL_SPEECH_PACING). The phone plays in real time from the instant the downlink's
   * pace is counted from (`paceBase`: the first packet, a resume, or a packet that came too late).
   * R3 WP1 (the real call of 2026-12-30): the time a reply is held plays nothing, so while it is held only what the phone
   * confirmed is played. Counted as played before, it shortened how long the next segment could wait for the instance's
   * rate, and the reply's last sentence was replaced by the recovery line with 24 s of its audio still to be heard.
   */
  private unplayedMs(): number {
    const base = this.paceBase;
    const played = this.held ? this.markMs : base === null ? 0 : base.chunk * AUDIO_PACKET_MS + this.deps.now() - base.at;
    return Math.max(0, this.producedMs - played);
  }

  private pump(): void {
    // Task 10: no new synthesis is asked for while the reply is held (what is in flight ends on its own).
    if (this.held) return;
    // Task 11: nor before the reply's first packet while the person is speaking (what is in flight ends on its own).
    if (this.withholdStart()) return;
    while (this.running < SEGMENT_CONCURRENCY && this.next < this.segments.length && this.next < this.stopAt && !this.signal.aborted) {
      const ahead = this.next < SEGMENT_CONCURRENCY ? 0 : this.unplayedMs();
      if (ahead > CALL_SPEECH_PACING.lookaheadMs) {
        // Asked for again once that much has been heard (or confirmed earlier); one pending re-check at a time.
        if (!this.paceWaiting) {
          this.paceWaiting = true;
          void this.pause(ahead - CALL_SPEECH_PACING.lookaheadMs).then(() => {
            this.paceWaiting = false;
            this.pump();
          });
        }
        return;
      }
      const index = this.next;
      this.next += 1;
      const production: Production = { index, chunks: [], bytes: 0, settled: null, listeners: new Set() };
      this.productions[index] = production;
      this.running += 1;
      this.wake();
      void this.produce(production, this.segments[index]!).finally(() => {
        this.running -= 1;
        for (const listener of [...production.listeners]) listener();
        this.pump();
        this.wake();
        void this.maybeFinish();
      });
    }
  }

  private async produce(production: Production, segment: Segment): Promise<void> {
    // 0317: the person took back what this may rest on. What was made is played; nothing more is asked of the voice, and it is no failure of the voice.
    const takenBack = () => segment.use?.stands() === false;
    const fail = (capacity = false) => {
      production.settled = 'FAILED';
      if (takenBack()) {
        this.stopAt = Math.min(this.stopAt, production.index);
        return;
      }
      this.segmentFailed = true;
      if (this.firstSpeechFailure === null || production.index < this.firstSpeechFailure.index) {
        this.firstSpeechFailure = { index: production.index, capacity };
      }
      this.stopAt = Math.min(this.stopAt, production.index);
    };
    const { route, store, channel } = this.deps;
    // Time waited for the instance's request rate is not the segment's retry budget (nothing was asked of the provider).
    let startedAt = this.deps.now();
    const budgetMs = production.index === 0 ? CALL_SPEECH_RETRY.firstSegmentBudgetMs : CALL_SPEECH_RETRY.laterSegmentBudgetMs;
    let retried = false;
    // R3 WP1: the one request made for a segment the instance's own pace held past its budget (below).
    let lastAsk = false;
    // RECOVERY-01 Task 9.1 (R-3): a segment at or past the audio's end (an earlier segment failed) can never be spoken, so
    // it is never attempted again: no paid retry for audio nobody will hear. Its attempt already running is left to end.
    const unneeded = () => production.index >= this.stopAt || takenBack();
    // The next attempt, when one is allowed and its wait still ends inside the budget; the wait ends early at the abort.
    const backOff = async (attempt: number, retryAfterMs: number | null, cause: 'scheduled' | 'admission_wait'): Promise<boolean> => {
      if (attempt >= CALL_SPEECH_RETRY.maxAttempts || this.signal.aborted || unneeded()) return false;
      const routeDelay = route.retryDelayMs(attempt, retryAfterMs);
      if (routeDelay === null) return false;
      // RECOVERY-01 Task 11 (final call reliability, reply #5): a backoff drawn longer than the budget left is shortened to
      // end at the budget, when at least half of it (and all of any Retry-After) still fits. Before, such a draw gave the
      // segment up: reply #5's first segment ended 1.3 s into its 3 s budget after two refusals, and the person heard the
      // recovery line instead of a third attempt. No attempt is added beyond `maxAttempts`, none starts past the budget,
      // and a wait is never shorter than half the route's own (the HONOR 429 burst was lost to quick retries).
      const left = budgetMs - (this.deps.now() - startedAt);
      const delay = routeDelay <= left ? routeDelay : left >= routeDelay / 2 && left >= (retryAfterMs ?? 0) ? left : null;
      if (delay === null) return false;
      retried = true;
      this.deps.signal('synthesis_retry', cause);
      await this.pause(delay);
      return !this.signal.aborted;
    };
    for (let attempt = 1; ; attempt += 1) {
      if (this.signal.aborted || unneeded()) return fail();
      let release: () => void;
      // The reply's speech is asked for in its order: a segment waits for admission only once the one before it was
      // admitted, so a later segment never takes the instance's rate ahead of an earlier one (an earlier segment that
      // fails ends the audio there, and this one is then unneeded).
      while (attempt === 1 && production.index > this.admittedUpTo + 1) {
        if (this.signal.aborted || unneeded()) return fail();
        await this.waitChange();
      }
      const asked = this.deps.now();
      try {
        // RECOVERY-01 Task 9.1 (closure, VOICE-10): the instance's request rate. The first segment may use the starts kept
        // for first segments and waits at most its own budget; a later one waits at most the longer of its budget and the
        // audio still to play before it (less a margin for its own first byte), so a wait is heard as no gap.
        const remaining = Math.max(0, budgetMs - (asked - startedAt));
        const first = production.index === 0;
        // The wait ends the moment the reply is gone or this segment is no longer needed (an earlier one failed).
        const admissionWait = new AbortController();
        const leaveWhenUnneeded = () => { if (this.signal.aborted || unneeded()) admissionWait.abort(); };
        this.waiters.add(leaveWhenUnneeded);
        this.signal.addEventListener('abort', leaveWhenUnneeded, { once: true });
        try {
          release = await route.admission.enter({
            first: first || lastAsk, neededInMs: first || lastAsk ? 0 : this.unplayedMs(), signal: admissionWait.signal,
            maxRateWaitMs: first ? remaining : Math.max(remaining, this.unplayedMs() - CALL_SPEECH_PACING.rateMarginMs),
          });
        } finally {
          this.waiters.delete(leaveWhenUnneeded);
          this.signal.removeEventListener('abort', leaveWhenUnneeded);
        }
        startedAt += this.deps.now() - asked;
        if (production.index > this.admittedUpTo) {
          this.admittedUpTo = production.index;
          this.wake();
        }
      } catch (error) {
        if (!(error instanceof SpeechAdmissionRefused)) return fail();
        // RECOVERY-01 Task 11 (Gemini 429 in calls): the instance's own pace refusing a segment asked nothing of the provider
        // (no cost); the segment waits and asks again inside its budget, like any other admission wait, instead of ending
        // the reply's audio there while the earlier audio is still playing.
        this.deps.signal('synthesis', this.signal.aborted || unneeded() ? 'aborted' : 'overloaded');
        // R3 WP1: the wait was set by the audio ahead when it began. If the reply was held meanwhile, that audio is still
        // to be heard: the segment waits on for it. Nothing was asked of the provider, so no attempt and no budget is used.
        if (error.refusal === 'RATE_LIMITED' && production.index > 0 && !this.signal.aborted && !unneeded()
          && (this.held || this.unplayedMs() > CALL_SPEECH_PACING.rateMarginMs)) {
          startedAt += this.deps.now() - asked;
          attempt -= 1;
          continue;
        }
        const openForMs = error.refusal === 'CIRCUIT_OPEN' ? route.admission.openForMs : null;
        if (await backOff(attempt, openForMs, 'admission_wait')) continue;
        // R3 WP1 (the real call of 2026-12-30, replies 7 and 8): only the instance's own pace, lowered by an earlier turn's 429,
        // holds this segment, and nothing was ever asked of the provider for it. Before the reply is given up it is asked for
        // ONCE, as a first segment is (the person waits in silence): it borrows its token and waits only for a cooldown. A
        // refusal by the provider is then final, so a real lack of capacity gets one more request and no retries.
        if (error.refusal === 'RATE_LIMITED' && production.index > 0 && !lastAsk && !this.signal.aborted && !unneeded()) {
          lastAsk = true;
          retried = true;
          startedAt = this.deps.now();
          attempt = CALL_SPEECH_RETRY.maxAttempts - 1;
          this.deps.signal('synthesis_retry', 'admission_wait');
          continue;
        }
        if (retried && !this.signal.aborted) this.deps.signal('synthesis_retry', 'exhausted');
        return fail(error.refusal === 'RATE_LIMITED');
      }
      let outcome: Awaited<ReturnType<CallReply['attempt']>>;
      // A reply interrupted (or a segment made unneeded) while it waited asks nothing of the provider.
      if (this.signal.aborted || unneeded()) {
        release();
        return fail();
      }
      // The instance's slot is held for one attempt only, never through a backoff (another reply may use it meanwhile).
      try {
        const providerCallId = randomUUID();
        const { use } = segment;
        const since = performance.now();
        const begun = await store.beginSpeech({
          userId: channel.userId, callId: channel.callId, epoch: channel.epoch, callTurnIndex: this.callTurnIndex, providerCallId, model: route.model,
          ...(use ? { restsOn: { epoch: use.epoch } } : {}),
        }).catch(() => 'UNAVAILABLE');
        if (begun === 'KNOWLEDGE_CHANGED') use?.end();
        if (begun !== 'BEGUN') return fail();
        if (use) {
          // 0323: written to the network inside the time the database let it go for, or it asks once more; refused, nothing of it was sent.
          const departure = departureOf(since, async () => {
            const may = await store.speechMayStillLeave({ userId: channel.userId, providerCallId, epoch: use.epoch });
            if (!may) use.end();
            return may;
          });
          outcome = await runWithDeparture(departure, () => this.attempt(production, segment));
          if (outcome.kind === 'FAILED' && departure.unsent) outcome = { ...outcome, ledger: 'CANCELLED_BEFORE_PROVIDER' };
        } else outcome = await this.attempt(production, segment);
        await (outcome.kind === 'PRODUCED'
          ? this.settle(providerCallId, 'SUCCEEDED', outcome.usage)
          : this.settle(providerCallId, outcome.ledger, { completeness: 'ABSENT' }));
      } finally {
        release();
      }
      if (outcome.kind === 'PRODUCED') {
        production.settled = 'READY';
        this.deps.signal('synthesis', 'success');
        if (retried) this.deps.signal('synthesis_retry', 'recovered');
        return;
      }
      if (outcome.retryable && await backOff(attempt, outcome.retryAfterMs, 'scheduled')) continue;
      if (outcome.retryable && !this.signal.aborted && !unneeded()) this.deps.signal('synthesis_retry', 'exhausted');
      this.deps.signal('synthesis', this.signal.aborted || unneeded() ? 'aborted' : 'provider_failure');
      // Task 10 (QRE-02, silent replies): WHY the provider's attempt failed, as its closed class (never a word, a segment or
      // a duration); an attempt the reply itself stopped is 'aborted' above and is not a provider failure.
      if (!this.signal.aborted && !unneeded()) this.deps.signal('synthesis_failure', outcome.failure.toLowerCase());
      return fail(outcome.failure === 'OVERLOADED');
    }
  }

  /** A backoff's wait, ended early by the abort (a reply that is gone waits for nothing). */
  private pause(ms: number): Promise<void> {
    if (ms <= 0 || this.signal.aborted) return Promise.resolve();
    const sleep = this.deps.sleep;
    if (!sleep) return abortableDelay(ms, this.signal);
    return new Promise<void>((resolve) => {
      const done = () => {
        this.signal.removeEventListener('abort', done);
        resolve();
      };
      this.signal.addEventListener('abort', done, { once: true });
      void sleep(ms).then(done);
    });
  }

  private async settle(providerCallId: string, outcome: ProviderSettleOutcome, usage: SpeechSynthesisUsage): Promise<void> {
    const complete = usage.completeness === 'COMPLETE';
    await this.deps.store.settle({
      userId: this.deps.channel.userId, providerCallId, outcome, completeness: complete ? 'COMPLETE' : 'ABSENT',
      usage: complete ? { INPUT_TOKEN: usage.inputTokens, AUDIO_OUTPUT_TOKEN: usage.audioOutputTokens } : {},
    }).catch(() => this.deps.signal('synthesis', 'transport_failure'));
  }

  /** One provider attempt; chunks reach the emitter as they arrive, none after the abort. */
  private async attempt(production: Production, segment: Segment): Promise<
    | { kind: 'PRODUCED'; usage: SpeechSynthesisUsage }
    | { kind: 'FAILED'; retryable: boolean; retryAfterMs: number | null; ledger: ProviderSettleOutcome; failure: SpeechSynthesisFailureKind }> {
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    this.signal.addEventListener('abort', onAbort, { once: true });
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    let stalled = false;
    try {
      const route = this.deps.route;
      const session = route.adapter.synthesize({
        text: segment.text, voiceId: route.voiceId, hint: segment.style, signal: controller.signal,
        timeoutMs: route.segmentTimeoutMs(segment.text) * CALL_SPEECH_STREAM.wholeBackstopFactor,
      });
      let started = false;
      const watchStall = () => {
        clearTimeout(stallTimer);
        stallTimer = setTimeout(() => { stalled = true; controller.abort(); }, CALL_SPEECH_STREAM.stallMs);
      };
      try {
        for await (const chunk of session.chunks) {
          if (stalled) throw new SpeechSynthesisFailure('TIMEOUT', true, true);
          watchStall();
          if (this.signal.aborted) {
            this.deps.observe({ kind: 'LATE', callTurnIndex: this.callTurnIndex, what: 'CHUNK' });
            throw new SpeechSynthesisFailure('CANCELLED', started, true);
          }
          if (chunk.contentType !== 'audio/pcm') throw new SpeechSynthesisFailure('MALFORMED', started, true);
          if (chunk.audio.length === 0) continue;
          // What is made after they took it back is not played; what was made before may have been heard.
          if (segment.use?.stands() === false) throw new SpeechSynthesisFailure('CANCELLED', started, true);
          started = true;
          production.bytes += chunk.audio.length;
          if (production.bytes > REPLY_SPEECH_MAX_AUDIO_BYTES - WAV_HEADER_BYTES) throw new SpeechSynthesisFailure('TOO_LARGE', true, true);
          production.chunks.push(chunk.audio);
          for (const listener of [...production.listeners]) listener();
        }
        clearTimeout(stallTimer);
        if (stalled) throw new SpeechSynthesisFailure('TIMEOUT', true, true);
        const result = await session.result;
        if (!started) throw new SpeechSynthesisFailure('EMPTY', false, true);
        if ((result.pcmSampleRate ?? REPLY_SAMPLE_RATE) !== REPLY_SAMPLE_RATE) throw new SpeechSynthesisFailure('MALFORMED', true, true);
        return { kind: 'PRODUCED', usage: result.usage };
      } catch (error) {
        void session.result.catch(() => undefined);
        // The stall watchdog's own abort surfaces from the adapter as a cancellation: it is the segment's TIMEOUT.
        throw stalled && !this.signal.aborted ? new SpeechSynthesisFailure('TIMEOUT', true, true) : error;
      }
    } catch (error) {
      const failure = error instanceof SpeechSynthesisFailure ? error : new SpeechSynthesisFailure('MALFORMED', true, true);
      this.deps.route.admission.recordFailure(failure);
      return {
        kind: 'FAILED',
        failure: failure.kind,
        retryable: failure.retryable && production.bytes === 0,
        retryAfterMs: failure.retryAfterMs,
        ledger: !failure.providerReached ? 'CANCELLED_BEFORE_PROVIDER' : failure.audioStarted || production.bytes > 0 ? 'UNKNOWN' : 'FAILED',
      };
    } finally {
      clearTimeout(stallTimer);
      this.signal.removeEventListener('abort', onAbort);
      controller.abort();
    }
  }

  // ------------------------------------------------------------------ the downlink, in order
  /** The production of segment `index` once it exists; null when that segment will never be spoken. */
  private async productionAt(index: number): Promise<Production | null> {
    for (;;) {
      if (index >= this.stopAt || this.signal.aborted) return null;
      const production = this.productions[index];
      if (production) return production;
      if (this.generation && index >= this.segments.length) return null;
      await this.waitChange();
    }
  }

  private async emit(): Promise<void> {
    let encoder: OpusPacketEncoder | null = null;
    let pieceStartMs = 0;
    try {
      for (let index = 0; ; index += 1) {
        const production = await this.productionAt(index);
        if (!production) break;
        const segment = this.segments[index]!;
        // 0323: made, and not yet sent when they took it back: it is not sent.
        const takenBack = () => segment.use?.stands() === false;
        if (segment.first) pieceStartMs = this.producedMs;
        encoder ??= new OpusPacketEncoder(DOWNLINK_OPUS.rate, DOWNLINK_OPUS.bitrate);
        let consumed = 0;
        let carry: Buffer = Buffer.alloc(0);
        for (;;) {
          while (consumed < production.chunks.length && !takenBack()) {
            carry = this.sendFrames(encoder, Buffer.concat([carry, production.chunks[consumed]!]), false);
            consumed += 1;
          }
          if (this.signal.aborted || production.settled !== null || takenBack()) break;
          await new Promise<void>((resolve) => {
            const done = () => {
              production.listeners.delete(done);
              this.waiters.delete(done);
              resolve();
            };
            production.listeners.add(done);
            this.waiters.add(done);
          });
        }
        if (consumed < production.chunks.length) this.stopAt = Math.min(this.stopAt, index);
        if (this.signal.aborted || production.settled !== 'READY' || consumed < production.chunks.length) break;
        // The segment's last partial frame is completed with silence: every packet is a whole 20 ms.
        if (carry.length > 0) this.sendFrames(encoder, carry, true);
        if (segment.last) this.register(segment.piece, pieceStartMs, this.producedMs);
      }
    } finally {
      encoder?.close();
      this.emitEnded = true;
      void this.maybeFinish();
    }
  }

  private sendFrames(encoder: OpusPacketEncoder, pcm: Buffer, pad: boolean): Buffer {
    let offset = 0;
    while (pcm.length - offset >= FRAME_BYTES) {
      this.sendPacket(encoder.encode(pcm.subarray(offset, offset + FRAME_BYTES)));
      offset += FRAME_BYTES;
    }
    const rest = pcm.subarray(offset);
    if (!pad || rest.length === 0) return Buffer.from(rest);
    const frame = Buffer.alloc(FRAME_BYTES);
    rest.copy(frame);
    this.sendPacket(encoder.encode(frame));
    return Buffer.alloc(0);
  }

  private sendPacket(packet: Buffer): void {
    if (this.signal.aborted) return;
    const chunkSeq = this.emitted.length;
    this.emitted.push(packet);
    // Task 10: a held reply keeps what it produces; `resume` sends it.
    if (this.held) return;
    // Task 11: the reply never starts over the person: before its first packet is sent, what it produces is kept.
    if (this.withholdStart()) return;
    // The person is no longer speaking and the start is still kept: it goes now, whole, this packet included.
    if (this.withheld) {
      this.releaseWithheld();
      return;
    }
    this.transmit(chunkSeq);
  }

  /** One produced packet towards the phone; the first one fixes when the reply's audio began. */
  private transmit(chunkSeq: number): void {
    if (chunkSeq === 0) {
      this.firstSentAt = this.deps.now();
      this.deps.observe({ kind: 'FIRST_AUDIO', callTurnIndex: this.callTurnIndex, at: this.firstSentAt });
    }
    this.pace(chunkSeq);
    this.sentForPlayout(chunkSeq);
    this.deps.channel.sendReplyAudio({ callTurnIndex: this.callTurnIndex, chunkSeq, offsetMs: chunkSeq * AUDIO_PACKET_MS, packet: this.emitted[chunkSeq]! });
  }

  /**
   * RECOVERY-01 Task 11 (final call reliability, audio continuity): whether packet `chunkSeq` left the server in time to be
   * played without a gap, judged on the server's own send instants: from the first packet sent (or the last resume, or the
   * last late packet) every later one is due one packet length after the one before it. A packet sent more than
   * DOWNLINK_LATE_MS after it was due means the phone had nothing to play for that long (a gap the person hears). Counted
   * per reply and signalled once at its end (a closed label, never a duration or a word).
   */
  private pace(chunkSeq: number): void {
    const now = this.deps.now();
    if (this.paceBase === null) {
      this.paceBase = { at: now, chunk: chunkSeq };
      return;
    }
    const due = this.paceBase.at + (chunkSeq - this.paceBase.chunk) * AUDIO_PACKET_MS;
    if (now - due > DOWNLINK_LATE_MS) {
      this.lateSends += 1;
      this.paceBase = { at: now, chunk: chunkSeq };
    }
  }

  /** INTEL-LIVE-01 CP1: the produced pieces the phone confirmed it played to their end, each once, in order. */
  private reportHeard(): void {
    const heard = this.deps.heard;
    if (!heard || this.clockStartMs === null) return;
    for (; this.heardPieces < this.pieceRanges.length; this.heardPieces += 1) {
      const range = this.pieceRanges[this.heardPieces]!;
      if (range.endMs > this.markMs) return;
      try {
        const startChunk = Math.floor(range.startMs / AUDIO_PACKET_MS);
        const endChunk = Math.max(startChunk, Math.ceil(range.endMs / AUDIO_PACKET_MS) - 1);
        heard(this.pieceTexts[range.piece]!, this.clockStartMs + range.startMs + this.shiftAt(startChunk), this.clockStartMs + range.endMs + this.shiftAt(endChunk));
      } catch {
        // The attention lane never breaks the reply.
      }
    }
  }

  /** A whole piece was produced: its visible text and its range in the reply, registered in order. */
  private register(piece: number, startMs: number, endMs: number): void {
    if (endMs > startMs) this.pieceRanges.push({ piece, startMs, endMs });
    this.reportHeard();
    const text = this.pieceTexts[piece]!;
    const channel = this.deps.channel;
    this.registrations = this.registrations.then(async () => {
      if (this.registrationFailed) return;
      const outcome = await this.deps.store.registerSegment({
        userId: channel.userId, callId: channel.callId, epoch: channel.epoch, callTurnIndex: this.callTurnIndex, seq: piece, text, startMs, endMs,
        terms: callRetrievalTerms(text),
      }).catch(() => 'UNAVAILABLE');
      // A piece that is not registered ends the stored text there (the audio stays the record of what was heard).
      if (outcome !== 'REGISTERED') this.registrationFailed = true;
    });
  }

  // ------------------------------------------------------------------ finish and close
  private async maybeFinish(): Promise<void> {
    // An interrupted reply is never finished (see `interrupt`): its close keeps what was heard.
    // Task 11: nor one whose start is withheld: it is finished once it starts, or closed by the turn the person is saying.
    if (this.interrupted || this.held || this.withheld) return;
    if (this.finishing || !this.generation || !this.emitEnded || this.running > 0) return;
    this.finishing = true;
    this.settling += 1;
    try {
      await this.finishNow();
    } finally {
      this.settling -= 1;
    }
  }

  private async finishNow(): Promise<void> {
    await this.registrations;
    const producedMs = this.producedMs;
    const state: GenerationEnd = producedMs === 0 ? 'FAILED'
      : this.generation === 'COMPLETE' && !this.segmentFailed && this.stopAt === Number.POSITIVE_INFINITY && !this.signal.aborted ? 'COMPLETE'
        : 'WITHHELD_TAIL';
    // CTKL-01 (QAN-BL-VOICE-10): nothing of the reply could be spoken - the recovery line for WHY tells the person at once,
    // before (and whatever) the database answers. RECOVERY-01 Task 9.1: speech lost part-way (a segment could not be
    // synthesized inside its budget) is not left as silence either: the line for SPEECH follows the spoken audio.
    // RECOVERY-01 Task 11: a voice the provider refused for capacity is not a connection problem (CALL-R-01); it is said as
    // the temporary problem it is (SPEECH_BUSY -> CALL-R-03). Only the segment that ended the audio (the earliest failed)
    // decides it: a later segment refused for pace while an earlier one failed otherwise says nothing about the cause.
    const speechCause = this.firstSpeechFailure?.capacity === true ? 'SPEECH_BUSY' : 'SPEECH';
    if (producedMs === 0) this.sendFailureLine(this.generation === 'FAILED' ? this.generationFailure ?? 'UNKNOWN' : speechCause);
    else if (this.segmentFailed) this.sendFailureLine(speechCause);
    const channel = this.deps.channel;
    const finished = await this.settleRetrying('finish', async () => {
      const outcome = await this.deps.store.finishGeneration({
        userId: channel.userId, callId: channel.callId, epoch: channel.epoch, callTurnIndex: this.callTurnIndex, state, producedMs,
      }).catch(() => 'UNAVAILABLE');
      return outcome === 'FINISHED' || outcome === 'ALREADY_FINISHED';
    });
    if (!finished) return;
    this.finished = { state, producedMs };
    // Nothing of the reply could be spoken: the exchange closes FAILED (the line, if any, already played).
    if (producedMs === 0) await this.closeWith('GENERATION_FAILED');
    else await this.maybeClosePlayedOut();
  }

  /**
   * One authority step (the finish, the close), retried on the bounded schedule while the exchange is still this reply's
   * to settle (not interrupted, not closed elsewhere). True once it succeeded.
   */
  private async settleRetrying(step: 'finish' | 'close', attempt: () => Promise<boolean>): Promise<boolean> {
    const sleep = this.deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    for (let tried = 0; ; tried += 1) {
      if (this.interrupted || this.closed) return false;
      if (await attempt()) return true;
      if (tried >= SETTLE_RETRY_DELAYS_MS.length) {
        this.deps.signal(step, 'unavailable');
        return false;
      }
      await sleep(SETTLE_RETRY_DELAYS_MS[tried]!);
    }
  }

  private async maybeClosePlayedOut(): Promise<void> {
    if (!this.finished || this.finished.producedMs === 0 || this.markMs < this.finished.producedMs) return;
    await this.closeWith('PLAYED_OUT');
  }

  private async closeWith(reason: CloseReason): Promise<void> {
    if (this.closing || this.closed) return;
    this.closing = true;
    this.settling += 1;
    try {
      await this.closeNow(reason);
    } finally {
      this.settling -= 1;
    }
  }

  private async closeNow(reason: CloseReason): Promise<void> {
    const channel = this.deps.channel;
    // CTKL-01 (QAN-BL-VOICE-10): an exchange whose close cannot be made now is retried on the bounded schedule, never left
    // open by one failed read.
    await this.settleRetrying('close', async () => {
      // S3: an exchange is never closed without its stored Safety (the authority refuses it); recovered here first when the
      // generation failed before storing it.
      if (this.deps.ensureSafety && !(await this.settleSafety())) {
        this.deps.signal('close', 'safety_unsettled');
        return false;
      }
      // The ANDEEL track holds what was confirmed before the close reads it (the heard mark is bounded by it).
      await channel.settleAndeelTrack();
      const result = await this.deps.store.close({
        userId: channel.userId, callId: channel.callId, epoch: channel.epoch, callTurnIndex: this.callTurnIndex, reason, assistantTurnId: randomUUID(),
        eventId: randomUUID(),
      }).catch(() => null);
      if (result && (result.outcome === 'CLOSED' || result.outcome === 'ALREADY_CLOSED') && result.deliveryState) {
        this.abort();
        this.announceEnd(result.deliveryState);
        return true;
      }
      return false;
    });
    this.closing = false;
  }

  /**
   * The recovery line's packets as REPLY_AUDIO of this exchange, once: from chunkSeq 0 when the reply produced none, and
   * (RECOVERY-01 Task 9.1) right after the reply's last packet when its speech was lost part-way. Never over the person,
   * never when the exchange is already closed or interrupted; nothing when none fits.
   */
  private sendFailureLine(cause: CallRecoveryCause): void {
    if (this.interrupted || this.closed || this.failurePackets.length > 0) return;
    const tail = this.emitted.length > 0;
    const line = this.deps.failureLine?.(cause) ?? null;
    if (!line || line.packets.length === 0) {
      this.deps.signal('failure_line', cause === 'INTERRUPTED' ? 'not_applicable' : 'none');
      return;
    }
    const packets = line.packets;
    for (const packet of packets) {
      const chunkSeq = this.emitted.length + this.failurePackets.length;
      this.failurePackets.push(packet);
      this.sentForPlayout(chunkSeq);
      this.deps.channel.sendReplyAudio({ callTurnIndex: this.callTurnIndex, chunkSeq, offsetMs: chunkSeq * AUDIO_PACKET_MS, packet });
    }
    this.deps.observe({ kind: 'FAILURE_LINE', callTurnIndex: this.callTurnIndex, chunks: packets.length, at: this.deps.now(), line: line.id, cause });
    this.deps.signal('failure_line', tail ? 'played_after_speech' : 'played');
  }

  private announceEnd(deliveryState: DeliveryState): void {
    if (this.closedState) return;
    this.closedState = deliveryState;
    // Task 11: a reply closed while its start was withheld sent the phone nothing (its kept packets are not counted).
    const chunks = (this.withheld ? 0 : this.emitted.length) + this.failurePackets.length;
    this.deps.channel.send({ type: 'REPLY_END', callTurnIndex: this.callTurnIndex, chunks, deliveryState });
    // Task 11: a reply whose audio was sent says once whether it left the server at the pace it plays.
    if (this.paceBase !== null) this.deps.signal('downlink', this.lateSends > 0 ? 'starved' : 'continuous');
    this.deps.observe({ kind: 'REPLY_END', callTurnIndex: this.callTurnIndex, at: this.deps.now(), deliveryState, chunks });
  }
}
