/**
 * COSMOS E-2 corrections, Slice C — the user-level CURRENT Personal World (Product Owner decision D-5, Option U,
 * 2026-11-20; migration 0199).
 *
 * Beside — never instead of — the Session-bound historical projection (`historical-projection.d.ts`), whose frozen
 * availability law is unchanged: this is the ONE world the person has NOW. It carries no Session Position, no Live Head,
 * no lifecycle state and no Reading appearance: those are Session-anchored facts under the frozen temporal authority.
 * `asOf` is the instant of the read — a marker that this is the present, never a TC.
 */
import type { DisclosedThreadName, DisclosedThreadOrigin, DisclosedThreadRelation } from './historical-projection';

export interface CurrentPersonalThread {
  readonly id: string;
  /** The Thread's ONE canonical Home (0068), as exact integer text. */
  readonly home: { readonly x: string; readonly y: string };
  /** The served name under the 0198 law: the person's alias, else the grounding wording of their own words, else NONE. */
  readonly name: DisclosedThreadName;
  /**
   * Where the Thread was established: the person's own Session and the Session Position. Null for a topic kept after its
   * founding conversation was deleted (ISR-01 B-2 / DEC-14, migration 0256): its origin is erased, never re-invented.
   */
  readonly origin: DisclosedThreadOrigin | null;
}

export interface CurrentPersonalWorld {
  /** ISO-8601 instant of the read. The present; never a Session Position. */
  readonly asOf: string;
  /** Every Thread the person owns that carries a Home, in a deterministic order (by id). Empty is a truthful answer. */
  readonly threads: readonly CurrentPersonalThread[];
  /** MAP-RECOVERY-01 FIX-2 (0211): the current established relations among `threads` (a withdrawn one is absent). */
  readonly relations: readonly DisclosedThreadRelation[];
}

/**
 * SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B (the Product Owner's CP-1 / CP-2 execution authorization, 2026-12-03; migration 0212
 * `get_my_thread_conversations_v1`): the person's OWN conversations in which one of their own topics grew, newest first.
 *
 * Membership is the 0204 / 0210 law inverted - a focus binding, a unit result or the topic's establishment; no single
 * association is required. A page holds at most 50 (the approved page size); `next` continues it with no cap, keyed by
 * (`latestAt`, `sessionId`) so a page is stable while newer conversations arrive. `latestAt` is a wall-clock instant used
 * only to order: Session Positions are not comparable across conversations. No analysis crosses here: a conversation is
 * opened through the Session-bound historical projection, under its own frozen law.
 */
export interface TopicConversation {
  readonly sessionId: string;
  /** The latest Session Position at which this topic grew in this conversation. */
  readonly latestSp: number;
  /** ISO-8601 instant of that position (the ordering key, never shown as a TC). */
  readonly latestAt: string;
  /** The person's own current manual title (0197), or null. */
  readonly title: string | null;
  /** The person's own first message, excerpted (0197: at most 120 characters), or null. Never an AI name. */
  readonly opening: string | null;
  /** True when the conversation's historical analysis can be opened (0072 coverage COVERED). */
  readonly covered: boolean;
}

export interface TopicConversationsCursor {
  readonly afterLatestAt: string;
  readonly afterSessionId: string;
}

export interface TopicConversationsPage {
  readonly conversations: readonly TopicConversation[];
  /** The key after this page's last row when more exist; null on the last page. */
  readonly next: TopicConversationsCursor | null;
}
