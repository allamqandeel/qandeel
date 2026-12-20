// ISR-01 ARC 1 Stage 3 (contract §3.4, §7 amendment 6) - the CREATION-TIME DUPLICATE GUARD: which of the person's topics
// the ONE interpretation is shown as POSSIBLY the same subject as what this item is about.
//
// "Before a new topic is established, the existing topics nearest by name, gist and embedding (top 3, deterministic) are
// shown to interpretation as 'possibly the same subject'. Establishing beside one of them needs the episode's evidence that
// the subject differs. Retrieval finds candidates; it never binds or merges (CA-02)."
//
// The development measurement (pre-correction replay, head 293ab561) that shaped it: 37 of 38 created-topic duplicates
// were established while the earlier topic WAS already shown to the interpretation, 28 in the same conversation and 26 in
// the same episode, most within the next few items and beside a topic that already had its name and gist; their names
// mostly share no term. So the guard cannot be a lexical filter alone: the conversation's own topics are near by
// construction, and the names / gists and the vectors add what the person's other conversations hold.
//
// Pure and deterministic: no I/O, no clock, no randomness. Ids out, never text. Its four nearness signals, each a yes / no:
//   CONVERSATION  the topic is one of THIS conversation's (a topic established minutes ago has no vector yet);
//   WORDS         the item's words and the topic's name, gist and surfaces share a comparison term (the ONE Arabic
//                 comparison normaliser, light stem and stop list of the Memory index, as stewardship-signals.ts reads them);
//   MEANING       the unified retrieval found the topic by meaning for the item's own words (its own relevance cut);
//   VECTOR        the item's query vector (the turn's QUERY_EMBEDDING, already computed for the retrieval) and the topic's
//                 vector (0284: name + gist) are at least `cosineNear` apart in cosine.
// A topic with no signal is not near and is never marked. The rest are ordered by the number of signals, then the shared
// terms, the cosine, when last alive, and the request's own order (its refs), and the first `candidates` are marked. A
// topic the person kept apart from one already marked (their own separation or reinstatement, or their NOT_RELATED) is
// skipped: the guard never shows two topics the person separated as possibly one subject.
import { comparisonTerms, cosine } from './stewardship/stewardship-signals';
import type { InterpretationTopic } from './interpretation.types';

export const DUPLICATE_GUARD_POLICY: DuplicateGuardPolicy = Object.freeze({
  /** How many topics are marked at most (contract §3.4: top 3). */
  candidates: 3,
  /**
   * PROVISIONAL (development calibration pending, as stewardship's cosine thresholds are): the cosine of the item's query
   * vector and a topic's vector at or above which the topic is near by meaning. Lower than stewardship's topic-to-topic
   * thresholds: a few words of one item against a topic's name and gist.
   */
  cosineNear: 0.5,
});

export interface DuplicateGuardPolicy { readonly candidates: number; readonly cosineNear: number }

export interface DuplicateGuardInput {
  /** The topics the request shows, in the request's order. */
  readonly topics: readonly Pick<InterpretationTopic, 'threadId' | 'name' | 'gist' | 'surfaces' | 'lastAliveAt' | 'inThisConversation' | 'foundBy'>[];
  /** The item's words the subject would be established from: the person's units of the item and the open strands' surfaces. */
  readonly queryText: string;
  /** Cosine of the item's query vector and each topic's vector, where both exist. */
  readonly cosineByThread?: ReadonlyMap<string, number>;
  /** Pairs of topics the person kept apart (either order). */
  readonly keptApart?: readonly (readonly [string, string])[];
}

/** The topics to mark `possiblySame`, nearest first. Thread ids only. */
export function selectPossiblySame(input: DuplicateGuardInput, policy: DuplicateGuardPolicy = DUPLICATE_GUARD_POLICY): string[] {
  const query = comparisonTerms(input.queryText);
  const ranked = input.topics.map((topic, index) => {
    const terms = comparisonTerms([topic.name ?? '', topic.gist ?? '', ...topic.surfaces].join(' '));
    let shared = 0;
    for (const term of query) if (terms.has(term)) shared += 1;
    const similarity = input.cosineByThread?.get(topic.threadId);
    const cos = typeof similarity === 'number' && Number.isFinite(similarity) ? similarity : null;
    const near = (topic.inThisConversation ? 1 : 0) + (shared > 0 ? 1 : 0) + (topic.foundBy.includes('MEANING') ? 1 : 0)
      + (cos !== null && cos >= policy.cosineNear ? 1 : 0);
    return { threadId: topic.threadId, index, near, shared, cos, lastAliveAt: topic.lastAliveAt ?? '' };
  }).filter((topic) => topic.near > 0);
  ranked.sort((a, b) => b.near - a.near || b.shared - a.shared || (b.cos ?? -2) - (a.cos ?? -2)
    || b.lastAliveAt.localeCompare(a.lastAliveAt) || a.index - b.index);
  const apart = (a: string, b: string): boolean =>
    (input.keptApart ?? []).some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const chosen: string[] = [];
  for (const topic of ranked) {
    if (chosen.length >= policy.candidates) break;
    if (chosen.some((threadId) => apart(threadId, topic.threadId))) continue;
    chosen.push(topic.threadId);
  }
  return chosen;
}

/** The cosine of the item's query vector and each topic vector given (absent or unusable vectors give nothing). */
export function queryCosines(query: readonly number[] | null, vectors: readonly { readonly threadId: string; readonly embedding: readonly number[] | null }[]): Map<string, number> {
  const out = new Map<string, number>();
  if (query === null) return out;
  for (const row of vectors) {
    const value = cosine(query, row.embedding);
    if (value !== null) out.set(row.threadId, value);
  }
  return out;
}
