import type { LiveCallAttentionDelivery, LiveCallAttentionDisclosure } from '../call-turn/live-call-attention.port';
import type { RefusalReason, ServerMessage } from './live-call.protocol';

/**
 * S8B-05 CP1 / CP2 — where a live call's decoded uplink goes: PCM s16le mono 16 kHz, the recognizer's input (D-C1), in capture
 * order, and where the phone's PLAYOUT confirmations go.
 *
 * CP1 bound the null sink below: it kept nothing and sent nothing anywhere. CP2 binds the call turn engine
 * (`voice/call-turn/`) here when a realtime recognizer and the conversation are composed: endpointing, the committed user
 * turn, ANDEEL's spoken reply (REPLY_AUDIO) and the playout truth. This directory stays provider-free: the engine reaches
 * the socket, the tracks and the connection's identity only through the channel below.
 */
export const LIVE_CALL_SPEECH_SINK = Symbol('LIVE_CALL_SPEECH_SINK');

/** One reply packet towards the phone (REPLY_AUDIO, Opus 24 kHz, 20 ms). */
export interface ReplyAudioPacket {
  readonly callTurnIndex: number;
  readonly chunkSeq: number;
  readonly offsetMs: number;
  readonly packet: Buffer;
}

/** The connection's side of a call turn engine: its identity, its socket and its two recording tracks. */
export interface LiveCallTurnChannel {
  readonly userId: string;
  readonly callId: string;
  readonly sessionId: string;
  readonly epoch: number;
  /** RECOVERY-01 Task 11: the protocol version this connection negotiated at its upgrade (1 – 4); absent: 1. */
  readonly protocolVersion?: number;
  /**
   * CTKL-01 (D-CTKL-05): the person's validated IANA zone from the upgrade's `X-Andeel-Time-Zone` header, or absent (the
   * call's grounded reading context is then read in UTC). Never logged.
   */
  readonly timeZone?: string;
  /** The person's current access token (refreshed by TOKEN_REFRESH): owner-scoped reads only, never logged. */
  accessToken(): string;
  /**
   * The call's clock now: the capture instant of the latest uplink packet received; while the phone is muted (it captures
   * on, but sends nothing) that instant carried on by the time that passed, so what is heard meanwhile is placed truly.
   */
  latestCaptureMs(): number;
  /** Writes what the USER track has taken and answers its durable end; null when the track can no longer be written. */
  settleUserTrack(): Promise<number | null>;
  /** The ANDEEL track's accepted end (the next confirmed packet's clock instant). */
  andeelEndMs(): number;
  /** A NOT_SPEAKING gap on the ANDEEL track up to `endMs`. */
  andeelSilence(endMs: number): void;
  /** One confirmed reply packet on the ANDEEL track at `clockMs` (contiguous with what it holds). */
  andeelAppend(packet: Buffer, clockMs: number): void;
  /** Writes what the ANDEEL track has taken and answers its durable end; null when it can no longer be written. */
  settleAndeelTrack(): Promise<number | null>;
  send(message: ServerMessage): void;
  sendReplyAudio(packet: ReplyAudioPacket): void;
  /**
   * RECOVERY-01 Task 10 (reversible interruption): REPLY_RESUME towards a phone that negotiated protocol v4. Absent, or
   * false, on any other connection: the reply the phone cut can then never be played on, and a barge-in is final at once.
   */
  resumeReply?(callTurnIndex: number, fromChunkSeq: number): boolean;
  /** True when this connection's phone can be told to resume a reply it cut (protocol v4). */
  canResumeReply?(): boolean;
  /** INTEL-LIVE-01 CP2: the call's attention towards the phone, on a v3 connection only (else NOT_LISTENING). Never awaited. */
  discloseAttention?(disclosure: LiveCallAttentionDisclosure): LiveCallAttentionDelivery;
  /**
   * ISR-01 DEC-02: the recognizer gave words (an INTERIM or a FINAL with text): the person is speaking, so the call's
   * conversational-silence clock starts again from zero. Synchronous, never awaited; nothing is carried (no word, no instant).
   */
  conversationActivity?(): void;
  /**
   * ISR-01 G2 Closure §5 (the PO's Final Decisions, 2026-12-15): the call's speech recognizer failed and could not be
   * recovered inside this connection within its bounded attempts. ANDEEL cannot understand the person, and the VAD is
   * never a permanent substitute: the connection ends the call through its server end (reason FAILED). Synchronous, never
   * awaited; nothing is carried.
   */
  recognitionLost?(): void;
}

/**
 * ISR-01 DEC-02 (docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_DEC02_CALL_SILENCE_COMPATIBILITY_v1.md):
 * what the speech stream says about the conversation now, for the connection's conversational-silence clock. A reading
 * only: it changes nothing in the turn, the queue, the permits or the latency.
 *   ACTIVE   somebody is active: recognised speech not yet in a turn, a turn waiting (a held retry included), a reply being
 *            generated, awaited, sent or played (ISR-01 DEC-20: played only up to the time-bound of the audio sent, so a
 *            lost playout-end confirmation never holds it), or a technical delay (the recognizer opening). With the
 *            recognizer failed (DEC-20), the server's own VAD stands in for it: sound it hears may be speech unheard. The
 *            clock is held at zero and starts from zero once this ends.
 *   HEARING  sound is arriving that the recognizer may still give words for (an utterance younger than its first-words
 *            window), with no word yet. Not activity: the clock is not reset; only no end is decided over it.
 *   QUIET    nobody is active.
 */
export type LiveCallConversationState = 'ACTIVE' | 'HEARING' | 'QUIET';

/**
 * ISR-01 DEC-20: what the connection knows that the stream does not, for the same reading. `muted`: the phone said MUTE, so
 * no uplink arrives (audio while muted is a violation) and nothing the person says can be heard. What waits only on the
 * person's uplink (an open utterance, words awaiting its commit silence, a reply held for a speech onset) cannot move on
 * while muted and is not activity (DEC-20: MUTE is not conversational activity). ANDEEL's own activity still is.
 */
export interface LiveCallConversationReading {
  readonly muted?: boolean;
}

/** A PLAYOUT the engine judged: APPLIED, IGNORED (older, duplicate or after the close: P1 / P3), or a VIOLATION. */
export type PlayoutVerdict = 'APPLIED' | 'IGNORED' | 'VIOLATION';

/** S8B-05 CP4: a TEXT_TURN's outcome: its USER turn committed (once, by its clientTurnId), or refused with a reason. */
export type TextTurnVerdict = { readonly kind: 'COMMITTED' } | { readonly kind: 'REFUSED'; readonly reason: RefusalReason };

export interface LiveCallSpeechStream {
  /** One decoded 20 ms frame at its capture instant. Never awaited on the audio path. */
  push(pcm16k: Buffer, captureMs: number): void;
  /** A PLAYOUT confirmation of the reply `callTurnIndex` (CP2). */
  playout(input: { readonly callTurnIndex: number; readonly chunkSeq: number; readonly playedMs: number }): Promise<PlayoutVerdict>;
  /** S8B-05 CP4 (P4): the person began to speak over ANDEEL's reply `callTurnIndex` at `captureMs` (the call's clock). */
  bargeIn(input: { readonly callTurnIndex: number; readonly captureMs: number }): Promise<'APPLIED' | 'IGNORED'>;
  /**
   * R3 WP1: the phone said MUTE (true) or UNMUTE (false). While muted no `push` comes, so a reply that waits for the
   * person's sound (held for an onset, or its start withheld) is decided at once from what was already heard: their turn,
   * or nothing and the reply plays on. Synchronous, never awaited.
   */
  uplinkMuted?(muted: boolean): void;
  /** S8B-05 CP4 (D-05-07, P4): a message typed during the call; settles once its USER turn is committed, or refused. */
  textTurn(input: { readonly clientTurnId: string; readonly text: string }): Promise<TextTurnVerdict>;
  /**
   * S8B-05 CP4: the connection is going (not ended): what the person said is committed while the connection still holds
   * the call, before its tracks close (no lost words); bounded in time. Then `close`.
   */
  drain(): Promise<void>;
  close(): void;
  /** ISR-01 DEC-02: the conversation's state now (absent: QUIET, a stream that reports no one active). A reading only. */
  conversationState?(reading?: LiveCallConversationReading): LiveCallConversationState;
}

export interface LiveCallSpeechSink {
  open(channel: LiveCallTurnChannel): LiveCallSpeechStream;
}

/** No engine composed: the decoded audio stops here and a PLAYOUT has nothing to confirm. */
export const NULL_LIVE_CALL_SPEECH_SINK: LiveCallSpeechSink = Object.freeze({
  open: (): LiveCallSpeechStream => ({
    push: () => undefined, playout: async () => 'IGNORED' as const, bargeIn: async () => 'IGNORED' as const,
    textTurn: async () => ({ kind: 'REFUSED' as const, reason: 'UNAVAILABLE' as const }), drain: async () => undefined, close: () => undefined,
  }),
});
