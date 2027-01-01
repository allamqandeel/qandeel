/**
 * RECOVERY-01 Task 9 (WP-D prepared actions, WP-F standing preferences) — the reply's INTENT channel, separated from the
 * words the person reads and hears.
 *
 * In the same generation as its reply (no other call), the brain may end the reply with lines in two forms (Copy Gate rows
 * ID-T9-04 / ID-T9-05):
 *   [[act:KIND]] or [[act:KIND | field: value | field: value]]   a prepared action (at most one is kept)
 *   [[pref:FIELD=VALUE | said: words]]                            a standing interaction preference the person asked for,
 *                                                                 citing the words of their message that ask for it
 *   [[mem:FORGET | item: x | said: words]]                       a Memory request to confirm (ISR-01 Stage 5, CA-S5-11): the
 *   [[mem:CORRECT | item: x | to: y | said: words]]               person wants something forgotten or changed; the app asks nothing
 *                                                                 of the reply but to open the question - it never changes Memory
 *   [[mem:ANSWER | question: q | confirm: 1, 2 | said: words]]    what the person's message answers to the question that is open
 *   [[mem:ANSWER | question: q | refuse: all | said: words]]      (Protection & Memory Control, 0320). It BEGINS the reply, on a line of
 *   [[mem:ANSWER | question: q | about: SELF | said: words]]      its own, so nothing is heard before the app has done what was confirmed;
 *                                                                 the words after it are the rest of the reply
 *   [[mem:OPEN | question: q | meant: OTHER or UNCLEAR]]          the question stays open (R3 WP4-A): the message is about another matter,
 *                                                                 or could be meant either way. It begins the reply too; nothing is done,
 *                                                                 nothing waits for it, and it overrules an answer in the same reply
 *   [[rem:SET | at: YYYY-MM-DD HH:MM | what: words]]              a reminder the person asked for, to make, change or cancel (R3 WP5, 0340);
 *   [[rem:CHANGE | item: T1 | at: ... | what: ...]]               one line each. They BEGIN the reply: the app carries them out before
 *   [[rem:CANCEL | item: T1]]                                     any word after them is shown or heard, and says so when it could not
 * This module is the ONE parser of that channel. It runs on EVERY Personal reply path — typed, voice note and live call —
 * and, on the spoken paths, IN FRONT of the speech parser (speech-markup.ts), so an intent marker is never shown, spoken,
 * stored with the reply, put in the model's history or read by any intelligence.
 *
 * The certainty rules (S8B-04 CP1 brief C, RECOVERY-01 Task 8), as v1.2 (FIX-2) narrowed rule 3:
 *   1. Only a marker PROVEN to be one is removed: an exact opener (`[[act:` / `[[pref:` / `[[mem:` / `[[rem:`, case sensitive), content of
 *      1–2400 characters with no bracket (v1.2: line breaks allowed, so a drafted text may have paragraphs), and its own
 *      `]]`. Any other `[[` is the reply's own text.
 *   2. A removal never merges two words: a marker with a letter or digit on both sides makes the reply MALFORMED.
 *   3. v1.2: an opener that is never proven a marker (no closing, too long, a bracket inside) ENDS the visible reply when it
 *      stands at a word boundary: the opener and everything after it are internal and removed, nothing of it is acted on
 *      (it counts as a rejected marker), and the reply before it is delivered. The intent channel only ever ends a reply,
 *      so what follows an opener is never released as text. An opener INSIDE a word still fails CLOSED (MALFORMED: the
 *      caller withholds the reply exactly like any other withheld output) — there the boundary itself is uncertain.
 *   4. What a removal takes: the marker and ONE horizontal space before it; a marker alone on its line takes the line.
 *   5. RECOVERY-01 Task 9.1 (QAN-BL-VOICE-14): the reply is ONE message, and the parser finds where it ends by the protocol's
 *      own structure (never by what words say). Everything from the message's end on is outside the reply: it is never
 *      shown, spoken, stored or put in history, and no marker in it is acted on (an action opener there only counts as a
 *      rejected action, so an action the reply promised is never left as a silent claim). The message ends at the first of:
 *        a. a chat-protocol delimiter: a closing role token `[[/` or a special token `<|` directly followed by a letter.
 *           Neither is ever a word of a reply; a `[[wiki]]`, a lone `[[`, a `|` or a `<` in prose stay text;
 *        b. the end block: an intent marker that ends its line is the "one line at the very end of your reply" the guidance
 *           prescribes, so after it only further intent markers may follow; the first other content ends the message (an
 *           inline marker with words after it on its own line stays inline, rule 4). The mem:ANSWER, mem:OPEN and rem lines that begin
 *           the reply are no end block: the reply follows them;
 *        c. a glued residue: a markup character (a bracket, brace, angle, pipe, backslash, caret, tilde or backtick)
 *           directly after a marker's closing `]]` (`[[act:X]]\|final`, `[[act:X]][][]`); words and punctuation after a
 *           marker stay the reply's own (rule 4).
 *      The words before the end are the reply; the markers in it are read and removed exactly as rules 1–4 say.
 * The parser reads the marker's SHAPE only. Whether a kind, field or value is acceptable is decided afterwards by the
 * validators against the capability catalogue and the preference vocabulary (reply-intents.ts); an unusable marker is
 * removed all the same and simply not acted on (counted).
 */

const OPENERS = ['[[act:', '[[pref:', '[[mem:', '[[rem:'] as const;
/** The longest marker content (v1.2: a Public draft's title 100 and text 2000, with the kind and its separators). */
export const MAX_MARKER_CONTENT = 2400;
const CLOSED_MARKER = /\[\[(act|pref|mem|rem):([^[\]]{1,2400})\]\]/gu;
const CLOSED_MARKER_AT = /^\[\[(?:act|pref|mem|rem):[^[\]]{1,2400}\]\]/u;
const ANY_OPENER = /\[\[(?:act|pref|mem|rem):/u;
const WORD_CHAR = /[\p{L}\p{N}ً-ْٰ]/u;
/** Rule 5a: a closing role token or a special token, by its opening shape (decided as soon as the letter after it arrives). */
const PROTOCOL_DELIMITER = /\[\[\/\p{L}|<\|\p{L}/u;
const DELIMITER_OPENERS = ['[[/', '<|'] as const;
/** Rule 5c: a markup character (bracket, brace, angle, pipe, backslash, caret, tilde, backtick) glued to a marker's closing. */
const MARKUP_CHAR = /[[\]{}<>|\\^~`]/u;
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

/** ISR-01 Stage 5 (CA-S5-11): the Memory request the reply asked the person to confirm. Shape only; the app grounds and resolves it. */
export interface RawMemoryIntent {
  readonly operation: 'FORGET' | 'CORRECT';
  /** The handle of a supplied item, or words that name it. */
  readonly item: string;
  /** CORRECT only: the statement as it should now read. */
  readonly to?: string;
  readonly said: string;
}

/** 0320: what the person's message answers to the open question. Shape only; the app checks the question, its items and the words. */
export interface RawMemoryAnswer {
  readonly question: string;
  readonly act: 'CONFIRM' | 'REFUSE' | 'SELF' | 'OTHER';
  /** CONFIRM only: the items by their numbers, or all of them. */
  readonly items?: readonly number[] | 'ALL';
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
  /** The first well-shaped Memory request (later ones are removed and ignored). */
  readonly memory?: RawMemoryIntent;
  /** The first well-shaped answer to the open question (0320). Absent when the same reply says that the question stays open. */
  readonly answer?: RawMemoryAnswer;
  /** R3 WP4-A: she read the message as leaving the open question unsettled. Nothing is done about it. */
  readonly leftOpen?: 'OTHER' | 'UNCLEAR';
  /** R3 WP5: the reminders it makes, changes or cancels, in order, and how many of its lines could not be read. Absent: it wrote none. */
  readonly reminders?: { readonly requests: readonly RawActionIntent[]; readonly unreadable: number };
}

export interface ReplyIntentCounts {
  readonly markers: number;
  readonly ignoredActions: number;
  readonly ignoredPreferences: number;
  readonly truncatedTail: number;
}

export type ReplyIntentMalformed = 'UNCLOSED_MARKER' | 'MARKER_INSIDE_WORD';

/** Rule 5: which structure ended the message, and where it ends in the raw reply. */
export type ReplyMessageBoundary = 'PROTOCOL_DELIMITER' | 'AFTER_END_BLOCK' | 'GLUED_RESIDUE';
export interface ReplyMessageEnd {
  readonly boundary: ReplyMessageBoundary;
  /** The raw offset where the message ends: `raw.slice(0, at)` is all of the reply the model wrote for this message. */
  readonly at: number;
}

export type ReplyIntentResult =
  | {
    readonly kind: 'OK';
    readonly text: string;
    readonly intents: ReplyIntents;
    readonly counts: ReplyIntentCounts;
    /** Rule 5: present only when content after the message's end was removed. */
    readonly beyond?: ReplyMessageEnd;
  }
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
export function stripReplyIntentMarkup(whole: string, options: { readonly final?: boolean } = {}): ReplyIntentResult {
  const final = options.final ?? true;
  const messageEnd = findMessageEnd(whole, final);
  const raw = messageEnd === null ? whole : whole.slice(0, messageEnd.at);
  let out = '';
  let cursor = 0;
  let markers = 0;
  let action: RawActionIntent | null = null;
  let memory: RawMemoryIntent | undefined;
  let answer: RawMemoryAnswer | undefined;
  let leftOpen: ReplyIntents['leftOpen'];
  const preferences: RawPreferenceIntent[] = [];
  const reminders: RawActionIntent[] = [];
  let unreadableReminders = 0;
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
    } else if (match[1] === 'mem') {
      memory ??= parseMemoryContent(match[2]) ?? undefined;
      answer ??= parseMemoryAnswer(match[2]) ?? undefined;
      leftOpen ??= LEFT_OPEN.exec(match[2])?.[1] as ReplyIntents['leftOpen'];
    } else if (match[1] === 'rem') {
      const parsed = parseActionContent(match[2]);
      if (parsed === null) unreadableReminders += 1;
      else reminders.push(parsed);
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
    else if (out.startsWith('[[pref:', leftover)) ignoredPreferences += 1;
    else if (out.startsWith('[[rem:', leftover)) unreadableReminders += 1;
    out = out.slice(0, leftover).replace(/\s+$/u, '');
    truncatedTail = 1;
    markers += 1;
  }
  // Rule 5: nothing beyond the message is read; an action opener there is only counted, so a claim is never left silent.
  // The message's own whitespace stays exactly as rules 1–4 leave it (a stream has already passed it on; callers trim).
  if (messageEnd !== null) {
    ignoredActions += whole.slice(messageEnd.at).split('[[act:').length - 1;
    unreadableReminders += whole.slice(messageEnd.at).split('[[rem:').length - 1;
  }
  return {
    kind: 'OK',
    text: out,
    intents: { action, preferences, ...(ignoredActions > 0 ? { rejectedActions: ignoredActions } : {}), ...(memory ? { memory } : {}), ...(leftOpen ? { leftOpen } : answer ? { answer } : {}),
      ...(reminders.length + unreadableReminders > 0 ? { reminders: { requests: reminders, unreadable: unreadableReminders } } : {}) },
    counts: { markers, ignoredActions, ignoredPreferences, truncatedTail },
    ...(messageEnd === null ? {} : { beyond: messageEnd }),
  };
}

/**
 * Rule 5: where the reply's one message ends, or null when all of `raw` is the message. Reads the protocol's structure only:
 * the delimiter shapes (5a), the end block after a marker that ends its line (5b) and a residue glued to a marker (5c).
 * `final`: the whole reply is present (a stream's prefix is cut by its safeCut before any undecided shape).
 */
export function findMessageEnd(raw: string, final = true): ReplyMessageEnd | null {
  const delimiter = raw.search(PROTOCOL_DELIMITER);
  const limit = delimiter >= 0 ? delimiter : raw.length;
  const begins = BEGINNING_LINES.exec(raw)![0].length;
  let block = false;
  let previousEnd = 0;
  for (const match of raw.slice(0, limit).matchAll(CLOSED_MARKER)) {
    if (block) {
      const content = raw.slice(previousEnd, match.index).search(/\S/u);
      if (content >= 0) return { boundary: 'AFTER_END_BLOCK', at: previousEnd + content };
    }
    const end = match.index + match[0].length;
    if (end < limit && MARKUP_CHAR.test(raw[end])) return { boundary: 'GLUED_RESIDUE', at: end };
    if (!block && /^[ \t]*\r?\n/u.test(raw.slice(end, limit)) && match.index >= begins) block = true;
    previousEnd = end;
  }
  if (block) {
    const rest = raw.slice(previousEnd, limit);
    const content = rest.search(/\S/u);
    // An intent opener left unclosed after the block is the block's own last line (rule 3 decides it); anything else ends it.
    const opener = content >= 0 && rest.slice(content).search(ANY_OPENER) === 0;
    const partial = content >= 0 && !final && OPENERS.some((o) => o.startsWith(rest.slice(content)));
    if (content >= 0 && !opener && !partial) return { boundary: 'AFTER_END_BLOCK', at: previousEnd + content };
  }
  return delimiter >= 0 ? { boundary: 'PROTOCOL_DELIMITER', at: delimiter } : null;
}

/** `FORGET | item: x | said: words` or `CORRECT | item: x | to: y | said: words`, by shape; the last field keeps its own pipes. */
export function parseMemoryContent(content: string): RawMemoryIntent | null {
  const shape = /^\s*(FORGET|CORRECT)\s*\|\s*item\s*:([^|]*)(?:\|\s*to\s*:([^|]*))?\|\s*said\s*:([\s\S]*)$/u.exec(content);
  if (!shape) return null;
  const [operation, item, to, said] = [shape[1] as RawMemoryIntent['operation'], shape[2].trim(), shape[3]?.trim(), shape[4].trim()];
  if (item === '' || said === '' || (operation === 'CORRECT') !== (to !== undefined && to !== '')) return null;
  return { operation, item, ...(operation === 'CORRECT' ? { to } : {}), said };
}

/** (A spoken reply may open with its speech marker, which is not a word of it.) */
const ANSWER_BEGINS = /^\s*(?:\[\[speech:[^\]]*\]\]\s*)?(?=\[\[mem:\s*ANSWER\b)/u;
/** The lines that say what became of the open question, either way, and the reminders: the reply follows them, so they end nothing (rule 5b). */
const BEGINNING_LINES = /^\s*(?:\[\[speech:[^\]]*\]\]\s*)?(?:\[\[(?:mem:\s*(?:ANSWER|OPEN)\b|rem:)[^[\]]{0,2400}\]\]\s*)*/u;
/** What she adds after it changes nothing (R3 WP4-A, the real check: `| said: ...`): the line can only leave the question open. */
const LEFT_OPEN = /^\s*OPEN\s*\|\s*question\s*:[^|]*\|\s*meant\s*:\s*(OTHER|UNCLEAR)\s*(?:\|[\s\S]*)?$/u;
/** The reply begins with an answer to the open question: nothing of it is released before the app has acted (0320). */
export const beginsWithMemoryAnswer = (raw: string): boolean => ANSWER_BEGINS.test(raw);

/** R3 WP5: a reminder has been written: nothing after it is released before the app has carried it out. */
export const writesReminder = (raw: string): boolean => raw.includes('[[rem:');

/** R3 WP4-A: the reply says nothing of the question that is open: no answer, no line that leaves it open, and no new question in its place. */
export const saysNothingOfQuestion = (intents: ReplyIntents): boolean => !intents.answer && !intents.leftOpen && !intents.memory;

/** R3 WP4-A: whether a reply that is still being written begins with the line that leaves the open question open, may still, or does not. */
export function memoryQuestionLine(raw: string): 'LEFT_OPEN' | 'PENDING' | 'ABSENT' {
  const start = raw.replace(/^\s*(?:\[\[speech:[^\]]*\]\]\s*)?/u, '');
  const whole = /^\[\[mem:([^\]]*)\]\]/u.exec(start);
  if (whole) return LEFT_OPEN.test(whole[1]!) ? 'LEFT_OPEN' : 'ABSENT';
  return start.length < 200 && !start.includes(']]') && ['[[mem:', '[[speech:'].some((opener) => opener.startsWith(start.slice(0, opener.length)) || start.startsWith(opener)) ? 'PENDING' : 'ABSENT';
}

/** `ANSWER | question: q | confirm: 1, 2 (or all) | said: words`, or `refuse: all`, or `about: SELF` / `OTHER`; by shape. */
export function parseMemoryAnswer(content: string): RawMemoryAnswer | null {
  const shape = /^\s*ANSWER\s*\|\s*question\s*:([^|]*)\|\s*(confirm|refuse|about)\s*:([^|]*)\|\s*said\s*:([\s\S]*)$/u.exec(content);
  if (!shape) return null;
  const [question, value, said] = [shape[1].trim(), shape[3].trim(), shape[4].trim()];
  if (question === '' || value === '' || said === '' || [...said].length > MAX_SAID_LENGTH) return null;
  if (shape[2] === 'refuse') return { question, act: 'REFUSE', said };
  if (shape[2] === 'about') return value === 'SELF' || value === 'OTHER' ? { question, act: value, said } : null;
  if (/^all$/iu.test(value)) return { question, act: 'CONFIRM', items: 'ALL', said };
  const numbers = value.replace(/[٠-٩]/gu, (digit) => String(digit.charCodeAt(0) - 0x0660));
  if (!/^\d{1,2}(?:\s*[,،]\s*\d{1,2})*$/u.test(numbers)) return null;
  return { question, act: 'CONFIRM', items: [...new Set(numbers.split(/[,،]/u).map(Number))], said };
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
  /** Rule 5: the message has ended; nothing pushed after it can reach the visible reply. */
  private ended = false;

  /** Rule 5: the message has ended (decided on what has arrived): nothing more the model writes can be part of the reply. */
  get messageEnded(): boolean {
    return this.ended;
  }
  overHold = false;

  push(chunk: string): string {
    this.acc += chunk;
    if (this.ended) return '';
    const cut = safeCut(this.acc);
    if (this.acc.length - cut > REPLY_INTENT_HOLD_LIMIT && ANY_OPENER.test(this.acc.slice(cut))) this.overHold = true;
    const prefix = stripReplyIntentMarkup(this.acc.slice(0, cut), { final: false });
    if (prefix.kind === 'OK' && prefix.beyond !== undefined) this.ended = true;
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

/** Rule 5a: `rest` (at the end of what has arrived) may still become a delimiter: its letter has not arrived yet. */
const delimiterUndecided = (rest: string): boolean => DELIMITER_OPENERS.some((o) => rest.length <= o.length && o.startsWith(rest));

/** The longest prefix of `acc` whose stripped text no later input can change. */
function safeCut(acc: string): number {
  let cut = acc.length;
  // A `<` at the very end may open a special token (rule 5a); it is held until the next character decides it.
  const angle = acc.lastIndexOf('<');
  if (angle >= 0 && delimiterUndecided(acc.slice(angle))) cut = angle;
  for (let j = acc.indexOf('['); j >= 0 && j < cut; j = acc.indexOf('[', j + 1)) {
    const rest = acc.slice(j);
    const partial = OPENERS.some((o) => rest.length < o.length && o.startsWith(rest));
    let unresolved = partial || delimiterUndecided(rest);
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
