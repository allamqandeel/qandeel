/**
 * LIVE-KNOWLEDGE-MOTION-01, D-MOTION-02 (the Product Owner, 2026-12-03) — «all my topics now» stays current while it is
 * shown. Read on entry alone, the CURRENT world stayed stale through a live conversation: a relation QANDEEL established
 * or withdrew, a topic it formed or named, was not there until the person left the mode and came back.
 *
 * THE SIGNAL is the authoritative knowledge the ONE projection cache already holds for the conversation's open head: the
 * topics it discloses (with their served names) and their established relations. Whenever a read of it lands whose
 * knowledge differs from the knowledge last seen, the current world is read again through its existing controller. Not
 * the Live Head itself: a turn that committed no knowledge reads nothing. Not the revision either: the 0210 writer
 * records a relation (or a name) after the canonical commit without advancing it, so a relation reaches a later read of
 * the same revision; the knowledge itself is compared, whatever revision carries it.
 *
 * WHAT IT NEVER DOES. It fetches nothing of its own (the Session's reads are the live delivery's), polls nothing and
 * schedules nothing; the controller it calls coalesces a refresh asked while a read is on its way into ONE read after it,
 * so the latest committed state is never lost and an older answer never lands after a newer one. It moves no camera and
 * touches no focus or inspection: the CURRENT owner keeps its own, and keeps the last world it was served until the next
 * one lands.
 */
import type { HistoricalDisclosure } from '@qandeel/runtime';

import type { CurrentPersonalWorldController } from './current-personal-world-controller';

export interface CurrentWorldFreshnessSource {
  /** The open-head disclosures the ONE cache holds now for the conversation (any depth; none while nothing is held). */
  held(): readonly HistoricalDisclosure[];
  /** Called whenever the cache (or the canonical state that addresses it) changes. Returns its unsubscribe. */
  subscribe(listener: () => void): () => void;
}

/** The knowledge «all my topics now» shows, of one read: its topics with their served names, and its relations. */
export function currentKnowledgeOf(d: HistoricalDisclosure): string {
  const topics = d.world.threads.map((t) => `${t.id}=${t.name.text ?? ''}`).sort();
  const relations = d.world.relations.map((r) => `${r.a}|${r.b}=${r.kind}`).sort();
  return `${topics.join(',')}/${relations.join(',')}`;
}

/**
 * Follow the conversation's committed knowledge while CURRENT is shown; returns the function that stops following. What
 * is held when it starts is the baseline (entering the mode has just read the current world).
 */
export function followCurrentWorldFreshness(source: CurrentWorldFreshnessSource, world: Pick<CurrentPersonalWorldController, 'refresh'>): () => void {
  const seen = new WeakSet<HistoricalDisclosure>();
  let last: string | null = null;
  for (const d of source.held()) { seen.add(d); last = currentKnowledgeOf(d); }
  const check = () => {
    let changed = false;
    for (const d of source.held()) {
      if (seen.has(d)) continue;
      seen.add(d);
      const knowledge = currentKnowledgeOf(d);
      if (last !== null && knowledge !== last) changed = true;
      last = knowledge;
    }
    if (changed) world.refresh();
  };
  return source.subscribe(check);
}
