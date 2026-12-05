// S8A-03 (D1): hypothesis evidence association runs on DeepSeek Flash only, through the shared DeepSeek client and its
// SYNTHETIC_ONLY qualification gate. The provider and the model are fixed in code; thinking is disabled (as Gemini's
// thinking budget was 0); the timeout and output bounds and zero retries are unchanged.
import { HYPOTHESIS_EVIDENCE_ASSOCIATION_PROVIDER_SCHEMA_VERSION } from './hypothesis-evidence-association-provider.types';
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the brain is the selected one (OPENAI, GPT-6 Luna, or DEEPSEEK; no default,
// no fallback), read through the ONE brain-role registry; this file keeps only the role's own bounds and identities.
import { loadBrainRole, type BrainRoleConfig } from '../model-router/brain-provider';

export const DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS = 5_000;
export const DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_MAX_OUTPUT_TOKENS = 256;
export const MAX_HYPOTHESIS_EVIDENCE_ASSOCIATION_OUTPUT_TOKENS = 512;
export const HYPOTHESIS_EVIDENCE_ASSOCIATION_MAX_RETRIES = 0 as const;

export interface HypothesisEvidenceAssociationBrainConfig extends BrainRoleConfig {
  timeoutMs: number; maxOutputTokens: number;
  maxRetries: typeof HYPOTHESIS_EVIDENCE_ASSOCIATION_MAX_RETRIES;
  schemaVersion: typeof HYPOTHESIS_EVIDENCE_ASSOCIATION_PROVIDER_SCHEMA_VERSION;
}

export function loadHypothesisEvidenceAssociationBrainConfig(environment: NodeJS.ProcessEnv = process.env): HypothesisEvidenceAssociationBrainConfig {
  const timeoutMs = bounded(environment.HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS, DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS, 1_000, 10_000, 'HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS');
  const maxOutputTokens = bounded(environment.HYPOTHESIS_EVIDENCE_ASSOCIATION_MAX_OUTPUT_TOKENS, DEFAULT_HYPOTHESIS_EVIDENCE_ASSOCIATION_MAX_OUTPUT_TOKENS, 1, MAX_HYPOTHESIS_EVIDENCE_ASSOCIATION_OUTPUT_TOKENS, 'HYPOTHESIS_EVIDENCE_ASSOCIATION_MAX_OUTPUT_TOKENS');
  return {
    ...loadBrainRole(environment, 'HYPOTHESIS_EVIDENCE_ASSOCIATION'), timeoutMs, maxOutputTokens,
    maxRetries: HYPOTHESIS_EVIDENCE_ASSOCIATION_MAX_RETRIES,
    schemaVersion: HYPOTHESIS_EVIDENCE_ASSOCIATION_PROVIDER_SCHEMA_VERSION,
  };
}

function bounded(value: string | undefined, fallback: number, min: number, max: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new Error(`${name} must be between ${min} and ${max}.`);
  return parsed;
}
