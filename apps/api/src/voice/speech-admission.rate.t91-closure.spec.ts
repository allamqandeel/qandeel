import { SpeechAdmissionGuard, SpeechAdmissionRefused, type SpeechAdmissionLimits } from './speech-admission.guard';
import { SpeechSynthesisFailure } from './speech-synthesis.adapter';

/**
 * RECOVERY-01 Task 9.1 closure (QAN-BL-VOICE-10): the instance's request rate toward the speech provider, a token bucket.
 * Gemini TTS refused at a capacity that moved (11 – 21 accepted a minute on the real route); two concurrent calls drew 55
 * 429s of 90 requests. A rolling-minute count ceiling was rejected on the real route (it let nothing start for 32 s).
 */
describe('RECOVERY-01 Task 9.1 closure — the speech request rate (token bucket, first segments unpaced, 429 slows and pauses)', () => {
  /** 60 a minute = one a second; 2 back to back. */
  const limits: SpeechAdmissionLimits = {
    maxInFlight: 10, maxQueued: 10, maxQueueWaitMs: 5_000, breakerErrors: 5, breakerWindowMs: 60_000, breakerOpenMs: 30_000,
    rate: { perMinute: 60, minPerMinute: 15, burst: 2, overloadedFactor: 0.5, overloadedCooldownMs: 300 },
  };

  beforeEach(() => { jest.useFakeTimers({ now: 0 }); });
  afterEach(() => { jest.useRealTimers(); });

  /** Enters and records when the start was granted (ms on the fake clock), releasing the slot at once. */
  function starter(guard: SpeechAdmissionGuard, log: Array<{ who: string; at: number }>) {
    return (who: string, request: Parameters<SpeechAdmissionGuard['enter']>[0] = {}) => guard.enter(request).then((release) => {
      log.push({ who, at: Date.now() });
      release();
    }, (error: unknown) => {
      log.push({ who: `${who}:${error instanceof SpeechAdmissionRefused ? error.refusal : 'error'}`, at: Date.now() });
    });
  }
  const later = { first: false } as const;

  it('later segments are spaced at the rate after the burst; a first segment is never held by the pacing', async () => {
    const guard = new SpeechAdmissionGuard(limits, () => Date.now());
    const log: Array<{ who: string; at: number }> = [];
    const start = starter(guard, log);
    const all = ['L1', 'L2', 'L3', 'L4'].map((w) => start(w, later));
    await jest.advanceTimersByTimeAsync(0);
    expect(log.map((e) => e.who)).toEqual(['L1', 'L2']);
    // Another call's first segment starts at once, borrowing its token: the later ones yield to it.
    all.push(start('F1', { first: true }));
    await jest.advanceTimersByTimeAsync(0);
    expect(log.map((e) => e.who)).toEqual(['L1', 'L2', 'F1']);
    await jest.advanceTimersByTimeAsync(5_000);
    await Promise.all(all);
    expect(log.map((e) => [e.who, e.at])).toEqual([['L1', 0], ['L2', 0], ['F1', 0], ['L3', 2_000], ['L4', 3_000]]);
  });

  it('waiting later segments are served by when the audio of each call runs out, earliest first (fairness between calls)', async () => {
    const guard = new SpeechAdmissionGuard(limits, () => Date.now());
    const log: Array<{ who: string; at: number }> = [];
    const start = starter(guard, log);
    const fill = [start('fill1', later), start('fill2', later)];
    await jest.advanceTimersByTimeAsync(0);
    const waiting = [
      start('A-buffered-9s', { first: false, neededInMs: 9_000 }),
      start('B-buffered-1s', { first: false, neededInMs: 1_000 }),
      start('D-buffered-4s', { first: false, neededInMs: 4_000 }),
    ];
    await jest.advanceTimersByTimeAsync(4_000);
    await Promise.all([...fill, ...waiting]);
    expect(log.slice(2).map((e) => [e.who, e.at])).toEqual([['B-buffered-1s', 1_000], ['D-buffered-4s', 2_000], ['A-buffered-9s', 3_000]]);
  });

  it('a 429 pauses every start (Retry-After, else the cooldown), slows the rate, empties the burst; a quiet minute speeds it again', async () => {
    const guard = new SpeechAdmissionGuard(limits, () => Date.now());
    const log: Array<{ who: string; at: number }> = [];
    const start = starter(guard, log);
    guard.recordFailure(new SpeechSynthesisFailure('OVERLOADED', false, true));
    // Even a first segment waits out the cooldown.
    const f = start('first-after-429', { first: true });
    await jest.advanceTimersByTimeAsync(299);
    expect(log).toEqual([]);
    await jest.advanceTimersByTimeAsync(1);
    await f;
    expect(log[0]).toEqual({ who: 'first-after-429', at: 300 });
    // Now 30 a minute (one per 2 s) with no stored burst: the first borrowed its token.
    const paced = [start('p1', { first: false, maxRateWaitMs: 10_000 }), start('p2', { first: false, maxRateWaitMs: 10_000 })];
    await jest.advanceTimersByTimeAsync(10_000);
    await Promise.all(paced);
    expect(log.slice(1).map((e) => [e.who, e.at])).toEqual([['p1', 4_000], ['p2', 6_000]]);
    // The provider's own longer Retry-After is the pause.
    guard.recordFailure(new SpeechSynthesisFailure('OVERLOADED', false, true, 2_500));
    const r = start('after-retry-after', { first: true });
    await jest.advanceTimersByTimeAsync(2_500);
    await r;
    expect(log[3]).toEqual({ who: 'after-retry-after', at: 12_800 }); // recorded at 10 300 ms
    // 15 a minute after the second 429 (the floor); a minute without a 429 adds one a minute back: 16.
    await jest.advanceTimersByTimeAsync(70_000);
    const q = [start('q1', later), start('q2', later), start('q3', later)];
    await jest.advanceTimersByTimeAsync(10_000);
    await Promise.all(q);
    // A full burst again (2 at once), then one per 60 000 / 16 = 3 750 ms.
    expect(log.slice(4).map((e) => e.at - log[4]!.at)).toEqual([0, 0, 3_750]);
    // A per-day quota 429 is the breaker's, not pacing: no pause.
    guard.recordFailure(new SpeechSynthesisFailure('OVERLOADED', false, true, null, true));
    const p = start('after-permanent', { first: true });
    await jest.advanceTimersByTimeAsync(0);
    await p;
    expect(log[7]!.who).toBe('after-permanent');
    expect(guard.circuitOpen).toBe(false);
  });

  it('a wait past its bound, or ended by the abort, is RATE_LIMITED and takes no token', async () => {
    const guard = new SpeechAdmissionGuard({ ...limits, rate: { ...limits.rate!, burst: 1 } }, () => Date.now());
    const log: Array<{ who: string; at: number }> = [];
    const start = starter(guard, log);
    await start('one', later);
    const bounded = start('bounded', { first: false, maxRateWaitMs: 200 });
    const controller = new AbortController();
    const aborted = start('aborted', { first: false, signal: controller.signal });
    await jest.advanceTimersByTimeAsync(100);
    controller.abort();
    await jest.advanceTimersByTimeAsync(100);
    await Promise.all([bounded, aborted]);
    expect(log.map((e) => e.who)).toEqual(['one', 'aborted:RATE_LIMITED', 'bounded:RATE_LIMITED']);
    // Neither refused wait took the token: the next later segment starts when one is back, at 1 000 ms.
    const next = start('next', later);
    await jest.advanceTimersByTimeAsync(800);
    await next;
    expect(log[3]).toEqual({ who: 'next', at: 1_000 });
  });

  it('without a rate (the earlier limits) nothing waits: admission is the concurrency bound only', async () => {
    const { rate: _rate, ...plain } = limits;
    const guard = new SpeechAdmissionGuard(plain, () => Date.now());
    const log: Array<{ who: string; at: number }> = [];
    const start = starter(guard, log);
    await Promise.all(Array.from({ length: 8 }, (_, i) => start(`r${i}`, later)));
    expect(log).toHaveLength(8);
    expect(log.every((e) => e.at === 0)).toBe(true);
  });
});
