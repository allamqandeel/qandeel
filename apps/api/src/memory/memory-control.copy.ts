// W3-MEGA-M (E2E-D-13) — what ANDEEL says for a conversational Memory command.
//
// Deterministic, like the Safety gate's responses: the words are chosen from the outcome the database COMMITS, so a
// reply can never claim a change that did not happen. They quote the remembered words themselves and never show an
// id, a status, a score or any implementation vocabulary. Arabic is neutral simplified Modern Standard Arabic, first
// person, never addressing the reader with a gendered form; failures are framed as the process's («تغيّرت»), not a
// confession.
//
// TASK-APPROVED DELEGATED COPY (W3-MEGA-M §10: no large copy redesign; plain, concise, non-diagnostic). The Arabic is
// as amended by the LANG-01 controlled amendment (CA-03 for the W3-MEGA-M lines, CA-04 for the MEM-AR-01 lines;
// docs/canonical-authority/final-product-experience/lang/): it superseded the original Egyptian wording, which stays in
// the W3-MEGA-M and MEM-AR-01 records as history.
import type { MemoryControlOutcome } from './memory-control.types';
import type { MemorySubject } from './memory.types';

export type MemoryControlLanguage = 'ar' | 'en';

const MAX_QUOTED = 160;

export function quoteMemory(language: MemoryControlLanguage, content: string): string {
  const words = content.trim().replace(/\s+/gu, ' ');
  const bounded = words.length > MAX_QUOTED ? `${words.slice(0, MAX_QUOTED - 1).trimEnd()}…` : words;
  return language === 'ar' ? `«${bounded}»` : `“${bounded}”`;
}

type Line = Record<MemoryControlLanguage, string>;

const LINES = {
  inspectIntro: { ar: 'هذا ما أتذكّره من محادثاتنا:', en: "Here's what I remember from our conversations:" },
  // 0311 (Copy Gate): beside what has a time that went by.
  inspectPassed: { ar: '(انقضت المدة المتوقعة، ولا يُعرف كيف انتهى الأمر)', en: '(the expected time has passed, and how it turned out is not known)' },
  inspectOlder: { ar: 'وهناك أشياء أقدم أيضًا.', en: 'There are a few older things too.' },
  inspectKeptNotRelied: {
    ar: 'وهناك أشياء ما زلت أتذكّرها، لكنني لا أعتمد عليها بناءً على طلبك:',
    en: "And some things I still remember but don't rely on, as you asked:",
  },
  nothingRemembered: { ar: 'لا أتذكّر عنك شيئًا محددًا حتى الآن.', en: "I don't have anything specific remembered about you yet." },
  remembered: { ar: 'حسنًا، سأتذكّر هذا:', en: "Got it, I'll remember:" },
  alreadyRemembered: { ar: 'أتذكّر هذا بالفعل:', en: 'I already remember that:' },
  declinedSensitive: {
    ar: 'هذه معلومة حساسة، مثل كلمة مرور أو رمز أو رقم هوية، ولا أحتفظ بمثل هذه المعلومات.',
    en: "That looks sensitive, like a password, a code or an ID number, so I don't keep it.",
  },
  alreadyCorrect: { ar: 'أتذكّرها بهذا الشكل بالفعل:', en: 'I already have it that way:' },
  forgottenWords: { ar: 'حسنًا، نسيت ذلك ولن أعود إليه مرة أخرى.', en: "Done, I've forgotten that and won't bring it up again." },
  // ISR-01 (QAN-BL-INTEL-49, option A+): approved by the Product Owner, 2026-12-26 (exact Arabic). Said when the forgetting is not
  // finished yet, and when everything was read and nothing kept was the matter. "Forgotten" is said only when it is done.
  forgettingUnderWay: { ar: 'فهمت طلبك، لكن عملية النسيان لم تكتمل بعد.', en: "I understood your request, but the forgetting isn't complete yet." },
  forgettingNotFound: { ar: 'لم أتمكن من تحديد ما تقصده ضمن ما أتذكّره. يمكنك توضيحه لأبحث عنه من جديد.', en: "I couldn't identify what you mean in what I remember. You can clarify it, and I'll look again." },
  targetNotFound: { ar: 'لا أجد شيئًا كهذا فيما أتذكّره.', en: "I don't have anything like that in what I remember." },
  targetNotSpecified: { ar: 'ما المعلومة المقصودة تحديدًا؟', en: 'Which piece of information do you mean exactly?' },
  targetChanged: {
    ar: 'تغيّرت هذه المعلومة قبل أن أعدّلها، لذلك لم أغيّر شيئًا.',
    en: "That changed before I could update it, so I didn't change anything.",
  },
  declined: { ar: 'حسنًا، لم أغيّر شيئًا.', en: "OK, I haven't changed anything." },
  whichOne: { ar: 'أيّ هذه المعلومات هي المقصودة؟', en: 'Which one do you mean?' },
  oneAtATime: { ar: 'لنتناولها واحدة تلو الأخرى. بأيّها نبدأ؟', en: "Let's take them one at a time. Which one first?" },
  numberIsEnough: { ar: 'رقمها يكفي.', en: 'The number is enough.' },
  // MEM-AR-01C — PRODUCT OWNER LOCKED COPY (Task Contract §9.1), Arabic as amended by LANG-01 CA-04 (MEM-15 … MEM-17).
  // Exact bytes; pinned by the MEM-AR-01 static contract.
  subjectQuestion: { ar: 'أهذه المعلومة عنك أنت، أم عن شخص آخر؟', en: 'Is this about you or someone else?' },
  inspectAboutOthers: {
    ar: 'وهناك أيضًا أشياء أخبرتني بها عن أشخاص آخرين:',
    en: "And here are some things you've told me about other people:",
  },
  // CQ-1 (Product Owner, 2026-10-11): the same heading when no section precedes it, without «أيضًا» (LANG-01 CA-04).
  inspectAboutOthersFirst: {
    ar: 'هناك أشياء أخبرتني بها عن أشخاص آخرين:',
    en: "Here are some things you've told me about other people:",
  },
  // L-10 (Product Owner, 2026-10-12): the subject labels of otherwise identical clarification options. Exact bytes, Arabic
  // as amended by LANG-01 CA-04 (MEM-18, MEM-19).
  aboutYou: { ar: 'عنك أنت', en: 'about you' },
  aboutSomeoneElse: { ar: 'عن شخص آخر', en: 'about someone else' },
} satisfies Record<string, Line>;

/**
 * MEM-AR-01C: `aboutOthers` are the current Memories about someone else (subject OTHER). They follow the user's own
 * section (and «inspectOlder») and precede the not-relied section; UNATTRIBUTED Memories stay in the user's section,
 * exactly as before, without claiming whom they are about.
 */
export function inspectReply(
  language: MemoryControlLanguage,
  relied: ReadonlyArray<string>,
  notRelied: ReadonlyArray<string>,
  hasOlder: boolean,
  aboutOthers: ReadonlyArray<string> = [],
  passed: ReadonlySet<string> = new Set(),
): string {
  const line = (content: string) => `• ${quoteMemory(language, content)}${passed.has(content) ? ` ${LINES.inspectPassed[language]}` : ''}`;
  if (relied.length === 0 && notRelied.length === 0 && aboutOthers.length === 0) return LINES.nothingRemembered[language];
  const lines: string[] = [];
  if (relied.length > 0) {
    lines.push(LINES.inspectIntro[language], ...relied.map(line));
    if (hasOlder) lines.push(LINES.inspectOlder[language]);
  }
  if (aboutOthers.length > 0) {
    lines.push(relied.length > 0 ? LINES.inspectAboutOthers[language] : LINES.inspectAboutOthersFirst[language]);
    lines.push(...aboutOthers.map(line));
  }
  if (notRelied.length > 0) {
    lines.push(relied.length > 0 || aboutOthers.length > 0 ? LINES.inspectKeptNotRelied[language] : LINES.inspectKeptNotRelied[language].replace(/^وهناك/u, 'هناك').replace(/^And some/u, 'Some'));
    lines.push(...notRelied.map((content) => `• ${quoteMemory(language, content)}`));
  }
  return lines.join('\n');
}

export function rememberedReply(language: MemoryControlLanguage, content: string): string {
  return `${LINES.remembered[language]} ${quoteMemory(language, content)}`;
}

export function alreadyRememberedReply(language: MemoryControlLanguage, content: string): string {
  return `${LINES.alreadyRemembered[language]} ${quoteMemory(language, content)}`;
}

export function correctedReply(language: MemoryControlLanguage, previous: string, current: string): string {
  return language === 'ar'
    ? `حسنًا، صحّحتها. أصبحت أتذكّر ${quoteMemory(language, current)} بدلًا من ${quoteMemory(language, previous)}.`
    : `Got it, I've corrected it. I now remember ${quoteMemory(language, current)} instead of ${quoteMemory(language, previous)}.`;
}

export function alreadyCorrectReply(language: MemoryControlLanguage, content: string): string {
  return `${LINES.alreadyCorrect[language]} ${quoteMemory(language, content)}`;
}

export function forgottenReply(language: MemoryControlLanguage, content: string): string {
  return language === 'ar'
    ? `حسنًا، نسيت ${quoteMemory(language, content)} ولن أعود إليه مرة أخرى.`
    : `Done, I've forgotten ${quoteMemory(language, content)} and won't bring it up again.`;
}

/** How a forgetting stands (0310, server_forgetting_state_v1). */
export type ForgettingState = 'FOUND' | 'NOT_FOUND' | 'UNFINISHED';

export function forgettingUnderWayReply(language: MemoryControlLanguage): string {
  return LINES.forgettingUnderWay[language];
}

/** ISR-01 Stage 5 (0297; 0310): the answer to that yes says what was done - forgotten only once it is. */
export function forgottenWordsReply(language: MemoryControlLanguage, state: ForgettingState): string {
  return (state === 'FOUND' ? LINES.forgottenWords : state === 'NOT_FOUND' ? LINES.forgettingNotFound : LINES.forgettingUnderWay)[language];
}

export function disabledReply(language: MemoryControlLanguage, content: string): string {
  return language === 'ar'
    ? `حسنًا، لن أعتمد على ${quoteMemory(language, content)} في محادثاتنا، لكنني سأظل أتذكّرها.`
    : `Done, I won't rely on ${quoteMemory(language, content)} when we talk, but I'll keep it.`;
}

/**
 * One option: "do you mean …?"; several: a short numbered list. Only the remembered words are shown - and (L-10) when
 * options would read the same while their established subjects differ, each of those with an established subject also
 * says whom it is about. An option whose subject was never established is never labelled. `subjects` follows `options`.
 */
export function clarificationReply(
  language: MemoryControlLanguage, options: ReadonlyArray<string>, oneAtATime = false,
  subjects: ReadonlyArray<MemorySubject | null | undefined> = [],
): string {
  if (options.length === 1) {
    return language === 'ar' ? `هل المقصود ${quoteMemory(language, options[0])}؟` : `Do you mean ${quoteMemory(language, options[0])}?`;
  }
  const shown = options.map((content) => quoteMemory(language, content));
  const labelled = (index: number): boolean => {
    const subject = subjects[index];
    return (subject === 'SELF' || subject === 'OTHER')
      && shown.some((words, other) => other !== index && words === shown[index] && (subjects[other] === 'SELF' || subjects[other] === 'OTHER') && subjects[other] !== subject);
  };
  return [
    oneAtATime ? LINES.oneAtATime[language] : LINES.whichOne[language],
    ...shown.map((words, index) => `${index + 1}. ${words}${labelled(index) ? ` — ${(subjects[index] === 'SELF' ? LINES.aboutYou : LINES.aboutSomeoneElse)[language]}` : ''}`),
    LINES.numberIsEnough[language],
  ].join('\n');
}

/** Replies that carry no remembered words. */
export function plainReply(
  language: MemoryControlLanguage,
  outcome: Extract<MemoryControlOutcome, 'DECLINED_SENSITIVE' | 'TARGET_NOT_FOUND' | 'TARGET_NOT_SPECIFIED' | 'TARGET_CHANGED' | 'CLARIFICATION_DECLINED'>,
): string {
  switch (outcome) {
    case 'DECLINED_SENSITIVE': return LINES.declinedSensitive[language];
    case 'TARGET_NOT_FOUND': return LINES.targetNotFound[language];
    case 'TARGET_NOT_SPECIFIED': return LINES.targetNotSpecified[language];
    case 'TARGET_CHANGED': return LINES.targetChanged[language];
    case 'CLARIFICATION_DECLINED': return LINES.declined[language];
  }
}

// S8B-03 (CP1, E8) — PRODUCT OWNER APPROVED COPY (Copy Gate C-54 ... C-57, 2026-10-31). Exact bytes; «…» / “…” is the
// quoted remembered words, exactly as every other line here quotes them. Pinned by the S8B-03 static contract.
const VOICE_LINES = {
  notHeardClearly: {
    ar: 'لم تكن الرسالة الصوتية واضحة بما يكفي لتنفيذ هذا الطلب، لذلك لم أغيّر شيئًا. يمكن كتابة الطلب أو تسجيله من جديد.',
    en: "The voice message wasn't clear enough to act on this request, so I haven't changed anything. The request can be typed or recorded again.",
  },
} satisfies Record<string, Line>;

/** C-54: a spoken command not heard clearly enough; nothing changed. */
export function notHeardClearlyReply(language: MemoryControlLanguage): string {
  return VOICE_LINES.notHeardClearly[language];
}

/** C-55: the confirmation a spoken FORGET always asks first. */
export function voiceForgetQuestion(language: MemoryControlLanguage, content: string): string {
  return language === 'ar' ? `هل المقصود نسيان ${quoteMemory(language, content)}؟` : `Should I forget ${quoteMemory(language, content)}?`;
}

/** C-56: the confirmation a spoken DISABLE always asks first. */
export function voiceDisableQuestion(language: MemoryControlLanguage, content: string): string {
  return language === 'ar'
    ? `هل المقصود التوقف عن الاعتماد على ${quoteMemory(language, content)}؟`
    : `Should I stop relying on ${quoteMemory(language, content)}?`;
}

/** C-57: a spoken correction that asks for confirmation shows the old and the new words together. */
export function voiceCorrectionQuestion(language: MemoryControlLanguage, previous: string, current: string): string {
  return language === 'ar'
    ? `هل المقصود تصحيح ${quoteMemory(language, previous)} إلى ${quoteMemory(language, current)}؟`
    : `Should I change ${quoteMemory(language, previous)} to ${quoteMemory(language, current)}?`;
}

/** MEM-AR-01C: the one question asked when a remember request does not say whom it is about. */
export function subjectQuestionReply(language: MemoryControlLanguage): string {
  return LINES.subjectQuestion[language];
}
