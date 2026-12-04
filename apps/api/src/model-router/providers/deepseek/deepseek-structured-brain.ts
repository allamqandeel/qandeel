import type { StructuredBrainClient, StructuredBrainCompletion, StructuredBrainUsage } from '../../structured-brain-client';
import { deepSeekJsonContent, deepSeekJsonRequest, type DeepSeekJsonClient, type DeepSeekJsonCompletion } from './deepseek-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the retained DeepSeek JSON Output transport behind the provider-neutral
// structured brain seam. The request and the fail-closed completion envelope are exactly S8A-03's (`deepSeekJsonRequest`,
// `deepSeekJsonContent`, unchanged); only the seam is new. DeepSeek is not the default and nothing falls back to it.

interface DeepSeekUsageCompletion extends DeepSeekJsonCompletion {
  usage?: {
    prompt_tokens?: unknown;
    prompt_cache_hit_tokens?: unknown;
    completion_tokens?: unknown;
    completion_tokens_details?: { reasoning_tokens?: unknown } | null;
  } | null;
}

/** What DeepSeek reported, read without guessing: `null` is unknown, never zero. */
export function deepSeekResponseUsage(response: DeepSeekUsageCompletion): StructuredBrainUsage | null {
  const usage = response?.usage;
  if (!usage || typeof usage !== 'object') return null;
  const n = (value: unknown): number | null => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null);
  return {
    inputTokens: n(usage.prompt_tokens),
    cachedInputTokens: n(usage.prompt_cache_hit_tokens),
    outputTokens: n(usage.completion_tokens),
    reasoningTokens: n(usage.completion_tokens_details?.reasoning_tokens),
  };
}

export function deepSeekStructuredBrain(client: DeepSeekJsonClient): StructuredBrainClient {
  return {
    async complete(request, options): Promise<StructuredBrainCompletion> {
      const response = await client.chat.completions.create(deepSeekJsonRequest(request), options) as DeepSeekUsageCompletion;
      return { content: deepSeekJsonContent(response), usage: deepSeekResponseUsage(response) };
    },
  };
}
