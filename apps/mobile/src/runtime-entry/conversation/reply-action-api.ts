/**
 * RECOVERY-01 Task 9 (WP-D) — the reader's prepared actions: what one of QANDEEL's replies prepared, opened or set aside.
 *
 *   POST /qandeel-actions/:sourceTurnId/open     — OPENED with what to open (re-checked NOW) | NOT_AVAILABLE_NOW | DISMISSED
 *     v1.1: with what the server resolved when the reply was prepared — the conversation, the topic and its position, or
 *     the part's range — never a model's id, time or turn; an UNRESOLVED part opens the reader's own choice of part.
 *   POST /qandeel-actions/:sourceTurnId/dismiss  — DISMISSED (idempotent)
 *   v1.1 (D-T9-1) the Shared World preparation, kept on the server while the invitation waits:
 *   POST /qandeel-actions/:sourceTurnId/prepared-world         — {commandId, name, purpose}: BOUND (after SUBMITTED)
 *   GET  /qandeel-actions/prepared-worlds                      — the kept suggestions: WAITING (worldId null) or READY
 *   POST /qandeel-actions/:sourceTurnId/prepared-world/settle  — {outcome: USED | DISMISSED}: SETTLED (idempotent)
 *
 * Opening executes nothing on the server: it answers what to open, and the app opens it through the existing surface,
 * where every invitation, draft, Replay or export keeps its own confirmation. Nothing here is a URL, a command or a query:
 * an answer this client does not recognize is FAILED, and nothing is opened.
 */
import {
  CONVERSATION_REPLY_ACTION_KINDS, decodeReplyPreferences,
  type ConversationReplyActionKind, type ConversationReplyActionResolution, type ConversationReplyPreference,
} from './conversation-turn-api';
import type { RuntimeHttpFetch } from './conversation-session-api';

export type ReplyActionOpenOutcome =
  | {
    readonly kind: 'OPEN';
    /** The reply's exchange (its user turn) this action was prepared beneath; set by the client from its own request. */
    readonly sourceTurnId?: string;
    readonly action: ConversationReplyActionKind;
    readonly params: Readonly<Record<string, string | number>>;
    readonly sessionId: string;
    readonly resolution: ConversationReplyActionResolution;
    /** The conversation the action points to (a conversation, a topic, a resolved part), or null. */
    readonly targetSessionId: string | null;
    /** OPEN_CONVERSATION / OPEN_TOPIC: the topic's moment (Session Position) in that conversation. */
    readonly targetPosition: number | null;
    /** OPEN_TOPIC / a resolved topic part: the person's own topic. */
    readonly topicId: string | null;
    /** A resolved Replay or export part: the range the server resolved when the reply was prepared. */
    readonly range: { readonly firstTurnId: string; readonly lastTurnId: string } | null;
  }
  /** The capability is closed for the reader now; nothing opens. */
  | { readonly kind: 'NOT_AVAILABLE_NOW' }
  /** Set aside earlier (here or on another device); nothing opens. */
  | { readonly kind: 'DISMISSED' }
  /** No such action of the reader's. */
  | { readonly kind: 'GONE' }
  | { readonly kind: 'FAILED' };

/** A kept Shared World suggestion: WAITING (`worldId` null) until the World its invitation produced exists and is the reader's. */
export interface PreparedWorld {
  readonly sourceTurnId: string;
  readonly name: string | null;
  readonly purpose: string | null;
  readonly worldId: string | null;
}

export interface ReplyActionApiConfig {
  readonly baseUrl: string;
  readonly fetch: RuntimeHttpFetch;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const KINDS: ReadonlySet<unknown> = new Set(CONVERSATION_REPLY_ACTION_KINDS);
const PARAM_KEYS: ReadonlySet<string> = new Set(['name', 'purpose', 'title', 'text', 'part', 'exchanges', 'topic']);
const optionalId = (value: unknown): string | null | undefined =>
  value === null || value === undefined ? null : typeof value === 'string' && UUID.test(value) ? value : undefined;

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
  if (body.range !== null && body.range !== undefined) {
    const raw = body.range;
    if (!isRecord(raw) || typeof raw.firstTurnId !== 'string' || typeof raw.lastTurnId !== 'string'
      || !UUID.test(raw.firstTurnId) || !UUID.test(raw.lastTurnId)) return { kind: 'FAILED' };
    range = { firstTurnId: raw.firstTurnId, lastTurnId: raw.lastTurnId };
  }
  const resolution = body.resolution === undefined ? null : body.resolution;
  const targetSessionId = optionalId(body.targetSessionId);
  const topicId = optionalId(body.topicId);
  const rawPosition = body.targetPosition === undefined ? null : body.targetPosition;
  if ((resolution !== null && resolution !== 'RESOLVED' && resolution !== 'UNRESOLVED') || targetSessionId === undefined || topicId === undefined
    || !(rawPosition === null || (typeof rawPosition === 'number' && Number.isSafeInteger(rawPosition) && rawPosition >= 0))) return { kind: 'FAILED' };
  const targetPosition = rawPosition as number | null;
  // Each kind carries exactly what the server resolved for it (the 0233 resolution check, read back); anything else is FAILED.
  const replay = body.kind === 'REPLAY' || body.kind === 'VIDEO_EXPORT';
  const place = body.kind === 'OPEN_CONVERSATION' || body.kind === 'OPEN_TOPIC';
  const consistent = place
    ? resolution === 'RESOLVED' && targetSessionId !== null && targetPosition !== null && topicId !== null && range === null
    : replay && params.part === 'whole' ? resolution === null && targetSessionId === null && range === null
      : replay && params.part === 'recent' ? resolution === 'RESOLVED' && targetSessionId === body.sessionId && range !== null && topicId === null
        : replay && params.part === 'topic'
          ? (resolution === 'RESOLVED' && targetSessionId !== null && topicId !== null && range !== null)
            || (resolution === 'UNRESOLVED' && targetSessionId === null && topicId === null && range === null)
          // v1.2 (FIX-3): the reader's reference did not say which part: no range, the reader chooses it.
          : replay && params.part === 'choose'
            ? resolution === 'UNRESOLVED' && targetSessionId === null && targetPosition === null && topicId === null && range === null
          : resolution === null && targetSessionId === null && targetPosition === null && topicId === null && range === null;
  if (!consistent) return { kind: 'FAILED' };
  return {
    kind: 'OPEN', action: body.kind as ConversationReplyActionKind, params, sessionId: body.sessionId,
    resolution: resolution as ConversationReplyActionResolution, targetSessionId, targetPosition, topicId, range,
  };
}

/** The kept suggestions, or null when the answer is not exactly that shape (nothing is shown then). */
export function decodePreparedWorlds(body: unknown): readonly PreparedWorld[] | null {
  if (!Array.isArray(body) || body.length > 20) return null;
  const out: PreparedWorld[] = [];
  for (const item of body) {
    if (!isRecord(item) || typeof item.sourceTurnId !== 'string' || !UUID.test(item.sourceTurnId)) return null;
    const text = (value: unknown, max: number) => (value === null ? null : typeof value === 'string' && value.length > 0 && [...value].length <= max ? value : undefined);
    const name = text(item.name, 80);
    const purpose = text(item.purpose, 500);
    const worldId = item.worldId === null ? null : typeof item.worldId === 'string' && UUID.test(item.worldId) ? item.worldId : undefined;
    if (name === undefined || purpose === undefined || worldId === undefined || (name === null && purpose === null)) return null;
    out.push({ sourceTurnId: item.sourceTurnId, name, purpose, worldId });
  }
  return out;
}

/** v1.2 (FIX-1): the reader's decision on a reply's proposed preferences, as the server answered it. */
export type ReplyPreferencesSettlement =
  | { readonly kind: 'SETTLED'; readonly preferences: readonly ConversationReplyPreference[] }
  | { readonly kind: 'GONE' | 'FAILED' };

export class ReplyActionApiClient {
  constructor(private readonly config: ReplyActionApiConfig) {}

  async open(sourceTurnId: string): Promise<ReplyActionOpenOutcome> {
    if (!UUID.test(sourceTurnId)) return { kind: 'GONE' };
    const answer = await this.post(`/qandeel-actions/${sourceTurnId}/open`);
    if (answer.status === 404) return { kind: 'GONE' };
    if (answer.body === undefined) return { kind: 'FAILED' };
    const decoded = decodeReplyActionOpen(answer.body);
    return decoded.kind === 'OPEN' ? { ...decoded, sourceTurnId: sourceTurnId.toLowerCase() } : decoded;
  }

  /**
   * Keeps the reader's edited suggestion with the invitation command their app just SUBMITTED. True once kept. The
   * invitation itself never carried it; nothing here sends anything to anyone.
   */
  async bindPreparedWorld(sourceTurnId: string, input: { readonly commandId: string; readonly name: string | null; readonly purpose: string | null }): Promise<boolean> {
    if (!UUID.test(sourceTurnId) || !UUID.test(input.commandId)) return false;
    const answer = await this.post(`/qandeel-actions/${sourceTurnId}/prepared-world`, input);
    return isRecord(answer.body) && answer.body.outcome === 'BOUND';
  }

  /** The kept suggestions, or null when they cannot be read now. */
  async preparedWorlds(): Promise<readonly PreparedWorld[] | null> {
    try {
      const response = await this.config.fetch(`${this.config.baseUrl}/qandeel-actions/prepared-worlds`, { method: 'GET', headers: { Accept: 'application/json' } });
      return response.ok ? decodePreparedWorlds(await response.json()) : null;
    } catch {
      return null;
    }
  }

  /** USED once it became the World's settings proposal; DISMISSED when the reader sets it aside. True once settled. */
  async settlePreparedWorld(sourceTurnId: string, outcome: 'USED' | 'DISMISSED'): Promise<boolean> {
    if (!UUID.test(sourceTurnId)) return false;
    const answer = await this.post(`/qandeel-actions/${sourceTurnId}/prepared-world/settle`, { outcome });
    return isRecord(answer.body) && answer.body.outcome === 'SETTLED';
  }

  /**
   * v1.2 (FIX-1): the reader confirms (`confirm`) or sets aside (`dismiss`) the preferences a reply proposed. SETTLED with
   * what each now is (the server's answer, never assumed); GONE when there is nothing to settle; FAILED otherwise.
   */
  async settlePreferences(sourceTurnId: string, decision: 'confirm' | 'dismiss'): Promise<ReplyPreferencesSettlement> {
    if (!UUID.test(sourceTurnId)) return { kind: 'GONE' };
    const answer = await this.post(`/qandeel-actions/${sourceTurnId}/preferences/${decision}`);
    if (answer.status === 404) return { kind: 'GONE' };
    if (!isRecord(answer.body)) return { kind: 'FAILED' };
    const expected = decision === 'confirm' ? 'CONFIRMED' : 'DISMISSED';
    const preferences = decodeReplyPreferences(answer.body.preferences);
    if ((answer.body.outcome !== expected && answer.body.outcome !== 'ALREADY_SETTLED') || preferences === undefined) return { kind: 'FAILED' };
    return { kind: 'SETTLED', preferences };
  }

  /** True once the server holds the action set aside. */
  async dismiss(sourceTurnId: string): Promise<boolean> {
    if (!UUID.test(sourceTurnId)) return false;
    const answer = await this.post(`/qandeel-actions/${sourceTurnId}/dismiss`);
    return isRecord(answer.body) && answer.body.outcome === 'DISMISSED';
  }

  /** The status and the decoded JSON of a 2xx answer (`undefined` otherwise). Never thrown. */
  private async post(path: string, payload: unknown = {}): Promise<{ readonly status: number; readonly body: unknown }> {
    try {
      const response = await this.config.fetch(`${this.config.baseUrl}${path}`, {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      if (!response.ok) return { status: response.status, body: undefined };
      return { status: response.status, body: await response.json() };
    } catch {
      return { status: 0, body: undefined };
    }
  }
}
