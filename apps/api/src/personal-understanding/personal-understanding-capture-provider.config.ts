// S8A-03 CP2: Personal Understanding capture runs on DeepSeek Flash only, through the shared DeepSeek client and its
// SYNTHETIC_ONLY qualification gate. The provider and the model are fixed in code; zero retries.
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the brain is the selected one (OPENAI, GPT-6 Luna, or DEEPSEEK; no default,
// no fallback), read through the ONE brain-role registry; this file keeps only the role's own bounds and identities.
import { loadBrainRole, type BrainRoleConfig } from '../model-router/brain-provider';

// ISR-01 Stage 5 (CA-S5-10): 25 s, the deadline the Product Owner set on 2026-12-22 for the reading of a turn under formation
// (measured: 6.4 s median, 13.8 s p95; 15 s cut long turns off on every attempt). The capture is now that reading, and may
// say more. It is a background request: no reply, stream or call waits for it.
export const DEFAULT_PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS = 25_000;
// The ONE bound on how much a message may give: the output-token budget (resource). 4,096 is provisional: Checkpoint A fixes
// it from measured outputs. Was 2,048.
export const PERSONAL_UNDERSTANDING_CAPTURE_MAX_OUTPUT_TOKENS = 4_096;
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
  if (!Number.isSafeInteger(parsed) || parsed < 1_000 || parsed > 25_000) {
    throw new Error('PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS must be between 1000 and 25000.');
  }
  return parsed;
}
