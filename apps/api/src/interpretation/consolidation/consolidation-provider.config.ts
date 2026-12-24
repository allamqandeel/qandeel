// ISR-01 Stage 2 (WP2.2 / WP2.3, package D) - the consolidation role's own bounds and identities.
//
// The brain is the selected one, read through the ONE brain-role registry (`model-router/brain-provider.ts`, role
// `CONSOLIDATION`); nothing here names a provider or a model. Nothing reads this at Nest bootstrap: the binding reads it
// on the first claimed call, so starting the API never requires a provider key.
//
// Consolidation is background work behind the reply and behind the live analysis: its timeout bounds a hung call, never
// a criterion of understanding, and is tunable in configuration.
import { loadBrainRole, type BrainRoleConfig } from '../../model-router/brain-provider';
import { CONSOLIDATION_PROMPT_VERSION, CONSOLIDATION_SCHEMA_VERSION } from './consolidation.types';

export const DEFAULT_CONSOLIDATION_TIMEOUT_MS = 45_000; // all disagreements of a call, inside the 120 s the claim holds them
export const CONSOLIDATION_MAX_OUTPUT_TOKENS = 8_192;
export const CONSOLIDATION_MAX_RETRIES = 0 as const;

export interface ConsolidationBrainConfigFull extends BrainRoleConfig {
  timeoutMs: number;
  maxOutputTokens: typeof CONSOLIDATION_MAX_OUTPUT_TOKENS;
  maxRetries: typeof CONSOLIDATION_MAX_RETRIES;
  promptVersion: typeof CONSOLIDATION_PROMPT_VERSION;
  schemaVersion: typeof CONSOLIDATION_SCHEMA_VERSION;
}

export function loadConsolidationBrainConfig(environment: NodeJS.ProcessEnv = process.env): ConsolidationBrainConfigFull {
  return {
    ...loadBrainRole(environment, 'CONSOLIDATION'),
    timeoutMs: readBounded(environment.CONSOLIDATION_TIMEOUT_MS, DEFAULT_CONSOLIDATION_TIMEOUT_MS, 1_000, 90_000, 'CONSOLIDATION_TIMEOUT_MS'),
    maxOutputTokens: CONSOLIDATION_MAX_OUTPUT_TOKENS,
    maxRetries: CONSOLIDATION_MAX_RETRIES,
    promptVersion: CONSOLIDATION_PROMPT_VERSION,
    schemaVersion: CONSOLIDATION_SCHEMA_VERSION,
  };
}

function readBounded(value: string | undefined, fallback: number, min: number, max: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new Error(`${name} must be between ${min} and ${max}.`);
  return parsed;
}
