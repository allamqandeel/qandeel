import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RecognizedWord } from '../batch-transcription-jobs.port';
import { classifyVoiceNote } from './asr-confidence';
import {
  buildHeardWordMap, MAX_HEARD_TEXT_CODE_POINTS, summariseUnitHearing, type HeardPiece, type HeardWordMap, type UnitHearingSummary,
} from './heard-word-map';

/**
 * ISR-01 WP1.4 — the hearing map and the word → unit rule (UNIT_HEARING_V1). The conformance fixtures are the SAME file
 * verify-migration-0239.mjs records through the database: the TypeScript twin and the database must give the same summary.
 * Synthetic text only.
 */
interface FixtureCase {
  name: string;
  thresholdHigh: number;
  text: string;
  pieces: HeardPiece[];
  map: HeardWordMap;
  units: { start: number; end: number; committedText: string; summary: UnitHearingSummary }[];
}
const FIXTURES = JSON.parse(readFileSync(join(__dirname, 'unit-hearing.fixtures.json'), 'utf8')) as { rule: string; cases: FixtureCase[] };

const words = (...pairs: Array<[string, number | null]>): RecognizedWord[] =>
  pairs.map(([text, confidence], i) => ({ text, confidence, startMs: i * 300, endMs: i * 300 + 250 }));
const mapOf = (text: string, pieces: HeardPiece[], threshold = 0.85): HeardWordMap => {
  const r = buildHeardWordMap(text, pieces, threshold);
  if (r.kind !== 'MAP') throw new Error(`refused: ${r.reason}`);
  return r.map;
};
const slice = (text: string, start: number, end: number) => Array.from(text).slice(start, end).join('');

describe('UNIT_HEARING_V1 conformance fixtures (shared with verify-migration-0239)', () => {
  it('is the rule this module implements, with at least ten cases', () => {
    expect(FIXTURES.rule).toBe('UNIT_HEARING_V1');
    expect(FIXTURES.cases.length).toBeGreaterThanOrEqual(10);
  });

  for (const c of FIXTURES.cases) {
    describe(c.name, () => {
      it('builds the recorded map exactly (offsets in code points, digest of the text)', () => {
        const map = mapOf(c.text, c.pieces, c.thresholdHigh);
        expect(map).toEqual(c.map);
        expect(map.textSha256).toBe(createHash('sha256').update(c.text, 'utf8').digest('hex'));
        expect(map.textLength).toBe(Array.from(c.text).length);
      });

      it('locates every word at a span whose text is the word itself', () => {
        const heard = c.pieces.flatMap((p) => (p.words ?? []).map((w) => w.text.trim()).filter((t) => t !== ''));
        expect(c.map.starts.map((s, i) => slice(c.text, s, c.map.ends[i]))).toEqual(heard);
      });

      it('summarises each unit as the fixture records', () => {
        for (const u of c.units) {
          expect(slice(c.text, u.start, u.end)).toBe(u.committedText);
          expect(summariseUnitHearing(c.map, u.start, u.end)).toEqual(u.summary);
        }
      });

      it('never loses a doubtful word across the units (a cut word may count in two)', () => {
        const doubtful = c.map.confidences.filter((x) => x === null || x < c.thresholdHigh).length;
        const counted = c.units.reduce((n, u) => n + u.summary.doubtfulCount, 0);
        expect(counted).toBeGreaterThanOrEqual(doubtful);
      });
    });
  }
});

describe('buildHeardWordMap', () => {
  it('a Voice Note: the text classifyVoiceNote builds is the text the map indexes', () => {
    const heard = words(['  أنا ', 0.98], ['', 0.1], ['مش', 0.5], ['رايح', 0.9]);
    const classified = classifyVoiceNote(heard);
    if (classified.kind !== 'TRANSCRIBED') throw new Error('expected a transcript');
    const map = mapOf(classified.text, [{ text: classified.text, words: heard }]);
    expect(classified.text).toBe('أنا مش رايح');
    expect(map.starts).toEqual([0, 4, 7]);
    expect(map.ends).toEqual([3, 6, 11]);
    expect(map.confidences).toEqual([0.98, 0.5, 0.9]);
    expect(map.highImpact).toEqual([false, true, false]);
  });

  it('the band and the uncertain tokens are untouched by the map (same inputs, same classification)', () => {
    const heard = words(['أنا', 0.98], ['مش', 0.5], ['رايح', 0.9]);
    const before = classifyVoiceNote(heard);
    mapOf('أنا مش رايح', [{ text: 'أنا مش رايح', words: heard }]);
    expect(classifyVoiceNote(heard)).toEqual(before);
  });

  it('a call turn: FINAL texts trimmed and joined by one space, punctuation never part of a word', () => {
    const pieces: HeardPiece[] = [
      { text: ' تمام، ', words: words(['تمام', 0.9]) },
      { text: '', words: [] },
      { text: 'هكلمك بكرة!', words: words(['هكلمك', 0.7], ['بكرة', 0.99]) },
    ];
    const map = mapOf('تمام، هكلمك بكرة!', pieces);
    expect(map.starts).toEqual([0, 6, 12]);
    expect(map.ends).toEqual([4, 11, 16]);
  });

  it('a repeated word is matched in order, never twice at the same place', () => {
    const map = mapOf('لا لا لا', [{ text: 'لا لا لا', words: words(['لا', 0.9], ['لا', 0.2], ['لا', 0.95]) }]);
    expect(map.starts).toEqual([0, 3, 6]);
  });

  it('a word inside a longer word of the same piece is found at its own place (left to right)', () => {
    const map = mapOf('الشغل شغل', [{ text: 'الشغل شغل', words: words(['الشغل', 0.9], ['شغل', 0.3]) }]);
    expect(map.starts).toEqual([0, 6]);
    expect(map.ends).toEqual([5, 9]);
  });

  it('a confidence outside [0, 1] or not a number is kept as absent (null), never invented', () => {
    const map = mapOf('واحد اتنين تلاتة', [{ text: 'واحد اتنين تلاتة', words: words(['واحد', 1.5], ['اتنين', Number.NaN], ['تلاتة', -0.1]) }]);
    expect(map.confidences).toEqual([null, null, null]);
  });

  it('digits are high-impact (K4), Arabic-Indic digits too', () => {
    const map = mapOf('الساعة ٣ و 5', [{ text: 'الساعة ٣ و 5', words: words(['الساعة', 0.9], ['٣', 0.9], ['و', 0.9], ['5', 0.9]) }]);
    expect(map.highImpact).toEqual([false, true, false, true]);
  });

  it('offsets are code points: an astral character before a word counts once', () => {
    const map = mapOf('😀😀 كويس', [{ text: '😀😀 كويس', words: words(['كويس', 0.7]) }]);
    expect(map.starts).toEqual([3]);
    expect(map.ends).toEqual([7]);
    expect(map.textLength).toBe(7);
  });

  it('refuses a text that is not its pieces joined (TEXT_MISMATCH) - never approximated', () => {
    expect(buildHeardWordMap('أنا  مش', [{ text: 'أنا مش', words: words(['أنا', 1], ['مش', 1]) }], 0.85)).toEqual({ kind: 'REFUSED', reason: 'TEXT_MISMATCH' });
    expect(buildHeardWordMap('أنا مش', [{ text: 'أنا', words: words(['أنا', 1]) }, { text: 'مش', words: words(['مش', 1]) }], 0.85).kind).toBe('MAP');
    expect(buildHeardWordMap('أنا مش', [{ text: 'مش', words: words(['مش', 1]) }, { text: 'أنا', words: words(['أنا', 1]) }], 0.85))
      .toEqual({ kind: 'REFUSED', reason: 'TEXT_MISMATCH' });
  });

  it('refuses a word the text does not hold, or words out of order (WORD_NOT_LOCATED)', () => {
    expect(buildHeardWordMap('أنا مش', [{ text: 'أنا مش', words: words(['أنا', 1], ['مش', 1], ['رايح', 1]) }], 0.85))
      .toEqual({ kind: 'REFUSED', reason: 'WORD_NOT_LOCATED' });
    expect(buildHeardWordMap('أنا مش', [{ text: 'أنا مش', words: words(['مش', 1], ['أنا', 1]) }], 0.85))
      .toEqual({ kind: 'REFUSED', reason: 'WORD_NOT_LOCATED' });
    // A word whose spelling the provider normalized differently in its transcript is not located (no fuzzy match).
    expect(buildHeardWordMap('إنت فين', [{ text: 'إنت فين', words: words(['انت', 1], ['فين', 1]) }], 0.85))
      .toEqual({ kind: 'REFUSED', reason: 'WORD_NOT_LOCATED' });
  });

  it('refuses a piece without per-word data (WORDS_UNAVAILABLE) and a text without words (no map)', () => {
    expect(buildHeardWordMap('أنا مش', [{ text: 'أنا مش' }], 0.85)).toEqual({ kind: 'REFUSED', reason: 'WORDS_UNAVAILABLE' });
    expect(buildHeardWordMap('أنا مش', [{ text: 'أنا', words: words(['أنا', 1]) }, { text: 'مش', words: [] }], 0.85))
      .toEqual({ kind: 'REFUSED', reason: 'WORDS_UNAVAILABLE' });
    expect(buildHeardWordMap('', [], 0.85)).toEqual({ kind: 'REFUSED', reason: 'NO_WORDS' });
  });

  it('refuses a text beyond the database bound (TOO_LONG)', () => {
    const text = 'ا'.repeat(MAX_HEARD_TEXT_CODE_POINTS + 1);
    expect(buildHeardWordMap(text, [{ text, words: words([text, 1]) }], 0.85)).toEqual({ kind: 'REFUSED', reason: 'TOO_LONG' });
  });

  it('holds no word: only numbers, offsets, flags and a digest', () => {
    const map = mapOf('سارة قالت لا', [{ text: 'سارة قالت لا', words: words(['سارة', 0.4], ['قالت', 0.9], ['لا', 0.3]) }]);
    expect(JSON.stringify(map)).not.toMatch(/[؀-ۿ]/u);
    expect(Object.keys(map).sort()).toEqual(['confidences', 'ends', 'highImpact', 'starts', 'textLength', 'textSha256', 'thresholdHigh']);
  });
});

describe('summariseUnitHearing (the twin of cognition_private.summarise_unit_hearing_v1)', () => {
  const text = 'مش عارف هعمل ايه بكرة';
  const map = mapOf(text, [{ text, words: words(['مش', 0.5], ['عارف', 0.95], ['هعمل', null], ['ايه', 0.99], ['بكرة', 0.6]) }]);

  it('the whole turn as one unit (the provider-free whole-turn unit)', () => {
    const s = summariseUnitHearing(map, 0, Array.from(text).length);
    expect(s).toMatchObject({ wordCount: 5, scoredWordCount: 4, minConfidence: 0.5, doubtfulCount: 3, highImpactDoubtfulCount: 1, boundaryWordCount: 0 });
    expect(s.doubtfulStarts.map((x, i) => slice(text, x, s.doubtfulEnds[i]))).toEqual(['مش', 'هعمل', 'بكرة']);
  });

  it('a later unit starting at a frontier: positions are the unit\'s own (local) offsets', () => {
    const start = text.indexOf('هعمل');
    const s = summariseUnitHearing(map, start, Array.from(text).length);
    const unitText = slice(text, start, Array.from(text).length);
    expect(s.doubtfulStarts.map((x, i) => slice(unitText, x, s.doubtfulEnds[i]))).toEqual(['هعمل', 'بكرة']);
    expect(s.wordCount).toBe(3);
  });

  it('an empty span holds no word', () => {
    expect(summariseUnitHearing(map, 2, 2)).toMatchObject({ wordCount: 0, minConfidence: null, doubtfulCount: 0 });
  });

  it('a unit made of the space between two words holds no word', () => {
    expect(summariseUnitHearing(map, 2, 3)).toMatchObject({ wordCount: 0, boundaryWordCount: 0 });
  });

  it('min confidence is null exactly when no word in the unit was scored', () => {
    const start = text.indexOf('هعمل');
    expect(summariseUnitHearing(map, start, start + 4)).toMatchObject({ wordCount: 1, scoredWordCount: 0, minConfidence: null, doubtfulCount: 1 });
  });
});
