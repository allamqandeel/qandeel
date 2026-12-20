// ISR-01 ARC 1 Stage 3 (WP3.1, contract §4) - the STEWARDSHIP role's own bounds and identities, mirroring
// `consolidation/consolidation-provider.config.ts`.
//
// The brain is the selected one, read through the ONE brain-role registry (`model-router/brain-provider.ts`, role
// `STEWARDSHIP`); nothing here names a provider or a model. Nothing reads this at Nest bootstrap: the binding reads it on
// the first signal that is asked, so starting the API never requires a provider key.
//
// Stewardship is background work behind every reply: its timeout bounds a hung call, never a criterion of understanding.
import { loadBrainRole, type BrainRoleConfig } from '../../model-router/brain-provider';
import { STEWARDSHIP_PROMPT_VERSION, STEWARDSHIP_SCHEMA_VERSION } from './stewardship.types';

export const DEFAULT_STEWARDSHIP_TIMEOUT_MS = 30_000;
export const STEWARDSHIP_MAX_OUTPUT_TOKENS = 2_048;
export const STEWARDSHIP_MAX_RETRIES = 0 as const;
/** At most this many signals are asked about per settled episode (each is one call; Phase C §11: about USD 0.0025 / episode). */
export const DEFAULT_STEWARDSHIP_MAX_ASKS_PER_EPISODE = 4;

export interface StewardshipBrainConfigFull extends BrainRoleConfig {
  timeoutMs: number;
  maxOutputTokens: typeof STEWARDSHIP_MAX_OUTPUT_TOKENS;
  maxRetries: typeof STEWARDSHIP_MAX_RETRIES;
  promptVersion: typeof STEWARDSHIP_PROMPT_VERSION;
  schemaVersion: typeof STEWARDSHIP_SCHEMA_VERSION;
}

export function loadStewardshipBrainConfig(environment: NodeJS.ProcessEnv = process.env): StewardshipBrainConfigFull {
  return {
    ...loadBrainRole(environment, 'STEWARDSHIP'),
    timeoutMs: readBounded(environment.STEWARDSHIP_TIMEOUT_MS, DEFAULT_STEWARDSHIP_TIMEOUT_MS, 1_000, 90_000, 'STEWARDSHIP_TIMEOUT_MS'),
    maxOutputTokens: STEWARDSHIP_MAX_OUTPUT_TOKENS,
    maxRetries: STEWARDSHIP_MAX_RETRIES,
    promptVersion: STEWARDSHIP_PROMPT_VERSION,
    schemaVersion: STEWARDSHIP_SCHEMA_VERSION,
  };
}

/** `STEWARDSHIP_MAX_ASKS_PER_EPISODE` (1 .. 8): read without any provider key (the worker's own bound). */
export function loadStewardshipMaxAsks(environment: NodeJS.ProcessEnv = process.env): number {
  return readBounded(environment.STEWARDSHIP_MAX_ASKS_PER_EPISODE, DEFAULT_STEWARDSHIP_MAX_ASKS_PER_EPISODE, 1, 8, 'STEWARDSHIP_MAX_ASKS_PER_EPISODE');
}

function readBounded(value: string | undefined, fallback: number, min: number, max: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new Error(`${name} must be between ${min} and ${max}.`);
  return parsed;
}
