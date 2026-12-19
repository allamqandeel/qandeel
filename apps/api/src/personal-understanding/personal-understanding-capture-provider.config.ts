// S8A-03 CP2: Personal Understanding capture runs on DeepSeek Flash only, through the shared DeepSeek client and its
// SYNTHETIC_ONLY qualification gate. The provider and the model are fixed in code; zero retries.
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the brain is the selected one (OPENAI, GPT-6 Luna, or DEEPSEEK; no default,
// no fallback), read through the ONE brain-role registry; this file keeps only the role's own bounds and identities.
import { loadBrainRole, type BrainRoleConfig } from '../model-router/brain-provider';

// ISR-01 Stage 2 (P-1, Product Owner 2026-12-18): 15 s. Measured at medium reasoning effort the role answers in 5.0 s median /
// 7.4 s p90 / 7.8 s max, so the former 8 s deadline cut off ordinary latency. The environment bound (1 000 - 15 000) is unchanged.
export const DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS = 15_000;
export const PERSONAL_UNDERSTANDING_CAPTURE_MAX_OUTPUT_TOKENS = 2_048;
export const PERSONAL_UNDERSTANDING_CAPTURE_MAX_RETRIES = 0 as const;

export interface PersonalUnderstandingCaptureBrainConfig extends BrainRoleConfig {
  timeoutMs: number;
  maxOutputTokens: typeof PERSONAL_UNDERSTANDING_CAPTURE_MAX_OUTPUT_TOKENS;
  maxRetries: typeof PERSONAL_UNDERSTANDING_CAPTURE_MAX_RETRIES;
  schemaVersion: 1;
}

export function loadPersonalUnderstandingCaptureBrainConfig(
  environment: NodeJS.ProcessEnv = process.env,
): PersonalUnderstandingCaptureBrainConfig {
  const timeoutMs = readTimeout(environment.PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS);
  return {
    ...loadBrainRole(environment, 'PERSONAL_UNDERSTANDING_CAPTURE'), timeoutMs,
    maxOutputTokens: PERSONAL_UNDERSTANDING_CAPTURE_MAX_OUTPUT_TOKENS,
    maxRetries: PERSONAL_UNDERSTANDING_CAPTURE_MAX_RETRIES,
    schemaVersion: 1,
  };
}

function readTimeout(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1_000 || parsed > 15_000) {
    throw new Error('PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS must be between 1000 and 15000.');
  }
  return parsed;
}
