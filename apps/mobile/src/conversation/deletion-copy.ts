/**
 * ARABIC APPROVED — PO Final Decisions & G2 Closure Directions, 2026-12-15 (DEC-22). ENGLISH APPROVED verbatim — the
 * Product Owner, 2026-12-15 (DEC-22 English).
 *
 * ISR-01 S1-D — the words of the person's own deletion of a topic, a Reading and a conversation, in ONE place. Arabic is
 * authoritative and written first. ISR-01 ARC 1 G2 Closure (DEC-22): the Arabic of every NEW row below is APPROVED verbatim
 * by the Product Owner (DEC-22 rows 1-7 and 30); the English of every new row is APPROVED verbatim by the Product Owner
 * (2026-12-15, "All 31 English DEC-22 strings are APPROVED verbatim").
 *
 * DEC-22 row 30 (B-5, migration 0254): the conversation's deletion erases its Replay video; the copies saved to the phone or
 * shared outside QANDEEL cannot be. `videoCopiesOutside` says so with both conversation deletion confirmations. The phone
 * holds no per-conversation record of a saved or shared video (the delivery evidence is the server's, and a lower bound),
 * so the sentence is shown with every conversation deletion; it is true of every conversation.
 *
 * Plain and honest, and nothing more than what is true: the item is deleted, and the deletion cannot be undone. A
 * conversation's confirmation also says that what QANDEEL understood only from it goes with it. The open conversation's
 * own confirmation (ISR-01 Final Corrective Round, DEC-15) also says that it ends: the conversation, and a call on it, close
 * through the server's own end path before the deletion. No legal text is restated
 * here (what a deletion cannot recall from an external provider belongs to the consent text), no success sentence is
 * drawn (the item simply leaves the screen), and nothing promises more.
 *
 * REUSED rows are read from their own modules, never copied, exactly as approved there:
 *   - confirm   «حذف» / "Delete"                              — S6-06 Copy Gate PD-30 (`introductionSharingCopy().deleteShare`)
 *   - cancel    «إلغاء» / "Cancel"                            — COSMOS E-2 Slice B, reused S4-01 (`conversationCatalogCopy().cancel`)
 *   - failed    «تعذّر ذلك الآن.» / "That didn't work right now." — S4-01 Product Copy Gate (`sharedCopy().actionUnavailable`)
 *   - tryAgain  «إعادة المحاولة» / "Try again"                  — VI-01 T03, frozen (`conversationCatalogCopy().tryAgain`)
 */
import { introductionSharingCopy } from '../introductions/introduction-sharing-copy';
import type { ChromeLanguage } from '../orientation-chrome';
import { sharedCopy } from '../shared-world/copy';
import { conversationCatalogCopy } from './catalog/copy';

export const UNDERSTANDING_DELETION_COPY_GATE = {
  status: 'ARABIC APPROVED (PO Final Decisions & G2 Closure Directions, 2026-12-15; DEC-22 rows 1-7, 30) · ENGLISH APPROVED (PO, 2026-12-15; DEC-22 English, verbatim) — Product Copy Gate (ISR-01 S1-D): 8 new rows (deleteOpenConversationConfirm: DEC-15; videoCopiesOutside: B-5); 4 rows REUSE approved wording',
  approvedSource: 'PO Final Decisions & G2 Closure Directions, 2026-12-15',
  arabicApproved: ['deleteTopic', 'deleteTopicConfirm', 'deleteReading', 'deleteReadingConfirm', 'deleteConversation', 'deleteConversationConfirm', 'deleteOpenConversationConfirm', 'videoCopiesOutside'],
  englishProposed: [],
  englishApproved: ['deleteTopic', 'deleteTopicConfirm', 'deleteReading', 'deleteReadingConfirm', 'deleteConversation', 'deleteConversationConfirm', 'deleteOpenConversationConfirm', 'videoCopiesOutside'],
  /** The row numbers of the DEC-22 copy message. */
  dec22Rows: { deleteTopic: 1, deleteTopicConfirm: 2, deleteReading: 3, deleteReadingConfirm: 4, deleteConversation: 5, deleteConversationConfirm: 6, deleteOpenConversationConfirm: 7, videoCopiesOutside: 30 },
  reused: ['confirm', 'cancel', 'failed', 'tryAgain'],
} as const;

export interface UnderstandingDeletionCopy {
  /** The act on a topic's PEEK that asks to delete the topic. */
  readonly deleteTopic: string;
  readonly deleteTopicConfirm: string;
  /** The act on an opened Reading that asks to delete it. */
  readonly deleteReading: string;
  readonly deleteReadingConfirm: string;
  /** The act on a conversation's catalog row (its accessible name; the visible word is `confirm`). */
  readonly deleteConversation: string;
  readonly deleteConversationConfirm: string;
  /** ISR-01 Final Corrective Round (DEC-15): the confirmation for the conversation open now, which ends before it is deleted. */
  readonly deleteOpenConversationConfirm: string;
  /** DEC-22 row 30 (B-5): with both conversation confirmations - the video copies outside QANDEEL are not deleted. */
  readonly videoCopiesOutside: string;
  /** The confirming act. REUSED. */
  readonly confirm: string;
  readonly cancel: string;
  /** The deletion was not known to happen; the item stays. REUSED. */
  readonly failed: string;
  /** The confirming act after a failure: the SAME deletion, sent again. REUSED. */
  readonly tryAgain: string;
}

type GateRows = Pick<UnderstandingDeletionCopy, (typeof UNDERSTANDING_DELETION_COPY_GATE.arabicApproved)[number]>;

const AR: GateRows = Object.freeze({
  deleteTopic: 'حذف الموضوع', // APPROVED (Arabic) — PO Final Decisions & G2 Closure Directions, 2026-12-15 — DEC-22 row 1
  deleteTopicConfirm: 'حذف هذا الموضوع؟ لا يمكن التراجع عن الحذف.', // APPROVED (Arabic) — DEC-22 row 2
  deleteReading: 'حذف القراءة', // APPROVED (Arabic) — DEC-22 row 3
  deleteReadingConfirm: 'حذف هذه القراءة؟ لا يمكن التراجع عن الحذف.', // APPROVED (Arabic) — DEC-22 row 4
  deleteConversation: 'حذف المحادثة', // APPROVED (Arabic) — DEC-22 row 5
  deleteConversationConfirm: 'حذف هذه المحادثة؟ سيُحذف معها ما فهمه قنديل منها وحدها. لا يمكن التراجع عن الحذف.', // APPROVED (Arabic) — DEC-22 row 6
  deleteOpenConversationConfirm: 'هذه المحادثة مفتوحة الآن. حذفها يُنهيها، ويُحذف معها ما فهمه قنديل منها وحدها. لا يمكن التراجع عن الحذف.', // APPROVED (Arabic) — DEC-22 row 7 (DEC-15)
  videoCopiesOutside: 'الفيديوهات التي حفظتها على هاتفك أو شاركتها خارج قنديل لا يمكن لقنديل حذفها.', // APPROVED (Arabic) — DEC-22 row 30 (B-5)
});

const EN: GateRows = Object.freeze({
  deleteTopic: 'Delete topic', // APPROVED (English) — DEC-22 English, 2026-12-15 (row 1)
  deleteTopicConfirm: "Delete this topic? This can't be undone.", // APPROVED (English) — DEC-22 English, 2026-12-15 (row 2)
  deleteReading: 'Delete Reading', // APPROVED (English) — DEC-22 English, 2026-12-15 (row 3)
  deleteReadingConfirm: "Delete this Reading? This can't be undone.", // APPROVED (English) — DEC-22 English, 2026-12-15 (row 4)
  deleteConversation: 'Delete conversation', // APPROVED (English) — DEC-22 English, 2026-12-15 (row 5)
  deleteConversationConfirm: "Delete this conversation? What QANDEEL understood only from it is deleted with it. This can't be undone.", // APPROVED (English) — DEC-22 English, 2026-12-15 (row 6)
  deleteOpenConversationConfirm: "This conversation is open now. Deleting it ends it, and what QANDEEL understood only from it is deleted with it. This can't be undone.", // APPROVED (English) — DEC-22 English, 2026-12-15 (row 7, DEC-15)
  videoCopiesOutside: "Videos you saved to your phone or shared outside QANDEEL can't be deleted by QANDEEL.", // APPROVED (English) — DEC-22 English, 2026-12-15 (row 30, B-5)
});

/** The copy for one Product language. There is no default language. */
export function understandingDeletionCopy(language: ChromeLanguage): UnderstandingDeletionCopy {
  const catalog = conversationCatalogCopy(language);
  return Object.freeze({
    ...(language === 'ar' ? AR : EN),
    confirm: introductionSharingCopy(language).deleteShare, // REUSED — S6-06 Copy Gate PD-30
    cancel: catalog.cancel, // REUSED — COSMOS E-2 Slice B (S4-01 wording)
    failed: sharedCopy(language).actionUnavailable, // REUSED — S4-01 Product Copy Gate
    tryAgain: catalog.tryAgain, // REUSED — VI-01 T03 (frozen)
  });
}
