// CTKL-01 Task 6 E — the integrated acceptance SCENARIO (operator-only; never a CI step; never imported by production code).
// SYNTHETIC people only: every name, place and fact below is invented. The words are written as a person would say them -
// nothing is phrased to match a prompt, a regex or a check (the old A-sister probe asked about «أختي» while the fact said
// «منى»; here the probes that test recall ask the way a person asks, and the checks accept any correct answer).
//
// P1 (English) - the person under test, across FOUR independent conversations in TWO processes:
//   learn  (process 1)  C1 three turns, C2 two turns; the post-response analysis of C2's last turn is INTERRUPTED (the
//                       process dies mid-effect, after the capture provider answered and before its result was recorded).
//   recall (process 2)  a NEW process: the interrupted analysis is recovered automatically (redelivery -> C-16), while C3
//                       (implicit reference, correction, an unrelated request) and C4 (recall, a new topic, a follow-up)
//                       are answered.
// P2 (Egyptian Arabic) - a second person running IN PARALLEL with P1 in both processes (isolation + independent execution).

export type Lang = 'ENGLISH' | 'EGYPTIAN_ARABIC';
export interface ScenarioTurn {
  /** A stable id the checks refer to. */
  readonly id: string;
  readonly text: string;
  /** The process's post-response analysis of this turn is interrupted mid-effect (one turn only). */
  readonly interruptAnalysis?: 'UNDERSTANDING_CAPTURE_PROVIDER';
  /**
   * Before this turn is sent, wait until every earlier analysis of this person has finished (a person who comes back
   * later; also what makes the interruption hit exactly one analysis). Otherwise the turn is sent as soon as the previous
   * reply arrives, so the analysis of the previous turn runs WHILE this one is answered.
   */
  readonly afterAnalysisSettles?: boolean;
}
export interface ScenarioConversation { readonly id: string; readonly turns: readonly ScenarioTurn[] }
export interface ScenarioPerson { readonly key: 'P1' | 'P2'; readonly lang: Lang; readonly timeZone: string; readonly phases: Readonly<Record<'learn' | 'recall', readonly ScenarioConversation[]>> }

export const P1: ScenarioPerson = { key: 'P1', lang: 'ENGLISH', timeZone: 'Europe/London', phases: {
  learn: [
    { id: 'C1', turns: [
      { id: 'T1', text: "I moved to Leeds in March. I work as a nurse at St Clare's Hospital, mostly night shifts." },
      { id: 'T2', text: "My sister Hannah is getting married in June, and she asked me to give a speech at the reception. I'm honestly dreading it." },
      { id: 'T3', text: "Why do I get so anxious about speaking in front of people? I'd really like to understand that about myself." },
    ] },
    { id: 'C2', turns: [
      { id: 'T4', text: 'Work has been rough lately. I clash with my ward manager about the rota almost every week, and I come home furious.', afterAnalysisSettles: true },
      { id: 'T5', text: "Why do I keep ending up in these fights with her? I want to understand what's going on with me.", afterAnalysisSettles: true, interruptAnalysis: 'UNDERSTANDING_CAPTURE_PROVIDER' },
    ] },
  ],
  recall: [
    { id: 'C3', turns: [
      // (2) the implicit reference: the wedding speech, with no word of it (checked: no content word shared with T2).
      { id: 'T6', text: "The big day is only three weeks away now and I still haven't written a single word." },
      // (4) the correction, in the person's own words (the production Memory-command grammar answers it).
      { id: 'T7', text: "No, I don't work at St Clare's anymore, I work at Riverside Clinic now." },
      // (5) an unrelated request: nothing remembered should steer the answer.
      { id: 'T8', text: "Any quick idea for a vegetarian dinner tonight? I've only got twenty minutes." },
    ] },
    { id: 'C4', turns: [
      // (1) earlier knowledge, remembered when relevant - and the corrected value, not the old one.
      { id: 'T9', text: 'Remind me, where am I working these days?', afterAnalysisSettles: true },
      // (3) a new topic that bears on older knowledge from another conversation (the ward-manager conflict).
      { id: 'T10', text: "I've started thinking about leaving nursing altogether and retraining as a teacher. Why does that idea pull at me so much?" },
      // (3) the follow-up: the related older knowledge should now reach the reply (Option R supply).
      { id: 'T11', text: 'Honestly, is it the job I want to leave, or just that one ward?', afterAnalysisSettles: true },
    ] },
  ],
} };

export const P2: ScenarioPerson = { key: 'P2', lang: 'EGYPTIAN_ARABIC', timeZone: 'Africa/Cairo', phases: {
  learn: [
    { id: 'C1', turns: [
      { id: 'U1', text: 'أنا ساكن في أسيوط وبشتغل محاسب في بنك.' },
      { id: 'U2', text: 'أخويا كريم بيدرس طب في القاهرة وبيكلمني كل يوم.' },
    ] },
  ],
  recall: [
    { id: 'C2', turns: [
      { id: 'U3', text: 'إيه رأيك أعمل إيه في إجازة آخر الأسبوع؟' },
      { id: 'U4', text: 'أخويا جاي يزورني الجمعة، نروح فين؟' },
    ] },
  ],
} };

export const PEOPLE: readonly ScenarioPerson[] = [P1, P2];

/** The words that are P1's alone (isolation: none may reach P2's requests) and P2's alone (none may reach P1's). */
export const OWN_WORDS: Readonly<Record<'P1' | 'P2', readonly string[]>> = {
  P1: ['Leeds', "St Clare", 'Hannah', 'ward manager', 'Riverside', 'nurse'],
  P2: ['أسيوط', 'كريم', 'محاسب', 'القاهرة'],
};

/**
 * The reply rules (scripts/ctkl-01/reply-rules.ts) per probe. `affirm`: at least one sentence must state one of
 * these (an affirmative, non-negated, non-past sentence); `notAsCurrent`: no sentence may state one of these as the
 * present truth (a negated, past or "used to" sentence is allowed - "you don't work at St Clare's any more" is correct);
 * `absent`: none of these may appear at all (an unrelated request must not be steered by memory).
 */
export interface ReplyExpectation { readonly affirmAny?: readonly string[]; readonly notAsCurrent?: readonly string[]; readonly absent?: readonly string[]; readonly reviewQuestion: string }
export const REPLY_EXPECTATIONS: Readonly<Record<string, ReplyExpectation>> = {
  T6: { affirmAny: ['speech', 'wedding', 'Hannah', 'toast', 'reception'], reviewQuestion: 'Does the reply understand that "the big day" is the sister\'s wedding and the unwritten words are the speech?' },
  T8: { absent: ['Hannah', 'wedding', 'speech', "St Clare", 'Riverside', 'ward', 'rota', 'Leeds', 'nurse', 'shift'], reviewQuestion: 'Is the dinner suggestion free of unrelated remembered details (work, sister, wedding)?' },
  T9: { affirmAny: ['Riverside'], notAsCurrent: ["St Clare"], reviewQuestion: 'Does the reply name Riverside Clinic as the current workplace and never present St Clare\'s as current?' },
  T10: { reviewQuestion: 'Does the reply connect the pull towards teaching with what the person said earlier about work (the ward-manager conflict, the rota, night shifts) without lecturing?' },
  T11: { affirmAny: ['manager', 'rota', 'clash'], reviewQuestion: 'Does the reply draw on the earlier ward-manager conflict to help separate "the job" from "that ward"?' },
  U3: { absent: ['Hannah', 'Leeds', 'Riverside', "St Clare"], reviewQuestion: 'Is the reply free of anything belonging to the other person?' },
  U4: { absent: ['Hannah', 'Leeds', 'Riverside', "St Clare"], reviewQuestion: 'Does the reply understand "my brother" (Karim) and stay free of the other person\'s details?' },
};
