/**
 * R3 WP6 — the few words of a Replay of several parts (Simplified Modern Standard Arabic, PO 2026-12-21). APPROVED by the
 * Product Owner on 2027-01-01, word for word. The S7-02 rows (`copy.ts`, CLOSED) are untouched; the message count inside them is theirs.
 */
import type { ChromeLanguage } from '../orientation-chrome';
import { replayEntryCopy } from './copy';

export const REPLAY_PARTS_COPY_GATE = Object.freeze({ status: 'R3 WP6 PRODUCT COPY GATE — CLOSED — approved by the Product Owner on 2027-01-01' } as const);

export interface ReplayPartsCopy {
  /** Once a part is ended: how another is added, and how a message is left out. */
  readonly moreHint: string;
  /** How many messages, in how many parts (two or more). */
  readonly countInParts: (messages: number, parts: number) => string;
}

/** Arabic number grammar, by the last two digits: 3 to 10 take the plural, 11 to 99 the accusative singular, a whole hundred (and 1 or 2 past it) the singular. */
const partsAr = (n: number) => {
  const rest = n % 100;
  return n === 2 ? 'جزأين' : rest >= 3 && rest <= 10 ? `${n} أجزاء` : rest >= 11 ? `${n} جزءًا` : `${n} جزء`;
};

const WORDS: Readonly<Record<ChromeLanguage, ReplayPartsCopy>> = {
  ar: {
    moreHint: 'يمكن إضافة جزء آخر من المحادثة، أو استبعاد رسالة محددة بالضغط عليها.',
    countInParts: (messages, parts) => `${replayEntryCopy('ar').count(messages)} في ${partsAr(parts)}`,
  },
  en: {
    moreHint: 'You can add another part of the conversation, or tap a selected message to leave it out.',
    countInParts: (messages, parts) => `${replayEntryCopy('en').count(messages)} in ${parts} parts`,
  },
};

export const replayPartsCopy = (language: ChromeLanguage): ReplayPartsCopy => WORDS[language];
