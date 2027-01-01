import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  ConversationExchange, ConversationSession, ConversationSessionCatalogEntry, ConversationSessionTitle,
  ConversationThreadAlias, ConversationOpenMatter, ConversationReadingWord, ConversationThreadKnowledge, ConversationTurn,
} from './conversation.types';
import { isOpening } from './conversation.types';
import { DataApiError, readDataApiUpstreamIdentity, SupabaseDataApiService } from './supabase-data-api.service';
import { SupabaseServiceRoleApiService } from './supabase-service-role-api.service';
import { CorrelationService } from '../observability/correlation.service';
import { AiKnowledgeChangedError } from '../ai-usage/ai-provider-call-accounting';
import { currentKnowledgeEpoch, markKnowledgeChanged } from '../ai-usage/ai-usage-attribution';
import { readWithheldWords, shownTurn } from '../cognition/withheld-words';
import { forgettingAsked } from '../unified/forgetting-asked';
import type { RuntimeRoutePair } from '../intelligence-runtime/fast-deep-routing-contract';
import { MEMORY_CONTROL_OUTCOMES, type MemoryControlOutcome, type MemoryControlPlan } from '../memory/memory-control.types';
import {
  INTERACTION_PREFERENCE_OUTCOMES, type InteractionPreferenceCommandPlan, type InteractionPreferenceOutcome,
} from '../interaction-preferences/interaction-preferences.types';

const SESSION_FIELDS = 'id,status,channel,created_at,updated_at,last_activity_at,closed_at';
/** REPLAY-DIST-01 M-3 (0208): a rename that gave way to the person's own commits (lock_not_available), and its bound. */
const THREAD_ALIAS_GAVE_WAY = '55P03';
const THREAD_ALIAS_ATTEMPTS = 3;
const THREAD_ALIAS_RETRY_DELAY_MS = 50;
const TURN_FIELDS ='id,session_id,role,status,content,processing_path,routing_reason,source_turn_id,idempotency_key,created_at,updated_at,completed_at';


@Injectable()
export class ConversationRepository {
  constructor(
    private readonly dataApi: SupabaseDataApiService,
    private readonly serviceApi: SupabaseServiceRoleApiService,
    private readonly correlation:CorrelationService,
  ) {}

  // Session creation runs through the narrow authenticated definer command
  // (migration 0030), never a direct table write. The caller supplies only the
  // server-generated session UUID; owner identity is derived from auth.uid()
  // and status, channel, timestamps, and closed_at are forced server-side to
  // the canonical ACTIVE/TEXT creation shape.
  async createSession(accessToken: string, id: string): Promise<ConversationSession> {
    const rows = await this.dataApi.request<ConversationSession[]>(accessToken, 'rpc/create_conversation_session_v1', {
      method: 'POST',
      body: JSON.stringify({ p_id: id }),
    });
    return rows[0];
  }

  // COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20; migration 0197): the IDEMPOTENT creation. The
  // same caller and the same client request identity answer the EARLIER Session, never a second one. The body carries
  // the minted id and the request identity and nothing else; owner, status, channel and timestamps stay server-derived.
  async createSessionForRequest(accessToken: string, id: string, clientRequestId: string): Promise<ConversationSession> {
    const rows = await this.dataApi.request<ConversationSession[]>(accessToken, 'rpc/create_conversation_session_v2', {
      method: 'POST',
      body: JSON.stringify({ p_id: id, p_client_request_id: clientRequestId }),
    });
    return rows[0];
  }

  // Slice B: the caller's own catalog, newest activity first; R3 WP3: a page of it (0327). Owner scope is auth.uid() inside the definer.
  async listSessions(accessToken: string, limit: number, before: { at: string; id: string } | null = null): Promise<ConversationSessionCatalogEntry[]> {
    return this.dataApi.request<ConversationSessionCatalogEntry[]>(accessToken, 'rpc/list_conversation_sessions_v2', {
      method: 'POST',
      body: JSON.stringify({ p_limit: limit, p_before_at: before?.at ?? null, p_before_id: before?.id ?? null }),
    });
  }

  // Slice B: append a manual title to an owned Session (0197). Another person's Session is refused by the database
  // (42501), which the service answers as not found; the ledger is append-only.
  async setSessionTitle(accessToken: string, sessionId: string, title: string): Promise<ConversationSessionTitle> {
    const rows = await this.dataApi.request<ConversationSessionTitle[]>(accessToken, 'rpc/set_conversation_session_title_v1', {
      method: 'POST',
      body: JSON.stringify({ p_session_id: sessionId, p_title: title }),
    });
    return rows[0];
  }

  /**
   * Slice A: append the caller's alias for one owned Thread (0198 definer; 42501 for a Thread the caller does not own).
   * S8B-07 CP2-B REPLAY-DIST-01 M-3 (0208): the rename waits at most 500 ms for the person's own conversation commits and
   * then gives way (55P03) rather than hold them up. An attempt that gave way wrote nothing, so it is retried a bounded
   * number of times, briefly; a rename that still cannot run fails as before.
   */
  // CTKL-01 E-C (migration 0213): what the caller knows about one of their topics, one read, one page of its Readings.
  // The database derives the caller and refuses a topic they do not own (42501 -> 403) or a page out of bounds (22023 -> 400).
  // D-CTKL-14 (migration 0219): v2, the one read path (v1 is retired from every role) - the page by offset or by the
  // formation keyset cursor (`after`), never both; the answer carries `next_after`.
  readThreadKnowledge(accessToken: string, threadId: string, limit: number, page: { offset: number | null; after: string | null }): Promise<ConversationThreadKnowledge[]> {
    return this.dataApi.request<ConversationThreadKnowledge[]>(accessToken, 'rpc/get_my_thread_knowledge_v2', {
      method: 'POST', body: JSON.stringify({ p_thread_id: threadId, p_limit: limit, p_offset: page.offset, p_after: page.after }),
    });
  }

  // R3 WP2 (AM-07): WP4-A's two readers (0326; 0328 reads one Reading's own knowledge). The database derives the caller.
  readReadingWords(accessToken: string, sessionId: string, tc: number, readingId: string): Promise<ConversationReadingWord[]> {
    return this.dataApi.request<ConversationReadingWord[]>(accessToken, 'rpc/get_my_reading_words_v1', {
      method: 'POST', body: JSON.stringify({ p_session_id: sessionId, p_tc: tc, p_reading_id: readingId }),
    });
  }

  readOpenMatters(accessToken: string): Promise<ConversationOpenMatter[]> {
    return this.dataApi.request<ConversationOpenMatter[]>(accessToken, 'rpc/get_my_open_matters_v1', { method: 'POST', body: '{}' });
  }

  async setThreadAlias(accessToken: string, threadId: string, alias: string): Promise<ConversationThreadAlias> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        const rows = await this.dataApi.request<ConversationThreadAlias[]>(accessToken, 'rpc/set_conversation_thread_alias_v1', {
          method: 'POST',
          body: JSON.stringify({ p_thread_id: threadId, p_alias: alias }),
        });
        return rows[0];
      } catch (error) {
        const gaveWay = error instanceof DataApiError && readDataApiUpstreamIdentity(error).databaseCode === THREAD_ALIAS_GAVE_WAY;
        if (!gaveWay || attempt >= THREAD_ALIAS_ATTEMPTS) throw error;
        await new Promise((resolve) => setTimeout(resolve, THREAD_ALIAS_RETRY_DELAY_MS * attempt));
      }
    }
  }

  async findSession(accessToken: string, id: string, userId: string): Promise<ConversationSession | undefined> {
    const query = new URLSearchParams({ select: SESSION_FIELDS, id: `eq.${id}`, user_id: `eq.${userId}`, limit: '1' });
    const rows = await this.dataApi.request<ConversationSession[]>(accessToken, `conversation_sessions?${query}`);
    return rows[0];
  }

  // User-authored turn creation runs through the narrow authenticated definer
  // command. The caller supplies only id/session/content/idempotency key; role,
  // status, user identity, and every server-owned column are forced server-side
  // (identity from auth.uid()). The unique-idempotency 409 path is preserved.
  async createTurn(accessToken: string, input: { id: string; sessionId: string; userId: string; content: string; idempotencyKey?: string }): Promise<ConversationTurn> {
    const rows = await this.dataApi.request<ConversationTurn[]>(accessToken, 'rpc/create_user_conversation_turn', {
      method: 'POST',
      body: JSON.stringify({
        p_id: input.id, p_session_id: input.sessionId, p_content: input.content,
        p_idempotency_key: input.idempotencyKey ?? null,
      }),
    });
    return rows[0];
  }

  async findTurnByIdempotencyKey(accessToken: string, sessionId: string, userId: string, key: string): Promise<ConversationTurn | undefined> {
    const query = new URLSearchParams({
      select: TURN_FIELDS, session_id: `eq.${sessionId}`, user_id: `eq.${userId}`,
      idempotency_key: `eq.${key}`, limit: '1',
    });
    const rows = await this.dataApi.request<ConversationTurn[]>(accessToken, `conversation_turns?${query}`);
    return rows[0];
  }

  async findTurn(accessToken: string, sessionId: string, userId: string, turnId: string): Promise<ConversationTurn | undefined> {
    const query = new URLSearchParams({ select: TURN_FIELDS, id: `eq.${turnId}`, session_id: `eq.${sessionId}`, user_id: `eq.${userId}`, limit: '1' });
    return (await this.dataApi.request<ConversationTurn[]>(accessToken, `conversation_turns?${query}`))[0];
  }

  async findAssistantForSource(accessToken: string, sessionId: string, userId: string, sourceTurnId: string): Promise<ConversationTurn | undefined> {
    const query = new URLSearchParams({ select: TURN_FIELDS, session_id: `eq.${sessionId}`, user_id: `eq.${userId}`, source_turn_id: `eq.${sourceTurnId}`, role: 'eq.ASSISTANT', limit: '1' });
    return (await this.dataApi.request<ConversationTurn[]>(accessToken, `conversation_turns?${query}`))[0];
  }

  async findRecentAuthoritativeExchanges(
    accessToken: string,
    sessionId: string,
    userId: string,
    sourceTurnId: string,
    limit: number,
  ): Promise<ConversationExchange[]> {
    // Two owner-scoped reads side by side, joined here by the answered turn: no id list in a URL and no serial round trip.
    const page = (role: 'USER' | 'ASSISTANT', other: Record<string, string>) => this.dataApi.request<ConversationTurn[]>(accessToken, `conversation_turns?${new URLSearchParams({
      select: TURN_FIELDS, session_id: `eq.${sessionId}`, user_id: `eq.${userId}`, ...other,
      status: 'eq.COMPLETED', role: `eq.${role}`, order: 'created_at.desc,id.desc', limit: String(limit),
    })}`);
    // Every completed message of ANDEEL, those it began among them: one that answered the message in hand has no pair in the other page.
    // ISR-01 Stage 5 (0297): what the person had forgotten is withheld from the history a model is given; beside the pages, no added wait.
    const [assistants, users, withheld] = await Promise.all([page('ASSISTANT', {}), page('USER', { id: `neq.${sourceTurnId}` }),
      readWithheldWords((name, body) => this.serviceApi.rpc(name, body), userId, sessionId)]);
    const usersById = new Map(users.map((turn) => [turn.id, turn]));

    const exchanges = assistants.flatMap((assistantTurn) => {
      const userTurn = assistantTurn.source_turn_id ? usersById.get(assistantTurn.source_turn_id) : undefined;
      return userTurn ? [{ userTurn: shownTurn(userTurn, withheld), assistantTurn: shownTurn(assistantTurn, withheld) }] : [];
    });
    // ISR-01 (0309): what ANDEEL began with follows its last reply before it, oldest first. With none before it, `<now>` tells its words.
    for (const opening of assistants.filter(isOpening).reverse()) {
      const at = exchanges.findIndex(({ assistantTurn }) => assistantTurn.created_at < opening.created_at);
      if (at < 0) continue;
      const { assistantTurn } = exchanges[at];
      exchanges[at] = { ...exchanges[at], assistantTurn: { ...assistantTurn, content: `${assistantTurn.content}\n\n${shownTurn(opening, withheld).content}` } };
    }
    return exchanges;
  }

  /**
   * R3 WP4-B (0329): the exchanges of a conversation from before its newest `page` that share words with a message, oldest first. Read
   * with the person's own token; what they had forgotten is withheld. Looking back is an addition: without it the reply has its page.
   */
  async findExchangesSharing(accessToken: string, sessionId: string, page: number, terms: readonly string[]): Promise<{ readonly user: string; readonly reply: string }[]> {
    if (terms.length === 0) return [];
    try {
      const rows = await this.dataApi.request<{ user_content: string; reply_content: string }[]>(accessToken, 'rpc/conversation_exchanges_sharing_v1',
        { method: 'POST', body: JSON.stringify({ p_session_id: sessionId, p_page: page, p_terms: terms }) });
      return Array.isArray(rows) ? rows.map((row) => ({ user: row.user_content, reply: row.reply_content })) : [];
    } catch {
      return [];
    }
  }

  /** ISR-01 (0309): what ANDEEL began with in one page's window, oldest first (the person's own view, under their token). */
  async findOpenings(accessToken: string, sessionId: string, userId: string, from: string | null, before: string | null): Promise<ConversationTurn[]> {
    const query = new URLSearchParams({
      select: TURN_FIELDS, session_id: `eq.${sessionId}`, user_id: `eq.${userId}`, role: 'eq.ASSISTANT', status: 'eq.COMPLETED', source_turn_id: 'is.null',
      order: 'created_at.asc,id.asc', limit: '1000',
    });
    if (from !== null) query.append('created_at', `gte.${from}`);
    if (before !== null) query.append('created_at', `lt.${before}`);
    return (await this.dataApi.request<ConversationTurn[]>(accessToken, `conversation_turns?${query}`)).filter(isOpening);
  }

  /**
   * W1A-01 (E2E-B-04): one page of the Session's committed USER turns, newest first, read with the
   * CALLER's token so row-level security (`conversation_turns_select_own`) and the explicit owner
   * filter both apply. `before` is the exclusive `(created_at, id)` cursor of the oldest turn the
   * caller already holds; the order matches the existing `(session_id, created_at, id)` index.
   * CANCELLED and the unused lifecycle states are not part of the conversation-so-far.
   */
  async findUserTurnsPage(
    accessToken: string,
    sessionId: string,
    userId: string,
    limit: number,
    before?: { createdAt: string; id: string },
  ): Promise<ConversationTurn[]> {
    const query = new URLSearchParams({
      select: TURN_FIELDS,
      session_id: `eq.${sessionId}`,
      user_id: `eq.${userId}`,
      role: 'eq.USER',
      status: 'in.(RECEIVED,GENERATING,COMPLETED,FAILED)',
      order: 'created_at.desc,id.desc',
      limit: String(limit),
    });
    if (before) {
      query.set('or', `(created_at.lt."${before.createdAt}",and(created_at.eq."${before.createdAt}",id.lt.${before.id}))`);
    }
    return this.dataApi.request<ConversationTurn[]>(accessToken, `conversation_turns?${query}`);
  }

  /** W1A-01: the COMPLETED ANDEEL replies of the given source USER turns, under the same scope. */
  async findCompletedAssistantsForSources(
    accessToken: string,
    sessionId: string,
    userId: string,
    sourceTurnIds: readonly string[],
  ): Promise<ConversationTurn[]> {
    if (sourceTurnIds.length === 0) return [];
    const query = new URLSearchParams({
      select: TURN_FIELDS,
      session_id: `eq.${sessionId}`,
      user_id: `eq.${userId}`,
      role: 'eq.ASSISTANT',
      status: 'eq.COMPLETED',
      source_turn_id: `in.(${sourceTurnIds.join(',')})`,
    });
    return this.dataApi.request<ConversationTurn[]>(accessToken, `conversation_turns?${query}`);
  }

  // Claim / finalize / fail are server authority. They run through the explicit
  // service-role channel — never a caller-supplied user token — and each definer
  // command still validates session/source ownership, role, and state.
  // QIR-002: the claim boundary accepts only a legal CURRENT (v2) route pair.
  // The retired reasons are unrepresentable here at compile time, and migration
  // 0062 enforces the same rule as the server-authoritative claim gate.
  async claimTurn(sessionId: string, userId: string, turnId: string, selection: RuntimeRoutePair): Promise<ConversationTurn | undefined> {
    const rows = await this.serviceApi.rpc<ConversationTurn[]>('claim_conversation_turn', {
      p_session_id: sessionId, p_user_id: userId, p_source_turn_id: turnId,
      p_processing_path: selection.path, p_routing_reason: selection.reason,
    });
    return rows[0];
  }

  // QIR-006: finalization runs through the versioned migration-0063 authority.
  // When the sanitized QuestionContext actually survived final provider-request
  // assembly, the SELECTED reservation identity travels here and is marked
  // BOUND atomically with assistant insertion + user completion + outbox
  // publication. Without it, no reservation can be BOUND, and the one
  // database-owned terminal mechanism retires any reservation still SELECTED
  // for the turn inside the same transaction.
  async finalizeTurn(input: { sessionId: string; userId: string; sourceTurnId: string; assistantTurnId: string; content: string; safetyDisposition:'ALLOW'|'GUIDED'|'BLOCK'; questionBindingId?: string;
    /** The reply is a model's (0317): it is not saved when what it rests on was withdrawn, deleted or forgotten since it was read. */
    generated?: true }): Promise<{ userTurn: ConversationTurn; assistantTurn: ConversationTurn } | undefined> {
    const rows = await this.serviceApi.rpc<Array<{ user_turn: ConversationTurn; assistant_turn: ConversationTurn; changed_epoch?: number | string | null }>>(input.generated ? 'finalize_conversation_turn_v3' : 'finalize_conversation_turn_v2', {
      p_session_id: input.sessionId, p_user_id: input.userId, p_source_turn_id: input.sourceTurnId, p_assistant_turn_id: input.assistantTurnId, p_content: input.content, p_safety_disposition: input.safetyDisposition, p_question_binding_id: input.questionBindingId ?? null, ...this.eventMetadata(),
      ...(input.generated ? { p_knowledge_epoch: currentKnowledgeEpoch() } : {}),
    });
    if (rows[0]?.changed_epoch != null) {
      markKnowledgeChanged(Number(rows[0].changed_epoch));
      throw new AiKnowledgeChangedError();
    }
    return rows[0] ? { userTurn: rows[0].user_turn, assistantTurn: rows[0].assistant_turn } : undefined;
  }

  // CTKL-01 Step B (§12 / D-CTKL-11; migration 0213): the Readings this turn's reply received, recorded for the OPEN turn
  // before it completes, so the turn's own background association may develop them as this Session's event. Retrieval
  // forms nothing: the record is read only once the turn COMPLETED, and only by the Session's own intelligence. The
  // definer derives the person and the Session from the turn itself; false means the turn was no longer open and nothing
  // was written.
  async recordReadingSupply(input: { sourceTurnId: string; hypothesisIds: readonly string[] }): Promise<boolean> {
    const value = await this.serviceApi.rpc<boolean>('record_turn_reading_supply_v2', { p_source_turn_id: input.sourceTurnId, p_hypothesis_ids: [...input.hypothesisIds] });
    return value === true;
  }

  // ISR-01 Stage 5 (0293): the Memories the same reply received, under the same law; only this turn's background reads them.
  async recordMemorySupply(input: { sourceTurnId: string; memoryIds: readonly string[] }): Promise<boolean> {
    return (await this.serviceApi.rpc<boolean>('record_turn_memory_supply_v1', { p_source_turn_id: input.sourceTurnId, p_memory_ids: [...input.memoryIds] })) === true;
  }

  // 0317: the request of this turn's reply held nothing stored of the person. The database adds what only it can tell (whether an earlier
  // reply in the conversation may repeat something) and writes nothing when it is not so.
  async recordGivenNothing(userId: string, sourceTurnId: string): Promise<boolean> {
    return (await this.serviceApi.rpc<boolean>('server_record_turn_given_nothing_v1', { p_user_id: userId, p_turn_id: sourceTurnId })) === true;
  }

  // S8B-04 (CP2, Fast Voice Path, D-S2): a voice-note reply whose whole failed the incremental output guard (or the
  // provider) AFTER a part of it was let through and may have been heard. The definer locks this GENERATING turn, stores
  // that part as the reply, records its delivery as WITHHELD_TAIL with the reason, and completes the turn WITHOUT a
  // ConversationTurnCompleted event: no Memory, intelligence or later turn treats an incomplete reply as complete. A turn
  // that is no longer GENERATING writes nothing.
  async finalizeVoiceNoteWithheldTail(input: { sessionId: string; userId: string; sourceTurnId: string; assistantTurnId: string; content: string; safetyDisposition: 'ALLOW' | 'GUIDED'; reason: string }): Promise<{ userTurn: ConversationTurn; assistantTurn: ConversationTurn } | undefined> {
    const { p_correlation_id, p_orchestration_id } = this.eventMetadata();
    const rows = await this.serviceApi.rpc<Array<{ user_turn: ConversationTurn; assistant_turn: ConversationTurn }>>('server_finalize_voice_note_withheld_tail_v1', {
      p_session_id: input.sessionId, p_user_id: input.userId, p_source_turn_id: input.sourceTurnId, p_assistant_turn_id: input.assistantTurnId,
      p_content: input.content, p_safety_disposition: input.safetyDisposition, p_reason: input.reason,
      p_correlation_id, p_orchestration_id,
    });
    return rows[0] ? { userTurn: rows[0].user_turn, assistantTurn: rows[0].assistant_turn } : undefined;
  }

  // W3-MEGA-M (E2E-D-13) / MEM-AR-01C: the Memory-control finalization authority (migration 0152, v2). In ONE
  // transaction the database locks this GENERATING turn and any answered question, takes the owner's equivalence lock,
  // re-validates the target and its equivalent Memories under their row locks, applies the change, records the subject,
  // any retired equivalent copy and the command, and finalizes through finalize_conversation_turn_v2 with the reply for
  // the outcome it actually committed. Server authority only; a turn that is no longer GENERATING writes nothing.
  async finalizeMemoryControlTurn(input: { sessionId: string; userId: string; sourceTurnId: string; assistantTurnId: string; plan: MemoryControlPlan; generated?: true }): Promise<{ outcome: MemoryControlOutcome; userTurn: ConversationTurn; assistantTurn: ConversationTurn } | undefined> {
    const { plan } = input;
    const rows = await this.serviceApi.rpc<Array<{ outcome: MemoryControlOutcome | null; user_turn: ConversationTurn; assistant_turn: ConversationTurn; changed_epoch: number | string | null }>>('server_finalize_memory_control_turn_v3', {
      p_session_id: input.sessionId, p_user_id: input.userId, p_source_turn_id: input.sourceTurnId, p_assistant_turn_id: input.assistantTurnId,
      p_kind: plan.kind, p_outcome: plan.outcome,
      p_target_memory_id: plan.targetMemoryId ?? null, p_new_memory_id: plan.newMemory?.id ?? null,
      p_type: plan.newMemory?.type ?? null, p_content: plan.newMemory?.content ?? null,
      p_confidence: plan.newMemory?.confidence ?? null, p_importance: plan.newMemory?.importance ?? null,
      p_expires_at: plan.newMemory?.expiresAt ?? null,
      p_candidate_memory_ids: [...plan.candidateMemoryIds], p_answers_command_id: plan.answersCommandId ?? null,
      p_subject: plan.subject ?? null, p_equivalent_memory_id: plan.equivalentMemoryId ?? null,
      p_reply: plan.reply, p_reply_if_changed: plan.replyIfChanged ?? null, p_reply_if_existing: plan.replyIfExisting ?? null,
      ...this.eventMetadata(),
      // 0320: words a model wrote beside the result rest on what it was given; and "forgotten" is saved only when it is.
      p_knowledge_epoch: input.generated ? currentKnowledgeEpoch() : null, p_says_forgotten: plan.saysForgotten === true,
    });
    const row = rows[0];
    if (!row) return undefined;
    if (row.outcome === null) {
      markKnowledgeChanged(Number(row.changed_epoch));
      throw new AiKnowledgeChangedError();
    }
    if (!MEMORY_CONTROL_OUTCOMES.has(row.outcome)) throw new Error('MEMORY_CONTROL_OUTCOME_INTEGRITY');
    if (plan.kind === 'FORGET') forgettingAsked.asked(input.userId);
    return { outcome: row.outcome, userTurn: row.user_turn, assistantTurn: row.assistant_turn };
  }

  // IP-IMP-01 (WP2): the durable interaction-preference command's finalization authority (migration 0153). In ONE
  // transaction the database locks this GENERATING turn, applies the one-field compare-and-set to the canonical record
  // (SAVED / UNCHANGED / STALE, decided under the owner's lock) and finalizes through finalize_conversation_turn_v2 with
  // the reply for the outcome it actually committed. Server authority only; a turn that is no longer GENERATING writes
  // nothing. No Memory is written, read or changed.
  async finalizeInteractionPreferenceTurn(input: { sessionId: string; userId: string; sourceTurnId: string; assistantTurnId: string; plan: InteractionPreferenceCommandPlan }): Promise<{ outcome: InteractionPreferenceOutcome; userTurn: ConversationTurn; assistantTurn: ConversationTurn } | undefined> {
    const { plan } = input;
    const rows = await this.serviceApi.rpc<Array<{ outcome: InteractionPreferenceOutcome; version: number; user_turn: ConversationTurn; assistant_turn: ConversationTurn }>>('server_finalize_interaction_preference_turn_v1', {
      p_session_id: input.sessionId, p_user_id: input.userId, p_source_turn_id: input.sourceTurnId, p_assistant_turn_id: input.assistantTurnId,
      p_field: plan.field, p_value: plan.value, p_expected_version: plan.expectedVersion,
      p_reply_if_saved: plan.replyIfSaved, p_reply_if_unchanged: plan.replyIfUnchanged, p_reply_if_stale: plan.replyIfStale,
      ...this.eventMetadata(),
    });
    const row = rows[0];
    if (!row) return undefined;
    if (!INTERACTION_PREFERENCE_OUTCOMES.has(row.outcome)) throw new Error('INTERACTION_PREFERENCE_OUTCOME_INTEGRITY');
    return { outcome: row.outcome, userTurn: row.user_turn, assistantTurn: row.assistant_turn };
  }

  async failTurn(sessionId: string, userId: string, turnId: string): Promise<void> {
    await this.serviceApi.rpc('fail_conversation_turn', { p_session_id: sessionId, p_user_id: userId, p_source_turn_id: turnId, ...this.eventMetadata() });
  }

  // Bounded fail-closed recovery of an abandoned GENERATING turn (migration
  // 0039). Server authority only — never a caller token. The database alone
  // owns the frozen expiry policy; this method sends no timing value, replays
  // no generation, and returns the recovered FAILED turn only when the
  // canonical command actually terminalized an expired generation claim.
  async recoverExpiredGeneratingTurn(sessionId: string, userId: string, turnId: string): Promise<ConversationTurn | undefined> {
    const rows = await this.serviceApi.rpc<ConversationTurn[]>('recover_expired_generating_conversation_turn_v1', {
      p_session_id: sessionId, p_user_id: userId, p_source_turn_id: turnId, ...this.eventMetadata(),
    });
    return rows[0];
  }



  private eventMetadata():{p_event_id:string;p_correlation_id:string|null;p_orchestration_id:string|null}{const current=this.correlation.current();return{p_event_id:randomUUID(),p_correlation_id:current?.request_id??null,p_orchestration_id:current?.orchestration_id??null};}
}
