// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04) - the ONE
// provider-neutral seam of ANDEEL's structured brain functions.
//
// A structured function (CU segmentation, focus resolution, Thread establishment and continuity, hypothesis intent,
// evidence association and Reading generation, Personal Understanding capture, the Shared and Public readings, the live
// attention evaluation) owns its instructions, the JSON Schema of its answer, its untrusted-data envelope, its answer bound
// and its fail-closed parser. What it does NOT own is the provider: the same request is answered by the OpenAI Responses
// transport (GPT-6 Luna, the primary brain) or by the retained DeepSeek JSON Output transport, chosen explicitly by the
// operator (`MODEL_PROVIDER`), never by a default and never by a fallback. One `complete` is one external attempt and one
// ledger row; the accounting boundary wraps the provider's raw transport underneath this seam, so each provider's own
// usage normalizer keeps reading the provider's own usage shape.

/** One structured request, exactly what every adapter already built for the DeepSeek JSON Output envelope. */
export interface StructuredBrainRequest {
  readonly instructions: string;
  readonly schema: object;
  readonly data: string;
  /** The bound on the ANSWER. A provider that counts reasoning inside its output bound adds its own documented reserve. */
  readonly maxTokens: number;
  /**
   * R3 WP4-B: places in `data` (ascending) up to which the next request of this role will say the same again. A provider that reuses
   * only a marked beginning marks them, and the instructions before them; one that does not ignores them. The text is the same either way.
   */
  readonly reusableTo?: readonly number[];
}

/**
 * What the provider reported for one attempt, read without guessing: `null` is unknown, never zero. Reasoning tokens are
 * the provider's own share of its output (billed as output, already inside `outputTokens`; never add them twice).
 */
export interface StructuredBrainUsage {
  readonly inputTokens: number | null;
  readonly cachedInputTokens: number | null;
  readonly outputTokens: number | null;
  readonly reasoningTokens: number | null;
}

/**
 * Exactly one complete answer's JSON text, or `undefined`. A truncated, filtered, empty or incomplete answer is never a
 * partial answer: each adapter's parser refuses `undefined` as invalid structured output.
 */
export interface StructuredBrainCompletion {
  readonly content: string | undefined;
  readonly usage: StructuredBrainUsage | null;
}

export interface StructuredBrainCallOptions {
  readonly timeout: number;
  readonly maxRetries: 0;
  readonly signal: AbortSignal;
}

export interface StructuredBrainClient {
  complete(request: StructuredBrainRequest, options: StructuredBrainCallOptions): Promise<StructuredBrainCompletion>;
}

/** The provider stopped for lack of its own resources or capacity: a transient provider condition, not an answer. */
export class BrainUnavailableError extends Error {
  constructor(message = 'The brain provider reported a transient unavailability.') {
    super(message);
    this.name = 'BrainUnavailableError';
  }
}

/** The untrusted-data envelope encoding every adapter uses: JSON with `&`, `<` and `>` escaped. */
export function escapeBrainData(value: unknown): string {
  return JSON.stringify(value).replace(/&/gu, '\\u0026').replace(/</gu, '\\u003c').replace(/>/gu, '\\u003e');
}

export function isBrainTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'APIConnectionTimeoutError');
}

/**
 * A transient provider condition: a connection failure, a rate limit, an overloaded or unavailable service. NOT a refused
 * credential (401 / 403) and NOT an exhausted balance (429 with `insufficient_quota`): those are not transient and never
 * classify as "try the lane again later".
 */
export function isBrainUnavailable(error: unknown): boolean {
  const value = error as { name?: unknown; status?: unknown; code?: unknown; error?: { code?: unknown } | null } | null;
  if (!value) return false;
  if (value.name === 'APIConnectionError' || value.name === 'BrainUnavailableError' || value.name === 'DeepSeekUnavailableError') return true;
  if (value.status === 429) return !isBrainQuotaExhausted(error);
  return value.status === 502 || value.status === 503 || value.status === 504;
}

/**
 * ISR-01 ARC 1 G2 Closure (decisions §3, 2026-12-15): the attempt was refused BEFORE any request because the person's
 * consent in force does not name the provider (model-router/cognitive-provider-binding.ts; 0257). It is not a provider
 * failure: nothing was sent, nothing was paid, and asking again cannot succeed until the consent or the provider changes.
 * Every analysis adapter reports it as its own `PROVIDER_NOT_COVERED` - never PROVIDER_ERROR, TIMEOUT or UNAVAILABLE - and
 * it never counts toward the automatic HELD (0260). Only the consent's own answer (NOT_COVERED) is a refusal: an
 * unattributed call (a composition defect) and an unanswerable coverage read (the database) stay technical failures, as
 * before. Checked by name, like isBrainUnavailable, so no adapter imports the binding module.
 */
export function isBrainProviderNotCovered(error: unknown): boolean {
  return error instanceof Error && error.name === 'CognitiveProviderNotCoveredError'
    && (error as { refusal?: unknown }).refusal === 'NOT_COVERED';
}

/** The provider refused the credential itself (missing, invalid, revoked, or without the needed permission). */
export function isBrainCredentialFailure(error: unknown): boolean {
  const value = error as { status?: unknown } | null;
  return value?.status === 401 || value?.status === 403;
}

/** The provider's balance is exhausted: the attempt failed and no later attempt succeeds until the account is funded. */
export function isBrainQuotaExhausted(error: unknown): boolean {
  const value = error as { status?: unknown; code?: unknown; error?: { code?: unknown } | null } | null;
  const code = value?.code ?? value?.error?.code;
  return value?.status === 429 && code === 'insufficient_quota';
}
