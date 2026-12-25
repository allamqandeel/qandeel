/**
 * ISR-01 Stage 6B — where a message ANDEEL began by itself stands in the thread: after the last exchange that began before
 * it, or before every loaded one. It is a message like any other (it can be chosen for a Replay), and never a reply.
 */
import type { ConversationExchangeView, ConversationOpeningView } from '../runtime-entry';

export interface PlacedOpenings {
  /** Older than every loaded exchange (or there is none). */
  readonly head: readonly ConversationOpeningView[];
  /** By the user turn of the exchange they follow. */
  readonly after: ReadonlyMap<string, readonly ConversationOpeningView[]>;
}

const byTime = (a: ConversationOpeningView, b: ConversationOpeningView) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.turnId < b.turnId ? -1 : a.turnId > b.turnId ? 1 : 0);

/** One per message, oldest to newest. */
export function mergeOpenings(held: readonly ConversationOpeningView[], incoming: readonly ConversationOpeningView[] | undefined): readonly ConversationOpeningView[] {
  if (incoming === undefined || incoming.length === 0) return held;
  return [...new Map([...held, ...incoming].map((opening) => [opening.turnId, opening])).values()].sort(byTime);
}

export function placeOpenings(exchanges: readonly ConversationExchangeView[], openings: readonly ConversationOpeningView[]): PlacedOpenings {
  const head: ConversationOpeningView[] = [];
  const after = new Map<string, ConversationOpeningView[]>();
  let next = 0;
  let of: string | null = null;
  for (const opening of openings) {
    while (next < exchanges.length && Date.parse(exchanges[next]!.userTurn.createdAt) <= Date.parse(opening.createdAt)) of = exchanges[next++]!.userTurn.id;
    if (of === null) head.push(opening);
    else after.set(of, [...(after.get(of) ?? []), opening]);
  }
  return { head, after };
}
