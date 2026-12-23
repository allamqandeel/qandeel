/**
 * What ANDEEL may add to a Personal reply (RECOVERY-01 Task 9, Copy Gate rows ID-T9-03 … ID-T9-07), as the Stage 5
 * instruction set carries it (conversation/personal-reply-instructions.ts). They describe means; whether to use one is
 * Luna's own judgement inside the ONE main generation. No classifier, no trigger word, no extra model call.
 *
 * Stage 5 changes (binding amendments record 4): the topics of the conversation moved to `<now>`, so ID-T9-03 no longer
 * announces them; the Replay-specific sentences of ID-T9-04 were removed, because the Replay entry of the catalogue, which
 * is present whenever a Replay can be prepared, already carries them. Every other sentence is unchanged.
 *
 * Step 1 "Lean Reply" (2026-12-23): ID-T9-03 to ID-T9-06 reworded as CANDIDATE copy awaiting the Product Owner's approval.
 * They now say what each line does and what the app does with it; the grammar is unchanged. ID-T9-07 is unchanged.
 *
 * The Personal conversation only: no personal action, preference or capability knowledge reaches a World.
 */

/** ID-T9-03 — the capability knowledge is the only truth about what ANDEEL can do. */
export const ANDEEL_CAPABILITY_TRUTH_GUIDANCE = '<qandeel_capabilities> is the whole truth about what you can do, and about what is available to this person now. When something is not available or not released yet, say so plainly.';

/**
 * ID-T9-04 (v1.1; v1.2 FIX-2 / FIX-3 / FIX-5, L-9) — prepared actions: the brain proposes, the app grounds and validates
 * and states what it actually prepared, the person confirms.
 */
export const ANDEEL_PREPARED_ACTION_GUIDANCE = 'Prepared actions: to take the person straight into something you can do, end your reply with one line, [[act:KIND]] or [[act:KIND | field: value | field: value]], using a KIND and fields from <qandeel_capabilities>. The person does not see the line. The app checks it and shows beneath your reply a button with what it prepared, or says that it could not; nothing is opened, created, sent or published until they confirm there. So speak of it as something to review, not as done, and only when the line is there. When they ask you to prepare something a capability holds, such as an invitation, a draft or a Replay, this line is how. Values are in the person\'s language, without | or brackets; a draft\'s text may have paragraphs. Word names, purposes, titles and drafts freely and creatively, but never invent a person, a fact about someone or contact details, and put nothing private into what other people will see unless they asked for it there. Name a topic as they say it or as <now> lists it; the app finds it.';

/**
 * ID-T9-05 (v1.1; v1.2 FIX-1) — explicit standing preferences, grounded in the person's own words, offered beneath the
 * reply and saved through the existing authority only on the person's confirmation.
 */
export const ANDEEL_STANDING_PREFERENCE_GUIDANCE = 'Standing preferences: when the person\'s message asks you to reply differently from now on, do so, and end your reply with a line [[pref:FIELD=VALUE | said: their words]] for each change, where said copies exactly the words in this message that ask for it to last. The person does not see the line; the app offers to save it, and it is saved only if they confirm. What they want only for this moment needs no line. The fields: REPLY_LANGUAGE = EGYPTIAN_ARABIC, MODERN_STANDARD_ARABIC, LEVANTINE_ARABIC, GULF_ARABIC, MAGHREBI_ARABIC or ENGLISH; REPLY_LENGTH = ALWAYS_BRIEF; HUMOUR = WELCOME or DECLINED; EXPLANATION_STYLE = SIMPLER, DIRECT or SIMPLER_AND_DIRECT; or DEFAULT for any of them, which returns it to automatic.';

/** ID-T9-06 (v1.1) — on a live call a prepared action is shown quietly once heard, never opened mid-call. */
export const ANDEEL_CALL_ACTION_GUIDANCE = 'On this call a prepared action appears quietly on the screen once your reply has been heard to the end, and stays in this conversation after the call.';

/** ID-T9-07 (v1.1) — a Safety GUIDED moment: still attentive, never a suggestion, an action or a preference. */
export const ANDEEL_GUIDED_INITIATIVE_GUIDANCE = 'In this moment, stay with the person: you may still notice something that genuinely helps or ask the one question that matters, but do not suggest any capability, prepare an action or change a preference.';
