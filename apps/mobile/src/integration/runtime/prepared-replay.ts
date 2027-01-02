/**
 * RECOVERY-01 Task 9 v1.1 (D-T9-2) — the ONE-SHOT Replay part a conversation switch carries into the conversation it
 * opens: a part one of ANDEEL's replies prepared about a topic discussed in ANOTHER of the reader's conversations, opened
 * on the reader's tap.
 *
 * As for the analysis landing (analysis-landing.ts), a switch retires the whole session generation, so the part is held
 * here, app-level, keyed by the Session it belongs to. The opened composition takes it once and opens it through the
 * Replay entry's own prepared opening, where the server checks everything again; a part for
 * another Session is never taken, a failed switch drops it, and sign-out drops it. The ends of its parts are turn ids the SERVER
 * resolved when the reply was prepared - never the model's words.
 */
import type { ReplayPartEnds } from '../../runtime-entry';

/** What is opened there: the parts a reply prepared, or (R3 WP6) the whole conversation from one Session Position. */
export type PreparedReplayTarget = { readonly parts: readonly ReplayPartEnds[] } | { readonly startAt: number };
export type PreparedReplay = { readonly sessionId: string } & PreparedReplayTarget;

export interface PreparedReplayInbox {
  put(part: PreparedReplay): void;
  /** The part held for `sessionId`, removed: it is opened at most once. */
  take(sessionId: string): PreparedReplay | null;
  drop(): void;
}

export function createPreparedReplayInbox(): PreparedReplayInbox {
  let held: PreparedReplay | null = null;
  return {
    put(part) { held = Object.freeze({ ...part }); },
    take(sessionId) {
      if (held === null || held.sessionId !== sessionId) return null;
      const part = held;
      held = null;
      return part;
    },
    drop() { held = null; },
  };
}
