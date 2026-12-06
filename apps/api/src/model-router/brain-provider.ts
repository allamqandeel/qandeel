import { assertDeepSeekFlashSelection, DEEPSEEK_FLASH_MODEL, requireDeepSeekQualification } from './providers/deepseek/deepseek-client';
import {
  assertOpenAILunaSelection,
  OPENAI_LUNA_MODEL,
  readOpenAIReasoningEffort,
  requireOpenAIQualification,
  type OpenAIReasoningEffort,
} from './providers/openai/openai-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04) - the ONE brain
// provider selection and the ONE registry of QANDEEL's brain roles.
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

export const BRAIN_ROLES = {
  CU_SEGMENTATION: { purpose: 'conversational unit segmentation', reasoningEffort: 'low' },
  FOCUS_RESOLUTION: { purpose: 'conversational focus resolution', reasoningEffort: 'medium' },
  THREAD_ESTABLISHMENT: { purpose: 'Thread establishment evaluation', reasoningEffort: 'medium' },
  THREAD_CONTINUITY: { purpose: 'Thread continuity evaluation', reasoningEffort: 'low' },
  HYPOTHESIS_INTENT_EXTRACTION: { purpose: 'hypothesis intent extraction', reasoningEffort: 'low' },
  HYPOTHESIS_EVIDENCE_ASSOCIATION: { purpose: 'hypothesis evidence association', reasoningEffort: 'low' },
  HYPOTHESIS_CANDIDATE_GENERATION: { purpose: 'hypothesis candidate generation', reasoningEffort: 'medium' },
  PERSONAL_UNDERSTANDING_CAPTURE: { purpose: 'personal understanding capture', reasoningEffort: 'medium' },
  SHARED_SEMANTIC_READING: { purpose: 'the Shared semantic reading', reasoningEffort: 'medium' },
  SHARED_KNOWLEDGE_RECALL: { purpose: 'the Shared knowledge recall', reasoningEffort: 'none' },
  SHARED_SPATIAL_PLACEMENT: { purpose: 'the Shared spatial placement', reasoningEffort: 'low' },
  SHARED_DISCLOSURE_JUDGE: { purpose: 'the Shared disclosure judge', reasoningEffort: 'low' },
  PUBLIC_SEMANTIC_INTERPRETATION: { purpose: 'the Public semantic interpretation', reasoningEffort: 'medium' },
  LIVE_ATTENTION: { purpose: 'live call provisional attention', reasoningEffort: 'none' },
} as const satisfies Record<string, { purpose: string; reasoningEffort: OpenAIReasoningEffort }>;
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
