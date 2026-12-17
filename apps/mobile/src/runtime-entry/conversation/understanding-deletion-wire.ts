/**
 * ISR-01 S1-D — the person's own deletion of a topic, a Reading or a conversation, on the wire:
 *
 *   POST /understanding/deletions/topics/:topicId                 body { "commandId": "<uuid v4>" }
 *   POST /understanding/deletions/readings/:readingId             body { "commandId": "<uuid v4>" }
 *   POST /understanding/deletions/conversations/:conversationId   body { "commandId": "<uuid v4>" }
 *
 * Owner-scoped on the server; this function carries the bearer the seam decides (the caller's authorized fetch) and
 * nothing that names the person. It sends exactly ONE request and decides nothing about retrying: the caller keeps the
 * command id of a deletion that did not settle and sends the SAME one again (the server is idempotent by it).
 *
 * The answer is read strictly. A 404 counts as «gone» ONLY when the server says so (`{"outcome":"NOT_FOUND"}`): a 404 with
 * any other body (a route this server does not serve) is UNAVAILABLE, so an item is never removed from the screen on an
 * answer that did not come from the deletion route.
 */
import type { RuntimeHttpFetch } from './conversation-session-api';

export type UnderstandingDeletionTarget = 'topics' | 'readings' | 'conversations';

export type UnderstandingDeletionOutcome =
  /** Deleted now, or already deleted by an earlier attempt with the same command. */
  | { readonly kind: 'DELETED'; readonly already: boolean }
  /** Not the person's, or no longer exists: the same, to the person, as deleted. */
  | { readonly kind: 'NOT_FOUND' }
  /** The server refused the request as malformed: sending it again changes nothing. */
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'UNAUTHENTICATED' }
  /** Not known to have happened (503, a transport failure, an unreadable answer): the person may retry, same command. */
  | { readonly kind: 'UNAVAILABLE'; readonly detail: string };

export interface UnderstandingDeletionWireConfig {
  readonly baseUrl: string;
  readonly fetch: RuntimeHttpFetch;
}

const detailOf = (cause: unknown, fallback: string): string => (cause instanceof Error && cause.message !== '' ? cause.message : fallback);

async function outcomeOf(response: { json(): Promise<unknown> }): Promise<string | null> {
  try {
    const body = await response.json();
    if (body === null || typeof body !== 'object' || Array.isArray(body)) return null;
    const outcome = (body as Record<string, unknown>).outcome;
    return typeof outcome === 'string' ? outcome : null;
  } catch {
    return null;
  }
}

/** One deletion request; the outcome as the server stated it. */
export async function requestUnderstandingDeletion(
  config: UnderstandingDeletionWireConfig, target: UnderstandingDeletionTarget, id: string, commandId: string,
): Promise<UnderstandingDeletionOutcome> {
  let response: Awaited<ReturnType<RuntimeHttpFetch>>;
  try {
    response = await config.fetch(`${config.baseUrl}/understanding/deletions/${target}/${encodeURIComponent(id)}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ commandId }),
    });
  } catch (cause) {
    return { kind: 'UNAVAILABLE', detail: detailOf(cause, 'the request did not complete') };
  }
  if (response.status === 401 || response.status === 403) return { kind: 'UNAUTHENTICATED' };
  const outcome = await outcomeOf(response);
  if (response.status === 200 && outcome === 'DELETED') return { kind: 'DELETED', already: false };
  if (response.status === 200 && outcome === 'ALREADY_DELETED') return { kind: 'DELETED', already: true };
  if (response.status === 404 && outcome === 'NOT_FOUND') return { kind: 'NOT_FOUND' };
  if (response.status === 400 && outcome === 'INVALID_REQUEST') return { kind: 'INVALID' };
  return { kind: 'UNAVAILABLE', detail: `server responded ${response.status}${outcome === null ? '' : ` ${outcome}`}` };
}
