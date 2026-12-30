import { isUplinkPacket, OpusPacketDecoder } from './codec/opus-codec';
import {
  AUDIO_PACKET_MS, decodeAudioFrame, encodeReplyAudioFrame, encodeServerMessage, LIVE_CALL_CLOSE, LIVE_CALL_LIMITS, parseClientMessage, type CallEndReason,
  type CallState, type ClientMessage, type RefusalReason, type ServerMessage,
} from './live-call.protocol';
import type { LiveCallSpeechSink, LiveCallSpeechStream, LiveCallTurnChannel, ReplyAudioPacket } from './live-call-speech.port';
import type { ClockMarkRegistration, LiveCallClockMarks } from './live-call.clock-marks';
import {
  encodeServerMessageV2, LIVE_CALL_PROTOCOL_V2, parseClientMessageV2, type ClientMessageV2, type HelloV2, type ServerMessageV2,
} from './live-call.protocol-v2';
import {
  ATTENTION_OUTBOUND_LIMIT_BYTES, attentionStateFrames, encodeServerMessageV3, LIVE_CALL_PROTOCOL_V3, parseClientMessageV3, type ClientMessageV3,
  type HelloV3,
} from './live-call.protocol-v3';
import { encodeServerMessageV4, LIVE_CALL_PROTOCOL_V4, parseClientMessageV4 } from './live-call.protocol-v4';
import type { LiveCallAttentionDelivery, LiveCallAttentionDisclosure } from '../call-turn/live-call-attention.port';
import type { LiveCallStore, TrackState } from './live-call.store';
import { UserTrackWriter, type CallSegmentMedia, type WriterFailure } from './recording/user-track-writer';

type HeartbeatAnswer = Awaited<ReturnType<LiveCallStore['heartbeat']>>;

/**
 * RECOVERY-01 Task 9.1, Directive v1.4 §3 (QAN-BL-VOICE-16): the server's own admission of audio waiting in a connection's
 * inbox. Not a protocol limit (LIVE_CALL_LIMITS is frozen and the phone's twin is unchanged; 4005 OVERLOADED keeps its
 * meaning). Before v1.4 audio and control shared one 150-item bound (frameBurst, "three seconds"), and the phone's resend
 * after a resume (resendBufferMs, about 100 frames) left about one second for a database answer: an answer of 1.0 - 1.3 s
 * on a loaded host closed healthy resumed connections 4005 in a cascade. The audio bound is now derived from what can
 * actually stand in front of audio: the resend window plus the activation's two call-authority answers in sequence
 * (activate, then the lease read whose `endsAt` the ACTIVE STATE carries), each bounded by the server RPC timeout
 * (SERVICE_ROLE_RPC_DEFAULT_TIMEOUT_MS, 5 000 ms). A slow but answering database never closes the call; audio that keeps
 * arriving past every bounded wait still does. The periodic lease renewal no longer waits in front of audio at all.
 */
export const LIVE_CALL_ADMISSION = Object.freeze({
  /** The server RPC timeout that bounds each call-authority answer (pinned to SERVICE_ROLE_RPC_DEFAULT_TIMEOUT_MS by test). */
  callAuthorityAnswerMs: 5_000,
  maxQueuedAudioMs: LIVE_CALL_LIMITS.resendBufferMs + 2 * 5_000,
  /** The memory bound of that waiting audio, whatever its packets' size. */
  maxQueuedAudioBytes: 512 * 1024,
});

/**
 * ISR-01 DEC-02 (the Product Owner's Stage 1 completion decisions; the compatibility note
 * docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_DEC02_CALL_SILENCE_COMPATIBILITY_v1.md): the live call
 * ends after this much REAL two-sided silence, through the same server end as the 60-minute maximum (`SERVER_ENDED`, not at
 * the maximum length): no new end reason, no new message, no notice. A governed server value, not a protocol limit:
 * LIVE_CALL_LIMITS is frozen with the phone's twin and its document (a change there is a new protocol version), and the
 * phone needs nothing of it (its approved STOPPED notice already answers a SERVER_ENDED before the maximum). It has
 * nothing to do with LIVE_CALL_LIMITS.silenceTimeoutMs (no frame for 3 s: the connection is lost), which is unchanged.
 */
export const LIVE_CALL_CONVERSATION_SILENCE = Object.freeze({
  /** Five minutes in which nobody is active (DEC-02). */
  conversationSilenceEndMs: 300_000,
  /**
   * How often the clock reads the speech stream's state while it runs (a reading only). The end itself falls exactly at
   * the silence's end: the last reading is armed for what is left.
   */
  conversationProbeMs: 1_000,
});

/** What a connection needs from its socket (the RFC 6455 gateway, or a test double). */
export interface CallTransport {
  sendText(text: string): void;
  /** S8B-05 CP2: one binary frame towards the phone (REPLY_AUDIO). */
  sendBinary(frame: Buffer): void;
  close(code: number, reason: string): void;
  /** Bytes queued towards the phone and not yet written. */
  readonly bufferedBytes: number;
  /** RB-2 / M-2: the subprotocol the upgrade selected (absent: v1). */
  readonly subprotocol?: string;
}

export interface CallClock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const REAL_CLOCK: CallClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => {
    const t = setTimeout(fn, ms);
    t.unref?.();
    return t;
  },
  clearTimeout: (handle) => clearTimeout(handle as NodeJS.Timeout),
};

export interface CallConnectionDeps {
  readonly store: LiveCallStore;
  readonly media: CallSegmentMedia;
  readonly speech: LiveCallSpeechSink;
  /** Re-validates a refreshed access token (the same Supabase check as the upgrade). */
  readonly authenticate: (authorization: string) => Promise<{ userId: string }>;
  readonly registry: LiveCallRegistry;
  readonly clock: CallClock;
  readonly signal: (operation: string, outcome: string) => void;
  /** S8B-05 CP3 (O3b as amended by DEC-R1-1): the call analysis worker's in-memory kick once the call is ACTIVE. */
  readonly analysisKick?: (sessionId: string) => void;
  /** RB-2 / M-2 (protocol v2 only): the instance's clock-mark slots. */
  readonly clockMarks?: LiveCallClockMarks;
  /** RECOVERY-01 Task 9.1 v1.4 §5: opens the call's provider connections when the call starts; never awaited. */
  readonly warmProvider?: () => void;
}

/** The connections this instance holds, by call: a resume here takes over from the older one (it is fenced). */
export class LiveCallRegistry {
  private readonly byCall = new Map<string, LiveCallConnection>();

  holder(callId: string): LiveCallConnection | undefined {
    return this.byCall.get(callId);
  }

  hold(callId: string, connection: LiveCallConnection): void {
    this.byCall.set(callId, connection);
  }

  release(callId: string, connection: LiveCallConnection): void {
    if (this.byCall.get(callId) === connection) this.byCall.delete(callId);
  }

  get size(): number {
    return this.byCall.size;
  }

  all(): LiveCallConnection[] {
    return [...this.byCall.values()];
  }
}

type Phase = 'AWAIT_HELLO' | 'CONNECTING' | 'ACTIVE' | 'CLOSING' | 'CLOSED';

const REFUSAL_OF: Readonly<Record<string, RefusalReason>> = {
  COMMAND_CONFLICT: 'COMMAND_CONFLICT', NOT_FOUND: 'NOT_FOUND', SESSION_NOT_ACTIVE: 'SESSION_NOT_ACTIVE', NOT_AVAILABLE_NOW: 'NOT_AVAILABLE_NOW',
  CONSENT_REQUIRED: 'CONSENT_REQUIRED', ALREADY_IN_CALL: 'ALREADY_IN_CALL', CAPACITY_FULL: 'CAPACITY_FULL', OTHER_DEVICE: 'OTHER_DEVICE',
  FENCED: 'FENCED',
};

/** The token's own expiry (`exp`, read for scheduling only: its validity is the Supabase check), else a short fallback. */
export function tokenDeadline(accessToken: string, now: number): number {
  const fallback = now + LIVE_CALL_LIMITS.tokenFallbackLifetimeMs;
  const payload = accessToken.split('.')[1];
  if (!payload) return fallback;
  try {
    const exp = (JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: unknown }).exp;
    return typeof exp === 'number' && Number.isFinite(exp) ? Math.min(exp * 1000, now + 24 * 3600_000) : fallback;
  } catch {
    return fallback;
  }
}

/** A token bucket: `rate` per second, at most `burst` at once. */
class Bucket {
  private tokens: number;
  private at: number;

  constructor(private readonly rate: number, private readonly burst: number, now: number) {
    this.tokens = burst;
    this.at = now;
  }

  take(now: number): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * this.rate);
    this.at = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/**
 * S8B-05 CP1 — one phone's connection to its live call (protocol v1, `live-call.protocol.ts`). It holds no truth of its
 * own: the call authority (migration 0189) decides begin, activation, epoch, resume and end; this object only carries
 * them out for one socket.
 *
 *   - one message at a time, in arrival order (a promise chain), with every queue and rate bounded;
 *   - CONNECTING until the call's first audio arrives, then ACTIVE: started_at and the recording open together;
 *   - the USER track gets the packets as received, with honest MUTED / RECONNECTION gaps (UserTrackWriter);
 *   - the decoded 16 kHz PCM goes to the speech sink (CP1: none);
 *   - a lost connection never ends a call and never becomes a new one: it suspends the call (RECONNECTING for the
 *     grace) after flushing what it received; a fenced connection (a newer epoch exists) changes nothing at all;
 *   - (CP1) CP2 / CP4 messages were answered REFUSED NOT_SUPPORTED_YET; CP4 applies the last of them;
 *   - no audio, transcript, token or identifier is logged.
 *
 * S8B-05 CP2: the speech sink is the call turn engine when one is composed. It receives the decoded uplink and the
 * phone's PLAYOUT confirmations, and reaches this connection only through its channel: TURN_COMMITTED, REPLY_AUDIO and
 * REPLY_END go out on this socket, and the ANDEEL track (the reply audio confirmed playing) is written beside the USER
 * track on the same clock, under the same epoch. A PLAYOUT is applied, or ignored when older, repeated or late (P1 / P3),
 * and ACKed either way.
 *
 * S8B-05 CP4: BARGE_IN and TEXT_TURN are applied (no message is NOT_SUPPORTED_YET any more): a barge-in is ACKed once its
 * onset is recorded; a typed turn is ACKed once committed, or REFUSED with the reason it was not. A connection that is
 * lost, or handed over to the same phone's new connection, first drains its speech (the turns it heard are committed).
 */
export class LiveCallConnection {
  private phase: Phase = 'AWAIT_HELLO';
  private inbox: Promise<void> = Promise.resolve();
  /** Control messages and the connection's own work waiting in the inbox (bounded by frameBurst). */
  private queued = 0;
  /** RECOVERY-01 Task 9.1 v1.4 (QAN-BL-VOICE-16): audio frames waiting in the inbox, and their bytes (their own bounds). */
  private queuedAudio = 0;
  private queuedAudioBytes = 0;
  private callId: string | null = null;
  private clientInstanceId: string | null = null;
  private epoch: number | null = null;
  private startedAt: string | null = null;
  private recordingId: string | null = null;
  private endsAt: number | null = null;
  private writer: UserTrackWriter | null = null;
  /** S8B-05 CP2: the ANDEEL track writer (the reply audio the phone confirmed playing). */
  private andeel: UserTrackWriter | null = null;
  private sessionId: string | null = null;
  /** The capture instant of the latest uplink packet taken (the call's clock), for the reply's clock start. */
  private latestCaptureMs = 0;
  private decoder: OpusPacketDecoder | null = null;
  private speech: LiveCallSpeechStream | null = null;
  private lastSeq: number | null = null;
  private lastMsgId = 0;
  private muted = false;
  /** R3 WP1: while muted, where the phone's capture clock stood at the MUTE and when (it runs on, and sends nothing). */
  private mutedClock: { readonly captureMs: number; readonly at: number } | null = null;
  private muteSeen = false;
  private resumedGap = false;
  /** A newer connection of the same phone is taking the call on this instance: what was received is being written. */
  private handingOver = false;
  private fenced = false;
  private ended = false;
  /** A violation or overload was seen: nothing more is processed; the loss is already queued. */
  private doomed = false;
  private lastInboundAt: number;
  private readonly frames: Bucket;
  private readonly controls: Bucket;
  private readonly timers = new Map<string, unknown>();
  private readonly endingNotices = new Set<number>();
  /** RB-2 / M-2: v2 was negotiated; only then is a CLOCK_MARK ever sent or a MARK_ECHO accepted. */
  private readonly v2: boolean;
  /**
   * INTEL-LIVE-01 CP2 (D-3): v3 was negotiated: v2's clock marks, plus the call's attention (ATTENTION, ATTENTION_STATE).
   * Only then is an attention frame ever sent; a v1 or v2 phone is never sent one.
   */
  private readonly v3: boolean;
  /** RECOVERY-01 Task 10: v4 was negotiated: all of v3, plus REPLY_RESUME (the reversible interruption). */
  private readonly v4: boolean;
  private marks: ClockMarkRegistration | null = null;
  /** ISR-01 DEC-02: when the conversational-silence clock last started from zero (read while the call is ACTIVE here). */
  private quietSince = 0;
  /** ISR-01 DEC-02: the speech stream said ACTIVE at the clock's last reading (its end starts the clock from zero). */
  private streamWasActive = false;

  constructor(
    private readonly transport: CallTransport,
    private readonly userId: string,
    tokenExpiresAt: number,
    private readonly deps: CallConnectionDeps,
    /** The person's current access token (the upgrade's, then each TOKEN_REFRESH): owner reads of the call turn engine. */
    private accessToken = '',
    /** CTKL-01 (D-CTKL-05): the person's validated IANA zone from the upgrade, or undefined (the context is read in UTC). */
    private readonly timeZone?: string,
  ) {
    const now = deps.clock.now();
    this.v2 = transport.subprotocol === LIVE_CALL_PROTOCOL_V2;
    this.v4 = transport.subprotocol === LIVE_CALL_PROTOCOL_V4;
    this.v3 = this.v4 || transport.subprotocol === LIVE_CALL_PROTOCOL_V3;
    this.lastInboundAt = now;
    this.frames = new Bucket(LIVE_CALL_LIMITS.framesPerSecond, LIVE_CALL_LIMITS.frameBurst, now);
    this.controls = new Bucket(LIVE_CALL_LIMITS.controlPerSecond, LIVE_CALL_LIMITS.controlPerSecond, now);
    this.arm('silence', LIVE_CALL_LIMITS.silenceTimeoutMs, () => this.checkSilence());
    this.armToken(tokenExpiresAt);
  }

  get state(): Phase {
    return this.phase;
  }

  // ------------------------------------------------------------------ inbound
  onText(text: string): void {
    if (!this.admit(true, 0)) return;
    const message = this.v4 ? parseClientMessageV4(text) : this.v3 ? parseClientMessageV3(text) : this.v2 ? parseClientMessageV2(text) : parseClientMessage(text);
    if (!message) {
      this.violation();
      return;
    }
    this.enqueue(() => this.handle(message));
  }

  onBinary(frame: Buffer): void {
    if (!this.admit(false, frame.length)) return;
    this.queuedAudio += 1;
    this.queuedAudioBytes += frame.length;
    this.enqueue(() => {
      this.queuedAudio -= 1;
      this.queuedAudioBytes -= frame.length;
      return this.handleAudio(frame);
    }, true);
  }

  /** The socket closed or failed underneath (not by this object). */
  onTransportClosed(): void {
    if (this.phase === 'CLOSED' || this.phase === 'CLOSING') return;
    this.enqueue(() => this.lose(null, ''));
  }

  private admit(control: boolean, bytes: number): boolean {
    if (this.phase === 'CLOSING' || this.phase === 'CLOSED') return false;
    const now = this.deps.clock.now();
    this.lastInboundAt = now;
    if (!this.frames.take(now) || (control && !this.controls.take(now))) {
      this.overloaded();
      return false;
    }
    // RECOVERY-01 Task 9.1 v1.4 (QAN-BL-VOICE-16): each class waits under its own bound. Control messages: frameBurst items.
    // Audio: the time it covers (one packet is AUDIO_PACKET_MS) and its bytes - the resend window plus the longest the
    // connection's own bounded database work can stand in front of it (LIVE_CALL_ADMISSION.maxQueuedAudioMs), so a slow but
    // answering database never closes the call; audio that outlasts every bounded wait still does (4005, recoverable).
    const full = control
      ? this.queued >= LIVE_CALL_LIMITS.frameBurst
      : (this.queuedAudio + 1) * AUDIO_PACKET_MS > LIVE_CALL_ADMISSION.maxQueuedAudioMs || this.queuedAudioBytes + bytes > LIVE_CALL_ADMISSION.maxQueuedAudioBytes;
    if (full) {
      this.overloaded();
      return false;
    }
    return true;
  }

  private enqueue(work: () => Promise<void>, audio = false): void {
    if (!audio) this.queued += 1;
    this.inbox = this.inbox.then(async () => {
      if (!audio) this.queued -= 1;
      if (this.phase === 'CLOSED') return;
      try {
        await work();
      } catch {
        this.deps.signal('connection', 'integrity_failure');
        await this.lose(LIVE_CALL_CLOSE.PROTOCOL_VIOLATION, 'INTERNAL');
      }
    });
  }

  // ------------------------------------------------------------------ control messages
  private async handle(message: ClientMessage | ClientMessageV2 | ClientMessageV3): Promise<void> {
    if (this.doomed || this.phase === 'CLOSING' || this.phase === 'CLOSED') return;
    if (message.type === 'HELLO') {
      if (this.phase !== 'AWAIT_HELLO') return this.violation();
      return this.hello(message);
    }
    if (this.phase === 'AWAIT_HELLO') return this.violation();
    switch (message.type) {
      case 'HEARTBEAT':
        return;
      case 'MARK_ECHO':
        // Evidence, never a command: not ACKed; outside ACTIVE (or with no mark outstanding) it is simply dropped.
        if (this.phase === 'ACTIVE') this.marks?.echo(message.seq, message.captureMs);
        return;
      case 'TOKEN_REFRESH':
        return this.refreshToken(message.msgId, message.accessToken);
      case 'MUTE':
      case 'UNMUTE':
        if (this.phase !== 'ACTIVE') return this.violation();
        if (this.repeated(message.msgId)) return;
        this.muted = message.type === 'MUTE';
        if (this.muted) this.muteSeen = true;
        // R3 WP1: `captureMs` is the first instant the change covers, so the packet before it is the clock's position.
        this.latestCaptureMs = Math.max(this.latestCaptureMs, message.captureMs - AUDIO_PACKET_MS);
        this.mutedClock = this.muted ? { captureMs: this.latestCaptureMs, at: this.deps.clock.now() } : null;
        this.speech?.uplinkMuted?.(this.muted);
        return this.ack(message.msgId);
      case 'END':
        if (this.repeated(message.msgId)) return;
        return this.endByPerson(message.msgId);
      case 'PLAYOUT': {
        if (this.phase !== 'ACTIVE') return this.violation();
        if (this.repeated(message.msgId)) return;
        this.conversationActivity(); // ISR-01 DEC-02: ANDEEL's reply is playing on the phone
        const verdict = this.speech
          ? await this.speech.playout({ callTurnIndex: message.callTurnIndex, chunkSeq: message.chunkSeq, playedMs: message.playedMs }).catch(() => 'IGNORED')
          : 'IGNORED';
        if (verdict === 'VIOLATION') return this.violation();
        return this.ack(message.msgId);
      }
      case 'BARGE_IN': {
        // S8B-05 CP4 (P4): ANDEEL's voice stops at once; the onset is recorded (or the command is late, P3) and ACKed.
        if (this.phase !== 'ACTIVE') return this.violation();
        if (this.repeated(message.msgId)) return;
        this.conversationActivity(); // ISR-01 DEC-02: the person speaks over ANDEEL
        if (this.speech) await this.speech.bargeIn({ callTurnIndex: message.callTurnIndex, captureMs: message.captureMs }).catch(() => 'IGNORED');
        return this.ack(message.msgId);
      }
      case 'TEXT_TURN': {
        // S8B-05 CP4 (D-05-07, P4 / P5): the typed turn takes its place in the call's order now; its commit may wait for
        // the previous exchange's Safety, so it is ACKed (or refused) when it settles, never blocking the uplink. One commit
        // per clientTurnId: a resend after a resume (its msgId already counted) is applied again and settles with the first.
        if (this.phase !== 'ACTIVE') return this.violation();
        this.conversationActivity(); // ISR-01 DEC-02: a message typed during the call
        const msgId = message.msgId;
        if (!this.speech) {
          this.send({ type: 'REFUSED', reason: 'UNAVAILABLE', msgId });
          return;
        }
        void this.speech.textTurn({ clientTurnId: message.clientTurnId, text: message.text }).then(
          (verdict) => (verdict.kind === 'COMMITTED' ? this.ack(msgId, false) : this.send({ type: 'REFUSED', reason: verdict.reason, msgId })),
          () => this.send({ type: 'REFUSED', reason: 'UNAVAILABLE', msgId }),
        );
        return;
      }
      default:
        // S8B-05 CP4: every v1 client message is applied; nothing is NOT_SUPPORTED_YET (NOT_YET_SUPPORTED is empty).
        return this.violation();
    }
  }

  /** A msgId at or below the last applied one is a resend: re-ACKed, never applied twice (P5). */
  private repeated(msgId: number): boolean {
    if (msgId > this.lastMsgId) return false;
    this.ack(msgId, false);
    return true;
  }

  private ack(msgId: number, advance = true): void {
    if (advance) this.lastMsgId = Math.max(this.lastMsgId, msgId);
    this.send({ type: 'ACK', msgId });
  }

  private async hello(hello: Extract<ClientMessage, { type: 'HELLO' }> | HelloV2 | HelloV3): Promise<void> {
    this.callId = hello.callId;
    this.clientInstanceId = hello.clientInstanceId;
    this.sessionId = hello.sessionId;
    if (!hello.resume) {
      const begun = await this.deps.store.begin({ userId: this.userId, sessionId: hello.sessionId, callId: hello.callId, clientInstanceId: hello.clientInstanceId })
        .catch(() => null);
      if (!begun) return this.refuseAndClose('UNAVAILABLE', 'begin');
      if (begun.outcome !== 'BEGUN' || begun.epoch === null) return this.refuseAndClose(REFUSAL_OF[begun.outcome] ?? 'UNAVAILABLE', 'begin');
      await this.takeOver();
      this.epoch = begun.epoch;
      this.phase = 'CONNECTING';
      this.deps.signal('begin', 'success');
      this.warmProvider();
      this.sendState('CONNECTING');
      this.armLease();
      return;
    }
    // The same phone's connection that holds the call on this instance writes what it received while its epoch still
    // holds: 0189 fences every write of an older epoch, so the epoch moves on only after that audio is admitted.
    const previous = this.handingOverFrom(hello.callId, hello.clientInstanceId);
    if (previous) await previous.handOver();
    const resumed = await this.deps.store.resume({ userId: this.userId, callId: hello.callId, clientInstanceId: hello.clientInstanceId }).catch(() => null);
    if (previous && resumed?.outcome !== 'RESUMED') previous.handingOver = false;
    if (!resumed) return this.refuseAndClose('UNAVAILABLE', 'resume');
    if (resumed.outcome === 'ENDED') {
      this.deps.signal('resume', 'refused_expected');
      this.ended = true;
      const reason = (resumed.callState as CallEndReason | null) ?? null;
      // RECOVERY-01 Task 9.1 (R-6): SERVER_ENDED is the server's own end and does not say which; a phone that comes back to
      // a call the server ended at its maximum length would count from its own ACTIVE and could say «توقفت». The call's
      // history (0193, the person's own calls in this session only) says whether it ended at the maximum; then the ENDED
      // STATE carries `endsAt` at that end, as the end at the maximum does on the connection that held the call.
      if (reason === 'SERVER_ENDED') {
        const finished = await this.deps.store.readFinishedCall({ userId: this.userId, sessionId: hello.sessionId, callId: hello.callId }).catch(() => null);
        if (finished?.atMaxLength) this.endsAt = Date.parse(finished.endedAt);
      }
      this.send(this.state_('ENDED', reason));
      return this.shut(LIVE_CALL_CLOSE.NORMAL, 'ENDED');
    }
    // ISR-01 (0264, QAN-BL-VOICE-22 / DEC-18): without consent to the current voice text the authority has ENDED the call;
    // the connection refuses CONSENT_REQUIRED (the phone's existing consent flow) before any media or recognizer is opened.
    if (resumed.outcome === 'CONSENT_REQUIRED') this.ended = true;
    if (resumed.outcome !== 'RESUMED' || resumed.epoch === null) return this.refuseAndClose(REFUSAL_OF[resumed.outcome] ?? 'UNAVAILABLE', 'resume');
    // The older connection on this instance (if any) is fenced and hands over what it received before the tracks are read.
    await this.takeOver();
    this.epoch = resumed.epoch;
    this.startedAt = resumed.startedAt;
    this.deps.signal('resume', 'success');
    this.warmProvider();
    if (resumed.callState === 'CONNECTING') {
      this.phase = 'CONNECTING';
      this.sendState('CONNECTING');
      this.armLease();
      return;
    }
    const tracks = await this.deps.store.readTracks({ userId: this.userId, callId: hello.callId }).catch(() => null);
    if (!tracks || tracks.recordingState !== 'RECORDING') return this.failCall('UNAVAILABLE');
    this.recordingId = tracks.recordingId;
    this.openMedia(tracks.recordingId, tracks);
    this.phase = 'ACTIVE';
    this.resumedGap = true;
    // ISR-01 DEC-02: a reconnection is never silence; the clock starts from zero on the connection that holds the call.
    this.conversationActivity();
    // QAN-BL-VOICE-09: the lease renewal reads the call's `endsAt` first, so the resumed STATE carries it: a connection that
    // resumes after T-1 gets no CALL_ENDING (each is sent only while ahead), and the phone's own trigger reads this one.
    this.armLease();
    await this.renewLease();
    if (this.phase !== 'ACTIVE') return;
    this.sendState('ACTIVE');
    this.startMarks();
  }

  /** v1.4 §5: fire and forget; a warm-up that throws is ignored (it is never the call's concern). */
  private warmProvider(): void {
    try {
      this.deps.warmProvider?.();
    } catch {
      // ignored
    }
  }

  /** The connection of the same person and phone that holds this call on this instance, if any. */
  private handingOverFrom(callId: string, clientInstanceId: string): LiveCallConnection | null {
    const previous = this.deps.registry.holder(callId);
    return previous && previous !== this && previous.userId === this.userId && previous.clientInstanceId === clientInstanceId ? previous : null;
  }

  /**
   * Before a resume of the same phone on this instance: audio stops being taken (the phone resends it on the new
   * connection, from the durable end it is told) and what was taken is written under this connection's epoch, in order
   * behind whatever this connection is doing. Then the resume moves the epoch on and `yieldTo` fences this connection.
   */
  async handOver(): Promise<void> {
    if (this.phase === 'CLOSED') return;
    this.enqueue(async () => {
      this.handingOver = true;
      await this.flushTracks();
      // S8B-05 CP4: what the person said on this connection is committed under its epoch before the epoch moves on.
      if (this.phase === 'ACTIVE') await this.speech?.drain().catch(() => undefined);
    });
    await this.inbox;
  }

  /** Same-instance takeover: the connection that held this call is fenced and flushes what it received. */
  private async takeOver(): Promise<void> {
    const callId = this.callId!;
    const previous = this.deps.registry.holder(callId);
    if (previous && previous !== this) {
      this.lastMsgId = Math.max(this.lastMsgId, previous.lastMsgId);
      await previous.yieldTo();
    }
    this.deps.registry.hold(callId, this);
  }

  /** Called on the older connection when a newer one takes the call on this instance. */
  async yieldTo(): Promise<void> {
    if (this.phase === 'CLOSED') return;
    this.fenced = true;
    this.phase = 'CLOSING';
    this.send({ type: 'REFUSED', reason: 'FENCED', msgId: null });
    await this.closeTracks();
    this.cleanup();
    this.transport.close(LIVE_CALL_CLOSE.FENCED, 'FENCED');
    this.deps.signal('connection', 'fenced');
  }

  private async refreshToken(msgId: number, accessToken: string): Promise<void> {
    const who = await this.deps.authenticate(`Bearer ${accessToken}`).catch(() => null);
    if (!who || who.userId !== this.userId) {
      this.send({ type: 'REFUSED', reason: 'TOKEN_INVALID', msgId });
      return this.lose(LIVE_CALL_CLOSE.TOKEN, 'TOKEN_INVALID');
    }
    this.accessToken = accessToken;
    this.armToken(tokenDeadline(accessToken, this.deps.clock.now()));
    this.ack(msgId);
  }

  private async endByPerson(msgId: number): Promise<void> {
    const reason = 'USER_ENDED';
    // S8B-05 CP4: the person's last words before the END are a turn (committed, not answered) before the call ends.
    await this.speech?.drain().catch(() => undefined);
    await this.flushTracks();
    const ended = await this.deps.store.end({ userId: this.userId, callId: this.callId!, epoch: this.epoch!, reason }).catch(() => null);
    if (!ended) {
      // Not known to be ended: the connection is lost instead (the call is recovered, never left ACTIVE for ever).
      return this.lose(LIVE_CALL_CLOSE.REFUSED, 'UNAVAILABLE');
    }
    if (ended.outcome === 'FENCED') return this.beFenced();
    this.ack(msgId);
    this.ended = true;
    this.deps.signal('end', 'success');
    this.send(this.state_('ENDED', (ended.endReason as CallEndReason | null) ?? reason));
    await this.shut(LIVE_CALL_CLOSE.NORMAL, 'ENDED');
  }

  // ------------------------------------------------------------------ audio
  private async handleAudio(raw: Buffer): Promise<void> {
    if (this.doomed || this.handingOver || this.phase === 'CLOSING' || this.phase === 'CLOSED') return;
    if (this.phase === 'AWAIT_HELLO') return this.violation();
    const frame = decodeAudioFrame(raw);
    if (!frame || frame.epoch !== this.epoch || !isUplinkPacket(frame.packet)) return this.violation();
    if (this.phase === 'CONNECTING') {
      if (frame.captureMs !== 0) return this.violation();
      const activated = await this.deps.store.activate({ userId: this.userId, callId: this.callId!, epoch: this.epoch }).catch(() => null);
      if (!activated) return this.lose(LIVE_CALL_CLOSE.REFUSED, 'UNAVAILABLE');
      if (activated.outcome === 'FENCED') return this.beFenced();
      if (activated.outcome === 'ENDED') return this.endedElsewhere(null);
      if (activated.outcome !== 'ACTIVE' || !activated.recordingId) return this.failCall(REFUSAL_OF[activated.outcome] ?? 'UNAVAILABLE');
      this.startedAt = activated.startedAt;
      this.recordingId = activated.recordingId;
      this.openMedia(activated.recordingId, { userTrackEndMs: 0, userNextSegment: 0, andeelTrackEndMs: 0, andeelNextSegment: 0 });
      this.phase = 'ACTIVE';
      this.deps.signal('activate', 'success');
      // ISR-01 DEC-02: the conversational-silence clock runs only while the call is ACTIVE (never while CONNECTING).
      this.conversationActivity();
      // QAN-BL-VOICE-09: the lease renewal reads the call's `endsAt` first, so the ACTIVE STATE carries it.
      await this.renewLease();
      if (this.phase !== 'ACTIVE') return;
      this.sendState('ACTIVE');
      // The activation adopted the session's unestablished pre-call exchanges (0191): their analysis may start now. A kick,
      // synchronous and in memory; never awaited, never a database call.
      this.deps.analysisKick?.(this.sessionId!);
      this.startMarks();
    }
    const writer = this.writer!;
    // Order within the connection: seq rises by one; a lower seq is a resend (dropped), a jump is a violation.
    if (this.lastSeq !== null) {
      if (frame.seq <= this.lastSeq) return;
      if (frame.seq !== this.lastSeq + 1) return this.violation();
    }
    if (this.muted) return this.violation();
    const expected = writer.expectedCaptureMs;
    if (frame.captureMs < expected) {
      this.lastSeq = frame.seq;
      return; // a resend of audio the track already holds
    }
    if (frame.captureMs > expected) {
      if (this.resumedGap) writer.gap('RECONNECTION', frame.captureMs);
      else if (this.muteSeen) writer.gap('MUTED', frame.captureMs);
      else return this.violation();
    }
    this.lastSeq = frame.seq;
    this.resumedGap = false;
    this.muteSeen = false;
    let pcm: Buffer;
    try {
      pcm = this.decoder!.decode(frame.packet);
    } catch {
      return this.violation();
    }
    this.latestCaptureMs = frame.captureMs;
    this.speech?.push(pcm, frame.captureMs);
    writer.append(frame.packet, frame.captureMs);
    if (writer.pendingBytes > LIVE_CALL_LIMITS.maxPendingAudioBytes) return this.overloaded();
    if (writer.failure) return this.writerFailed();
  }

  private openMedia(recordingId: string, durable: Pick<TrackState, 'userTrackEndMs' | 'userNextSegment' | 'andeelTrackEndMs' | 'andeelNextSegment'>): void {
    const deps = { media: this.deps.media, store: this.deps.store, userId: this.userId, callId: this.callId!, epoch: this.epoch! };
    this.writer = new UserTrackWriter(deps, recordingId, durable);
    this.andeel = UserTrackWriter.forTrack('QANDEEL', deps, recordingId, { endMs: durable.andeelTrackEndMs, nextSegment: durable.andeelNextSegment });
    this.decoder = new OpusPacketDecoder(16_000);
    this.latestCaptureMs = Math.max(0, durable.userTrackEndMs - 20);
    this.speech = this.deps.speech.open(this.channel());
    this.lastSeq = null;
  }

  /** What the call turn engine may do through this connection (S8B-05 CP2). */
  private channel(): LiveCallTurnChannel {
    const settle = async (writer: UserTrackWriter | null): Promise<number | null> => {
      if (!writer) return null;
      await writer.flush().catch(() => undefined);
      return writer.failure ? null : writer.storedEndMs;
    };
    return {
      userId: this.userId,
      callId: this.callId!,
      sessionId: this.sessionId!,
      epoch: this.epoch!,
      protocolVersion: this.v4 ? 4 : this.v3 ? 3 : this.v2 ? 2 : 1,
      ...(this.timeZone !== undefined ? { timeZone: this.timeZone } : {}),
      accessToken: () => this.accessToken,
      latestCaptureMs: () => this.captureClock(),
      settleUserTrack: () => settle(this.writer),
      andeelEndMs: () => this.andeel?.expectedCaptureMs ?? 0,
      andeelSilence: (endMs) => this.andeel?.gap('NOT_SPEAKING', endMs),
      andeelAppend: (packet, clockMs) => this.andeel?.append(packet, clockMs),
      settleAndeelTrack: () => settle(this.andeel),
      send: (message) => this.send(message),
      sendReplyAudio: (packet) => this.sendReplyAudio(packet),
      canResumeReply: () => this.v4 && this.phase === 'ACTIVE',
      resumeReply: (callTurnIndex, fromChunkSeq) => this.sendReplyResume(callTurnIndex, fromChunkSeq),
      discloseAttention: (disclosure) => this.discloseAttention(disclosure),
      conversationActivity: () => this.conversationActivity(),
      recognitionLost: () => this.recognitionLost(),
    };
  }

  /** The call's clock (see the port): the latest packet's instant, carried on while the phone is muted. */
  private captureClock(): number {
    const muted = this.mutedClock;
    if (muted === null) return this.latestCaptureMs;
    const passed = Math.max(0, this.deps.clock.now() - muted.at);
    return muted.captureMs + passed - (passed % AUDIO_PACKET_MS);
  }

  /** Both tracks write what they took (USER first: it is the person's audio). */
  private async flushTracks(): Promise<void> {
    await this.writer?.flush().catch(() => undefined);
    await this.andeel?.flush().catch(() => undefined);
  }

  private async closeTracks(abandon = false): Promise<void> {
    await this.writer?.close(abandon).catch(() => undefined);
    await this.andeel?.close(abandon).catch(() => undefined);
  }

  private writerFailure(): WriterFailure | null {
    return this.writer?.failure ?? this.andeel?.failure ?? null;
  }

  // ------------------------------------------------------------------ lease, silence, token, length
  /**
   * RECOVERY-01 Task 9.1 v1.4 (QAN-BL-VOICE-16): the periodic renewal's database answer is awaited BESIDE the inbox, never
   * in it, so the person's audio keeps being taken while the database is slow. Only its consequence (fenced, ended
   * elsewhere, the end schedule, the next renewal) joins the inbox, in order, and only for the epoch it renewed. One
   * renewal at a time: the next is armed only after this one's consequence.
   */
  private armLease(): void {
    this.arm('lease', LIVE_CALL_LIMITS.leaseRenewalMs, () => {
      const epoch = this.epoch;
      const callId = this.callId;
      if (epoch === null || callId === null || (this.phase !== 'ACTIVE' && this.phase !== 'CONNECTING')) return;
      void this.deps.store.heartbeat({ userId: this.userId, callId, epoch }).catch(() => null).then((beat) => {
        this.enqueue(async () => {
          if (this.epoch !== epoch || (this.phase !== 'ACTIVE' && this.phase !== 'CONNECTING')) return;
          if (this.writerFailure()) return this.writerFailed();
          await this.applyBeat(beat);
          if (this.phase === 'ACTIVE' || this.phase === 'CONNECTING') this.armLease();
        });
      });
    });
  }

  private async renewLease(): Promise<void> {
    if (this.epoch === null || this.callId === null) return;
    if (this.writerFailure()) return this.writerFailed();
    const beat = await this.deps.store.heartbeat({ userId: this.userId, callId: this.callId, epoch: this.epoch }).catch(() => null);
    return this.applyBeat(beat);
  }

  private async applyBeat(beat: HeartbeatAnswer | null): Promise<void> {
    if (!beat) {
      this.deps.signal('lease', 'transport_failure');
      return; // the lease (20 s) outlives a missed renewal; the next one tries again
    }
    if (beat.outcome === 'FENCED' || beat.outcome === 'RECONNECTING' || beat.outcome === 'NOT_FOUND') return this.beFenced();
    if (beat.outcome === 'ENDED') return this.endedElsewhere((beat.callState as CallEndReason | null) ?? null);
    this.deps.signal('lease', 'success');
    if (beat.endsAt) this.scheduleEnd(Date.parse(beat.endsAt));
  }

  /** D-05-06: CALL_ENDING before the end, then the server's own end at the policy's maximum. */
  private scheduleEnd(endsAt: number): void {
    if (!Number.isFinite(endsAt) || this.endsAt === endsAt) return;
    this.endsAt = endsAt;
    const now = this.deps.clock.now();
    for (const notice of LIVE_CALL_LIMITS.callEndingNoticeMs) {
      const at = endsAt - notice - now;
      if (at > 0 && !this.endingNotices.has(notice)) {
        this.arm(`ending-${notice}`, at, () => {
          this.endingNotices.add(notice);
          this.send({ type: 'CALL_ENDING', endsInMs: notice });
        });
      }
    }
    this.arm('max-length', Math.max(0, endsAt - now), () => this.enqueue(() => this.endByServer()));
  }

  /**
   * The server's own end of an ACTIVE call: at its maximum length or after 5 minutes of real silence (SERVER_ENDED), or,
   * ISR-01 G2 Closure §5, when the call's speech recognizer could not be recovered inside the connection (FAILED: the call
   * could not go on; the phone shows its approved STOPPED notice, LCE-20). The same path either way: what the person was
   * saying is committed first, the tracks are written, then the authority ends the call and the phone is told.
   */
  private async endByServer(reason: 'SERVER_ENDED' | 'FAILED' = 'SERVER_ENDED'): Promise<void> {
    if (this.phase !== 'ACTIVE') return;
    // S8B-05 CP4: as at the person's END, what they were saying at the maximum length is committed first.
    await this.speech?.drain().catch(() => undefined);
    await this.flushTracks();
    const ended = await this.deps.store.end({ userId: this.userId, callId: this.callId!, epoch: this.epoch!, reason }).catch(() => null);
    if (!ended) return this.lose(LIVE_CALL_CLOSE.REFUSED, 'UNAVAILABLE');
    if (ended.outcome === 'FENCED') return this.beFenced();
    this.ended = true;
    this.deps.signal('end', reason === 'FAILED' ? 'refused_expected' : 'success');
    this.send(this.state_('ENDED', (ended.endReason as CallEndReason | null) ?? reason));
    await this.shut(LIVE_CALL_CLOSE.NORMAL, 'ENDED');
  }

  /**
   * ISR-01 G2 Closure §5: the speech recognizer could not be recovered inside this connection (its bounded attempts and
   * deadline are spent). ANDEEL cannot understand the person, and the server's VAD is never a permanent substitute: the
   * call ends now, safely and clearly, in the connection's order. Never a reconnect: a fault the recovery could not mend
   * is not one a reconnect is asked to mend.
   */
  private recognitionLost(): void {
    if (this.phase !== 'ACTIVE') return;
    this.enqueue(() => this.endByServer('FAILED'));
  }

  private checkSilence(): void {
    if (this.phase === 'CLOSING' || this.phase === 'CLOSED') return;
    const idle = this.deps.clock.now() - this.lastInboundAt;
    if (idle >= LIVE_CALL_LIMITS.silenceTimeoutMs) {
      this.enqueue(() => this.lose(LIVE_CALL_CLOSE.SILENCE, 'SILENCE'));
      return;
    }
    this.arm('silence', LIVE_CALL_LIMITS.silenceTimeoutMs - idle, () => this.checkSilence());
  }

  /**
   * ISR-01 DEC-02 — the conversational-silence clock (the compatibility note's definition, exactly). It runs only while the
   * call is ACTIVE on this connection: never while CONNECTING, and never while RECONNECTING (the connection is gone; the
   * next one that holds the call starts it from zero). Activity starts it again from zero:
   *   - the person: recognised speech, partial or final (the speech stream's `conversationActivity`), a TEXT_TURN, a BARGE_IN;
   *   - QANDEEL: reply audio sent (REPLY_AUDIO, REPLY_RESUME) or played (PLAYOUT);
   *   - the speech stream saying ACTIVE (a reply generated or awaited, a turn waiting, a retry, a technical delay): the clock
   *     is held at zero while it lasts, and starts from zero when it ends.
   * Audio frames that carry no recognised speech are not activity; HEARING (sound the recognizer may still give words for)
   * resets nothing, but no end is decided over it. HEARTBEAT, TOKEN_REFRESH, MARK_ECHO, MUTE and UNMUTE are not activity.
   * The clock reads; it changes no turn, queue order, permit, endpointing or latency rule.
   *
   * ISR-01 DEC-20 (the PO's Final Corrective Round): MUTE is not activity, and the stream is told when the phone is muted
   * (no uplink arrives, so what waits only on the person's uplink is not held over the silence); ANDEEL's reply is ACTIVE
   * only up to the time-bound of the audio sent (CALL_PLAYOUT_BOUND), never for a lost playout-end confirmation; a failed
   * recognizer is read through the server's VAD (sound is activity, silence is silence). A transition out of ACTIVE is read
   * at the next probe (at most conversationProbeMs = 1 s late): the end lands at most 1 s after 5 minutes of real silence.
   */
  private conversationActivity(): void {
    if (this.phase !== 'ACTIVE') return;
    this.quietSince = this.deps.clock.now();
    this.armConversationSilence();
  }

  private armConversationSilence(): void {
    const { conversationSilenceEndMs, conversationProbeMs } = LIVE_CALL_CONVERSATION_SILENCE;
    const left = this.quietSince + conversationSilenceEndMs - this.deps.clock.now();
    this.arm('conversation-silence', left > 0 ? Math.min(conversationProbeMs, left) : conversationProbeMs, () => this.readConversationSilence());
  }

  /** Whether the silence has lasted its full length now, with nobody active and no sound still to be heard. */
  private conversationSilent(): boolean {
    const state = this.speech?.conversationState?.({ muted: this.muted }) ?? 'QUIET';
    const now = this.deps.clock.now();
    if (state === 'ACTIVE') {
      this.streamWasActive = true;
      this.quietSince = now;
    } else if (this.streamWasActive) {
      this.streamWasActive = false;
      this.quietSince = now;
    }
    return state === 'QUIET' && now - this.quietSince >= LIVE_CALL_CONVERSATION_SILENCE.conversationSilenceEndMs;
  }

  private readConversationSilence(): void {
    if (this.phase !== 'ACTIVE') return;
    if (!this.conversationSilent()) return this.armConversationSilence();
    this.enqueue(() => this.endForSilence());
  }

  /** In the connection's order: still silent once its turn comes, the call ends exactly as at its maximum length. */
  private async endForSilence(): Promise<void> {
    if (this.phase !== 'ACTIVE') return;
    if (!this.conversationSilent()) return this.armConversationSilence();
    return this.endByServer();
  }

  private armToken(deadline: number): void {
    this.arm('token', Math.max(0, deadline - this.deps.clock.now()), () => {
      this.send({ type: 'REFUSED', reason: 'TOKEN_INVALID', msgId: null });
      this.enqueue(() => this.lose(LIVE_CALL_CLOSE.TOKEN, 'TOKEN_EXPIRED'));
    });
  }

  // ------------------------------------------------------------------ endings
  private violation(): void {
    if (this.doomed || this.phase === 'CLOSING' || this.phase === 'CLOSED') return;
    this.doomed = true;
    this.deps.signal('connection', 'violation');
    this.send({ type: 'REFUSED', reason: 'PROTOCOL_VIOLATION', msgId: null });
    this.enqueue(() => this.lose(LIVE_CALL_CLOSE.PROTOCOL_VIOLATION, 'PROTOCOL_VIOLATION'));
  }

  private overloaded(): void {
    if (this.doomed || this.phase === 'CLOSING' || this.phase === 'CLOSED') return;
    this.doomed = true;
    this.deps.signal('connection', 'overloaded');
    this.send({ type: 'REFUSED', reason: 'OVERLOADED', msgId: null });
    this.enqueue(() => this.lose(LIVE_CALL_CLOSE.OVERLOADED, 'OVERLOADED'));
  }

  private async writerFailed(): Promise<void> {
    const failure = this.writerFailure();
    // The recording refused this connection's epoch: a newer connection holds the call, which goes on there.
    if (failure === 'FENCED') return this.beFenced();
    return this.failCall(failure === 'CONSENT_REQUIRED' ? 'CONSENT_REQUIRED' : 'UNAVAILABLE');
  }

  /**
   * The call cannot go on (the recording refused the person's audio, or activation was refused): it is ended FAILED by
   * this connection, then the socket closes. A call that is not known to have ended is left to the authority's recovery.
   */
  private async failCall(reason: RefusalReason): Promise<void> {
    this.send({ type: 'REFUSED', reason, msgId: null });
    if (this.epoch !== null && this.callId !== null && !this.ended && !this.fenced) {
      await this.closeTracks(true);
      const ended = await this.deps.store.end({ userId: this.userId, callId: this.callId, epoch: this.epoch, reason: 'FAILED' }).catch(() => null);
      if (ended?.outcome === 'ENDED' || ended?.outcome === 'ALREADY_ENDED') {
        this.ended = true;
        this.send(this.state_('ENDED', (ended.endReason as CallEndReason | null) ?? 'FAILED'));
      }
    }
    this.deps.signal('end', 'refused_expected');
    await this.shut(LIVE_CALL_CLOSE.REFUSED, reason);
  }

  private async refuseAndClose(reason: RefusalReason, operation: string): Promise<void> {
    this.deps.signal(operation, reason === 'UNAVAILABLE' ? 'transport_failure' : 'refused_expected');
    this.send({ type: 'REFUSED', reason, msgId: null });
    await this.shut(LIVE_CALL_CLOSE.REFUSED, reason);
  }

  /** A newer connection holds the call (another epoch): this one changes nothing more and leaves. */
  private async beFenced(): Promise<void> {
    this.fenced = true;
    this.send({ type: 'REFUSED', reason: 'FENCED', msgId: null });
    await this.closeTracks();
    this.deps.signal('connection', 'fenced');
    await this.shut(LIVE_CALL_CLOSE.FENCED, 'FENCED');
  }

  /** The authority ended the call (its maximum, the sweep): what was received is already as written as it can be. */
  private async endedElsewhere(reason: CallEndReason | null): Promise<void> {
    this.ended = true;
    await this.closeTracks(true);
    this.send(this.state_('ENDED', reason));
    await this.shut(LIVE_CALL_CLOSE.NORMAL, 'ENDED');
  }

  /**
   * The connection is lost (the socket went, silence, an expired token, a violation, overload). The call is not ended:
   * what was received is flushed, then the call is suspended (ACTIVE → RECONNECTING for the grace). A fenced or ended call
   * is left as it is.
   *
   * RECOVERY-01 Task 9.1 (R-5, PROPOSED): a CONNECTING call is no longer suspended. 0189's suspend ends a never-ACTIVE call
   * FAILED at once, so a phone that lost its socket between the begin and its first audio could never come back: its
   * resume found the call ENDED. The call is left CONNECTING instead, exactly as when this server dies: the same phone
   * resumes it inside its connect deadline (0189's resume keeps a CONNECTING call CONNECTING, with a new epoch, so the old
   * connection is fenced and no second call exists), and a phone that never comes back is ended FAILED by the authority
   * at that deadline (the sweeper, a resume or the person's next begin). No migration, and 0189 unchanged.
   */
  private async lose(code: number | null, reason: string): Promise<void> {
    if (this.phase === 'CLOSED') return;
    const holding = (this.phase === 'ACTIVE' || this.phase === 'CONNECTING') && !this.fenced && !this.ended && this.epoch !== null;
    const active = this.phase === 'ACTIVE';
    this.phase = 'CLOSING';
    if (holding && !active) {
      this.deps.signal('suspend', 'connecting_held');
    } else if (holding) {
      // S8B-05 CP4: the utterance in progress and the turns waiting are committed (and the open exchange's Safety stored)
      // while the tracks are still open, so the next connection, on any instance, closes the exchange and loses no word.
      await this.speech?.drain().catch(() => undefined);
      await this.closeTracks();
      const suspended = await this.deps.store.suspend({ userId: this.userId, callId: this.callId!, epoch: this.epoch! }).catch(() => null);
      this.deps.signal('suspend', suspended ? (suspended.outcome === 'SUSPENDED' ? 'success' : 'refused_expected') : 'transport_failure');
    }
    this.cleanup();
    if (code !== null) this.transport.close(code, reason);
  }

  private async shut(code: number, reason: string): Promise<void> {
    if (this.phase === 'CLOSED') return;
    this.phase = 'CLOSING';
    this.cleanup();
    this.transport.close(code, reason);
  }

  /** RB-2 / M-2: a v2 (or v3) call that is ACTIVE on this connection receives clock marks in its slot. */
  private startMarks(): void {
    if (!(this.v2 || this.v3) || !this.deps.clockMarks || this.marks || this.epoch === null || this.callId === null) return;
    this.marks = this.deps.clockMarks.register(this.callId, this.epoch, {
      send: (seq) => {
        if (this.phase === 'ACTIVE') this.send({ type: 'CLOCK_MARK', seq });
      },
      latestCaptureMs: () => this.latestCaptureMs,
    });
  }

  private cleanup(): void {
    this.marks?.release(this.ended);
    this.marks = null;
    for (const handle of this.timers.values()) this.deps.clock.clearTimeout(handle);
    this.timers.clear();
    this.decoder?.close();
    this.decoder = null;
    this.speech?.close();
    this.speech = null;
    if (this.callId) this.deps.registry.release(this.callId, this);
    this.phase = 'CLOSED';
  }

  /** Server shutdown: the socket goes, the call stays recoverable (resumed elsewhere inside the grace). */
  async goingAway(): Promise<void> {
    if (this.phase === 'CLOSED') return;
    this.enqueue(() => this.lose(LIVE_CALL_CLOSE.GOING_AWAY, 'GOING_AWAY'));
    await this.inbox;
  }

  // ------------------------------------------------------------------ outbound
  private send(message: ServerMessage | ServerMessageV2): void {
    if (this.phase === 'CLOSED') return;
    if (this.transport.bufferedBytes > LIVE_CALL_LIMITS.maxOutboundBufferBytes) return;
    this.transport.sendText(message.type === 'CLOCK_MARK' ? encodeServerMessageV2(message) : encodeServerMessage(message));
  }

  /**
   * INTEL-LIVE-01 CP2 (D-3): the call's attention towards a v3 phone while the call is ACTIVE on this connection, as ATTENTION
   * or as ATTENTION_STATE's parts, written in one go (nothing interleaves them on the socket). Audio first: while more than
   * ATTENTION_OUTBOUND_LIMIT_BYTES wait towards the phone, nothing is queued behind them (DROPPED: the lane sends the
   * database's state again once the phone keeps up). Synchronous, no database call, never awaited.
   */
  private discloseAttention(disclosure: LiveCallAttentionDisclosure): LiveCallAttentionDelivery {
    if (!this.v3 || this.phase !== 'ACTIVE') return 'NOT_LISTENING';
    if (this.transport.bufferedBytes > ATTENTION_OUTBOUND_LIMIT_BYTES) return 'DROPPED';
    const frames = disclosure.kind === 'EVENT'
      ? [{ type: 'ATTENTION' as const, seq: disclosure.seq, op: disclosure.op, ...disclosure.subject, producedClockMs: disclosure.producedClockMs }]
      : attentionStateFrames(disclosure.seq, disclosure.entries);
    for (const frame of frames) this.transport.sendText(encodeServerMessageV3(frame));
    return 'SENT';
  }

  /**
   * RECOVERY-01 Task 10: REPLY_RESUME towards a v4 phone while the call is ACTIVE on this connection. False when it was not
   * sent (another protocol, the call not active, a stalled consumer): the reply then stays stopped.
   */
  private sendReplyResume(callTurnIndex: number, fromChunkSeq: number): boolean {
    if (!this.v4 || this.phase !== 'ACTIVE' || this.epoch === null) return false;
    if (this.transport.bufferedBytes > LIVE_CALL_LIMITS.maxOutboundBufferBytes) return false;
    this.transport.sendText(encodeServerMessageV4({ type: 'REPLY_RESUME', callTurnIndex, fromChunkSeq }));
    this.conversationActivity(); // ISR-01 DEC-02: ANDEEL speaks again
    return true;
  }

  /** One reply packet (REPLY_AUDIO) while the call is ACTIVE; a stalled consumer gets nothing more (it is lost by its own bound). */
  private sendReplyAudio(packet: ReplyAudioPacket): void {
    if (this.phase !== 'ACTIVE' || this.epoch === null) return;
    if (this.transport.bufferedBytes > LIVE_CALL_LIMITS.maxOutboundBufferBytes) return;
    this.transport.sendBinary(encodeReplyAudioFrame({ epoch: this.epoch, ...packet }));
    this.conversationActivity(); // ISR-01 DEC-02: ANDEEL is sending its reply
  }

  private sendState(state: CallState): void {
    this.send(this.state_(state, null));
  }

  private state_(state: CallState, endReason: CallEndReason | null): ServerMessage {
    return {
      type: 'STATE', callId: this.callId ?? '', state, epoch: state === 'ENDED' ? null : this.epoch, startedAt: this.startedAt,
      resumeFromCaptureMs: state === 'ACTIVE' && this.writer ? this.writer.expectedCaptureMs : null, lastMsgId: this.lastMsgId,
      endsAt: this.endsAt !== null ? new Date(this.endsAt).toISOString() : null, endReason, heartbeatMs: LIVE_CALL_LIMITS.heartbeatIntervalMs,
    };
  }

  private arm(name: string, ms: number, fn: () => void): void {
    this.disarm(name);
    this.timers.set(name, this.deps.clock.setTimeout(() => {
      this.timers.delete(name);
      fn();
    }, ms));
  }

  private disarm(name: string): void {
    const handle = this.timers.get(name);
    if (handle !== undefined) this.deps.clock.clearTimeout(handle);
    this.timers.delete(name);
  }
}
