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

// RECOVERY-01 Task 9.1 (T91-X1; PROPOSED, controlled configuration, S8B-01 VA-4): GPT-6 Luna's own live-call bounds.
// The 2 000 / 5 000 ms bounds above were derived for DeepSeek Flash (S8B-01 §9.3: 2.2 × its measured first-token p95 of
// 903 ms; "a failure bound, not a speed lever"; an abort rate above 1 % of turns is a finding) and copied to Luna
// unchanged. Luna's measured first output is slower: Task 8 single samples to 2 884 ms, Task 9 FULL first text
// p50 1 321 / p90 2 013 ms, and CTKL-01's HONOR turn plus Task 9's live-route streams aborted at about 2 s after the
// headers. At 2 000 ms about one healthy reply in ten is aborted and the person hears the recovery line instead of an
// answer. First token 4 000 ms (about 2 × the measured p90, above the slowest observed sample); whole 7 000 ms (the same
// 3 000 ms generation allowance after the first token). A first-token abort stays TIMEOUT and is never retried. The paid
// validation (record §13, A) measures the abort rate against the 1 % rule before these values are confirmed. DeepSeek
// keeps its own measured bounds.
export const OPENAI_LIVE_CALL = { maxOutputTokens: 160, timeoutMs: 7_000, firstTokenTimeoutMs: 4_000 } as const;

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
