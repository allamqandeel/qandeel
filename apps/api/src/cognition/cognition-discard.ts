import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * INTEL-SEMANTIC-REVIEW-01 WP1.0 (migration 0236): the write fence's refusal, recognised wherever it surfaces.
 *
 * A late result that meets the fence (a deletion, a pause or a withdrawal since the work began) is refused in its own
 * committing transaction with SQLSTATE PT409 (migration 0268; 55000 before it) and the message COGNITION_KNOWLEDGE_DISCARDED;
 * PostgREST answers PT409 with HTTP 409 Conflict, a controlled outcome, never a 500. Nothing was written. The
 * refusal is DETERMINISTIC - re-sending the work gives the same answer - so it is terminal: the caller records the
 * discarded outcome and never retries (a retry would only spend a provider call or a delivery on a known refusal).
 *
 * Only the code and the fixed message are read; never content. Data API clients note the refusal here as they classify
 * a failed response, so an owner that runs under a discard scope (the post-response dispatcher) learns of it even where
 * an intermediate step swallows the error.
 */
export const COGNITION_KNOWLEDGE_DISCARDED = 'COGNITION_KNOWLEDGE_DISCARDED';

export function isCognitionDiscardIdentity(code: unknown, message: unknown): boolean {
  return code === 'PT409' && message === COGNITION_KNOWLEDGE_DISCARDED;
}

export interface CognitionDiscardScope { discarded: boolean }
const scopes = new AsyncLocalStorage<CognitionDiscardScope>();

/** Runs `work` under a fresh discard scope; the scope reports whether any Data API refusal in it was the fence's. */
export function runInCognitionDiscardScope<T>(scope: CognitionDiscardScope, work: () => Promise<T>): Promise<T> {
  return scopes.run(scope, work);
}

/** Notes a refused response's identity; a no-op outside a scope or for any other refusal. */
export function noteCognitionDiscardIdentity(code: unknown, message: unknown): void {
  if (!isCognitionDiscardIdentity(code, message)) return;
  const scope = scopes.getStore();
  if (scope) scope.discarded = true;
}

/** The one refusal that is not terminal (0291, 1.7): the message is read again from the present, so this delivery is no discard. */
export function clearCognitionDiscard(): void {
  const scope = scopes.getStore();
  if (scope) scope.discarded = false;
}

export function cognitionDiscardNoted(): boolean {
  return scopes.getStore()?.discarded === true;
}

/** For a client that does not otherwise read the refusal body: reads only its bounded code and message. */
export async function noteCognitionDiscardOfResponse(response: Response): Promise<void> {
  try {
    const body: unknown = await response.json();
    if (body !== null && typeof body === 'object' && !Array.isArray(body)) {
      const record = body as Record<string, unknown>;
      noteCognitionDiscardIdentity(record.code, record.message);
    }
  } catch {
    // An unreadable body is no fence refusal.
  }
}

/** The typed refusal of a semantic commit (exchange or call half): nothing of the interpretation was written. */
export class CognitionKnowledgeDiscardedError extends Error {
  constructor() {
    super(COGNITION_KNOWLEDGE_DISCARDED);
    this.name = 'CognitionKnowledgeDiscardedError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
