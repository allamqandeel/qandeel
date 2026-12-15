import { noteCognitionDiscardIdentity } from '../cognition/cognition-discard';

/**
 * CTKL-01 C-16 (review F1): the typed failure of one post-response Data API round trip. The message is the existing
 * sanitized one (POST_RESPONSE_DATABASE_UNAVAILABLE / BACKGROUND_INTELLIGENCE_DATABASE_UNAVAILABLE), so nothing that
 * reads it changes; `failure` says whether the round trip was LOST (UNAVAILABLE: the request may or may not have
 * committed, so the effect's outcome is unknown - a genuine interruption) or ANSWERED with a deterministic refusal
 * (REFUSED: re-sending the same request against the same state gives the same answer).
 *
 * It is decided only from typed transport facts, never from message text: a fetch that threw (connection lost, the
 * request's own timeout), an HTTP status that names a gateway / timeout / rate condition, or the PostgreSQL / PostgREST
 * code of the error body when it belongs to a class PostgreSQL itself defines as transient (connection exception,
 * insufficient resources, operator intervention, query cancelled by a timeout, lock not available, serialization
 * failure / deadlock) or to PostgREST's own connection errors. Every other answer is a refusal.
 */
export type PostResponseDatabaseFailure = 'UNAVAILABLE' | 'REFUSED';

export class PostResponseDatabaseError extends Error {
  constructor(message: string, readonly failure: PostResponseDatabaseFailure) {
    super(message);
    this.name = 'PostResponseDatabaseError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** HTTP statuses that report a lost or throttled round trip rather than an answer. */
const TRANSIENT_HTTP_STATUSES: ReadonlySet<number> = new Set([408, 429, 502, 503, 504]);
/** SQLSTATE classes / codes PostgreSQL defines as transient (Appendix A), and PostgREST's connection-level errors. */
const TRANSIENT_SQLSTATE_CLASSES: readonly string[] = ['08', '53', '57P'];
const TRANSIENT_SQLSTATES: ReadonlySet<string> = new Set(['57014', '55P03', '40001', '40P01', 'PGRST000', 'PGRST001', 'PGRST002', 'PGRST003']);

/** Classifies a non-ok response; reads only the bounded `code` string of the error body and never rethrows. */
export async function postResponseDatabaseFailureOf(response: Response): Promise<PostResponseDatabaseFailure> {
  if (TRANSIENT_HTTP_STATUSES.has(response.status)) return 'UNAVAILABLE';
  let code: unknown;
  try {
    const body: unknown = await response.json();
    code = body !== null && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>).code : undefined;
    // ISR-01 WP1.0 (0236): the write fence's refusal is a deterministic REFUSED; it also reaches the dispatcher's discard scope.
    if (code === '55000') noteCognitionDiscardIdentity(code, (body as Record<string, unknown>).message);
  } catch {
    code = undefined;
  }
  if (typeof code !== 'string' || code.length === 0 || code.length > 16) return response.status >= 500 ? 'UNAVAILABLE' : 'REFUSED';
  const sqlstate = code;
  if (TRANSIENT_SQLSTATES.has(sqlstate) || TRANSIENT_SQLSTATE_CLASSES.some((prefix) => sqlstate.startsWith(prefix))) return 'UNAVAILABLE';
  return 'REFUSED';
}
