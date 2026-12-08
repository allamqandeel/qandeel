import { CorrelationService } from '../../observability/correlation.service';
import { TelemetryService } from '../../observability/telemetry.service';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { SpeechAdmissionGuard } from '../speech-admission.guard';
import { speechRetryDelayMs } from '../speech-retry.policy';
import type { ListenSynthesisRoute } from '../listen/listen-synthesis.route';
import type { LiveCallSpeechStream } from '../call/live-call-speech.port';
import type { CallFailureLine, CallRecoveryLineId } from '../call-turn/call-failure-line';
import { LiveCallConversationBinding, type LiveCallConversation, type LiveCallReplyOutcome } from '../call-turn/live-call-conversation.port';
import { CALL_SPEECH_STREAM } from '../call-turn/call-reply';
import { LiveCallTurnEngine } from '../call-turn/live-call-turn.engine';
import { FakeCallRecognizer, numberedCallLines } from '../call-turn/testing/fake-call-recognizer';
import { FakeCallTurnChannel } from '../call-turn/testing/fake-call-turn-channel';
import { InMemoryCallTurnStore } from '../call-turn/testing/in-memory-call-turn-store';
import { VertexSpeechAdapter } from './vertex-speech.adapter';
import { segmentTimeoutMs, VERTEX_SPEECH_LIMITS, VERTEX_SPEECH_MODEL, VERTEX_SPEECH_VOICE } from './vertex-speech.config';
import { FakeVertexSpeechServer, type FakeVertexBehaviour } from './testing/fake-vertex-speech.server';

/**
 * RECOVERY-01 Task 9.1, directive v1.2 §7 (Gemini) — the ACTUAL elapsed time of a call reply's speech recovery, measured
 * end to end on the production composition: the production turn engine and call reply, the production speech route as
 * voice.module.ts composes it (the REAL VertexSpeechAdapter with its 2 000 ms first-byte bound and its whole-request
 * bound `segmentTimeoutMs`, the production admission VERTEX_SPEECH_LIMITS: 4 running, 8 queued, ≤ 1 000 ms of queueing,
 * the breaker; the production backoff `speechRetryDelayMs`; the call's own budgets 3 000 / 7 000 ms) against a FAKE
 * Vertex endpoint on 127.0.0.1. Real clock. No network beyond loopback, no provider, no paid call, no database.
 *
 * Every time is measured from the moment the reply's speech was asked for (the brain releases its first piece at once)
 * to the first packet the phone receives: the reply's audio, or the recovery line's. It answers:
 *   G0  a healthy reply: what normal latency stays
 *   G1  fast 503s on every attempt of the first segment: when the person hears the line (longest and shortest pauses)
 *   G2  a 429 with Retry-After 2 s, then audio: the retry honours the provider and the reply is spoken
 *   G3  no first byte on every attempt (a hung provider): each attempt ends at the 2 000 ms first-byte bound
 *   G4  the instance's admission full (4 running, all hung): the queue wait, then the attempts
 *   G5  a later segment lost on every attempt: the first sentence is heard, then the line within the 7 000 ms budget
 * After each, the person's next turn is spoken normally on the same call: nothing is stranded.
 */

const FRAME = 640;
const loud = (): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2);
  return pcm;
};
const quiet = (): Buffer => Buffer.alloc(FRAME);
async function until(condition: () => boolean, ms = 30_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}
const LINE_BYTE: Readonly<Record<CallRecoveryLineId, number>> = { 'CALL-R-01': 0xf1, 'CALL-R-02': 0xf2, 'CALL-R-03': 0xf3, 'CALL-R-EN': 0xfe };
const FAILURE_LINE = Object.fromEntries(Object.entries(LINE_BYTE).map(([id, byte]) => [id, [0, 1, 2].map((i) => Buffer.from([byte, i]))])) as unknown as CallFailureLine;
const IDS = { userId: '00000000-0000-4000-8000-0000000000d1', callId: '00000000-0000-4000-8000-0000000000d2', sessionId: '00000000-0000-4000-8000-0000000000d3' };
const TOKEN = { accessToken: async () => 'fake-adc-access-token-for-tests-only-0000' };
const FIRST = 'أهلًا بك يا صديقي، سمعتك جيدًا.';
const SECOND = 'قل لي أكثر عن يومك وما حدث فيه.';

const server = new FakeVertexSpeechServer();
let baseUrl = '';
const metrics: Record<string, unknown> = {};
beforeAll(async () => { baseUrl = await server.start(); });
afterAll(async () => {
  await server.stop();
  console.log(`T91 v1.2 call speech recovery elapsed: ${JSON.stringify(metrics)}`);
});
afterEach(() => jest.restoreAllMocks());

/** The brain: two pieces released at once (the elapsed time is the speech path's alone). */
const brain: LiveCallConversation = {
  settleSafety: async (request) => { await request.storeSafety('ALLOW'); },
  reply: async (request): Promise<LiveCallReplyOutcome> => {
    await request.storeSafety('ALLOW');
    request.release(`${FIRST} `, { performance: plainPerformance(false), hints: [] });
    request.release(SECOND, { performance: plainPerformance(false), hints: [] });
    return { kind: 'COMPLETE', stages: { first_release: 0 } };
  },
};

class Call {
  readonly store = new InMemoryCallTurnStore();
  readonly admission = new SpeechAdmissionGuard(VERTEX_SPEECH_LIMITS);
  readonly route: ListenSynthesisRoute;
  readonly channel: FakeCallTurnChannel;
  readonly stream: LiveCallSpeechStream;
  readonly committedAt = new Map<number, number>();
  clock = 0;

  constructor() {
    const binding = new LiveCallConversationBinding();
    binding.bind(brain);
    // Exactly voice.module.ts's LISTEN_SYNTHESIS_ROUTE, with the endpoint on loopback.
    this.route = {
      adapter: new VertexSpeechAdapter({ projectId: 'qandeel-test-01', baseUrl }, TOKEN),
      admission: this.admission,
      model: VERTEX_SPEECH_MODEL,
      voiceId: VERTEX_SPEECH_VOICE,
      segmentTimeoutMs,
      retryDelayMs: (retry, retryAfterMs) => speechRetryDelayMs(VERTEX_SPEECH_LIMITS, retry, retryAfterMs),
    };
    const engine = new LiveCallTurnEngine(this.store, binding, new FakeCallRecognizer(numberedCallLines({ from: 1 }), { finalDelayMs: 2 }),
      this.route, new TelemetryService(new CorrelationService()), undefined, FAILURE_LINE);
    this.channel = new FakeCallTurnChannel(IDS.userId, IDS.callId, IDS.sessionId, 1);
    this.channel.userEndMs = 3_600_000;
    this.stream = engine.open(this.channel);
  }

  async speak(kind: 'loud' | 'quiet', ms: number): Promise<void> {
    for (let t = 0; t < ms; t += 20) {
      this.channel.captureMs = this.clock;
      this.stream.push(kind === 'loud' ? loud() : quiet(), this.clock);
      this.clock += 20;
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  committed() { return this.channel.of('TURN_COMMITTED').filter((m) => m.role === 'USER'); }
  ends(k: number) { return this.channel.of('REPLY_END').filter((e) => e.callTurnIndex === k); }
  audioOf(k: number) { return this.channel.replyAudio.filter((a) => a.callTurnIndex === k); }
  lineOf(k: number): CallRecoveryLineId | null {
    const byte = this.audioOf(k).map((a) => a.packet[0]).find((b) => b !== undefined && b >= 0xf1);
    return (Object.entries(LINE_BYTE).find(([, b]) => b === byte)?.[0] as CallRecoveryLineId | undefined) ?? null;
  }
  state(k: number) { return this.store.exchanges.find((e) => e.index === k)?.closed?.deliveryState; }

  /** One turn: commit, then play its audio as it arrives until the server ends it. Times from the commit. */
  async turn(): Promise<{ k: number; firstPacketMs: number; lineMs: number | null; endMs: number; requests: number }> {
    const before = this.committed().length;
    const requestsBefore = server.calls;
    await this.speak('loud', 400);
    await this.speak('quiet', 1_000);
    await until(() => this.committed().length === before + 1);
    const k = this.committed()[before]!.callTurnIndex;
    const at = Date.now();
    this.committedAt.set(k, at);
    let first: number | null = null;
    let line: number | null = null;
    let played = 0;
    await until(() => {
      const audio = this.audioOf(k);
      if (audio.length > 0 && first === null) first = Date.now() - at;
      if (line === null && audio.some((a) => (a.packet[0] ?? 0) >= 0xf1)) line = Date.now() - at;
      while (played < audio.length) {
        void this.stream.playout({ callTurnIndex: k, chunkSeq: audio[played]!.chunkSeq, playedMs: (audio[played]!.chunkSeq + 1) * 20 });
        played += 1;
      }
      return this.ends(k).length > 0;
    });
    return { k, firstPacketMs: first ?? -1, lineMs: line, endMs: Date.now() - at, requests: server.calls - requestsBefore };
  }

  async close(): Promise<void> {
    await this.stream.drain();
    this.stream.close();
  }
}

const OK: FakeVertexBehaviour = { kind: 'ok' };
const S503: FakeVertexBehaviour = { kind: 'status', status: 503 };
const HANG: FakeVertexBehaviour = { kind: 'hang' };

describe('RECOVERY-01 Task 9.1 v1.2 §7 — the call reply\'s speech recovery, actual elapsed time on the production composition', () => {
  jest.setTimeout(120_000);

  it('G0: a healthy reply - first audio after one request per segment; nothing retried', async () => {
    const call = new Call();
    server.reset().next(OK, OK);
    const t = await call.turn();
    expect(call.state(t.k)).toBe('COMPLETE');
    expect(t.lineMs).toBeNull();
    expect(t.requests).toBe(2);
    metrics.G0 = t;
    await call.close();
  });

  it('G1: fast 503s on every attempt of the first segment - the line inside the 3 000 ms budget; longest and shortest pauses', async () => {
    for (const [name, random] of [['longest', 0.999], ['shortest', 0]] as const) {
      jest.spyOn(Math, 'random').mockReturnValue(random);
      const call = new Call();
      server.reset().next(S503, S503, S503, S503, S503, S503);
      const t = await call.turn();
      expect(call.state(t.k)).toBe('FAILED');
      expect(call.lineOf(t.k)).toBe('CALL-R-01');
      expect(t.lineMs!).toBeLessThan(3_000 + 1_000);
      // Both segments are asked for at once, and every 503 counts toward the instance's breaker (5 in 60 s). With the
      // longest pauses fewer than 5 attempts fit the budget; with the shortest, the fifth 503 opens the breaker, and the
      // next reply is refused before the provider and says the line at once (never a stranded call, never a silent one).
      const open = call.admission.circuitOpen;
      server.reset().next(OK, OK);
      const next = await call.turn();
      if (open) {
        expect(next.requests).toBe(0);
        expect(call.lineOf(next.k)).toBe('CALL-R-01');
        expect(next.lineMs!).toBeLessThan(500);
      } else {
        expect(call.state(next.k)).toBe('COMPLETE');
      }
      metrics[`G1_${name}`] = { line: t, breakerOpened: open, next: { state: call.state(next.k), firstPacketMs: next.firstPacketMs, requests: next.requests } };
      jest.restoreAllMocks();
      await call.close();
    }
  });

  // RE-ANCHORED by Task 9.1's Final Closure Directive (2026-12-08, §2 / §3): a segment is judged by its PROGRESS
  // (CALL_SPEECH_STREAM). A stream that keeps delivering is no longer cut at the route's whole bound (the real route lost
  // C02#3's last sentence that way while it streamed faster than real time); the bound stays only as a 3× backstop, which
  // this runaway stream (60 chunks, one every 900 ms) still meets. A stream that STOPS is G6b.
  it('G6: audio starts, then the stream keeps delivering past the old whole bound of the segment - it is not cut until the 3× backstop', async () => {
    const call = new Call();
    server.reset().next({ kind: 'ok', chunks: 60, delayMs: 900 }, OK);
    const t = await call.turn();
    const backstop = segmentTimeoutMs(FIRST) * CALL_SPEECH_STREAM.wholeBackstopFactor;
    expect(call.lineOf(t.k)).toBe('CALL-R-01');
    expect(t.firstPacketMs).toBeLessThan(2_000);
    expect(t.lineMs!).toBeGreaterThanOrEqual(backstop - 100);
    expect(t.lineMs!).toBeLessThan(backstop + 1_000);
    server.reset().next(OK, OK);
    const next = await call.turn();
    expect(call.state(next.k)).toBe('COMPLETE');
    metrics.G6 = { reply: t, state: call.state(t.k), boundMs: segmentTimeoutMs(FIRST) * CALL_SPEECH_STREAM.wholeBackstopFactor, next: next.firstPacketMs };
    await call.close();
  });

  it('G6b: audio starts, then the stream stops delivering - the line follows CALL_SPEECH_STREAM.stallMs after the last audio', async () => {
    const call = new Call();
    server.reset().next({ kind: 'ok', chunks: 3, delayMs: 100, gapAfterFirstMs: 6_000 }, OK);
    const t = await call.turn();
    expect(call.lineOf(t.k)).toBe('CALL-R-01');
    expect(t.lineMs!).toBeGreaterThanOrEqual(t.firstPacketMs + CALL_SPEECH_STREAM.stallMs - 100);
    expect(t.lineMs!).toBeLessThan(t.firstPacketMs + CALL_SPEECH_STREAM.stallMs + 1_000);
    server.reset().next(OK, OK);
    const next = await call.turn();
    expect(call.state(next.k)).toBe('COMPLETE');
    metrics.G6b = { reply: t, stallMs: CALL_SPEECH_STREAM.stallMs };
    await call.close();
  });

  it('G2: a 429 with Retry-After 2 s, then audio - the retry waits for the provider and the reply is spoken', async () => {
    const call = new Call();
    server.reset().next({ kind: 'status', status: 429, retryAfter: '2' }, OK, OK);
    const t = await call.turn();
    expect(call.state(t.k)).toBe('COMPLETE');
    expect(t.lineMs).toBeNull();
    expect(t.firstPacketMs).toBeGreaterThanOrEqual(2_000);
    metrics.G2 = t;
    await call.close();
  });

  it('G3: no first byte on any attempt (a hung provider) - each attempt ends at its 2 000 ms first-byte bound; the line follows', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.999);
    const call = new Call();
    server.reset().next(HANG, HANG, HANG, HANG, HANG, HANG);
    const t = await call.turn();
    expect(call.state(t.k)).toBe('FAILED');
    expect(call.lineOf(t.k)).toBe('CALL-R-01');
    // At most: the budget (3 000) for the last retry to start + one first-byte bound (2 000) + line delivery.
    expect(t.lineMs!).toBeLessThan(3_000 + 2_000 + 500);
    jest.restoreAllMocks();
    server.reset().next(OK, OK);
    const next = await call.turn();
    expect(call.state(next.k)).toBe('COMPLETE');
    metrics.G3 = { line: t, next: next.firstPacketMs };
    await call.close();
  });

  it('G4: the instance\'s speech admission full (4 hung requests) - the queue wait, then the attempts; the line, never a stranded call', async () => {
    const call = new Call();
    // Four requests elsewhere on this instance hold every running slot until their own bounds end them.
    const occupants = Array.from({ length: 4 }, async () => {
      const release = await call.admission.enter();
      await new Promise((resolve) => setTimeout(resolve, 6_000));
      release();
    });
    server.reset().next(OK, OK, OK, OK);
    const t = await call.turn();
    await Promise.all(occupants);
    metrics.G4 = { reply: t, state: call.state(t.k), line: call.lineOf(t.k) };
    // Whatever the outcome, the person heard something (the reply or the line) and the call goes on.
    expect(t.firstPacketMs).toBeGreaterThan(0);
    expect(['COMPLETE', 'FAILED']).toContain(call.state(t.k));
    server.reset().next(OK, OK);
    const next = await call.turn();
    expect(call.state(next.k)).toBe('COMPLETE');
    await call.close();
  });

  it('G5: a later segment lost on every attempt - the first sentence is heard, then the line within the 7 000 ms budget', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.999);
    const call = new Call();
    server.reset().next(OK, HANG, HANG, HANG, HANG, HANG);
    const t = await call.turn();
    expect(call.lineOf(t.k)).toBe('CALL-R-01');
    expect(t.firstPacketMs).toBeLessThan(1_000);
    expect(t.lineMs!).toBeLessThan(7_000 + 2_000 + 1_000);
    jest.restoreAllMocks();
    server.reset().next(OK, OK);
    const next = await call.turn();
    expect(call.state(next.k)).toBe('COMPLETE');
    metrics.G5 = { reply: t, state: call.state(t.k), next: next.firstPacketMs };
    await call.close();
  });
});
