import { resolveOpenAILiveCallModel, resolveOpenAIModel, type OpenAIModelConfiguration } from '../../model-profile.registry';
import type { ProcessingPath } from '../../model-router.types';
import { requireOpenAIQualification } from './openai-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the OpenAI reply router's configuration, the same bounds the DeepSeek
// router carries (the Product Owner's measured budgets: Personal FAST 10 s and DEEP 25 s through min(request budget, this
// ceiling); the live call: 160 tokens and its own whole and first-token bounds, OPENAI_LIVE_CALL below). The output
// bounds are ANSWER bounds; the router adds OpenAI's documented reasoning reserve when the path reasons (`openAIMaxOutputTokens`).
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

// RECOVERY-01 Task 9.1 (T91-X1 evidence review, 2026-12-07): the live call's bounds stay 2 000 ms to the first answer
// text and 5 000 ms whole. Task 9's 22 live-route attempts on GPT-6 Luna (handoff, content-free): the 20 that completed had
// their first delta at p50 512 / p90 931 / max 1 275 ms, none near 2 000; the 2 that failed had headers at ~330 ms and then
// no delta for 1 700 ms - stalls, not slow replies. A longer bound only lengthens the silence before a stalled request is
// given up. The correction is the recovery: a first-token stall is retried ONCE inside the same 5 000 ms budget
// (provider-failure.ts `retryDecision`, PROPOSED controlled amendment), so a stalled first request is replaced by a fresh one
// at ~2 400 ms instead of ending the reply.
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
