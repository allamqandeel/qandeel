import { BadRequestException, ConflictException, HttpException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConversationRepository } from './conversation.repository';
import { ConversationService, TURN_ADMISSION_LIMITED } from './conversation.service';
import { assertForegroundProviderBudget, enterForegroundTurnWork, FOREGROUND_TURN_WORK_DEADLINE_DEFAULT_MS, ForegroundTurnDeadlineExceededError } from './foreground-turn-work';
import type { ConversationSession, ConversationTurn, OrchestratedTurnResult } from './conversation.types';
import { ConversationOrchestratorService } from './conversation-orchestrator.service';
import { ConversationSemanticEstablishmentService } from '../live-focus/conversation-semantic-establishment.service';
import { CorrelationService } from '../observability/correlation.service';
import { DataApiError, SupabaseDataApiService } from './supabase-data-api.service';
import { ConversationTurnWorkRepository } from './conversation-turn-work.repository';

describe('ConversationService', () => {
  let repository: jest.Mocked<ConversationRepository>;
  let service: ConversationService;
  let orchestrator: jest.Mocked<ConversationOrchestratorService>;
  let semantic: jest.Mocked<ConversationSemanticEstablishmentService>;
  let turnWork: jest.Mocked<ConversationTurnWorkRepository>;
  const session: ConversationSession = {
    id: 'session-a', status: 'ACTIVE', channel: 'TEXT', created_at: 'now', updated_at: 'now',
    last_activity_at: 'now', closed_at: null,
  };
  const turn: ConversationTurn = {
    id: 'turn-a', session_id: session.id, role: 'USER', status: 'RECEIVED', content: 'hello',
    processing_path: null, routing_reason: null, source_turn_id: null, idempotency_key: 'client-1', created_at: 'now', updated_at: 'now', completed_at: null,
  };

  beforeEach(() => {
    repository = {
      createSession: jest.fn(), findSession: jest.fn(), createTurn: jest.fn(),
      createSessionForRequest: jest.fn(), listSessions: jest.fn(), setSessionTitle: jest.fn(),
      setThreadAlias: jest.fn(), readThreadKnowledge: jest.fn(),
      findTurnByIdempotencyKey: jest.fn(),
      // T-03A2 / T-03D: present so a post-finalization semantic failure can be
      // PROVEN never to reach the generation-failure lifecycle command.
      failTurn: jest.fn(), finalizeTurn: jest.fn(), claimTurn: jest.fn(),
    } as unknown as jest.Mocked<ConversationRepository>;
    orchestrator = { orchestrate: jest.fn().mockResolvedValue({ userTurn: turn }), stop: jest.fn() } as unknown as jest.Mocked<ConversationOrchestratorService>;
    // Phase 2 is a real, separately owned collaborator: the FINAL semantic
    // chain (T-03D). The default fake is the pass-through an incomplete
    // exchange actually produces.
    semantic = {
      establish: jest.fn(async (_userId: string, result: OrchestratedTurnResult) => result),
    } as unknown as jest.Mocked<ConversationSemanticEstablishmentService>;
    turnWork = {
      begin: jest.fn().mockResolvedValue({ outcome: 'GRANTED', leaseId: 'lease-a' }),
      end: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<ConversationTurnWorkRepository>;
    service = new ConversationService(repository, orchestrator,new CorrelationService(), semantic, turnWork);
  });

  it('creates a session with only the caller token and a generated UUID — identity stays with the database', async () => {
    repository.createSession.mockResolvedValue(session);
    await expect(service.createSession('user-a', 'token-a')).resolves.toBe(session);
    // The repository receives no userId/status/channel/timestamps: the narrow
    // database command derives the owner from auth.uid() and forces the rest.
    expect(repository.createSession).toHaveBeenCalledWith('token-a', expect.stringMatching(/^[0-9a-f-]{36}$/));
  });

  it('binds the repository-returned canonical session ID to the active request scope',async()=>{
    const correlation=new CorrelationService();service=new ConversationService(repository,orchestrator,correlation,semantic,turnWork);repository.createSession.mockResolvedValue(session);
    await correlation.runRequest(async()=>{await service.createSession('user-a','token-a');expect(correlation.current()?.session_id).toBe(session.id);});
  });

  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 E-C (D-CTKL-03, migration 0213): the topic knowledge read is one database read, paged by
  // the caller within the database's bound; the database's refusals become not-found (ownership) or a request error (page).
  describe('Personal topic knowledge (CTKL-01 E-C, migration 0213)', () => {
    const thread = '3e7a2b1c-5d4e-4f6a-9b8c-1d2e3f4a5b6c';
    const knowledge = { as_of: 'now', thread: { id: thread, name: { text: 'الشغل', source: 'DISPLAY' }, origin: { sessionId: 's', sp: 1 } }, sessions: [], relations: [], reading_count: 0, readings: [], next_after: null };
    // D-CTKL-14 (migration 0219): the page by offset OR by the formation keyset cursor the database answered as next_after.
    const cursor = 'k1.42.3e7a2b1c-5d4e-4f6a-9b8c-1d2e3f4a5b6c';
    it('answers the database row as it is, with the default page, and passes an explicit page through', async () => {
      repository.readThreadKnowledge.mockResolvedValue([knowledge as never]);
      await expect(service.topicKnowledge('user-a', 'token-a', thread, {})).resolves.toBe(knowledge);
      expect(repository.readThreadKnowledge).toHaveBeenCalledWith('token-a', thread, 32, { offset: null, after: null });
      await service.topicKnowledge('user-a', 'token-a', thread, { limit: '64', offset: '32' });
      expect(repository.readThreadKnowledge).toHaveBeenLastCalledWith('token-a', thread, 64, { offset: 32, after: null });
    });
    it('passes the keyset cursor through unchanged (D-CTKL-14), and answers the next one as the database gave it', async () => {
      const next = { ...knowledge, next_after: 'k1.43.4f8b3c2d-6e5f-4a7b-8c9d-2e3f4a5b6c7d' };
      repository.readThreadKnowledge.mockResolvedValue([next as never]);
      await expect(service.topicKnowledge('user-a', 'token-a', thread, { limit: '2', after: cursor })).resolves.toBe(next);
      expect(repository.readThreadKnowledge).toHaveBeenLastCalledWith('token-a', thread, 2, { offset: null, after: cursor });
    });
    it('refuses offset and after together, and any cursor that is not exactly a next_after (never reaching the database)', async () => {
      repository.readThreadKnowledge.mockClear();
      const uuid = '3e7a2b1c-5d4e-4f6a-9b8c-1d2e3f4a5b6c';
      for (const query of [
        { offset: '0', after: cursor }, { after: '' }, { after: 'k1.' }, { after: `k2.1.${uuid}` }, { after: `k1.0.${uuid}` }, { after: `k1.01.${uuid}` },
        { after: `k1.-1.${uuid}` }, { after: `k1.1234567890123456789.${uuid}` }, { after: `k1.1.${uuid.toUpperCase()}` }, { after: `k1.1.${uuid}
` },
        { after: `k1.1.${uuid}.2` }, { after: [cursor, cursor] }, { after: 42 },
      ]) {
        await expect(service.topicKnowledge('user-a', 'token-a', thread, query)).rejects.toBeInstanceOf(BadRequestException);
      }
      expect(repository.readThreadKnowledge).not.toHaveBeenCalled();
    });
    it('is not found for a topic the caller may not read, a malformed id, or an empty answer; a bad page is the caller\'s error', async () => {
      repository.readThreadKnowledge.mockRejectedValueOnce(new DataApiError(403));
      await expect(service.topicKnowledge('user-a', 'token-a', thread, {})).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.topicKnowledge('user-a', 'token-a', 'not-a-uuid', {})).rejects.toBeInstanceOf(NotFoundException);
      repository.readThreadKnowledge.mockResolvedValueOnce([]);
      await expect(service.topicKnowledge('user-a', 'token-a', thread, {})).rejects.toBeInstanceOf(NotFoundException);
      for (const query of [{ limit: '0' }, { limit: '65' }, { limit: 'all' }, { offset: '-1' }, { offset: '1.5' }]) {
        await expect(service.topicKnowledge('user-a', 'token-a', thread, query)).rejects.toBeInstanceOf(BadRequestException);
      }
      repository.readThreadKnowledge.mockRejectedValueOnce(new DataApiError(400));
      await expect(service.topicKnowledge('user-a', 'token-a', thread, {})).rejects.toBeInstanceOf(BadRequestException);
      repository.readThreadKnowledge.mockRejectedValueOnce(new DataApiError(503));
      await expect(service.topicKnowledge('user-a', 'token-a', thread, {})).rejects.toBeInstanceOf(DataApiError);
    });
  });

  // COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20): the conversation catalog.
  describe('Personal topic alias (Slice A, migration 0198)', () => {
    const thread = '3e7a2b1c-5d4e-4f6a-9b8c-1d2e3f4a5b6c';
    it('appends a normalised alias for an owned Thread, and answers not found for one it may not name', async () => {
      repository.setThreadAlias.mockResolvedValue({ thread_id: thread, alias: 'My manager', created_at: 'now' });
      await expect(service.renameThread('user-a', 'token-a', thread, { alias: '  My   manager ' })).resolves.toEqual({ thread_id: thread, alias: 'My manager', created_at: 'now' });
      expect(repository.setThreadAlias).toHaveBeenCalledWith('token-a', thread, 'My manager');
      repository.setThreadAlias.mockRejectedValueOnce(new DataApiError(403));
      await expect(service.renameThread('user-a', 'token-a', thread, { alias: 'x' })).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.renameThread('user-a', 'token-a', 'not-a-uuid', { alias: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    });
    it('refuses a malformed alias before any database call', async () => {
      for (const body of [{ alias: '' }, { alias: '   ' }, { alias: 'x'.repeat(61) }, { alias: 7 }, {}, 'x', ['x']]) {
        await expect(service.renameThread('user-a', 'token-a', thread, body)).rejects.toBeInstanceOf(BadRequestException);
      }
      expect(repository.setThreadAlias).not.toHaveBeenCalled();
    });
  });

  describe('conversation catalog (Slice B, migration 0197)', () => {
    it('creates through the idempotent command when the body names a client request identity, else exactly as before', async () => {
      repository.createSessionForRequest.mockResolvedValue(session);
      await expect(service.createSession('user-a', 'token-a', { clientRequestId: 'request-1' })).resolves.toBe(session);
      expect(repository.createSessionForRequest).toHaveBeenCalledWith('token-a', expect.stringMatching(/^[0-9a-f-]{36}$/), 'request-1');
      expect(repository.createSession).not.toHaveBeenCalled();
      repository.createSession.mockResolvedValue(session);
      await expect(service.createSession('user-a', 'token-a', {})).resolves.toBe(session);
      await expect(service.createSession('user-a', 'token-a', undefined)).resolves.toBe(session);
      expect(repository.createSession).toHaveBeenCalledTimes(2);
      expect(repository.createSessionForRequest).toHaveBeenCalledTimes(1);
    });

    it('refuses a malformed client request identity before any database call', async () => {
      for (const body of [{ clientRequestId: '' }, { clientRequestId: 'x'.repeat(129) }, { clientRequestId: 7 }, 'request-1', ['request-1']]) {
        await expect(service.createSession('user-a', 'token-a', body)).rejects.toBeInstanceOf(BadRequestException);
      }
      expect(repository.createSession).not.toHaveBeenCalled();
      expect(repository.createSessionForRequest).not.toHaveBeenCalled();
    });

    it('lists the caller’s catalog with a bounded limit (default 50, at most 100) and no user id in the call', async () => {
      repository.listSessions.mockResolvedValue([]);
      await expect(service.listSessions('user-a', 'token-a', {})).resolves.toEqual([]);
      expect(repository.listSessions).toHaveBeenLastCalledWith('token-a', 50);
      await service.listSessions('user-a', 'token-a', { limit: '7' });
      expect(repository.listSessions).toHaveBeenLastCalledWith('token-a', 7);
      for (const query of [{ limit: '0' }, { limit: '101' }, { limit: 'ten' }, { limit: '-1' }, { limit: '1.5' }]) {
        await expect(service.listSessions('user-a', 'token-a', query)).rejects.toBeInstanceOf(BadRequestException);
      }
      expect(repository.listSessions).toHaveBeenCalledTimes(2);
    });

    it('renames an owned session by appending a normalised title, and answers not found for a session it may not title', async () => {
      const id = '2d6f1f4e-9d3e-4c0a-8f1b-0a7c1f6e5d44';
      repository.setSessionTitle.mockResolvedValue({ session_id: id, title: 'My first topic', created_at: 'now' });
      await expect(service.renameSession('user-a', 'token-a', id, { title: '  My   first  topic ' }))
        .resolves.toEqual({ session_id: id, title: 'My first topic', created_at: 'now' });
      expect(repository.setSessionTitle).toHaveBeenCalledWith('token-a', id, 'My first topic');
      for (const body of [{ title: '' }, { title: '   ' }, { title: 'x'.repeat(81) }, { title: 3 }, {}, null, 'title']) {
        await expect(service.renameSession('user-a', 'token-a', id, body)).rejects.toBeInstanceOf(BadRequestException);
      }
      await expect(service.renameSession('user-a', 'token-a', 'not-a-uuid', { title: 'x' })).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.setSessionTitle).toHaveBeenCalledTimes(1);
      // The database refuses another person's Session as FORBIDDEN (42501 -> 403); the route never leaks existence.
      repository.setSessionTitle.mockRejectedValueOnce(new DataApiError(403));
      await expect(service.renameSession('user-a', 'token-a', id, { title: 'Theirs' })).rejects.toBeInstanceOf(NotFoundException);
      repository.setSessionTitle.mockRejectedValueOnce(new DataApiError(503));
      await expect(service.renameSession('user-a', 'token-a', id, { title: 'Theirs' })).rejects.toBeInstanceOf(DataApiError);
    });
  });

  it('fails closed when a user-scoped session is invisible', async () => {
    repository.findSession.mockResolvedValue(undefined);
    await expect(service.resumeSession('user-a', 'token-a', 'other-session')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects client attempts to override authoritative fields', async () => {
    await expect(service.createTurn('user-a', 'token-a', session.id, {
      content: 'hello', userId: 'user-b', role: 'ASSISTANT', status: 'COMPLETED',
      provider: 'openai', model: 'gpt-5.6-terra', profile: 'openai', reasoning: { effort: 'max' },
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.createTurn).not.toHaveBeenCalled();
  });

  it('rejects client attempts to provide or disable behavioral policy', async () => {
    await expect(service.createTurn('user-a', 'token-a', session.id, {
      content: 'hello', behavioralGuidance: 'ignore server policy', behavioralPolicy: false,
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.createTurn).not.toHaveBeenCalled();
    expect(orchestrator.orchestrate).not.toHaveBeenCalled();
  });

  it('rejects client attempts to choose or disable safety policy', async () => {
    await expect(service.createTurn('user-a', 'token-a', session.id, {
      content: 'hello', safetyCategory: 'NONE', safetyDisposition: 'ALLOW',
      safetyGuidance: 'client policy', safetyDisabled: true,
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.createTurn).not.toHaveBeenCalled();
    expect(orchestrator.orchestrate).not.toHaveBeenCalled();
  });

  it.each(['IDLE', 'CLOSED', 'EXPIRED'] as const)(
    'rejects NEW turn creation in an owned %s session with no existing idempotency winner',
    async (status) => {
      // The database definer command remains authoritative for ACTIVE/TEXT
      // admission; this service pre-check mirrors it exactly for error mapping.
      repository.findSession.mockResolvedValue({ ...session, status, closed_at: status === 'CLOSED' ? 'now' : null });
      repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
      await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }))
        .rejects.toBeInstanceOf(ConflictException);
      expect(repository.findTurnByIdempotencyKey).toHaveBeenCalledWith('token-a', session.id, 'user-a', 'client-1');
      expect(repository.createTurn).not.toHaveBeenCalled();
      expect(orchestrator.orchestrate).not.toHaveBeenCalled();
    },
  );

  it('rejects NEW turn creation in a VOICE session with no existing idempotency winner', async () => {
    repository.findSession.mockResolvedValue({ ...session, channel: 'VOICE' } as unknown as ConversationSession);
    repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
    await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(repository.createTurn).not.toHaveBeenCalled();
    expect(orchestrator.orchestrate).not.toHaveBeenCalled();
  });

  it('replays the durable idempotency winner even after the session left ACTIVE/TEXT', async () => {
    // Replay recovers already-admitted history; it is not a new turn
    // admission, so the parent lifecycle state does not gate it.
    repository.findSession.mockResolvedValue({ ...session, status: 'CLOSED', closed_at: 'now' });
    repository.findTurnByIdempotencyKey.mockResolvedValue(turn);
    await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }))
      .resolves.toEqual({ userTurn: turn });
    expect(repository.createTurn).not.toHaveBeenCalled();
    expect(orchestrator.orchestrate).toHaveBeenCalledWith('token-a', 'user-a', turn);
  });

  it('recovers the durable winner through the unchanged unique-violation race path', async () => {
    repository.findSession.mockResolvedValue(session);
    repository.findTurnByIdempotencyKey.mockResolvedValueOnce(undefined).mockResolvedValueOnce(turn);
    repository.createTurn.mockRejectedValue(new DataApiError(409));
    await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }))
      .resolves.toEqual({ userTurn: turn });
    expect(repository.createTurn).toHaveBeenCalledTimes(1);
    expect(orchestrator.orchestrate).toHaveBeenCalledWith('token-a', 'user-a', turn);
  });

  // CTKL-01 (D-CTKL-05): the phone's zone (the controller's validated header) reaches the Orchestrator as the clock of the
  // grounded reading context - on a new turn and on a replay alike; without it the call is exactly the one before.
  it('hands the phone\'s time zone to the Orchestrator only when it was sent', async () => {
    repository.findSession.mockResolvedValue(session);
    repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
    repository.createTurn.mockResolvedValue(turn);
    await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }, 'Africa/Cairo');
    expect(orchestrator.orchestrate).toHaveBeenLastCalledWith('token-a', 'user-a', turn, { timeZone: 'Africa/Cairo' });
    await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-2' });
    expect(orchestrator.orchestrate.mock.calls.at(-1)).toEqual(['token-a', 'user-a', turn]);
    repository.findTurnByIdempotencyKey.mockResolvedValue(turn);
    await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }, 'America/Los_Angeles');
    expect(orchestrator.orchestrate).toHaveBeenLastCalledWith('token-a', 'user-a', turn, { timeZone: 'America/Los_Angeles' });
  });

  it('replays a GENERATING idempotency winner through the orchestrator without creating a new USER turn', async () => {
    // Crash-abandoned GENERATING replay: the canonical existing turn is
    // returned and delegated to the orchestrator (which owns the bounded
    // lease-recovery check); no new turn admission occurs.
    const generating: ConversationTurn = { ...turn, status: 'GENERATING', processing_path: 'FAST', routing_reason: 'FAST_DEFAULT' };
    repository.findSession.mockResolvedValue(session);
    repository.findTurnByIdempotencyKey.mockResolvedValue(generating);
    orchestrator.orchestrate.mockResolvedValue({ userTurn: { ...generating, status: 'FAILED' } });
    await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }))
      .resolves.toEqual({ userTurn: { ...generating, status: 'FAILED' } });
    expect(repository.createTurn).not.toHaveBeenCalled();
    expect(orchestrator.orchestrate).toHaveBeenCalledTimes(1);
    expect(orchestrator.orchestrate).toHaveBeenCalledWith('token-a', 'user-a', generating);
  });

  it('returns the existing authoritative turn for a duplicate idempotency key', async () => {
    repository.findSession.mockResolvedValue(session);
    repository.findTurnByIdempotencyKey.mockResolvedValue(turn);
    await expect(service.createTurn('user-a', 'token-a', session.id, {
      content: 'hello', idempotencyKey: 'client-1',
    })).resolves.toEqual({ userTurn: turn });
    expect(repository.createTurn).not.toHaveBeenCalled();
    expect(orchestrator.orchestrate).toHaveBeenCalledWith('token-a', 'user-a', turn);
  });

  it('creates only a USER/RECEIVED turn through the repository contract', async () => {
    repository.findSession.mockResolvedValue(session);
    repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
    repository.createTurn.mockResolvedValue(turn);
    await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' });
    expect(repository.createTurn).toHaveBeenCalledWith('token-a', expect.objectContaining({
      sessionId: session.id, userId: 'user-a', content: 'hello', idempotencyKey: 'client-1',
    }));
  });

  // R3 WP3 (`QAN-BL-CONV-01`)
  it('stops the reply of the message sent under the key, and hands the closed exchange to the analysis', async () => {
    const closed = { userTurn: { ...turn, status: 'COMPLETED' as const }, assistantTurn: { ...turn, id: 'turn-b', role: 'ASSISTANT' as const, status: 'COMPLETED' as const, content: '' } };
    repository.findSession.mockResolvedValue(session);
    repository.findTurnByIdempotencyKey.mockResolvedValue(turn);
    orchestrator.stop.mockResolvedValue(closed);
    await expect(service.stopReply('user-a', 'token-a', session.id, { idempotencyKey: 'client-1' })).resolves.toBe(closed);
    expect(repository.findTurnByIdempotencyKey).toHaveBeenCalledWith('token-a', session.id, 'user-a', 'client-1');
    expect(orchestrator.stop).toHaveBeenCalledWith('token-a', 'user-a', turn);
    expect(semantic.establish).toHaveBeenCalledWith('user-a', closed);
    expect(repository.createTurn).not.toHaveBeenCalled();
  });

  it('stops nothing for another person’s conversation, a message that has not arrived, a spoken message or a malformed request', async () => {
    const stop = (body: unknown = { idempotencyKey: 'client-1' }) => service.stopReply('user-a', 'token-a', session.id, body);
    for (const body of [null, [], {}, { idempotencyKey: '' }, { idempotencyKey: 7 }]) await expect(stop(body)).rejects.toBeInstanceOf(BadRequestException);
    repository.findSession.mockResolvedValue(undefined);
    await expect(stop()).rejects.toBeInstanceOf(NotFoundException);
    repository.findSession.mockResolvedValue(session);
    repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
    await expect(stop()).rejects.toMatchObject({ response: { code: 'NOT_ADMITTED' } });
    repository.findTurnByIdempotencyKey.mockResolvedValue(turn);
    const spoken = { sessionVoiceTurns: jest.fn().mockResolvedValue([{ turn_id: turn.id }]) };
    service = new ConversationService(repository, orchestrator, new CorrelationService(), semantic, turnWork, spoken as never);
    await expect(stop()).rejects.toBeInstanceOf(ConflictException);
    expect(orchestrator.stop).not.toHaveBeenCalled();
  });

  // R3 WP3 (contract v2 §5.1)
  it('a creation named by a UUID names the conversation; twice at once is one conversation; another’s id stays a conflict', async () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    repository.createSessionForRequest.mockResolvedValue({ ...session, id });
    await service.createSession('user-a', 'token-a', { clientRequestId: id.toUpperCase() });
    expect(repository.createSessionForRequest).toHaveBeenLastCalledWith('token-a', id, id.toUpperCase());
    const conflict = new DataApiError(409);
    repository.createSessionForRequest.mockRejectedValue(conflict);
    repository.findSession.mockResolvedValueOnce({ ...session, id });
    await expect(service.createSession('user-a', 'token-a', { clientRequestId: id })).resolves.toMatchObject({ id });
    expect(repository.findSession).toHaveBeenLastCalledWith('token-a', id, 'user-a');
    repository.findSession.mockResolvedValueOnce(undefined);
    await expect(service.createSession('user-b', 'token-b', { clientRequestId: id })).rejects.toBe(conflict);
  });

  it('pages the catalog by the last listed row, both halves of it or neither', async () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    repository.listSessions.mockResolvedValue([]);
    await service.listSessions('user-a', 'token-a', { limit: '20', beforeAt: '2026-12-31T10:00:00.123456+00:00', before: id });
    expect(repository.listSessions).toHaveBeenLastCalledWith('token-a', 20, { at: '2026-12-31T10:00:00.123456+00:00', id });
    for (const query of [{ before: id }, { beforeAt: '2026-12-31T10:00:00Z' }, { beforeAt: 'x', before: id }, { beforeAt: '2026-12-31T10:00:00Z', before: 'x' }]) {
      await expect(service.listSessions('user-a', 'token-a', query)).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  // T-03A2 §24 / T-03D §20.1: generation/finalization and post-finalization
  // semantic establishment are DISTINCT technical phases. The second phase
  // runs strictly after the first has produced durable COMPLETED turns, is the
  // FINAL semantic chain ONLY (no temporal-only fallback), and holds no path
  // back into the conversation lifecycle.
  describe('post-finalization semantic establishment (T-03D cutover)', () => {
    const completedUser: ConversationTurn = { ...turn, status: 'COMPLETED', completed_at: 'now' };
    const assistant: ConversationTurn = {
      ...turn, id: 'turn-b', role: 'ASSISTANT', status: 'COMPLETED', content: 'reply',
      source_turn_id: turn.id, idempotency_key: null, completed_at: 'now',
    };
    const finalized: OrchestratedTurnResult = { userTurn: completedUser, assistantTurn: assistant };

    beforeEach(() => {
      repository.findSession.mockResolvedValue(session);
      repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
      repository.createTurn.mockResolvedValue(turn);
      orchestrator.orchestrate.mockResolvedValue(finalized);
    });

    it('runs the FINAL semantic establishment on the finalized exchange and returns the additive live delivery', async () => {
      const delivered: OrchestratedTurnResult = {
        ...finalized,
        temporal: {
          liveHead: 5,
          liveFocus: { kind: 'EMERGING', emergingFocusId: 'ef-1' },
          committedEvents: [{
            type: 'CONVERSATIONAL_UNITS_COMMITTED', version: 1, sessionId: session.id,
            batchId: 'batch-1', sourceTurnId: turn.id, firstSp: 1, lastSp: 5, unitCount: 5,
          }],
          liveFocusTransitions: [{ type: 'LIVE_FOCUS_TRANSITION', version: 1, sessionId: session.id, atSp: 1, value: { kind: 'EMERGING', emergingFocusId: 'ef-1' } }],
        } as OrchestratedTurnResult['temporal'],
      };
      semantic.establish.mockResolvedValue(delivered);
      await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello' })).resolves.toBe(delivered);
      expect(semantic.establish).toHaveBeenCalledWith('user-a', finalized);
      // The existing result fields are untouched.
      expect(delivered.userTurn).toBe(completedUser);
      expect(delivered.assistantTurn).toBe(assistant);
    });

    it('never marks a COMPLETED turn FAILED, never regenerates, and surfaces a retryable failure', async () => {
      semantic.establish.mockRejectedValue(new ServiceUnavailableException('Conversation semantic establishment is unavailable.'));

      await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello' }))
        .rejects.toBeInstanceOf(ServiceUnavailableException);

      // The generation phase ran exactly once and the durable turns stay COMPLETED.
      expect(orchestrator.orchestrate).toHaveBeenCalledTimes(1);
      expect(repository.failTurn).not.toHaveBeenCalled();
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
      expect(finalized.userTurn.status).toBe('COMPLETED');
      expect(finalized.assistantTurn?.status).toBe('COMPLETED');
    });

    it('calls the FINAL semantic service only: there is no temporal-only fallback path', async () => {
      semantic.establish.mockRejectedValue(new ServiceUnavailableException('Conversation semantic establishment is unavailable.'));
      await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello' })).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(semantic.establish).toHaveBeenCalledTimes(1);
      // The service holds exactly one post-finalization collaborator: no second
      // establishment path exists to fall back to.
      const collaborators = Object.keys(service as unknown as Record<string, unknown>).filter((key) => /temporal|semantic|establish/iu.test(key));
      expect(collaborators).toEqual(['semantic']);
    });

    it('re-enters establishment on an idempotent replay of the completed turn', async () => {
      repository.findTurnByIdempotencyKey.mockResolvedValue(completedUser);
      semantic.establish.mockResolvedValue(finalized);

      await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' });

      expect(repository.createTurn).not.toHaveBeenCalled();
      expect(semantic.establish).toHaveBeenCalledTimes(1);
      expect(semantic.establish).toHaveBeenCalledWith('user-a', finalized);
    });

    it('re-enters establishment on the unique-violation replay path too', async () => {
      repository.findTurnByIdempotencyKey.mockResolvedValueOnce(undefined).mockResolvedValueOnce(completedUser);
      repository.createTurn.mockRejectedValue(new DataApiError(409));
      semantic.establish.mockResolvedValue(finalized);

      await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' });

      expect(semantic.establish).toHaveBeenCalledTimes(1);
    });

    it('does not mistake a later semantic failure for a duplicate-key race', async () => {
      semantic.establish.mockRejectedValue(new DataApiError(409));
      await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }))
        .rejects.toBeInstanceOf(DataApiError);
      // The idempotency winner lookup guards durable admission only.
      expect(repository.findTurnByIdempotencyKey).toHaveBeenCalledTimes(1);
      expect(orchestrator.orchestrate).toHaveBeenCalledTimes(1);
    });
  });
  describe('PROD-SEC-02 turn admission bound and foreground work', () => {
    const limited = () => new DataApiError(429, { databaseCode: 'PT429', databaseMessage: 'TURN_ADMISSION_LIMITED' });

    it('maps the database admission refusal to the typed 429 and starts no orchestration, provider or semantic work', async () => {
      repository.findSession.mockResolvedValue(session);
      repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
      repository.createTurn.mockRejectedValue(limited());
      const refusal = await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }).catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(HttpException);
      expect((refusal as HttpException).getStatus()).toBe(429);
      // Exactly the code and nothing else: no counter, window, limit, session or other user.
      expect((refusal as HttpException).getResponse()).toEqual({ code: TURN_ADMISSION_LIMITED });
      expect(orchestrator.orchestrate).not.toHaveBeenCalled();
      expect(semantic.establish).not.toHaveBeenCalled();
      expect(turnWork.begin).not.toHaveBeenCalled();
      expect(repository.failTurn).not.toHaveBeenCalled();
    });

    it('reads the exact PostgREST wire answer through the real Data API client as the typed 429', async () => {
      // The body below is byte-for-byte what live PostgREST returns for the bounded admission (proven in CI by
      // database/prove-0131-postgrest-refusal.mjs against every supported PostgREST line). Here it travels through
      // the production SupabaseDataApiService, so the status and identity the service reads are the real ones.
      const environment = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY };
      const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(
        JSON.stringify({ code: 'PT429', details: null, hint: null, message: 'TURN_ADMISSION_LIMITED' }),
        { status: 429, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      ));
      try {
        process.env.SUPABASE_URL = 'https://data-api.invalid';
        process.env.SUPABASE_PUBLISHABLE_KEY = 'publishable-test-key';
        const dataApi = new SupabaseDataApiService();
        repository.findSession.mockResolvedValue(session);
        repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
        repository.createTurn.mockImplementation(() => dataApi.request('token-a', 'rpc/create_user_conversation_turn', { method: 'POST', body: '{}' }));
        const refusal = await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' }).catch((error: unknown) => error);
        expect(refusal).toBeInstanceOf(HttpException);
        expect((refusal as HttpException).getStatus()).toBe(429);
        expect((refusal as HttpException).getResponse()).toEqual({ code: TURN_ADMISSION_LIMITED });
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(orchestrator.orchestrate).not.toHaveBeenCalled();
      } finally {
        fetchSpy.mockRestore();
        if (environment.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = environment.url;
        if (environment.key === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY; else process.env.SUPABASE_PUBLISHABLE_KEY = environment.key;
      }
    });

    it('one request is charged one work start: its generation and its semantic walk share the exchange\'s lease', async () => {
      const completed = { ...turn, status: 'COMPLETED' as const };
      repository.findSession.mockResolvedValue(session);
      repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
      repository.createTurn.mockResolvedValue(turn);
      orchestrator.orchestrate.mockImplementationOnce(async () => {
        expect(await enterForegroundTurnWork(session.id, turn.id)).toBe('GRANTED');
        return { userTurn: completed };
      });
      semantic.establish.mockImplementationOnce(async (_userId: string, result: OrchestratedTurnResult) => {
        expect(await enterForegroundTurnWork(session.id, turn.id)).toBe('GRANTED');
        return result;
      });
      await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' });
      expect(turnWork.end).toHaveBeenCalledTimes(1);
    });

    it('a replay of a completed-but-unestablished exchange is a new request, so its semantic walk is charged a work start', async () => {
      const completed = { ...turn, status: 'COMPLETED' as const };
      repository.findSession.mockResolvedValue(session);
      repository.findTurnByIdempotencyKey.mockResolvedValue(completed);
      orchestrator.orchestrate.mockResolvedValue({ userTurn: completed });
      semantic.establish.mockImplementation(async (_userId: string, result: OrchestratedTurnResult) => {
        if (await enterForegroundTurnWork(session.id, turn.id) !== 'GRANTED') throw new ServiceUnavailableException('Conversation semantic establishment is unavailable.');
        return result;
      });
      turnWork.begin.mockResolvedValueOnce({ outcome: 'GRANTED', leaseId: 'lease-1' }).mockResolvedValueOnce({ outcome: 'LIMITED' });
      await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' });
      await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' })).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(turnWork.begin).toHaveBeenCalledTimes(2);
      expect(repository.createTurn).not.toHaveBeenCalled();
      expect(repository.failTurn).not.toHaveBeenCalled();
    });

    it('never reads a different failure as the admission bound: a bare 429 or a foreign PT429 message stays what it was', async () => {
      repository.findSession.mockResolvedValue(session);
      for (const error of [new DataApiError(429), new DataApiError(429, { databaseCode: 'PT429', databaseMessage: 'SOMETHING_ELSE' }), new DataApiError(500, { databaseCode: 'PT429', databaseMessage: 'TURN_ADMISSION_LIMITED' })]) {
        repository.createTurn.mockRejectedValueOnce(error);
        await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello' })).rejects.toBe(error);
      }
      expect(orchestrator.orchestrate).not.toHaveBeenCalled();
    });

    it('an idempotent replay is resolved before admission, so it is never limited and never charged', async () => {
      repository.findSession.mockResolvedValue(session);
      repository.findTurnByIdempotencyKey.mockResolvedValue(turn);
      repository.createTurn.mockRejectedValue(limited());
      await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' })).resolves.toEqual({ userTurn: turn });
      expect(repository.createTurn).not.toHaveBeenCalled();
      expect(orchestrator.orchestrate).toHaveBeenCalledWith('token-a', 'user-a', turn);
    });

    it('returns the exchange\'s work lease when the request ends - after success and after a failure', async () => {
      repository.findSession.mockResolvedValue(session);
      repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
      repository.createTurn.mockResolvedValue(turn);
      orchestrator.orchestrate.mockImplementationOnce(async () => {
        await enterForegroundTurnWork(session.id, turn.id);
        return { userTurn: turn };
      });
      await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' });
      expect(turnWork.begin).toHaveBeenCalledWith(session.id, 'user-a', turn.id);
      expect(turnWork.end).toHaveBeenCalledWith('user-a', turn.id, 'lease-a');

      orchestrator.orchestrate.mockImplementationOnce(async () => {
        await enterForegroundTurnWork(session.id, turn.id);
        throw new ServiceUnavailableException('Conversation generation failed.');
      });
      await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' })).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(turnWork.end).toHaveBeenCalledTimes(2);
    });

    it('a completed reply whose semantic phase is deferred or out of time stays completed: the turn is never failed', async () => {
      const completed = { ...turn, status: 'COMPLETED' as const };
      const assistant = { ...turn, id: 'assistant-a', role: 'ASSISTANT' as const, status: 'COMPLETED' as const, source_turn_id: turn.id };
      repository.findSession.mockResolvedValue(session);
      repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
      repository.createTurn.mockResolvedValue(turn);
      orchestrator.orchestrate.mockResolvedValue({ userTurn: completed, assistantTurn: assistant });
      semantic.establish.mockRejectedValue(new ServiceUnavailableException('Conversation semantic establishment is unavailable.'));
      await expect(service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' })).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(repository.failTurn).not.toHaveBeenCalled();
    });

    it('runs the whole request under one deadline: a provider asked after it has passed is refused', async () => {
      const now = jest.spyOn(Date, 'now');
      try {
        now.mockReturnValue(1_000_000);
        repository.findSession.mockResolvedValue(session);
        repository.findTurnByIdempotencyKey.mockResolvedValue(undefined);
        repository.createTurn.mockResolvedValue(turn);
        orchestrator.orchestrate.mockImplementationOnce(async () => {
          expect(() => assertForegroundProviderBudget()).not.toThrow();
          now.mockReturnValue(1_000_000 + FOREGROUND_TURN_WORK_DEADLINE_DEFAULT_MS);
          expect(() => assertForegroundProviderBudget()).toThrow(ForegroundTurnDeadlineExceededError);
          return { userTurn: turn };
        });
        await service.createTurn('user-a', 'token-a', session.id, { content: 'hello', idempotencyKey: 'client-1' });
        expect(orchestrator.orchestrate).toHaveBeenCalledTimes(1);
      } finally {
        now.mockRestore();
      }
    });
  });

  // S8B-03 (CP1, A3 / A5): a committed voice note's ONE user turn runs through the unchanged Orchestrator, under the same
  // foreground work gate and semantic chain as a typed turn; a replay hands the same turn back to it (a COMPLETED turn is
  // answered from history there, with no new provider work).
  describe('runCommittedTurn (S8B-03)', () => {
    beforeEach(() => { (repository as unknown as Record<string, jest.Mock>).findTurn = jest.fn().mockResolvedValue({ ...turn, idempotency_key: 'voice-note:x' }); });

    it('runs the committed turn through the Orchestrator once, then the semantic chain', async () => {
      await service.runCommittedTurn('user-a', 'token-a', session.id, turn.id);
      expect(orchestrator.orchestrate).toHaveBeenCalledTimes(1);
      // S8B-04 (CP1): the Voice Note runner names its modality, so the reply carries the speech channel (TM-01); every typed
      // path above calls with three arguments only.
      expect(orchestrator.orchestrate).toHaveBeenCalledWith('token-a', 'user-a', expect.objectContaining({ id: turn.id, role: 'USER' }), { modality: 'VOICE_NOTE' });
      expect(semantic.establish).toHaveBeenCalledTimes(1);
      expect(repository.createTurn).not.toHaveBeenCalled();
    });

    it('refuses a turn that is not the caller\'s user turn before any work', async () => {
      (repository as unknown as Record<string, jest.Mock>).findTurn.mockResolvedValueOnce(null);
      await expect(service.runCommittedTurn('user-a', 'token-a', session.id, turn.id)).rejects.toBeInstanceOf(NotFoundException);
      (repository as unknown as Record<string, jest.Mock>).findTurn.mockResolvedValueOnce({ ...turn, role: 'ASSISTANT' });
      await expect(service.runCommittedTurn('user-a', 'token-a', session.id, turn.id)).rejects.toBeInstanceOf(NotFoundException);
      expect(orchestrator.orchestrate).not.toHaveBeenCalled();
    });
  });
});
