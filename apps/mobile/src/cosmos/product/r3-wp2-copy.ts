/**
 * R3 WP2 — the few new words of the map, in both Product languages (Simplified Modern Standard Arabic, PO 2026-12-21).
 * The two Replay rows (`replayFromHere`, `notShownHere`, R3 WP6) are APPROVED by the Product Owner on 2027-01-01. Nothing else on the map is reworded.
 */
import type { ChromeLanguage } from '../../orientation-chrome';

export const R3_WP2_COPY_GATE = Object.freeze({ status: 'R3 WP2 PRODUCT COPY GATE — CLOSED — approved by the Product Owner (WP2 closure report §9; the two Replay rows on 2027-01-01)' } as const);

export interface R3Wp2Copy {
  readonly searchTopics: string;
  readonly searchField: string;
  readonly searchNone: string;
  readonly searchClose: string;
  readonly relatedTopics: string;
  /** Over the person's own words, said in another of their conversations, that a Reading rests on. */
  readonly wordsElsewhere: string;
  /** In an open topic whose own knowledge is still on its way to the phone: never read as 'nothing is known'. */
  readonly onItsWay: string;
  /** R3 WP6: under a topic, or under words a Reading rests on: the Replay of that conversation, started there. */
  readonly replayFromHere: string;
  /** R3 WP6: in a Replay of parts, as the presentation passes what was left out. */
  readonly notShownHere: string;
}
const WORDS: Readonly<Record<ChromeLanguage, R3Wp2Copy>> = {
  ar: { searchTopics: 'البحث في الموضوعات', searchField: 'اكتب اسم الموضوع', searchNone: 'لا يوجد موضوع بهذا الاسم.', searchClose: 'إغلاق البحث', relatedTopics: 'موضوعات مرتبطة', wordsElsewhere: 'من كلامك في محادثات أخرى', onItsWay: 'جارٍ تحميل تفاصيل الموضوع…', replayFromHere: 'إعادة العرض من هنا', notShownHere: 'جزء من المحادثة غير معروض هنا' },
  en: { searchTopics: 'Search topics', searchField: 'Type a topic name', searchNone: 'No topic has this name.', searchClose: 'Close search', relatedTopics: 'Related topics', wordsElsewhere: 'From your words in other conversations', onItsWay: 'Loading topic details…', replayFromHere: 'Replay from here', notShownHere: 'Part of the conversation is not shown here' },
};
export const r3Wp2Copy = (language: ChromeLanguage): R3Wp2Copy => WORDS[language];
