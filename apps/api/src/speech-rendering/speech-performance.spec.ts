import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  composeSpeechStyle, DIRECTION_LABEL, fromStoredPerformance, identityFor, isLanguageTag, languageName, MAX_PERFORMANCE_DIRECTIONS,
  normalizeDirection, performanceParts, plainPerformance, QANDEEL_VOICE_IDENTITY_EGYPTIAN_ARABIC,
  QANDEEL_VOICE_IDENTITY_UNSTATED_LANGUAGE, SENSITIVE_DELIVERY_LINE, slicePerformance, toStoredPerformance, type SpeechPerformance,
} from './speech-performance';

/** RECOVERY-01 Task 8 — QANDEEL's identity, the brain's performance directions and how a reply is cut by them. */

const APPROVED_IDENTITY = 'Speak like a mature, charismatic Egyptian man in a genuine spontaneous conversation. Warm, grounded, '
  + 'confident and emotionally perceptive. Use natural variation in pitch, pace, rhythm, emphasis and pauses. Never sound '
  + 'scripted, theatrical or monotonous.';
const CHARACTER = 'Warm, grounded, confident and emotionally perceptive. Use natural variation in pitch, pace, rhythm, emphasis and '
  + 'pauses. Never sound scripted, theatrical or monotonous.';
const perf = (directions: { at: number; text: string }[], language: string | null = 'ar-EG', sensitive = false): SpeechPerformance =>
  ({ language, directions, sensitive });
const cut = (text: string, p: SpeechPerformance) => performanceParts(text, p.directions).map((x) => [text.slice(x.start, x.end), x.direction]);

describe('RECOVERY-01 Task 8 — the identity', () => {
  it('is the Product Owner\'s approved compact identity (Sample 08), verbatim, for Egyptian Arabic', () => {
    expect(QANDEEL_VOICE_IDENTITY_EGYPTIAN_ARABIC).toBe(APPROVED_IDENTITY);
    for (const tag of ['ar-EG', 'ar-eg', 'arz', 'arz-EG']) expect(identityFor(tag)).toBe(APPROVED_IDENTITY);
  });

  it('adapts only the linguistic first sentence for another language or dialect; the character sentences stay verbatim', () => {
    expect(identityFor('ar')).toBe(`Speak like a mature, charismatic man in a genuine spontaneous conversation, in natural, fluent Modern Standard Arabic. ${CHARACTER}`);
    expect(identityFor('en')).toBe(`Speak like a mature, charismatic man in a genuine spontaneous conversation, in natural, fluent English. ${CHARACTER}`);
    expect(identityFor('ar-SA')).toMatch(/in natural, fluent Arabic \(Saudi Arabia\)\. Warm, grounded/u);
    expect(identityFor('ar-LB')).toMatch(/in natural, fluent Arabic \(Lebanon\)\./u);
    expect(identityFor('fr')).toMatch(/in natural, fluent French\./u);
    // LANG-01: QANDEEL's Arabic is MSA unless the reply is Egyptian - "Egyptian" never reaches another language's identity.
    for (const tag of ['ar', 'ar-SA', 'ar-MA', 'en', 'fr']) expect(identityFor(tag)).not.toMatch(/Egyptian/u);
  });

  it('is neutral (the text\'s own language) for no tag or one with no known name', () => {
    expect(QANDEEL_VOICE_IDENTITY_UNSTATED_LANGUAGE).toBe(
      `Speak like a mature, charismatic man in a genuine spontaneous conversation, in the natural language and dialect of the text. ${CHARACTER}`);
    for (const tag of [null, 'xx', 'qaa', 'und', 'eg-AR', 'not a tag']) expect(identityFor(tag)).toBe(QANDEEL_VOICE_IDENTITY_UNSTATED_LANGUAGE);
    expect(languageName('ar')).toBe('Modern Standard Arabic');
    expect(isLanguageTag('AR')).toBe(false);
    expect(isLanguageTag('ar-EG')).toBe(true);
  });
});

describe('RECOVERY-01 Task 8 — the style of a synthesis request', () => {
  it('is the identity alone without a direction, the direction after its label, and the Safety line last', () => {
    expect(composeSpeechStyle('ar-EG', null, false)).toBe(APPROVED_IDENTITY);
    expect(composeSpeechStyle('ar-EG', 'warm, an easy smile', false)).toBe(`${APPROVED_IDENTITY}\n\n${DIRECTION_LABEL}warm, an easy smile`);
    expect(composeSpeechStyle('ar-EG', 'bright', true)).toBe(`${APPROVED_IDENTITY}\n\n${DIRECTION_LABEL}bright\n\n${SENSITIVE_DELIVERY_LINE}`);
    expect(composeSpeechStyle(null, null, true)).toBe(`${QANDEEL_VOICE_IDENTITY_UNSTATED_LANGUAGE}\n\n${SENSITIVE_DELIVERY_LINE}`);
  });

  it('stays short: the longest style (identity, a full direction, the Safety line) is a few hundred characters', () => {
    expect(composeSpeechStyle('ar-EG', 'x'.repeat(120), true).length).toBeLessThan(600);
  });

  it('a direction is checked, never interpreted: whitespace collapsed; empty, over 120, markup or control characters refused', () => {
    expect(normalizeDirection('  slower,\n\tsofter  ')).toBe('slower, softer');
    for (const bad of ['', '   ', 'x'.repeat(121), 'a [b]', 'a | b', '<break/>', 'a\u0007b']) expect(normalizeDirection(bad)).toBeNull();
    expect(normalizeDirection('x'.repeat(120))).toBe('x'.repeat(120));
  });
});

describe('RECOVERY-01 Task 8 — where directions apply (performanceParts)', () => {
  const TEXT = 'مبروك يا صاحبي! ده خبر حلو. بس خلي بالك من نفسك.';
  const second = TEXT.indexOf('ده');
  const third = TEXT.indexOf('بس');

  it('no direction: the whole text is one part with none (exactly the segments it had before)', () => {
    expect(cut(TEXT, plainPerformance(false))).toEqual([[TEXT, null]]);
  });

  it('a direction at a sentence start applies from there; the one at 0 covers the opening', () => {
    expect(cut(TEXT, perf([{ at: 0, text: 'bright' }, { at: third, text: 'softer' }]))).toEqual([
      [TEXT.slice(0, third), 'bright'], [TEXT.slice(third), 'softer']]);
  });

  it('a direction written inside a sentence starts at the next sentence: a sentence is never split', () => {
    expect(cut(TEXT, perf([{ at: 0, text: 'bright' }, { at: second + 3, text: 'softer' }]))).toEqual([
      [TEXT.slice(0, third), 'bright'], [TEXT.slice(third), 'softer']]);
  });

  it('a later direction before any earlier one: the text before it has none', () => {
    expect(cut(TEXT, perf([{ at: second, text: 'calmer' }]))).toEqual([[TEXT.slice(0, second), null], [TEXT.slice(second), 'calmer']]);
  });

  it('two directions that land on the same sentence: the later one stands; one past the last sentence is dropped', () => {
    expect(cut(TEXT, perf([{ at: second + 1, text: 'a' }, { at: second + 4, text: 'b' }]))).toEqual([
      [TEXT.slice(0, third), null], [TEXT.slice(third), 'b']]);
    expect(cut(TEXT, perf([{ at: 0, text: 'a' }, { at: third + 3, text: 'b' }]))).toEqual([[TEXT, 'a']]);
  });

  it('a line break starts a sentence; a part of whitespace only is dropped', () => {
    const text = 'أولًا\nثانيًا';
    expect(cut(text, perf([{ at: 0, text: 'a' }, { at: 6, text: 'b' }]))).toEqual([['أولًا\n', 'a'], ['ثانيًا', 'b']]);
    expect(cut('  تمام.', perf([{ at: 2, text: 'b' }]))).toEqual([['تمام.', 'b']]);
  });

  it('the parts are contiguous and cover every word of the text, in order', () => {
    const p = perf([{ at: 0, text: 'a' }, { at: 5, text: 'b' }, { at: second, text: 'c' }, { at: third + 1, text: 'd' }]);
    expect(cut(TEXT, p).map(([t]) => t).join('')).toBe(TEXT);
  });
});

describe('RECOVERY-01 Task 8 — a released piece carries its own directions (slicePerformance)', () => {
  const whole = perf([{ at: 0, text: 'bright' }, { at: 30, text: 'softer' }, { at: 60, text: 'warm' }], 'ar-EG', true);

  it('the direction in effect at the piece\'s start is carried to 0; those inside are rebased; later ones are left out', () => {
    expect(slicePerformance(whole, 0, 30)).toEqual(perf([{ at: 0, text: 'bright' }], 'ar-EG', true));
    expect(slicePerformance(whole, 20, 50)).toEqual(perf([{ at: 0, text: 'bright' }, { at: 10, text: 'softer' }], 'ar-EG', true));
    expect(slicePerformance(whole, 30, 80)).toEqual(perf([{ at: 0, text: 'softer' }, { at: 30, text: 'warm' }], 'ar-EG', true));
    expect(slicePerformance(perf([{ at: 10, text: 'late' }]), 0, 5)).toEqual(perf([]));
  });

  it('never sends a whole-reply arc to a short piece: a piece gets at most what applies inside it', () => {
    const many = perf([0, 40, 80, 120].map((at, i) => ({ at, text: `d${i}` })));
    expect(slicePerformance(many, 45, 70).directions).toEqual([{ at: 0, text: 'd1' }]);
  });
});

describe('RECOVERY-01 Task 8 — the stored performance (Listen, migration 0232)', () => {
  it('round-trips what the parser produced', () => {
    const p = perf([{ at: 0, text: 'bright' }, { at: 12, text: 'softer' }], 'ar-EG', true);
    expect(fromStoredPerformance(JSON.parse(JSON.stringify(toStoredPerformance(p))), 40)).toEqual(p);
    expect(Object.keys(toStoredPerformance(p)).sort()).toEqual(['directions', 'language', 'sensitive']);
  });

  it('anything absent or malformed is read as the identity alone (never a failure, never a guess)', () => {
    for (const stored of [null, undefined, 'CALM', 3, []]) expect(fromStoredPerformance(stored, 10)).toEqual(plainPerformance(false));
    expect(fromStoredPerformance({ language: 'Egyptian', sensitive: 'yes', directions: [{ at: 50, text: 'x' }, { at: 1, text: '' }, { at: 2 }] }, 10))
      .toEqual(plainPerformance(false));
    const capped = { language: 'en', sensitive: false, directions: [0, 1, 2, 3, 4, 5].map((at) => ({ at, text: `d${at}` })) };
    expect(fromStoredPerformance(capped, 10).directions).toHaveLength(MAX_PERFORMANCE_DIRECTIONS);
  });
});

describe('RECOVERY-01 Task 8 — supersession guards (the six expressions and Achird are unreachable)', () => {
  const SRC = join(__dirname, '..');
  const sources = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.ts') && !d.name.endsWith('.spec.ts'))
    .map((d) => join(d.parentPath, d.name));
  /** A source without its comments (a comment may name what was retired; code may not). */
  const codeOf = (file: string): string => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//gu, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/gu, '$1');

  it('speech-styles.ts is gone and nothing names its symbols', () => {
    expect(existsSync(join(__dirname, 'speech-styles.ts'))).toBe(false);
    for (const file of sources(SRC)) {
      const text = codeOf(file);
      expect([file, /speech-styles|SPEECH_STYLE_SENTENCES|SpeechExpression|DEFAULT_SPEECH_EXPRESSION|constrainSpeechExpression/u.test(text)])
        .toEqual([file, false]);
    }
  });

  it('no source asks the brain for, or speaks with, one of the six expressions or the Achird voice', () => {
    for (const file of sources(SRC)) {
      const code = codeOf(file);
      expect([file, /CALM, JOY, PLAYFUL|'Achird'|server_record_reply_speech_channel_v1\b/u.test(code)]).toEqual([file, false]);
    }
  });
});
