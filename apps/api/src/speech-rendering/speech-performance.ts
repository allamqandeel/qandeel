import { SENTENCE_END } from './arabic-text';

/**
 * RECOVERY-01 Task 8 (VOICE-RECOVERY, Phase B; the Product Owner's Authorized Implementation Directive of 2026-12-07) —
 * QANDEEL's spoken performance. It SUPERSEDES the S8B-04 six-expression channel (`speech-styles.ts`, CALM … SERIOUS and
 * the S-01 … S-06 style sentences), which is retired: there is no fixed list of emotions any more.
 *
 *   1. The IDENTITY: the compact identity the Product Owner approved after listening (Phase A, Sample 08), verbatim, as the
 *      reference for Egyptian Arabic. For another language or dialect the linguistic clause is adapted (and only that
 *      clause), so QANDEEL keeps the same character without being forced into Egyptian Arabic (`identityFor`).
 *   2. The DIRECTION: concise natural language written by the ONE main generation itself — the brain decides what to say
 *      and how to say it (energy, pace, pitch, emphasis, pauses, feeling, and how they change as the reply develops). No
 *      classifier, keyword rule, extra call or second brain picks or rewrites it. A reply may carry a few directions; each
 *      applies from the sentence where the brain placed it until the next one (`performanceParts`).
 *   3. The SAFETY constraint: on a turn whose Safety disposition is GUIDED (the turn on which humour is suspended), one
 *      fixed line is added. It reads only the turn's own disposition; it neither classifies nor rewrites the direction.
 *
 * All of it reaches the speech provider in `speechMetadata.style` only — never the spoken text, the visible reply, the
 * stored conversation, Memory or any knowledge (the direction is separated from the visible words by the one parser,
 * `speech-markup.ts`, and kept only in the speech-only store for Listen).
 */

/** The approved identity, Phase A Sample 08, verbatim (Product Owner, 2026-12-07). The Egyptian Arabic reference. */
export const QANDEEL_VOICE_IDENTITY_EGYPTIAN_ARABIC = 'Speak like a mature, charismatic Egyptian man in a genuine spontaneous conversation. Warm, grounded, confident and emotionally perceptive. Use natural variation in pitch, pace, rhythm, emphasis and pauses. Never sound scripted, theatrical or monotonous.';

/** The identity's character, shared by every language: the approved text after its first (linguistic) sentence. */
const IDENTITY_CHARACTER = 'Warm, grounded, confident and emotionally perceptive. Use natural variation in pitch, pace, rhythm, emphasis and pauses. Never sound scripted, theatrical or monotonous.';

/** The localized adaptation: only the first sentence changes, naming the reply's language instead of Egyptian Arabic. */
export const identitySentenceFor = (languageName: string): string => `Speak like a mature, charismatic man in a genuine spontaneous conversation, in natural, fluent ${languageName}.`;

/** When the reply's language is not known: the speaker follows the text's own language and dialect. */
export const QANDEEL_VOICE_IDENTITY_UNSTATED_LANGUAGE = `Speak like a mature, charismatic man in a genuine spontaneous conversation, in the natural language and dialect of the text. ${IDENTITY_CHARACTER}`;

/** The one deterministic Safety line (a GUIDED turn). A constraint on the delivery, not a classification of it. */
export const SENSITIVE_DELIVERY_LINE = 'This is a sensitive moment: stay gentle, steady and caring, with no joking, teasing or excitement.';

/** The label that introduces the brain's direction inside the style. */
export const DIRECTION_LABEL = 'Delivery for this part of the reply: ';

/** A direction's bound (characters, after trimming), and the most a reply may carry; later ones are ignored. */
export const PERFORMANCE_DIRECTION_MAX_CHARS = 120;
export const MAX_PERFORMANCE_DIRECTIONS = 4;

/** A language tag as the brain writes it (BCP 47 shape: `ar`, `ar-EG`, `en`, `en-GB` …). */
const LANGUAGE_TAG = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/u;
/** What a direction may not contain: brackets, the tag separator, angle brackets, line breaks or control characters. */
const DIRECTION_FORBIDDEN = /[[\]|<>\u0000-\u001F\u007F-\u009F]/u;

export interface PerformanceDirection {
  /** Where it starts applying: an offset in the text it belongs to (the visible reply, or a released piece of it). */
  readonly at: number;
  readonly text: string;
}

export interface SpeechPerformance {
  /** The reply's language as the brain declared it (a language tag), or null when it did not. */
  readonly language: string | null;
  /** In order of `at`; at most MAX_PERFORMANCE_DIRECTIONS. */
  readonly directions: readonly PerformanceDirection[];
  /** The turn's Safety disposition is GUIDED. */
  readonly sensitive: boolean;
}

/** A reply QANDEEL wrote without the brain's direction (a deterministic Safety reply, a command acknowledgement). */
export function plainPerformance(sensitive: boolean): SpeechPerformance {
  return { language: null, directions: [], sensitive };
}

export function isLanguageTag(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 16 && LANGUAGE_TAG.test(value);
}

/** A direction as the brain wrote it, trimmed and checked; null when it is not usable (it is then simply not applied). */
export function normalizeDirection(raw: string): string | null {
  const text = raw.replace(/\s+/gu, ' ').trim();
  if (text === '' || [...text].length > PERFORMANCE_DIRECTION_MAX_CHARS || DIRECTION_FORBIDDEN.test(text)) return null;
  return text;
}

const EGYPTIAN_ARABIC = new Set(['ar-eg', 'arz', 'arz-eg']);

/** The language's English name for the identity sentence; `ar` alone is Modern Standard Arabic. */
export function languageName(tag: string): string | null {
  if (!isLanguageTag(tag)) return null;
  if (tag.toLowerCase() === 'ar') return 'Modern Standard Arabic';
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' }).of(tag);
    return typeof name === 'string' && name.trim() !== '' && name.toLowerCase() !== tag.toLowerCase() ? name : null;
  } catch {
    return null;
  }
}

/** The identity for the reply's language: the approved text for Egyptian Arabic, its localized adaptation otherwise. */
export function identityFor(language: string | null): string {
  if (language === null || !isLanguageTag(language)) return QANDEEL_VOICE_IDENTITY_UNSTATED_LANGUAGE;
  if (EGYPTIAN_ARABIC.has(language.toLowerCase())) return QANDEEL_VOICE_IDENTITY_EGYPTIAN_ARABIC;
  const name = languageName(language);
  return name === null ? QANDEEL_VOICE_IDENTITY_UNSTATED_LANGUAGE : `${identitySentenceFor(name)} ${IDENTITY_CHARACTER}`;
}

/** The ONE style a synthesis request carries: identity, then the brain's direction for this part, then the Safety line. */
export function composeSpeechStyle(language: string | null, direction: string | null, sensitive: boolean): string {
  let style = identityFor(language);
  if (direction !== null) style += `\n\n${DIRECTION_LABEL}${direction}`;
  if (sensitive) style += `\n\n${SENSITIVE_DELIVERY_LINE}`;
  return style;
}

/** Whether `at` starts a sentence of `text` (its start, or after a sentence end and the whitespace that follows it). */
function startsSentence(text: string, at: number): boolean {
  if (at <= 0) return true;
  let k = at;
  while (k > 0 && /\s/u.test(text[k - 1])) k -= 1;
  return k === 0 || SENTENCE_END.test(text[k - 1]) || text.slice(k, at).includes('\n');
}

/** The first sentence start at or after `at` (the text's length when there is none). */
function nextSentenceStart(text: string, at: number): number {
  for (let k = Math.max(0, at); k < text.length; k += 1) {
    if (!/\s/u.test(text[k]) && startsSentence(text, k)) return k;
  }
  return text.length;
}

export interface PerformancePart {
  readonly start: number;
  readonly end: number;
  readonly direction: string | null;
}

/**
 * The text cut where its directions start applying. A direction applies from the sentence where the brain placed it: one
 * written inside a sentence starts at the next sentence (a sentence is never split between two deliveries); the direction
 * in effect at the text's start (`at` 0) covers what precedes the first later one. Parts that hold only whitespace are
 * dropped. Pure; the same text and directions always give the same parts.
 */
export function performanceParts(text: string, directions: readonly PerformanceDirection[]): readonly PerformancePart[] {
  const starts: { at: number; direction: string }[] = [];
  for (const d of directions) {
    const at = startsSentence(text, d.at) ? d.at : nextSentenceStart(text, d.at);
    if (at >= text.length && at > 0) continue;
    const last = starts.at(-1);
    // Two directions that start at the same sentence: the later one is the brain's last word for it.
    if (last && last.at >= at) last.direction = d.text;
    else starts.push({ at, direction: d.text });
  }
  const parts: PerformancePart[] = [];
  let cursor = 0;
  let current: string | null = null;
  for (const s of starts) {
    if (s.at > cursor) parts.push({ start: cursor, end: s.at, direction: current });
    cursor = Math.max(cursor, s.at);
    current = s.direction;
  }
  parts.push({ start: cursor, end: text.length, direction: current });
  return parts.filter((p) => text.slice(p.start, p.end).trim() !== '');
}

/**
 * The performance of the slice [from, to) of a reply, with offsets in the slice: the direction in effect at `from`
 * (carried from earlier in the reply) at 0, then those that start inside it. Used for each released piece and the tail.
 */
export function slicePerformance(whole: SpeechPerformance, from: number, to: number): SpeechPerformance {
  let carried: PerformanceDirection | null = null;
  const inside: PerformanceDirection[] = [];
  for (const d of whole.directions) {
    if (d.at <= from) carried = { at: 0, text: d.text };
    else if (d.at < to) inside.push({ at: d.at - from, text: d.text });
  }
  return { language: whole.language, directions: carried ? [carried, ...inside] : inside, sensitive: whole.sensitive };
}

/** The stored form for Listen (voice_private, migration 0232): the same fields, checked. */
export interface StoredSpeechPerformance {
  readonly language: string | null;
  readonly sensitive: boolean;
  readonly directions: readonly { readonly at: number; readonly text: string }[];
}

export function toStoredPerformance(performance: SpeechPerformance): StoredSpeechPerformance {
  return {
    language: performance.language,
    sensitive: performance.sensitive,
    directions: performance.directions.slice(0, MAX_PERFORMANCE_DIRECTIONS).map((d) => ({ at: d.at, text: d.text })),
  };
}

/** A stored performance read back; anything malformed or absent is the plain performance (identity only). */
export function fromStoredPerformance(stored: unknown, contentLength: number): SpeechPerformance {
  if (stored === null || typeof stored !== 'object') return plainPerformance(false);
  const s = stored as { language?: unknown; sensitive?: unknown; directions?: unknown };
  const language = isLanguageTag(s.language) ? s.language : null;
  const sensitive = s.sensitive === true;
  const directions: PerformanceDirection[] = [];
  if (Array.isArray(s.directions)) {
    for (const d of s.directions.slice(0, MAX_PERFORMANCE_DIRECTIONS)) {
      const at = (d as { at?: unknown })?.at;
      const text = typeof (d as { text?: unknown })?.text === 'string' ? normalizeDirection((d as { text: string }).text) : null;
      if (typeof at !== 'number' || !Number.isInteger(at) || at < 0 || at >= Math.max(1, contentLength) || text === null) continue;
      if (directions.length > 0 && directions[directions.length - 1]!.at > at) continue;
      directions.push({ at, text });
    }
  }
  return { language, directions, sensitive };
}
