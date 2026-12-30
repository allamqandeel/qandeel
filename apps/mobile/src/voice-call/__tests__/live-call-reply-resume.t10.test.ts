/**
 * RECOVERY-01 Task 10 (QRE-02) — the phone's side of the reversible interruption (protocol v4, REPLY_RESUME).
 *
 * `LedgerEngine` plays reply audio by the rules of the native engines (`ReplyLedger.kt` / `ReplyLedger.swift`): the cut
 * strikes the newest admitted reply and refuses its later packets; `resumeReply` lifts the cut of exactly that reply and
 * admits its packets again from the chunk named.
 */
import { LiveCallSession, type LiveCallSessionEvent } from '../live-call-session';
import { LIVE_CALL_PROTOCOL } from '../live-call-protocol';
import { LIVE_CALL_PROTOCOL_V3 } from '../live-call-protocol-v3';
import { LIVE_CALL_PROTOCOL_V4, parseServerMessageV4 } from '../live-call-protocol-v4';
import type { EngineDescription, EngineEvent, EngineStartOptions, ReplyAdmission, VoiceCallEngine } from '../voice-call-engine';
import { CALL_ID, CLIENT_ID, ManualTimers, reply, SESSION_ID, socketRecorder, state } from '../__fixtures__/live-call-test-kit';

class LedgerEngine implements VoiceCallEngine {
  private listener: ((event: EngineEvent) => void) | null = null;
  private currentTurn = -1;
  private cutThrough = -1;
  private lastChunk = -1;
  private lastHeard: { callTurnIndex: number; chunkSeq: number; playedMs: number } | null = null;
  private readonly pending: { callTurnIndex: number; chunkSeq: number; offsetMs: number }[] = [];
  readonly heard: string[] = [];
  running = false;
  private held = false;

  async start(_options: EngineStartOptions): Promise<EngineDescription> {
    this.running = true;
    return {};
  }

  async stop(): Promise<void> {
    this.running = false;
  }

  setMuted(): void {}

  describe(): EngineDescription | null {
    return null;
  }

  subscribe(listener: (event: EngineEvent) => void): () => void {
    this.listener = listener;
    return () => {
      this.listener = null;
    };
  }

  enqueueReply(callTurnIndex: number, chunkSeq: number, offsetMs: number): ReplyAdmission {
    if (!this.running) return 'NOT_RUNNING';
    if (this.held) return 'HELD';
    if (callTurnIndex <= this.cutThrough) return 'LATE_AFTER_CUT';
    if (callTurnIndex < this.currentTurn) return 'STALE_REPLY';
    if (callTurnIndex > this.currentTurn) {
      this.currentTurn = callTurnIndex;
      this.lastChunk = -1;
    }
    if (chunkSeq <= this.lastChunk) return 'REPEATED_OR_REORDERED';
    this.lastChunk = chunkSeq;
    this.pending.push({ callTurnIndex, chunkSeq, offsetMs });
    return 'ACCEPT';
  }

  private cut(forced: boolean, onsetCaptureMs: number): void {
    const turn = this.currentTurn;
    this.cutThrough = Math.max(this.cutThrough, turn);
    for (let i = this.pending.length - 1; i >= 0; i -= 1) if (this.pending[i]!.callTurnIndex <= turn) this.pending.splice(i, 1);
    const final = this.lastHeard && this.lastHeard.callTurnIndex === turn ? this.lastHeard : null;
    this.listener?.({
      type: 'bargeIn', action: 'STOP', callTurnIndex: turn, onsetCaptureMs, detectCaptureMs: onsetCaptureMs + 200, detectedAtNs: 0, forced,
      finalChunkSeq: final?.chunkSeq ?? null, finalPlayedMs: final?.playedMs ?? null,
    });
  }

  cutReply(): boolean {
    if (!this.running) return false;
    this.cut(true, 0);
    return true;
  }

  /** The person's voice over QANDEEL: the native detector's onset and local cut. */
  onset(captureMs: number): void {
    this.cut(false, captureMs);
  }

  /** Another call takes the audio: the native engine plays and admits nothing until it ends. */
  hold(captureMs: number): void {
    this.held = true;
    this.listener?.({ type: 'hold', captureMs, cause: 'INTERRUPTION' });
  }

  unhold(captureMs: number): void {
    this.held = false;
    this.listener?.({ type: 'resume', captureMs });
  }

  resumeReply(callTurnIndex: number, fromChunkSeq: number): boolean {
    if (this.held || !this.running || callTurnIndex !== this.cutThrough || callTurnIndex !== this.currentTurn) return false;
    this.cutThrough = callTurnIndex - 1;
    this.lastChunk = fromChunkSeq - 1;
    return true;
  }

  play(n: number): void {
    for (let i = 0; i < n; i += 1) {
      const p = this.pending.shift();
      if (!p) return;
      this.heard.push(`${p.callTurnIndex}:${p.chunkSeq}`);
      this.lastHeard = { callTurnIndex: p.callTurnIndex, chunkSeq: p.chunkSeq, playedMs: p.offsetMs + 20 };
      this.listener?.({ type: 'playout', ...this.lastHeard, presentedFrame: 0, source: 'TIMESTAMP' });
      if (this.pending.length === 0) this.listener?.({ type: 'replyDrained', callTurnIndex: p.callTurnIndex, chunkSeq: p.chunkSeq });
    }
  }
}

const flush = () => new Promise((resolve) => setImmediate(resolve));
const TURN_ID = '44444444-4444-4444-8444-444444444444';

async function setup(options: { engine?: VoiceCallEngine; select?: string } = {}) {
  const engine = (options.engine ?? new LedgerEngine()) as LedgerEngine;
  const { factory, sockets } = socketRecorder();
  const events: LiveCallSessionEvent[] = [];
  const session = new LiveCallSession({
    url: 'wss://api.example.test/voice/calls/connect', accessToken: () => 't', callId: CALL_ID, sessionId: SESSION_ID, clientInstanceId: CLIENT_ID,
    socketFactory: factory, timers: new ManualTimers(), engine, offerAttention: true,
    engineOptions: { route: 'SPEAKER', capture: 'VOICE_COMMUNICATION', aec: true, bargeIn: 'STOP' },
    onEvent: (e) => events.push(e),
  });
  session.start();
  const socket = sockets[0]!;
  socket.protocol = options.select ?? LIVE_CALL_PROTOCOL_V4;
  socket.open();
  socket.server(state({ state: 'CONNECTING', epoch: 1 }));
  socket.server(state({ state: 'ACTIVE', epoch: 1, resumeFromCaptureMs: 0 }));
  await flush();
  const send = (turn: number, from: number, to: number) => {
    for (let c = from; c < to; c += 1) socket.serverBinary(reply(1, turn, c));
  };
  const resume = (callTurnIndex: number, fromChunkSeq: number) => socket.serverText(JSON.stringify({ type: 'REPLY_RESUME', callTurnIndex, fromChunkSeq }));
  const commit = (callTurnIndex: number) => socket.serverText(JSON.stringify({ type: 'TURN_COMMITTED', role: 'USER', callTurnIndex, turnId: TURN_ID, clientTurnId: null }));
  const resumes = () => events.flatMap((e) => (e.source === 'session' && e.event.type === 'replyResume' ? [e.event] : []));
  return { engine, socket, events, session, send, resume, resumes, commit };
}

describe('RECOVERY-01 Task 10 — REPLY_RESUME on the phone (protocol v4)', () => {
  it('offers v4 ahead of v3 only when the engine can lift its own cut, and says v: 4 in HELLO', async () => {
    const { socket } = await setup();
    expect(socket.offered).toEqual([LIVE_CALL_PROTOCOL_V4, LIVE_CALL_PROTOCOL_V3, LIVE_CALL_PROTOCOL]);
    expect(socket.texts()[0]).toMatchObject({ type: 'HELLO', v: 4 });
    const plain = new LedgerEngine();
    (plain as unknown as { resumeReply?: unknown }).resumeReply = undefined;
    const old = await setup({ engine: plain, select: LIVE_CALL_PROTOCOL_V3 });
    expect(old.socket.offered).toEqual([LIVE_CALL_PROTOCOL_V3, LIVE_CALL_PROTOCOL]);
    expect(old.socket.texts()[0]).toMatchObject({ type: 'HELLO', v: 3 });
  });

  it('R3 WP1: a resume that comes while another call has the audio waits for it to end: nothing of the reply is lost or repeated', async () => {
    const { engine, socket, send, resume, resumes } = await setup();
    send(2, 0, 30);
    engine.play(10);
    engine.onset(5_000);
    engine.hold(5_200);
    expect(socket.controls().at(-1)).toMatchObject({ type: 'MUTE' });
    resume(2, 10); // the server decides at the MUTE
    send(2, 10, 40);
    expect(resumes()).toEqual([]);
    engine.unhold(9_000);
    expect(resumes()).toEqual([expect.objectContaining({ callTurnIndex: 2, fromChunkSeq: 10, resumed: true })]);
    engine.play(30);
    expect(engine.heard).toEqual(Array.from({ length: 40 }, (_, i) => `2:${i}`));
  });

  it('R3 WP1: the answer to what was said before a hold comes during it (the MUTE ends the turn): it is heard whole once the hold ends', async () => {
    const { engine, send, commit } = await setup();
    send(2, 0, 10);
    engine.play(10);
    engine.hold(5_200);
    commit(4);
    send(4, 0, 20);
    send(2, 10, 20); // the reply that was playing at the hold stays struck, as always
    engine.unhold(9_000);
    send(4, 20, 30);
    engine.play(40);
    expect(engine.heard.slice(10)).toEqual(Array.from({ length: 30 }, (_, i) => `4:${i}`));
  });

  it('a cut reply the server resumes plays on from the chunk named: nothing heard twice, PLAYOUT keeps rising, and a second onset is a new BARGE_IN', async () => {
    const { engine, socket, send, resume, resumes } = await setup();
    send(2, 0, 100);
    engine.play(10);
    engine.onset(5_000);
    // As always: the final heard mark, then BARGE_IN, and the rest of that reply is refused.
    expect(socket.controls().filter((m) => m.type === 'PLAYOUT' || m.type === 'BARGE_IN').slice(-2)).toEqual([
      expect.objectContaining({ type: 'PLAYOUT', callTurnIndex: 2, chunkSeq: 9, playedMs: 200 }),
      expect.objectContaining({ type: 'BARGE_IN', callTurnIndex: 2, captureMs: 5_000 }),
    ]);
    send(2, 100, 105);
    engine.play(50);
    expect(engine.heard).toHaveLength(10);
    // No turn followed: the server resumes it from the first chunk not heard and sends them again.
    resume(2, 10);
    expect(resumes()).toEqual([{ type: 'replyResume', callTurnIndex: 2, fromChunkSeq: 10, resumed: true }]);
    send(2, 10, 105);
    engine.play(30);
    expect(engine.heard).toEqual(Array.from({ length: 40 }, (_, c) => `2:${c}`));
    expect(socket.controls().filter((m) => m.type === 'PLAYOUT').at(-1)).toMatchObject({ callTurnIndex: 2, chunkSeq: 39, playedMs: 800 });
    // The person really interrupts now.
    engine.onset(9_000);
    expect(socket.controls().filter((m) => m.type === 'BARGE_IN')).toHaveLength(2);
    expect(socket.controls().at(-1)).toMatchObject({ type: 'BARGE_IN', callTurnIndex: 2, captureMs: 9_000 });
    engine.play(100);
    expect(engine.heard).toHaveLength(40);
  });

  it('a superseded reply never resumes: after a newer turn committed (or its REPLY_END INTERRUPTED) REPLY_RESUME is ignored and its packets stay refused', async () => {
    const { engine, socket, send, resume, resumes } = await setup();
    send(2, 0, 50);
    engine.play(5);
    engine.onset(1_000);
    socket.server({ type: 'REPLY_END', callTurnIndex: 2, chunks: 50, deliveryState: 'INTERRUPTED' });
    socket.server({ type: 'TURN_COMMITTED', callTurnIndex: 3, role: 'USER', turnId: TURN_ID, clientTurnId: null });
    resume(2, 5);
    expect(resumes()).toEqual([{ type: 'replyResume', callTurnIndex: 2, fromChunkSeq: 5, resumed: false }]);
    send(2, 5, 50);
    send(3, 0, 10);
    engine.play(100);
    expect(engine.heard.slice(5)).toEqual(Array.from({ length: 10 }, (_, c) => `3:${c}`));
  });

  it('REPLY_RESUME for a reply that was not cut here changes nothing', async () => {
    const { engine, send, resume, resumes } = await setup();
    send(2, 0, 20);
    engine.play(5);
    resume(2, 0);
    expect(resumes()).toEqual([{ type: 'replyResume', callTurnIndex: 2, fromChunkSeq: 0, resumed: false }]);
    send(2, 0, 5);
    engine.play(100);
    expect(engine.heard).toEqual(Array.from({ length: 20 }, (_, c) => `2:${c}`));
  });

  it('the message is exact, and exists only under v4', async () => {
    expect(parseServerMessageV4(JSON.stringify({ type: 'REPLY_RESUME', callTurnIndex: 2, fromChunkSeq: 7 }))).toEqual({ type: 'REPLY_RESUME', callTurnIndex: 2, fromChunkSeq: 7 });
    for (const bad of [{ type: 'REPLY_RESUME', callTurnIndex: 2 }, { type: 'REPLY_RESUME', callTurnIndex: -1, fromChunkSeq: 0 }, { type: 'REPLY_RESUME', callTurnIndex: 2, fromChunkSeq: 1.5 },
      { type: 'REPLY_RESUME', callTurnIndex: 2, fromChunkSeq: 0, extra: 1 }]) {
      expect(parseServerMessageV4(JSON.stringify(bad))).toBeNull();
    }
    expect(parseServerMessageV4(JSON.stringify({ type: 'REPLY_END', callTurnIndex: 2, chunks: 3, deliveryState: 'COMPLETE' }))).toMatchObject({ type: 'REPLY_END' });
    const v3 = await setup({ select: LIVE_CALL_PROTOCOL_V3 });
    v3.resume(2, 0);
    expect(v3.events.some((e) => e.source === 'client' && e.event.type === 'serverFault')).toBe(true);
  });
});
