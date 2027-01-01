import type { LiveReplySink } from '../voice/live-reply/live-reply.service';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ConversationRepository } from './conversation.repository';
import { ConversationTurnWorkRepository } from './conversation-turn-work.repository';
import type {
  ConversationHistoryExchange,
  ConversationHistoryFinishedCall,
  ConversationHistoryPage,
  ConversationSession,
  ConversationSessionCatalogEntry,
  ConversationSessionTitle,
  ConversationThreadAlias,
  ConversationOpenMatter, ConversationReadingWord, ConversationThreadKnowledge,
  ConversationTurn,
  OrchestratedTurnResult,
} from './conversation.types';
import { DataApiError, readDataApiUpstreamIdentity } from './supabase-data-api.service';
import { foregroundTurnWorkDeadlineMs, runForegroundTurnWork, type ForegroundTurnWorkGate } from './foreground-turn-work';
import { ConversationOrchestratorService, type OrchestrateOptions } from './conversation-orchestrator.service';
import { ConversationSemanticEstablishmentService } from '../live-focus/conversation-semantic-establishment.service';
import { CorrelationService } from '../observability/correlation.service';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { VoiceNotesRepository } from '../voice-media/voice-notes.repository';
import { ReplyIntentsService } from '../reply-intents/reply-intents.service';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import type { ReplyIntentsView } from '../reply-intents/reply-intents.types';

// T-03A2 / T-03D: turn handling is TWO distinct technical phases.
//
//   1. GENERATION / FINALIZATION - owned entirely by the orchestrator. Its
//      failure path is the only one that may mark a turn FAILED, call
//      `fail_conversation_turn` or record a generation-failure outcome.
//   2. POST-FINALIZATION SEMANTIC ESTABLISHMENT - owned by
//      ConversationSemanticEstablishmentService (the FINAL B1 + B2 + B3 +
//      effective-LF chain, T-03D) and reached only AFTER phase 1 has already
//      produced durable COMPLETED turns. T-03D replaced the temporary
//      T-03A2-only temporal establishment here; there is deliberately NO
//      temporal-only fallback path, because a fallback would seal Session
//      Positions without Live Focus.
//
// The two phases are separated structurally rather than by convention: the
// establishment call sits outside the orchestrator entirely, so a semantic
// establishment failure has NO code path through which it could falsify the
// conversation lifecycle - it cannot mark an already-COMPLETED turn FAILED,
// cannot record a false generation-failure outcome, cannot regenerate an
// assistant response, and is never reinterpreted as a semantic NO / NONE. It
// surfaces as a retryable service-unavailable response while the durable
// completed turns stay completed, and an idempotent replay re-enters
// establishment.

/** W1A-01: one history page by default, and a hard ceiling a caller cannot raise. */
const HISTORY_DEFAULT_LIMIT = 50;
const HISTORY_MAX_LIMIT = 100;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** CTKL-01 E-C: one page of a topic's Readings (the database's own bound, 0213). */
const THREAD_KNOWLEDGE_PAGE_DEFAULT = 32;
const THREAD_KNOWLEDGE_PAGE_MAX = 64;
/**
 * CTKL-01 D-CTKL-14 (migration 0219): the topic knowledge cursor - an opaque formation key the database answered as
 * `next_after` ('k1.' + the first-binding revision + '.' + the Reading id). Validated here exactly as the database validates
 * it, so a malformed cursor never reaches the database; its meaning stays the database's.
 */
const THREAD_KNOWLEDGE_CURSOR = /^k1.[1-9][0-9]{0,17}.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
function pageNumber(value: unknown, fallback: number, min: number, max: number, name: string): number {
  if (value === undefined) return fallback;
  const parsed = typeof value === 'string' && /^\d{1,15}$/u.test(value) ? Number(value) : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new BadRequestException(`${name} must be an integer between ${min} and ${max}.`);
  return parsed;
}

/**
 * COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20): the bounds of the conversation catalog. The
 * client request identity and the manual title are validated here exactly as migration 0197 validates them, so a refused
 * request never reaches the database; the catalog page is bounded like the history page.
 */
const CLIENT_REQUEST_ID_MAX = 128;
const SESSION_TITLE_MAX = 80;
const CATALOG_DEFAULT_LIMIT = 50;
const CATALOG_MAX_LIMIT = 100;
// COSMOS E-2 Slice A (D-3 / D-4): the person's own name for a Personal topic (0198 alias ledger).
const THREAD_ALIAS_MAX = 60;

/**
 * PROD-SEC-02: the one machine-readable refusal of a NEW turn admission (HTTP 429). It names the condition and
 * nothing else - no counter, window, limit, other session or other user - and it is only ever answered when the
 * database committed nothing, so the client may offer the same words again later as a new command.
 */
export const TURN_ADMISSION_LIMITED = 'TURN_ADMISSION_LIMITED';

/** The exact database refusal of migration 0131 (`RAISE ... USING ERRCODE = 'PT429'`), and nothing broader. */
function isTurnAdmissionLimited(error: unknown): boolean {
  if (!(error instanceof DataApiError) || error.status !== 429) return false;
  const identity = readDataApiUpstreamIdentity(error);
  return identity.databaseCode === 'PT429' && identity.databaseMessage === TURN_ADMISSION_LIMITED;
}

@Injectable()
export class ConversationService {
  constructor(private readonly repository: ConversationRepository, private readonly orchestrator: ConversationOrchestratorService,private readonly correlation:CorrelationService,private readonly semantic: ConversationSemanticEstablishmentService, private readonly turnWork: ConversationTurnWorkRepository, @Optional() private readonly voiceNotes?: VoiceNotesRepository,
    // RECOVERY-01 Task 9: what each shown reply prepared; absent (tests), history carries none.
    @Optional() private readonly replyIntents?: ReplyIntentsService,
    // ISR-01 (0247): a conversation the person deleted is gone at once from resume, history and new turns.
    @Optional() private readonly cognition?: CognitionGateService) {}

  // userId stays in the signature for the authenticated controller contract,
  // but it is never serialized as mutation authority: the database derives the
  // session owner from auth.uid() on the caller token (migration 0030).
  async createSession(userId: string, accessToken: string, body: unknown = undefined): Promise<ConversationSession> {
    const clientRequestId = this.validateClientRequestId(body);
    // Slice B: with a client request identity the creation is idempotent (0197 v2); without one it is exactly the
    // 0030 creation, unchanged, for every client that predates the catalog.
    // R3 WP3 (contract v2 §5.1): a request named by a UUID names the conversation itself, so the phone knows its conversation
    // before the first message starts it, and a message kept unsent still belongs to it.
    const id = clientRequestId !== null && UUID_PATTERN.test(clientRequestId) ? clientRequestId.toLowerCase() : randomUUID();
    const session = clientRequestId === null
      ? await this.repository.createSession(accessToken, id)
      : await this.repository.createSessionForRequest(accessToken, id, clientRequestId).catch(async (error: unknown) => {
        // The same request twice at once: the other one created it. An id that is not the caller's stays a conflict.
        const earlier = error instanceof DataApiError && error.status === 409 ? await this.repository.findSession(accessToken, id, userId) : undefined;
        if (!earlier) throw error;
        return earlier;
      });
    this.correlation.bindCanonical(session.id);
    return session;
  }

  /**
   * Slice B: the caller's own conversation catalog, newest activity first; a pure read of owned rows. R3 WP3 (0327): page by
   * page - `beforeAt` and `before` are the `listed_at` and `id` of the last row the caller holds.
   */
  async listSessions(_userId: string, accessToken: string, query: unknown): Promise<ConversationSessionCatalogEntry[]> {
    const limit = this.validateCatalogLimit(query);
    const { beforeAt, before } = (query ?? {}) as { beforeAt?: unknown; before?: unknown };
    if (beforeAt === undefined && before === undefined) return this.repository.listSessions(accessToken, limit);
    if (typeof before !== 'string' || !UUID_PATTERN.test(before) || typeof beforeAt !== 'string' || beforeAt.length > 40 || !Number.isFinite(Date.parse(beforeAt))) {
      throw new BadRequestException('beforeAt and before must be the last listed conversation.');
    }
    return this.repository.listSessions(accessToken, limit, { at: beforeAt, id: before });
  }

  /** Slice B: append a manual title to one owned Session. A Session the caller does not own is not found. */
  async renameSession(_userId: string, accessToken: string, sessionId: string, body: unknown): Promise<ConversationSessionTitle> {
    if (!UUID_PATTERN.test(sessionId)) throw new NotFoundException('Conversation session was not found.');
    const title = this.validateSessionTitle(body);
    try {
      const row = await this.repository.setSessionTitle(accessToken, sessionId, title);
      this.correlation.bindCanonical(row.session_id);
      return row;
    } catch (error) {
      if (error instanceof DataApiError && (error.status === 403 || error.status === 401)) {
        throw new NotFoundException('Conversation session was not found.');
      }
      throw error;
    }
  }

  /** Slice A: append the caller's alias for one owned Thread. A Thread the caller does not own is not found. */
  /**
   * CTKL-01 E-C (D-CTKL-03, migration 0213): what ANDEEL knows about one owned topic - one database read, one page of
   * its Readings (1..64, default 32; offset >= 0). An unowned or unknown topic is not found; the database's own refusal
   * of the page is the caller's request error. Nothing is derived or reordered here.
   * D-CTKL-14 (migration 0219): the page is chosen by `offset` or by `after` (the `next_after` cursor of the previous page,
   * complete under changing knowledge), never both; neither is the first page. The Readings come in formation order.
   */
  async topicKnowledge(_userId: string, accessToken: string, threadId: string, query: Record<string, unknown>): Promise<ConversationThreadKnowledge> {
    if (!UUID_PATTERN.test(threadId)) throw new NotFoundException('Thread was not found.');
    const limit = pageNumber(query.limit, THREAD_KNOWLEDGE_PAGE_DEFAULT, 1, THREAD_KNOWLEDGE_PAGE_MAX, 'limit');
    if (query.offset !== undefined && query.after !== undefined) throw new BadRequestException('Use offset or after, not both.');
    const offset = query.offset === undefined ? null : pageNumber(query.offset, 0, 0, Number.MAX_SAFE_INTEGER, 'offset');
    const after = query.after === undefined ? null : query.after;
    if (after !== null && (typeof after !== 'string' || !THREAD_KNOWLEDGE_CURSOR.test(after))) {
      throw new BadRequestException('after must be the next_after cursor of a previous page.');
    }
    try {
      const rows = await this.repository.readThreadKnowledge(accessToken, threadId, limit, { offset, after });
      if (!Array.isArray(rows) || rows.length !== 1) throw new NotFoundException('Thread was not found.');
      return rows[0];
    } catch (error) {
      if (error instanceof DataApiError && (error.status === 403 || error.status === 401)) throw new NotFoundException('Thread was not found.');
      if (error instanceof DataApiError && error.status === 400) throw new BadRequestException('The requested page is out of bounds.');
      throw error;
    }
  }

  /** R3 WP2 (AM-07): the person's own words a Reading rests on. The database decides what may be seen; nothing visible: no rows. */
  async readingWords(_userId: string, accessToken: string, sessionId: string, readingId: string, tc: unknown): Promise<ConversationReadingWord[]> {
    if (!UUID_PATTERN.test(sessionId) || !UUID_PATTERN.test(readingId)) throw new NotFoundException('Reading was not found.');
    const at = pageNumber(tc, 0, 1, 2147483647, 'tc');
    if (at === 0) throw new BadRequestException('tc is required.');
    try {
      return await this.repository.readReadingWords(accessToken, sessionId, at, readingId);
    } catch (error) {
      if (error instanceof DataApiError && (error.status === 403 || error.status === 401)) throw new NotFoundException('Reading was not found.');
      if (error instanceof DataApiError && error.status === 400) throw new BadRequestException('The requested moment is out of bounds.');
      throw error;
    }
  }

  /** R3 WP2 (AM-07): what is not clear yet to ANDEEL, on the topics it was said under. */
  async openMatters(_userId: string, accessToken: string): Promise<ConversationOpenMatter[]> {
    return this.repository.readOpenMatters(accessToken);
  }

  async renameThread(_userId: string, accessToken: string, threadId: string, body: unknown): Promise<ConversationThreadAlias> {
    if (!UUID_PATTERN.test(threadId)) throw new NotFoundException('Thread was not found.');
    const alias = this.validateThreadAlias(body);
    try {
      return await this.repository.setThreadAlias(accessToken, threadId, alias);
    } catch (error) {
      if (error instanceof DataApiError && (error.status === 403 || error.status === 401)) {
        throw new NotFoundException('Thread was not found.');
      }
      throw error;
    }
  }

  private validateThreadAlias(body: unknown): string {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new BadRequestException('Request body must be an object.');
    const value = (body as { alias?: unknown }).alias;
    if (typeof value !== 'string') throw new BadRequestException('alias must be a string.');
    const normalized = value.replace(/\s+/gu, ' ').trim();
    if (normalized.length < 1 || normalized.length > THREAD_ALIAS_MAX) {
      throw new BadRequestException(`alias must be 1-${THREAD_ALIAS_MAX} characters.`);
    }
    return normalized;
  }

  private validateClientRequestId(body: unknown): string | null {
    if (body === undefined || body === null) return null;
    if (typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Request body must be an object.');
    const value = (body as { clientRequestId?: unknown }).clientRequestId;
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string' || value.length < 1 || value.length > CLIENT_REQUEST_ID_MAX) {
      throw new BadRequestException(`clientRequestId must be a string of 1-${CLIENT_REQUEST_ID_MAX} characters.`);
    }
    return value;
  }

  private validateSessionTitle(body: unknown): string {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new BadRequestException('Request body must be an object.');
    const value = (body as { title?: unknown }).title;
    if (typeof value !== 'string') throw new BadRequestException('title must be a string.');
    const normalized = value.replace(/\s+/gu, ' ').trim();
    if (normalized.length < 1 || normalized.length > SESSION_TITLE_MAX) {
      throw new BadRequestException(`title must be 1-${SESSION_TITLE_MAX} characters.`);
    }
    return normalized;
  }

  private validateCatalogLimit(query: unknown): number {
    if (query === undefined || query === null) return CATALOG_DEFAULT_LIMIT;
    if (typeof query !== 'object' || Array.isArray(query)) throw new BadRequestException('Query must be an object.');
    const raw = (query as { limit?: unknown }).limit;
    if (raw === undefined) return CATALOG_DEFAULT_LIMIT;
    const limit = typeof raw === 'string' && /^\d+$/u.test(raw) ? Number(raw) : Number.NaN;
    if (!Number.isInteger(limit) || limit < 1 || limit > CATALOG_MAX_LIMIT) {
      throw new BadRequestException(`limit must be an integer between 1 and ${CATALOG_MAX_LIMIT}.`);
    }
    return limit;
  }

  async resumeSession(userId: string, accessToken: string, sessionId: string): Promise<ConversationSession> {
    const session = await this.repository.findSession(accessToken, sessionId, userId);
    if (!session) throw new NotFoundException('Conversation session was not found.');
    // ISR-01 (0247): a deleted conversation is not found from the command's commit (the erasure follows); the same 404.
    if (this.cognition && (await this.cognition.isDeleted(userId, 'SESSION', session.id))) throw new NotFoundException('Conversation session was not found.');
    this.correlation.bindCanonical(session.id);
    return session;
  }

  /**
   * PROD-SEC-02: the whole request runs inside ONE foreground work scope - one bounded work deadline, and the
   * database work lease of the exchange it advances, returned however the request ends. The admission bound
   * itself lives in `create_user_conversation_turn` (migration 0131); a refused NEW admission commits nothing
   * and answers the typed 429 below, before any orchestration, provider or semantic work.
   * CTKL-01 (D-CTKL-05): `timeZone` is the phone's validated IANA zone (the controller's header), or undefined; it only
   * sets the clock of the turn's grounded reading context.
   */
  async createTurn(userId: string, accessToken: string, sessionId: string, body: unknown, timeZone?: string): Promise<OrchestratedTurnResult> {
    const input = this.validateTurnInput(body);
    const gate: ForegroundTurnWorkGate = {
      begin: (workSessionId, userTurnId) => this.turnWork.begin(workSessionId, userId, userTurnId),
      end: (userTurnId, leaseId) => this.turnWork.end(userId, userTurnId, leaseId),
    };
    // AI-COST-01: every provider attempt of this request (reply and semantic establishment) is charged to the
    // authenticated reader; the session and user turn come from the canonical correlation bound below.
    return runWithAiUsageAttribution({ userId }, () =>
      runForegroundTurnWork(gate, foregroundTurnWorkDeadlineMs(), () => this.admitAndRunTurn(userId, accessToken, sessionId, input, timeZone)));
  }

  /**
   * S8B-03 (CP1, §4.4) — run ONE user turn the database already committed (a Voice Note's, from
   * `server_commit_voice_note_turn_v1`) through the same path as a typed turn: one foreground work scope, the
   * owner's attribution, the UNCHANGED Orchestrator and the semantic establishment. Nothing is admitted here; a
   * replay of a committed turn returns its stored reply. Ownership is the caller token's (row-level security).
   */
  async runCommittedTurn(userId: string, accessToken: string, sessionId: string, turnId: string, options: { readonly liveReply?: LiveReplySink; readonly timeZone?: string } = {}): Promise<OrchestratedTurnResult> {
    const gate: ForegroundTurnWorkGate = {
      begin: (workSessionId, userTurnId) => this.turnWork.begin(workSessionId, userId, userTurnId),
      end: (userTurnId, leaseId) => this.turnWork.end(userId, userTurnId, leaseId),
    };
    return runWithAiUsageAttribution({ userId }, () => runForegroundTurnWork(gate, foregroundTurnWorkDeadlineMs(), async () => {
      const turn = await this.repository.findTurn(accessToken, sessionId, userId, turnId);
      if (!turn || turn.role !== 'USER') throw new NotFoundException('Conversation turn was not found.');
      this.correlation.bindCanonical(turn.session_id, turn.id);
      // S8B-04 (CP1): this runner is the Voice Note's only path, so its reply carries the speech channel (TM-01). CP2: with
      // an automatic voice reply, the reply is released into it while it is generated.
      return this.establishSemanticChain(userId, await this.orchestrator.orchestrate(accessToken, userId, turn, { modality: 'VOICE_NOTE', liveReply: options.liveReply, ...(options.timeZone === undefined ? {} : { timeZone: options.timeZone }) }));
    }));
  }

  private async admitAndRunTurn(userId: string, accessToken: string, sessionId: string, input: { content: string; idempotencyKey?: string }, timeZone?: string): Promise<OrchestratedTurnResult> {
    // CTKL-01 (D-CTKL-05): the phone's zone, when it sent one, reaches the Orchestrator only as the clock of the grounded
    // reading context; without it every call is exactly the one before (no options argument at all).
    const options: [] | [OrchestrateOptions] = timeZone === undefined ? [] : [{ timeZone }];
    const session = await this.resumeSession(userId, accessToken, sessionId);
    // Idempotent replay is resolved first: a turn that was already admitted
    // durably under this key is returned regardless of the session's later
    // lifecycle state — replay recovers existing history, it is not a new
    // turn admission.
    if (input.idempotencyKey) {
      const existing = await this.repository.findTurnByIdempotencyKey(accessToken, sessionId, userId, input.idempotencyKey);
      if (existing){this.correlation.bindCanonical(existing.session_id,existing.id);return this.establishSemanticChain(userId, await this.orchestrator.orchestrate(accessToken, userId, existing, ...options));}
    }
    // Only NEW turn creation requires an ACTIVE/TEXT parent. The database
    // definer command (migration 0030) is authoritative for this admission;
    // this pre-check mirrors that predicate exactly — it adds no weaker or
    // different rule — so an inadmissible parent session maps to a stable 409
    // instead of a raw data-api failure.
    if (session.status !== 'ACTIVE' || session.channel !== 'TEXT') {
      throw new ConflictException('Conversation session does not accept new turns.');
    }
    // Only the durable admission is guarded here: the unique-violation race
    // path stays exactly as it was, and a later generation or semantic failure
    // is never mistaken for a duplicate-key race.
    let turn: ConversationTurn;
    try {
      turn = await this.repository.createTurn(accessToken, {
        id: randomUUID(), sessionId, userId, content: input.content, idempotencyKey: input.idempotencyKey,
      });
    } catch (error) {
      if (isTurnAdmissionLimited(error)) throw new HttpException({ code: TURN_ADMISSION_LIMITED }, HttpStatus.TOO_MANY_REQUESTS);
      if (input.idempotencyKey && error instanceof DataApiError && error.status === 409) {
        const winner = await this.repository.findTurnByIdempotencyKey(accessToken, sessionId, userId, input.idempotencyKey);
        if (winner){this.correlation.bindCanonical(winner.session_id,winner.id);return this.establishSemanticChain(userId, await this.orchestrator.orchestrate(accessToken, userId, winner, ...options));}
      }
      throw error;
    }
    this.correlation.bindCanonical(turn.session_id,turn.id);
    return this.establishSemanticChain(userId, await this.orchestrator.orchestrate(accessToken, userId, turn, ...options));
  }

  /**
   * Phase 2. A completed exchange - new or idempotently replayed - re-enters
   * the FINAL semantic establishment, so a turn that finalized durably but
   * never established its Session time / semantics / Live Focus recovers on
   * replay, and an exchange that already has its canonical batches returns
   * the stored delivery with zero provider calls. Anything that is not a
   * completed USER + ASSISTANT pair passes through untouched.
   */
  private establishSemanticChain(userId: string, result: OrchestratedTurnResult): Promise<OrchestratedTurnResult> {
    return this.semantic.establish(userId, result);
  }

  /**
   * R3 WP3 (`QAN-BL-CONV-01`): stop the reply to one of the caller's messages, named by the key it was sent under (the phone may
   * not know its id yet). The answer is the exchange as it then stands. 404 `NOT_ADMITTED`: the message has not arrived, so
   * there is nothing to stop yet. 409: a spoken message, whose reply is heard and is stopped where it is played.
   */
  async stopReply(userId: string, accessToken: string, sessionId: string, body: unknown): Promise<OrchestratedTurnResult> {
    const key = typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as { idempotencyKey?: unknown }).idempotencyKey : undefined;
    if (typeof key !== 'string' || key.length < 1 || key.length > 255) throw new BadRequestException('idempotencyKey must be a string of 1-255 characters.');
    // What is said in a call is answered, and stopped, by the call (0190: its turns carry this key).
    if (key.startsWith('live-call:')) throw new ConflictException('A call answers its own turns.');
    await this.resumeSession(userId, accessToken, sessionId);
    const turn = await this.repository.findTurnByIdempotencyKey(accessToken, sessionId, userId, key);
    if (!turn) throw new NotFoundException({ code: 'NOT_ADMITTED' });
    this.correlation.bindCanonical(turn.session_id, turn.id);
    if (this.voiceNotes && (await this.voiceNotes.sessionVoiceTurns(userId, sessionId, [turn.id])).length > 0) {
      throw new ConflictException('A spoken message has a spoken reply.');
    }
    return runWithAiUsageAttribution({ userId }, async () => this.establishSemanticChain(userId, await this.orchestrator.stop(accessToken, userId, turn)));
  }

  /**
   * W1A-01 (E2E-B-04) — the authoritative conversation-so-far of one owned Session.
   *
   * A pure read: it admits nothing, claims nothing, recovers nothing and never reaches the
   * orchestrator, so reading history can never create, regenerate or terminalize a turn. Ownership
   * is the same `resumeSession` check every Session route uses (404 when not the caller's), and
   * every row is read with the caller's token under row-level security.
   *
   * Pagination walks backwards over committed USER turns with an exclusive `before` cursor (a user
   * turn id the caller already holds), so the newest page loads first and older pages load on
   * demand. The page itself is returned oldest to newest.
   */
  async listTurns(userId: string, accessToken: string, sessionId: string, query: unknown): Promise<ConversationHistoryPage> {
    const { limit, before } = this.validateHistoryQuery(query);
    await this.resumeSession(userId, accessToken, sessionId);
    let cursor: { createdAt: string; id: string } | undefined;
    if (before !== undefined) {
      const anchor = await this.repository.findTurn(accessToken, sessionId, userId, before);
      if (!anchor || anchor.role !== 'USER') throw new BadRequestException('before must name a user turn of this session.');
      cursor = { createdAt: anchor.created_at, id: anchor.id };
    }
    const newestFirst = await this.repository.findUserTurnsPage(accessToken, sessionId, userId, limit + 1, cursor);
    const hasOlder = newestFirst.length > limit;
    const users = newestFirst.slice(0, limit).reverse();
    const assistants = await this.repository.findCompletedAssistantsForSources(
      accessToken, sessionId, userId, users.map((turn) => turn.id),
    );
    const replyBySource = new Map(assistants.map((turn) => [turn.source_turn_id, turn]));
    // S8B-03: which of these turns came from a Voice Note, and whether its recording can still be played (no key, no band).
    const voiceRows = this.voiceNotes && users.length > 0 ? await this.voiceNotes.sessionVoiceTurns(userId, sessionId, users.map((turn) => turn.id)) : [];
    const voiceByTurn = new Map(voiceRows.map((row) => [row.turn_id, row]));
    // RECOVERY-01 Task 11 (0234): the reply audio of each voice-note turn, kept with its note (WhatsApp-like history).
    const voiceTurnIds = voiceRows.map((row) => row.turn_id);
    const replyAudioRows = this.voiceNotes && voiceTurnIds.length > 0 ? await this.voiceNotes.sessionVoiceReplies(userId, sessionId, voiceTurnIds) : [];
    const replyAudioByTurn = new Map(replyAudioRows.map((row) => [row.turn_id, row]));
    // S8B-05 CP2 (CA-05-02): a live call reply's delivery state rides beside it, additively.
    const deliveryRows = this.voiceNotes && assistants.length > 0
      ? await this.voiceNotes.callReplyDelivery(userId, sessionId, assistants.map((turn) => turn.id)) : [];
    const deliveryByReply = new Map(deliveryRows.map((row) => [row.turn_id, row.delivery_state]));
    // S8B-06 CP3 R3 (0193): the finished calls whose end falls in this page's window, from the server's durable record.
    const callRows = this.voiceNotes
      ? await this.voiceNotes.sessionFinishedCalls(userId, sessionId, hasOlder ? users[0].created_at : null, cursor?.createdAt ?? null) : [];
    const calls = callRows.map((row): ConversationHistoryFinishedCall => ({
      callId: row.call_id,
      startedAt: new Date(row.started_at).toISOString(),
      endedAt: new Date(row.ended_at).toISOString(),
      endReason: row.end_reason,
      atMaxLength: row.at_max_length === true,
      // S8B-07 CP1-B (0196 G): the recording's availability, fail-closed: anything the read does not state is UNAVAILABLE
      // with no deadline and no reason.
      ...((): Pick<ConversationHistoryFinishedCall, 'recordingStatus' | 'availableUntil' | 'unavailableReason'> => {
        const status = row.recording_status === 'PREPARING' || row.recording_status === 'AVAILABLE' ? row.recording_status : 'UNAVAILABLE';
        const until = status === 'AVAILABLE' && row.available_until !== null ? new Date(row.available_until) : null;
        if (status === 'AVAILABLE' && (until === null || Number.isNaN(until.getTime()))) {
          return { recordingStatus: 'UNAVAILABLE', availableUntil: null, unavailableReason: null };
        }
        const reason = status === 'UNAVAILABLE' && (row.unavailable_reason === 'EXPIRED' || row.unavailable_reason === 'DELETED')
          ? row.unavailable_reason : null;
        return { recordingStatus: status, availableUntil: until === null ? null : until.toISOString(), unavailableReason: reason };
      })(),
    })).reverse();
    // RECOVERY-01 Task 9: what a reply prepared rides beside a completed reply. Its ACTION only when the reply was delivered
    // completely (an interrupted or withheld call reply never offers what its unheard end prepared; 0233 refuses to open it
    // too); a standing-preference change it made is always shown (v1.1), because it was applied and the person must see it.
    const shown = users.filter((turn) => replyBySource.has(turn.id)).map((turn) => turn.id);
    const intentsBySource = this.replyIntents ? await this.replyIntents.list(accessToken, shown) : new Map();
    const exchanges = users.map((userTurn): ConversationHistoryExchange => {
      const reply = replyBySource.get(userTurn.id);
      const listed: ReplyIntentsView | undefined = intentsBySource.get(userTurn.id);
      const heard = reply !== undefined && (deliveryByReply.get(reply.id) ?? 'COMPLETE') === 'COMPLETE';
      const intents = listed === undefined ? undefined : heard ? listed
        : listed.preferences.length > 0 ? { action: null, preferences: listed.preferences } : undefined;
      const voice = voiceByTurn.get(userTurn.id);
      const replyAudio = replyAudioByTurn.get(userTurn.id);
      return {
        userTurn: { id: userTurn.id, content: userTurn.content, idempotencyKey: userTurn.idempotency_key, createdAt: userTurn.created_at },
        ...(voice ? { voiceNote: {
          recordingId: voice.recording_id,
          available: voice.available === true,
          // RECOVERY-01 Task 11 (0234): a permanent note has no deadline (the read gives 'infinity'): null, never a date.
          availableUntil: finiteIso(voice.available_until),
          durationMs: voice.duration_ms === null ? null : Number(voice.duration_ms),
        } } : {}),
        ...(voice && replyAudio ? { voiceReply: {
          replyId: replyAudio.reply_id,
          durationMs: replyAudio.audio_ms === null ? null : Number(replyAudio.audio_ms),
          playable: replyAudio.playable === true,
        } } : {}),
        // A reply exists only as a COMPLETED assistant turn, and FAILED is the committed turn's own
        // terminal state. Anything else is still outstanding — never reported as failed or answered.
        replyState: reply ? 'COMPLETED' : userTurn.status === 'FAILED' ? 'FAILED' : 'PENDING',
        assistantTurn: reply ? { id: reply.id, content: reply.content, createdAt: reply.created_at } : null,
        ...(reply && deliveryByReply.has(reply.id) ? { deliveryState: deliveryByReply.get(reply.id)! } : {}),
        ...(intents ? { replyIntents: intents } : {}),
      };
    });
    // ISR-01 Stage 6B (0309): what ANDEEL began with in this page's window (the calls' own window), so each is on exactly one page.
    const openings = (await this.repository.findOpenings(accessToken, sessionId, userId, hasOlder ? users[0].created_at : null, cursor?.createdAt ?? null))
      .map((turn) => ({ turnId: turn.id, content: turn.content, createdAt: turn.created_at }));
    return { exchanges, hasOlder, ...(calls.length > 0 ? { calls } : {}), ...(openings.length > 0 ? { openings } : {}) };
  }

  private validateHistoryQuery(query: unknown): { limit: number; before?: string } {
    const value = (query && typeof query === 'object' ? query : {}) as Record<string, unknown>;
    const allowed = new Set(['limit', 'before']);
    if (Object.keys(value).some((key) => !allowed.has(key))) {
      throw new BadRequestException('Request contains unsupported query parameters.');
    }
    let limit = HISTORY_DEFAULT_LIMIT;
    if (value.limit !== undefined) {
      if (typeof value.limit !== 'string' || !/^[1-9][0-9]{0,2}$/u.test(value.limit) || Number(value.limit) > HISTORY_MAX_LIMIT) {
        throw new BadRequestException(`limit must be an integer between 1 and ${HISTORY_MAX_LIMIT}.`);
      }
      limit = Number(value.limit);
    }
    if (value.before !== undefined && (typeof value.before !== 'string' || !UUID_PATTERN.test(value.before))) {
      throw new BadRequestException('before must be a turn id.');
    }
    return { limit, ...(typeof value.before === 'string' ? { before: value.before } : {}) };
  }

  private validateTurnInput(body: unknown): { content: string; idempotencyKey?: string } {
    if (!body || typeof body !== 'object') throw new BadRequestException('Request body is required.');
    const value = body as Record<string, unknown>;
    if (typeof value.content !== 'string' || value.content.trim().length === 0 || value.content.length > 20000) {
      throw new BadRequestException('content must contain between 1 and 20000 characters.');
    }
    if (value.idempotencyKey !== undefined &&
      (typeof value.idempotencyKey !== 'string' || value.idempotencyKey.length < 1 || value.idempotencyKey.length > 128)) {
      throw new BadRequestException('idempotencyKey must contain between 1 and 128 characters.');
    }
    const allowed = new Set(['content', 'idempotencyKey']);
    if (Object.keys(value).some((key) => !allowed.has(key))) {
      throw new BadRequestException('Request contains unsupported fields.');
    }
    return { content: value.content, ...(typeof value.idempotencyKey === 'string' ? { idempotencyKey: value.idempotencyKey } : {}) };
  }
}

/** A database instant as ISO text; null for none and for 'infinity' (a voice note with no automatic expiry). */
function finiteIso(value: string | null): string | null {
  if (value === null) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}
