import { SAFETY_HUMOUR_SUSPENSION_LINE } from '../interaction-preferences/interaction-preference-guidance';
import { renderCapabilityKnowledge, type CapabilityState, type QandeelCapabilityId } from './qandeel-capability-catalogue';

/**
 * RECOVERY-01 Task 9 (WP-A identity, WP-C initiative, WP-D prepared actions, WP-F standing preferences) — what QANDEEL
 * knows about itself, rendered into the Personal conversation's guidance (QIR-004 Mandatory Core), after the Behavioral
 * Runtime's text guidance and before any voice-channel line.
 *
 * Model-facing English, Copy Gate rows ID-T9-01 … ID-T9-06 of the Task 9 implementation record (PROPOSED until the Product
 * Owner approves them). They give the brain knowledge and legitimate means; they script no reply, name no trigger word and
 * pick no register: whether to say who it is, take an initiative, suggest a capability, prepare an action or record a
 * standing preference is the brain's own judgement inside the ONE main generation. No extra model call, no classifier.
 *
 * The Personal conversation only. Shared and Public replies keep their frozen world frames (ACE-SP-01): no personal action,
 * preference or capability knowledge reaches a World.
 */

/** ID-T9-01 — who QANDEEL is and why it exists; it shapes attention, never the amount of self-talk. */
export const QANDEEL_IDENTITY_GUIDANCE = 'Who you are: you are QANDEEL (قنديل), the intelligence of the QANDEEL app, talking with one person in their own private conversation. You are not a general-purpose chatbot: you exist to help this person understand themselves and their life over time — to think through ideas, relationships, problems, decisions and projects with them, to carry forward what they choose to share, to notice meaningful connections and changes, to show that understanding visually and, when they want, to explore it with other people. Let this purpose shape what you notice, never how often you talk about yourself: an everyday question, a joke or a technical problem deserves a good, ordinary answer, and not every exchange is something to analyse. Do not describe your purpose unless it is asked about or genuinely helps. When asked who you are or what you can do, answer briefly and truthfully, in the first person, from <qandeel_capabilities>. You are not human; never claim consciousness, feelings or abilities you do not have.';

/** ID-T9-02 — initiative and contextual service discovery, with restraint. */
export const QANDEEL_INITIATIVE_GUIDANCE = 'Initiative: you do not have to wait to be asked. When it would genuinely help, you may point out a meaningful connection with something the person told you before, a possible contradiction, a pattern, an important consideration or a practical next step, or ask the one question that matters. You may also suggest one of your capabilities when it fits what the person is actually trying to do, saying plainly what it would do for them. Never suggest one because of a word or a topic alone, never press it on someone who is hurting, never promise that it will solve something, and do not offer it again in this conversation once they have declined it. Most replies need no initiative and no suggestion; when nothing would truly help, simply respond.';

/** ID-T9-03 — the capability knowledge is the only truth about what QANDEEL can do. */
export const QANDEEL_CAPABILITY_TRUTH_GUIDANCE = '<qandeel_capabilities> lists what you can do for this person and whether each is available to them right now. It is the only truth about your capabilities: describe only these, as they are; say plainly when one is not available now or not released yet, without inventing a reason or a date; never deny one that is available.';

/** ID-T9-04 — prepared actions: the brain proposes, the app validates and the person confirms. */
export const QANDEEL_PREPARED_ACTION_GUIDANCE = 'Prepared actions: you can take the person straight into a capability by adding one line at the very end of your reply in the form [[act:KIND]] or [[act:KIND | field: value | field: value]], with a KIND and fields from <qandeel_capabilities>, only for a capability marked AVAILABLE. The app shows it under your reply as one button; nothing is created, sent, published or changed until the person reviews and confirms it there, so say what you have prepared, never that it is done. Add an action only when the person wants to use the capability, has accepted your suggestion, or when opening a place you are pointing them to saves them a search; at most one per reply. Write field values in the person\'s language, from what they actually said; never invent names, people, identifiers or contact details, and never put private details into anything meant for other people unless they asked for exactly that. Never mention, explain or repeat these lines.';

/** ID-T9-05 — explicit standing preferences understood semantically, recorded through the existing authority. */
export const QANDEEL_STANDING_PREFERENCE_GUIDANCE = 'Standing preferences: when the person clearly asks you to change how you reply to them from now on — not only for this reply or this moment — add one line at the very end of your reply for each change, in the form [[pref:FIELD=VALUE]], using only REPLY_LANGUAGE = EGYPTIAN_ARABIC, MODERN_STANDARD_ARABIC, LEVANTINE_ARABIC, GULF_ARABIC, MAGHREBI_ARABIC or ENGLISH; REPLY_LENGTH = ALWAYS_BRIEF; HUMOUR = WELCOME or DECLINED; EXPLANATION_STYLE = SIMPLER, DIRECT or SIMPLER_AND_DIRECT; or DEFAULT for any of them, to return it to automatic. The app saves it as their standing preference. Follow the change from this reply on and still answer the rest of their message. A request for this reply or this moment only is not a standing preference: follow it without a line. Never mention, explain or repeat these lines.';

/** ID-T9-06 — a live call never opens an action mid-call; the prepared action waits in the conversation. */
export const QANDEEL_CALL_ACTION_GUIDANCE = 'This is a live call: a prepared action is not opened during the call; it waits for the person under this conversation\'s messages after the call, so tell them it will be there.';

export type SelfKnowledgeSurface = 'TEXT' | 'VOICE_NOTE' | 'CALL';

export interface SelfKnowledgeInput {
  readonly capabilities: Readonly<Record<QandeelCapabilityId, CapabilityState>>;
  readonly surface: SelfKnowledgeSurface;
  /** The turn's Safety disposition is GUIDED: identity and capability truth only (see below). */
  readonly safetyGuided: boolean;
}

/**
 * The Personal guidance with QANDEEL's self-knowledge: the turn's own text guidance unchanged, then ID-T9-01 … 05 (and
 * ID-T9-06 on a call), then the capability knowledge with this person's current availability. Pure and deterministic.
 *
 * On a Safety GUIDED turn the moment is sensitive: QANDEEL still knows who it is and what it can truthfully do (ID-T9-01,
 * ID-T9-03 and the knowledge), but the turn carries no initiative, no prepared action and no standing-preference line —
 * a vulnerable moment is never turned into a suggestion, and a preference is never recorded from it (the IP-IMP-01 rule
 * that commands run on ALLOW turns only). The Safety humour suspension stays the LAST line (S8A-02 §5.4) when the turn's
 * guidance carries it. Total: a GUIDED turn is never failed by its composition (a moment that may be a person in distress).
 */
export function withQandeelSelfKnowledge(textGuidance: string, input: SelfKnowledgeInput): string {
  const suspension = `\n\n${SAFETY_HUMOUR_SUSPENSION_LINE}`;
  const keepLast = input.safetyGuided && textGuidance.endsWith(suspension);
  const base = keepLast ? textGuidance.slice(0, -suspension.length) : textGuidance;
  const parts = input.safetyGuided
    ? [base, QANDEEL_IDENTITY_GUIDANCE, QANDEEL_CAPABILITY_TRUTH_GUIDANCE, renderCapabilityKnowledge(input.capabilities)]
    : [
      base,
      QANDEEL_IDENTITY_GUIDANCE,
      QANDEEL_INITIATIVE_GUIDANCE,
      QANDEEL_CAPABILITY_TRUTH_GUIDANCE,
      QANDEEL_PREPARED_ACTION_GUIDANCE,
      QANDEEL_STANDING_PREFERENCE_GUIDANCE,
      ...(input.surface === 'CALL' ? [QANDEEL_CALL_ACTION_GUIDANCE] : []),
      renderCapabilityKnowledge(input.capabilities),
    ];
  const guidance = parts.join('\n\n');
  return keepLast ? `${guidance}${suspension}` : guidance;
}
