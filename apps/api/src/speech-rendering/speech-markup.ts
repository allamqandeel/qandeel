import { stripDiacritics, arabicWords, SENTENCE_END } from './arabic-text';
import {
  isLanguageTag, MAX_PERFORMANCE_DIRECTIONS, normalizeDirection, plainPerformance, type PerformanceDirection, type SpeechPerformance,
} from './speech-performance';

/**
 * S8B-04 (CP1, contract v1.2 §7.4 as narrowed by the Product Owner's CP1 brief, item C) — the speech channel of a
 * voice-note reply, separated from the words the person sees.
 *
 * The model writes two kinds of marker into its own reply: the performance direction `[[speech:LANGUAGE | DIRECTION]]`
 * first and, where its delivery changes, `[[speech:DIRECTION]]` before a later sentence (RECOVERY-01 Task 8, TM-04; it
 * supersedes the S8B-04 delivery line `[[speech:STYLE]]` with its six fixed values), and, when the hint policy asks for
 * them (TM-03), `[[say:WORD]]` after a sentence. This module is the ONE parser (`stripSpeechMarkup`). It is called for
 * spoken replies only (a voice note's, a live call's); a typed turn's reply never passes through it.
 *
 * The rule (Product Owner, CP1 brief C):
 *   1. Only a marker that is PROVEN to be one is removed: one of the two exact openers (`[[say:` / `[[speech:`, case
 *      sensitive), content in its own format (§7.4: a hint is 1–60 characters with no space, line break or bracket; a
 *      direction is 1–140 characters with no line break or bracket) and its own closing `]]`. Both delimiters bound it, so removing it can never
 *      take a word of the reply with it. Any other `[[` (a `[[wiki]]`, a `[[ say:`, a `[[Say:`) and any lone `]]` are
 *      the reply's own text and are never touched. An opener whose content is not in its format is not separated.
 *   2. A removal never merges two words: a marker with a letter or digit on both sides cannot be separated with certainty.
 *   3. Whatever cannot be separated with certainty fails CLOSED: an opener left without its closing (except the one
 *      certain case below), or a marker inside a word, makes the whole reply MALFORMED. The caller then withholds the
 *      reply exactly like any other withheld model output — nothing is stored, nothing is shown, no extra model call is
 *      made and no substitute wording is invented (the approved generation-failure path).
 *   4. The one unclosed case removed with certainty: an opener at the very END of the reply followed only by a valid
 *      hint token (Arabic letters and diacritics, at least one diacritic, its letters a word of the last sentence) — the
 *      stream ended inside the marker. It yields no hint.
 *
 * What a removal takes: the marker, plus ONE horizontal space before it; a marker alone on its line takes the line and
 * its line break. A direction applies from where it stands (see `performanceParts`); the reply's LANGUAGE is read only
 * from a direction written before any visible word. A direction that is not usable (empty, too long, a forbidden
 * character) is removed and simply not applied; after MAX_PERFORMANCE_DIRECTIONS, further directions are removed and
 * ignored. What a direction says is never read, classified or rewritten here.
 *
 * `assertNoSpeechMarkup` is the tripwire before a turn is finalized: the parser removes every opener itself, so an opener
 * found there is a defect of the parser, and the turn fails (counted, never with the text).
 */

const OPENERS = ['[[say:', '[[speech:'] as const;
const CLOSED_MARKER = /\[\[(?:say:([^\s[\]]{1,60})|speech:([^[\]\r\n]{1,140}))\]\]/gu;
const CLOSED_MARKER_AT = /^\[\[(?:say:[^\s[\]]{1,60}|speech:[^[\]\r\n]{1,140})\]\]/u;
const DELIVERY_LINE = /^\[\[speech:([^[\]\r\n]{1,140})\]\]([ \t]*\r?\n|[ \t]+|$)/u;
/** A direction's optional leading language tag: `ar-EG | warm, unhurried`. */
const TAGGED_DIRECTION = /^\s*([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2})\s*\|(.*)$/su;
const ANY_OPENER = /\[\[(?:say|speech):/u;
const TAIL_TOKEN = /^\[\[say:([ء-يً-ْٰ|]{1,60})[ \t]*$/u;
const WORD_CHAR = /[\p{L}\p{N}ً-ْٰ]/u;

/** The longest a marker can be held while a stream decides it (§7.4 streaming; the longest closed marker is 152). */
export const SPEECH_MARKUP_HOLD_LIMIT = 160;

export interface SpeechHintCandidate {
  /** The marker's content exactly as written (validated later against its sentence; see speech-hints.ts). */
  readonly word: string;
  /** The offset in the visible text where the marker stood: its hint belongs to the sentence ending there. */
  readonly at: number;
}

export interface SpeechMarkupCounts {
  readonly markers: number;
  readonly deliveryLine: boolean;
  /** Directions applied, and those removed without being applied (not usable, or beyond the bound). */
  readonly directions: number;
  readonly ignoredDirections: number;
  readonly languageDeclared: boolean;
  readonly truncatedTail: number;
}

export type SpeechMarkupMalformed = 'UNCLOSED_MARKER' | 'MARKER_INSIDE_WORD';

export type SpeechMarkupResult =
  | {
    readonly kind: 'OK';
    /** The words the person sees and the conversation stores. */
    readonly text: string;
    /** The brain's performance: its language, its directions (offsets in `text`) and the turn's Safety constraint. */
    readonly performance: SpeechPerformance;
    readonly hints: readonly SpeechHintCandidate[];
    readonly counts: SpeechMarkupCounts;
  }
  | { readonly kind: 'MALFORMED'; readonly reason: SpeechMarkupMalformed };

export interface StripSpeechMarkupOptions {
  /** The turn's Safety disposition is GUIDED: the performance carries the fixed Safety line (`sensitive`). */
  readonly safetyGuided: boolean;
  /** The whole reply is present (the end-of-reply rule applies). A stream passes false for its safe prefixes. */
  readonly final?: boolean;
}

const isWordChar = (ch: string | undefined): boolean => ch !== undefined && WORD_CHAR.test(ch);

/** The sentence that ends at `at` in `text` (the hint channel is sentence-scoped). */
export function sentenceBefore(text: string, at: number): string {
  let end = at;
  while (end > 0 && /[\s.!?؟…]/u.test(text[end - 1])) end -= 1;
  let start = end;
  while (start > 0 && !SENTENCE_END.test(text[start - 1])) start -= 1;
  return text.slice(start, end);
}

/** A hint token: Arabic letters and diacritics only, a diacritic in each part, each part's letters a word of `sentence`. */
export function isValidHintToken(token: string, sentence: string): boolean {
  const parts = token.split('|');
  if (parts.length > 2) return false;
  const words = new Set(arabicWords(sentence).map((w) => stripDiacritics(w.text)));
  return parts.every((part) => /^[ء-يً-ْٰ]{1,30}$/u.test(part)
    && /[ً-ْٰ]/u.test(part) && words.has(stripDiacritics(part)));
}

/** Separates the speech channel from the visible reply. Pure; never throws. */
export function stripSpeechMarkup(raw: string, options: StripSpeechMarkupOptions): SpeechMarkupResult {
  const final = options.final ?? true;
  let source = raw;
  let deliveryLine = false;
  let language: string | null = null;
  const directions: PerformanceDirection[] = [];
  let ignoredDirections = 0;
  // One direction marker's content at `at` in the visible text; `opening` when no visible word precedes it.
  const direction = (content: string, at: number, opening: boolean): void => {
    const tagged = TAGGED_DIRECTION.exec(content);
    const tag = tagged ? canonicalTag(tagged[1]) : null;
    if (opening && language === null && tag !== null && isLanguageTag(tag)) language = tag;
    const text = normalizeDirection(tagged ? tagged[2] : content);
    if (text === null || directions.length >= MAX_PERFORMANCE_DIRECTIONS) ignoredDirections += 1;
    else if (directions.length > 0 && directions[directions.length - 1]!.at === at) directions[directions.length - 1] = { at, text };
    else directions.push({ at, text });
  };

  const line = DELIVERY_LINE.exec(source);
  if (line) {
    deliveryLine = true;
    direction(line[1], 0, true);
    source = source.slice(line[0].length);
  }

  let out = '';
  let cursor = 0;
  const hints: SpeechHintCandidate[] = [];
  let markers = deliveryLine ? 1 : 0;
  for (const match of source.matchAll(CLOSED_MARKER)) {
    const start = match.index;
    const end = start + match[0].length;
    // Rule 2: a marker with a word character on both sides cannot be separated with certainty.
    if (isWordChar(start > 0 ? source[start - 1] : undefined) && isWordChar(source[end])) return { kind: 'MALFORMED', reason: 'MARKER_INSIDE_WORD' };
    let gap = source.slice(cursor, start);
    let next = end;
    const lineStart = /(^|\n)[ \t]*$/u.exec(out + gap);
    const restOfLine = /^[ \t]*(\r?\n|$)/u.exec(source.slice(end));
    if (lineStart && restOfLine) {
      // The marker is alone on its line: the line goes with its line break.
      gap = gap.replace(/[ \t]*$/u, '');
      if (restOfLine[1] !== '') next = end + restOfLine[0].length;
      else {
        next = end + restOfLine[0].length;
        gap = gap.replace(/\r?\n$/u, '');
        if (gap === '' && /\r?\n$/u.test(out)) out = out.replace(/\r?\n$/u, '');
      }
    } else if (/[ \t]$/u.test(gap)) {
      gap = gap.slice(0, -1);
    } else if (gap === '' && /[ \t]$/u.test(out)) {
      out = out.slice(0, -1);
    }
    out += gap;
    markers += 1;
    if (match[1] !== undefined) hints.push({ word: match[1], at: out.length });
    else direction(match[2], out.length, out.trim() === '');
    cursor = next;
  }
  out += source.slice(cursor);

  let truncatedTail = 0;
  const leftover = out.search(ANY_OPENER);
  if (leftover >= 0) {
    const tail = TAIL_TOKEN.exec(out.slice(leftover));
    const lastOpener = Math.max(...OPENERS.map((o) => out.lastIndexOf(o)));
    if (!final || !tail || lastOpener !== leftover || !isValidHintToken(tail[1], sentenceBefore(out, leftover))) {
      return { kind: 'MALFORMED', reason: 'UNCLOSED_MARKER' };
    }
    out = out.slice(0, leftover).replace(/[ \t]$/u, '');
    truncatedTail = 1;
    markers += 1;
  }

  return {
    kind: 'OK',
    text: out,
    performance: { language, directions, sensitive: options.safetyGuided },
    hints,
    counts: { markers, deliveryLine, directions: directions.length, ignoredDirections, languageDeclared: language !== null, truncatedTail },
  };
}

/** Thrown by the tripwire. It carries no text. */
export class SpeechMarkupLeakError extends Error {
  constructor() {
    super('SPEECH_MARKUP_LEAK');
    this.name = 'SpeechMarkupLeakError';
  }
}

/** The tripwire before finalization (§7.4): removes nothing; an opener here is a parser defect. */
export function assertNoSpeechMarkup(text: string): void {
  if (ANY_OPENER.test(text)) throw new SpeechMarkupLeakError();
}

/**
 * The same parser over a stream (§7.4 streaming, for S8B-05 and any progressive display): `push` returns only visible text
 * that no later chunk can change; a possible marker is held until it is decided, at most SPEECH_MARKUP_HOLD_LIMIT
 * characters (`overHold` reports a longer hold). `end()` is exactly `stripSpeechMarkup` of the whole reply (P-f), and when
 * it is OK every pushed piece is a prefix of its text; when it is MALFORMED the caller discards what it showed.
 */
export class SpeechMarkupStream {
  private acc = '';
  private emitted = 0;
  private decided: { readonly performance: SpeechPerformance; readonly hints: readonly SpeechHintCandidate[] } | null = null;
  overHold = false;

  constructor(private readonly options: { readonly safetyGuided: boolean }) {}

  /**
   * S8B-04 (CP2), RECOVERY-01 Task 8: the performance and hint candidates of the decided prefix (the same parser's reading
   * of the text pushed so far), so a piece spoken before the reply is complete carries the directions and hints its
   * sentences already have. A direction precedes the sentence it governs, so it is decided before that sentence leaves.
   */
  get prefix(): { readonly performance: SpeechPerformance; readonly hints: readonly SpeechHintCandidate[] } {
    return this.decided ?? { performance: plainPerformance(this.options.safetyGuided), hints: [] };
  }

  push(chunk: string): string {
    this.acc += chunk;
    const cut = safeCut(this.acc);
    if (this.acc.length - cut > SPEECH_MARKUP_HOLD_LIMIT && ANY_OPENER.test(this.acc.slice(cut))) this.overHold = true;
    const prefix = stripSpeechMarkup(this.acc.slice(0, cut), { ...this.options, final: false });
    if (prefix.kind === 'OK') this.decided = { performance: prefix.performance, hints: prefix.hints };
    if (prefix.kind !== 'OK' || prefix.text.length <= this.emitted) return '';
    const piece = prefix.text.slice(this.emitted);
    this.emitted = prefix.text.length;
    return piece;
  }

  end(): SpeechMarkupResult {
    return stripSpeechMarkup(this.acc, { ...this.options, final: true });
  }
}

/** A language tag in its usual case: `ar-eg` → `ar-EG`, `EN` → `en`. */
function canonicalTag(tag: string): string {
  return tag.split('-').map((part, i) => (i === 0 ? part.toLowerCase() : part.length === 2 ? part.toUpperCase() : part)).join('-');
}

/** The longest prefix of `acc` whose stripped text no later input can change. */
function safeCut(acc: string): number {
  let cut = acc.length;
  for (let j = acc.indexOf('['); j >= 0 && j < cut; j = acc.indexOf('[', j + 1)) {
    const rest = acc.slice(j);
    const partial = OPENERS.some((o) => rest.length < o.length && o.startsWith(rest));
    let unresolved = partial;
    if (!partial && OPENERS.some((o) => rest.startsWith(o))) {
      const closed = CLOSED_MARKER_AT.exec(rest);
      // A closed marker is decided once the character after it is known (the line and in-word rules read it).
      unresolved = closed ? j + closed[0].length >= acc.length : true;
    }
    if (unresolved) {
      cut = j;
      break;
    }
  }
  while (cut > 0 && /[ \t]/u.test(acc[cut - 1])) cut -= 1;
  if (cut > 0 && acc[cut - 1] === '\n') cut -= 1;
  if (cut > 0 && acc[cut - 1] === '\r') cut -= 1;
  while (cut > 0 && /\s/u.test(acc[cut - 1])) cut -= 1;
  return cut;
}
