import { RECOGNIZER_RECOVERY } from '../call-turn/recognizer-recovery';
import { SPEECHMATICS_REALTIME_LIMITS } from './speechmatics-realtime.config';

/**
 * ISR-01 ARC 1 G2 Closure (§5 Recognizer recovery) — the call's recognizer recovery counts a reopened session as recovered
 * only once it stayed healthy longer than this adapter's own start bound: a session the provider never started fails
 * START_TIMEOUT first, and is a failed attempt, never a recovery. Pinned here, beside the adapter (voice/call-turn imports
 * no provider).
 */
describe('ISR-01 G2 Closure §5 — the recovery\'s stability bound against the realtime adapter\'s start bound', () => {
  it('stableMs is above SPEECHMATICS_REALTIME_LIMITS.startTimeoutMs', () => {
    expect(SPEECHMATICS_REALTIME_LIMITS.startTimeoutMs).toBe(5_000);
    expect(RECOGNIZER_RECOVERY.stableMs).toBeGreaterThan(SPEECHMATICS_REALTIME_LIMITS.startTimeoutMs);
  });
});
