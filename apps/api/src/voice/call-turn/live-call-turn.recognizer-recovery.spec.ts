import type { TelemetryService } from '../../observability/telemetry.service';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import type { LiveCallConversationReading, LiveCallConversationState, LiveCallSpeechStream } from '../call/live-call-speech.port';
import { LiveCallConversationBinding, type LiveCallConversation, type LiveCallReplyOutcome } from './live-call-conversation.port';
import { LiveCallTurnEngine, type CallTurnObservation } from './live-call-turn.engine';
import { nextRecoveryDelay, RECOGNIZER_RECOVERY, type RecognizerRecoveryPolicy } from './recognizer-recovery';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { FakeCallRecognizer, type FakeCallLine } from './testing/fake-call-recognizer';

/**
 * ISR-01 ARC 1 G2 Closure (the Product Owner's Final Decisions §5, 2026-12-15) — the speech recognizer is recovered INSIDE
 * the same connection, on the fake recognizer only (no provider, nothing paid). The fake fails on command: mid-stream, on a
 * send, at its opening (refused or hung), repeatedly and concurrently. The recovery's values are RECOGNIZER_RECOVERY
 * (pinned below); the scenarios run the same mechanism with the times scaled down (TEST).
 */
const TEST: RecognizerRecoveryPolicy = Object.freeze({ maxAttempts: 3, backoffMs: Object.freeze([20, 40, 80]), deadlineMs: 600, stableMs: 120, maxRecoveriesPerConnection: 3 });

const FRAME = 640;
const loud = (): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2);
  return pcm;
};
const quiet = (): Buffer => Buffer.alloc(FRAME);

async function until(condition: () => boolean, ms = 4_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What each finalize answers, in order, across every session of the recognizer (a reopened one goes on counting). */
function heardAs(answers: Array<string | FakeCallLine | null>): () => FakeCallLine | undefined {
  const queue = [...answers];
  return () => {
    const next = queue.shift();
    return next === null || next === undefined ? undefined : typeof next === 'string' ? { text: next } : next;
  };
}

interface Options {
  readonly policy?: RecognizerRecoveryPolicy;
  readonly reversible?: boolean;
  readonly openDelayMs?: number;
}

function setup(answers: Array<string | FakeCallLine | null>, options: Options = {}) {
  const store = new InMemoryCallTurnStore();
  const binding = new LiveCallConversationBinding();
  const conversation: LiveCallConversation = {
    settleSafety: async (request) => { await request.storeSafety('ALLOW'); },
    reply: async (request): Promise<LiveCallReplyOutcome> => {
      await request.storeSafety('ALLOW');
      for (const piece of ['أهلًا، أنا معك في هذا.', 'قل لي أكثر عن الذي حدث.']) {
        if (request.signal.aborted) return { kind: 'WITHHELD_TAIL', stages: {} };
        request.release(piece, { performance: plainPerformance(false), hints: [] });
        await pause(5);
      }
      return { kind: 'COMPLETE', stages: { first_release: 1 } };
    },
  };
  binding.bind(conversation);
  const recognizer = new FakeCallRecognizer(heardAs(answers), { finalDelayMs: 5, ...(options.openDelayMs ? { openDelayMs: options.openDelayMs } : {}) });
  const signals: string[] = [];
  const telemetry = { recordOperationalOutcome: (_domain: string, op: string, outcome: string) => signals.push(`${op}:${outcome}`) } as unknown as TelemetryService;
  const engine = new LiveCallTurnEngine(store, binding, recognizer, fakeCallSynthesisRoute(new FakeCallSynthesis()), telemetry, undefined, null, undefined, undefined,
    options.policy ?? TEST);
  const observed: CallTurnObservation[] = [];
  engine.observe((o) => observed.push(o));
  const channel = new FakeCallTurnChannel();
  channel.reversible = options.reversible === true;
  channel.userEndMs = 3_600_000;
  const stream: LiveCallSpeechStream = engine.open(channel);
  const state = (reading?: LiveCallConversationReading): LiveCallConversationState => stream.conversationState!(reading);
  let clock = 0;
  const seen = new Set<LiveCallConversationState>();
  const speak = async (kind: 'loud' | 'quiet', ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      channel.captureMs = clock;
      stream.push(kind === 'loud' ? loud() : quiet(), clock);
      clock += 20;
      seen.add(state());
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  /** Frames pushed at once, with no turn of the event loop between them (they all land in the same reopen gap). */
  const burst = (kind: 'loud' | 'quiet', ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      channel.captureMs = clock;
      stream.push(kind === 'loud' ? loud() : quiet(), clock);
      clock += 20;
    }
  };
  const utter = async () => {
    await speak('loud', 400);
    await speak('quiet', 1_000);
  };
  const count = (code: string) => signals.filter((s) => s === code).length;
  const committed = () => store.commits.map((c) => c.content);
  const transcriptionRows = () => [...store.ledger.values()].filter((row) => row.kind === 'TRANSCRIPTION');
  const interruptions = () => observed.flatMap((o) => (o.kind === 'INTERRUPTION' ? [`${o.phase}:${o.cause ?? ''}`] : []));
  /** The live session object, for the negative controls only (they disable one guard in place). */
  const internals = stream as unknown as { claimFailure: () => boolean; current: (generation: number) => boolean; recognitionFailed: boolean; lease: { baseMs: number } | null;
    captureOf: (streamMs: number) => number };
  return { store, recognizer, channel, stream, engine, state, speak, burst, utter, count, committed, transcriptionRows, interruptions, internals, seen, signals,
    clock: () => clock };
}
type Setup = ReturnType<typeof setup>;

/** The call is open, its first recognizer too, and nobody is speaking. */
async function ready(t: Setup): Promise<void> {
  await until(() => t.recognizer.sessions.length === 1 && t.state() === 'QUIET');
}

describe('ISR-01 G2 Closure §5 — the recovery values: one place, derived from the call\'s governing bounds', () => {
  it('RECOGNIZER_RECOVERY: 3 attempts, backoff 500 → 2 000 → 4 000 ms, 15 s deadline, 6 s stability, 3 recoveries a connection', () => {
    expect(RECOGNIZER_RECOVERY).toEqual({ maxAttempts: 3, backoffMs: [500, 2_000, 4_000], deadlineMs: 15_000, stableMs: 6_000, maxRecoveriesPerConnection: 3 });
    expect(Object.isFrozen(RECOGNIZER_RECOVERY) && Object.isFrozen(RECOGNIZER_RECOVERY.backoffMs)).toBe(true);
    // (stableMs above the realtime adapter's start bound is pinned beside the adapter: voice/call-turn imports no provider.)
    // The person is unheard for at most deadline + stability: inside the call contract's 30 s RECONNECTING grace.
    expect(RECOGNIZER_RECOVERY.deadlineMs + RECOGNIZER_RECOVERY.stableMs).toBeLessThan(30_000);
    // The backoff never exceeds the call's own retry cap (a held turn's 4 s).
    expect(Math.max(...RECOGNIZER_RECOVERY.backoffMs)).toBeLessThanOrEqual(4_000);
  });

  it('nextRecoveryDelay: the backoff in order, nothing after the last attempt, nothing that would start after the deadline', () => {
    expect([0, 1, 2].map((attempts) => nextRecoveryDelay(RECOGNIZER_RECOVERY, attempts, 0))).toEqual([500, 2_000, 4_000]);
    expect(nextRecoveryDelay(RECOGNIZER_RECOVERY, 3, 0)).toBeNull();
    // Hung openings: attempt 1 at 0.5 s fails at 6.5 s, attempt 2 at 8.5 s fails at 14.5 s; attempt 3 would start at 18.5 s.
    expect(nextRecoveryDelay(RECOGNIZER_RECOVERY, 1, 6_500)).toBe(2_000);
    expect(nextRecoveryDelay(RECOGNIZER_RECOVERY, 2, 14_500)).toBeNull();
    expect(nextRecoveryDelay(RECOGNIZER_RECOVERY, 2, 11_000)).toBe(4_000);
    expect(nextRecoveryDelay({ ...RECOGNIZER_RECOVERY, maxAttempts: 0 }, 0, 0)).toBeNull();
  });
});

describe('ISR-01 G2 Closure §5 — a recognizer that dies is recovered inside the same connection', () => {
  it('recovers after one failure: the old session is closed first, the gap\'s audio is replayed, the next turn is understood', async () => {
    const t = setup(['مرحبا يا قنديل', 'كيف حالك اليوم']);
    await ready(t);
    await t.utter();
    await until(() => t.committed().length === 1);
    const first = t.recognizer.sessions[0]!;
    first.fail(); // mid-stream: its result stream throws
    await until(() => t.count('recognition_recovery:started') === 1);
    expect(first.aborted).toBe(true); // closed and disposed before anything else opens
    expect(t.recognizer.sessions.length).toBe(1);
    expect(t.state()).toBe('ACTIVE'); // a technical delay: never silence
    // The person speaks in the reopen gap: buffered, then replayed into the new session in order.
    const gapStart = t.clock();
    t.burst('loud', 400);
    await until(() => t.recognizer.sessions.length === 2);
    const second = t.recognizer.sessions[1]!;
    await until(() => second.soundBytes >= 20 * FRAME);
    // Its stream time 0 is the gap's first frame on the call's clock.
    expect(t.internals.captureOf(t.internals.lease!.baseMs)).toBe(gapStart);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.committed()).toEqual(['مرحبا يا قنديل', 'كيف حالك اليوم']);
    await until(() => t.count('recognition_recovery:recovered') === 1);
    expect(t.count('recognition_recovery:attempt')).toBe(1);
    expect(t.count('recognition_recovery:exhausted')).toBe(0);
    expect(t.channel.lost).toBe(0);
    // One ledger row per session: the failed one settled FAILED with the audio the gateway sent it.
    const rows = t.transcriptionRows();
    expect(rows.map((r) => r.outcome)).toEqual(['FAILED', 'PENDING']);
    expect(rows[0]!.usage.AUDIO_INPUT_MS).toBeGreaterThan(0);
    t.stream.close();
    await until(() => t.transcriptionRows().every((r) => r.outcome !== 'PENDING'));
    expect(second.ended).toBe(true);
  });

  it('recovers after N failures within the budget (two refused openings, then the third attempt)', async () => {
    const t = setup(['أهلًا']);
    await ready(t);
    t.recognizer.refuseOpens = 2;
    t.recognizer.sessions[0]!.fail();
    await until(() => t.count('recognition_recovery:recovered') === 1);
    expect(t.count('recognition_recovery:started')).toBe(1);
    expect(t.count('recognition_recovery:attempt')).toBe(3);
    expect(t.recognizer.opens).toBe(4); // the first, then three attempts
    expect(t.recognizer.sessions.length).toBe(2);
    expect(t.channel.lost).toBe(0);
    await t.utter();
    await until(() => t.committed().length === 1);
    expect(t.committed()).toEqual(['أهلًا']);
    t.stream.close();
  });

  it('an opening that hangs is a failed attempt at its bound (stableMs); the next attempt recovers', async () => {
    const t = setup([]);
    await ready(t);
    t.recognizer.hangOpens = 1;
    t.recognizer.sessions[0]!.fail();
    await until(() => t.count('recognition_recovery:recovered') === 1);
    expect(t.count('recognition_recovery:attempt')).toBe(2);
    expect(t.recognizer.sessions.length).toBe(2);
    t.stream.close();
  });

  it('a stream that ends by itself is a failure too (and the session was not ended by the connection)', async () => {
    const t = setup([]);
    await ready(t);
    const first = t.recognizer.sessions[0]!;
    void first.end(); // the provider closed it (EndOfTranscript nobody asked for)
    await until(() => t.recognizer.sessions.length === 2 && t.count('recognition_recovery:recovered') === 1);
    t.stream.close();
  });
});

describe('ISR-01 G2 Closure §5 — the budget is bounded; exhausted, the call is ended (never VAD alone)', () => {
  it('every reopening refused: three attempts, then the recognizer is lost and the connection is asked to end the call, once', async () => {
    const t = setup([]);
    await ready(t);
    t.recognizer.refuseOpens = 99;
    t.recognizer.sessions[0]!.fail();
    await until(() => t.channel.lost === 1);
    expect(t.count('recognition_recovery:attempt')).toBe(3);
    expect(t.count('recognition_recovery:exhausted')).toBe(1);
    expect(t.recognizer.opens).toBe(4);
    await pause(250); // nothing more is ever opened on this connection
    expect(t.recognizer.opens).toBe(4);
    expect(t.channel.lost).toBe(1);
    // While the call is being ended, the VAD reading stands (DEC-20): sound is ACTIVE, silence QUIET.
    await t.speak('quiet', 200);
    expect(t.state()).toBe('QUIET');
    await t.speak('loud', 200);
    expect(t.state()).toBe('ACTIVE');
    expect(t.transcriptionRows().every((r) => r.outcome !== 'PENDING')).toBe(true);
    t.stream.close();
  });

  it('the deadline bounds the attempts: none starts after it, whatever attempts are left', async () => {
    const t = setup([], { policy: { ...TEST, maxAttempts: 10, backoffMs: [100], deadlineMs: 250 } });
    await ready(t);
    t.recognizer.refuseOpens = 99;
    t.recognizer.sessions[0]!.fail();
    await until(() => t.channel.lost === 1);
    expect(t.count('recognition_recovery:attempt')).toBe(2); // at 100 and 200 ms; the next would start at 300 ms
    t.stream.close();
  });

  it('a recognizer that must be recovered a fourth time on the same connection is not recovering: the call is ended', async () => {
    const t = setup([]);
    await ready(t);
    for (let i = 1; i <= 3; i += 1) {
      t.recognizer.sessions[i - 1]!.fail();
      await until(() => t.count('recognition_recovery:recovered') === i);
    }
    t.recognizer.sessions[3]!.fail();
    await until(() => t.channel.lost === 1);
    expect(t.count('recognition_recovery:started')).toBe(3);
    expect(t.recognizer.sessions.length).toBe(4);
    t.stream.close();
  });
});

describe('ISR-01 G2 Closure §5 — exactly one recognizer: single flight, and late events of a closed one set aside', () => {
  async function concurrent(t: Setup): Promise<void> {
    await ready(t);
    const first = t.recognizer.sessions[0]!;
    // Two failure events of the same session at once: its result stream throws and a send in flight is refused.
    first.fail();
    t.burst('loud', 20);
    await until(() => t.count('recognition_recovery:recovered') >= 1);
    await pause(150);
  }

  it('two concurrent failure events start ONE recovery (one attempt, one new session)', async () => {
    const t = setup([]);
    await concurrent(t);
    expect(t.count('recognition_recovery:started')).toBe(1);
    expect(t.count('recognition_recovery:attempt')).toBe(1);
    expect(t.recognizer.sessions.length).toBe(2);
    expect(t.recognizer.sessions.filter((s) => !s.aborted).length).toBe(1);
    t.stream.close();
  });

  it('NEGATIVE CONTROL: with the single-flight guard disabled in place, the same two events start two attempts and a third session', async () => {
    const t = setup([]);
    const { internals } = t;
    internals.claimFailure = () => {
      internals.recognitionFailed = true;
      return true;
    };
    await concurrent(t);
    expect(t.count('recognition_recovery:attempt')).toBe(2); // the guarded scenario asserts 1
    expect(t.recognizer.sessions.length).toBe(3); // ... and 2
    t.stream.close();
  });

  async function lateEvents(t: Setup): Promise<void> {
    await ready(t);
    const first = t.recognizer.sessions[0]!;
    first.lingering = true;
    first.refuseSends(); // the write side breaks; its result stream stays open
    t.burst('loud', 20);
    await until(() => t.count('recognition_recovery:recovered') === 1);
    // The closed session speaks late: a FINAL, then its own failure.
    first.hear({ text: 'كلمة متأخرة' });
    first.fail();
    await pause(150);
  }

  it('a late result and a late failure of the closed recognizer are ignored (the generation is past)', async () => {
    const t = setup(['ما زلت هنا']);
    await lateEvents(t);
    expect(t.count('recognition_recovery:late_event_ignored')).toBeGreaterThanOrEqual(2);
    expect(t.count('recognition_recovery:attempt')).toBe(1);
    expect(t.recognizer.sessions.length).toBe(2);
    await t.speak('quiet', 400);
    await t.utter();
    await until(() => t.committed().length === 1);
    expect(t.committed()).toEqual(['ما زلت هنا']); // the late word is nowhere
    t.stream.close();
  });

  it('NEGATIVE CONTROL: with the generation check disabled in place, the late failure kills the live recognizer', async () => {
    const t = setup([]);
    t.internals.current = () => true;
    await lateEvents(t);
    expect(t.count('recognition_recovery:attempt')).toBe(2); // the checked scenario asserts 1
    expect(t.recognizer.sessions.length).toBe(3); // ... and 2
    t.stream.close();
  });
});

describe('ISR-01 G2 Closure §5 — call continuity: barge-in, silence, MUTE and a reconnect during a recovery', () => {
  it('barge-in during recovery (v4): the VAD holds QANDEEL over the person; the recovered recognizer\'s words make the turn that stops it', async () => {
    // The reopened session's words lie after the onset on its own stream (its time 0 is the reopen gap's first frame).
    const t = setup(['مرحبا', { text: 'انتظر لحظة من فضلك', startMs: 100, endMs: 400 }], { reversible: true, policy: { ...TEST, backoffMs: [400, 400, 400] } });
    await ready(t);
    await t.utter();
    await until(() => t.committed().length === 1);
    await until(() => t.channel.replyAudio.filter((a) => a.callTurnIndex === 1).length >= 4);
    await t.stream.playout({ callTurnIndex: 1, chunkSeq: 0, playedMs: 20 });
    t.recognizer.sessions[0]!.fail();
    await until(() => t.count('recognition_recovery:started') === 1);
    // The person speaks over QANDEEL with no recognizer: the onset holds the reply (the call and its audio go on).
    await t.speak('loud', 100);
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: t.clock() - 100 })).toBe('APPLIED');
    await t.speak('loud', 300);
    await t.speak('quiet', 1_000);
    // Still in the reopen gap: the hold is neither resumed for want of words nor confirmed; nothing is committed.
    expect(t.recognizer.sessions.length).toBe(1);
    expect(t.interruptions()).toEqual(['PROVISIONAL:']);
    expect(t.channel.resumes).toEqual([]);
    expect(t.committed()).toEqual(['مرحبا']);
    // The recognizer is back; the replayed utterance is understood: the person's turn stops QANDEEL for good.
    await until(() => t.committed().length === 2);
    expect(t.committed()).toEqual(['مرحبا', 'انتظر لحظة من فضلك']);
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:turn']);
    expect(t.channel.resumes).toEqual([]);
    t.stream.close();
  });

  it('barge-in during recovery (a phone that cannot resume): QANDEEL stops at once, as it always did', async () => {
    const t = setup(['مرحبا'], { policy: { ...TEST, backoffMs: [250, 250, 250] } });
    await ready(t);
    await t.utter();
    await until(() => t.channel.replyAudio.filter((a) => a.callTurnIndex === 1).length >= 2);
    t.recognizer.sessions[0]!.fail();
    await until(() => t.count('recognition_recovery:started') === 1);
    await t.speak('loud', 100);
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: t.clock() - 100 })).toBe('APPLIED');
    await until(() => t.store.exchanges[0]!.bargeInMs !== null);
    t.stream.close();
  });

  it('recovery time is not silence: ACTIVE throughout (quiet or muted), QUIET again only once recovered', async () => {
    const t = setup([], { policy: { ...TEST, backoffMs: [150, 150, 150] } });
    await ready(t);
    t.recognizer.sessions[0]!.fail();
    await until(() => t.count('recognition_recovery:started') === 1);
    t.seen.clear();
    await t.speak('quiet', 400);
    expect([...t.seen]).toEqual(['ACTIVE']);
    expect(t.state({ muted: true })).toBe('ACTIVE');
    await until(() => t.count('recognition_recovery:recovered') === 1);
    await t.speak('quiet', 200);
    expect(t.state()).toBe('QUIET');
    t.stream.close();
  });

  it('MUTE during recovery: no uplink arrives, the recovery completes on its own, and the call understands the person after UNMUTE', async () => {
    const t = setup(['عدت الآن']);
    await ready(t);
    t.recognizer.sessions[0]!.fail();
    await until(() => t.count('recognition_recovery:started') === 1);
    expect(t.state({ muted: true })).toBe('ACTIVE'); // a technical delay, muted or not (bounded by the recovery)
    await until(() => t.count('recognition_recovery:recovered') === 1); // no audio at all: recovered by staying healthy
    expect(t.state({ muted: true })).toBe('QUIET');
    await t.utter(); // UNMUTE
    await until(() => t.committed().length === 1);
    expect(t.committed()).toEqual(['عدت الآن']);
    t.stream.close();
  });

  it('a reconnect during recovery: the old connection opens nothing more, leaks no recognizer; the new one has its own, fresh', async () => {
    const t = setup(['بعد إعادة الاتصال'], { policy: { ...TEST, backoffMs: [100, 100, 100] } });
    await ready(t);
    t.recognizer.sessions[0]!.fail();
    await until(() => t.count('recognition_recovery:started') === 1);
    t.stream.close(); // the connection is lost in the backoff
    await pause(250);
    expect(t.recognizer.opens).toBe(1);
    expect(t.transcriptionRows().every((r) => r.outcome !== 'PENDING')).toBe(true);
    const channel = new FakeCallTurnChannel();
    channel.userEndMs = 3_600_000;
    const fresh = t.engine.open(channel);
    await until(() => t.recognizer.sessions.length === 2 && fresh.conversationState!() === 'QUIET');
    for (let c = 0; c < 400; c += 20) { fresh.push(loud(), c); await new Promise((resolve) => setImmediate(resolve)); }
    for (let c = 400; c < 1_400; c += 20) { fresh.push(quiet(), c); await new Promise((resolve) => setImmediate(resolve)); }
    await until(() => t.store.commits.length === 1);
    expect(t.committed()).toEqual(['بعد إعادة الاتصال']);
    expect(t.channel.lost + channel.lost).toBe(0);
    fresh.close();
  });

  it('a reconnect while a reopening is in flight: the session that lands after the close is aborted and its row settled', async () => {
    const t = setup([], { openDelayMs: 60 });
    await ready(t);
    t.recognizer.sessions[0]!.fail();
    await until(() => t.recognizer.opens === 2); // the reopening is under way (its socket takes 60 ms)
    t.stream.close();
    await until(() => t.recognizer.sessions.length === 2);
    await until(() => t.recognizer.sessions[1]!.aborted);
    await until(() => t.transcriptionRows().every((r) => r.outcome !== 'PENDING'));
    await pause(200);
    expect(t.recognizer.opens).toBe(2);
  });
});
