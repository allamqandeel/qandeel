/**
 * RECOVERY-01 Task 9 — the ONE place the words of a prepared action beneath QANDEEL's reply are written.
 *
 * Fixed Arabic is simplified Modern Standard Arabic and gender-considerate (LANG-01): where a second-person verb would
 * mark gender, the row uses a noun or a passive form instead. Each row names what opens, never how it was decided.
 *
 *   APPROVED  — an existing Product Owner approval reused verbatim (its source named on the row);
 *   PROPOSED  — new in Task 9, not approved (Copy Gate rows MOB-T9-01 … MOB-T9-27 of the Task 9 implementation record;
 *               MOB-T9-24 … 27 added by the v1.2 Final Targeted Correction).
 *               v1.1 rows changed at the Product Owner's direction (MOB-T9-02, -06, -08, -09, -13) stay PROPOSED: the
 *               directive approved their objective, not yet their final words.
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
const T9_1 = 'RECOVERY-01 Task 9 v1.1 (PO directive §12, 2026-12-07); PROPOSED, not approved';
const T9_2 = 'RECOVERY-01 Task 9 v1.2 (PO directive v1.2 §3 / §7, 2026-12-07); PROPOSED, not approved';

export const REPLY_ACTION_LABEL_ROWS = Object.freeze({
  OPEN_CONVERSATIONS: { id: 'MOB-T9-01', ar: 'فتح المحادثات', en: 'Open conversations', status: 'PROPOSED', source: T9 },
  OPEN_CONVERSATION: { id: 'MOB-T9-16', ar: 'فتح المحادثة', en: 'Open the conversation', status: 'PROPOSED', source: T9_1 },
  OPEN_MY_WORLD: { id: 'MOB-T9-02', ar: 'فتح عالمي', en: 'Open My World', status: 'PROPOSED', source: T9_1 },
  OPEN_TOPIC: { id: 'MOB-T9-17', ar: 'فتح الموضوع في عالمي', en: 'Open the topic in My World', status: 'PROPOSED', source: T9_1 },
  OPEN_UNDERSTANDING: { id: 'MOB-T9-03', ar: 'فتح فهم قنديل', en: 'Open QANDEEL Understanding', status: 'PROPOSED', source: T9 },
  OPEN_REPLY_PREFERENCES: { id: 'MOB-T9-04', ar: 'فتح تفضيلات التعامل', en: 'Open Interaction Preferences', status: 'PROPOSED', source: T9 },
  OPEN_INTRODUCTIONS: { id: 'MOB-T9-05', ar: 'فتح التعارف', en: 'Open Introductions', status: 'PROPOSED', source: T9 },
  SHARED_WORLD_INVITE: { id: 'MOB-T9-06', ar: 'تجهيز عالم مشترك', en: 'Prepare a Shared World', status: 'PROPOSED', source: T9_1 },
  PUBLIC_DRAFT: { id: 'MOB-T9-07', ar: 'مراجعة المسودة المقترحة', en: 'Review the suggested draft', status: 'PROPOSED', source: T9 },
  // The established Replay words (RS-02 «فتح إعادة العرض» / "Open Replay", APPROVED); their use here is PROPOSED.
  REPLAY: { id: 'MOB-T9-08', ar: 'فتح إعادة العرض', en: 'Open Replay', status: 'PROPOSED', source: `${T9_1}; the RS-02 words reused` },
  VIDEO_EXPORT: { id: 'MOB-T9-09', ar: 'فتح إعادة العرض لإنشاء فيديو', en: 'Open Replay to create a video', status: 'PROPOSED', source: T9_1 },
} satisfies Record<ConversationReplyActionKind, Row>);

export const REPLY_ACTION_COPY_ROWS = Object.freeze({
  dismiss: { id: 'MOB-T9-10', ar: 'ليس الآن', en: 'Not now', status: 'PROPOSED', source: T9 },
  /** Before the field and value names, which are the APPROVED IP-IMP-01 rows. Only after the reader's confirmation (v1.2). */
  preferenceSaved: { id: 'MOB-T9-11', ar: 'حُفظ في تفضيلات التعامل:', en: 'Saved to Interaction Preferences:', status: 'PROPOSED', source: T9 },
  /** v1.2 (FIX-1): before the field and value names of a preference the reply proposed; nothing is changed yet. */
  preferenceProposed: { id: 'MOB-T9-24', ar: 'اقتراح لتفضيلات التعامل:', en: 'Suggested for Interaction Preferences:', status: 'PROPOSED', source: T9_2 },
  /** v1.2 (FIX-1): the control that saves it (beside «ليس الآن», MOB-T9-10). */
  savePreference: { id: 'MOB-T9-25', ar: 'حفظ', en: 'Save', status: 'PROPOSED', source: T9_2 },
  /** v1.2 (FIX-1): the confirmation came after a newer Settings choice, which stands. */
  preferenceStale: { id: 'MOB-T9-26', ar: 'لم يُحفظ: تغيّرت تفضيلات التعامل بعد هذا الاقتراح.', en: 'Not saved: Interaction Preferences changed after this suggestion.', status: 'PROPOSED', source: T9_2 },
  /** v1.2 (FIX-5): the reply tried to prepare something, and nothing was prepared. */
  notPrepared: { id: 'MOB-T9-27', ar: 'لم يُجهَّز شيء من هذا الرد.', en: 'Nothing was prepared from this reply.', status: 'PROPOSED', source: T9_2 },
  draftNotice: { id: 'MOB-T9-12', ar: 'اقتراح من قنديل، يمكن تعديله قبل أي خطوة.', en: 'A suggestion from QANDEEL; it can be edited before any step.', status: 'PROPOSED', source: T9 },
  inviteSuggestionNote: {
    id: 'MOB-T9-13',
    ar: 'اسم وغرض مقترحان من قنديل. لا يُرسلان مع الدعوة؛ يُحفظان هنا، وعند قبول الدعوة يُعرضان لاقتراحهما كإعدادات للعالم يتفق عليها أعضاؤه.',
    en: "QANDEEL's suggested name and purpose. They aren't sent with the invitation; they're kept here, and once it's accepted they're offered to propose as the World's settings, for its members to agree on.",
    status: 'PROPOSED', source: T9_1,
  },
  suggestedName: { id: 'MOB-T9-14', ar: 'الاسم المقترح', en: 'Suggested name', status: 'PROPOSED', source: T9 },
  suggestedPurpose: { id: 'MOB-T9-15', ar: 'الغرض المقترح', en: 'Suggested purpose', status: 'PROPOSED', source: T9 },
  /** A Replay part the reply named that the server could not find exactly: the reader chooses it. */
  choosePart: { id: 'MOB-T9-18', ar: 'اختيار الجزء لإعادة العرض', en: 'Choose the part to replay', status: 'PROPOSED', source: T9_1 },
  /** On the call screen, before the action's label: prepared, waiting for the call to end. */
  afterCall: { id: 'MOB-T9-19', ar: 'جاهز بعد المكالمة:', en: 'Ready after the call:', status: 'PROPOSED', source: T9_1 },
  /** Beside an action the reader opened before. */
  openedBefore: { id: 'MOB-T9-20', ar: 'فُتح من قبل', en: 'Opened before', status: 'PROPOSED', source: T9_1 },
  /** A kept Shared World suggestion while its invitation waits. */
  preparedWaiting: { id: 'MOB-T9-21', ar: 'اقتراح قنديل لعالم مشترك، محفوظ إلى أن تُقبل الدعوة.', en: "QANDEEL's suggestion for a Shared World, kept until the invitation is accepted.", status: 'PROPOSED', source: T9_1 },
  /** In the World the invitation produced, to the inviter only. */
  preparedReady: { id: 'MOB-T9-22', ar: 'لهذا العالم اسم وغرض اقترحهما قنديل، يمكن مراجعتهما ثم اقتراحهما على أعضائه.', en: 'QANDEEL suggested a name and purpose for this World; they can be reviewed, then proposed to its members.', status: 'PROPOSED', source: T9_1 },
  reviewSuggestion: { id: 'MOB-T9-23', ar: 'مراجعة الاقتراح', en: 'Review the suggestion', status: 'PROPOSED', source: T9_1 },
  notAvailable: { id: 'S4-01', ar: 'هذا غير متاح الآن.', en: "This isn't available right now.", status: 'APPROVED', source: 'S4-01 Product Copy Gate' },
  failed: { id: 'S4-01', ar: 'تعذّر ذلك الآن.', en: "That didn't work right now.", status: 'APPROVED', source: 'S4-01 Product Copy Gate' },
} satisfies Record<string, Row>);

export const REPLY_ACTION_COPY_GATE = Object.freeze({
  status: 'RECOVERY-01 TASK 9 — PRODUCT COPY GATE OPEN — every new or changed row PROPOSED; nothing approved by shipping',
  proposed: [...Object.values(REPLY_ACTION_LABEL_ROWS), ...Object.values(REPLY_ACTION_COPY_ROWS)].filter((row) => row.status === 'PROPOSED').map((row) => row.id),
});

export interface ReplyActionCopy {
  readonly label: Readonly<Record<ConversationReplyActionKind, string>>;
  readonly dismiss: string;
  readonly preferenceSaved: string;
  readonly preferenceProposed: string;
  readonly savePreference: string;
  readonly preferenceStale: string;
  readonly notPrepared: string;
  readonly draftNotice: string;
  readonly inviteSuggestionNote: string;
  readonly suggestedName: string;
  readonly suggestedPurpose: string;
  readonly choosePart: string;
  readonly afterCall: string;
  readonly openedBefore: string;
  readonly preparedWaiting: string;
  readonly preparedReady: string;
  readonly reviewSuggestion: string;
  readonly notAvailable: string;
  readonly failed: string;
}

const build = (language: ChromeLanguage): ReplyActionCopy => Object.freeze({
  label: Object.freeze(Object.fromEntries(Object.entries(REPLY_ACTION_LABEL_ROWS).map(([kind, row]) => [kind, row[language]])) as Record<ConversationReplyActionKind, string>),
  ...Object.fromEntries(Object.entries(REPLY_ACTION_COPY_ROWS).map(([key, row]) => [key, row[language]])) as Omit<ReplyActionCopy, 'label'>,
});
const AR = build('ar');
const EN = build('en');

/** The copy for one Product language. There is no default language. */
export function replyActionCopy(language: ChromeLanguage): ReplyActionCopy {
  return language === 'ar' ? AR : EN;
}
