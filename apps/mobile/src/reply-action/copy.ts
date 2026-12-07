/**
 * RECOVERY-01 Task 9 — the ONE place the words of a prepared action beneath QANDEEL's reply are written.
 *
 * Fixed Arabic is simplified Modern Standard Arabic and gender-considerate (LANG-01): where a second-person verb would
 * mark gender, the row uses a noun or a passive form instead. Each row names what opens, never how it was decided.
 *
 *   APPROVED  — an existing Product Owner approval reused verbatim (its source named on the row);
 *   PROPOSED  — new in Task 9, not approved (Copy Gate rows MOB-T9-01 … MOB-T9-15 of the Task 9 implementation record).
 *
 * Deliberately absent: any server word, kind name, status value or engineering term; any word saying the action was
 * performed — opening only shows the existing surface, where the reader decides.
 */
import type { ChromeLanguage } from '../orientation-chrome';
import type { ConversationReplyActionKind } from '../runtime-entry';

export type ReplyActionCopyStatus = 'APPROVED' | 'PROPOSED';

interface Row {
  readonly id: string;
  readonly ar: string;
  readonly en: string;
  readonly status: ReplyActionCopyStatus;
  readonly source: string;
}

const T9 = 'RECOVERY-01 Task 9; PROPOSED, not approved';

export const REPLY_ACTION_LABEL_ROWS = Object.freeze({
  OPEN_CONVERSATIONS: { id: 'MOB-T9-01', ar: 'فتح المحادثات', en: 'Open conversations', status: 'PROPOSED', source: T9 },
  OPEN_MY_WORLD: { id: 'MOB-T9-02', ar: 'فتح عالمي الخاص', en: 'Open My World', status: 'PROPOSED', source: T9 },
  OPEN_UNDERSTANDING: { id: 'MOB-T9-03', ar: 'فتح فهم قنديل', en: 'Open QANDEEL Understanding', status: 'PROPOSED', source: T9 },
  OPEN_REPLY_PREFERENCES: { id: 'MOB-T9-04', ar: 'فتح تفضيلات التعامل', en: 'Open Interaction Preferences', status: 'PROPOSED', source: T9 },
  OPEN_INTRODUCTIONS: { id: 'MOB-T9-05', ar: 'فتح التعارف', en: 'Open Introductions', status: 'PROPOSED', source: T9 },
  SHARED_WORLD_INVITE: { id: 'MOB-T9-06', ar: 'مراجعة الدعوة المقترحة', en: 'Review the suggested invitation', status: 'PROPOSED', source: T9 },
  PUBLIC_DRAFT: { id: 'MOB-T9-07', ar: 'مراجعة المسودة المقترحة', en: 'Review the suggested draft', status: 'PROPOSED', source: T9 },
  REPLAY: { id: 'MOB-T9-08', ar: 'مشاهدة إعادة العرض', en: 'Watch the Replay', status: 'PROPOSED', source: T9 },
  VIDEO_EXPORT: { id: 'MOB-T9-09', ar: 'تجهيز الفيديو', en: 'Prepare the video', status: 'PROPOSED', source: T9 },
} satisfies Record<ConversationReplyActionKind, Row>);

export const REPLY_ACTION_COPY_ROWS = Object.freeze({
  dismiss: { id: 'MOB-T9-10', ar: 'ليس الآن', en: 'Not now', status: 'PROPOSED', source: T9 },
  /** Before the field and value names, which are the APPROVED IP-IMP-01 rows. */
  preferenceSaved: { id: 'MOB-T9-11', ar: 'حُفظ في تفضيلات التعامل:', en: 'Saved to Interaction Preferences:', status: 'PROPOSED', source: T9 },
  draftNotice: { id: 'MOB-T9-12', ar: 'اقتراح من قنديل، يمكن تعديله قبل أي خطوة.', en: 'A suggestion from QANDEEL; it can be edited before any step.', status: 'PROPOSED', source: T9 },
  inviteSuggestionNote: { id: 'MOB-T9-13', ar: 'اسم وغرض مقترحان من قنديل. لا يُرسلان مع الدعوة؛ يمكن اقتراحهما داخل العالم بعد أن يبدأ، ويتفق عليهما أعضاؤه.', en: "QANDEEL's suggested name and purpose. They aren't sent with the invitation; they can be proposed inside the World once it begins, and its members agree on them.", status: 'PROPOSED', source: T9 },
  suggestedName: { id: 'MOB-T9-14', ar: 'الاسم المقترح', en: 'Suggested name', status: 'PROPOSED', source: T9 },
  suggestedPurpose: { id: 'MOB-T9-15', ar: 'الغرض المقترح', en: 'Suggested purpose', status: 'PROPOSED', source: T9 },
  notAvailable: { id: 'S4-01', ar: 'هذا غير متاح الآن.', en: "This isn't available right now.", status: 'APPROVED', source: 'S4-01 Product Copy Gate' },
  failed: { id: 'S4-01', ar: 'تعذّر ذلك الآن.', en: "That didn't work right now.", status: 'APPROVED', source: 'S4-01 Product Copy Gate' },
} satisfies Record<string, Row>);

export const REPLY_ACTION_COPY_GATE = Object.freeze({
  status: 'RECOVERY-01 TASK 9 — PRODUCT COPY GATE OPEN — every new row PROPOSED; nothing approved by shipping',
  proposed: [...Object.values(REPLY_ACTION_LABEL_ROWS), ...Object.values(REPLY_ACTION_COPY_ROWS)].filter((row) => row.status === 'PROPOSED').map((row) => row.id),
});

export interface ReplyActionCopy {
  readonly label: Readonly<Record<ConversationReplyActionKind, string>>;
  readonly dismiss: string;
  readonly preferenceSaved: string;
  readonly draftNotice: string;
  readonly inviteSuggestionNote: string;
  readonly suggestedName: string;
  readonly suggestedPurpose: string;
  readonly notAvailable: string;
  readonly failed: string;
}

const build = (language: ChromeLanguage): ReplyActionCopy => Object.freeze({
  label: Object.freeze(Object.fromEntries(Object.entries(REPLY_ACTION_LABEL_ROWS).map(([kind, row]) => [kind, row[language]])) as Record<ConversationReplyActionKind, string>),
  dismiss: REPLY_ACTION_COPY_ROWS.dismiss[language],
  preferenceSaved: REPLY_ACTION_COPY_ROWS.preferenceSaved[language],
  draftNotice: REPLY_ACTION_COPY_ROWS.draftNotice[language],
  inviteSuggestionNote: REPLY_ACTION_COPY_ROWS.inviteSuggestionNote[language],
  suggestedName: REPLY_ACTION_COPY_ROWS.suggestedName[language],
  suggestedPurpose: REPLY_ACTION_COPY_ROWS.suggestedPurpose[language],
  notAvailable: REPLY_ACTION_COPY_ROWS.notAvailable[language],
  failed: REPLY_ACTION_COPY_ROWS.failed[language],
});
const AR = build('ar');
const EN = build('en');

/** The copy for one Product language. There is no default language. */
export function replyActionCopy(language: ChromeLanguage): ReplyActionCopy {
  return language === 'ar' ? AR : EN;
}
