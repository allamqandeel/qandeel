/**
 * W1A-01 — the client for the Conversation turn routes (E2E-B-03 write, E2E-B-04 read).
 *
 *   POST /conversation/sessions/:sessionId/turns   — admit one user turn and receive ANDEEL's reply
 *   GET  /conversation/sessions/:sessionId/turns   — the authoritative conversation-so-far, paged
 *
 * It is a transport and nothing else. It never holds a credential — every request goes through the
 * AC-01 request-time seam its caller hands it — never chooses an idempotency key, never repeats a
 * request, and never decides what a failure means to the reader. It reports what the server said,
 * decoded strictly, as a typed outcome.
 *
 * ## The one ambiguity it refuses to hide
 *
 * The write admits the user turn BEFORE ANDEEL's reply is generated, in the same request. A request
 * that did not return a readable answer — the network dropped, the server answered 5xx, or the body
 * could not be read — may or may not have committed the reader's words. That is `OUTCOME_UNKNOWN`,
 * and it is never reported as "not sent" or as "failed". Only the caller, holding the submission's
 * own idempotency key, can resolve it: by READING the history (which admits nothing) or by
 * re-issuing the SAME submission under the SAME key (which the server resolves to the same turn).
 *
 * A definitive refusal is different: `401`/`403` and every other `4xx` mean the controller refused
 * before admission, so nothing was committed.
 */
import { CredentialUnavailableError } from '../auth/request-credential';
import type { RuntimeHttpFetch } from './conversation-session-api';
import { deviceTimeZone, timeZoneHeader } from './device-time-zone';

/** What the reader's side of one exchange is, decoded from the wire. */
export interface ConversationUserTurnView {
  readonly id: string;
  readonly content: string;
  /** The submission identity this turn was admitted under, when the client supplied one. */
  readonly idempotencyKey: string | null;
  readonly createdAt: string;
}

export interface ConversationReplyView {
  readonly id: string;
  readonly content: string;
  readonly createdAt: string;
}

/**
 * Where ANDEEL's reply to one committed user turn stands.
 *
 *   COMPLETED — the reply exists and is authoritative.
 *   FAILED    — the committed turn terminated without a reply (the frozen FAILED state).
 *   PENDING   — the turn is committed and its reply is still outstanding.
 */
export type ConversationReplyState = 'COMPLETED' | 'FAILED' | 'PENDING';

/**
 * S8B-03: the turn came from the reader's own Voice Note. Never a storage key, a transcript band or a confidence; only
 * whether its recording can still be played, until when, and how long it is.
 */
export interface ConversationVoiceNoteView {
  readonly recordingId: string;
  readonly available: boolean;
  readonly availableUntil: string | null;
  readonly durationMs: number | null;
}

/**
 * RECOVERY-01 Task 11 (0234): ANDEEL's spoken reply to the reader's voice note, kept with the note: its id (the live
 * reply's audio route), its length, and whether it can be played now. Never a storage key.
 */
export interface ConversationVoiceReplyView {
  readonly replyId: string;
  readonly durationMs: number | null;
  readonly playable: boolean;
}

export interface ConversationExchangeView {
  readonly userTurn: ConversationUserTurnView;
  readonly replyState: ConversationReplyState;
  readonly reply: ConversationReplyView | null;
  /** S8B-03: present only for a turn that came from a Voice Note. */
  readonly voiceNote?: ConversationVoiceNoteView;
  /** RECOVERY-01 Task 11: present only beside a voice note ANDEEL answered in its voice. */
  readonly voiceReply?: ConversationVoiceReplyView;
  /**
   * S8B-06 CP3: present only for a reply spoken in a live call — how much of it was heard (S8B-05 CA-05-02). Only
   * COMPLETE is a reply heard whole; INTERRUPTED is never shown as complete.
   */
  readonly deliveryState?: ConversationCallDeliveryState;
  /**
   * RECOVERY-01 Task 9: what ANDEEL's reply prepared for the reader (an action to open, standing preferences it saved),
   * as the server validated and recorded it — present only beside a reply that exists, additively. Never the reply's words.
   */
  readonly replyIntents?: ConversationReplyIntentsView;
}

/** RECOVERY-01 Task 9 — the action kinds a reply may prepare (the server's ONE capability catalogue; nothing else is shown). */
export const CONVERSATION_REPLY_ACTION_KINDS = [
  'OPEN_CONVERSATIONS', 'OPEN_CONVERSATION', 'OPEN_MY_WORLD', 'OPEN_TOPIC', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES',
  'OPEN_INTRODUCTIONS', 'SHARED_WORLD_INVITE', 'PUBLIC_DRAFT', 'REPLAY', 'VIDEO_EXPORT',
] as const;
export type ConversationReplyActionKind = typeof CONVERSATION_REPLY_ACTION_KINDS[number];
export type ConversationReplyActionState = 'PROPOSED' | 'OPENED' | 'DISMISSED';
/** v1.1: UNGROUNDED — the reply's words were not the person's own, so nothing was saved (never shown as saved). */
/**
 * v1.2 (FIX-1): PROPOSED — offered beneath the reply, nothing changed until the reader confirms it; DISMISSED — set aside.
 * SAVED / UNCHANGED / STALE are what the reader's confirmation did (STALE: Settings changed since; not applied).
 */
export type ConversationReplyPreferenceOutcome = 'PROPOSED' | 'SAVED' | 'UNCHANGED' | 'STALE' | 'DISMISSED' | 'UNGROUNDED';
/**
 * v1.1: what the server found for a named conversation, topic or part when the reply was prepared — RESOLVED, or
 * UNRESOLVED (a part the person then chooses themselves); null when the kind names nothing.
 */
export type ConversationReplyActionResolution = 'RESOLVED' | 'UNRESOLVED' | null;

export interface ConversationReplyAction {
  readonly kind: ConversationReplyActionKind;
  /** The validated fields (a drafted name, purpose, title or text; a Replay part). Only ever shown as an editable draft. */
  readonly params: Readonly<Record<string, string | number>>;
  readonly state: ConversationReplyActionState;
  readonly resolution: ConversationReplyActionResolution;
}

export interface ConversationReplyPreference {
  readonly field: string;
  readonly value: string;
  readonly outcome: ConversationReplyPreferenceOutcome;
}

export interface ConversationReplyIntentsView {
  readonly action: ConversationReplyAction | null;
  readonly preferences: readonly ConversationReplyPreference[];
  /** v1.2 (FIX-5): the reply tried to prepare an action and nothing was prepared. Present only when true. */
  readonly notPrepared?: true;
}

export type ConversationCallDeliveryState = 'COMPLETE' | 'INTERRUPTED' | 'WITHHELD_TAIL' | 'FAILED';

/** How a finished call ended, as the server's durable call record says (S8B-05 0189). */
export type ConversationCallEndReason = 'USER_ENDED' | 'PEER_LOST_AFTER_GRACE' | 'SYSTEM_INTERRUPTED' | 'FAILED' | 'SERVER_ENDED';

/**
 * S8B-06 CP3 R3 (0193): a finished call of this Session, from the server's durable call record (J7): one that ended after
 * it became ACTIVE, with the server's own instants and end reason. It is not a turn; a call may have left none.
 */
export interface ConversationFinishedCallView {
  readonly callId: string;
  readonly startedAt: string;
  readonly endedAt: string;
  readonly endReason: ConversationCallEndReason;
  /** D6 (Copy Gate, 2026-11-04): the server says the call ended at the maximum length; its record is not "stopped". */
  readonly atMaxLength: boolean;
  /**
   * S8B-07 CP1-B (0196 G, contract §0.4): whether the call's recording can be listened to, additively (absent: a server
   * without listening, and nothing is offered). PREPARING while it is sealed, AVAILABLE while readable, else UNAVAILABLE.
   */
  readonly recordingStatus?: ConversationCallRecordingStatus;
  /** The recording's own readable deadline (its retention limit), only while AVAILABLE. */
  readonly availableUntil?: string | null;
  /** The cause, only where the database PROVES it (EXPIRED, or the owner's own deletion); never inferred. */
  readonly unavailableReason?: 'EXPIRED' | 'DELETED' | null;
}

export type ConversationCallRecordingStatus = 'PREPARING' | 'AVAILABLE' | 'UNAVAILABLE';

/** ISR-01 Stage 6B: a message ANDEEL began by itself. It answers nothing, so it is no exchange: it stands at its own time in the thread. */
export interface ConversationOpeningView {
  readonly turnId: string;
  readonly content: string;
  readonly createdAt: string;
}

export interface ConversationHistoryPageView {
  /** Oldest to newest. */
  readonly exchanges: readonly ConversationExchangeView[];
  readonly hasOlder: boolean;
  /** S8B-06 CP3 R3: the finished calls of this page's window, oldest to newest by their end (absent: none). */
  readonly calls?: readonly ConversationFinishedCallView[];
  /** ISR-01 Stage 6B: what ANDEEL began in this page's window, oldest to newest (absent: none). */
  readonly openings?: readonly ConversationOpeningView[];
}

export interface ConversationTurnSubmission {
  readonly content: string;
  readonly idempotencyKey: string;
}

export type ConversationUnknownReason = 'NETWORK' | 'SERVER_ERROR' | 'MALFORMED_RESPONSE';

/**
 * CTKL-01 T6-B5 (PO Q5): what the server states about the completed exchange's semantic establishment. PENDING: the
 * analysis order durably owns it (the reply is final, nothing is to be sent again, its analysis arrives later); COMPLETED:
 * established now. Absent when the server states nothing (an older server, or no completed pair).
 * ABANDONED (R3, review B5): the order holds the exchange but abandoned its analysis for integrity - the reply is final,
 * nothing is to be sent again, and NO analysis of it will follow (so nothing is pending).
 */
export type ConversationAnalysisState = 'COMPLETED' | 'PENDING' | 'ABANDONED';
const ANALYSIS_STATES: ReadonlySet<unknown> = new Set<ConversationAnalysisState>(['COMPLETED', 'PENDING', 'ABANDONED']);

export type ConversationSubmitOutcome =
  /** The server answered with the committed turn — and, when it exists, ANDEEL's reply. */
  | { readonly kind: 'ANSWERED'; readonly exchange: ConversationExchangeView; readonly analysis?: ConversationAnalysisState }
  /** Refused before admission (`4xx`, including `401`/`403`). Nothing was committed. */
  | { readonly kind: 'REFUSED'; readonly status: number }
  /** Never issued: the credential seam refused it. Nothing reached the network. */
  | { readonly kind: 'NOT_ISSUED' }
  /** The words MAY have been committed, and this response cannot say. See the module comment. */
  | { readonly kind: 'OUTCOME_UNKNOWN'; readonly reason: ConversationUnknownReason };

/** R3 WP3: what became of asking the server to stop a reply. The answer is the exchange as it then stands. */
export type ConversationStopOutcome =
  | { readonly kind: 'ANSWERED'; readonly exchange: ConversationExchangeView }
  /** The message has not reached the server yet, so there is no reply to stop. */
  | { readonly kind: 'NOT_ADMITTED' }
  | { readonly kind: 'FAILED' };

export type ConversationHistoryOutcome =
  | { readonly kind: 'PAGE'; readonly page: ConversationHistoryPageView }
  | { readonly kind: 'UNAVAILABLE'; readonly reason: 'NOT_ISSUED' | 'REFUSED' | ConversationUnknownReason };

export interface ConversationTurnApiConfig {
  /** Origin plus any base path, without a trailing slash. */
  readonly baseUrl: string;
  /** Always the AC-01 authorized seam in production: the bearer is decided at each request. */
  readonly fetch: RuntimeHttpFetch;
  /** CTKL-01 (D-CTKL-05): the phone's IANA zone, or null; the device's own when absent (tests inject it). */
  readonly timeZone?: () => string | null;
}

/** The largest history page the server serves. The client asks for exactly this, or less. */
export const CONVERSATION_HISTORY_PAGE_LIMIT = 50;

type Decoded<T> = { readonly ok: true; readonly value: T } | { readonly ok: false };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

function decodeUser(value: unknown, keyField: 'idempotency_key' | 'idempotencyKey', timeField: 'created_at' | 'createdAt'): Decoded<ConversationUserTurnView> {
  if (!isRecord(value) || !isText(value.id) || typeof value.content !== 'string' || !isText(value[timeField])) return { ok: false };
  const key = value[keyField];
  if (key !== null && key !== undefined && !isText(key)) return { ok: false };
  return {
    ok: true,
    value: { id: value.id, content: value.content, idempotencyKey: isText(key) ? key : null, createdAt: value[timeField] as string },
  };
}

function decodeReply(value: unknown, timeField: 'created_at' | 'createdAt'): Decoded<ConversationReplyView> {
  if (!isRecord(value) || !isText(value.id) || typeof value.content !== 'string' || !isText(value[timeField])) return { ok: false };
  return { ok: true, value: { id: value.id, content: value.content, createdAt: value[timeField] as string } };
}

/**
 * The write route's body: `{ userTurn, assistantTurn?, temporal? }` of raw rows. Only what the
 * Conversation depends on is asserted; `temporal` belongs to the Analysis owners and is not read.
 */
export function decodeSubmitResponse(body: unknown): Decoded<ConversationExchangeView> {
  if (!isRecord(body) || !isRecord(body.userTurn)) return { ok: false };
  const row = body.userTurn;
  if (row.role !== 'USER') return { ok: false };
  const user = decodeUser(row, 'idempotency_key', 'created_at');
  if (!user.ok) return { ok: false };
  let reply: ConversationReplyView | null = null;
  if (body.assistantTurn !== undefined) {
    const assistant = body.assistantTurn;
    if (!isRecord(assistant) || assistant.role !== 'ASSISTANT' || assistant.status !== 'COMPLETED' || assistant.source_turn_id !== user.value.id) {
      return { ok: false };
    }
    const decoded = decodeReply(assistant, 'created_at');
    if (!decoded.ok) return { ok: false };
    reply = decoded.value;
  }
  const status = row.status;
  let replyState: ConversationReplyState;
  if (reply !== null) replyState = 'COMPLETED';
  else if (status === 'FAILED') replyState = 'FAILED';
  else if (status === 'RECEIVED' || status === 'GENERATING' || status === 'COMPLETED') replyState = 'PENDING';
  // No other lifecycle state is reachable from this surface (there is no cancel in W1A), so any
  // other value is a response this client cannot honestly interpret.
  else return { ok: false };
  return { ok: true, value: { userTurn: user.value, replyState, reply } };
}

function decodeVoiceNote(value: unknown): Decoded<ConversationVoiceNoteView> {
  if (!isRecord(value) || !isText(value.recordingId) || typeof value.available !== 'boolean') return { ok: false };
  const until = value.availableUntil;
  const duration = value.durationMs;
  if (until !== null && !isText(until)) return { ok: false };
  if (duration !== null && !(typeof duration === 'number' && Number.isFinite(duration) && duration >= 0)) return { ok: false };
  return { ok: true, value: { recordingId: value.recordingId, available: value.available, availableUntil: until, durationMs: duration } };
}

function decodeVoiceReply(value: unknown): Decoded<ConversationVoiceReplyView> {
  if (!isRecord(value) || !isText(value.replyId) || typeof value.playable !== 'boolean') return { ok: false };
  const duration = value.durationMs;
  if (duration !== null && !(typeof duration === 'number' && Number.isFinite(duration) && duration >= 0)) return { ok: false };
  return { ok: true, value: { replyId: value.replyId, durationMs: duration, playable: value.playable } };
}

const DELIVERY_STATES: ReadonlySet<string> = new Set(['COMPLETE', 'INTERRUPTED', 'WITHHELD_TAIL', 'FAILED']);
const END_REASONS: ReadonlySet<string> = new Set(['USER_ENDED', 'PEER_LOST_AFTER_GRACE', 'SYSTEM_INTERRUPTED', 'FAILED', 'SERVER_ENDED']);

/** One finished call: both instants real, the end not before the start, a known end reason. Anything else is malformed. */
function decodeFinishedCall(value: unknown): Decoded<ConversationFinishedCallView> {
  if (!isRecord(value) || !isText(value.callId) || !isText(value.startedAt) || !isText(value.endedAt)) return { ok: false };
  const started = Date.parse(value.startedAt);
  const ended = Date.parse(value.endedAt);
  if (!Number.isFinite(started) || !Number.isFinite(ended) || ended < started) return { ok: false };
  if (typeof value.endReason !== 'string' || !END_REASONS.has(value.endReason)) return { ok: false };
  // Only the server's own end can be the maximum length.
  if (typeof value.atMaxLength !== 'boolean' || (value.atMaxLength && value.endReason !== 'SERVER_ENDED')) return { ok: false };
  const base: ConversationFinishedCallView = {
    callId: value.callId, startedAt: value.startedAt, endedAt: value.endedAt,
    endReason: value.endReason as ConversationCallEndReason, atMaxLength: value.atMaxLength,
  };
  // S8B-07 CP1-B: the recording's availability rides additively, all three fields together, exactly as 0196 G states them.
  if (value.recordingStatus === undefined && value.availableUntil === undefined && value.unavailableReason === undefined) return { ok: true, value: base };
  const status = value.recordingStatus;
  if (status !== 'PREPARING' && status !== 'AVAILABLE' && status !== 'UNAVAILABLE') return { ok: false };
  const until = value.availableUntil;
  if (status === 'AVAILABLE' ? !isText(until) || !Number.isFinite(Date.parse(until)) : until !== null) return { ok: false };
  const reason = value.unavailableReason;
  if (reason !== null && (status !== 'UNAVAILABLE' || (reason !== 'EXPIRED' && reason !== 'DELETED'))) return { ok: false };
  return { ok: true, value: { ...base, recordingStatus: status, availableUntil: until as string | null, unavailableReason: reason as 'EXPIRED' | 'DELETED' | null } };
}

/** The read route's body: `{ exchanges: [{ userTurn, replyState, assistantTurn }], hasOlder }`. */
export function decodeHistoryResponse(body: unknown): Decoded<ConversationHistoryPageView> {
  if (!isRecord(body) || !Array.isArray(body.exchanges) || typeof body.hasOlder !== 'boolean') return { ok: false };
  const exchanges: ConversationExchangeView[] = [];
  for (const entry of body.exchanges) {
    if (!isRecord(entry)) return { ok: false };
    const user = decodeUser(entry.userTurn, 'idempotencyKey', 'createdAt');
    if (!user.ok) return { ok: false };
    const state = entry.replyState;
    if (state !== 'COMPLETED' && state !== 'FAILED' && state !== 'PENDING') return { ok: false };
    let reply: ConversationReplyView | null = null;
    if (entry.assistantTurn !== null) {
      const decoded = decodeReply(entry.assistantTurn, 'createdAt');
      if (!decoded.ok) return { ok: false };
      reply = decoded.value;
    }
    // A reply and its state are one fact: COMPLETED carries exactly one reply, nothing else carries any.
    if ((state === 'COMPLETED') !== (reply !== null)) return { ok: false };
    let exchange: ConversationExchangeView = { userTurn: user.value, replyState: state, reply };
    if (entry.voiceNote !== undefined) {
      const voiceNote = decodeVoiceNote(entry.voiceNote);
      if (!voiceNote.ok) return { ok: false };
      exchange = { ...exchange, voiceNote: voiceNote.value };
    }
    // RECOVERY-01 Task 11: a voice reply rides only beside a voice note.
    if (entry.voiceReply !== undefined) {
      const voiceReply = decodeVoiceReply(entry.voiceReply);
      if (!voiceReply.ok || exchange.voiceNote === undefined) return { ok: false };
      exchange = { ...exchange, voiceReply: voiceReply.value };
    }
    // S8B-06 CP3: a call reply's delivery state rides only beside a reply that exists.
    if (entry.deliveryState !== undefined) {
      if (reply === null || typeof entry.deliveryState !== 'string' || !DELIVERY_STATES.has(entry.deliveryState)) return { ok: false };
      exchange = { ...exchange, deliveryState: entry.deliveryState as ConversationCallDeliveryState };
    }
    // RECOVERY-01 Task 9: what the reply prepared rides only beside a reply that exists.
    const intents = reply === null ? undefined : decodeReplyIntents(entry.replyIntents);
    if (intents !== undefined) exchange = { ...exchange, replyIntents: intents };
    exchanges.push(exchange);
  }
  // S8B-06 CP3 R3: the page's finished calls ride beside its exchanges, additively (a server without them sends none).
  // ISR-01 Stage 6B: what ANDEEL began rides the same way.
  const openings: ConversationOpeningView[] = [];
  if (body.openings !== undefined) {
    if (!Array.isArray(body.openings)) return { ok: false };
    for (const entry of body.openings) {
      if (!isRecord(entry) || !isText(entry.turnId) || !isText(entry.content) || !isText(entry.createdAt) || !Number.isFinite(Date.parse(entry.createdAt))) return { ok: false };
      openings.push({ turnId: entry.turnId, content: entry.content, createdAt: entry.createdAt });
    }
  }
  const page = { exchanges, hasOlder: body.hasOlder, ...(openings.length === 0 ? {} : { openings }) };
  if (body.calls === undefined) return { ok: true, value: page };
  if (!Array.isArray(body.calls)) return { ok: false };
  const calls: ConversationFinishedCallView[] = [];
  for (const entry of body.calls) {
    const call = decodeFinishedCall(entry);
    if (!call.ok) return { ok: false };
    calls.push(call.value);
  }
  return { ok: true, value: { ...page, calls } };
}

const ACTION_KINDS: ReadonlySet<unknown> = new Set(CONVERSATION_REPLY_ACTION_KINDS);
const ACTION_STATES: ReadonlySet<unknown> = new Set(['PROPOSED', 'OPENED', 'DISMISSED']);
const PREFERENCE_OUTCOMES: ReadonlySet<unknown> = new Set(['PROPOSED', 'SAVED', 'UNCHANGED', 'STALE', 'DISMISSED', 'UNGROUNDED']);
const PARAM_KEYS: ReadonlySet<string> = new Set(['name', 'purpose', 'title', 'text', 'part', 'exchanges', 'topic', 'without', 'also']);
const RESOLUTIONS: ReadonlySet<unknown> = new Set(['RESOLVED', 'UNRESOLVED', null]);

/**
 * RECOVERY-01 Task 9: the additive `replyIntents`, tolerantly — anything this client does not know (a new kind, an odd
 * field) is never shown, and never makes the exchange itself unreadable: the reply is the committed truth either way.
 */
export function decodeReplyIntents(value: unknown): ConversationReplyIntentsView | undefined {
  if (!isRecord(value) || !Array.isArray(value.preferences)) return undefined;
  let action: ConversationReplyAction | null = null;
  if (value.action !== null) {
    const raw = value.action;
    if (!isRecord(raw) || !ACTION_KINDS.has(raw.kind) || !ACTION_STATES.has(raw.state) || !isRecord(raw.params)) return undefined;
    // An older server states no resolution: read as null (it names nothing), never guessed.
    const resolution = raw.resolution === undefined ? null : raw.resolution;
    if (!RESOLUTIONS.has(resolution)) return undefined;
    const params: Record<string, string | number> = {};
    for (const [key, field] of Object.entries(raw.params)) {
      if (!PARAM_KEYS.has(key) || !(typeof field === 'string' || (typeof field === 'number' && Number.isInteger(field)))) return undefined;
      params[key] = field;
    }
    action = { kind: raw.kind as ConversationReplyActionKind, params, state: raw.state as ConversationReplyActionState, resolution: resolution as ConversationReplyActionResolution };
  }
  const preferences = decodeReplyPreferences(value.preferences);
  if (preferences === undefined) return undefined;
  // v1.2 (FIX-5): "not prepared" stands only with no action (both at once is never shown).
  const notPrepared = value.notPrepared === true && action === null;
  if (value.notPrepared !== undefined && value.notPrepared !== true) return undefined;
  if (action === null && preferences.length === 0 && !notPrepared) return undefined;
  return notPrepared ? { action, preferences, notPrepared: true } : { action, preferences };
}

/** The reply's preferences with what each did, or undefined when anything is not exactly that shape. */
export function decodeReplyPreferences(value: unknown): ConversationReplyPreference[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const preferences: ConversationReplyPreference[] = [];
  for (const item of value) {
    if (!isRecord(item) || !isText(item.field) || !isText(item.value) || !PREFERENCE_OUTCOMES.has(item.outcome)) return undefined;
    preferences.push({ field: item.field, value: item.value, outcome: item.outcome as ConversationReplyPreferenceOutcome });
  }
  return preferences;
}

export class ConversationTurnApiClient {
  constructor(private readonly config: ConversationTurnApiConfig) {}

  private sessionPath(sessionId: string): string {
    return `${this.config.baseUrl}/conversation/sessions/${encodeURIComponent(sessionId)}/turns`;
  }

  /**
   * Submit ONE user turn. Issued exactly once per call; the caller owns the key, and re-issuing the
   * same submission under the same key is the caller's explicit decision, never this method's.
   */
  async submitTurn(sessionId: string, submission: ConversationTurnSubmission): Promise<ConversationSubmitOutcome> {
    let response: Awaited<ReturnType<RuntimeHttpFetch>>;
    try {
      response = await this.config.fetch(this.sessionPath(sessionId), {
        method: 'POST',
        // CTKL-01 (D-CTKL-05): the phone's zone rides in a header, additively; the body's shape is unchanged.
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...timeZoneHeader((this.config.timeZone ?? deviceTimeZone)()) },
        body: JSON.stringify({ content: submission.content, idempotencyKey: submission.idempotencyKey }),
      });
    } catch (cause) {
      if (cause instanceof CredentialUnavailableError) return { kind: 'NOT_ISSUED' };
      return { kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' };
    }
    if (!response.ok) {
      if (response.status >= 500) return { kind: 'OUTCOME_UNKNOWN', reason: 'SERVER_ERROR' };
      return { kind: 'REFUSED', status: response.status };
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { kind: 'OUTCOME_UNKNOWN', reason: 'MALFORMED_RESPONSE' };
    }
    const decoded = decodeSubmitResponse(body);
    if (!decoded.ok) return { kind: 'OUTCOME_UNKNOWN', reason: 'MALFORMED_RESPONSE' };
    // The server resolved the key to exactly this turn; one that carries a different key is not ours.
    if (decoded.value.userTurn.idempotencyKey !== submission.idempotencyKey) return { kind: 'OUTCOME_UNKNOWN', reason: 'MALFORMED_RESPONSE' };
    // T6-B5: the establishment state, when stated with a reply. Any other value is not ours to interpret and is ignored
    // (the answer itself stays valid: the reply is the server's committed truth either way).
    const analysis = isRecord(body) && decoded.value.reply !== null && ANALYSIS_STATES.has(body.semanticEstablishment)
      ? body.semanticEstablishment as ConversationAnalysisState : undefined;
    // RECOVERY-01 Task 9: what the reply prepared, beside the reply only (anything unknown is not shown).
    const intents = isRecord(body) && decoded.value.reply !== null ? decodeReplyIntents(body.replyIntents) : undefined;
    const exchange = intents === undefined ? decoded.value : { ...decoded.value, replyIntents: intents };
    return analysis === undefined ? { kind: 'ANSWERED', exchange } : { kind: 'ANSWERED', exchange, analysis };
  }

  /** R3 WP3: stop the reply to the message sent under `idempotencyKey`. It admits nothing, so asking again is safe. */
  async stopReply(sessionId: string, idempotencyKey: string): Promise<ConversationStopOutcome> {
    try {
      const response = await this.config.fetch(`${this.sessionPath(sessionId)}/stop`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey }),
      });
      const body: unknown = await response.json();
      if (response.status === 404 && isRecord(body) && body.code === 'NOT_ADMITTED') return { kind: 'NOT_ADMITTED' };
      const decoded = response.ok ? decodeSubmitResponse(body) : { ok: false as const };
      return decoded.ok && decoded.value.userTurn.idempotencyKey === idempotencyKey ? { kind: 'ANSWERED', exchange: decoded.value } : { kind: 'FAILED' };
    } catch {
      return { kind: 'FAILED' };
    }
  }

  /** Read one page of the conversation-so-far. `before` is the oldest user turn the caller holds. */
  async readHistory(sessionId: string, options: { readonly before?: string } = {}): Promise<ConversationHistoryOutcome> {
    const query = `limit=${CONVERSATION_HISTORY_PAGE_LIMIT}${options.before === undefined ? '' : `&before=${encodeURIComponent(options.before)}`}`;
    let response: Awaited<ReturnType<RuntimeHttpFetch>>;
    try {
      response = await this.config.fetch(`${this.sessionPath(sessionId)}?${query}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
    } catch (cause) {
      return { kind: 'UNAVAILABLE', reason: cause instanceof CredentialUnavailableError ? 'NOT_ISSUED' : 'NETWORK' };
    }
    if (!response.ok) return { kind: 'UNAVAILABLE', reason: response.status >= 500 ? 'SERVER_ERROR' : 'REFUSED' };
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { kind: 'UNAVAILABLE', reason: 'MALFORMED_RESPONSE' };
    }
    const decoded = decodeHistoryResponse(body);
    return decoded.ok ? { kind: 'PAGE', page: decoded.value } : { kind: 'UNAVAILABLE', reason: 'MALFORMED_RESPONSE' };
  }
}
