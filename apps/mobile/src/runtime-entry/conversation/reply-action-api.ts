/**
 * RECOVERY-01 Task 9 (WP-D) — the reader's prepared actions: what one of QANDEEL's replies prepared, opened or set aside.
 *
 *   POST /qandeel-actions/:sourceTurnId/open     — OPENED with what to open (re-checked NOW) | NOT_AVAILABLE_NOW | DISMISSED
 *   POST /qandeel-actions/:sourceTurnId/dismiss  — DISMISSED (idempotent)
 *
 * Opening executes nothing on the server: it answers what to open, and the app opens it through the existing surface,
 * where every invitation, draft, Replay or export keeps its own confirmation. Nothing here is a URL, a command or a query:
 * an answer this client does not recognize is FAILED, and nothing is opened.
 */
import { CONVERSATION_REPLY_ACTION_KINDS, type ConversationReplyActionKind } from './conversation-turn-api';
import type { RuntimeHttpFetch } from './conversation-session-api';

export type ReplyActionOpenOutcome =
  | {
    readonly kind: 'OPEN';
    readonly action: ConversationReplyActionKind;
    readonly params: Readonly<Record<string, string | number>>;
    readonly sessionId: string;
    /** A Replay or export of the recent part: the range the server resolved when the reply was prepared. */
    readonly range: { readonly firstTurnId: string; readonly lastTurnId: string } | null;
  }
  /** The capability is closed for the reader now; nothing opens. */
  | { readonly kind: 'NOT_AVAILABLE_NOW' }
  /** Set aside earlier (here or on another device); nothing opens. */
  | { readonly kind: 'DISMISSED' }
  /** No such action of the reader's. */
  | { readonly kind: 'GONE' }
  | { readonly kind: 'FAILED' };

export interface ReplyActionApiConfig {
  readonly baseUrl: string;
  readonly fetch: RuntimeHttpFetch;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const KINDS: ReadonlySet<unknown> = new Set(CONVERSATION_REPLY_ACTION_KINDS);
const PARAM_KEYS: ReadonlySet<string> = new Set(['name', 'purpose', 'title', 'text', 'part', 'exchanges']);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function decodeReplyActionOpen(body: unknown): ReplyActionOpenOutcome {
  if (!isRecord(body)) return { kind: 'FAILED' };
  if (body.outcome === 'NOT_AVAILABLE_NOW' || body.outcome === 'DISMISSED') return { kind: body.outcome };
  if (body.outcome !== 'OPENED' || !KINDS.has(body.kind) || !isRecord(body.params)
    || typeof body.sessionId !== 'string' || !UUID.test(body.sessionId)) return { kind: 'FAILED' };
  const params: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(body.params)) {
    if (!PARAM_KEYS.has(key) || !(typeof value === 'string' || (typeof value === 'number' && Number.isInteger(value)))) return { kind: 'FAILED' };
    params[key] = value;
  }
  let range: { firstTurnId: string; lastTurnId: string } | null = null;
  if (body.range !== null) {
    const raw = body.range;
    if (!isRecord(raw) || typeof raw.firstTurnId !== 'string' || typeof raw.lastTurnId !== 'string'
      || !UUID.test(raw.firstTurnId) || !UUID.test(raw.lastTurnId)) return { kind: 'FAILED' };
    range = { firstTurnId: raw.firstTurnId, lastTurnId: raw.lastTurnId };
  }
  // A recent part always carries its range; nothing else does.
  const recent = (body.kind === 'REPLAY' || body.kind === 'VIDEO_EXPORT') && params.part === 'recent';
  if (recent !== (range !== null)) return { kind: 'FAILED' };
  return { kind: 'OPEN', action: body.kind as ConversationReplyActionKind, params, sessionId: body.sessionId, range };
}

export class ReplyActionApiClient {
  constructor(private readonly config: ReplyActionApiConfig) {}

  async open(sourceTurnId: string): Promise<ReplyActionOpenOutcome> {
    if (!UUID.test(sourceTurnId)) return { kind: 'GONE' };
    const answer = await this.post(`/qandeel-actions/${sourceTurnId}/open`);
    if (answer.status === 404) return { kind: 'GONE' };
    if (answer.body === undefined) return { kind: 'FAILED' };
    return decodeReplyActionOpen(answer.body);
  }

  /** True once the server holds the action set aside. */
  async dismiss(sourceTurnId: string): Promise<boolean> {
    if (!UUID.test(sourceTurnId)) return false;
    const answer = await this.post(`/qandeel-actions/${sourceTurnId}/dismiss`);
    return isRecord(answer.body) && answer.body.outcome === 'DISMISSED';
  }

  /** The status and the decoded JSON of a 2xx answer (`undefined` otherwise). Never thrown. */
  private async post(path: string): Promise<{ readonly status: number; readonly body: unknown }> {
    try {
      const response = await this.config.fetch(`${this.config.baseUrl}${path}`, {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: '{}',
      });
      if (!response.ok) return { status: response.status, body: undefined };
      return { status: response.status, body: await response.json() };
    } catch {
      return { status: 0, body: undefined };
    }
  }
}
