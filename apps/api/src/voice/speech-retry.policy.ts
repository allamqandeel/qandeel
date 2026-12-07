/**
 * RECOVERY-01 Task 9.1 (QAN-BL-VOICE-10; candidate controlled amendment to S8B-04 contract v1.2 §9.3) — when a synthesis
 * attempt that failed before any audio may be made again, and after how long. Provider-agnostic; the route supplies the
 * numbers (Vertex: VERTEX_SPEECH_LIMITS, every value PROPOSED, a governed setting).
 *
 *   - **Exponential backoff with equal jitter.** Retry n waits between half and all of min(cap, base × 2^(n-1)): with the
 *     PROPOSED base 1 s and cap 4 s, 0.5–1 s, then 1–2 s, then 2–4 s. The old single retry after 200–600 ms never recovered
 *     a 429 on the HONOR device proof (2026-11-27: 12 of 34 segments failed). Task 8's paced run recovered 9 of 12 with a
 *     4 s wait, which no longer means a fixed wait for everyone.
 *   - **Retry-After.** When the provider names its own wait, it is honoured: the delay is at least that long. A wait longer
 *     than `retryAfterMaxMs` is not taken (null: no retry). The caller's budget decides whether even a shorter one still fits.
 *   - What may be retried at all is unchanged (§9.3 / I-7): a known capacity or transport failure (429, 408, 5xx, a broken
 *     connection) before any audio. A timeout, a failure after audio, or an unknown outcome never is.
 */
export interface SpeechRetryLimits {
  readonly retryBaseMs: number;
  readonly retryCapMs: number;
  readonly retryAfterMaxMs: number;
}

/**
 * The wait before retry `retry` (1 for the first retry), or null when the provider's own Retry-After is longer than the
 * policy waits. `random` is in [0, 1).
 */
export function speechRetryDelayMs(limits: SpeechRetryLimits, retry: number, retryAfterMs: number | null, random: () => number = Math.random): number | null {
  if (retryAfterMs !== null && retryAfterMs > limits.retryAfterMaxMs) return null;
  const step = Math.min(limits.retryCapMs, limits.retryBaseMs * 2 ** Math.max(0, retry - 1));
  const jittered = Math.floor(step / 2 + random() * (step / 2));
  return Math.max(jittered, retryAfterMs ?? 0);
}

/** A wait that ends early when `signal` aborts (a retry is never waited for by a reply that is gone). */
export function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}
