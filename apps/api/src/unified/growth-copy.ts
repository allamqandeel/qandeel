/**
 * ISR-01 ARC 2, Stage 7, the refinement (0314) — every word of it a model would read, in one place, and NOT IN USE.
 *
 * The Product Owner's authorization of 2026-12-26 (section 9): no new or revised instruction wording is applied before its exact text is approved.
 * While `inUse` is false no request holds a word of this, and nothing it speaks of is sent either. On approval the texts take
 * their places and this file goes. Only a test and the free checks set it, in their own process.
 */
export const growth: { inUse: boolean } = { inUse: false };

/** The notes in the brackets of a line (Reply). */
export const GROWTH_NOTES = Object.freeze({
  OVER: 'this part of their life is over',
  WEAK: 'you hold it only weakly',
  MIXED: 'there is something for it and something against it',
  PASSED: 'its time has passed; nothing later is recorded',
});

type Change = readonly [from: string, to: string];
/** What the notes mean (Reply): one sentence takes the place of one, none is added. */
export const GROWTH_REPLY: readonly Change[] = Object.freeze([
  ['"time passed" means the expected time has gone by, and how it turned out is not known.',
    '"its time has passed" says only that: whether anything came of it is not recorded, and there may be nothing to know.'],
] as const);
/** What Reflect is asked, sentence for sentence. */
export const GROWTH_REFLECT: readonly Change[] = Object.freeze([
  ['readings: an understanding that the facts, new and known, now add up to and that no reading already holds:',
    'readings: an understanding that the facts, new and known, and what you already understood now add up to and that no reading already holds:'],
  ['Saying again what one fact states is not a reading, and rewording a known one is not a new one.',
    'Saying again what one fact states is not a reading, and rewording a known one is not a new one. grewFrom: the R# it grew from, otherwise empty. Naming one changes nothing about it: both can hold, and how the earlier one stands is said in readingMoves.'],
  ['closed is true when that part of their life is over.',
    'closed is true when that part of their life is over. over marks one you closed before; it is here because this stretch touches it, and speaking of it does not by itself open it again: closed says how you see it now.'],
  ['passed means the expected time has gone by, and how it turned out is not known.',
    'passed means only that the expected time has gone by and nothing later is recorded; there may be nothing to know.'],
  ['One with described false needs its words again: give them.', 'One with described false, or without a name, needs its words again: give them.'],
] as const);

/** What a message ANDEEL begins with is asked. */
export const GROWTH_INITIATIVE: readonly Change[] = Object.freeze([
  ['passed there means the expected time has gone by, and how it turned out is not known.',
    'passed there means only that the expected time has gone by and nothing later is recorded; there may be nothing to know.'],
] as const);

/** Exactly one place for each, or the text is not the one these changes were written for. */
export function withChanges(text: string, changes: readonly Change[]): string {
  return changes.reduce((now, [from, to]) => {
    if (now.split(from).length !== 2) throw new Error(`growth copy: not one place for "${from.slice(0, 60)}"`);
    return now.replace(from, () => to);
  }, text);
}
