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
 * ARABIC APPROVED, ENGLISH APPROVED — every other string below (DEC-22 rows 8-29). ISR-01 ARC 1 G2 Closure: the Product
 * Owner APPROVED their Arabic verbatim (PO Final Decisions & G2 Closure Directions, 2026-12-15, §1), rows 19, 22 and 28 in
 * the amended wording that section gives. Their English is APPROVED verbatim by the Product Owner (2026-12-15, "All 31
 * English DEC-22 strings are APPROVED verbatim"; the English of the amended rows 19, 22 and 28 was newly written to match). The
 * wording follows the approved text's own words and claims nothing the server does not do.
 */
import type { ChromeLanguage } from '../orientation-chrome';

/**
 * ISR-01 ARC 1 G2 Closure (DEC-22) — the gate of the management words: one status per language. Arabic APPROVED by the
 * Product Owner, English APPROVED (2026-12-15); `dec22Rows` numbers each row as the DEC-22 copy message does.
 */
export const COGNITIVE_CONSENT_COPY_GATE = {
  status: 'ARABIC APPROVED (PO Final Decisions & G2 Closure Directions, 2026-12-15; DEC-22 rows 8-29, rows 19 / 22 / 28 as amended) · ENGLISH APPROVED (PO, 2026-12-15; DEC-22 English, verbatim) — Product Copy Gate',
  approvedSource: 'PO Final Decisions & G2 Closure Directions, 2026-12-15',
  arabicApproved: ['stateOn', 'statePaused', 'stateNotGranted', 'stateNewVersion', 'stateWithdrawn', 'stateErasing', 'stateErased', 'stateBlocked',
    'pause', 'resume', 'withdraw', 'erase', 'withdrawConfirmBody', 'withdrawConfirm', 'eraseConfirmBody', 'eraseConfirm',
    'stateUnderstandingHeld', 'stateRequestErasing', 'stateRequestErased', 'stateRequestBlocked', 'eraseNeverGrantedConfirmBody', 'statePausedNewVersion'],
  englishProposed: [],
  englishApproved: ['stateOn', 'statePaused', 'stateNotGranted', 'stateNewVersion', 'stateWithdrawn', 'stateErasing', 'stateErased', 'stateBlocked',
    'pause', 'resume', 'withdraw', 'erase', 'withdrawConfirmBody', 'withdrawConfirm', 'eraseConfirmBody', 'eraseConfirm',
    'stateUnderstandingHeld', 'stateRequestErasing', 'stateRequestErased', 'stateRequestBlocked', 'eraseNeverGrantedConfirmBody', 'statePausedNewVersion'],
  /** The rows the Product Owner replaced verbatim (§1): their English was newly written, then APPROVED. */
  amended: ['erase', 'eraseConfirmBody', 'eraseNeverGrantedConfirmBody'],
  dec22Rows: {
    stateOn: 8, statePaused: 9, stateNotGranted: 10, stateNewVersion: 11, stateWithdrawn: 12, stateErasing: 13, stateErased: 14, stateBlocked: 15,
    pause: 16, resume: 17, withdraw: 18, erase: 19, withdrawConfirmBody: 20, withdrawConfirm: 21, eraseConfirmBody: 22, eraseConfirm: 23,
    stateUnderstandingHeld: 24, stateRequestErasing: 25, stateRequestErased: 26, stateRequestBlocked: 27, eraseNeverGrantedConfirmBody: 28, statePausedNewVersion: 29,
  },
  /** DEC-01: approved with the consent text (unchanged). */
  approved: ['accept', 'decline'],
  reused: ['cancel', 'failed'],
} as const;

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
  // ---------------------------------------------- DEC-22: Arabic APPROVED (2026-12-15), English APPROVED (2026-12-15)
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
  // ---------------- ISR-01 ARC 1 Final Corrective Round (DEC-17 / DEC-19): Arabic APPROVED, English APPROVED (DEC-22)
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
  stateOn: 'التحليل يعمل بموافقتك.', // APPROVED (Arabic) (DEC-22)
  statePaused: 'التحليل متوقف مؤقتًا. ما زال قنديل يستخدم المعرفة الموجودة.', // APPROVED (Arabic) (DEC-22)
  stateNotGranted: 'لم توافق على التحليل.', // APPROVED (Arabic) (DEC-22)
  stateNewVersion: 'تغيّر نص الموافقة. التحليل متوقف حتى توافق على النص الجديد.', // APPROVED (Arabic) (DEC-22)
  stateWithdrawn: (day: string) => `سحبت موافقتك. توقف التحليل واستخدام المعرفة، وستُحذف المعرفة في ${day} ما لم تجدد موافقتك.`, // APPROVED (Arabic) (DEC-22)
  stateErasing: 'سحبت موافقتك. يجري حذف المعرفة الآن.', // APPROVED (Arabic) (DEC-22)
  stateErased: 'سحبت موافقتك، وحُذفت المعرفة.', // APPROVED (Arabic) (DEC-22)
  stateBlocked: 'سحبت موافقتك. توقف استخدام المعرفة، وتعذّر إكمال حذفها.', // APPROVED (Arabic) (DEC-22)
  pause: 'إيقاف التحليل مؤقتًا', // APPROVED (Arabic) (DEC-22)
  resume: 'استئناف التحليل', // APPROVED (Arabic) (DEC-22)
  withdraw: 'سحب الموافقة', // APPROVED (Arabic) (DEC-22)
  erase: 'حذف المعرفة التي كوّنها قنديل عنك الآن', // APPROVED (Arabic) (amended, §1)
  withdrawConfirmBody: 'سيتوقف التحليل واستخدام المعرفة فورًا، وتُحذف المعرفة خلال 30 يومًا ما لم تجدد موافقتك.', // APPROVED (Arabic) (DEC-22)
  withdrawConfirm: 'سحب الموافقة', // APPROVED (Arabic) (DEC-22)
  eraseConfirmBody: 'ستُسحب موافقتك وتُحذف المعرفة التي كوّنها قنديل عنك. تبقى محادثاتك وما طلبت منه صراحةً أن يتذكره. لا يمكن التراجع عن الحذف.', // APPROVED (Arabic) (amended, §1)
  eraseConfirm: 'حذف', // APPROVED (Arabic) (DEC-22)
  stateUnderstandingHeld: 'لدى قنديل معرفة كوّنها من محادثاتك.', // APPROVED (Arabic) (DEC-22; DEC-17)
  stateRequestErasing: 'يجري حذف المعرفة الآن.', // APPROVED (Arabic) (DEC-22; DEC-17)
  stateRequestErased: 'حُذفت المعرفة.', // APPROVED (Arabic) (DEC-22; DEC-17)
  stateRequestBlocked: 'توقف استخدام المعرفة، وتعذّر إكمال حذفها.', // APPROVED (Arabic) (DEC-22; DEC-17)
  eraseNeverGrantedConfirmBody: 'ستُحذف المعرفة التي كوّنها قنديل عنك. تبقى محادثاتك وما طلبت منه صراحةً أن يتذكره. لا يمكن التراجع عن الحذف.', // APPROVED (Arabic) (amended, §1; DEC-17)
  statePausedNewVersion: 'التحليل متوقف مؤقتًا، وتغيّر نص الموافقة. لاستئناف التحليل وافق على النص الجديد.', // APPROVED (Arabic) (DEC-22; DEC-19)
});

const EN: CognitiveConsentCopy = Object.freeze({
  accept: COGNITIVE_CONSENT_BUTTONS.en.accept,
  decline: COGNITIVE_CONSENT_BUTTONS.en.decline,
  cancel: 'Cancel', // REUSED approved wording — COSMOS E-2 Product Copy Gate (Slice B)
  failed: 'Couldn’t connect. Try again.', // REUSED — T-14's frozen network sentence
  stateOn: 'The analysis is on, with your consent.', // APPROVED (English) — DEC-22 English, 2026-12-15
  statePaused: 'The analysis is paused. QANDEEL still uses the existing knowledge.', // APPROVED (English) — DEC-22 English, 2026-12-15
  stateNotGranted: 'You haven’t agreed to the analysis.', // APPROVED (English) — DEC-22 English, 2026-12-15
  stateNewVersion: 'The consent text has changed. The analysis is stopped until you agree to the new text.', // APPROVED (English) — DEC-22 English, 2026-12-15
  stateWithdrawn: (day: string) => `You withdrew your consent. The analysis and the use of the knowledge have stopped, and the knowledge will be deleted on ${day} unless you renew your consent.`, // APPROVED (English) — DEC-22 English, 2026-12-15
  stateErasing: 'You withdrew your consent. The knowledge is being deleted now.', // APPROVED (English) — DEC-22 English, 2026-12-15
  stateErased: 'You withdrew your consent, and the knowledge has been deleted.', // APPROVED (English) — DEC-22 English, 2026-12-15
  stateBlocked: 'You withdrew your consent. The knowledge is no longer used, but its deletion couldn’t be completed.', // APPROVED (English) — DEC-22 English, 2026-12-15
  pause: 'Pause the analysis', // APPROVED (English) — DEC-22 English, 2026-12-15
  resume: 'Resume the analysis', // APPROVED (English) — DEC-22 English, 2026-12-15
  withdraw: 'Withdraw consent', // APPROVED (English) — DEC-22 English, 2026-12-15
  erase: 'Delete the knowledge QANDEEL formed about you now', // APPROVED (English) — DEC-22 English, 2026-12-15 (row 19, newly written, then approved)
  withdrawConfirmBody: 'The analysis and the use of the knowledge stop at once, and the knowledge is deleted within 30 days unless you renew your consent.', // APPROVED (English) — DEC-22 English, 2026-12-15
  withdrawConfirm: 'Withdraw consent', // APPROVED (English) — DEC-22 English, 2026-12-15
  eraseConfirmBody: 'Your consent will be withdrawn and the knowledge QANDEEL formed about you will be deleted. Your conversations, and what you explicitly asked it to remember, stay. The deletion can’t be undone.', // APPROVED (English) — DEC-22 English, 2026-12-15 (newly written for the amended row 22)
  eraseConfirm: 'Delete', // APPROVED (English) — DEC-22 English, 2026-12-15
  stateUnderstandingHeld: 'QANDEEL holds knowledge it formed from your conversations.', // APPROVED (English) — DEC-22 English, 2026-12-15 (DEC-17)
  stateRequestErasing: 'The knowledge is being deleted now.', // APPROVED (English) — DEC-22 English, 2026-12-15 (DEC-17)
  stateRequestErased: 'The knowledge has been deleted.', // APPROVED (English) — DEC-22 English, 2026-12-15 (DEC-17)
  stateRequestBlocked: 'The knowledge is no longer used, but its deletion couldn’t be completed.', // APPROVED (English) — DEC-22 English, 2026-12-15 (DEC-17)
  eraseNeverGrantedConfirmBody: 'The knowledge QANDEEL formed about you will be deleted. Your conversations, and what you explicitly asked it to remember, stay. The deletion can’t be undone.', // APPROVED (English) — DEC-22 English, 2026-12-15 (newly written for the amended row 28; DEC-17)
  statePausedNewVersion: 'The analysis is paused, and the consent text has changed. To resume the analysis, agree to the new text.', // APPROVED (English) — DEC-22 English, 2026-12-15 (DEC-19)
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
