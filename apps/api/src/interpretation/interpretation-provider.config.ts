// ISR-01 Stage 2 (WP2.1) - the interpretation role's own bounds and identities.
//
// The brain is the selected one, read through the ONE brain-role registry (`model-router/brain-provider.ts`, role
// `INTERPRETATION`); nothing here names a provider or a model. Nothing reads this at Nest bootstrap: the binding reads it on
// first actual need, so starting the API never requires a provider key.
//
// One interpretation answers what three judges answered per unit, so its answer is longer than any one of theirs. The
// timeout is a bound on a hung call, not a criterion of understanding: it is the longest bound the three judges it replaces
// had (20 s, the upper limit of the focus judge's own range), tunable in configuration. It never delays the reply: analysis
// runs after the reply was produced (the durable analysis order, TASK 11).
// ISR-01 Stage 2 (P-2, Product Owner 2026-12-18): raised to 30 s; the configurable range (1 000 - 60 000) is unchanged.
import { loadBrainRole, type BrainRoleConfig } from '../model-router/brain-provider';
import { INTERPRETATION_PROMPT_VERSION, INTERPRETATION_SCHEMA_VERSION } from './interpretation.types';

export const DEFAULT_INTERPRETATION_TIMEOUT_MS = 30_000;
export const INTERPRETATION_MAX_OUTPUT_TOKENS = 8_192;
export const INTERPRETATION_MAX_RETRIES = 0 as const;

/**
 * How many topics of the person's wider world one interpretation is shown BESIDE every topic of the conversation itself
 * (which are always all shown). A work bound, tuned in configuration; never a criterion of understanding: a topic that
 * was not shown is not denied - the unit simply stays a strand, and consolidation (which reads the topic's whole
 * neighbourhood) may still join it later.
 */
export const DEFAULT_INTERPRETATION_WORLD_TOPICS = 40;

export interface InterpretationBrainConfig extends BrainRoleConfig {
  timeoutMs: number;
  maxOutputTokens: typeof INTERPRETATION_MAX_OUTPUT_TOKENS;
  maxRetries: typeof INTERPRETATION_MAX_RETRIES;
  promptVersion: typeof INTERPRETATION_PROMPT_VERSION;
  schemaVersion: typeof INTERPRETATION_SCHEMA_VERSION;
}

export function loadInterpretationBrainConfig(environment: NodeJS.ProcessEnv = process.env): InterpretationBrainConfig {
  return {
    ...loadBrainRole(environment, 'INTERPRETATION'),
    timeoutMs: readBounded(environment.INTERPRETATION_TIMEOUT_MS, DEFAULT_INTERPRETATION_TIMEOUT_MS, 1_000, 60_000, 'INTERPRETATION_TIMEOUT_MS'),
    maxOutputTokens: INTERPRETATION_MAX_OUTPUT_TOKENS,
    maxRetries: INTERPRETATION_MAX_RETRIES,
    promptVersion: INTERPRETATION_PROMPT_VERSION,
    schemaVersion: INTERPRETATION_SCHEMA_VERSION,
  };
}

export function readInterpretationWorldTopics(environment: NodeJS.ProcessEnv = process.env): number {
  return readBounded(environment.INTERPRETATION_WORLD_TOPICS, DEFAULT_INTERPRETATION_WORLD_TOPICS, 0, 500, 'INTERPRETATION_WORLD_TOPICS');
}

function readBounded(value: string | undefined, fallback: number, min: number, max: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new Error(`${name} must be between ${min} and ${max}.`);
  return parsed;
}
