/**
 * R3 WP6 — the few words of a Replay of several parts (Simplified Modern Standard Arabic, PO 2026-12-21). PROPOSED: the Product
 * Owner approves them in one batch. The S7-02 rows (`copy.ts`, CLOSED) are untouched; the message count inside them is theirs.
 */
import type { ChromeLanguage } from '../orientation-chrome';
import { replayEntryCopy } from './copy';

export const REPLAY_PARTS_COPY_GATE = Object.freeze({ status: 'R3 WP6 PRODUCT COPY GATE — PROPOSED — awaiting the Product Owner' } as const);

export interface ReplayPartsCopy {
  /** Once a part is ended: how another is added, and how a message is left out. */
  readonly moreHint: string;
  /** How many messages, in how many parts (two or more). */
  readonly countInParts: (messages: number, parts: number) => string;
}

const partsAr = (n: number) => (n === 2 ? 'جزأين' : n <= 10 ? `${n} أجزاء` : `${n} جزءًا`);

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
