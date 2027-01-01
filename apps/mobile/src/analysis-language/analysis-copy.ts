/**
 * W1A-01 correction pass — the ONE place the Analysis depth's temporal, timeline and map-accessibility
 * words are written.
 *
 * Every string below is exactly as the Product Owner approved it in the W1A-01 Analysis-language
 * package (`docs/e2e/QANDEEL_W1A01_IMPLEMENTATION_RECORD_v1.md` §10.1 records it verbatim), or is the
 * already-approved T-08 / P4-C4 wording for the same fact. Nothing is paraphrased, translated on the
 * fly or composed from engineering vocabulary, and no internal identifier, enum token, Session
 * Position label or fixture id ever reaches a reader through this module.
 *
 * It is a leaf: it imports nothing, so the T-04 map, T-05 timeline and T-06 temporal owners can take
 * their words from it without reaching any other layer. Runtime terms ("live", "SP", "disclosed")
 * stay in the runtime; they are not Product copy.
 *
 * Numerals: Western digits in both languages, the same policy (and the same reason) as T-08's
 * `product-copy.ts`, so a reader never meets two numeral systems in one surface.
 */

export type AnalysisLanguage = 'ar' | 'en';

import type { ReadingWordsCopy } from '../cosmos/core/reading-words';

export interface AnalysisCommandWords {
  readonly first: string;
  readonly last: string;
  readonly next: string;
  readonly previous: string;
  readonly narrow: string;
  readonly widen: string;
}

export interface AnalysisCopy {
  // ------------------------------------------------------------ the current edge (PO supersession)
  /** The reader is following the conversation as it continues. */
  readonly followingConversation: string;
  /** The act that returns the reader to following the conversation. */
  readonly rejoinConversation: string;

  // ------------------------------------------------------------------------- temporal navigation
  readonly temporalNavigation: string;
  readonly momentNumber: string;
  readonly noMomentYet: string;
  readonly momentNumberHint: (max: number) => string;
  readonly momentUnavailable: string;
  readonly previewNextMoment: string;
  /** P4-C4 `previewCommit`. */
  readonly goToMoment: (n: number) => string;
  /** P4-C4 `previewCancel`. */
  readonly cancelTemporaryLook: string;
  /** T-08's committed pinned stance. */
  readonly atMoment: (n: number) => string;
  /** T-08's preview line. */
  readonly temporaryLookAt: (n: number) => string;

  // ---------------------------------------------------------------------------------- timeline
  readonly timelinePoint: (n: number) => string;
  readonly trackContinues: string;
  readonly timelineViewPosition: string;
  readonly viewPercentage: (n: number) => string;
  readonly allVisible: string;
  readonly moveView: string;
  readonly narrowView: string;
  readonly widenView: string;
  /** The approved command words of this language, in the order the helper lists them. */
  readonly commands: AnalysisCommandWords;

  // ----------------------------------------------------------------------------------------- map
  readonly map: string;
  readonly family: { readonly THREAD: string; readonly READING: string; readonly EMERGING_FOCUS: string };
  readonly permanentPlace: string;
  readonly contexts: (n: number) => string;
  readonly noPlace: string;
  readonly inspect: string;
  readonly switchContext: string;
  readonly goToPlace: string;
  readonly moreDetail: string;
  readonly lessDetail: string;
  readonly exploreUp: string;
  readonly exploreDown: string;
  readonly exploreRight: string;
  readonly exploreLeft: string;
  /** How a map object's Product type and its placement are joined into one spoken description. */
  readonly describe: (family: string, placement: string) => string;

  // ------------------------------------------------------------------- COSMOS E-2 Slice A: Personal topic names (D-3 / D-4)
  /** The hint under a name that is the person's own grounding wording. */
  readonly topicNameFromWords: string;
  /** The hint under a name the person gave the topic themselves. */
  readonly topicNameYours: string;
  /** INTEL-RECOVERY-01 (C1): the hint under a name ANDEEL gave the topic from what it understood. */
  readonly topicNameByAndeel: string;
  /** Shown in the name's place when the server has no truthful name: honest, never invented. */
  readonly topicUnnamed: string;
  /** The act that opens the alias field, and the field's accessible name. */
  readonly nameTopic: string;
  readonly topicNameField: string;
  readonly saveName: string;
  readonly cancelName: string;
  /** R3 WP3 (`QAN-BL-MOB-07`). APPROVED (Product Owner, 2026-12-31). */
  readonly nameNotSaved: string;
  /** The act that opens the conversation at the moment the topic began (the same conversation, or another one). */
  readonly openSource: string;

  // ------------------------------------------------------------------- COSMOS E-2 Slice C: the CURRENT Personal World (D-5, U)
  /** The Personal map's two modes: this conversation's Session-bound world, and the person's current world of all topics. */
  readonly worldModeThisConversation: string;
  readonly worldModeAllTopics: string;
  /** The current world's honest note: it is the present, with no timeline and no conversation position. */
  readonly currentWorldNote: string;
  /** The current world served empty — truthful, never invented. */
  readonly currentWorldEmpty: string;
  /** The current world could not be read now. */
  readonly currentWorldUnavailable: string;

  // ------------------------------------------------------------------- SEMANTIC-ZOOM-RICHNESS-01 CP-1 (amendment H-8, directive §4)
  /** The words beside a Reading: its evidence's role words, what is not yet clear, the person's own words, a Reading that no
   *  longer stands, and the qualification of a historical statement whose evidence records are unavailable. */
  readonly readingWords: ReadingWordsCopy;

  // ------------------------------------------------------------------- SEMANTIC-ZOOM-RICHNESS-01 CP-2 (E-B, directive §4)
  /** The act that reads the next page of a topic's conversations (a page of 50; never a cap). */
  readonly conversationsMore: string;
}

/** COSMOS E-2 Slice A Product Copy Gate — the eight rows above, in both languages: CLOSED,
 * APPROVED by the PO COPY GATE DECISION of 2026-11-21 (COSMOS E-2, "Complete Wording Approval Before Consolidated CI"). */
export const PERSONAL_TOPIC_NAME_COPY_GATE = Object.freeze({
  status: 'COSMOS E-2 PRODUCT COPY GATE (Slice A) — CLOSED — 8 rows APPROVED by the Product Owner, 2026-11-21 (saveName / cancelName REUSE approved wording)',
  approved: ['topicNameFromWords', 'topicNameYours', 'topicUnnamed', 'nameTopic', 'topicNameField', 'saveName', 'cancelName', 'openSource'] as readonly string[],
  proposed: [] as readonly string[],
});

/** INTEL-RECOVERY-01 (C1) Product Copy Gate — the one new row above, in both languages: CLOSED, APPROVED by the Product
 * Owner's final decisions (D3, 2026-12-02). Shown only while the current name is ANDEEL's; the person's own name replaces it,
 * and the precedence stays the person's name, then ANDEEL's, then the person's original words. */
export const INTEL_TOPIC_NAME_COPY_GATE = Object.freeze({
  status: 'INTEL-RECOVERY-01 PRODUCT COPY GATE (C1) — CLOSED — 1 row APPROVED by the Product Owner, 2026-12-02 (D3)',
  approved: ['topicNameByAndeel'] as readonly string[],
  proposed: [] as readonly string[],
});

/** COSMOS E-2 Slice C Product Copy Gate — the five rows above, in both languages: CLOSED,
 * APPROVED by the PO COPY GATE DECISION of 2026-11-21 (COSMOS E-2, "Complete Wording Approval Before Consolidated CI"). */
export const PERSONAL_CURRENT_WORLD_COPY_GATE = Object.freeze({
  status: 'COSMOS E-2 PRODUCT COPY GATE (Slice C) — CLOSED — 5 rows APPROVED by the Product Owner, 2026-11-21',
  approved: ['worldModeThisConversation', 'worldModeAllTopics', 'currentWorldNote', 'currentWorldEmpty', 'currentWorldUnavailable'] as readonly string[],
  proposed: [] as readonly string[],
});

/**
 * SEMANTIC-ZOOM-RICHNESS-01 Product Copy Gate - CLOSED by the Product Owner's "Final PO Decisions, Knowledge Bloom
 * Presentation & Consolidated Correction Round" (2026-12-04, §11): the seven rows APPROVED with the wording and semantic
 * qualifications given there. Challenging evidence is «يدعو لمراجعته» / "Challenges it": a challenge may weaken, qualify or
 * motivate reconsideration of a Reading, never proving it false (the authority's one role, CONTRADICTING, carries exactly that
 * meaning here). «من كلامك» is reserved for the person's own committed words; a Material summary is never a quotation.
 * The SESSION Formal Question line adds ONE row, «سأل قنديل» / "ANDEEL asked" - the R1 wording the same directive names
 * for it (§11), shown only for a question the record says ANDEEL asked in this conversation. Every E-B word other than
 * «المزيد» reuses the closed Slice B catalog rows.
 */
export const SEMANTIC_ZOOM_COPY_GATE = Object.freeze({
  status: 'SEMANTIC-ZOOM-RICHNESS-01 PRODUCT COPY GATE - CLOSED - 8 rows APPROVED by the Product Owner, 2026-12-04',
  approved: ['readingWords.supportsIt', 'readingWords.challengesIt', 'readingWords.notYetClear', 'readingWords.fromYourWords', 'readingWords.noLongerCurrent',
    'readingWords.recordsUnavailable', 'readingWords.andeelAsked', 'conversationsMore'] as readonly string[],
  proposed: [] as readonly string[],
});

/** R3 WP4-B (0330) PRODUCT COPY GATE: one row, shown beside an understanding whose meaning now lives in a fuller one. */
export const FULLER_UNDERSTANDING_COPY_GATE = Object.freeze({
  status: 'R3 WP4-B PRODUCT COPY GATE - CLOSED - 1 row APPROVED by the Product Owner, 2027-01-01',
  approved: ['readingWords.inFullerOne'] as readonly string[],
  proposed: [] as readonly string[],
});

const digits = (value: number): string => String(value);

const AR: AnalysisCopy = Object.freeze<AnalysisCopy>({
  // Arabic amended by LANG-01 CA-19 (PC-01).
  followingConversation: 'متابعة المحادثة مفعّلة الآن',
  // APPROVED 2026-11-16 — COSMOS-INT-01 Product Copy Gate: RETURN_LIVE_HEAD's concise label (was «العودة لمتابعة المحادثة»).
  rejoinConversation: 'متابعة الآن',

  temporalNavigation: 'التنقل الزمني',
  momentNumber: 'رقم اللحظة',
  noMomentYet: 'لا توجد لحظة متاحة بعد.',
  // Arabic amended by LANG-01 CA-19 (PC-02).
  momentNumberHint: (max) => `يمكنك إدخال رقم من 1 إلى ${digits(max)}. ستظهر نظرة مؤقتة على اللحظة دون الانتقال إليها.`,
  momentUnavailable: 'هذه اللحظة غير متاحة ضمن الخط الزمني الحالي.',
  previewNextMoment: 'نظرة مؤقتة على اللحظة التالية',
  goToMoment: (n) => `الانتقال إلى اللحظة ${digits(n)}`,
  cancelTemporaryLook: 'إلغاء النظرة المؤقتة',
  atMoment: (n) => `أنت عند اللحظة ${digits(n)}.`,
  temporaryLookAt: (n) => `نظرة مؤقتة على اللحظة ${digits(n)}، ولم يتغير موضعك.`,

  timelinePoint: (n) => `اللحظة ${digits(n)}`,
  trackContinues: 'يوجد المزيد على الخط الزمني.',
  timelineViewPosition: 'موضع العرض على الخط الزمني',
  viewPercentage: (n) => `${digits(n)}% من نطاق العرض`,
  allVisible: 'كل اللحظات المتاحة ظاهرة الآن.',
  moveView: 'تغيير موضع العرض',
  narrowView: 'تضييق نطاق العرض',
  widenView: 'توسيع نطاق العرض',
  commands: Object.freeze({ first: 'البداية', last: 'النهاية', next: 'التالي', previous: 'السابق', narrow: 'تضييق', widen: 'توسيع' }),

  map: 'خريطة تحليل المحادثة',
  family: Object.freeze({ THREAD: 'خيط', READING: 'قراءة', EMERGING_FOCUS: 'تركيز ناشئ' }),
  permanentPlace: 'في موضعه الثابت',
  contexts: (n) => `عدد السياقات: ${digits(n)}`,
  noPlace: 'بلا موضع على الخريطة',
  inspect: 'معاينة',
  switchContext: 'تغيير السياق',
  goToPlace: 'الانتقال إلى هذا الموضع',
  moreDetail: 'إظهار تفاصيل أكثر',
  lessDetail: 'إظهار تفاصيل أقل',
  exploreUp: 'استكشاف أعلى الخريطة',
  exploreDown: 'استكشاف أسفل الخريطة',
  exploreRight: 'استكشاف يمين الخريطة',
  exploreLeft: 'استكشاف يسار الخريطة',
  describe: (family, placement) => `${family}، ${placement}`,
  // APPROVED 2026-11-21 — COSMOS E-2 Product Copy Gate (Slice A), PO decision; saveName / cancelName REUSE approved wording
  topicNameFromWords: 'من كلامك',
  topicNameYours: 'اسم من اختيارك',
  topicNameByAndeel: 'اسم اقترحه أنديل',
  topicUnnamed: 'موضوع بلا اسم',
  nameTopic: 'تسمية الموضوع',
  topicNameField: 'اسم الموضوع',
  saveName: 'حفظ',
  cancelName: 'إلغاء',
  nameNotSaved: 'لم يُحفظ الاسم. أعد المحاولة.',
  openSource: 'فتح المحادثة الأصلية',
  // APPROVED 2026-11-21 — COSMOS E-2 Product Copy Gate (Slice C), PO decision
  worldModeThisConversation: 'هذه المحادثة',
  worldModeAllTopics: 'كل موضوعاتي الآن',
  currentWorldNote: 'العرض الحالي بلا خط زمني',
  currentWorldEmpty: 'لا موضوعات بعد',
  currentWorldUnavailable: 'تعذّر عرض موضوعاتك الآن.',
  readingWords: Object.freeze({
    // APPROVED 2026-12-04 - SEMANTIC-ZOOM-RICHNESS-01 Product Copy Gate (CLOSED), PO decision
    supportsIt: 'يدعمه', challengesIt: 'يدعو لمراجعته', notYetClear: 'لم يتّضح بعد', fromYourWords: 'من كلامك', noLongerCurrent: 'لم تعد قائمة', inFullerOne: 'ضمن فهم أكمل',
    recordsUnavailable: 'لا تتوفّر سجلات الأدلة لتلك اللحظة', andeelAsked: 'سأل أنديل',
  }),
  conversationsMore: 'المزيد',
});

const EN: AnalysisCopy = Object.freeze<AnalysisCopy>({
  followingConversation: 'Following the conversation',
  // APPROVED 2026-11-16 — COSMOS-INT-01 Product Copy Gate: RETURN_LIVE_HEAD's concise label (was «Rejoin the conversation»).
  rejoinConversation: 'Follow live',

  temporalNavigation: 'Temporal navigation',
  momentNumber: 'Moment number',
  noMomentYet: 'No moment is available yet.',
  momentNumberHint: (max) => `Enter a number from 1 to ${digits(max)}. This gives you a temporary look without moving there.`,
  momentUnavailable: "This moment isn't available in the current timeline.",
  previewNextMoment: 'Preview the next moment',
  goToMoment: (n) => `Go to moment ${digits(n)}`,
  cancelTemporaryLook: 'Cancel the temporary look',
  atMoment: (n) => `Reading at moment ${digits(n)}.`,
  temporaryLookAt: (n) => `A temporary look at moment ${digits(n)}. Your position has not changed.`,

  timelinePoint: (n) => `Moment ${digits(n)}`,
  trackContinues: 'More is available on the timeline.',
  timelineViewPosition: 'Timeline view position',
  viewPercentage: (n) => `${digits(n)}% of the view range`,
  allVisible: 'All available moments are visible.',
  moveView: 'Move the timeline view',
  narrowView: 'Narrow the view',
  widenView: 'Widen the view',
  commands: Object.freeze({ first: 'first', last: 'last', next: 'next', previous: 'previous', narrow: 'refine', widen: 'widen' }),

  map: 'Conversation analysis map',
  family: Object.freeze({ THREAD: 'Thread', READING: 'Reading', EMERGING_FOCUS: 'Emerging focus' }),
  permanentPlace: 'At its permanent place',
  contexts: (n) => `Contexts: ${digits(n)}`,
  noPlace: 'No place on the map',
  inspect: 'Inspect',
  switchContext: 'Switch context',
  goToPlace: 'Go to this place',
  moreDetail: 'Show more detail',
  lessDetail: 'Show less detail',
  exploreUp: 'Explore up on the map',
  exploreDown: 'Explore down on the map',
  exploreRight: 'Explore right on the map',
  exploreLeft: 'Explore left on the map',
  describe: (family, placement) => `${family}. ${placement}`,
  // APPROVED 2026-11-21 — COSMOS E-2 Product Copy Gate (Slice A), PO decision; saveName / cancelName REUSE approved wording
  topicNameFromWords: 'From your words',
  topicNameYours: 'Your name for it',
  topicNameByAndeel: 'Suggested by ANDEEL',
  topicUnnamed: 'Unnamed topic',
  nameTopic: 'Name this topic',
  topicNameField: 'Topic name',
  saveName: 'Save',
  cancelName: 'Cancel',
  nameNotSaved: "The name wasn't saved. Try again.",
  openSource: 'Open the original conversation',
  // APPROVED 2026-11-21 — COSMOS E-2 Product Copy Gate (Slice C), PO decision
  worldModeThisConversation: 'This conversation',
  worldModeAllTopics: 'All my topics now',
  currentWorldNote: 'No timeline in the current view',
  currentWorldEmpty: 'No topics yet',
  currentWorldUnavailable: "Your topics can't be shown right now.",
  readingWords: Object.freeze({
    supportsIt: 'Supports it', challengesIt: 'Challenges it', notYetClear: 'Not yet clear', fromYourWords: 'From your words', noLongerCurrent: 'No longer current', inFullerOne: 'In a fuller view',
    recordsUnavailable: "Evidence records for that moment aren't available", andeelAsked: 'ANDEEL asked',
  }),
  conversationsMore: 'More',
});

/** The Analysis words for one Product language. */
export function analysisCopy(language: AnalysisLanguage): AnalysisCopy {
  return language === 'ar' ? AR : EN;
}

/** Both languages' command words. The command field ACCEPTS both, whatever the reader's language. */
export const ANALYSIS_COMMAND_WORDS: readonly AnalysisCommandWords[] = Object.freeze([AR.commands, EN.commands]);

/**
 * The command helper, derived ONLY from approved words: the approved command words of the reader's
 * language, `+` / `-`, and the percentage range. It names the reader's own words; the other
 * language's are still accepted (`timeline/accessibility/commands.ts`).
 */
export function presentationCommandHelper(language: AnalysisLanguage): string {
  const { commands } = analysisCopy(language);
  const separator = language === 'ar' ? '، ' : ', ';
  return [commands.first, commands.last, commands.next, commands.previous, commands.narrow, commands.widen, '+', '-', '0–100%'].join(separator);
}
