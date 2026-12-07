import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CorrelationService } from '../../observability/correlation.service';
import { TelemetryService } from '../../observability/telemetry.service';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { SpeechSynthesisFailure } from '../speech-synthesis.adapter';
import { speechRetryDelayMs } from '../speech-retry.policy';
import type { LiveCallSpeechStream } from '../call/live-call-speech.port';
import type { CallFailureLine } from './call-failure-line';
import { CALL_SPEECH_RETRY } from './call-reply';
import { LiveCallConversationBinding, type LiveCallConversation, type LiveCallReplyOutcome } from './live-call-conversation.port';
import { LiveCallTurnEngine, type CallTurnObservation } from './live-call-turn.engine';
import { FakeCallRecognizer, numberedCallLines } from './testing/fake-call-recognizer';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';

/**
 * RECOVERY-01 Task 9.1 (WP-E) - one long synthetic call on the production turn engine, with every owned server-side fault
 * at once. The person's words come from the infinite numbered source (never a finite fixture: the QAN-BL-VOICE-11
 * tombstone), starting below line 400 so the run crosses it. Each exchange draws one of seven cases:
 *
 *   0 clean · 1 a 429 burst with a short Retry-After, recovered (VOICE-10) · 2 the first segment never recovers: the SPEECH
 *   line in place of the reply · 3 the second segment never recovers: the line after the spoken part (VOICE-10, the tail)
 *   · 4 the person speaks over the reply · 5 a refusal that is never retried · 6 a 429 whose Retry-After is past the bound.
 *
 * The faults that never recover are 429s: the run also proves that a call's own pacing failures no longer open the shared
 * breaker (the candidate §9.3 amendment). Repeated unrecovered 5xx in one minute open it by design; an earlier draft of
 * this run injected those and the next exchange's reply was refused by the open breaker, as §9.3 intends.
 *
 * Halfway the connection drops and the call resumes on a new epoch. Every utterance must commit; every exchange must close
 * once in its case's state; the QANDEEL track must stay in order; no reply may make more than its bounded attempts; every
 * operational outcome must be one the relation holds. No network, no provider, no database; content-free measurements only.
 */

const FRAME = 640;
const loud = (): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2);
  return pcm;
};
const quiet = (): Buffer => Buffer.alloc(FRAME);

async function until(condition: () => boolean, ms = 8_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

const FROM = 360;
const EXCHANGES = 70;
const CASES = 7;
type Case = 0 | 1 | 2 | 3 | 4 | 5 | 6;
const EXPECTED: Readonly<Record<Case, string>> = { 0: 'COMPLETE', 1: 'COMPLETE', 2: 'FAILED', 3: 'WITHHELD_TAIL', 4: 'INTERRUPTED', 5: 'FAILED', 6: 'FAILED' };
const caseOf = (line: number): Case => ((line - FROM) % CASES) as Case;
const tag = (line: number, part: 'A' | 'B') => `T${line}${part}`;
const lineOfText = (text: string): { line: number; part: 'A' | 'B' } => {
  const m = /T(\d+)([AB])/.exec(text);
  if (!m) throw new Error('UNTAGGED_SEGMENT');
  return { line: Number(m[1]), part: m[2] as 'A' | 'B' };
};

/** The scaled production policy (the real function, milliseconds for seconds), so a run stays short. */
const LIMITS = { retryBaseMs: 4, retryCapMs: 16, retryAfterMaxMs: 50 };
const LINE_PACKETS = 3;
const linePackets = () => Array.from({ length: LINE_PACKETS }, (_, i) => Buffer.from([0xf0, i + 1]));
const FAILURE_LINE: CallFailureLine = { 'CALL-R-01': linePackets(), 'CALL-R-02': linePackets(), 'CALL-R-03': linePackets(), 'CALL-R-EN': linePackets() };

function conversation(): LiveCallConversation {
  return {
    settleSafety: async (request) => {
      await request.storeSafety('ALLOW');
    },
    reply: async (request): Promise<LiveCallReplyOutcome> => {
      await request.storeSafety('ALLOW');
      const line = Number(/(\d+)$/.exec(request.content)![1]);
      for (const piece of [`أهلًا ${tag(line, 'A')}.`, `قل لي أكثر ${tag(line, 'B')}.`]) {
        if (request.signal.aborted) return { kind: 'WITHHELD_TAIL', stages: {} };
        request.release(piece, { performance: plainPerformance(false), hints: [] });
        await new Promise((resolve) => setTimeout(resolve, 3));
      }
      return { kind: 'COMPLETE', stages: { first_release: 1 } };
    },
  };
}

/** Per segment, per attempt, the case's fault (or null: it produces). */
function faults(attempts: Map<string, number>) {
  return (text: string): SpeechSynthesisFailure | null => {
    const { line, part } = lineOfText(text);
    const key = `${line}${part}`;
    const n = (attempts.get(key) ?? 0) + 1;
    attempts.set(key, n);
    switch (caseOf(line)) {
      case 1: return part === 'A' && n <= 2 ? new SpeechSynthesisFailure('OVERLOADED', false, true, 10) : null;
      case 2: return part === 'A' ? new SpeechSynthesisFailure('OVERLOADED', false, true) : null;
      case 3: return part === 'B' ? new SpeechSynthesisFailure('OVERLOADED', false, true) : null;
      case 5: return part === 'A' ? new SpeechSynthesisFailure('REJECTED', false, true) : null;
      case 6: return part === 'A' ? new SpeechSynthesisFailure('OVERLOADED', false, true, 10_000) : null;
      default: return null;
    }
  };
}

describe('RECOVERY-01 Task 9.1 (WP-E) - a long synthetic call with every owned fault', () => {
  jest.setTimeout(180_000);

  it(`${EXCHANGES} exchanges across line 400 and a reconnect: every turn commits, every exchange closes once in its case's state, retries stay bounded, the track stays in order and every signal is legal`, async () => {
    const attempts = new Map<string, number>();
    const synthesis = new FakeCallSynthesis({ script: faults(attempts) });
    const route = fakeCallSynthesisRoute(synthesis, { retryDelayMs: (retry, retryAfterMs) => speechRetryDelayMs(LIMITS, retry, retryAfterMs) });
    const telemetry = new TelemetryService(new CorrelationService());
    const add = jest.fn();
    Object.assign(telemetry as never, { operationalOutcomes: { add } });
    const recorded = jest.spyOn(telemetry, 'recordOperationalOutcome');

    const store = new InMemoryCallTurnStore();
    const binding = new LiveCallConversationBinding();
    binding.bind(conversation());
    const recognizer = new FakeCallRecognizer(numberedCallLines({ from: FROM }), { finalDelayMs: 2 });
    const engine = new LiveCallTurnEngine(store, binding, recognizer, route, telemetry, undefined, FAILURE_LINE);
    const observed: Array<CallTurnObservation & { readonly t: number }> = [];
    engine.observe((o) => observed.push({ ...o, t: Date.now() }));
    const heapBefore = process.memoryUsage().heapUsed;
    const startedAt = Date.now();

    const channels: FakeCallTurnChannel[] = [];
    let channel!: FakeCallTurnChannel;
    let stream!: LiveCallSpeechStream;
    let clock = 0;
    const open = (epoch: number) => {
      store.epoch = epoch;
      channel = new FakeCallTurnChannel(undefined, undefined, undefined, epoch);
      channel.userEndMs = 3_600_000;
      channels.push(channel);
      stream = engine.open(channel);
    };
    const speak = async (kind: 'loud' | 'quiet', ms: number) => {
      for (let t = 0; t < ms; t += 20) {
        channel.captureMs = clock;
        stream.push(kind === 'loud' ? loud() : quiet(), clock);
        clock += 20;
        await new Promise((resolve) => setImmediate(resolve));
      }
    };
    const committedUser = () => channels.flatMap((c) => c.of('TURN_COMMITTED').filter((m) => m.role === 'USER'));
    const ends = (k: number) => channels.flatMap((c) => c.of('REPLY_END').filter((e) => e.callTurnIndex === k));
    const audioOf = (k: number) => channel.replyAudio.filter((a) => a.callTurnIndex === k);

    /** Plays the reply's packets as they come (speech, then any line), until the server ends it. */
    const playOut = async (k: number) => {
      let played = 0;
      await until(() => {
        const audio = audioOf(k);
        while (played < audio.length) {
          void stream.playout({ callTurnIndex: k, chunkSeq: audio[played]!.chunkSeq, playedMs: (audio[played]!.chunkSeq + 1) * 20 });
          played += 1;
        }
        return ends(k).length > 0;
      });
    };

    open(1);
    let spoken = false; // the person's next utterance is already said (it began as a barge-in)
    for (let i = 0; i < EXCHANGES; i += 1) {
      if (i === EXCHANGES / 2) {
        // The connection drops between exchanges; the call resumes on a new epoch over the same engine and authority.
        await stream.drain();
        stream.close();
        clock += 3_000;
        open(2);
      }
      if (!spoken) {
        await speak('loud', 400);
        await speak('quiet', 1_000);
      }
      spoken = false;
      await until(() => committedUser().length === i + 1);
      const k = committedUser()[i]!.callTurnIndex;
      const line = FROM + i;
      if (caseOf(line) === 4) {
        await until(() => audioOf(k).length > 0);
        await stream.playout({ callTurnIndex: k, chunkSeq: audioOf(k)[0]!.chunkSeq, playedMs: 20 });
        await speak('loud', 100);
        expect(await stream.bargeIn({ callTurnIndex: k, captureMs: clock })).toBe('APPLIED');
        if (i + 1 < EXCHANGES) {
          // The person's words over the reply are the next turn.
          await speak('loud', 300);
          await speak('quiet', 1_000);
          spoken = true;
          await until(() => ends(k).length > 0);
        }
        continue;
      }
      await playOut(k);
    }
    const lastIndex = committedUser()[EXCHANGES - 1]!.callTurnIndex;
    await stream.drain();
    stream.close();
    const elapsedMs = Date.now() - startedAt;

    // Every utterance committed, in order, across line 400 and the reconnect (the infinite source never runs out).
    expect(store.commits.map((c) => c.content)).toEqual(Array.from({ length: EXCHANGES }, (_, i) => `جملة اختبارية رقم ${FROM + i}`));
    expect(committedUser().map((m) => m.callTurnIndex)).toEqual(Array.from({ length: EXCHANGES }, (_, i) => i + 1));

    // Every exchange but the last barge-in-free one closed exactly once, in its case's state; the server said so once.
    const byState: Record<string, number> = {};
    for (let i = 0; i < EXCHANGES; i += 1) {
      const k = i + 1;
      const exchange = store.exchanges[i]!;
      const expected = EXPECTED[caseOf(FROM + i)];
      if (k === lastIndex && expected === 'INTERRUPTED') {
        expect(exchange.bargeInMs).toEqual(expect.any(Number));
        continue;
      }
      expect({ k, state: exchange.closed?.deliveryState }).toEqual({ k, state: expected });
      expect(ends(k)).toHaveLength(1);
      expect(ends(k)[0]).toMatchObject({ deliveryState: expected });
      byState[expected] = (byState[expected] ?? 0) + 1;
      if (expected === 'WITHHELD_TAIL') expect(exchange.closed!.text).toContain(tag(FROM + i, 'A'));
      if (expected === 'WITHHELD_TAIL') expect(exchange.closed!.text).not.toContain(tag(FROM + i, 'B'));
      if (expected === 'FAILED') expect(exchange.closed!.text).not.toMatch(/T\d+[AB]/);
    }

    // Retries are bounded: a segment never exceeds the attempt bound; the non-retryable and over-bound cases try once.
    for (const [key, n] of attempts) {
      expect(n).toBeLessThanOrEqual(CALL_SPEECH_RETRY.maxAttempts);
      const line = Number(key.slice(0, -1));
      const part = key.slice(-1);
      const c = caseOf(line);
      if (part === 'A' && (c === 5 || c === 6)) expect({ key, n }).toEqual({ key, n: 1 });
      if (part === 'A' && c === 1) expect({ key, n }).toEqual({ key, n: 3 });
      if (part === 'A' && c === 2) expect({ key, n }).toEqual({ key, n: CALL_SPEECH_RETRY.maxAttempts });
    }

    // The call's own 429s never opened the shared breaker (Listen and voice notes kept their speech).
    expect(route.admission.openForMs).toBe(0);

    // The QANDEEL track (Replay's and Export's source) never goes back, across both connections.
    for (const c of channels) {
      const clocks = c.qandeel.filter((q) => q.kind === 'PACKET').map((q) => (q as { clockMs: number }).clockMs);
      for (let j = 1; j < clocks.length; j += 1) expect(clocks[j]!).toBeGreaterThan(clocks[j - 1]!);
    }

    // Every operational outcome the run emitted is one the relation holds (none was silently dropped).
    expect(recorded.mock.calls.length).toBeGreaterThan(0);
    expect(add).toHaveBeenCalledTimes(recorded.mock.calls.length);
    const signals: Record<string, number> = {};
    for (const [domain, op, outcome] of recorded.mock.calls) signals[`${domain}|${op}|${outcome}`] = (signals[`${domain}|${op}|${outcome}`] ?? 0) + 1;
    const each = EXCHANGES / CASES;
    expect(signals['VOICE_LIVE_CALL_TURN|commit|success']).toBe(EXCHANGES);
    expect(signals['VOICE_LIVE_CALL_TURN|synthesis_retry|recovered']).toBe(each); // case 1
    expect(signals['VOICE_LIVE_CALL_TURN|synthesis_retry|exhausted']).toBe(3 * each); // cases 2, 3, 6 (a refusal is never retried)
    expect(signals['VOICE_LIVE_CALL_TURN|synthesis|provider_failure']).toBe(4 * each); // cases 2, 3, 5, 6
    expect(signals['VOICE_LIVE_CALL_TURN|failure_line|played']).toBe(3 * each); // cases 2, 5, 6
    expect(signals['VOICE_LIVE_CALL_TURN|failure_line|played_after_speech']).toBe(each); // case 3
    expect(signals['VOICE_LIVE_CALL_TURN|barge_in|success']).toBe(each); // case 4

    // Content-free measurements (counts and milliseconds only).
    const silences = observed.filter((o) => o.kind === 'ENDPOINT' && o.event === 'COMMIT_SILENCE');
    const commits = observed.filter((o) => o.kind === 'COMMITTED');
    const commitLatency = commits.map((c, i) => c.t - (silences[i]?.t ?? c.t)).sort((a, b) => a - b);
    const segments = attempts.size;
    const requests = synthesis.requests.length;
    const metrics = {
      exchanges: EXCHANGES, lines: `${FROM}..${FROM + EXCHANGES - 1}`, connections: channels.length, elapsedMs,
      closedByState: byState, synthesisRequests: requests, segmentsAsked: segments,
      requestsPerReply: +(requests / EXCHANGES).toFixed(3), retryAmplification: +(requests / segments).toFixed(3),
      commitLatencyMs: { p50: commitLatency[Math.floor(commitLatency.length / 2)], max: commitLatency[commitLatency.length - 1] },
      heapDeltaBytes: process.memoryUsage().heapUsed - heapBefore, signals,
    };
    expect(commitLatency[commitLatency.length - 1]!).toBeLessThan(1_000);
    const dir = process.env.QANDEEL_T91_REPORT_DIR;
    if (dir) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'long-run-metrics.json'), JSON.stringify(metrics, null, 2));
    }
  });
});
