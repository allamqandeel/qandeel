/**
 * ISR-01 ARC 1 G2 Closure (the Product Owner's Final Decisions §5, 2026-12-15) — the call's speech recognizer is recovered
 * INSIDE the same connection. A recognizer that fails (its stream breaks, a send or a finalize is refused, it cannot be
 * opened, or its stream ends by itself) is closed and disposed, and a new one is opened in its place, a small bounded
 * number of times, with a backoff and a total deadline. The person never has to reconnect for it. If it cannot be
 * recovered, the call ends through the existing server end (reason FAILED, the approved STOPPED notice LCE-20 on the
 * phone): QANDEEL never goes on unable to understand the person, and the server's VAD is never a permanent substitute.
 *
 * ONE place for the values. Each is derived from a governing call or provider bound, and pinned by test:
 *   - `maxAttempts` 3: deliberate, not a loop. Three openings cover a provider blip (a refused socket, a reset) without
 *     ever retrying a provider that is down for long.
 *   - `backoffMs` 500 → 2 000 → 4 000: the call's own retry shape (a held turn retries from 250 ms doubling to 4 s,
 *     HELD_RETRY_*_MS); the last step is capped at that same 4 s. The first step leaves the failed provider half a second.
 *   - `deadlineMs` 15 000: no attempt STARTS later than this after the failure that opened the recovery. An attempt that
 *     started in time is given its own `stableMs` to prove itself, so the person is unheard for at most deadlineMs +
 *     stableMs = 21 s, inside the 30-second RECONNECTING grace the call contract (S8B-05/06 v1.2) gives a lost connection
 *     to come back: a recovery inside the connection never takes longer than a reconnect would be allowed to.
 *   - `stableMs` 6 000: a reopened recognizer is RECOVERED when it gives any result (an INTERIM, a FINAL, an answered
 *     finalize) or stays healthy this long after it opened. It is above the realtime adapter's own start bound
 *     (SPEECHMATICS_REALTIME_LIMITS.startTimeoutMs, 5 s: a session the provider never starts fails START_TIMEOUT), so a
 *     session that never really started fails before it is counted as recovered. An opening that has not even produced a
 *     session in this time (its ledger row or socket hangs) is a failed attempt.
 *   - `maxRecoveriesPerConnection` 3: a recognizer that must be recovered a fourth time on the same connection is not
 *     recovering; the fourth failure ends the call. (A reconnect is a new connection with a fresh count, as it has a fresh
 *     silence clock.)
 *
 * The person's audio in the reopen gap is buffered (the uplink waiting for a recognizer, bounded by the engine's
 * MAX_PENDING_RECOGNITION_MS, 10 s; beyond it the oldest audio is dropped first) and replayed, in order, into the new
 * session, whose own times are placed back on the call's clock. Audio the failed session took but never answered before
 * its failure was seen is not replayed (it could be recognized twice); it stays on the USER track, as all audio does.
 * Recovery time is a technical delay: the conversational-silence clock is held at zero while it lasts and starts again
 * from zero after it (DEC-02 / DEC-20; the 5-minute rule and its 1 s slack are unchanged).
 */
export interface RecognizerRecoveryPolicy {
  readonly maxAttempts: number;
  readonly backoffMs: readonly number[];
  readonly deadlineMs: number;
  readonly stableMs: number;
  readonly maxRecoveriesPerConnection: number;
}

export const RECOGNIZER_RECOVERY: RecognizerRecoveryPolicy = Object.freeze({
  maxAttempts: 3,
  backoffMs: Object.freeze([500, 2_000, 4_000]),
  deadlineMs: 15_000,
  stableMs: 6_000,
  maxRecoveriesPerConnection: 3,
});

/**
 * The wait before the next attempt of a recovery that has made `attempts` attempts and has run `elapsedMs` since its
 * failure, or null when the recovery is exhausted (no attempt left, or the next one would start after the deadline).
 */
export function nextRecoveryDelay(policy: RecognizerRecoveryPolicy, attempts: number, elapsedMs: number): number | null {
  if (attempts >= policy.maxAttempts || policy.backoffMs.length === 0) return null;
  const delay = policy.backoffMs[Math.min(attempts, policy.backoffMs.length - 1)]!;
  return elapsedMs + delay > policy.deadlineMs ? null : delay;
}

/**
 * The recovery's outcome codes (telemetry only: never audio, a transcript, a call or a person):
 *   started             a recognizer failed and its recovery began;
 *   attempt             a new recognizer is being opened;
 *   recovered           the new recognizer gave a result or stayed healthy (`stableMs`);
 *   exhausted           no attempt is left: the call is ended through the server end;
 *   late_event_ignored  a result or a failure of a recognizer already closed was set aside (its generation is past).
 */
export type RecognizerRecoveryOutcome = 'started' | 'attempt' | 'recovered' | 'exhausted' | 'late_event_ignored';
