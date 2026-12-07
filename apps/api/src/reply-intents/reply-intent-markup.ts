/**
 * RECOVERY-01 Task 9 (WP-D prepared actions, WP-F standing preferences) — the reply's INTENT channel, separated from the
 * words the person reads and hears.
 *
 * In the same generation as its reply (no other call), the brain may end the reply with lines in two forms (Copy Gate rows
 * ID-T9-04 / ID-T9-05):
 *   [[act:KIND]] or [[act:KIND | field: value | field: value]]   a prepared action (at most one is kept)
 *   [[pref:FIELD=VALUE | said: words]]                            a standing interaction preference the person asked for,
 *                                                                 citing the words of their message that ask for it
 * This module is the ONE parser of that channel. It runs on EVERY Personal reply path — typed, voice note and live call —
 * and, on the spoken paths, IN FRONT of the speech parser (speech-markup.ts), so an intent marker is never shown, spoken,
 * stored with the reply, put in the model's history or read by any intelligence.
 *
 * The certainty rules (S8B-04 CP1 brief C, RECOVERY-01 Task 8), as v1.2 (FIX-2) narrowed rule 3:
 *   1. Only a marker PROVEN to be one is removed: an exact opener (`[[act:` / `[[pref:`, case sensitive), content of
 *      1–2400 characters with no bracket (v1.2: line breaks allowed, so a drafted text may have paragraphs), and its own
 *      `]]`. Any other `[[` is the reply's own text.
 *   2. A removal never merges two words: a marker with a letter or digit on both sides makes the reply MALFORMED.
 *   3. v1.2: an opener that is never proven a marker (no closing, too long, a bracket inside) ENDS the visible reply when it
 *      stands at a word boundary: the opener and everything after it are internal and removed, nothing of it is acted on
 *      (it counts as a rejected marker), and the reply before it is delivered. The intent channel only ever ends a reply,
 *      so what follows an opener is never released as text. An opener INSIDE a word still fails CLOSED (MALFORMED: the
 *      caller withholds the reply exactly like any other withheld output) — there the boundary itself is uncertain.
 *   4. What a removal takes: the marker and ONE horizontal space before it; a marker alone on its line takes the line.
 * The parser reads the marker's SHAPE only. Whether a kind, field or value is acceptable is decided afterwards by the
 * validators against the capability catalogue and the preference vocabulary (reply-intents.ts); an unusable marker is
 * removed all the same and simply not acted on (counted).
 */

const OPENERS = ['[[act:', '[[pref:'] as const;
/** The longest marker content (v1.2: a Public draft's title 100 and text 2000, with the kind and its separators). */
export const MAX_MARKER_CONTENT = 2400;
const CLOSED_MARKER = /\[\[(act|pref):([^[\]]{1,2400})\]\]/gu;
const CLOSED_MARKER_AT = /^\[\[(?:act|pref):[^[\]]{1,2400}\]\]/u;
const ANY_OPENER = /\[\[(?:act|pref):/u;
const WORD_CHAR = /[\p{L}\p{N}ً-ْٰ]/u;
const ACTION_KIND = /^[A-Z][A-Z_]{2,39}$/u;
const FIELD_NAME = /^[a-z][a-z_]{0,23}$/u;
const PREFERENCE = /^\s*([A-Z][A-Z_]{2,39})\s*=\s*([A-Z][A-Z_]{1,39})\s*$/u;
const SAID = /^\s*said\s*:(.*)$/u;
/** The cited words: what the server compares with the person's own message (0233), bounded like its check. */
export const MAX_SAID_LENGTH = 200;

/** The longest an intent marker may be held while a stream decides it (the longest closed marker is 2408). */
export const REPLY_INTENT_HOLD_LIMIT = 2420;
/** At most this many preference markers are kept from one reply (one per preference field). */
export const MAX_PREFERENCE_MARKERS = 4;

export interface RawActionIntent {
  readonly kind: string;
  /** Field name → value, trimmed; a repeated field keeps its first value. */
  readonly fields: Readonly<Record<string, string>>;
}

export interface RawPreferenceIntent {
  readonly field: string;
  readonly value: string;
  /** The person's words in this message that ask for the change (v1.1; the server grounds them in the message). */
  readonly said: string;
}

export interface ReplyIntents {
  /** The first well-shaped action marker, or null (later ones are removed and ignored). */
  readonly action: RawActionIntent | null;
  readonly preferences: readonly RawPreferenceIntent[];
  /**
   * v1.2 (FIX-5): action markers the reply wrote that could not be used (ill-shaped, or a tail never proven a marker).
   * With no usable action, the app tells the person that nothing was prepared, rather than leave a claim standing.
   */
  readonly rejectedActions?: number;
}

export interface ReplyIntentCounts {
  readonly markers: number;
  readonly ignoredActions: number;
  readonly ignoredPreferences: number;
  readonly truncatedTail: number;
}

export type ReplyIntentMalformed = 'UNCLOSED_MARKER' | 'MARKER_INSIDE_WORD';

export type ReplyIntentResult =
  | { readonly kind: 'OK'; readonly text: string; readonly intents: ReplyIntents; readonly counts: ReplyIntentCounts }
  | { readonly kind: 'MALFORMED'; readonly reason: ReplyIntentMalformed };

export const NO_REPLY_INTENTS: ReplyIntents = Object.freeze({ action: null, preferences: Object.freeze([]) as readonly RawPreferenceIntent[] });

const isWordChar = (ch: string | undefined): boolean => ch !== undefined && WORD_CHAR.test(ch);

/** A well-shaped action marker's content, or null: `KIND` then `| field: value` segments. */
export function parseActionContent(content: string): RawActionIntent | null {
  const [head, ...rest] = content.split('|');
  const kind = head.trim();
  if (!ACTION_KIND.test(kind)) return null;
  const fields: Record<string, string> = {};
  for (const segment of rest) {
    const colon = segment.indexOf(':');
    if (colon < 0) return null;
    const name = segment.slice(0, colon).trim();
    const value = segment.slice(colon + 1).trim();
    if (!FIELD_NAME.test(name) || value === '') return null;
    if (!(name in fields)) fields[name] = value;
  }
  return { kind, fields };
}

/** A well-shaped preference marker's content, or null: `FIELD=VALUE | said: words` (words 1..200 characters, trimmed). */
export function parsePreferenceContent(content: string): RawPreferenceIntent | null {
  const bar = content.indexOf('|');
  if (bar < 0) return null;
  const match = PREFERENCE.exec(content.slice(0, bar));
  const said = SAID.exec(content.slice(bar + 1))?.[1].trim() ?? '';
  if (!match || said === '' || [...said].length > MAX_SAID_LENGTH) return null;
  return { field: match[1], value: match[2], said };
}

/** Separates the intent channel from the visible reply. Pure; never throws. `final`: the whole reply is present. */
export function stripReplyIntentMarkup(raw: string, options: { readonly final?: boolean } = {}): ReplyIntentResult {
  const final = options.final ?? true;
  let out = '';
  let cursor = 0;
  let markers = 0;
  let action: RawActionIntent | null = null;
  const preferences: RawPreferenceIntent[] = [];
  let ignoredActions = 0;
  let ignoredPreferences = 0;
  for (const match of raw.matchAll(CLOSED_MARKER)) {
    const start = match.index;
    const end = start + match[0].length;
    if (isWordChar(start > 0 ? raw[start - 1] : undefined) && isWordChar(raw[end])) return { kind: 'MALFORMED', reason: 'MARKER_INSIDE_WORD' };
    let gap = raw.slice(cursor, start);
    let next = end;
    const lineStart = /(^|\n)[ \t]*$/u.exec(out + gap);
    const restOfLine = /^[ \t]*(\r?\n|$)/u.exec(raw.slice(end));
    if (lineStart && restOfLine) {
      gap = gap.replace(/[ \t]*$/u, '');
      next = end + restOfLine[0].length;
      if (restOfLine[1] === '') {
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
    if (match[1] === 'act') {
      const parsed = parseActionContent(match[2]);
      if (parsed === null || action !== null) ignoredActions += 1;
      else action = parsed;
    } else {
      const parsed = parsePreferenceContent(match[2]);
      if (parsed === null || preferences.length >= MAX_PREFERENCE_MARKERS) ignoredPreferences += 1;
      else preferences.push(parsed);
    }
    cursor = next;
  }
  out += raw.slice(cursor);

  let truncatedTail = 0;
  const leftover = out.search(ANY_OPENER);
  if (leftover >= 0) {
    // Rule 3 (v1.2): an opener at a word boundary ends the visible reply; inside a word, the boundary is uncertain.
    if (!final || isWordChar(leftover > 0 ? out[leftover - 1] : undefined)) return { kind: 'MALFORMED', reason: 'UNCLOSED_MARKER' };
    if (out.startsWith('[[act:', leftover)) ignoredActions += 1;
    else ignoredPreferences += 1;
    out = out.slice(0, leftover).replace(/\s+$/u, '');
    truncatedTail = 1;
    markers += 1;
  }
  return {
    kind: 'OK',
    text: out,
    intents: ignoredActions > 0 ? { action, preferences, rejectedActions: ignoredActions } : { action, preferences },
    counts: { markers, ignoredActions, ignoredPreferences, truncatedTail },
  };
}

/** Thrown by the tripwire before a reply is finalized. It carries no text. */
export class ReplyIntentLeakError extends Error {
  constructor() {
    super('REPLY_INTENT_LEAK');
    this.name = 'ReplyIntentLeakError';
  }
}

/** The tripwire: removes nothing; an opener here is a parser defect, and the turn fails (counted, never with the text). */
export function assertNoReplyIntentMarkup(text: string): void {
  if (ANY_OPENER.test(text)) throw new ReplyIntentLeakError();
}

/**
 * The same parser over a stream: `push` returns only visible text that no later chunk can change; a possible intent marker
 * is held until it is decided, at most REPLY_INTENT_HOLD_LIMIT characters (`overHold` reports a longer hold). `end()` is
 * exactly `stripReplyIntentMarkup` of the whole reply, and when it is OK every pushed piece is a prefix of its text.
 */
export class ReplyIntentStream {
  private acc = '';
  private emitted = 0;
  overHold = false;

  push(chunk: string): string {
    this.acc += chunk;
    const cut = safeCut(this.acc);
    if (this.acc.length - cut > REPLY_INTENT_HOLD_LIMIT && ANY_OPENER.test(this.acc.slice(cut))) this.overHold = true;
    const prefix = stripReplyIntentMarkup(this.acc.slice(0, cut), { final: false });
    if (prefix.kind !== 'OK' || prefix.text.length <= this.emitted) return '';
    const piece = prefix.text.slice(this.emitted);
    this.emitted = prefix.text.length;
    return piece;
  }

  /** The visible text already returned by `push`. */
  get emittedLength(): number {
    return this.emitted;
  }

  end(): ReplyIntentResult {
    return stripReplyIntentMarkup(this.acc, { final: true });
  }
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
  // Trailing whitespace may still be taken by a marker that follows it (rule 4): hold it until the next text decides.
  while (cut > 0 && /\s/u.test(acc[cut - 1])) cut -= 1;
  return cut;
}
