// T-03B1a - focus-resolution provider configuration.
//
// S8A-03 (D1): the one configured provider is DeepSeek Flash, through the shared DeepSeek client and its SYNTHETIC_ONLY
// qualification gate. The provider and the model are fixed in code; a bounded timeout and zero provider-side retries
// are unchanged. No new dependency is introduced.
//
// Nothing reads this at Nest bootstrap: the binding reads it on first actual need, so starting the API never requires a
// provider key.

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the brain is the selected one (OPENAI, GPT-6 Luna, or DEEPSEEK; no default,
// no fallback), read through the ONE brain-role registry; this file keeps only the role's own bounds and identities.
import { loadBrainRole, type BrainRoleConfig } from '../model-router/brain-provider';

/**
 * QRE-02 Product Experience Correction Round 01 (2026-12-09), set from measurement, not preference. At the previous bound
 * (8 s) the deadline cut ANSWERS IN PROGRESS: in the Product Owner's QRE-02 call the calls that finished clustered just
 * under it (p90 7.58 s) and 528 s of provider time were cancelled; on a 30-turn synthetic conversation with the bound
 * lifted to 20 s, 108 of 108 focus resolutions succeeded, 43 of them (40 %) after more than 8 s (p50 7.61 s, p90 10.25 s,
 * p99 12.95 s, longest 13.46 s; latency follows the answer's length, about 6 ms per output token). 16 s is the longest
 * observed answer plus a fifth: it lets a real answer finish and still bounds a hung call. Previous value: 8_000.
 */
export const DEFAULT_FOCUS_RESOLUTION_TIMEOUT_MS = 16_000;
export const FOCUS_RESOLUTION_MAX_OUTPUT_TOKENS = 4_096;
export const FOCUS_RESOLUTION_MAX_RETRIES = 0 as const;

/**
 * The prompt identity recorded on every prepared result. It changes whenever
 * the instructions that shaped a resolution decision change. S8A-03: the schema
 * now travels in the instruction (DeepSeek JSON Output), so the identity changed.
 */
export const FOCUS_RESOLUTION_PROMPT_VERSION = 'focus-resolution-anchored-v4';

export interface FocusResolutionBrainConfig extends BrainRoleConfig {
  timeoutMs: number;
  maxOutputTokens: typeof FOCUS_RESOLUTION_MAX_OUTPUT_TOKENS;
  maxRetries: typeof FOCUS_RESOLUTION_MAX_RETRIES;
  promptVersion: typeof FOCUS_RESOLUTION_PROMPT_VERSION;
  schemaVersion: 1;
}

export function loadFocusResolutionBrainConfig(
  environment: NodeJS.ProcessEnv = process.env,
): FocusResolutionBrainConfig {
  const timeoutMs = readTimeout(environment.FOCUS_RESOLUTION_TIMEOUT_MS);
  return {
    ...loadBrainRole(environment, 'FOCUS_RESOLUTION'),
    timeoutMs,
    maxOutputTokens: FOCUS_RESOLUTION_MAX_OUTPUT_TOKENS,
    maxRetries: FOCUS_RESOLUTION_MAX_RETRIES,
    promptVersion: FOCUS_RESOLUTION_PROMPT_VERSION,
    schemaVersion: 1,
  };
}

function readTimeout(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return DEFAULT_FOCUS_RESOLUTION_TIMEOUT_MS;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1_000 || parsed > 20_000) {
    throw new Error('FOCUS_RESOLUTION_TIMEOUT_MS must be between 1000 and 20000.');
  }
  return parsed;
}
