// ISR-01 Stage 2 (WP2.4, CA-06) - locating a span of committed text from the words a model quoted.
//
// CA-06: "Exact references remain the way evidence is pointed at; they cease to be the way meaning is expressed. Spans may
// be located with Arabic spelling normalisation; what is stored is the committed text at the located span."
//
// So this file only LOCATES. The model's spelling of a quote is never stored: the anchor returned is the committed text at
// the located span, with the 1-based occurrence the frozen exact mapper (`mapFocusAnchor`, cu-anchor-mapper) expects, so
// the existing chain maps it to exactly the same span and the database proves it as it always has.
//
// Normalisation only - no edit distance, no stemming, no synonym, no embedding. The rules are those of
// `memory/arabic-text.ts normalizeArabicComparison` (NFKC; tatweel and harakat removed; alef forms, alef maqsura and ta
// marbuta folded; Arabic-Indic digits; ASCII case; whitespace runs), applied per character so that every normalised
// character keeps the exact range of the ORIGINAL text it came from, plus: the hamza carriers ؤ / ئ and alef wasla folded,
// invisible format characters ignored, and punctuation or spaces around the quote ignored. A quote that is not in the unit
// under these rules has no location (null): the caller then cites the unit as a whole, never an invented span.
//
// Coordinates are Unicode CODE POINTS, 0-based, half-open, exactly as `cu-anchor-mapper` defines them. Pure, no I/O.

import { toCodePoints } from '../conversation-unit/cu-anchor-mapper';
import { MAX_SOURCE_EXCERPT_CHARS } from '../conversation-unit/conversation-unit.types';
import type { ExtractiveAnchor } from '../conversational-focus/conversational-focus.types';

export interface LocatedSpan {
  /** Code points, 0-based, half-open, in the ORIGINAL committed text. */
  readonly start: number;
  readonly end: number;
  /** The committed text at the span and its 1-based occurrence: what `mapFocusAnchor` maps to exactly `[start, end)`. */
  readonly anchor: ExtractiveAnchor;
  readonly how: 'EXACT' | 'NORMALISED';
}

/** One normalised character and the exact original range (code points) it stands for. */
interface Folded {
  readonly ch: string;
  readonly start: number;
  end: number;
}

const COMBINING = /^\p{M}$/u;
// Removed: tatweel, the harakat block and superscript alef (arabic-text.ts MARKS), and invisible format characters
// (ZWNJ / ZWJ / direction marks / BOM) that keyboards and transcribers insert.
const REMOVED = /^[\u{0640}\u{064B}-\u{065F}\u{0670}\p{Cf}]$/u;
const WHITE_SPACE = /^\s$/u;
const EDGE = /^[\s\p{P}\p{S}]$/u;
const FOLDS: Readonly<Record<string, string>> = Object.freeze({
  '\u{0622}': '\u{0627}', '\u{0623}': '\u{0627}', '\u{0625}': '\u{0627}', '\u{0671}': '\u{0627}', // آ أ إ ٱ -> ا
  '\u{0624}': '\u{0648}', // ؤ -> و
  '\u{0626}': '\u{064A}', // ئ -> ي
  '\u{0649}': '\u{064A}', // ى -> ي
  '\u{0629}': '\u{0647}', // ة -> ه
});

function foldCharacter(ch: string): string {
  const folded = FOLDS[ch];
  if (folded !== undefined) return folded;
  const point = ch.codePointAt(0) as number;
  if (point >= 0x0660 && point <= 0x0669) return String(point - 0x0660);
  if (point >= 0x41 && point <= 0x5a) return ch.toLowerCase();
  return ch;
}

/**
 * The normalised form of `text`, one entry per kept character, each carrying the original range it covers. A removed
 * character (a haraka, a tatweel) and the rest of a whitespace run extend the range of the entry before them, so a located
 * span never cuts a word away from its own diacritics.
 */
function fold(text: string): Folded[] {
  const source = toCodePoints(text);
  const out: Folded[] = [];
  let index = 0;
  while (index < source.length) {
    // A base character with its combining marks is normalised together (NFKC composes across them).
    let next = index + 1;
    while (next < source.length && COMBINING.test(source[next])) next += 1;
    const cluster = toCodePoints(source.slice(index, next).join('').normalize('NFKC'));
    for (const raw of cluster) {
      const last = out[out.length - 1];
      if (REMOVED.test(raw)) {
        if (last !== undefined) last.end = next;
        continue;
      }
      if (WHITE_SPACE.test(raw)) {
        if (last !== undefined && last.ch === ' ') last.end = next;
        else out.push({ ch: ' ', start: index, end: next });
        continue;
      }
      out.push({ ch: foldCharacter(raw), start: index, end: next });
    }
    index = next;
  }
  return out;
}

/** The first index at which `needle` occurs in `haystack`, or -1. */
function indexOfSequence(haystack: readonly string[], needle: readonly string[], from = 0): number {
  if (needle.length === 0 || needle.length > haystack.length) return -1;
  const last = haystack.length - needle.length;
  for (let start = from; start <= last; start += 1) {
    let matched = true;
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[start + offset] !== needle[offset]) {
        matched = false;
        break;
      }
    }
    if (matched) return start;
  }
  return -1;
}

/** The anchor of the exact region `[start, end)`: its committed text and which repetition of that text it is. */
function anchorAt(source: readonly string[], start: number, end: number): ExtractiveAnchor {
  const needle = source.slice(start, end);
  let occurrence = 0;
  for (let at = indexOfSequence(source, needle); at >= 0 && at <= start; at = indexOfSequence(source, needle, at + 1)) occurrence += 1;
  return { text: needle.join(''), occurrence };
}

/**
 * Locates `quote` inside `committedText`. EXACT: the first exact occurrence of the trimmed quote. NORMALISED: otherwise
 * the first occurrence under spelling normalisation, mapped back to the exact original range. `null` when the quote is
 * empty, is not in the text, or the located region exceeds the frozen excerpt bound of the exact mapper.
 */
export function locateCommittedSpan(committedText: string, quote: string): LocatedSpan | null {
  if (typeof committedText !== 'string' || typeof quote !== 'string') return null;
  const source = toCodePoints(committedText);
  const trimmed = toCodePoints(quote.trim());
  if (source.length === 0 || trimmed.length === 0) return null;

  const located = (start: number, end: number, how: LocatedSpan['how']): LocatedSpan | null =>
    end - start > MAX_SOURCE_EXCERPT_CHARS ? null : { start, end, anchor: anchorAt(source, start, end), how };

  const exact = indexOfSequence(source, trimmed);
  if (exact >= 0) return located(exact, exact + trimmed.length, 'EXACT');

  const haystack = fold(committedText);
  let needle = fold(quote);
  // Punctuation and spaces AROUND the quote are the model's framing, not part of what it points at.
  while (needle.length > 0 && EDGE.test(needle[0].ch)) needle = needle.slice(1);
  while (needle.length > 0 && EDGE.test(needle[needle.length - 1].ch)) needle = needle.slice(0, -1);
  if (needle.length === 0) return null;
  const at = indexOfSequence(haystack.map((entry) => entry.ch), needle.map((entry) => entry.ch));
  if (at < 0) return null;
  return located(haystack[at].start, haystack[at + needle.length - 1].end, 'NORMALISED');
}

/**
 * The anchor that cites a unit as a whole (CA-06: "A reference may be a whole unit when the support is the unit's
 * meaning" - an implicit subject that is never named). A unit longer than the exact mapper's excerpt bound is cited by its
 * leading excerpt of that bound: the frozen mapper accepts nothing longer, and the citation still starts the unit.
 */
export function wholeUnitAnchor(committedText: string): ExtractiveAnchor {
  const source = toCodePoints(committedText);
  if (source.length <= MAX_SOURCE_EXCERPT_CHARS) return { text: committedText, occurrence: 1 };
  return { text: source.slice(0, MAX_SOURCE_EXCERPT_CHARS).join(''), occurrence: 1 };
}
