// ANDEEL R3 WP4-B (QAN-BL-ECON-02, contract section 3.3) - what of a long conversation ONE reading is shown.
//
// Read used to send the whole conversation again after every exchange. Here the request has a size of its own, however long the
// conversation is. Nothing is summarised and nothing is removed: the server still holds the whole conversation and checks every
// answer against it. A conversation shorter than the near part is shown whole.
//
//   near       the latest part in its full words. It begins at a turn of the person, and its beginning moves in STEPS, so that most
//              requests repeat the one before them from their first word and the provider can reuse it.
//   unsettled  earlier units that are still open, however old: not understood, or of a strand that is not a topic yet.
//   recalled   earlier units the words being read may be returning to: what the search found, in their own words. It only finds.
//
// Pure: the same conversation and the same words always give the same answer.
import { estimateInputTokens } from '../model-router/input-token-estimate';
import { memoryRetrievalTerms } from '../memory/memory-retrieval-terms';

export interface ReadingScopeLimits {
  /** The near part is never shorter than this, nor longer than this and one step (estimated tokens). */
  readonly nearTokens: number;
  readonly stepTokens: number;
  readonly unsettledTokens: number;
  readonly recalledTokens: number;
  /** Open matters of earlier conversations and of this one. */
  readonly openMatterTokens: number;
}
export const READING_SCOPE: ReadingScopeLimits = Object.freeze({ nearTokens: 5000, stepTokens: 2000, unsettledTokens: 1500, recalledTokens: 1500, openMatterTokens: 1500 });

export interface ScopedUnit {
  readonly cuId: string;
  readonly speaker: 'USER' | 'ASSISTANT';
  readonly text: string;
  /** The strand it attended, and whether that strand is a topic. */
  readonly strandRef: string | null;
  readonly settled: boolean;
}
export interface ReadingScope {
  /** Index of the first unit of the near part. */
  readonly nearFrom: number;
  /** Indexes, in the conversation's order. */
  readonly unsettled: readonly number[];
  readonly recalled: readonly number[];
  /** Unsettled units the request has no room for: said, never silently left out. */
  readonly unsettledLeftOut: number;
}

/** What a unit costs in the request: its words and its row. */
const ROW_TOKENS = 40;
export const unitTokens = (text: string): number => estimateInputTokens(text) + ROW_TOKENS;

/**
 * @param found unit ids something the search found rests on (a topic, a remembered fact), nearest first
 * @param words what the search looks for in the conversation's own words
 */
export function readingScope(units: readonly ScopedUnit[], found: readonly string[], words: string, limits: ReadingScopeLimits = READING_SCOPE): ReadingScope {
  const cost = units.map((unit) => unitTokens(unit.text));
  const total = cost.reduce((sum, tokens) => sum + tokens, 0);
  // Everything before the last whole step that leaves the near part its length. The beginning of a conversation never changes, so
  // neither does where a step falls.
  const passed = Math.floor(Math.max(0, total - limits.nearTokens) / limits.stepTokens) * limits.stepTokens;
  let nearFrom = 0;
  for (let before = 0; nearFrom < units.length && before < passed; nearFrom += 1) before += cost[nearFrom];
  // From the person's own turn on. One message longer than the near part still stands whole, with the exchange it belongs to.
  while (nearFrom > 0 && (nearFrom >= units.length || units[nearFrom].speaker !== 'USER' || units[nearFrom - 1].speaker === 'USER')) nearFrom -= 1;
  if (nearFrom === 0) return { nearFrom, unsettled: [], recalled: [], unsettledLeftOut: 0 };

  const older = units.slice(0, nearFrom);
  const take = (order: readonly number[], room: number, taken: ReadonlySet<number>): number[] => {
    const kept: number[] = [];
    let left = room;
    for (const index of order) {
      if (taken.has(index) || kept.includes(index) || cost[index] > left) continue;
      kept.push(index);
      left -= cost[index];
    }
    return kept;
  };
  const ranked = rankByWords(older, words);
  const placeOf = new Map(older.map((unit, index) => [unit.cuId, index]));
  const byFound = found.flatMap((cuId) => { const index = placeOf.get(cuId); return index === undefined ? [] : [index]; });
  // What both ways found goes first, then one of each in turn: neither can crowd the other out.
  const both = ranked.filter((index) => byFound.includes(index));
  const turns = Array.from({ length: Math.max(ranked.length, byFound.length) }, (_, place) => [ranked[place], byFound[place]]).flat().filter((index) => index !== undefined);
  const recalled = take([...both, ...turns], limits.recalledTokens, new Set());

  // The open strands these words touch first, then the latest.
  const open = older.flatMap((unit, index) => (unit.settled ? [] : [index]));
  const touched = new Set([...recalled, ...ranked.slice(0, 20)].map((index) => older[index].strandRef).filter((ref) => ref !== null));
  const order = [...open].reverse().sort((a, b) => Number(touched.has(older[b].strandRef ?? '')) - Number(touched.has(older[a].strandRef ?? '')));
  const unsettled = take(order, limits.unsettledTokens, new Set(recalled));
  const inOrder = (list: readonly number[]): number[] => [...list].sort((a, b) => a - b);
  return { nearFrom, unsettled: inOrder(unsettled), recalled: inOrder(recalled), unsettledLeftOut: open.filter((index) => !unsettled.includes(index) && !recalled.includes(index)).length };
}

/** The units that share words with what is looked for, best first: a word weighs more the fewer units have it. */
function rankByWords(units: readonly ScopedUnit[], words: string): number[] {
  const asked = new Set(memoryRetrievalTerms(words).map((term) => term.toLowerCase()));
  if (asked.size === 0) return [];
  const shared = units.map((unit) => [...new Set(memoryRetrievalTerms(unit.text).map((term) => term.toLowerCase()))].filter((term) => asked.has(term)));
  const held = new Map<string, number>();
  for (const terms of shared) for (const term of terms) held.set(term, (held.get(term) ?? 0) + 1);
  const weight = shared.map((terms) => terms.reduce((sum, term) => sum + Math.log(1 + units.length / (held.get(term) as number)), 0));
  return units.map((_, index) => index).filter((index) => shared[index].length > 0).sort((a, b) => weight[b] - weight[a] || b - a);
}
