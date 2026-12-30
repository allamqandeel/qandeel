/**
 * S8B-06 CP1 — one live call's audio: the native engine joined to the protocol client. In memory only; nothing persists.
 *
 *   - The engine starts once the server has begun the call (the first STATE), so its capture clock's 0 is the call's first
 *     packet; it stops when the call ends or the session is disposed.
 *   - The engine sends every uplink packet itself, through its own uplink and socket (R3 WP1, `live-call-uplink.ts`), so
 *     neither this thread nor the network ever holds the microphone back.
 *   - REPLY_AUDIO the client accepted (current connection epoch) goes to the engine, whose gate refuses a cut, stale,
 *     repeated or reordered-late packet.
 *   - PLAYOUT is sent ONLY from the engine's heard marks (frames the platform PRESENTED), at most every
 *     `playoutIntervalMs` while a reply plays, and at once when a reply drains or is cut. Never from what was enqueued.
 *   - R3 WP1 (QAN-BL-VOICE-24): the call now lives through a stop of the app's thread, so what waited in it arrives here all
 *     at once. The reports that a later one replaces (a periodic PLAYOUT, a MARK_ECHO) are spent from a small allowance
 *     (`REPORT_BURST`, refilled at `REPORTS_PER_SECOND`), well inside the server's 20 controls a second; a turn's own
 *     messages (drained, cut, BARGE_IN, MUTE, END, typed text) never wait for it. At the ordinary pace it is never spent.
 *   - At a local barge-in the final heard mark goes first (PLAYOUT), then BARGE_IN with the instant the person started
 *     speaking, on the same ordered connection — the order the frozen protocol allows (contract A3.2 P4).
 *
 * The server decides what the cut means (S8B-05 CP2–CP4); the phone never claims a barge-in succeeded on the server.
 *
 * RECOVERY-01 Task 9.1 (QAN-BL-VOICE-12) — the server's close is also a cut. A committed USER turn closes every older
 * exchange at the heard mark the server holds (N1), and the stored reply is only what was heard. Audio of a closed reply
 * that is still queued on the phone is therefore never played: the phone cuts it, quietly (no BARGE_IN, it is not the
 * person speaking), at TURN_COMMITTED of a newer turn, at REPLY_END INTERRUPTED, and - when a resumed connection never
 * saw either - before the first packet of a newer reply is queued. A reply's own end (COMPLETE, WITHHELD_TAIL, FAILED with
 * its recovery line) is never a cut, and a cut always lands on the reply now queued, never on the one that follows it
 * (the engine cuts its newest admitted reply, and the next reply's audio arrives only after its commit).
 *
 * S8B-06 CP2 — a HOLD (another call took the audio: the engine released the microphone and paused the speaker) is a MUTED
 * hole in the frozen protocol, with no new event: MUTE at the first frame the engine did not produce, UNMUTE at the frame
 * where its capture clock continues, so the server's USER track records an honest MUTED gap (the server accepts the clock
 * jump only after a MUTE). The person's own mute is kept apart from the hold: the connection is muted while either holds,
 * and a resume never unmutes a person who muted. A hold before the server activated the call cannot be bracketed (MUTE
 * exists only in an ACTIVE call), so that call ends honestly instead of sending a clock jump the server would refuse.
 */
import type { LiveCallClientEvent, LiveCallClientOptions, LiveCallEnd } from './live-call-client';
import { LiveCallClient } from './live-call-client';
import type { EngineBargeIn, EngineEvent, EngineStartOptions, ReplyAdmission, VoiceCallEngine } from './voice-call-engine';

export type LiveCallSessionEvent =
  | { readonly source: 'client'; readonly event: LiveCallClientEvent }
  | { readonly source: 'engine'; readonly event: EngineEvent }
  | { readonly source: 'session'; readonly event: { readonly type: 'engineStartFailed'; readonly code: string } }
  | { readonly source: 'session'; readonly event: { readonly type: 'replyAdmission'; readonly callTurnIndex: number; readonly chunkSeq: number; readonly admission: ReplyAdmission } }
  | { readonly source: 'session'; readonly event: { readonly type: 'playoutSent'; readonly callTurnIndex: number; readonly chunkSeq: number; readonly playedMs: number; readonly cause: 'PERIODIC' | 'DRAINED' | 'CUT' } }
  | { readonly source: 'session'; readonly event: { readonly type: 'bargeInSent'; readonly callTurnIndex: number; readonly captureMs: number } }
  | { readonly source: 'session'; readonly event: { readonly type: 'muteSent'; readonly muted: boolean; readonly captureMs: number; readonly cause: 'PERSON' | 'HOLD' } }
  | { readonly source: 'session'; readonly event: { readonly type: 'holdBeforeActive' } }
  /** QAN-BL-VOICE-12: the queued audio of reply `callTurnIndex`, which the server had closed, was cut and not played. */
  /** RECOVERY-01 Task 10 (v4): REPLY_RESUME for reply `callTurnIndex`: taken up again from `fromChunkSeq`, or not (`resumed` false). */
  | { readonly source: 'session'; readonly event: { readonly type: 'replyResume'; readonly callTurnIndex: number; readonly fromChunkSeq: number; readonly resumed: boolean } }
  | { readonly source: 'session'; readonly event: { readonly type: 'staleReplyCut'; readonly callTurnIndex: number; readonly cause: StaleReplyCause } };

export type StaleReplyCause = 'COMMITTED' | 'REPLY_END' | 'NEWER_REPLY';

export interface LiveCallSessionOptions extends Omit<LiveCallClientOptions, 'onEvent'> {
  readonly engine: VoiceCallEngine;
  readonly engineOptions: EngineStartOptions;
  readonly onEvent?: (event: LiveCallSessionEvent) => void;
  readonly playoutIntervalMs?: number;
}

/** What a woken app may report at once, and how fast that comes back (the server admits 20 controls a second, all kinds). */
const REPORT_BURST = 6;
const REPORTS_PER_SECOND = 10;

interface Mark {
  readonly callTurnIndex: number;
  readonly chunkSeq: number;
  readonly playedMs: number;
}

export class LiveCallSession {
  readonly client: LiveCallClient;
  private readonly engine: VoiceCallEngine;
  private readonly playoutIntervalMs: number;
  private readonly now: () => number;
  private reports = REPORT_BURST;
  private reportsAt = 0;
  private unsubscribe: (() => void) | null = null;
  private engineStarting = false;
  private engineRunning = false;
  private disposed = false;
  private latest: Mark | null = null;
  private sent: Mark | null = null;
  private personMuted = false;
  private held = false;
  /**
   * R3 WP1: a reply that came while another call has the audio. A hold sends MUTE, and at the MUTE the server ends the
   * person's turn and answers it, or resumes a cut reply (`fromChunkSeq`); the engine plays nothing while held, so its
   * packets wait here and are played once the hold ends.
   */
  private heldReply: { readonly callTurnIndex: number; readonly fromChunkSeq: number | null; readonly packets: Array<{ chunkSeq: number; offsetMs: number; packet: Uint8Array }> } | null = null;
  private endSent = false;
  /** CP3: the reply the engine last reported heard, until it drains or is cut (ANDEEL is audible). */
  private audibleTurn: number | null = null;
  /** The local cuts asked for a typed message (CP3, T1) or a closed reply (VOICE-12): their forced barge-ins send no BARGE_IN. */
  private quietCuts = 0;
  /** VOICE-12: the newest reply the engine admitted audio of that may still be queued (until it drains or is cut). */
  private queuedTurn: number | null = null;
  /** VOICE-12: every reply at or below this one was cut on the phone. */
  private cutThrough = -1;
  /** R3 WP1: the newest reply the engine ever admitted audio of (a newer one that comes during a hold is kept). */
  private newestAdmitted = -1;
  /**
   * RECOVERY-01 Task 9.1 (§9): every reply below this one was closed by the server (a newer USER turn committed, or its
   * REPLY_END INTERRUPTED). A packet of such a reply is never handed to the engine, even when nothing of it was queued at
   * the close (it had drained, so there was nothing to cut and the engine's own gate would admit a later chunk).
   */
  private closedBelow = 0;
  readonly counters = { staleReplyCuts: 0 };
  /**
   * RB-2 / M-2: the marks the engine is resolving, by a token never reused. A mark's `seq` restarts on every connection, so
   * an answer is sent only on the connection that asked; any other is dropped (it could certify a later mark too early).
   */
  private readonly marks = new Map<number, { readonly connection: number; readonly seq: number }>();
  private markToken = 0;
  private connection = 0;
  ended: LiveCallEnd | null = null;

  constructor(private readonly options: LiveCallSessionOptions) {
    this.engine = options.engine;
    this.playoutIntervalMs = options.playoutIntervalMs ?? 200;
    this.now = options.timers ? () => options.timers!.now() : () => Date.now();
    // RB-2 / M-2: v2 (clock marks) is offered only when the engine can resolve a certified capture position (Android).
    const transport = options.engine.openTransport?.();
    this.client = new LiveCallClient({ ...options, ...(transport ? { transport } : {}), offerClockMarks: typeof options.engine.clockMark === 'function',
      // RECOVERY-01 Task 10: v4 (REPLY_RESUME) only when the engine can lift its own cut.
      offerReplyResume: typeof options.engine.resumeReply === 'function', onEvent: (event) => this.onClient(event) });
  }

  start(): void {
    if (this.unsubscribe || this.disposed) return;
    this.unsubscribe = this.engine.subscribe((event) => this.onEngine(event));
    this.client.connect();
  }

  /** The person's mute. False when the call is not ACTIVE or nothing changes. */
  setMuted(muted: boolean): boolean {
    if (this.ended || this.client.callState !== 'ACTIVE' || muted === this.personMuted) return false;
    this.personMuted = muted;
    this.engine.setMuted(muted);
    this.syncMute(null, 'PERSON');
    return true;
  }

  get isHeld(): boolean {
    return this.held;
  }

  /** S8B-06 CP3: the person's own mute (a hold is not the person's mute). */
  get isPersonMuted(): boolean {
    return this.personMuted;
  }

  /** S8B-06 CP3: ANDEEL's voice is being heard (the engine's heard marks), until the reply drains or is cut. */
  get isAndeelAudible(): boolean {
    return this.audibleTurn !== null;
  }

  /**
   * S8B-06 CP3 (D-05-07 T1, contract A3.2 P4) — a message the person typed, sent. Typing never stopped ANDEEL; sending
   * does: while ANDEEL is audible its voice is cut here (the engine's local cut, no speech onset, so no BARGE_IN), the
   * last heard mark goes first (PLAYOUT), then TEXT_TURN on the same ordered connection. The server closes the reply at
   * the mark it holds (P2) and never waits for a later one. Returns the TEXT_TURN's msgId, or null when the call is gone.
   */
  sendText(clientTurnId: string, text: string): number | null {
    if (this.ended || this.disposed) return null;
    if (this.audibleTurn !== null && this.quietCut()) {
      this.cutThrough = Math.max(this.cutThrough, this.audibleTurn, this.queuedTurn ?? -1);
      this.queuedTurn = null;
    }
    this.audibleTurn = null;
    this.flushPlayout('CUT');
    return this.client.sendText(clientTurnId, text);
  }

  /** The connection is muted while the person muted OR the call is held. */
  private syncMute(at: number | null, cause: 'PERSON' | 'HOLD'): void {
    const desired = this.personMuted || this.held;
    if (this.client.isMuted === desired) return;
    const captureMs = this.client.setMuted(desired, at ?? undefined);
    if (captureMs !== null) this.emit({ source: 'session', event: { type: 'muteSent', muted: desired, captureMs, cause } });
  }

  /** Sends END once (the person, the platform and an engine failure may all ask). */
  end(): void {
    if (this.endSent) return;
    this.endSent = true;
    this.client.end();
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.client.dispose();
    this.unsubscribe?.();
    this.unsubscribe = null;
    if (this.engineRunning || this.engineStarting) await this.engine.stop().catch(() => undefined);
    this.engineRunning = false;
  }

  private emit(event: LiveCallSessionEvent): void {
    this.options.onEvent?.(event);
  }

  private onClient(event: LiveCallClientEvent): void {
    this.emit({ source: 'client', event });
    switch (event.type) {
      case 'state':
        if (!this.engineStarting && !this.engineRunning && (event.message.state === 'CONNECTING' || event.message.state === 'ACTIVE')) this.startEngine();
        return;
      case 'replyAudio': {
        const { callTurnIndex, chunkSeq, offsetMs, packet } = event.frame;
        this.replyAudio(callTurnIndex, chunkSeq, offsetMs, packet);
        return;
      }
      case 'turnCommitted':
        if (event.message.role === 'USER') this.closedBelow = Math.max(this.closedBelow, event.message.callTurnIndex);
        if (event.message.role === 'USER' && this.queuedTurn !== null && this.queuedTurn < event.message.callTurnIndex) {
          this.cutClosed(this.queuedTurn, 'COMMITTED');
        }
        return;
      case 'replyEnd':
        if (event.message.deliveryState === 'INTERRUPTED') this.closedBelow = Math.max(this.closedBelow, event.message.callTurnIndex + 1);
        if (event.message.deliveryState === 'INTERRUPTED' && this.queuedTurn !== null && this.queuedTurn <= event.message.callTurnIndex) {
          this.cutClosed(this.queuedTurn, 'REPLY_END');
        }
        return;
      case 'replyResume': {
        // RECOVERY-01 Task 10 (v4): no turn followed the onset that cut this reply, so it plays on. Only the reply cut here
        // by the person's onset, and only while the server has not closed it: a superseded reply never comes back.
        const { callTurnIndex, fromChunkSeq } = event.message;
        if (this.held && callTurnIndex >= this.closedBelow && callTurnIndex === this.cutThrough) {
          this.heldReply = { callTurnIndex, fromChunkSeq, packets: [] };
          return;
        }
        this.resumeReply(callTurnIndex, fromChunkSeq);
        return;
      }
      case 'connection':
        if (event.phase === 'OPEN') {
          this.connection += 1;
          this.marks.clear();
        }
        return;
      case 'clockMark': {
        // A mark past the allowance is one of many that waited: unanswered, it only makes a certification later.
        if (!this.mayReport()) return;
        // Resolved natively against the capture clock, or NOCLOCK at once when the engine cannot (not running, iOS).
        this.markToken += 1;
        const token = this.markToken;
        this.marks.set(token, { connection: this.connection, seq: event.seq });
        if (!this.engineRunning || !this.engine.clockMark?.(token)) {
          this.marks.delete(token);
          this.client.sendMarkEcho(event.seq, null);
        }
        return;
      }
      case 'ended':
        this.ended = event.reason;
        void this.engine.stop().catch(() => undefined).then(() => {
          this.engineRunning = false;
        });
        return;
      default:
    }
  }

  private startEngine(): void {
    this.engineStarting = true;
    this.engine.start(this.options.engineOptions).then(
      () => {
        this.engineStarting = false;
        this.engineRunning = true;
        if (this.disposed || this.ended) void this.engine.stop().catch(() => undefined);
      },
      (error: unknown) => {
        this.engineStarting = false;
        const code = (error as { code?: string })?.code ?? 'ENGINE_START_FAILED';
        this.emit({ source: 'session', event: { type: 'engineStartFailed', code } });
        // Without audio there is no call: end it honestly rather than leave a silent one open.
        this.end();
      },
    );
  }

  private onEngine(event: EngineEvent): void {
    this.emit({ source: 'engine', event });
    switch (event.type) {
      case 'uplink':
        // Only an engine without its own uplink (tests, fakes) hands its packets over here.
        this.client.sendAudio(event.captureMs, event.packet);
        return;
      case 'playout':
        // §9: a mark of a reply already cut or closed (the platform reports presented frames late) is still sent as heard,
        // but it never makes ANDEEL audible again (nothing of that reply plays on, and it will report no drain).
        if (event.callTurnIndex > this.cutThrough && event.callTurnIndex >= this.closedBelow) this.audibleTurn = event.callTurnIndex;
        this.latest = { callTurnIndex: event.callTurnIndex, chunkSeq: event.chunkSeq, playedMs: event.playedMs };
        if (!this.sent || this.sent.callTurnIndex !== event.callTurnIndex || event.playedMs - this.sent.playedMs >= this.playoutIntervalMs) {
          if (this.mayReport()) this.flushPlayout('PERIODIC');
        }
        return;
      case 'replyDrained':
        if (this.audibleTurn === event.callTurnIndex) this.audibleTurn = null;
        if (this.queuedTurn === event.callTurnIndex) this.queuedTurn = null;
        this.flushPlayout('DRAINED');
        return;
      case 'bargeIn':
        if (event.action !== 'STOP') return;
        this.audibleTurn = null;
        this.cutThrough = Math.max(this.cutThrough, event.callTurnIndex);
        if (this.queuedTurn !== null && this.queuedTurn <= this.cutThrough) this.queuedTurn = null;
        // The cut a typed message asked for (its mark already went out ahead of TEXT_TURN) or a closed reply's (the server
        // holds its close): it is not the person speaking.
        if (event.forced && this.quietCuts > 0) {
          this.quietCuts -= 1;
          return;
        }
        this.onCut(event);
        return;
      case 'hold':
        this.held = true;
        if (this.client.callState !== 'ACTIVE') {
          this.emit({ source: 'session', event: { type: 'holdBeforeActive' } });
          this.end();
          return;
        }
        this.syncMute(event.captureMs, 'HOLD');
        this.client.holdBracketed();
        return;
      case 'resume':
        this.held = false;
        this.syncMute(event.captureMs, 'HOLD');
        this.playAfterHold();
        return;
      case 'markEcho': {
        const mark = this.marks.get(event.token);
        this.marks.delete(event.token);
        if (mark && mark.connection === this.connection) this.client.sendMarkEcho(mark.seq, event.captureMs);
        return;
      }
      default:
    }
  }

  /**
   * VOICE-12: the engine's local cut of reply `callTurnIndex`, which the server has closed. The engine cuts its newest
   * admitted reply, which is this one (`queuedTurn`). No PLAYOUT and no BARGE_IN: the server's close already fixed what
   * was heard, and a later mark of a closed reply is only counted late.
   */
  private cutClosed(callTurnIndex: number, cause: StaleReplyCause): void {
    if (callTurnIndex <= this.cutThrough) return;
    this.cutThrough = callTurnIndex;
    this.queuedTurn = null;
    this.audibleTurn = null;
    if (!this.quietCut()) return;
    this.counters.staleReplyCuts += 1;
    this.emit({ source: 'session', event: { type: 'staleReplyCut', callTurnIndex, cause } });
  }

  /** The engine's local cut, its forced barge-in announced as quiet first (an engine may report it before returning). */
  private quietCut(): boolean {
    this.quietCuts += 1;
    if (this.engine.cutReply?.() === true) return true;
    this.quietCuts -= 1;
    return false;
  }

  private onCut(event: EngineBargeIn): void {
    if (event.finalChunkSeq !== null && event.finalChunkSeq !== undefined && event.finalPlayedMs !== null && event.finalPlayedMs !== undefined) {
      const final = { callTurnIndex: event.callTurnIndex, chunkSeq: event.finalChunkSeq, playedMs: event.finalPlayedMs };
      if (!this.latest || this.latest.callTurnIndex < final.callTurnIndex || (this.latest.callTurnIndex === final.callTurnIndex && this.latest.playedMs < final.playedMs)) {
        this.latest = final;
      }
    }
    this.flushPlayout('CUT');
    this.client.sendBargeIn(event.callTurnIndex, event.onsetCaptureMs);
    this.emit({ source: 'session', event: { type: 'bargeInSent', callTurnIndex: event.callTurnIndex, captureMs: event.onsetCaptureMs } });
  }

  /** One reply packet towards the engine. */
  private replyAudio(callTurnIndex: number, chunkSeq: number, offsetMs: number, packet: Uint8Array): void {
    if (callTurnIndex < this.closedBelow) {
      this.emit({ source: 'session', event: { type: 'replyAdmission', callTurnIndex, chunkSeq, admission: 'LATE_AFTER_CUT' } });
      return;
    }
    if (this.held && callTurnIndex > this.newestAdmitted && callTurnIndex > (this.heldReply?.callTurnIndex ?? -1)) {
      this.heldReply = { callTurnIndex, fromChunkSeq: null, packets: [] };
    }
    if (this.heldReply?.callTurnIndex === callTurnIndex) {
      this.heldReply.packets.push({ chunkSeq, offsetMs, packet });
      return;
    }
    // A newer reply exists only after its commit closed every older one: what is still queued of those is not played.
    if (this.queuedTurn !== null && callTurnIndex > this.queuedTurn) this.cutClosed(this.queuedTurn, 'NEWER_REPLY');
    const admission = this.engine.enqueueReply(callTurnIndex, chunkSeq, offsetMs, packet);
    if (admission === 'ACCEPT') {
      this.queuedTurn = Math.max(this.queuedTurn ?? -1, callTurnIndex);
      this.newestAdmitted = Math.max(this.newestAdmitted, callTurnIndex);
    }
    this.emit({ source: 'session', event: { type: 'replyAdmission', callTurnIndex, chunkSeq, admission } });
  }

  private resumeReply(callTurnIndex: number, fromChunkSeq: number): void {
    const resumed = callTurnIndex >= this.closedBelow && callTurnIndex === this.cutThrough && !this.held
      && this.engine.resumeReply?.(callTurnIndex, fromChunkSeq) === true;
    if (resumed) this.cutThrough = callTurnIndex - 1;
    this.emit({ source: 'session', event: { type: 'replyResume', callTurnIndex, fromChunkSeq, resumed } });
  }

  /** R3 WP1: the reply kept during a hold, in order, as if it came now (a closed reply's packets are refused). */
  private playAfterHold(): void {
    const kept = this.heldReply;
    this.heldReply = null;
    if (!kept) return;
    if (kept.fromChunkSeq !== null) this.resumeReply(kept.callTurnIndex, kept.fromChunkSeq);
    for (const p of kept.packets) this.replyAudio(kept.callTurnIndex, p.chunkSeq, p.offsetMs, p.packet);
  }

  /** One report from the allowance. A report refused here is lost to nothing: the next one says as much and more. */
  private mayReport(): boolean {
    const now = this.now();
    this.reports = Math.min(REPORT_BURST, this.reports + (Math.max(0, now - this.reportsAt) * REPORTS_PER_SECOND) / 1000);
    this.reportsAt = now;
    if (this.reports < 1) return false;
    this.reports -= 1;
    return true;
  }

  /** Sends the latest heard mark if it moves the last one sent forward (the server keeps the highest only, P1). */
  private flushPlayout(cause: 'PERIODIC' | 'DRAINED' | 'CUT'): void {
    const mark = this.latest;
    if (!mark) return;
    const sent = this.sent;
    if (sent && sent.callTurnIndex === mark.callTurnIndex && sent.playedMs >= mark.playedMs) return;
    if (sent && sent.callTurnIndex > mark.callTurnIndex) return;
    this.sent = mark;
    this.client.sendPlayout(mark.callTurnIndex, mark.chunkSeq, mark.playedMs);
    this.emit({ source: 'session', event: { type: 'playoutSent', ...mark, cause } });
  }
}
