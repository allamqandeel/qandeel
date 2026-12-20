/**
 * PROVISIONAL — FOR PRODUCT OWNER REVIEW (ISR-01 Stage 3, D-S3-6). Not approved in either language: the Copy Gate is
 * docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_COPY_GATE_v1.md. Shown only behind the server
 * flag ANDEEL_KNOWLEDGE_CORRECTIONS (off by default), so no person sees a provisional word before the gate closes.
 *
 * ISR-01 Stage 3 (contract §2.5) — the words of the person's corrections of their topics and of the quiet notes, in ONE
 * place. Arabic is authoritative and written first. Plain and honest: what will happen, that it can be undone, and - when
 * nothing changed - that it could not be done now; never a success sentence (the topic simply changes on the screen).
 *
 * REUSED rows are read from their own modules, never copied, exactly as approved there:
 *   - cancel    «إلغاء» / "Cancel"                            — COSMOS E-2 Slice B, reused S4-01 (`conversationCatalogCopy().cancel`)
 *   - failed    «تعذّر ذلك الآن.» / "That didn't work right now." — S4-01 Product Copy Gate (`sharedCopy().actionUnavailable`)
 *   - tryAgain  «إعادة المحاولة» / "Try again"                  — VI-01 T03, frozen (`conversationCatalogCopy().tryAgain`)
 */
import type { ChromeLanguage } from '../orientation-chrome';
import { sharedCopy } from '../shared-world/copy';
import { conversationCatalogCopy } from './catalog/copy';

export const KNOWLEDGE_CORRECTIONS_COPY_GATE = {
  status: 'PROVISIONAL — FOR PRODUCT OWNER REVIEW (ISR-01 Stage 3, D-S3-6): 15 new rows, Arabic and English both proposed; 3 rows REUSE approved wording',
  arabicApproved: [],
  englishApproved: [],
  proposed: ['notATopic', 'notATopicConfirm', 'sameAs', 'sameAsChoose', 'sameAsConfirm', 'confirm', 'undo', 'notNow', 'noteMerged', 'noteSplit',
    'noteRetired', 'noteReinstated', 'noteSeen', 'removedByYou', 'unnamedTopic'],
  reused: ['cancel', 'failed', 'tryAgain'],
} as const;

export interface KnowledgeCorrectionsCopy {
  /** The act on a topic's PEEK: this is not a topic of my life. */
  readonly notATopic: string;
  readonly notATopicConfirm: string;
  /** The act on a topic's PEEK: this is the same matter as another of my topics. */
  readonly sameAs: string;
  readonly sameAsChoose: string;
  readonly sameAsConfirm: (other: string) => string;
  /** The confirming act of a correction. */
  readonly confirm: string;
  /** Undo a correction (the person's own, or ANDEEL's noted one): reinstate the topic. */
  readonly undo: string;
  /** The server answered and nothing changed. */
  readonly notNow: string;
  /** The quiet notes: what ANDEEL changed on its own. */
  readonly noteMerged: (topic: string, other: string) => string;
  readonly noteSplit: (topic: string, other: string) => string;
  readonly noteRetired: (topic: string) => string;
  readonly noteReinstated: (topic: string) => string;
  /** The person saw the note. */
  readonly noteSeen: string;
  /** The person's own not-a-topic, with its undo, while the map is open. */
  readonly removedByYou: (topic: string) => string;
  /** A topic named in a note that has no name now. */
  readonly unnamedTopic: string;
  readonly cancel: string;
  readonly failed: string;
  readonly tryAgain: string;
}

type ProposedRows = Omit<KnowledgeCorrectionsCopy, 'cancel' | 'failed' | 'tryAgain'>;

const AR: ProposedRows = Object.freeze({
  notATopic: 'ليس موضوعًا', // PROVISIONAL
  notATopicConfirm: 'لن يظهر هذا بعد الآن كموضوع من مواضيعك. يمكنك التراجع.', // PROVISIONAL
  sameAs: 'نفس موضوع آخر', // PROVISIONAL
  sameAsChoose: 'أيّ موضوع؟', // PROVISIONAL
  sameAsConfirm: (other: string) => `سيصبح هذا الموضوع و«${other}» موضوعًا واحدًا. يمكنك التراجع.`, // PROVISIONAL
  confirm: 'تأكيد', // PROVISIONAL
  undo: 'تراجع', // PROVISIONAL
  notNow: 'لا يمكن ذلك الآن.', // PROVISIONAL
  noteMerged: (topic: string, other: string) => `جمع أنديل «${topic}» مع «${other}».`, // PROVISIONAL
  noteSplit: (topic: string, other: string) => `فصل أنديل «${topic}» عن «${other}».`, // PROVISIONAL
  noteRetired: (topic: string) => `لم يعد أنديل يعدّ «${topic}» موضوعًا.`, // PROVISIONAL
  noteReinstated: (topic: string) => `أعاد أنديل «${topic}» موضوعًا.`, // PROVISIONAL
  noteSeen: 'تم', // PROVISIONAL
  removedByYou: (topic: string) => `أزلت «${topic}» من مواضيعك.`, // PROVISIONAL
  unnamedTopic: 'موضوع بلا اسم', // PROVISIONAL
});

const EN: ProposedRows = Object.freeze({
  notATopic: 'Not a topic', // PROVISIONAL
  notATopicConfirm: "This will no longer show as one of your topics. You can undo this.", // PROVISIONAL
  sameAs: 'Same as another topic', // PROVISIONAL
  sameAsChoose: 'Which topic?', // PROVISIONAL
  sameAsConfirm: (other: string) => `This topic and “${other}” will become one topic. You can undo this.`, // PROVISIONAL
  confirm: 'Confirm', // PROVISIONAL
  undo: 'Undo', // PROVISIONAL
  notNow: "That can't be done right now.", // PROVISIONAL
  noteMerged: (topic: string, other: string) => `ANDEEL put “${topic}” together with “${other}”.`, // PROVISIONAL
  noteSplit: (topic: string, other: string) => `ANDEEL separated “${topic}” from “${other}”.`, // PROVISIONAL
  noteRetired: (topic: string) => `ANDEEL no longer treats “${topic}” as a topic.`, // PROVISIONAL
  noteReinstated: (topic: string) => `ANDEEL brought back “${topic}” as a topic.`, // PROVISIONAL
  noteSeen: 'OK', // PROVISIONAL
  removedByYou: (topic: string) => `You removed “${topic}” from your topics.`, // PROVISIONAL
  unnamedTopic: 'an unnamed topic', // PROVISIONAL
});

/** The copy for one Product language. There is no default language. */
export function knowledgeCorrectionsCopy(language: ChromeLanguage): KnowledgeCorrectionsCopy {
  const catalog = conversationCatalogCopy(language);
  return Object.freeze({
    ...(language === 'ar' ? AR : EN),
    cancel: catalog.cancel, // REUSED — COSMOS E-2 Slice B (S4-01 wording)
    failed: sharedCopy(language).actionUnavailable, // REUSED — S4-01 Product Copy Gate
    tryAgain: catalog.tryAgain, // REUSED — VI-01 T03 (frozen)
  });
}
