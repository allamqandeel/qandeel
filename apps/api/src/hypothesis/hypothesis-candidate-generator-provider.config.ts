// S8A-03 (D1): hypothesis candidate generation runs on DeepSeek Flash only, through the shared DeepSeek client and its
// SYNTHETIC_ONLY qualification gate. The provider and the model are fixed in code; thinking is disabled (as Gemini's
// thinking budget was 0); the timeout bounds and zero retries are unchanged. The output bound fits DeepSeek: at most
// five bounded proposals (MAX_GENERATED_HYPOTHESIS_CANDIDATES) need far less than Gemini's former 65 536-token ceiling.
import { HYPOTHESIS_CANDIDATE_GENERATION_SCHEMA_VERSION } from './hypothesis-candidate-generator-provider.types';
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the brain is the selected one (OPENAI, GPT-6 Luna, or DEEPSEEK; no default,
// no fallback), read through the ONE brain-role registry; this file keeps only the role's own bounds and identities.
import { loadBrainRole, type BrainRoleConfig } from '../model-router/brain-provider';

// CTKL-01 §8 (the per-role calibration, 2026-12-05): GPT-6 Luna at this role's `medium` effort answered in 3 967 / 6 489 /
// 5 987 ms on the synthetic input, so 5 s cut two of three; `low` met the time but returned one alternative where `medium`
// returned three. The role runs after the reply (post-response), so the default is the top of its range, not a lower effort.
export const DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS = 10_000;
export const DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_MAX_OUTPUT_TOKENS = 4_096;
export const MAX_HYPOTHESIS_CANDIDATE_GENERATION_OUTPUT_TOKENS = 8_192;
export const HYPOTHESIS_CANDIDATE_GENERATION_MAX_RETRIES = 0 as const;

export interface HypothesisCandidateGenerationBrainConfig extends BrainRoleConfig {
  timeoutMs: number;
  maxOutputTokens: number;
  maxRetries: typeof HYPOTHESIS_CANDIDATE_GENERATION_MAX_RETRIES;
  schemaVersion: typeof HYPOTHESIS_CANDIDATE_GENERATION_SCHEMA_VERSION;
}

export function loadHypothesisCandidateGenerationBrainConfig(
  environment: NodeJS.ProcessEnv = process.env,
): HypothesisCandidateGenerationBrainConfig {
  const timeoutMs = boundedInteger(
    environment.HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS,
    DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS,
    1_000, 10_000,
    'HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS',
  );
  const maxOutputTokens = boundedInteger(
    environment.HYPOTHESIS_CANDIDATE_GENERATION_MAX_OUTPUT_TOKENS,
    DEFAULT_HYPOTHESIS_CANDIDATE_GENERATION_MAX_OUTPUT_TOKENS,
    1_024, MAX_HYPOTHESIS_CANDIDATE_GENERATION_OUTPUT_TOKENS,
    'HYPOTHESIS_CANDIDATE_GENERATION_MAX_OUTPUT_TOKENS',
  );
  return {
    ...loadBrainRole(environment, 'HYPOTHESIS_CANDIDATE_GENERATION'), timeoutMs, maxOutputTokens,
    maxRetries: HYPOTHESIS_CANDIDATE_GENERATION_MAX_RETRIES,
    schemaVersion: HYPOTHESIS_CANDIDATE_GENERATION_SCHEMA_VERSION,
  };
}

function boundedInteger(
  value: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
  name: string,
): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${name} must be between ${minimum} and ${maximum}.`);
  }
  return parsed;
}
