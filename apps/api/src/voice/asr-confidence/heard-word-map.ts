import { createHash } from 'node:crypto';
import type { RecognizedWord } from '../batch-transcription-jobs.port';
import { isHighImpactWord } from './high-impact-words';

/**
 * INTEL-SEMANTIC-REVIEW-01, ARC 1 WP1.4 (contract PO-8, CA-04; migration 0239) — the HEARING MAP of one heard transcript
 * and the per-unit summary rule. Pure and CPU-only; nothing here is logged or kept.
 *
 * The map is what the provider reported about each recognized word, located in the EXACT text that becomes the turn's
 * content: its code-point span [start, end), its confidence (null when the provider gave none) and whether it is of the
 * S8B-03 CLOSED high-impact classes (high-impact-words.ts: negation, change / time, Memory verbs, numbers / dates, the
 * other language). It carries no word: only numbers, offsets and the SHA-256 of the text it indexes. It is recorded by
 * the transcription path (Voice Note worker, live voice note adoption, the live call's committed spoken turn) and turned
 * into ONE summary per committed unit by the database when the unit is committed (0239).
 *
 * HOW WORDS ARE LOCATED (deterministic):
 *   1. the text is its pieces' trimmed texts joined by ONE space, empty pieces left out - exactly how the Voice Note
 *      worker (classifyVoiceNote: the words) and the call turn engine (the FINAL segments) build the content. A text
 *      built any other way is refused (TEXT_MISMATCH), never approximated;
 *   2. inside its own piece, each recognized word (trimmed; an empty word is no word, as in classifyVoiceNote) is found at
 *      its first occurrence at or after the end of the previous word - so punctuation the provider attached to the
 *      piece's text (the call's FINAL transcript) or spacing never becomes part of a word, and a repeated word is matched
 *      in order. A word that cannot be found is refused (WORD_NOT_LOCATED): a partial map is never recorded;
 *   3. a piece with text but no per-word data (a recognizer that reports none) refuses the whole map (WORDS_UNAVAILABLE);
 *   4. offsets are UNICODE CODE POINTS, the coordinate system of conversation units (0064).
 *
 * THE WORD → UNIT RULE (UNIT_HEARING_V1, the database's cognition_private.summarise_unit_hearing_v1; this is its twin,
 * held to the same fixtures): a word belongs to every unit whose span it overlaps; a word cut by a unit boundary is
 * counted in each unit it touches (a boundary word) and its position is clipped to the unit; a word is DOUBTFUL when its
 * confidence is absent or below T_HIGH (the S8B-03 E11 rule of the uncertain tokens). No word is supplied by inference.
 */
export const UNIT_HEARING_RULE_VERSION = 'UNIT_HEARING_V1';
/** The bounds the database enforces (0239). */
export const MAX_HEARD_WORDS = 10_000;
export const MAX_HEARD_TEXT_CODE_POINTS = 20_000;

export interface HeardWordMap {
  readonly textSha256: string;
  /** Code points of the text the offsets index. */
  readonly textLength: number;
  /** T_HIGH the words were judged against (VOICE_ASR_BAND_HIGH in force). */
  readonly thresholdHigh: number;
  readonly starts: readonly number[];
  readonly ends: readonly number[];
  readonly confidences: readonly (number | null)[];
  readonly highImpact: readonly boolean[];
}

/** One recognized piece of the text: the whole note, or one FINAL segment of a call turn. */
export interface HeardPiece {
  readonly text: string;
  /** The provider's words of this piece; absent when the recognizer reported none. */
  readonly words?: readonly RecognizedWord[];
}

export type HeardWordMapRefusal = 'NO_WORDS' | 'WORDS_UNAVAILABLE' | 'TEXT_MISMATCH' | 'WORD_NOT_LOCATED' | 'TOO_MANY_WORDS' | 'TOO_LONG';

export type HeardWordMapResult =
  | { readonly kind: 'MAP'; readonly map: HeardWordMap }
  | { readonly kind: 'REFUSED'; readonly reason: HeardWordMapRefusal };

/** The per-unit summary (UNIT_HEARING_V1), as the database stores it in cognition_private.unit_hearing_confidences. */
export interface UnitHearingSummary {
  readonly wordCount: number;
  readonly scoredWordCount: number;
  readonly minConfidence: number | null;
  readonly doubtfulCount: number;
  readonly highImpactDoubtfulCount: number;
  readonly boundaryWordCount: number;
  /** Doubtful positions as code-point offsets into the UNIT's own committed text, half-open. */
  readonly doubtfulStarts: readonly number[];
  readonly doubtfulEnds: readonly number[];
  readonly doubtfulConfidences: readonly (number | null)[];
  readonly doubtfulHighImpact: readonly boolean[];
}

const ARABIC_LETTER = /[\u{0621}-\u{064A}\u{0671}-\u{06D3}]/u;
const LATIN_LETTER = /[A-Za-z]/u;

const validConfidence = (value: number | null): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;

/** UTF-16 index → code-point index, for every boundary of `text` (length + 1 entries). */
function codePointIndex(text: string): Int32Array {
  const index = new Int32Array(text.length + 1);
  let cp = 0;
  for (let i = 0; i < text.length; i += 1) {
    index[i] = cp;
    const code = text.charCodeAt(i);
    // A high surrogate followed by a low one is ONE code point: the low half maps to the same index.
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        index[i + 1] = cp;
        i += 1;
      }
    }
    cp += 1;
  }
  index[text.length] = cp;
  return index;
}

/** Builds the hearing map of `text` from its recognized pieces, or says why none can be built (a code, never a word). */
export function buildHeardWordMap(text: string, pieces: readonly HeardPiece[], thresholdHigh: number): HeardWordMapResult {
  const kept = pieces.filter((piece) => piece.text.trim() !== '');
  if (kept.map((piece) => piece.text.trim()).join(' ') !== text) return { kind: 'REFUSED', reason: 'TEXT_MISMATCH' };
  const index = codePointIndex(text);
  const textLength = index[text.length];
  if (textLength > MAX_HEARD_TEXT_CODE_POINTS) return { kind: 'REFUSED', reason: 'TOO_LONG' };

  const located: Array<{ start16: number; end16: number; word: RecognizedWord }> = [];
  let pieceStart16 = 0;
  for (const piece of kept) {
    const trimmed = piece.text.trim();
    const words = piece.words?.filter((word) => word.text.trim() !== '');
    if (!words || words.length === 0) return { kind: 'REFUSED', reason: 'WORDS_UNAVAILABLE' };
    let cursor = 0;
    for (const word of words) {
      const needle = word.text.trim();
      const at = trimmed.indexOf(needle, cursor);
      if (at < 0) return { kind: 'REFUSED', reason: 'WORD_NOT_LOCATED' };
      located.push({ start16: pieceStart16 + at, end16: pieceStart16 + at + needle.length, word });
      cursor = at + needle.length;
    }
    pieceStart16 += trimmed.length + 1;
  }
  if (located.length === 0) return { kind: 'REFUSED', reason: 'NO_WORDS' };
  if (located.length > MAX_HEARD_WORDS) return { kind: 'REFUSED', reason: 'TOO_MANY_WORDS' };

  // K5 needs the language most of the transcript is in, counted as classifyVoiceNote counts it.
  const arabicMajority = located.filter((l) => ARABIC_LETTER.test(l.word.text)).length >= located.filter((l) => LATIN_LETTER.test(l.word.text)).length;
  return {
    kind: 'MAP',
    map: Object.freeze({
      textSha256: createHash('sha256').update(text, 'utf8').digest('hex'),
      textLength,
      thresholdHigh,
      starts: Object.freeze(located.map((l) => index[l.start16])),
      ends: Object.freeze(located.map((l) => index[l.end16])),
      confidences: Object.freeze(located.map((l) => validConfidence(l.word.confidence))),
      highImpact: Object.freeze(located.map((l) => isHighImpactWord(l.word.text, arabicMajority))),
    }),
  };
}

/** The words of a map's own text that fell below its threshold, once each, in order (the twin of 0302's `heard_unsurely_v1`). */
export function wordsHeardUnsurely(text: string, map: HeardWordMap): readonly string[] {
  const points = [...text];
  return [...new Set(map.starts.flatMap((start, index) => {
    const confidence = map.confidences[index];
    return typeof confidence === 'number' && confidence < map.thresholdHigh ? [points.slice(start, map.ends[index]).join('')] : [];
  }))];
}

/** UNIT_HEARING_V1 for one unit span [spanStart, spanEnd) of the map's text - the twin of the database's rule. */
export function summariseUnitHearing(map: HeardWordMap, spanStart: number, spanEnd: number): UnitHearingSummary {
  const doubtfulStarts: number[] = [];
  const doubtfulEnds: number[] = [];
  const doubtfulConfidences: (number | null)[] = [];
  const doubtfulHighImpact: boolean[] = [];
  let wordCount = 0;
  let scoredWordCount = 0;
  let minConfidence: number | null = null;
  let boundaryWordCount = 0;
  let highImpactDoubtfulCount = 0;
  for (let i = 0; i < map.starts.length; i += 1) {
    const start = map.starts[i];
    const end = map.ends[i];
    if (!(start < spanEnd && end > spanStart)) continue;
    wordCount += 1;
    const confidence = map.confidences[i];
    if (confidence !== null) {
      scoredWordCount += 1;
      minConfidence = minConfidence === null ? confidence : Math.min(minConfidence, confidence);
    }
    if (start < spanStart || end > spanEnd) boundaryWordCount += 1;
    if (confidence === null || confidence < map.thresholdHigh) {
      doubtfulStarts.push(Math.max(start, spanStart) - spanStart);
      doubtfulEnds.push(Math.min(end, spanEnd) - spanStart);
      doubtfulConfidences.push(confidence);
      doubtfulHighImpact.push(map.highImpact[i]);
      if (map.highImpact[i]) highImpactDoubtfulCount += 1;
    }
  }
  return {
    wordCount, scoredWordCount, minConfidence, doubtfulCount: doubtfulStarts.length, highImpactDoubtfulCount, boundaryWordCount,
    doubtfulStarts, doubtfulEnds, doubtfulConfidences, doubtfulHighImpact,
  };
}
