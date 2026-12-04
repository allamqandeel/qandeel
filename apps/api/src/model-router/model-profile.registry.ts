import type { ProcessingPath } from './model-router.types';
import { OPENAI_LUNA_MODEL, readOpenAIReasoningEffort, type OpenAIReasoningEffort } from './providers/openai/openai-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04): GPT-6 Luna is
// the primary brain for the conversational reply. The Product Owner's proposed calibration, to be measured before it is
// final: a FAST reply (simple exchanges, natural contextual conversation) reasons at `low`, a DEEP reply at `medium`; the
// live call's reply (voice, 2 000 ms to the first token) does not reason (`none`). Each is tunable through its own
// variable with the six documented values; the model is never a choice.
export const OPENAI_MODEL_PROFILE = {
  FAST: { model: OPENAI_LUNA_MODEL, reasoningEffort: 'low' },
  DEEP: { model: OPENAI_LUNA_MODEL, reasoningEffort: 'medium' },
} as const satisfies Record<ProcessingPath, { model: typeof OPENAI_LUNA_MODEL; reasoningEffort: OpenAIReasoningEffort }>;

export const OPENAI_LIVE_CALL_REASONING_EFFORT: OpenAIReasoningEffort = 'none';

export interface OpenAIModelConfiguration {
  readonly model: typeof OPENAI_LUNA_MODEL;
  readonly reasoningEffort: OpenAIReasoningEffort;
}

/** The reply profile under OpenAI, with the operator's per-path effort override (`OPENAI_REPLY_<PATH>_REASONING_EFFORT`). */
export function resolveOpenAIModel(path: ProcessingPath, environment: NodeJS.ProcessEnv = process.env): OpenAIModelConfiguration {
  const name = `OPENAI_REPLY_${path}_REASONING_EFFORT`;
  return { model: OPENAI_LUNA_MODEL, reasoningEffort: readOpenAIReasoningEffort(environment[name], OPENAI_MODEL_PROFILE[path].reasoningEffort, name) };
}

/** The live call's reply profile under OpenAI (`OPENAI_LIVE_CALL_REASONING_EFFORT` overrides `none`). */
export function resolveOpenAILiveCallModel(environment: NodeJS.ProcessEnv = process.env): OpenAIModelConfiguration {
  const name = 'OPENAI_LIVE_CALL_REASONING_EFFORT';
  return { model: OPENAI_LUNA_MODEL, reasoningEffort: readOpenAIReasoningEffort(environment[name], OPENAI_LIVE_CALL_REASONING_EFFORT, name) };
}

// S8A-01: DeepSeek Flash. Thinking is ON by default at DeepSeek, so both paths state it explicitly:
// FAST answers without thinking, DEEP thinks at the lowest effort. S8A-03 (D1) removed the Anthropic and OpenAI profiles;
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04) retains this profile beside the OpenAI one above (not the default).
export const DEEPSEEK_MODEL_PROFILE = {
  FAST: { model: 'deepseek-flash', thinking: 'disabled' },
  DEEP: { model: 'deepseek-flash', thinking: 'enabled', reasoningEffort: 'low' },
} as const satisfies Record<ProcessingPath,
  | { model: 'deepseek-flash'; thinking: 'disabled' }
  | { model: 'deepseek-flash'; thinking: 'enabled'; reasoningEffort: 'low' }>;

export type DeepSeekModelConfiguration =
  (typeof DEEPSEEK_MODEL_PROFILE)[ProcessingPath];

export function resolveDeepSeekModel(path: ProcessingPath): DeepSeekModelConfiguration {
  return DEEPSEEK_MODEL_PROFILE[path];
}
