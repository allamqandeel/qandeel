import type { SpeechAdmissionGuard } from '../speech-admission.guard';
import type { SpeechSynthesisAdapter } from '../speech-synthesis.adapter';

/**
 * S8B-04 (CP1) — what Listen needs from the ONE synthesis route, bound by VoiceModule (the only composer of a provider
 * adapter). Absent (no project configured), Listen refuses before anything is written or sent. Listen itself names no
 * provider, reads no environment and holds no network code.
 */
export const LISTEN_SYNTHESIS_ROUTE = Symbol('LISTEN_SYNTHESIS_ROUTE');

export interface ListenSynthesisRoute {
  readonly adapter: SpeechSynthesisAdapter;
  readonly admission: SpeechAdmissionGuard;
  /** The ledger's requested model (the route's one model). */
  readonly model: string;
  readonly voiceId: string;
  /** The whole bound of one segment's attempt. */
  segmentTimeoutMs(spokenText: string): number;
  /**
   * RECOVERY-01 Task 9.1 (VOICE-10): the wait before retry `retry` (1 for the first), at least the provider's Retry-After;
   * null when that Retry-After is longer than the policy waits (no retry). `speech-retry.policy.ts`.
   */
  retryDelayMs(retry: number, retryAfterMs: number | null): number | null;
  /**
   * RECOVERY-01 Task 11: obtains the speech credential ahead of the first segment (a cold one takes 2.3 - 4.0 s on a host
   * and the adapter waits CREDENTIAL_WAIT_MS for it: a voice note's first spoken reply after a start failed as
   * CREDENTIALS with nothing said). Not a provider request, nothing is billed, never throws. Optional: tests omit it.
   */
  warm?(): void;
}
