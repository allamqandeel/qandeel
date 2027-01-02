/**
 * W3-MEGA-U — the ONE place the «فهم قنديل» / ANDEEL Understanding surface's words are written.
 *
 * Frozen or approved, byte-for-byte:
 *   - «فهم قنديل» / ANDEEL Understanding — the surface and its entry (P1 §10; P4-C3 registry `understanding`, CANON);
 *   - «واضح» / Clear, «يتشكّل» / Taking shape, «يحتاج سياقًا أكثر» / Needs more to go on and «الثقة: {state}» /
 *     Confidence: {state} (P4-C4 §3 `confClear`, `confForming`, `confMore`, `confName`), and «يوجد تعارض» / Mixed
 *     (P4-C3R, `confMixed`);
 *   - «الأدلة» / Evidence, «التناقضات» / Contradictions, «البدائل» / Alternatives, «نقاط غير محسومة» / Unresolved
 *     points, «تطور التحليل» / Analysis evolution — the I-08A4 §9 detail names P1 §10 preserves;
 *   - «رجوع» / Back (P4-C4 `p3.back`) and «إعادة المحاولة» / Try again (VI-01 T03, APPROVED).
 *
 * TASK-APPROVED DELEGATED COPY (W3-MEGA-U §7.6, recorded in the implementation record): the six theme titles, the empty
 * and unavailable sentences, "talk to ANDEEL about this", its failure sentence, the discussion strip and the evolution
 * phrases, and (U3) the disagreement act, its two outcomes and the under-review words for P1 §11.4's own concept.
 * Plain, non-diagnostic, in ANDEEL's formal T1 register; none names a new Product concept.
 *
 * W3-CORR-U EXACT CORRECTIVE COPY (Product Owner, binding): «أوافق عليه الآن» / "I agree with this now" (the resolution
 * act) and «وافقت لاحقًا على هذا الفهم» / "You later agreed with this understanding" (its evolution sentence). A failed
 * resolution reuses the existing «تعذّر تسجيل رأيك.» / "Your view couldn't be recorded." — no third wording is invented.
 *
 * INTEL-TM-01 PRODUCT-OWNER-APPROVED COPY (Implementation Task Contract §6, 2026-10-10): the two evidence-change lines a
 * withheld understanding shows IN PLACE OF its statement. The Arabic is the Product Owner's, byte-for-byte; the English
 * is the WP0R2 natural equivalent, with the product name in its established «ANDEEL» form. Both describe a state, never
 * a process in progress, and neither names, quotes or hints at any Memory.
 *
 * PROTECTION & MEMORY CONTROL, PART 6 (Product Owner, 2026-12-28): `facts` is APPROVED in Arabic and English, byte-for-byte.
 * R3 WP7 (0343): `stopped` is PROPOSED to the Product Owner (2027-01-02) and is fixed when approved.
 * Leaving a correction reuses the approved «إلغاء» / "Cancel" (the conversation catalogue's).
 */
import type { ChromeLanguage } from '../orientation-chrome';
import type { UnderstandingConfidence, UnderstandingEvidenceChange, UnderstandingEvolutionKind, UnderstandingTheme } from '../runtime-entry';

export interface UnderstandingCopy {
  readonly name: string;
  readonly backName: string;
  readonly tryAgain: string;
  readonly theme: Readonly<Record<UnderstandingTheme, string>>;
  readonly confidence: Readonly<Record<UnderstandingConfidence, string>>;
  readonly confidenceName: (state: string) => string;
  readonly evidence: string;
  readonly contradictions: string;
  readonly alternatives: string;
  readonly unresolved: string;
  readonly evolution: string;
  readonly evolutionKind: Readonly<Record<UnderstandingEvolutionKind, string>>;
  readonly empty: string;
  readonly unavailable: string;
  readonly talk: string;
  readonly talkFailed: string;
  readonly discussing: (title: string) => string;
  readonly endDiscussion: string;
  readonly disagree: string;
  readonly disagreeRecorded: string;
  readonly disagreeFailed: string;
  /** W3-CORR-U: the reader's explicit agreement that resolves their own disagreement. */
  readonly agree: string;
  readonly underReview: string;
  readonly underReviewNote: string;
  /** INTEL-TM-01: shown, and announced, instead of a withheld statement. */
  readonly evidenceChange: Readonly<Record<Exclude<UnderstandingEvidenceChange, 'NONE'>, string>>;
  /** 0321: the facts ANDEEL keeps, and the reader's correction of one. */
  /** R3 WP4-B: the older facts. The word approved for the older conversations (CP-2, 2026-12-04). */
  readonly factsMore: string;
  readonly facts: Readonly<Record<'title' | 'correct' | 'field' | 'confirm' | 'saved' | 'changed' | 'failed' | 'empty', string>>;
  /** 0343: what ANDEEL does not rely on and has not erased, and the reader's two acts on it. */
  readonly stopped: Readonly<Record<'title' | 'note' | 'asked' | 'rely' | 'erase' | 'eraseQuestion' | 'eraseConfirm' | 'relied' | 'erased' | 'changed' | 'failed', string>>;
}

const AR: UnderstandingCopy = Object.freeze({
  name: 'فهم أنديل',
  backName: 'رجوع',
  tryAgain: 'إعادة المحاولة',
  theme: Object.freeze({
    YOU: 'عنك',
    RELATIONSHIPS: 'علاقاتك',
    WORK: 'عملك',
    DECISIONS: 'قراراتك',
    GOALS: 'أهدافك',
    HOW_WE_TALK: 'طريقة حديثنا',
  }),
  confidence: Object.freeze({
    CLEAR: 'واضح',
    TAKING_SHAPE: 'يتشكّل',
    MIXED: 'يوجد تعارض',
    NEEDS_MORE: 'يحتاج سياقًا أكثر',
  }),
  confidenceName: (state: string) => `الثقة: ${state}`,
  evidence: 'الأدلة',
  contradictions: 'التناقضات',
  alternatives: 'البدائل',
  unresolved: 'نقاط غير محسومة',
  evolution: 'تطور التحليل',
  evolutionKind: Object.freeze({
    FIRST_SEEN: 'بدأ أنديل يرى الأمر هكذا',
    SUPPORT_ADDED: 'أضاف كلامك ما يدعمه',
    CHALLENGE_ADDED: 'أضاف كلامك ما يعارضه',
    STRENGTHENED: 'ازداد وضوحًا',
    WEAKENED: 'ضعُف',
    BECAME_MIXED: 'ظهر فيه تعارض',
    WITHDRAWN: 'تركه أنديل جانبًا',
    RECONSIDERED: 'أعاد أنديل النظر فيه',
    YOU_DISAGREED: 'سُجّل رأيك المختلف',
    YOU_RESOLVED_DISAGREEMENT: 'وافقت لاحقًا على هذا الفهم',
  }),
  empty: 'لم يتكوّن لدى أنديل فهمٌ يعرضه بعد.',
  unavailable: 'تعذّر عرض فهم أنديل.',
  talk: 'الحديث مع أنديل عن هذا',
  talkFailed: 'تعذّر نقل هذا إلى المحادثة.',
  discussing: (title: string) => `الحديث عن: ${title}`,
  endDiscussion: 'إنهاء الحديث عن هذا',
  disagree: 'أراه بشكل مختلف',
  disagreeRecorded: 'سُجّل رأيك، وصار هذا الفهم قيد المراجعة.',
  disagreeFailed: 'تعذّر تسجيل رأيك.',
  agree: 'أوافق عليه الآن',
  underReview: 'قيد المراجعة',
  underReviewNote: 'أخذ أنديل برأيك، وهذا الفهم قيد المراجعة.',
  evidenceChange: Object.freeze({
    REVIEW_PENDING: 'هذا الاستنتاج يحتاج إلى مراجعة بعد تغيير معلومات كان يعتمد عليها.',
    NO_REMAINING_SUPPORT: 'لا توجد حاليًا معلومات مؤهلة تدعم هذا الاستنتاج، ولذلك لن يعتمد عليه أنديل.',
  }),
  factsMore: 'المزيد',
  facts: Object.freeze({
    title: 'ما يتذكره أنديل',
    correct: 'تصحيح',
    field: 'اكتب المعلومة الصحيحة',
    confirm: 'تأكيد',
    saved: 'تم حفظ التصحيح.',
    changed: 'تغيرت هذه المعلومة للتو. راجعها مرة أخرى.',
    failed: 'لم يُحفظ التصحيح. حاول مرة أخرى.',
    empty: 'لا توجد معلومات محفوظة لعرضها.',
  }),
  stopped: Object.freeze({
    title: 'ما لا يعتمد عليه أنديل الآن',
    note: 'لا يستخدم أنديل هذه المعلومات، لكنها لم تُمحَ.',
    asked: 'ما طلبت نسيانه:',
    rely: 'العودة إلى الاعتماد عليها',
    erase: 'محو نهائي',
    eraseQuestion: 'هل تريد محو هذه المعلومة نهائيًا؟ لا يمكن التراجع عن ذلك.',
    eraseConfirm: 'نعم، محو نهائي',
    relied: 'عاد أنديل إلى الاعتماد على هذه المعلومة.',
    erased: 'مُحيت المعلومة نهائيًا.',
    changed: 'تغيرت هذه المعلومة للتو، ولم يُنفَّذ الطلب.',
    failed: 'لم يُنفَّذ الطلب. حاول مرة أخرى.',
  }),
});

const EN: UnderstandingCopy = Object.freeze({
  name: 'ANDEEL Understanding',
  backName: 'Back',
  tryAgain: 'Try again',
  theme: Object.freeze({
    YOU: 'About you',
    RELATIONSHIPS: 'Your relationships',
    WORK: 'Your work',
    DECISIONS: 'Your decisions',
    GOALS: 'Your goals',
    HOW_WE_TALK: 'How we talk',
  }),
  confidence: Object.freeze({
    CLEAR: 'Clear',
    TAKING_SHAPE: 'Taking shape',
    MIXED: 'Mixed',
    NEEDS_MORE: 'Needs more to go on',
  }),
  confidenceName: (state: string) => `Confidence: ${state}`,
  evidence: 'Evidence',
  contradictions: 'Contradictions',
  alternatives: 'Alternatives',
  unresolved: 'Unresolved points',
  evolution: 'Analysis evolution',
  evolutionKind: Object.freeze({
    FIRST_SEEN: 'ANDEEL began to see it this way',
    SUPPORT_ADDED: 'Something you said supported it',
    CHALLENGE_ADDED: 'Something you said challenged it',
    STRENGTHENED: 'It grew clearer',
    WEAKENED: 'It grew weaker',
    BECAME_MIXED: 'It became mixed',
    WITHDRAWN: 'ANDEEL set it aside',
    RECONSIDERED: 'ANDEEL reconsidered it',
    YOU_DISAGREED: 'Your different view was noted',
    YOU_RESOLVED_DISAGREEMENT: 'You later agreed with this understanding',
  }),
  empty: "ANDEEL hasn't formed an understanding to show yet.",
  unavailable: "ANDEEL Understanding couldn't be shown.",
  talk: 'Talk to ANDEEL about this',
  talkFailed: "This couldn't be brought into the conversation.",
  discussing: (title: string) => `Talking about: ${title}`,
  endDiscussion: 'Stop talking about this',
  disagree: 'I see it differently',
  disagreeRecorded: 'Your view is noted. This understanding is now under review.',
  disagreeFailed: "Your view couldn't be recorded.",
  agree: 'I agree with this now',
  underReview: 'Under review',
  underReviewNote: 'ANDEEL took your view into account. This understanding is under review.',
  evidenceChange: Object.freeze({
    REVIEW_PENDING: 'This conclusion needs review after a change to information it relied on.',
    NO_REMAINING_SUPPORT: "No eligible information currently supports this conclusion, so ANDEEL won't rely on it.",
  }),
  factsMore: 'More',
  facts: Object.freeze({
    title: 'What ANDEEL remembers',
    correct: 'Correct',
    field: 'Enter the correct information',
    confirm: 'Confirm',
    saved: 'Correction saved.',
    changed: 'This information has changed. Please review it again.',
    failed: "Couldn't save the correction. Please try again.",
    empty: 'No saved information to display.',
  }),
  stopped: Object.freeze({
    title: 'What ANDEEL isn’t relying on now',
    note: 'ANDEEL doesn’t use these, but they haven’t been erased.',
    asked: 'What you asked to forget:',
    rely: 'Rely on it again',
    erase: 'Erase for good',
    eraseQuestion: 'Erase this for good? This can’t be undone.',
    eraseConfirm: 'Yes, erase for good',
    relied: 'ANDEEL is relying on this again.',
    erased: 'This has been erased for good.',
    changed: 'This just changed, so nothing was done.',
    failed: 'That didn’t go through. Try again.',
  }),
});

export function understandingCopy(language: ChromeLanguage): UnderstandingCopy {
  return language === 'ar' ? AR : EN;
}
