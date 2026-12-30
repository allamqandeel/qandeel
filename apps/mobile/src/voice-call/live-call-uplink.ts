/**
 * R3 WP1 (QAN-BL-VOICE-24) — everything the phone SENDS on a live call, in one ordered log, behind one port.
 *
 * The microphone used to reach the socket through the app's JavaScript thread, so anything that stopped that thread (the
 * live Map, a list, a slow phone) stopped the person's voice, and past the server's 3 s the connection. The log, the audio
 * numbering, the frame encoding, the HEARTBEAT and the socket itself now live beside the engine
 * (`modules/andeel-voice-call`: `LiveCallUplink`, one implementation per platform): a packet goes from the capture thread to
 * the socket without JS. {@link LiveCallClient} still decides everything a message MEANS (begin, resume, mute, end) and
 * hands the result here.
 *
 * What keeps the frozen protocol's order: audio and controls share the ONE log, and the port is the only writer of the
 * socket. A microphone change closes or opens the log's gate at the exact place its MUTE / UNMUTE stands in it, and a hold
 * closes it by itself (natively, at the hold), until the client has written its MUTE.
 *
 * {@link JsLiveCallUplink} is the reference implementation, over any {@link LiveCallSocket}: the tests and the fake engines
 * use it. The native ones follow it case for case (`LiveCallUplinkTest.kt`, `LiveCallUplinkTests.swift`).
 */
import { AUDIO_PACKET_MS, encodeAudioFrame, LIVE_CALL_LIMITS } from './live-call-protocol';

export interface UplinkControl {
  readonly msgId: number;
  readonly text: string;
  /** A TEXT_TURN is settled by its own ACK / REFUSED only, never by a STATE's `lastMsgId` (protocol §0 CP4). */
  readonly ownAckOnly: boolean;
  /** A PLAYOUT's reply: a newer mark of the same reply takes the older one's place in the log (QAN-BL-VOICE-06). */
  readonly playoutOf: number | null;
}

export interface UplinkResume {
  readonly epoch: number;
  readonly lastMsgId: number;
  /** This connection said `resume: true`. */
  readonly resuming: boolean;
  /** Where the server's USER track ends; null: no audio is owed. */
  readonly fromCaptureMs: number | null;
}

export interface UplinkCounters {
  readonly audioSent: number;
  readonly audioBuffered: number;
}

export interface LiveCallUplink {
  /** A control message: logged until it is settled, and sent now when the connection is live. */
  control(control: UplinkControl): void;
  settle(msgId: number): void;
  /** Outside the log (HELLO, MARK_ECHO): sent now on the current socket, or not at all. */
  raw(text: string): void;
  /** The STATE of a fresh connection arrived: settle, resend in the original order, then go live. */
  resume(state: UplinkResume): { readonly controls: number; readonly audio: number };
  /** The capture instant of the next packet, on the log's clock (where a MUTE / UNMUTE of the person stands). */
  nextCaptureMs(): number;
  /** Close (true) or open (false) the audio gate. Muted audio is never produced: no seq is spent. */
  setMuted(muted: boolean): void;
  /** The client has written the MUTE of one hold: that hold no longer keeps the gate closed by itself. */
  holdBracketed(): void;
  /** Start the HEARTBEAT of the connection that just opened. */
  startHeartbeat(): void;
  /** The app's logic is alive. Called about once a second; without it the native side stops by itself. */
  alive(): void;
  counters(): UplinkCounters;
  /** The call is over: forget everything and send nothing more. */
  clear(): void;
}

/** The one a client talks to, with the way its sockets are opened. */
export interface LiveCallTransport<Factory> {
  readonly openSocket: Factory;
  readonly uplink: LiveCallUplink;
}

type LogItem =
  | { readonly kind: 'audio'; readonly seq: number; readonly captureMs: number; readonly packet: Uint8Array }
  | { readonly kind: 'control'; readonly control: UplinkControl };

interface Wire {
  send(data: string | ArrayBuffer): void;
}

interface Timers {
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

export class JsLiveCallUplink implements LiveCallUplink {
  private wire: Wire | null = null;
  private epoch: number | null = null;
  private heartbeat: unknown = null;
  private heartbeatN = 0;
  private nextSeq = 0;
  private muted = false;
  private over = false;
  private readonly log: LogItem[] = [];
  private newestCaptureMs = -AUDIO_PACKET_MS;
  private readonly count = { audioSent: 0, audioBuffered: 0 };

  constructor(private readonly timers: Timers) {}

  attach(wire: Wire): void {
    this.detach();
    this.wire = wire;
  }

  detach(): void {
    if (this.heartbeat !== null) this.timers.clearInterval(this.heartbeat);
    this.heartbeat = null;
    this.wire = null;
    this.epoch = null;
  }

  /** One packet the engine produced at `captureMs`. */
  audio(captureMs: number, packet: Uint8Array): void {
    if (this.over || this.muted || captureMs % AUDIO_PACKET_MS !== 0) return;
    const item: LogItem = { kind: 'audio', seq: this.nextSeq, captureMs, packet };
    this.nextSeq = (this.nextSeq + 1) >>> 0;
    this.newestCaptureMs = captureMs;
    this.log.push(item);
    this.trim();
    if (this.epoch !== null) this.sendItem(item);
    else this.count.audioBuffered += 1;
  }

  control(control: UplinkControl): void {
    if (this.over) return;
    if (control.playoutOf !== null) {
      for (let i = this.log.length - 1; i >= 0; i -= 1) {
        const item = this.log[i]!;
        if (item.kind === 'control' && item.control.playoutOf === control.playoutOf) this.log.splice(i, 1);
      }
    }
    this.log.push({ kind: 'control', control });
    if (this.epoch !== null) this.raw(control.text);
  }

  settle(msgId: number): void {
    const index = this.log.findIndex((item) => item.kind === 'control' && item.control.msgId === msgId);
    if (index >= 0) this.log.splice(index, 1);
  }

  raw(text: string): void {
    try {
      this.wire?.send(text);
    } catch {
      // the close event follows
    }
  }

  resume({ epoch, lastMsgId, resuming, fromCaptureMs }: UplinkResume): { controls: number; audio: number } {
    let controls = 0;
    let audio = 0;
    this.epoch = epoch;
    if (resuming) {
      for (let i = this.log.length - 1; i >= 0; i -= 1) {
        const item = this.log[i]!;
        if (item.kind === 'control' && !item.control.ownAckOnly && item.control.msgId <= lastMsgId) this.log.splice(i, 1);
      }
    }
    for (const item of this.log) {
      if (item.kind === 'control') {
        this.raw(item.control.text);
        controls += 1;
      } else if (fromCaptureMs !== null && item.captureMs >= fromCaptureMs) {
        this.sendItem(item);
        audio += 1;
      }
    }
    return { controls, audio };
  }

  nextCaptureMs(): number {
    return this.newestCaptureMs + AUDIO_PACKET_MS;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /** Here a hold and its packets arrive in order on one thread: nothing to bracket. */
  holdBracketed(): void {}

  startHeartbeat(): void {
    if (this.heartbeat !== null) this.timers.clearInterval(this.heartbeat);
    this.heartbeat = this.timers.setInterval(() => {
      this.raw(JSON.stringify({ type: 'HEARTBEAT', n: this.heartbeatN }));
      this.heartbeatN = (this.heartbeatN + 1) >>> 0;
    }, LIVE_CALL_LIMITS.heartbeatIntervalMs);
  }

  alive(): void {}

  counters(): UplinkCounters {
    return { ...this.count };
  }

  clear(): void {
    this.over = true;
    this.detach();
    this.log.length = 0;
  }

  private sendItem(item: Extract<LogItem, { kind: 'audio' }>): void {
    const frame = encodeAudioFrame({ epoch: this.epoch!, seq: item.seq, captureMs: item.captureMs, packet: item.packet });
    try {
      this.wire?.send(frame.buffer as ArrayBuffer);
    } catch {
      return; // the close event follows; the packet stays in the log
    }
    this.count.audioSent += 1;
  }

  /** Keeps the last `resendBufferMs` of audio; controls stay until the server settles them. */
  private trim(): void {
    const oldest = this.newestCaptureMs - LIVE_CALL_LIMITS.resendBufferMs + AUDIO_PACKET_MS;
    let i = 0;
    while (i < this.log.length) {
      const item = this.log[i]!;
      if (item.kind === 'audio' && item.captureMs < oldest) this.log.splice(i, 1);
      else i += 1;
    }
  }
}
