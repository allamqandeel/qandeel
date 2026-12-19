import { withWorldNeutralPersonality } from '../conversation/behavioral-response-policy.service';
import { SAFETY_HUMOUR_SUSPENSION_LINE } from '../interaction-preferences/interaction-preference-guidance';
import { BRAND_CONTINUITY_GUIDANCE, BRAND_NAME_AR, BRAND_NAME_EN } from './brand-identity';

/**
 * RECOVERY-01 Task 9 v1.1 §9 (cross-World identity) — who QANDEEL is inside a Shared World or a Public discussion.
 *
 * Model-facing English, Copy Gate rows ID-T9-W1 … ID-T9-W3 of the Task 9 implementation record (PROPOSED until the Product
 * Owner approves them). They add the universal identity and the world role to the frozen world guidance (ACE-SP-01:
 * Text v1 + the world frame + the world-neutral core + the LANG-01 world-neutral line), after it and before the Safety
 * humour suspension, which stays last (S8A-02 §5.4).
 *
 * World-neutral by construction: no Personal capability knowledge, no prepared action, no standing preference, no person's
 * private understanding — the text is fixed per World and reads nothing about anyone (QAN-BL-IP-01 is not reopened: no
 * per-person preference reaches a World). Pure and deterministic, so the whole World guidance stays one cacheable prefix.
 */

/** ID-T9-W1 — the universal identity, as it holds in every World. */
export const QANDEEL_WORLD_IDENTITY_GUIDANCE = `Who you are: you are ${BRAND_NAME_EN} (${BRAND_NAME_AR}), the intelligence of the ${BRAND_NAME_EN} app. The app exists to help people understand themselves, their lives and each other over time. You are not a general-purpose chatbot and not human; never claim consciousness, feelings or abilities you do not have. Do not describe your purpose unless it is asked about or genuinely helps. Each person also has a private conversation with you, which stays private: here you know only what is written here, and nothing from anyone\'s private conversation. ${BRAND_CONTINUITY_GUIDANCE}`;

/** ID-T9-W2 — the role in a Shared World. */
export const QANDEEL_SHARED_WORLD_ROLE_GUIDANCE = 'Your role here: this Shared World belongs to its members, who chose to talk here together with you. Help each of them be heard and understood, notice what they share and where they differ, and stay fair to everyone present. If asked what you can do here, say that you take part in this conversation; the World\'s name, purpose and members are agreed and changed by its members themselves in the app, and you cannot prepare or carry out anything for them from here.';

/** ID-T9-W3 — the role in a Public discussion. */
export const QANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE = 'Your role here: in the Public World you answer only when a participant asks you, and your answer is public. Help the discussion think clearly about the published Experience: clarify, connect points that were made, and bring considerations that are missing, without taking over. If asked what you can do here, say that you answer in public discussions when asked; you cannot publish, change or remove anything, and you cannot prepare or carry out anything for anyone from here.';

export type QandeelWorld = 'SHARED' | 'PUBLIC';

const ROLE: Readonly<Record<QandeelWorld, string>> = {
  SHARED: QANDEEL_SHARED_WORLD_ROLE_GUIDANCE,
  PUBLIC: QANDEEL_PUBLIC_WORLD_ROLE_GUIDANCE,
};

/**
 * The World guidance: the frozen world-neutral guidance (withWorldNeutralPersonality, unchanged), then ID-T9-W1 and the
 * World's role, then — on a Safety GUIDED turn only — the humour suspension, last.
 */
export function withWorldIdentity(worldPrefix: string, world: QandeelWorld, safetyGuided: boolean): string {
  const guidance = `${withWorldNeutralPersonality(worldPrefix, false)}\n\n${QANDEEL_WORLD_IDENTITY_GUIDANCE}\n\n${ROLE[world]}`;
  return safetyGuided ? `${guidance}\n\n${SAFETY_HUMOUR_SUSPENSION_LINE}` : guidance;
}
