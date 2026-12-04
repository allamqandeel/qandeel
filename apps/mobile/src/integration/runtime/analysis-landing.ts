/**
 * SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-A (the Product Owner's CP-1 / CP-2 execution authorization, 2026-12-03; P0 §8.2–§8.3,
 * D-5 / D-5a APPROVED) — the ONE-SHOT landing a conversation switch carries into the Living Analysis it opens.
 *
 * A topic opened from the CURRENT world (or from a topic's PEEK) lands INSIDE its conversation's analysis map, at the
 * topic's authoritative position, with the topic inspected and framed — never in the Conversation screen. A switch
 * retires the whole session generation (Slice B), so the landing cannot live in it: it is held here, app-level, beside
 * the notification inbox, keyed by the Session it is for. The opened composition peeks it to choose its first depth and
 * takes it once; a landing for another Session is never taken, a failed switch drops it, and sign-out drops it.
 *
 * `back` is the CURRENT context the person left (position, zoom, the focused topic): Back in the landed analysis restores
 * it there (D-5a), once. It is presentation state only - a field camera and a topic id the server served; never a Session
 * Position, never a kernel write.
 */
import type { CurrentReturnPoint } from '../../cosmos/product/owners/personal-current';

export interface AnalysisLanding {
  readonly sessionId: string;
  /** The topic's authoritative position in that conversation: where it began, or (E-B) where it last grew. */
  readonly sp: number;
  readonly threadId: string;
  readonly back: CurrentReturnPoint | null;
}

export interface AnalysisLandingInbox {
  put(landing: AnalysisLanding): void;
  /** The landing held for `sessionId`, left in place. */
  peek(sessionId: string): AnalysisLanding | null;
  /** The landing held for `sessionId`, removed: it is carried out at most once. */
  take(sessionId: string): AnalysisLanding | null;
  drop(): void;
}

export function createAnalysisLandingInbox(): AnalysisLandingInbox {
  let held: AnalysisLanding | null = null;
  return {
    put(landing) { held = Object.freeze({ ...landing }); },
    peek: (sessionId) => (held !== null && held.sessionId === sessionId ? held : null),
    take(sessionId) {
      if (held === null || held.sessionId !== sessionId) return null;
      const landing = held;
      held = null;
      return landing;
    },
    drop() { held = null; },
  };
}
