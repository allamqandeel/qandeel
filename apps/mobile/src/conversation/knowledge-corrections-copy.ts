/**
 * PROVISIONAL — FOR PRODUCT OWNER REVIEW (ISR-01 Stage 3, D-S3-6). Not approved in either language: the Copy Gate is
 * docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_COPY_GATE_v1.md. Shown only behind the server
 * flag ANDEEL_KNOWLEDGE_CORRECTIONS (off by default), so no person sees a provisional word before the gate closes.
 *
 * ISR-01 Stage 3 (contract §2.5) — the words of the person's corrections of their topics and of the quiet notes, in ONE
 * place. Arabic is authoritative and written first. Plain and honest: what will happen, that it can be undone, and - when
 * nothing changed - that it could not be done now; never a success sentence (the topic simply changes on the screen).
 *
 * Stage 3 amendment 4 (2026-12-20): the Copy Gate's approved principles - "you can undo this" only where the operation can
 * be reinstated (not-a-topic, merge; never split or move); a stale answer has its own natural sentence; no technical
 * terms; no unnecessary notifications.
 *
 * PO decision 2026-12-21: the Egyptian colloquial wording is REJECTED. Fixed UI strings, controls, confirmations and
 * notifications use concise, natural, accessible Simplified Modern Standard Arabic (principle 3). The merge confirmation
 * (sameAsConfirm) no longer promises an undo in either language, because the person's own merge has no on-screen undo.
 * The earlier proposals (first, then Egyptian) are kept in the Copy Gate document as history; every row stays
 * PROVISIONAL until the PO approves it.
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
  status: 'PROVISIONAL — FOR PRODUCT OWNER REVIEW (ISR-01 Stage 3, D-S3-6): 23 new rows (8 NEW in amendment 4), Arabic (Simplified MSA, PO 2026-12-21) and English both proposed; 3 rows REUSE approved wording',
  arabicApproved: [],
  englishApproved: [],
  proposed: ['notATopic', 'notATopicConfirm', 'sameAs', 'sameAsChoose', 'sameAsConfirm', 'confirm', 'undo', 'notNow', 'noteMerged', 'noteSplit',
    'noteRetired', 'noteReinstated', 'noteSeen', 'removedByYou', 'unnamedTopic', 'split', 'move', 'chooseParts', 'splitName', 'splitConfirm',
    'moveChoose', 'moveConfirm', 'stale'],
  /** Stage 3 contract §7 amendment 4 (World correction controls, lane D): the rows added for split, move and the stale answer. */
  newInAmendment4: ['split', 'move', 'chooseParts', 'splitName', 'splitConfirm', 'moveChoose', 'moveConfirm', 'stale'],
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
  /**
   * Amendment 4 (World correction controls). The acts on a topic's PEEK that choose some of its parts: keep them apart as a
   * topic of their own (split), or take them to another of the person's topics (move). Neither promises an undo: neither
   * can be reinstated (an undo is offered only where the operation can be: not-a-topic and merge).
   */
  readonly split: string;
  readonly move: string;
  /** Above the topic's parts (the person's own words in it), chosen one or more. */
  readonly chooseParts: string;
  /** The optional name field of a split (its label and placeholder): left empty, ANDEEL names the new topic later. */
  readonly splitName: string;
  readonly splitConfirm: string;
  readonly moveChoose: string;
  readonly moveConfirm: (other: string) => string;
  /** The topic changed since it was shown (REVISION_BASIS_STALE): nothing changed; it is shown again. */
  readonly stale: string;
  readonly cancel: string;
  readonly failed: string;
  readonly tryAgain: string;
}

type ProposedRows = Omit<KnowledgeCorrectionsCopy, 'cancel' | 'failed' | 'tryAgain'>;

const AR: ProposedRows = Object.freeze({
  notATopic: 'هذا ليس موضوعًا', // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  notATopicConfirm: 'لن يظهر هذا بعد الآن ضمن موضوعاتك. يمكنك التراجع.', // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  sameAs: 'هذا نفس موضوع آخر', // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  sameAsChoose: 'أي موضوع؟', // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  sameAsConfirm: (other: string) => `سيصبح هذا الموضوع و«${other}» موضوعًا واحدًا.`, // PROVISIONAL — Simplified MSA revision (PO 2026-12-21); no undo promise: the person's own merge has no on-screen undo
  confirm: 'تأكيد', // PROVISIONAL
  undo: 'تراجع', // PROVISIONAL
  notNow: 'لا يمكن فعل ذلك الآن.', // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  noteMerged: (topic: string, other: string) => `جمع أنديل «${topic}» مع «${other}».`, // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  noteSplit: (topic: string, other: string) => `فصل أنديل «${topic}» عن «${other}».`, // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  noteRetired: (topic: string) => `لم يعد أنديل يعتبر «${topic}» موضوعًا.`, // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  noteReinstated: (topic: string) => `أعاد أنديل «${topic}» إلى موضوعاتك.`, // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  noteSeen: 'تم', // PROVISIONAL
  removedByYou: (topic: string) => `أزلت «${topic}» من موضوعاتك.`, // PROVISIONAL — Simplified MSA revision (PO 2026-12-21)
  unnamedTopic: 'موضوع بلا اسم', // PROVISIONAL
  split: 'فصل جزء', // PROVISIONAL — NEW in amendment 4; Simplified MSA revision (PO 2026-12-21)
  move: 'نقل جزء', // PROVISIONAL — NEW in amendment 4; Simplified MSA revision (PO 2026-12-21)
  chooseParts: 'اختر الأجزاء', // PROVISIONAL — NEW in amendment 4; Simplified MSA revision (PO 2026-12-21)
  splitName: 'اسم الموضوع الجديد (اختياري)', // PROVISIONAL — NEW in amendment 4; Simplified MSA revision (PO 2026-12-21)
  splitConfirm: 'ستصبح الأجزاء التي اخترتها موضوعًا مستقلًا.', // PROVISIONAL — NEW in amendment 4; Simplified MSA revision (PO 2026-12-21)
  moveChoose: 'إلى أي موضوع تنتقل؟', // PROVISIONAL — NEW in amendment 4; Simplified MSA revision (PO 2026-12-21)
  moveConfirm: (other: string) => `ستنتقل الأجزاء التي اخترتها إلى «${other}».`, // PROVISIONAL — NEW in amendment 4; Simplified MSA revision (PO 2026-12-21)
  stale: 'تغير هذا الموضوع قبل قليل. انظر إليه مرة أخرى.', // PROVISIONAL — NEW in amendment 4; Simplified MSA revision (PO 2026-12-21)
});

const EN: ProposedRows = Object.freeze({
  notATopic: 'Not a topic', // PROVISIONAL
  notATopicConfirm: "This will no longer show as one of your topics. You can undo this.", // PROVISIONAL
  sameAs: 'Same as another topic', // PROVISIONAL
  sameAsChoose: 'Which topic?', // PROVISIONAL
  sameAsConfirm: (other: string) => `This topic and “${other}” will become one topic.`, // PROVISIONAL — no undo promise (PO 2026-12-21)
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
  split: 'Separate a part', // PROVISIONAL — NEW in amendment 4
  move: 'Move a part', // PROVISIONAL — NEW in amendment 4
  chooseParts: 'Choose the parts', // PROVISIONAL — NEW in amendment 4
  splitName: 'A name for the new topic (optional)', // PROVISIONAL — NEW in amendment 4
  splitConfirm: 'The parts you chose will become a topic of their own.', // PROVISIONAL — NEW in amendment 4
  moveChoose: 'Which topic do they go to?', // PROVISIONAL — NEW in amendment 4
  moveConfirm: (other: string) => `The parts you chose will move to “${other}”.`, // PROVISIONAL — NEW in amendment 4
  stale: 'This topic just changed. Take another look.', // PROVISIONAL — NEW in amendment 4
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
