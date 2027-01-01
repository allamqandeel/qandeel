/**
 * R3 WP2 (AM-07) — the wire of WP4-A's two readers: what the person said that a Reading rests on (in this conversation and in
 * their others), and what is not clear yet, with the topics it was said under. Decoded at the boundary; a malformed answer is
 * refused whole. Neither is stored: they belong to the open sheet that asked.
 */
import type { RuntimeHttpFetch } from './conversation-session-api';

export interface ReadingWord { readonly sessionId: string; readonly sp: number; readonly said: string; readonly at: string; readonly here: boolean }
export interface OpenMatter { readonly id: string; readonly content: string; readonly threadIds: readonly string[] }
export type KnowledgeWordsOutcome<T> = { readonly kind: 'READ'; readonly rows: readonly T[] } | { readonly kind: 'UNAUTHENTICATED' } | { readonly kind: 'UNAVAILABLE'; readonly detail: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const wordOf = (v: unknown): ReadingWord | null => (isRecord(v) && typeof v.session_id === 'string' && Number.isSafeInteger(v.session_position) && typeof v.said === 'string'
  && typeof v.said_at === 'string' && typeof v.this_conversation === 'boolean' ? { sessionId: v.session_id, sp: v.session_position as number, said: v.said, at: v.said_at, here: v.this_conversation } : null);
const matterOf = (v: unknown): OpenMatter | null => (isRecord(v) && typeof v.memory_id === 'string' && typeof v.content === 'string' && Array.isArray(v.thread_ids)
  && v.thread_ids.every((id) => typeof id === 'string') ? { id: v.memory_id, content: v.content, threadIds: v.thread_ids as string[] } : null);

async function rowsOf<T>(config: { readonly baseUrl: string; readonly fetch: RuntimeHttpFetch }, path: string, decode: (row: unknown) => T | null): Promise<KnowledgeWordsOutcome<T>> {
  let body: unknown;
  try {
    const response = await config.fetch(`${config.baseUrl}${path}`, { method: 'GET', headers: { Accept: 'application/json' } });
    if (response.status === 401 || response.status === 403) return { kind: 'UNAUTHENTICATED' };
    if (!response.ok) return { kind: 'UNAVAILABLE', detail: `server responded ${response.status}` };
    body = await response.json();
  } catch {
    return { kind: 'UNAVAILABLE', detail: 'the request did not complete' };
  }
  const rows = Array.isArray(body) ? body.map(decode) : [null];
  return rows.every((row): row is Awaited<T> & T => row !== null) ? { kind: 'READ', rows } : { kind: 'UNAVAILABLE', detail: 'the answer is malformed' };
}
export const requestReadingWords = (config: { readonly baseUrl: string; readonly fetch: RuntimeHttpFetch }, sessionId: string, tc: number, readingId: string) =>
  rowsOf(config, `/conversation/sessions/${encodeURIComponent(sessionId)}/readings/${encodeURIComponent(readingId)}/words?tc=${tc}`, wordOf);
export const requestOpenMatters = (config: { readonly baseUrl: string; readonly fetch: RuntimeHttpFetch }) => rowsOf(config, '/conversation/open-matters', matterOf);
