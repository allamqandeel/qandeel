import { resolveOpenAILiveCallModel, resolveOpenAIModel, type OpenAIModelConfiguration } from '../../model-profile.registry';
import type { ProcessingPath } from '../../model-router.types';
import { requireOpenAIQualification } from './openai-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the OpenAI reply router's configuration, the same bounds the DeepSeek
// router carries (the Product Owner's measured budgets: Personal FAST 10 s and DEEP 25 s through min(request budget, this
// ceiling); the live call's 160 tokens, 5 000 ms whole and 2 000 ms to the first token). The output bounds are ANSWER
// bounds; the router adds OpenAI's documented reasoning reserve when the path reasons (`openAIMaxOutputTokens`).
export const OPENAI_MAX_OUTPUT_TOKENS = { FAST: 1024, DEEP: 2800 } as const satisfies Record<ProcessingPath, number>;
export const OPENAI_PROVIDER_TIMEOUT_MS = 25_000;
export const OPENAI_MAX_RETRIES = 0;

export interface OpenAIModelRouterConfig {
  apiKey: string;
  resolveModel: (path: ProcessingPath) => OpenAIModelConfiguration;
  maxOutputTokens: Readonly<Record<ProcessingPath, number>>;
  timeoutMs: number;
  maxRetries: typeof OPENAI_MAX_RETRIES;
  /** The live call: no answer text within this budget aborts the stream. Absent: no first-token budget. */
  firstTokenTimeoutMs?: number;
}

export const OPENAI_LIVE_CALL = { maxOutputTokens: 160, timeoutMs: 5_000, firstTokenTimeoutMs: 2_000 } as const;

export function loadOpenAILiveCallConfig(environment: NodeJS.ProcessEnv = process.env): OpenAIModelRouterConfig {
  const apiKey = requireOpenAIQualification(environment, 'the live call reply');
  const live = resolveOpenAILiveCallModel(environment);
  return {
    apiKey,
    resolveModel: () => live,
    maxOutputTokens: { FAST: OPENAI_LIVE_CALL.maxOutputTokens, DEEP: OPENAI_LIVE_CALL.maxOutputTokens },
    timeoutMs: OPENAI_LIVE_CALL.timeoutMs,
    maxRetries: OPENAI_MAX_RETRIES,
    firstTokenTimeoutMs: OPENAI_LIVE_CALL.firstTokenTimeoutMs,
  };
}

export function loadOpenAIModelRouterConfig(environment: NodeJS.ProcessEnv = process.env): OpenAIModelRouterConfig {
  // Qualification boundary: production refused, SYNTHETIC_ONLY declared, key present.
  const apiKey = requireOpenAIQualification(environment, 'the configured model router');
  const fast = resolveOpenAIModel('FAST', environment);
  const deep = resolveOpenAIModel('DEEP', environment);
  return {
    apiKey,
    resolveModel: (path: ProcessingPath) => (path === 'DEEP' ? deep : fast),
    maxOutputTokens: OPENAI_MAX_OUTPUT_TOKENS,
    timeoutMs: OPENAI_PROVIDER_TIMEOUT_MS,
    maxRetries: OPENAI_MAX_RETRIES,
  };
}
