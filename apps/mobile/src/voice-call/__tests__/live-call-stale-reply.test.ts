/**
 * RECOVERY-01 Task 9.1 — QAN-BL-VOICE-12: a reply the server closed is not played on behind its close, and the next reply
 * does not queue behind it.
 *
 * `LedgerEngine` plays reply audio by the rules of the native engines (`ReplyLedger.kt` / `ReplyLedger.swift` and the
 * playback FIFO of `CallAudioEngine.kt` / `CallEngineCore.swift`): a packet is admitted when its reply was not cut and is
 * not older than the newest admitted reply; admitted packets play in arrival order; the local cut (`forceBargeIn`) cuts
 * the NEWEST admitted reply, strikes every queued packet of it and of every older reply, and reports a forced barge-in.
 */
import { LiveCallSession, type LiveCallSessionEvent } from '../live-call-session';
import type { EngineDescription, EngineEvent, EngineStartOptions, ReplyAdmission, VoiceCallEngine } from '../voice-call-engine';
import { CALL_ID, CLIENT_ID, ManualTimers, reply, SESSION_ID, socketRecorder, state } from '../__fixtures__/live-call-test-kit';

const TURN_ID = '44444444-4444-4444-8444-444444444444';

class LedgerEngine implements VoiceCallEngine {
  private listener: ((event: EngineEvent) => void) | null = null;
  private currentTurn = -1;
  private cutThrough = -1;
  private lastChunk = -1;
  private readonly pending: { callTurnIndex: number; chunkSeq: number; offsetMs: number }[] = [];
  /** What the person heard, in order: `turn:chunk`. */
  readonly heard: string[] = [];
  cuts = 0;
  running = false;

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

  cutReply(): boolean {
    if (!this.running) return false;
    this.cuts += 1;
    const turn = this.currentTurn;
    this.cutThrough = Math.max(this.cutThrough, turn);
    for (let i = this.pending.length - 1; i >= 0; i -= 1) if (this.pending[i]!.callTurnIndex <= turn) this.pending.splice(i, 1);
    this.emit({ type: 'bargeIn', action: 'STOP', callTurnIndex: turn, onsetCaptureMs: 0, detectCaptureMs: 0, detectedAtNs: 0, forced: true });
    return true;
  }

  /** The platform presents the next `n` queued packets (20 ms each), with heard marks, and reports a drain when empty. */
  play(n: number): void {
    for (let i = 0; i < n; i += 1) {
      const p = this.pending.shift();
      if (!p) return;
      this.heard.push(`${p.callTurnIndex}:${p.chunkSeq}`);
      this.emit({ type: 'playout', callTurnIndex: p.callTurnIndex, chunkSeq: p.chunkSeq, playedMs: p.offsetMs + 20, presentedFrame: 0, source: 'TIMESTAMP' });
      if (this.pending.length === 0) this.emit({ type: 'replyDrained', callTurnIndex: p.callTurnIndex, chunkSeq: p.chunkSeq });
    }
  }

  emit(event: EngineEvent): void {
    this.listener?.(event);
  }
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

async function setup() {
  const engine = new LedgerEngine();
  const { factory, sockets } = socketRecorder();
  const timers = new ManualTimers();
  const events: LiveCallSessionEvent[] = [];
  const session = new LiveCallSession({
    url: 'wss://api.example.test/voice/calls/connect', accessToken: () => 't', callId: CALL_ID, sessionId: SESSION_ID, clientInstanceId: CLIENT_ID,
    socketFactory: factory, timers, engine,
    engineOptions: { route: 'EARPIECE', capture: 'VOICE_COMMUNICATION', aec: true, bargeIn: 'STOP' },
    onEvent: (e) => events.push(e),
  });
  session.start();
  sockets[0]!.open();
  sockets[0]!.server(state({ state: 'CONNECTING', epoch: 1 }));
  sockets[0]!.server(state({ state: 'ACTIVE', epoch: 1, resumeFromCaptureMs: 0 }));
  await flush();
  const send = (epoch: number, turn: number, from: number, to: number, socket = sockets.at(-1)!) => {
    for (let c = from; c < to; c += 1) socket.serverBinary(reply(epoch, turn, c));
  };
  return { engine, sockets, timers, events, session, send };
}

const committed = (callTurnIndex: number) => ({ type: 'TURN_COMMITTED' as const, callTurnIndex, role: 'USER' as const, turnId: TURN_ID, clientTurnId: null });
const replyEnd = (callTurnIndex: number, chunks: number, deliveryState: 'COMPLETE' | 'INTERRUPTED' | 'WITHHELD_TAIL' | 'FAILED') =>
  ({ type: 'REPLY_END' as const, callTurnIndex, chunks, deliveryState });
const turnsHeardAfter = (heard: readonly string[], index: number) => heard.slice(index).map((h) => Number(h.split(':')[0]));
const staleCuts = (events: readonly LiveCallSessionEvent[]) =>
  events.flatMap((e) => (e.source === 'session' && e.event.type === 'staleReplyCut' ? [e.event] : []));

describe('QAN-BL-VOICE-12 — the server closed a reply the phone never cut (no local barge-in)', () => {
  it('negative control (the HONOR call): the closed reply stops at the commit and the next reply plays at once, not behind it', async () => {
    const { engine, sockets, send, events } = await setup();
    const socket = sockets[0]!;
    send(1, 2, 0, 600); // a 12 s reply, delivered faster than real time
    engine.play(100); // 2 s heard; then speech the phone did not take as a barge-in (a television) commits turn 3
    socket.server(replyEnd(2, 600, 'INTERRUPTED'));
    socket.server(committed(3));
    const atCommit = engine.heard.length;
    send(1, 3, 0, 50);
    engine.play(1000);
    expect(turnsHeardAfter(engine.heard, atCommit)).toEqual(Array.from({ length: 50 }, () => 3));
    expect(engine.cuts).toBe(1);
    expect(staleCuts(events)).toEqual([{ type: 'staleReplyCut', callTurnIndex: 2, cause: 'REPLY_END' }]);
    // The server's cut is not the person speaking: no BARGE_IN, and the new reply's heard marks go out as usual.
    expect(socket.controls().filter((m) => m.type === 'BARGE_IN')).toHaveLength(0);
    expect(socket.controls().filter((m) => m.type === 'PLAYOUT').at(-1)).toMatchObject({ callTurnIndex: 3, chunkSeq: 49, playedMs: 1000 });
  });

  it('a commit that closes a reply FAILED (its speech failed mid-reply) cuts what is still queued of it at TURN_COMMITTED', async () => {
    const { engine, sockets, send, events } = await setup();
    const socket = sockets[0]!;
    send(1, 2, 0, 200);
    engine.play(20);
    socket.server(replyEnd(2, 200, 'FAILED')); // its own close: not a cut (a recovery line may be what plays)
    expect(engine.cuts).toBe(0);
    socket.server(committed(3));
    expect(staleCuts(events)).toEqual([{ type: 'staleReplyCut', callTurnIndex: 2, cause: 'COMMITTED' }]);
    send(1, 3, 0, 10);
    engine.play(1000);
    expect(engine.heard.slice(20)).toEqual(Array.from({ length: 10 }, (_, c) => `3:${c}`));
  });

  it('a resumed connection that never saw the close: the newer reply’s first packet cuts the older one before it is queued', async () => {
    const { engine, sockets, timers, send } = await setup();
    send(1, 2, 0, 300);
    engine.play(50);
    sockets[0]!.drop(1006); // REPLY_END(2) and TURN_COMMITTED(3) went with this connection
    timers.advance(250);
    sockets[1]!.open();
    sockets[1]!.server(state({ state: 'ACTIVE', epoch: 2, resumeFromCaptureMs: 0 }));
    const atResume = engine.heard.length;
    send(2, 3, 0, 40);
    engine.play(1000);
    expect(turnsHeardAfter(engine.heard, atResume)).toEqual(Array.from({ length: 40 }, () => 3));
    expect(engine.cuts).toBe(1);
  });

  it('never cuts a reply the server did not close, nor the reply that follows the close', async () => {
    const { engine, sockets, send, events } = await setup();
    const socket = sockets[0]!;
    send(1, 2, 0, 50);
    socket.server(replyEnd(2, 50, 'COMPLETE')); // its own end: every packet sent, still playing
    socket.server(replyEnd(2, 50, 'WITHHELD_TAIL'));
    engine.play(1000);
    expect(engine.heard).toHaveLength(50);
    // A reply that failed with no audio: its recovery line is REPLY_AUDIO of the same exchange, then REPLY_END FAILED.
    send(1, 4, 0, 30);
    socket.server(replyEnd(4, 30, 'FAILED'));
    engine.play(1000);
    expect(engine.heard).toHaveLength(80);
    // A drained reply is not cut again at the next commit.
    socket.server(committed(5));
    expect(engine.cuts).toBe(0);
    expect(staleCuts(events)).toHaveLength(0);
  });

  it('an INTERRUPTED close of an older reply (the call’s end, a resend) never cuts a newer reply that plays', async () => {
    const { engine, sockets, send } = await setup();
    const socket = sockets[0]!;
    send(1, 3, 0, 40);
    socket.server(replyEnd(2, 10, 'INTERRUPTED'));
    socket.server(committed(3)); // a resend of an older commit's message names no newer turn
    engine.play(1000);
    expect(engine.heard).toHaveLength(40);
    expect(engine.cuts).toBe(0);
  });

  it('after a local barge-in or a typed message cut the reply, the server’s close cuts nothing twice', async () => {
    const { engine, sockets, send, session } = await setup();
    const socket = sockets[0]!;
    send(1, 2, 0, 100);
    engine.play(10);
    session.sendText('55555555-5555-4555-8555-555555555555', 'hi');
    expect(engine.cuts).toBe(1);
    socket.server(replyEnd(2, 100, 'INTERRUPTED'));
    socket.server(committed(3));
    send(1, 3, 0, 20);
    engine.play(1000);
    expect(engine.cuts).toBe(1);
    expect(engine.heard.slice(10)).toEqual(Array.from({ length: 20 }, (_, c) => `3:${c}`));
  });
});
