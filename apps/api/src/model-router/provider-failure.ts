import { APIConnectionError, APIConnectionTimeoutError, APIError, APIUserAbortError } from 'openai';
import type { ModelRouterStreamResult } from './model-router.types';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (§5 of the Product Owner's Corrective Execution directive, 2026-12-05: "brain failure
// must not terminate the conversation"). What kind of failure a conversational provider attempt ended in, and whether ONE
// more attempt is allowed. Classification is by constructor identity, numeric HTTP status and the provider's own error
// code field only: no message text is ever read. Both reply routers (OpenAI Responses, DeepSeek Chat Completions) use the
// same OpenAI SDK error classes.
//
//   TRANSIENT    the request never produced an answer and the provider says it may succeed again: a connection that
//                failed before any response, HTTP 408 / 409 / 429 (not quota) / 5xx. The ONLY retryable kind.
//   PERMANENT    authentication, permission, configuration or quota (HTTP 400 / 401 / 403 / 404 / 422, or the
//                `insufficient_quota` code): another attempt cannot succeed and is never made.
//   TIMEOUT      the request ran out of its own time (the latency deadline, the first-token bound, the SDK timeout). The
//                provider may already have worked (and billed) on it, so it is not retried - with ONE exception
//                (RECOVERY-01 Task 9.1, T91-X1, PROPOSED controlled amendment): a FIRST-TOKEN STALL, where the first-token
//                bound expired before any answer text, is retried once inside the same budget (`firstTokenStall`). The
//                stalled attempt produced nothing (nothing released, spoken or committed); the retry is a fresh request.
//   INTERRUPTED  the caller's own signal (the person barged in, the call ended): never retried, nothing is replayed.
//   REFUSAL      the model declined to answer. Never retried, never bypassed, never substituted.
//   UNKNOWN      anything else (a stream that ended without its terminal event, an unrecognised error). Not retried.

export type ModelProviderFailureKind = 'TRANSIENT' | 'PERMANENT' | 'TIMEOUT' | 'INTERRUPTED' | 'REFUSAL' | 'UNKNOWN';

/**
 * Why the router's own controller aborted an attempt (null: it did not). RECOVERY-01 Task 9.1 v1.4: BOUND - the live call's
 * speech budget was reached before the intent channel opened (live-reply-completion.ts; ended like the provider's own
 * output bound); MESSAGE_END - the reply's one message had ended (the intent channel's rule 5), so nothing more the model
 * wrote could reach the person. Neither is a failure of the provider; each router decides the reply from its guard.
 */
export type ProviderAbortCause = 'DEADLINE' | 'FIRST_TOKEN' | 'EXTERNAL' | 'BOUND' | 'MESSAGE_END' | null;

export interface ProviderFailure {
  readonly kind: ModelProviderFailureKind;
  /** The provider's own retry guidance (Retry-After / retry-after-ms), when it gave one. */
  readonly retryAfterMs: number | null;
  /** TIMEOUT only: the router's first-token bound expired before any answer text arrived (T91-X1). */
  readonly firstTokenStall?: true;
}

const TRANSIENT_STATUSES = new Set([408, 409, 429]);
const QUOTA_CODE = 'insufficient_quota';

export function classifyProviderFailure(error: unknown, abortCause: ProviderAbortCause, now: number = Date.now()): ProviderFailure {
  if (abortCause === 'EXTERNAL') return { kind: 'INTERRUPTED', retryAfterMs: null };
  if (abortCause === 'FIRST_TOKEN') return { kind: 'TIMEOUT', retryAfterMs: null, firstTokenStall: true };
  if (abortCause === 'DEADLINE') return { kind: 'TIMEOUT', retryAfterMs: null };
  // The router's own completion stops (v1.4): never retried (the answer had started), decided by the router from its guard.
  if (abortCause === 'BOUND' || abortCause === 'MESSAGE_END') return { kind: 'UNKNOWN', retryAfterMs: null };
  if (error instanceof APIUserAbortError) return { kind: 'INTERRUPTED', retryAfterMs: null };
  if (error instanceof APIConnectionTimeoutError) return { kind: 'TIMEOUT', retryAfterMs: null };
  if (error instanceof APIConnectionError) return { kind: 'TRANSIENT', retryAfterMs: null };
  if (error instanceof APIError && typeof error.status === 'number') {
    const status = error.status;
    if (status === 429 && error.code === QUOTA_CODE) return { kind: 'PERMANENT', retryAfterMs: null };
    if (TRANSIENT_STATUSES.has(status) || status >= 500) return { kind: 'TRANSIENT', retryAfterMs: retryAfterMs(error.headers, now) };
    if (status >= 400) return { kind: 'PERMANENT', retryAfterMs: null };
  }
  return { kind: 'UNKNOWN', retryAfterMs: null };
}

/**
 * RECOVERY-01 Task 9.1 (T91-X1): the failure of an attempt whose stream ENDED (without throwing) after the router's own
 * controller aborted it - the SDK's stream iterator returns silently on an abort once the headers have arrived. Null when
 * the router did not abort it (a stream that truly ended without its terminal event stays UNKNOWN).
 */
export function abortedAttemptFailure(abortCause: ProviderAbortCause): ProviderFailure | null {
  return abortCause === null ? null : classifyProviderFailure(undefined, abortCause);
}

/** The provider's retry guidance: `retry-after-ms`, else `retry-after` in seconds or as an HTTP date. Null when absent. */
export function retryAfterMs(headers: unknown, now: number = Date.now()): number | null {
  const read = (name: string): string | null => {
    if (headers && typeof (headers as { get?: unknown }).get === 'function') return (headers as Headers).get(name);
    if (headers && typeof headers === 'object') { const value = (headers as Record<string, unknown>)[name]; return typeof value === 'string' ? value : null; }
    return null;
  };
  const ms = Number(read('retry-after-ms'));
  if (read('retry-after-ms') !== null && Number.isFinite(ms) && ms >= 0) return ms;
  const after = read('retry-after');
  if (after === null) return null;
  const seconds = Number(after);
  if (after.trim() !== '' && Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(after);
  return Number.isFinite(date) ? Math.max(0, date - now) : null;
}

/**
 * The SDK's own documented default backoff for its first retry (openai-node `calculateDefaultRetryTimeoutMillis`: 0.5 s,
 * reduced by up to 25 % jitter), used only when the provider gave no Retry-After. QANDEEL keeps the SDK's retries at zero
 * (`maxRetries: 0`) so that every attempt is its own accounted ledger row; this is the same pause the SDK would take.
 */
export function defaultFirstRetryDelayMs(random: () => number = Math.random): number {
  return 500 * (1 - random() * 0.25);
}

/** At most one retry: two attempts in all. */
export const MAX_PROVIDER_ATTEMPTS = 2;

/**
 * Whether ONE more attempt is allowed after a failed attempt: only a TRANSIENT failure or a first-token stall (T91-X1:
 * the first-token bound expired with no answer text; a stalled request is replaced, never resumed), only before anything
 * of the answer
 * arrived (no released text, no delta: nothing is ever replayed and no generated output is paid twice), only while
 * attempts remain, and only when the pause the provider asked for (or the SDK's default) still leaves the next attempt
 * time inside the request's own latency budget - at least the first-token bound when one is configured.
 */
export function retryDecision(input: {
  failure: ProviderFailure;
  attempt: number;
  answerStarted: boolean;
  remainingMs: number;
  firstTokenTimeoutMs?: number;
  random?: () => number;
}): { retry: true; delayMs: number } | { retry: false } {
  const retryable = input.failure.kind === 'TRANSIENT' || (input.failure.kind === 'TIMEOUT' && input.failure.firstTokenStall === true);
  if (!retryable || input.answerStarted || input.attempt >= MAX_PROVIDER_ATTEMPTS) return { retry: false };
  const delayMs = input.failure.retryAfterMs ?? defaultFirstRetryDelayMs(input.random);
  const windowMs = input.remainingMs - delayMs;
  if (windowMs <= 0 || (input.firstTokenTimeoutMs !== undefined && windowMs < input.firstTokenTimeoutMs)) return { retry: false };
  return { retry: true, delayMs };
}

/** A pause that ends early (and reports so) when the caller's signal aborts: an interruption never waits out a backoff. */
export function pause(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) { resolve(false); return; }
    const done = (completed: boolean) => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); resolve(completed); };
    const onAbort = () => done(false);
    const timer = setTimeout(() => done(true), ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** One streamed attempt: a result (complete, or a started reply's released part), or a failure with whether it had started. */
export type StreamAttemptOutcome =
  | { readonly kind: 'RESULT'; readonly result: ModelRouterStreamResult }
  | { readonly kind: 'FAILED'; readonly failure: ProviderFailure; readonly answerStarted: boolean };

/**
 * The content-free telemetry outcome of a failed attempt (MODEL_PROVIDER_ATTEMPT / fail). A first-token stall is counted
 * apart from a deadline (T91-X1), so the live call's stall rate is measurable against S8B-01's 1 % rule.
 */
export function providerFailureOutcome(failure: ProviderFailure, retried: boolean): string {
  if (failure.kind === 'TRANSIENT') return retried ? 'transient_retried' : 'transient_final';
  if (failure.firstTokenStall === true) return retried ? 'first_token_retried' : 'first_token_final';
  return failure.kind.toLowerCase();
}

/**
 * RECOVERY-01 Task 9.1 (T91-X1 / T91-X2, Directive v1.4 QAN-BL-VOICE-14 / 15): how a streamed reply that did NOT end with
 * the provider's own completed event is decided - the ONE rule both routers apply.
 *   - MESSAGE_END: the router stopped reading because the reply's one message had ended: the reply is whole.
 *   - an output bound (the provider's own, or the live call's speech budget, BOUND): whole only when the words had already
 *     ended (inside the intent channel, or after the message's end); otherwise TRUNCATED, the released sentences standing.
 *   - a stall or the ceiling (DEADLINE) after the message had already ended cut nothing the person hears: whole. Otherwise
 *     the abort's own failure (TIMEOUT; the caller's signal: INTERRUPTED - barge-in is never completed).
 *   - a stream that ended without its terminal event for no abort of the router's: TRUNCATED (a content filter: REFUSAL).
 */
export function decideStoppedStream(input: {
  readonly abortCause: ProviderAbortCause;
  /** The provider reported its own output bound (OpenAI `max_output_tokens`, DeepSeek `length`). */
  readonly providerBound: boolean;
  readonly contentFilter: boolean;
  /** The release guard: the words were whole when the stream stopped (`messageWholeAtBound`). */
  readonly messageWhole: boolean;
}): { readonly complete: true } | { readonly complete: false; readonly reason: 'TRUNCATED' | 'PROVIDER_FAILED'; readonly failure: ProviderFailure } {
  const { abortCause, messageWhole } = input;
  if (abortCause === 'MESSAGE_END') return { complete: true };
  if (abortCause === 'BOUND' || (abortCause === null && input.providerBound)) {
    return messageWhole ? { complete: true } : { complete: false, reason: 'TRUNCATED', failure: { kind: 'UNKNOWN', retryAfterMs: null } };
  }
  if (abortCause === 'DEADLINE' && messageWhole) return { complete: true };
  const aborted = abortedAttemptFailure(abortCause);
  if (aborted) return { complete: false, reason: 'PROVIDER_FAILED', failure: aborted };
  return { complete: false, reason: 'TRUNCATED', failure: { kind: input.contentFilter ? 'REFUSAL' : 'UNKNOWN', retryAfterMs: null } };
}
