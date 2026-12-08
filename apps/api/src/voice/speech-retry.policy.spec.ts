import { abortableDelay, speechRetryDelayMs } from './speech-retry.policy';

describe('RECOVERY-01 Task 9.1 (QAN-BL-VOICE-10) — the speech retry policy', () => {
  // The production values, quoted (only voice.module.ts imports the Vertex route); vertex-speech.adapter.spec.ts pins them.
  const limits = { retryBaseMs: 1_000, retryCapMs: 4_000, retryAfterMaxMs: 4_000 };

  it('backs off exponentially with equal jitter: 0.5–1 s, 1–2 s, 2–4 s, then capped at 2–4 s', () => {
    const low = (retry: number) => speechRetryDelayMs(limits, retry, null, () => 0);
    const high = (retry: number) => speechRetryDelayMs(limits, retry, null, () => 0.999_999);
    expect([1, 2, 3, 4, 5].map(low)).toEqual([500, 1000, 2000, 2000, 2000]);
    expect([1, 2, 3, 4, 5].map(high)).toEqual([999, 1999, 3999, 3999, 3999]);
  });

  it('honours the provider’s Retry-After as a floor, and takes no retry when it asks for longer than the policy waits', () => {
    expect(speechRetryDelayMs(limits, 1, 2500, () => 0)).toBe(2500);
    expect(speechRetryDelayMs(limits, 3, 1000, () => 0)).toBe(2000);
    expect(speechRetryDelayMs(limits, 1, 4000, () => 0)).toBe(4000);
    expect(speechRetryDelayMs(limits, 1, 4001, () => 0)).toBeNull();
  });

  it('spreads simultaneous retries (no synchronized retry storm)', () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const delays = Array.from({ length: 200 }, () => speechRetryDelayMs(limits, 1, null, random)!);
    expect(Math.min(...delays)).toBeGreaterThanOrEqual(500);
    expect(Math.max(...delays)).toBeLessThan(1000);
    expect(new Set(delays).size).toBeGreaterThan(150);
  });

  it('a wait ends early at the abort, and never starts for a signal already aborted', async () => {
    const controller = new AbortController();
    const started = Date.now();
    const waiting = abortableDelay(10_000, controller.signal);
    setTimeout(() => controller.abort(), 5);
    await waiting;
    expect(Date.now() - started).toBeLessThan(1_000);
    await abortableDelay(10_000, controller.signal);
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});
