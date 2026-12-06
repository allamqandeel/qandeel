/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 — the client's walk over one topic's knowledge (E-C, amendment C-3; D-CTKL-14) and the
 * Reading-to-Reading navigation over it (D-CTKL-10, C-7). Pure: pages in, the walk out. It fetches nothing and derives no
 * meaning: the Readings are the server's, in the server's order, and a relation names only what the server named.
 *
 * THE WALK. Each page continues the walk exactly as the server says: by the `next_after` cursor when it serves one (0219,
 * formation order - complete while knowledge changes), else by the offset of the rows already served (0213). A Reading
 * served twice (the offset form under a change) is kept once, at its first place, with its latest state. The walk is
 * complete when the server says no page follows; never capped.
 *
 * THE RELATIONS. A Reading's related Readings resolve against what this walk holds. One it does not hold - a Reading of
 * another topic, one not yet paged, one the person no longer has - is reported as unresolved by id and NEVER given words:
 * nothing is fabricated for it.
 */
import type { TopicKnowledgePage, TopicKnowledgePageRequest, TopicKnowledgeReading } from '../runtime-entry';

export interface TopicKnowledgeWalk {
  /** The Readings served so far, in the server's order, each once. */
  readonly readings: readonly TopicKnowledgeReading[];
  /** The topic's whole current set as last served (not this walk's length). */
  readonly readingCount: number;
  /** Rows the server has served in this walk, duplicates included: the offset form's position. */
  readonly served: number;
  /** The next page to ask for, or null: the walk is complete. */
  readonly next: TopicKnowledgePageRequest | null;
}

export const FIRST_TOPIC_KNOWLEDGE_PAGE: TopicKnowledgePageRequest = Object.freeze({ kind: 'FIRST' });

/** The walk after one more page (`walk` null: the page is the first). */
export function continueTopicKnowledgeWalk(walk: TopicKnowledgeWalk | null, page: TopicKnowledgePage): TopicKnowledgeWalk {
  const readings = walk === null ? [] : [...walk.readings];
  const at = new Map(readings.map((reading, index) => [reading.id, index] as const));
  for (const reading of page.readings) {
    const index = at.get(reading.id);
    if (index === undefined) { at.set(reading.id, readings.length); readings.push(reading); } else readings[index] = reading;
  }
  const served = (walk === null ? 0 : walk.served) + page.readings.length;
  let next: TopicKnowledgePageRequest | null;
  if (page.nextAfter !== undefined) next = page.nextAfter === null ? null : { kind: 'AFTER', after: page.nextAfter };
  else next = page.readings.length === 0 || served >= page.readingCount ? null : { kind: 'OFFSET', offset: served };
  return { readings, readingCount: page.readingCount, served, next };
}

/**
 * How far a re-read walks (the knowledge-revision refresh): as far as the person had read - and, when they had read it
 * all, to its end again, so what formed since (the formation order puts it last) is seen. Never further than that.
 */
export function topicKnowledgeRereadTarget(walk: TopicKnowledgeWalk | null): number {
  if (walk === null) return 0;
  return walk.next === null ? Number.POSITIVE_INFINITY : walk.readings.length;
}

export interface RelatedReadings {
  /** The related Readings this walk holds, in the order the Reading names them. */
  readonly held: readonly TopicKnowledgeReading[];
  /** The ids it names that this walk does not hold (another topic, not yet paged, no longer the person's): no words. */
  readonly unresolved: readonly string[];
}

/** D-CTKL-10: the Readings `reading` was formed as bearing on, resolved against `walk`. */
export function relatedReadingsOf(reading: TopicKnowledgeReading, walk: TopicKnowledgeWalk): RelatedReadings {
  const byId = new Map(walk.readings.map((candidate) => [candidate.id, candidate] as const));
  const held: TopicKnowledgeReading[] = [];
  const unresolved: string[] = [];
  for (const id of reading.relatedReadingIds ?? []) {
    const found = byId.get(id);
    if (found === undefined) unresolved.push(id); else held.push(found);
  }
  return { held, unresolved };
}
