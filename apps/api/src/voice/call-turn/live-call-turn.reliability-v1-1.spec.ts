import { CorrelationService } from '../../observability/correlation.service';
import { TelemetryService } from '../../observability/telemetry.service';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { SpeechAdmissionGuard } from '../speech-admission.guard';
import { SpeechSynthesisFailure } from '../speech-synthesis.adapter';
import { speechRetryDelayMs } from '../speech-retry.policy';
import type { ListenSynthesisRoute } from '../listen/listen-synthesis.route';
import type { LiveCallSpeechStream } from '../call/live-call-speech.port';
import type { CallFailureLine, CallRecoveryLineId } from './call-failure-line';
import { CALL_SPEECH_RETRY } from './call-reply';
import { LiveCallConversationBinding, type LiveCallConversation, type LiveCallReplyFailure, type LiveCallReplyOutcome } from './live-call-conversation.port';
import { LiveCallTurnEngine } from './live-call-turn.engine';
import { FakeCallRecognizer, numberedCallLines } from './testing/fake-call-recognizer';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';

/**
 * RECOVERY-01 Task 9.1, directive v1.1 (T91-X4, §11): whole calls on the production turn engine with the fault classes
 * the first long run did not hold. No network, no provider, no database; content-free measurements only.
 *
 *   X4   the shared breaker opens on repeated 5xx inside a call, a reply is attempted while it is open (no provider call,
 *        a truthful line), the person keeps speaking, the provider recovers, the breaker's period passes and the next
 *        replies are spoken, on the same call, with no restart. PRODUCTION breaker limits (5 errors in 60 s, open 30 s),
 *        on a guard clock the test moves 30 s forward.
 *   §11  a brain TIMEOUT and a brain UNKNOWN (each its own line, never the reply), a barge-in during a speech backoff (no
 *        further attempt, no line), exhausted speech, and normal exchanges after each.
 *   §11  two calls at once on ONE instance's speech admission: one call's 429 recoveries do not delay or starve the other.
 */

const FRAME = 640;
const loud = (): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2);
  return pcm;
};
const quiet = (): Buffer => Buffer.alloc(FRAME);

async function until(condition: () => boolean, ms = 10_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

/** The scaled production retry policy (the real function, milliseconds for seconds). */
const LIMITS = { retryBaseMs: 4, retryCapMs: 16, retryAfterMaxMs: 50 };
/** Each line its own first byte, so the line the person heard is known (CALL-R-01 0xf1, -02 0xf2, -03 0xf3, EN 0xfe). */
const LINE_BYTE: Readonly<Record<CallRecoveryLineId, number>> = { 'CALL-R-01': 0xf1, 'CALL-R-02': 0xf2, 'CALL-R-03': 0xf3, 'CALL-R-EN': 0xfe };
const FAILURE_LINE = Object.fromEntries(Object.entries(LINE_BYTE).map(([id, byte]) => [id, [0, 1, 2].map((i) => Buffer.from([byte, i]))])) as unknown as CallFailureLine;
const PRODUCTION_ADMISSION = { maxInFlight: 4, maxQueued: 8, maxQueueWaitMs: 1_000, breakerErrors: 5, breakerWindowMs: 60_000, breakerOpenMs: 30_000 };

const tagOf = (text: string): string => /T\d+[AB]/u.exec(text)?.[0] ?? 'UNTAGGED';

/** The call's brain, per line: a scripted outcome (COMPLETE with two tagged pieces, or a brain failure before any text). */
type BrainPlan = 'COMPLETE' | Exclude<LiveCallReplyFailure, 'INTERRUPTED'>;
function conversation(brain: (line: number) => BrainPlan): LiveCallConversation {
  return {
    settleSafety: async (request) => { await request.storeSafety('ALLOW'); },
    reply: async (request): Promise<LiveCallReplyOutcome> => {
      await request.storeSafety('ALLOW');
      const line = Number(/(\d+)$/u.exec(request.content)![1]);
      const plan = brain(line);
      if (plan !== 'COMPLETE') return { kind: 'FAILED', failure: plan, stages: {} };
      for (const piece of [`أهلًا T${line}A.`, `قل لي أكثر T${line}B.`]) {
        if (request.signal.aborted) return { kind: 'WITHHELD_TAIL', stages: {} };
        request.release(piece, { performance: plainPerformance(false), hints: [] });
        await new Promise((resolve) => setTimeout(resolve, 3));
      }
      return { kind: 'COMPLETE', stages: { first_release: 1 } };
    },
  };
}

/** One call on its own engine, store, recognizer and channel; the speech route (and its admission) may be shared. */
class CallDriver {
  readonly store = new InMemoryCallTurnStore();
  readonly engine: LiveCallTurnEngine;
  readonly channels: FakeCallTurnChannel[] = [];
  readonly committedAt: number[] = [];
  channel!: FakeCallTurnChannel;
  stream!: LiveCallSpeechStream;
  clock = 0;

  constructor(route: ListenSynthesisRoute, brain: (line: number) => BrainPlan, from: number, telemetry: TelemetryService,
    private readonly ids: { userId: string; callId: string; sessionId: string }) {
    const binding = new LiveCallConversationBinding();
    binding.bind(conversation(brain));
    const recognizer = new FakeCallRecognizer(numberedCallLines({ from }), { finalDelayMs: 2 });
    this.engine = new LiveCallTurnEngine(this.store, binding, recognizer, route, telemetry, undefined, FAILURE_LINE);
    this.open(1);
  }

  open(epoch: number): void {
    this.store.epoch = epoch;
    this.channel = new FakeCallTurnChannel(this.ids.userId, this.ids.callId, this.ids.sessionId, epoch);
    this.channel.userEndMs = 3_600_000;
    this.channels.push(this.channel);
    this.stream = this.engine.open(this.channel);
  }

  async speak(kind: 'loud' | 'quiet', ms: number): Promise<void> {
    for (let t = 0; t < ms; t += 20) {
      this.channel.captureMs = this.clock;
      this.stream.push(kind === 'loud' ? loud() : quiet(), this.clock);
      this.clock += 20;
      await new Promise((resolve) => setImmediate(resolve));
    }
  }

  committedUser() { return this.channels.flatMap((c) => c.of('TURN_COMMITTED').filter((m) => m.role === 'USER')); }
  ends(k: number) { return this.channels.flatMap((c) => c.of('REPLY_END').filter((e) => e.callTurnIndex === k)); }
  audioOf(k: number) { return this.channel.replyAudio.filter((a) => a.callTurnIndex === k); }
  /** The recovery line the person heard in reply k (its first byte), or null when none was played. */
  lineOf(k: number): CallRecoveryLineId | null {
    const byte = this.audioOf(k).map((a) => a.packet[0]).find((b) => b !== undefined && b >= 0xf1);
    return (Object.entries(LINE_BYTE).find(([, b]) => b === byte)?.[0] as CallRecoveryLineId | undefined) ?? null;
  }

  /** The person says one utterance; resolves with its call turn index once committed. */
  async utter(): Promise<number> {
    const before = this.committedUser().length;
    await this.speak('loud', 400);
    await this.speak('quiet', 1_000);
    await until(() => this.committedUser().length === before + 1);
    this.committedAt.push(Date.now());
    return this.committedUser()[before]!.callTurnIndex;
  }

  /** Plays reply k's packets as they come (speech, then any line), until the server ends it. */
  async playOut(k: number): Promise<void> {
    let played = 0;
    await until(() => {
      const audio = this.audioOf(k);
      while (played < audio.length) {
        void this.stream.playout({ callTurnIndex: k, chunkSeq: audio[played]!.chunkSeq, playedMs: (audio[played]!.chunkSeq + 1) * 20 });
        played += 1;
      }
      return this.ends(k).length > 0;
    });
  }

  state(k: number): string | undefined { return this.store.exchanges[k - 1]?.closed?.deliveryState; }
}

function telemetryProbe() {
  const telemetry = new TelemetryService(new CorrelationService());
  const add = jest.fn();
  Object.assign(telemetry as never, { operationalOutcomes: { add } });
  const recorded = jest.spyOn(telemetry, 'recordOperationalOutcome');
  const count = (key: string) => recorded.mock.calls.filter(([d, o, r]) => `${d}|${o}|${r}` === key).length;
  return { telemetry, add, recorded, count };
}

const ONE = { userId: '00000000-0000-4000-8000-0000000000a1', callId: '00000000-0000-4000-8000-0000000000c1', sessionId: '00000000-0000-4000-8000-0000000000b1' };
const TWO = { userId: '00000000-0000-4000-8000-0000000000a2', callId: '00000000-0000-4000-8000-0000000000c2', sessionId: '00000000-0000-4000-8000-0000000000b2' };
const report = (name: string, metrics: unknown) =>
  (globalThis as { __T91_LONG_RUN_REPORT__?: (m: unknown) => void }).__T91_LONG_RUN_REPORT__?.({ scenario: name, ...(metrics as object) });

describe('RECOVERY-01 Task 9.1 directive v1.1 — call reliability: breaker, brain faults, backoff cancellation, fairness', () => {
  jest.setTimeout(120_000);

  it('T91-X4: repeated 5xx open the breaker; a reply while it is open makes no provider call and says a line; after recovery the same call speaks again', async () => {
    let guardOffsetMs = 0;
    let providerDown = false;
    const admission = new SpeechAdmissionGuard(PRODUCTION_ADMISSION, () => Date.now() + guardOffsetMs);
    const synthesis = new FakeCallSynthesis({ script: () => (providerDown ? new SpeechSynthesisFailure('UNAVAILABLE', false, true) : null) });
    const route = fakeCallSynthesisRoute(synthesis, { admission, retryDelayMs: (retry, after) => speechRetryDelayMs(LIMITS, retry, after) });
    const probe = telemetryProbe();
    const call = new CallDriver(route, () => 'COMPLETE', 500, probe.telemetry, ONE);
    const states: string[] = [];
    const exchange = async () => {
      const k = await call.utter();
      await call.playOut(k);
      states.push(call.state(k) ?? 'OPEN');
      return k;
    };

    await exchange(); // 1 healthy
    providerDown = true;
    const k2 = await exchange(); // 2 the provider fails (5xx): the reply's speech is exhausted
    const k3 = await exchange(); // 3 the breaker opens on the fifth error
    expect(admission.openForMs).toBeGreaterThan(29_000);
    providerDown = false; // the provider is back, the breaker is still open
    const requestsBeforeOpenReply = synthesis.requests.length;
    const k4 = await exchange(); // 4 a reply while open: refused before the provider, a line instead
    const requestsWhileOpen = synthesis.requests.length - requestsBeforeOpenReply;
    guardOffsetMs += 30_000; // the breaker's period passes
    expect(admission.openForMs).toBe(0);
    const k5 = await exchange(); // 5 spoken again, same call, no restart
    await exchange(); // 6 and the next

    expect(states).toEqual(['COMPLETE', 'FAILED', 'FAILED', 'FAILED', 'COMPLETE', 'COMPLETE']);
    expect(requestsWhileOpen).toBe(0);
    // The person heard a line each time no reply was spoken; it is the speech line (no claim about the brain).
    expect([k2, k3, k4].map((k) => call.lineOf(k))).toEqual(['CALL-R-01', 'CALL-R-01', 'CALL-R-01']);
    expect(call.lineOf(k5)).toBeNull();
    // Every utterance committed, in order (the person kept speaking through the degradation), on one connection.
    expect(call.store.commits.map((c) => c.content)).toEqual([500, 501, 502, 503, 504, 505].map((n) => `جملة اختبارية رقم ${n}`));
    expect(call.channels).toHaveLength(1);
    // No reply made more than its bounded attempts.
    const perTag = new Map<string, number>();
    for (const r of synthesis.requests) perTag.set(tagOf(r.text), (perTag.get(tagOf(r.text)) ?? 0) + 1);
    for (const n of perTag.values()) expect(n).toBeLessThanOrEqual(CALL_SPEECH_RETRY.maxAttempts);
    expect(probe.count('VOICE_LIVE_CALL_TURN|synthesis|overloaded')).toBeGreaterThan(0);
    expect(probe.add).toHaveBeenCalledTimes(probe.recorded.mock.calls.length);
    report('X4-breaker', { states, requestsWhileOpen, requests: synthesis.requests.length, perTag: Object.fromEntries(perTag) });
    await call.stream.drain();
    call.stream.close();
  });

  it('§11: a brain TIMEOUT and a brain UNKNOWN each say their own line (never the reply); a barge-in during a speech backoff stops further attempts; the call goes on', async () => {
    const FROM = 600;
    const brain = (line: number): BrainPlan => (line === FROM + 1 ? 'TIMEOUT' : line === FROM + 2 ? 'UNKNOWN' : 'COMPLETE');
    const attempts = new Map<string, number>();
    // FROM+3: the first segment refused with a Retry-After the call waits (300 ms), and the person speaks during the wait.
    // FROM+4: the first segment never recovers (exhausted speech).
    const synthesis = new FakeCallSynthesis({
      script: (text) => {
        const tag = tagOf(text);
        attempts.set(tag, (attempts.get(tag) ?? 0) + 1);
        if (tag === `T${FROM + 3}A`) return new SpeechSynthesisFailure('OVERLOADED', false, true, 300);
        if (tag === `T${FROM + 4}A`) return new SpeechSynthesisFailure('OVERLOADED', false, true);
        return null;
      },
    });
    const route = fakeCallSynthesisRoute(synthesis, { retryDelayMs: (retry, after) => (after !== null ? after : speechRetryDelayMs(LIMITS, retry, after)) });
    const probe = telemetryProbe();
    const call = new CallDriver(route, brain, FROM, probe.telemetry, ONE);

    const k0 = await call.utter();
    await call.playOut(k0);
    const k1 = await call.utter(); // brain TIMEOUT
    await call.playOut(k1);
    const k2 = await call.utter(); // brain UNKNOWN
    await call.playOut(k2);
    const k3 = await call.utter(); // speech backing off ...
    await until(() => (attempts.get(`T${FROM + 3}A`) ?? 0) === 1);
    await call.speak('loud', 100);
    expect(await call.stream.bargeIn({ callTurnIndex: k3, captureMs: call.clock })).toBe('APPLIED'); // ... the person speaks
    await call.speak('quiet', 1_000);
    await until(() => call.ends(k3).length > 0);
    // The person's words over the reply are the next turn (line FROM+4): its speech never recovers (exhausted).
    await until(() => call.committedUser().length === 5);
    const k4 = call.committedUser()[4]!.callTurnIndex;
    await new Promise((resolve) => setTimeout(resolve, 400)); // past the backoff: no attempt may follow the barge-in
    await call.playOut(k4);
    const k5 = await call.utter(); // normal
    await call.playOut(k5);

    expect([k0, k1, k2, k4, k5].map((k) => call.state(k))).toEqual(['COMPLETE', 'FAILED', 'FAILED', 'FAILED', 'COMPLETE']);
    expect(call.ends(k3)[0]).toMatchObject({ deliveryState: 'INTERRUPTED' });
    // RECOVERY-01 Task 11: k4's voice was refused for capacity (429) - the temporary line, not the connection line.
    expect([k1, k2, k3, k4].map((k) => call.lineOf(k))).toEqual(['CALL-R-03', 'CALL-R-02', null, 'CALL-R-03']);
    // A failed brain reply stores no reply text; the line is never the reply.
    for (const k of [k1, k2]) expect(call.store.exchanges[k - 1]!.closed!.text).not.toMatch(/T\d+[AB]/u);
    expect(attempts.get(`T${FROM + 3}A`)).toBe(1);
    expect(attempts.get(`T${FROM + 4}A`)).toBe(CALL_SPEECH_RETRY.maxAttempts);
    expect(probe.add).toHaveBeenCalledTimes(probe.recorded.mock.calls.length);
    report('S11-brain-and-backoff', { states: [k0, k1, k2, k3, k4, k5].map((k) => call.state(k)), attempts: Object.fromEntries(attempts) });
    await call.stream.drain();
    call.stream.close();
  });

  it('§11 fairness: two calls on one instance\'s speech admission — one call\'s 429 recoveries neither starve nor storm the other', async () => {
    const EXCHANGES = 8;
    const admission = new SpeechAdmissionGuard(PRODUCTION_ADMISSION);
    const attempts = new Map<string, number>();
    // Call ONE (lines 700..): every reply's first segment is refused twice (429, Retry-After 10 ms), then spoken.
    // Call TWO (lines 900..): clean.
    const synthesis = new FakeCallSynthesis({
      chunkMs: 5,
      script: (text) => {
        const tag = tagOf(text);
        const n = (attempts.get(tag) ?? 0) + 1;
        attempts.set(tag, n);
        return tag.startsWith('T7') && tag.endsWith('A') && n <= 2 ? new SpeechSynthesisFailure('OVERLOADED', false, true, 10) : null;
      },
    });
    const route = fakeCallSynthesisRoute(synthesis, { admission, retryDelayMs: (retry, after) => speechRetryDelayMs(LIMITS, retry, after) });
    const probe = telemetryProbe();
    const one = new CallDriver(route, () => 'COMPLETE', 700, probe.telemetry, ONE);
    const two = new CallDriver(route, () => 'COMPLETE', 900, probe.telemetry, TWO);
    const firstAudioMs = { one: [] as number[], two: [] as number[] };
    const run = async (call: CallDriver, sink: number[]) => {
      for (let i = 0; i < EXCHANGES; i += 1) {
        const k = await call.utter();
        const committed = Date.now();
        await until(() => call.audioOf(k).length > 0);
        sink.push(Date.now() - committed);
        await call.playOut(k);
      }
    };
    await Promise.all([run(one, firstAudioMs.one), run(two, firstAudioMs.two)]);

    const statesOf = (call: CallDriver) => Array.from({ length: EXCHANGES }, (_, i) => call.state(i + 1));
    expect(statesOf(one)).toEqual(Array(EXCHANGES).fill('COMPLETE'));
    expect(statesOf(two)).toEqual(Array(EXCHANGES).fill('COMPLETE'));
    // No storm: call ONE made exactly its bounded attempts (3 for each first segment, 1 for each second), call TWO one each.
    const requestsOf = (prefix: string) => synthesis.requests.filter((r) => tagOf(r.text).startsWith(prefix)).length;
    expect(requestsOf('T7')).toBe(EXCHANGES * 4);
    expect(requestsOf('T9')).toBe(EXCHANGES * 2);
    // The 429s never opened the shared breaker, and nothing was refused by the shared admission (no starvation).
    expect(admission.openForMs).toBe(0);
    expect(probe.count('VOICE_LIVE_CALL_TURN|synthesis|overloaded')).toBe(0);
    const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
    const p50 = (xs: number[]) => sorted(xs)[Math.floor(xs.length / 2)]!;
    const metrics = {
      exchangesPerCall: EXCHANGES,
      firstAudioMs: { one: { p50: p50(firstAudioMs.one), max: Math.max(...firstAudioMs.one) }, two: { p50: p50(firstAudioMs.two), max: Math.max(...firstAudioMs.two) } },
      requests: { one: requestsOf('T7'), two: requestsOf('T9') },
      amplification: { one: +(requestsOf('T7') / (EXCHANGES * 2)).toFixed(3), two: +(requestsOf('T9') / (EXCHANGES * 2)).toFixed(3) },
    };
    // The clean call's first audio is not held behind the other call's backoffs (a loose bound: a slow machine passes).
    expect(metrics.firstAudioMs.two.max).toBeLessThan(1_500);
    report('S11-fairness', metrics);
    for (const call of [one, two]) {
      await call.stream.drain();
      call.stream.close();
    }
  });
});
