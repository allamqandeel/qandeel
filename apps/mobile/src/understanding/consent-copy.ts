/**
 * ISR-01 (DEC-01) — the ONE place the words of the cognitive-analysis consent screen and its management on the
 * «فهم قنديل» / QANDEEL Understanding surface are written, other than the consent text itself.
 *
 * THE CONSENT TEXT is never written here: the screen shows exactly the text the server serves from the installed catalogue
 * (`COGNITIVE_ANALYSIS_V1`, APPROVED verbatim by the Product Owner on 2026-12-15, DEC-01; the source files and their
 * SHA-256 are in docs/e2e/intel-semantic-review-01/consent/).
 *
 * APPROVED (DEC-01), byte-equal to docs/e2e/intel-semantic-review-01/consent/COGNITIVE_ANALYSIS_V1.button-*.txt (a Jest test
 * reads those files and compares): the two buttons «أوافق» / "I agree" and «لا أوافق الآن» / "Not now".
 *
 * REUSED approved wording: «إلغاء» / "Cancel" (COSMOS E-2 Product Copy Gate, conversation/catalog/copy.ts) and T-14's
 * frozen network sentence (account/copy.ts `network`).
 *
 * PROPOSED — for the Product Copy Gate (ISR-01 Stage 1). NOT approved: every other string below. Their wording follows
 * the approved text's own words (the analysis, pause, withdraw your consent, delete, 30 days, at once) and claims nothing
 * the server does not do.
 */
import type { ChromeLanguage } from '../orientation-chrome';

/** APPROVED (DEC-01) button labels, byte for byte. */
export const COGNITIVE_CONSENT_BUTTONS = Object.freeze({
  ar: Object.freeze({ accept: 'أوافق', decline: 'لا أوافق الآن' }),
  en: Object.freeze({ accept: 'I agree', decline: 'Not now' }),
});

export interface CognitiveConsentCopy {
  /** APPROVED. */
  readonly accept: string;
  /** APPROVED. */
  readonly decline: string;
  /** REUSED approved. */
  readonly cancel: string;
  /** REUSED approved (T-14). */
  readonly failed: string;
  // ------------------------------------------------------------------------------------------------ PROPOSED (Copy Gate)
  /** The management section's state line, per state. */
  readonly stateOn: string;
  readonly statePaused: string;
  readonly stateNotGranted: string;
  readonly stateNewVersion: string;
  readonly stateWithdrawn: (day: string) => string;
  readonly stateErasing: string;
  readonly stateErased: string;
  readonly stateBlocked: string;
  /** The controls. */
  readonly pause: string;
  readonly resume: string;
  readonly withdraw: string;
  readonly erase: string;
  /** The in-place confirmations of the two consequential acts. */
  readonly withdrawConfirmBody: string;
  readonly withdrawConfirm: string;
  readonly eraseConfirmBody: string;
  readonly eraseConfirm: string;
  // ------------------------------------------ PROPOSED (Copy Gate), ISR-01 ARC 1 Final Corrective Round (DEC-17 / DEC-19)
  /** DEC-17: the state line of a person who never granted while QANDEEL holds knowledge of them (no text installed yet). */
  readonly stateUnderstandingHeld: string;
  /** DEC-17: the state of a never-granted person's "delete everything" request (no consent was withdrawn). */
  readonly stateRequestErasing: string;
  readonly stateRequestErased: string;
  readonly stateRequestBlocked: string;
  /** DEC-17: the in-place confirmation when nothing was granted (no "your consent is withdrawn"). */
  readonly eraseNeverGrantedConfirmBody: string;
  /** DEC-19: paused while a newer consent text is current - the analysis resumes only by agreeing to the new text. */
  readonly statePausedNewVersion: string;
}

const AR: CognitiveConsentCopy = Object.freeze({
  accept: COGNITIVE_CONSENT_BUTTONS.ar.accept,
  decline: COGNITIVE_CONSENT_BUTTONS.ar.decline,
  cancel: 'إلغاء', // REUSED approved wording — COSMOS E-2 Product Copy Gate (Slice B)
  failed: 'تعذّر الاتصال. يمكنك المحاولة مرة أخرى.', // REUSED — T-14's frozen network sentence
  stateOn: 'التحليل يعمل بموافقتك.', // PROPOSED
  statePaused: 'التحليل متوقف مؤقتًا. ما زال قنديل يستخدم المعرفة الموجودة.', // PROPOSED
  stateNotGranted: 'لم توافق على التحليل.', // PROPOSED
  stateNewVersion: 'تغيّر نص الموافقة. التحليل متوقف حتى توافق على النص الجديد.', // PROPOSED
  stateWithdrawn: (day: string) => `سحبت موافقتك. توقف التحليل واستخدام المعرفة، وستُحذف المعرفة في ${day} ما لم تجدد موافقتك.`, // PROPOSED
  stateErasing: 'سحبت موافقتك. يجري حذف المعرفة الآن.', // PROPOSED
  stateErased: 'سحبت موافقتك، وحُذفت المعرفة.', // PROPOSED
  stateBlocked: 'سحبت موافقتك. توقف استخدام المعرفة، وتعذّر إكمال حذفها.', // PROPOSED
  pause: 'إيقاف التحليل مؤقتًا', // PROPOSED
  resume: 'استئناف التحليل', // PROPOSED
  withdraw: 'سحب الموافقة', // PROPOSED
  erase: 'حذف المعرفة كلها الآن', // PROPOSED
  withdrawConfirmBody: 'سيتوقف التحليل واستخدام المعرفة فورًا، وتُحذف المعرفة خلال 30 يومًا ما لم تجدد موافقتك.', // PROPOSED
  withdrawConfirm: 'سحب الموافقة', // PROPOSED
  eraseConfirmBody: 'ستُسحب موافقتك وتُحذف المعرفة كلها الآن. تبقى محادثاتك وما طلبت من قنديل صراحةً أن يتذكره. لا يمكن التراجع عن الحذف.', // PROPOSED
  eraseConfirm: 'حذف', // PROPOSED
  stateUnderstandingHeld: 'لدى قنديل معرفة كوّنها من محادثاتك.', // PROPOSED (DEC-17)
  stateRequestErasing: 'يجري حذف المعرفة الآن.', // PROPOSED (DEC-17)
  stateRequestErased: 'حُذفت المعرفة.', // PROPOSED (DEC-17)
  stateRequestBlocked: 'توقف استخدام المعرفة، وتعذّر إكمال حذفها.', // PROPOSED (DEC-17)
  eraseNeverGrantedConfirmBody: 'ستُحذف المعرفة التي كوّنها قنديل من محادثاتك كلها الآن. تبقى محادثاتك وما طلبت من قنديل صراحةً أن يتذكره. لا يمكن التراجع عن الحذف.', // PROPOSED (DEC-17)
  statePausedNewVersion: 'التحليل متوقف مؤقتًا، وتغيّر نص الموافقة. لاستئناف التحليل وافق على النص الجديد.', // PROPOSED (DEC-19)
});

const EN: CognitiveConsentCopy = Object.freeze({
  accept: COGNITIVE_CONSENT_BUTTONS.en.accept,
  decline: COGNITIVE_CONSENT_BUTTONS.en.decline,
  cancel: 'Cancel', // REUSED approved wording — COSMOS E-2 Product Copy Gate (Slice B)
  failed: 'Couldn’t connect. Try again.', // REUSED — T-14's frozen network sentence
  stateOn: 'The analysis is on, with your consent.', // PROPOSED
  statePaused: 'The analysis is paused. QANDEEL still uses the existing knowledge.', // PROPOSED
  stateNotGranted: 'You haven’t agreed to the analysis.', // PROPOSED
  stateNewVersion: 'The consent text has changed. The analysis is stopped until you agree to the new text.', // PROPOSED
  stateWithdrawn: (day: string) => `You withdrew your consent. The analysis and the use of the knowledge have stopped, and the knowledge will be deleted on ${day} unless you renew your consent.`, // PROPOSED
  stateErasing: 'You withdrew your consent. The knowledge is being deleted now.', // PROPOSED
  stateErased: 'You withdrew your consent, and the knowledge has been deleted.', // PROPOSED
  stateBlocked: 'You withdrew your consent. The knowledge is no longer used, but its deletion couldn’t be completed.', // PROPOSED
  pause: 'Pause the analysis', // PROPOSED
  resume: 'Resume the analysis', // PROPOSED
  withdraw: 'Withdraw consent', // PROPOSED
  erase: 'Delete all the knowledge now', // PROPOSED
  withdrawConfirmBody: 'The analysis and the use of the knowledge stop at once, and the knowledge is deleted within 30 days unless you renew your consent.', // PROPOSED
  withdrawConfirm: 'Withdraw consent', // PROPOSED
  eraseConfirmBody: 'Your consent is withdrawn and all the knowledge is deleted now. Your conversations, and what you explicitly asked QANDEEL to remember, stay. The deletion can’t be undone.', // PROPOSED
  eraseConfirm: 'Delete', // PROPOSED
  stateUnderstandingHeld: 'QANDEEL holds knowledge it formed from your conversations.', // PROPOSED (DEC-17)
  stateRequestErasing: 'The knowledge is being deleted now.', // PROPOSED (DEC-17)
  stateRequestErased: 'The knowledge has been deleted.', // PROPOSED (DEC-17)
  stateRequestBlocked: 'The knowledge is no longer used, but its deletion couldn’t be completed.', // PROPOSED (DEC-17)
  eraseNeverGrantedConfirmBody: 'All the knowledge QANDEEL formed from your conversations is deleted now. Your conversations, and what you explicitly asked QANDEEL to remember, stay. The deletion can’t be undone.', // PROPOSED (DEC-17)
  statePausedNewVersion: 'The analysis is paused, and the consent text has changed. To resume the analysis, agree to the new text.', // PROPOSED (DEC-19)
});

export function cognitiveConsentCopy(language: ChromeLanguage): CognitiveConsentCopy {
  return language === 'ar' ? AR : EN;
}

/**
 * The installed text, split for presentation only: its title (before the first blank line) and its paragraphs (separated
 * by blank lines). Joining them back with a blank line gives the installed text exactly; nothing is added or trimmed.
 */
export function consentTextParts(text: string): { readonly title: string; readonly paragraphs: readonly string[] } {
  const [title = '', ...paragraphs] = text.split('\n\n');
  return { title, paragraphs };
}
