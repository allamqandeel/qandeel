/**
 * PROPOSED copy - not approved - Product Copy Gate.
 *
 * ISR-01 S1-D — the words of the person's own deletion of a topic, a Reading and a conversation, in ONE place. Arabic is
 * authoritative and written first. Every NEW row below is PROPOSED: none is approved, and the Product Copy Gate decides
 * them word for word before this can close.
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
  status: 'PROPOSED — not approved — Product Copy Gate (ISR-01 S1-D): 7 new rows PROPOSED (deleteOpenConversationConfirm: DEC-15); 4 rows REUSE approved wording',
  proposed: ['deleteTopic', 'deleteTopicConfirm', 'deleteReading', 'deleteReadingConfirm', 'deleteConversation', 'deleteConversationConfirm', 'deleteOpenConversationConfirm'],
  approved: [],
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
  /** The confirming act. REUSED. */
  readonly confirm: string;
  readonly cancel: string;
  /** The deletion was not known to happen; the item stays. REUSED. */
  readonly failed: string;
  /** The confirming act after a failure: the SAME deletion, sent again. REUSED. */
  readonly tryAgain: string;
}

type Proposed = Pick<UnderstandingDeletionCopy, (typeof UNDERSTANDING_DELETION_COPY_GATE.proposed)[number]>;

const AR: Proposed = Object.freeze({
  deleteTopic: 'حذف الموضوع', // PROPOSED — not approved — Product Copy Gate
  deleteTopicConfirm: 'حذف هذا الموضوع؟ لا يمكن التراجع عن الحذف.', // PROPOSED — not approved — Product Copy Gate
  deleteReading: 'حذف القراءة', // PROPOSED — not approved — Product Copy Gate
  deleteReadingConfirm: 'حذف هذه القراءة؟ لا يمكن التراجع عن الحذف.', // PROPOSED — not approved — Product Copy Gate
  deleteConversation: 'حذف المحادثة', // PROPOSED — not approved — Product Copy Gate
  deleteConversationConfirm: 'حذف هذه المحادثة؟ سيُحذف معها ما فهمه قنديل منها وحدها. لا يمكن التراجع عن الحذف.', // PROPOSED — not approved — Product Copy Gate
  deleteOpenConversationConfirm: 'هذه المحادثة مفتوحة الآن. حذفها يُنهيها، ويُحذف معها ما فهمه قنديل منها وحدها. لا يمكن التراجع عن الحذف.', // PROPOSED — not approved — Product Copy Gate (DEC-15)
});

const EN: Proposed = Object.freeze({
  deleteTopic: 'Delete topic', // PROPOSED — not approved — Product Copy Gate
  deleteTopicConfirm: "Delete this topic? This can't be undone.", // PROPOSED — not approved — Product Copy Gate
  deleteReading: 'Delete Reading', // PROPOSED — not approved — Product Copy Gate
  deleteReadingConfirm: "Delete this Reading? This can't be undone.", // PROPOSED — not approved — Product Copy Gate
  deleteConversation: 'Delete conversation', // PROPOSED — not approved — Product Copy Gate
  deleteConversationConfirm: "Delete this conversation? What QANDEEL understood only from it is deleted with it. This can't be undone.", // PROPOSED — not approved — Product Copy Gate
  deleteOpenConversationConfirm: "This conversation is open now. Deleting it ends it, and what QANDEEL understood only from it is deleted with it. This can't be undone.", // PROPOSED — not approved — Product Copy Gate (DEC-15)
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
