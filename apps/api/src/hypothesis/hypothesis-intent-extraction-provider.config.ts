// S8A-03 (D1): hypothesis intent extraction runs on DeepSeek Flash only, through the shared DeepSeek client and its
// SYNTHETIC_ONLY qualification gate. The provider and the model are fixed in code; the timeout bounds, the output
// bound and zero retries are unchanged.
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the brain is the selected one (OPENAI, GPT-6 Luna, or DEEPSEEK; no default,
// no fallback), read through the ONE brain-role registry; this file keeps only the role's own bounds and identities.
import { loadBrainRole, type BrainRoleConfig } from '../model-router/brain-provider';

export const DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS = 5_000;
export const HYPOTHESIS_INTENT_EXTRACTION_MAX_OUTPUT_TOKENS = 256;
export const HYPOTHESIS_INTENT_EXTRACTION_MAX_RETRIES = 0 as const;

export interface HypothesisIntentExtractionBrainConfig extends BrainRoleConfig {
  timeoutMs: number;
  maxOutputTokens: typeof HYPOTHESIS_INTENT_EXTRACTION_MAX_OUTPUT_TOKENS;
  maxRetries: typeof HYPOTHESIS_INTENT_EXTRACTION_MAX_RETRIES;
  schemaVersion: 1;
}

export function loadHypothesisIntentExtractionBrainConfig(
  environment: NodeJS.ProcessEnv = process.env,
): HypothesisIntentExtractionBrainConfig {
  const timeoutMs = readTimeout(environment.HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS);
  return {
    ...loadBrainRole(environment, 'HYPOTHESIS_INTENT_EXTRACTION'), timeoutMs,
    maxOutputTokens: HYPOTHESIS_INTENT_EXTRACTION_MAX_OUTPUT_TOKENS,
    maxRetries: HYPOTHESIS_INTENT_EXTRACTION_MAX_RETRIES,
    schemaVersion: 1,
  };
}

function readTimeout(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return DEFAULT_HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1_000 || parsed > 10_000) {
    throw new Error('HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS must be between 1000 and 10000.');
  }
  return parsed;
}
