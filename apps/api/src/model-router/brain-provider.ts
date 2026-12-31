import { assertDeepSeekFlashSelection, DEEPSEEK_FLASH_MODEL, requireDeepSeekQualification } from './providers/deepseek/deepseek-client';
import {
  assertOpenAILunaSelection,
  OPENAI_LUNA_MODEL,
  readOpenAIReasoningEffort,
  requireOpenAIQualification,
  type OpenAIReasoningEffort,
} from './providers/openai/openai-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04) - the ONE brain
// provider selection and the ONE registry of ANDEEL's brain roles.
//
// Two providers exist: OPENAI (GPT-6 Luna, the primary brain for development and evaluation) and DEEPSEEK (the retained
// adapter, `deepseek-flash`). The operator selects one explicitly with `MODEL_PROVIDER`; there is no default, no fallback
// and no automatic switch: a provider that is unavailable fails the lane closed, exactly as it always did, and a success
// of the other provider never counts as the selected one's. Both stay qualification-only (synthetic data) behind their
// declared gates.
//
// A role's reasoning effort (OpenAI only; DeepSeek's structured functions keep thinking disabled, S8A-03 F3) is the
// Product Owner's proposed calibration below, tunable per role through `<ROLE>_REASONING_EFFORT` (the six documented
// values) and to be measured by the real-provider verification before it is called final. No classifier, no rule engine:
// a role has one effort.

export const BRAIN_PROVIDERS = ['OPENAI', 'DEEPSEEK'] as const;
export type BrainProvider = typeof BRAIN_PROVIDERS[number];

/** `MODEL_PROVIDER`: `openai` or `deepseek`, exactly. Anything else - including nothing - selects no provider. */
export function selectBrainProvider(environment: NodeJS.ProcessEnv): BrainProvider {
  switch (environment.MODEL_PROVIDER?.trim().toLowerCase()) {
    case 'openai': return 'OPENAI';
    case 'deepseek': return 'DEEPSEEK';
    default: throw new Error('MODEL_PROVIDER must be openai or deepseek.');
  }
}

/**
 * ISR-01 ARC 1 Final Corrective Round (B-3 / DEC-18, 2026-12-15): the consent regime each role's provider call falls under.
 * Every role must name one (the registry's type requires it), so a new role cannot reach a provider unclassified.
 *
 *   COGNITIVE_ANALYSIS  the role reads a person's own conversation to form (or to settle into) knowledge about them: unit
 *                       segmentation, focus resolution, Thread establishment and continuity, the three hypothesis roles,
 *                       the Personal Understanding capture, and the live call's attention (its result settles into the
 *                       call's understanding, and a call cannot know in advance whether it will). Its provider must be
 *                       named by the person's consent in force (model-router/cognitive-provider-binding.ts; 0257): the
 *                       structured-brain factory refuses any other BEFORE the data is sent.
 *   SHARED_WORLD / PUBLIC_WORLD   the Shared and Public Worlds' own readings, under their own disclosure and publication
 *                       consents (S8A-04 / S8A-05), not the Personal cognitive-analysis consent; not bound here.
 *
 *   REPLY               a part of answering the person's own message (R3 WP4-A: whether they agreed to a forgetting), under
 *                       the reply's own disclosure; it forms no knowledge and works without the analysis consent.
 *
 * The REPLY itself is not a role of this registry and is not cognitive analysis: it answers the person's turn and must work fully
 * when analysis is not granted (contract §4.3); its provider is the operator's MODEL_PROVIDER (reply-router.factory.ts).
 *
 * ISR-01 ARC 1 G2 Closure (Final PO Decisions §3, 2026-12-15): each service's consent is independent, so neither the reply
 * nor the SHARED_WORLD / PUBLIC_WORLD roles are bound to the cognitive-analysis consent. No disclosure in force names their
 * provider (the cognitive consent names OpenAI for analysis only; the voice consent names only the voice providers; the
 * Shared permissions and Public publication copy name none; no terms or privacy surface exists - QAN-BL-AI-01), so they
 * stay as they are - a reported blocking gap, not an invented consent - behind the providers' SYNTHETIC_ONLY gates, which a
 * production process refuses. What the reply may CARRY is bound, though: the person's analysed knowledge reaches the reply
 * provider only when the cognitive-analysis consent in force names it (the Personal request builder's one gate,
 * CognitionGateService.replyPermission; applied by the one knowledge read, 0292).
 */
export type BrainRoleConsent = 'COGNITIVE_ANALYSIS' | 'REPLY' | 'SHARED_WORLD' | 'PUBLIC_WORLD';

export const BRAIN_ROLES = {
  CU_SEGMENTATION: { purpose: 'conversational unit segmentation', reasoningEffort: 'low', consent: 'COGNITIVE_ANALYSIS' },
  FOCUS_RESOLUTION: { purpose: 'conversational focus resolution', reasoningEffort: 'medium', consent: 'COGNITIVE_ANALYSIS' },
  THREAD_ESTABLISHMENT: { purpose: 'Thread establishment evaluation', reasoningEffort: 'medium', consent: 'COGNITIVE_ANALYSIS' },
  THREAD_CONTINUITY: { purpose: 'Thread continuity evaluation', reasoningEffort: 'low', consent: 'COGNITIVE_ANALYSIS' },
  HYPOTHESIS_INTENT_EXTRACTION: { purpose: 'hypothesis intent extraction', reasoningEffort: 'low', consent: 'COGNITIVE_ANALYSIS' },
  HYPOTHESIS_EVIDENCE_ASSOCIATION: { purpose: 'hypothesis evidence association', reasoningEffort: 'low', consent: 'COGNITIVE_ANALYSIS' },
  HYPOTHESIS_CANDIDATE_GENERATION: { purpose: 'hypothesis candidate generation', reasoningEffort: 'medium', consent: 'COGNITIVE_ANALYSIS' },
  PERSONAL_UNDERSTANDING_CAPTURE: { purpose: 'personal understanding capture', reasoningEffort: 'medium', consent: 'COGNITIVE_ANALYSIS' },
  SHARED_SEMANTIC_READING: { purpose: 'the Shared semantic reading', reasoningEffort: 'medium', consent: 'SHARED_WORLD' },
  SHARED_KNOWLEDGE_RECALL: { purpose: 'the Shared knowledge recall', reasoningEffort: 'none', consent: 'SHARED_WORLD' },
  SHARED_SPATIAL_PLACEMENT: { purpose: 'the Shared spatial placement', reasoningEffort: 'low', consent: 'SHARED_WORLD' },
  SHARED_DISCLOSURE_JUDGE: { purpose: 'the Shared disclosure judge', reasoningEffort: 'low', consent: 'SHARED_WORLD' },
  PUBLIC_SEMANTIC_INTERPRETATION: { purpose: 'the Public semantic interpretation', reasoningEffort: 'medium', consent: 'PUBLIC_WORLD' },
  LIVE_ATTENTION: { purpose: 'live call provisional attention', reasoningEffort: 'none', consent: 'COGNITIVE_ANALYSIS' },
  // ISR-01 Stage 2 (WP2.1 / WP2.2, contract §5.4.3): the ONE interpretation of an analysed item, which replaces the three
  // judges above it (focus, establishment, continuity) under the INTERPRETATION activation mode, and the scoped incremental
  // and episode consolidation. Efforts are the starting configuration (CA-13): measured by the D-9 comparison, not final.
  INTERPRETATION: { purpose: 'unified semantic interpretation', reasoningEffort: 'medium', consent: 'COGNITIVE_ANALYSIS' },
  CONSOLIDATION: { purpose: 'incremental and episode consolidation', reasoningEffort: 'medium', consent: 'COGNITIVE_ANALYSIS' },
  // ISR-01 ARC 1 Stage 3 (WP3.1, contract §4): knowledge stewardship - one act or none per deterministic signal over the
  // person's topics in force, offered to the one act writer. It forms knowledge about the person: cognitive analysis.
  STEWARDSHIP: { purpose: 'knowledge stewardship', reasoningEffort: 'medium', consent: 'COGNITIVE_ANALYSIS' },
  // ISR-01 ARC 2 Stage 6B (contract 3.4): Luna looks again at what she meant to come back to them about, from what is known of them.
  INITIATIVE: { purpose: 'the moment of an initiative', reasoningEffort: 'medium', consent: 'COGNITIVE_ANALYSIS' },
  // R3 WP4-A: whether the person's message agrees to the forgetting they were asked about; asked only before one is carried out.
  FORGETTING_CONSENT: { purpose: 'agreement to a forgetting', reasoningEffort: 'medium', consent: 'REPLY' },
} as const satisfies Record<string, { purpose: string; reasoningEffort: OpenAIReasoningEffort; consent: BrainRoleConsent }>;
export type BrainRole = keyof typeof BRAIN_ROLES;

/** What every structured role's configuration carries about its brain; each role adds its own bounds beside it. */
export interface BrainRoleConfig {
  readonly provider: BrainProvider;
  readonly apiKey: string;
  readonly model: typeof OPENAI_LUNA_MODEL | typeof DEEPSEEK_FLASH_MODEL;
  /** OpenAI: the role's effort. DeepSeek: always `none` (thinking disabled for every structured function). */
  readonly reasoningEffort: OpenAIReasoningEffort;
  readonly timeoutMs: number;
  readonly maxOutputTokens: number;
  readonly maxRetries: 0;
}

/** The role's provider identity without its credential (for a binding that must name its provider before any call). */
export function loadBrainRoleIdentity(environment: NodeJS.ProcessEnv, role: BrainRole): Pick<BrainRoleConfig, 'provider' | 'model'> {
  const provider = selectBrainProvider(environment);
  if (provider === 'OPENAI') {
    assertOpenAILunaSelection(environment, role);
    return { provider, model: OPENAI_LUNA_MODEL };
  }
  assertDeepSeekFlashSelection(environment, role);
  return { provider, model: DEEPSEEK_FLASH_MODEL };
}

/** The role's brain without its bounds: the selected provider, its credential (gate passed), its model and effort. */
export type BrainRoleSelection = Omit<BrainRoleConfig, 'timeoutMs' | 'maxOutputTokens'>;

/**
 * The role's brain under the selected provider: the gate passed, the selection asserted, the key read, the effort
 * resolved. Each role's own configuration loader spreads this beside the bounds it always read (its timeout, its answer
 * bound, its prompt and schema identities), so a role's configuration IS a `BrainRoleConfig` and more.
 */
export function loadBrainRole(environment: NodeJS.ProcessEnv, role: BrainRole): BrainRoleSelection {
  const identity = loadBrainRoleIdentity(environment, role);
  const { purpose, reasoningEffort } = BRAIN_ROLES[role];
  if (identity.provider === 'OPENAI') {
    return {
      ...identity,
      apiKey: requireOpenAIQualification(environment, purpose),
      reasoningEffort: readOpenAIReasoningEffort(environment[`${role}_REASONING_EFFORT`], reasoningEffort, `${role}_REASONING_EFFORT`),
      maxRetries: 0,
    };
  }
  return { ...identity, apiKey: requireDeepSeekQualification(environment, purpose), reasoningEffort: 'none', maxRetries: 0 };
}

/** The role's brain with the caller's bounds. */
export function loadBrainRoleConfig(
  environment: NodeJS.ProcessEnv,
  role: BrainRole,
  bounds: { timeoutMs: number; maxOutputTokens: number },
): BrainRoleConfig {
  return { ...loadBrainRole(environment, role), ...bounds };
}
