import { knowledgeChanged, runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { ConversationRepository } from './conversation.repository';
import { DataApiError, SupabaseDataApiService } from './supabase-data-api.service';
import { SupabaseServiceRoleApiService } from './supabase-service-role-api.service';
import type { ConversationTurn } from './conversation.types';
import { CorrelationService } from '../observability/correlation.service';

const serviceApiMock = () => ({ rpc: jest.fn().mockResolvedValue([]) }) as unknown as jest.Mocked<SupabaseServiceRoleApiService>;

describe('ConversationRepository context history', () => {
  const row = (overrides: Partial<ConversationTurn>): ConversationTurn => ({
    id: 'assistant-a', session_id: 'session-a', role: 'ASSISTANT', status: 'COMPLETED', content: 'response',
    processing_path: 'FAST', routing_reason: 'FAST_DEFAULT', source_turn_id: 'user-a', idempotency_key: null,
    created_at: '2026-01-02T00:00:00.000Z', updated_at: 'now', completed_at: 'now', ...overrides,
  });

  it('reads authoritative assistants and users side by side under the same scope and joins them by the answered turn', async () => {
    const assistant = row({});
    const user = row({ id: 'user-a', role: 'USER', content: 'input', source_turn_id: null, created_at: '2026-01-01T00:00:00.000Z' });
    const dataApi = { request: jest.fn().mockResolvedValueOnce([assistant]).mockResolvedValueOnce([user]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());
    await expect(repository.findRecentAuthoritativeExchanges('caller-token', 'session-a', 'owner-a', 'current-a', 4))
      .resolves.toEqual([{ userTurn: user, assistantTurn: assistant }]);

    expect(dataApi.request).toHaveBeenCalledTimes(2);
    for (const [token, path] of dataApi.request.mock.calls) {
      expect(token).toBe('caller-token');
      const query = new URL(`https://local/${path}`).searchParams;
      expect(query.get('session_id')).toBe('eq.session-a');
      expect(query.get('user_id')).toBe('eq.owner-a');
      expect(query.get('status')).toBe('eq.COMPLETED');
    }
    const assistantQuery = new URL(`https://local/${dataApi.request.mock.calls[0][1]}`).searchParams;
    // Stage 6B: those ANDEEL began (they answer none) are in the same page; one that answered the current message finds no pair.
    expect(assistantQuery.has('source_turn_id')).toBe(false);
    expect(assistantQuery.get('role')).toBe('eq.ASSISTANT');
    expect(assistantQuery.get('order')).toBe('created_at.desc,id.desc');
    expect(assistantQuery.get('limit')).toBe('4');
    const userQuery = new URL(`https://local/${dataApi.request.mock.calls[1][1]}`).searchParams;
    // Stage 5: one bounded page of the caller's own USER turns, never a list of ids in a URL.
    expect(userQuery.get('id')).toBe('neq.current-a');
    expect(userQuery.get('role')).toBe('eq.USER');
    expect(userQuery.get('order')).toBe('created_at.desc,id.desc');
    expect(userQuery.get('limit')).toBe('4');
  });

  it('Stage 6B: what ANDEEL began follows its last reply before it, in order; with none before it, it is not made one; withheld words stay withheld', async () => {
    const at = (day: number) => `2026-01-0${day}T00:00:00.000Z`;
    const opening = (id: string, day: number, content: string) => row({ id, source_turn_id: null, idempotency_key: `initiative:${id}`, content, created_at: at(day) });
    const assistants = [row({ id: 'a2', source_turn_id: 'u2', content: 'second', created_at: at(6) }), opening('o3', 5, 'later'), opening('o2', 4, 'earlier'),
      row({ id: 'a1', source_turn_id: 'u1', content: 'first', created_at: at(3) }), opening('o1', 1, 'before everything'), row({ id: 'x', source_turn_id: null, content: 'of no intention', created_at: at(4) }), row({ id: 'a0', source_turn_id: 'current-a', created_at: at(1) })];
    const users = [row({ id: 'u2', role: 'USER', source_turn_id: null, created_at: at(6) }), row({ id: 'u1', role: 'USER', source_turn_id: null, created_at: at(2) })];
    const dataApi = { request: jest.fn().mockResolvedValueOnce(assistants).mockResolvedValueOnce(users) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const exchanges = await new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService()).findRecentAuthoritativeExchanges('t', 'session-a', 'owner-a', 'current-a', 9);
    expect(exchanges.map((e) => [e.userTurn.id, e.assistantTurn.content])).toEqual([['u2', 'second'], ['u1', 'first\n\nearlier\n\nlater']]);
    expect(dataApi.request).toHaveBeenCalledTimes(2);
  });

  it('drops an assistant when its authoritative source USER is unavailable', async () => {
    const dataApi = { request: jest.fn().mockResolvedValueOnce([row({})]).mockResolvedValueOnce([]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());
    await expect(repository.findRecentAuthoritativeExchanges('token', 'session-a', 'owner-a', 'current-a', 4)).resolves.toEqual([]);
  });
});

describe('ConversationRepository write authority', () => {
  it('creates a session through the narrow authenticated command, sending only the generated UUID', async () => {
    const session = {
      id: 'session-1', status: 'ACTIVE', channel: 'TEXT', created_at: 'now', updated_at: 'now',
      last_activity_at: 'now', closed_at: null,
    };
    const dataApi = { request: jest.fn().mockResolvedValue([session]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());

    await expect(repository.createSession('user-token', 'session-1')).resolves.toEqual(session);

    expect(dataApi.request).toHaveBeenCalledTimes(1);
    const [token, path, init] = dataApi.request.mock.calls[0];
    expect(token).toBe('user-token');
    // Never a direct table POST: session creation is the migration-0030 RPC.
    expect(path).toBe('rpc/create_conversation_session_v1');
    const body = JSON.parse((init as RequestInit).body as string);
    // The body carries exactly the server-generated UUID and nothing else — no
    // owner, lifecycle state, channel, or timestamp can be chosen by a client.
    expect(body).toEqual({ p_id: 'session-1' });
    expect(Object.keys(body)).toEqual(['p_id']);
  });

  // COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20): the catalog commands of migration 0197.
  it('creates a session for a client request through the idempotent 0197 command, sending the UUID and the request identity only', async () => {
    const session = {
      id: 'session-1', status: 'ACTIVE', channel: 'TEXT', created_at: 'now', updated_at: 'now',
      last_activity_at: 'now', closed_at: null, client_request_id: 'request-1',
    };
    const dataApi = { request: jest.fn().mockResolvedValue([session]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());
    await expect(repository.createSessionForRequest('user-token', 'session-1', 'request-1')).resolves.toEqual(session);
    const [token, path, init] = dataApi.request.mock.calls[0];
    expect(token).toBe('user-token');
    expect(path).toBe('rpc/create_conversation_session_v2');
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).toEqual({ p_id: 'session-1', p_client_request_id: 'request-1' });
    expect(Object.keys(body)).toEqual(['p_id', 'p_client_request_id']);
  });

  it('lists the caller’s own catalog through the 0197 read with the bounded limit and nothing else', async () => {
    const dataApi = { request: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());
    await expect(repository.listSessions('user-token', 25)).resolves.toEqual([]);
    const [token, path, init] = dataApi.request.mock.calls[0];
    expect(token).toBe('user-token');
    // Never a direct table read: owner scope is auth.uid() inside the definer, so no user id travels in the request.
    expect(path).toBe('rpc/list_conversation_sessions_v1');
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ p_limit: 25 });
  });

  it('appends a Thread alias through the 0198 command with the thread id and the alias only (Slice A)', async () => {
    const row = { thread_id: 'thread-1', alias: 'My manager', created_at: 'now' };
    const dataApi = { request: jest.fn().mockResolvedValue([row]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());
    await expect(repository.setThreadAlias('user-token', 'thread-1', 'My manager')).resolves.toEqual(row);
    const [token, path, init] = dataApi.request.mock.calls[0];
    expect(token).toBe('user-token');
    expect(path).toBe('rpc/set_conversation_thread_alias_v1');
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ p_thread_id: 'thread-1', p_alias: 'My manager' });
  });

  // CTKL-01 D-CTKL-14 (migration 0219): the topic knowledge read goes through v2, the one read path (v1 is retired from
  // every role), with exactly the page the service chose - an offset or the keyset cursor, the other null.
  it('reads a topic\'s knowledge through get_my_thread_knowledge_v2 with the offset or the cursor (D-CTKL-14)', async () => {
    const dataApi = { request: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());
    await repository.readThreadKnowledge('user-token', 'thread-1', 32, { offset: null, after: null });
    await repository.readThreadKnowledge('user-token', 'thread-1', 64, { offset: 64, after: null });
    await repository.readThreadKnowledge('user-token', 'thread-1', 2, { offset: null, after: 'k1.42.3e7a2b1c-5d4e-4f6a-9b8c-1d2e3f4a5b6c' });
    expect(dataApi.request.mock.calls.map(([token, path, init]) => [token, path, JSON.parse((init as RequestInit).body as string)])).toEqual([
      ['user-token', 'rpc/get_my_thread_knowledge_v2', { p_thread_id: 'thread-1', p_limit: 32, p_offset: null, p_after: null }],
      ['user-token', 'rpc/get_my_thread_knowledge_v2', { p_thread_id: 'thread-1', p_limit: 64, p_offset: 64, p_after: null }],
      ['user-token', 'rpc/get_my_thread_knowledge_v2', { p_thread_id: 'thread-1', p_limit: 2, p_offset: null, p_after: 'k1.42.3e7a2b1c-5d4e-4f6a-9b8c-1d2e3f4a5b6c' }],
    ]);
  });

  it('retries a rename that gave way to the person\'s own commits (55P03), a bounded number of times (REPLAY-DIST-01 M-3)', async () => {
    const row = { thread_id: 'thread-1', alias: 'My manager', created_at: 'now' };
    const gaveWay = () => new DataApiError(409, { databaseCode: '55P03' });
    const dataApi = { request: jest.fn().mockRejectedValueOnce(gaveWay()).mockRejectedValueOnce(gaveWay()).mockResolvedValue([row]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());
    await expect(repository.setThreadAlias('user-token', 'thread-1', 'My manager')).resolves.toEqual(row);
    expect(dataApi.request).toHaveBeenCalledTimes(3);
    for (const [, path, init] of dataApi.request.mock.calls) {
      expect(path).toBe('rpc/set_conversation_thread_alias_v1');
      expect(JSON.parse((init as RequestInit).body as string)).toEqual({ p_thread_id: 'thread-1', p_alias: 'My manager' });
    }
  });

  it('stops after three attempts that gave way, and never retries any other refusal (REPLAY-DIST-01 M-3)', async () => {
    const gaveWay = new DataApiError(409, { databaseCode: '55P03' });
    const exhausted = { request: jest.fn().mockRejectedValue(gaveWay) } as unknown as jest.Mocked<SupabaseDataApiService>;
    await expect(new ConversationRepository(exhausted, serviceApiMock(), new CorrelationService()).setThreadAlias('t', 'thread-1', 'x')).rejects.toBe(gaveWay);
    expect(exhausted.request).toHaveBeenCalledTimes(3);
    for (const code of ['42501', '25000', '23514', undefined]) {
      const refusal = new DataApiError(403, code === undefined ? undefined : { databaseCode: code });
      const dataApi = { request: jest.fn().mockRejectedValue(refusal) } as unknown as jest.Mocked<SupabaseDataApiService>;
      await expect(new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService()).setThreadAlias('t', 'thread-1', 'x')).rejects.toBe(refusal);
      expect(dataApi.request).toHaveBeenCalledTimes(1);
    }
  });

  it('appends a manual title through the 0197 command with the session id and the title only', async () => {
    const row = { session_id: 'session-1', title: 'Renamed', created_at: 'now' };
    const dataApi = { request: jest.fn().mockResolvedValue([row]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());
    await expect(repository.setSessionTitle('user-token', 'session-1', 'Renamed')).resolves.toEqual(row);
    const [token, path, init] = dataApi.request.mock.calls[0];
    expect(token).toBe('user-token');
    expect(path).toBe('rpc/set_conversation_session_title_v1');
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ p_session_id: 'session-1', p_title: 'Renamed' });
  });

  it('creates a user turn through the narrow authenticated command and never supplies server-owned columns', async () => {
    const created: ConversationTurn = {
      id: 'turn-1', session_id: 'session-1', role: 'USER', status: 'RECEIVED', content: 'hello',
      processing_path: null, routing_reason: null, source_turn_id: null, idempotency_key: 'key-1',
      created_at: 'now', updated_at: 'now', completed_at: null,
    };
    const dataApi = { request: jest.fn().mockResolvedValue([created]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());

    await expect(repository.createTurn('user-token', { id: 'turn-1', sessionId: 'session-1', userId: 'user-1', content: 'hello', idempotencyKey: 'key-1' })).resolves.toEqual(created);

    expect(dataApi.request).toHaveBeenCalledTimes(1);
    const [token, path, init] = dataApi.request.mock.calls[0];
    expect(token).toBe('user-token');
    expect(path).toBe('rpc/create_user_conversation_turn');
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).toEqual({ p_id: 'turn-1', p_session_id: 'session-1', p_content: 'hello', p_idempotency_key: 'key-1' });
    // The client can never supply role, status, user identity, or any server-owned column.
    expect(Object.keys(body)).not.toEqual(expect.arrayContaining(['role', 'status', 'user_id', 'p_user_id', 'processing_path', 'routing_reason', 'source_turn_id', 'completed_at']));
  });

  it('claims a turn through the server authority channel with no user token and validated routing', async () => {
    const dataApi = { request: jest.fn() } as unknown as jest.Mocked<SupabaseDataApiService>;
    const serviceApi = serviceApiMock();
    const repository = new ConversationRepository(dataApi, serviceApi, new CorrelationService());

    await repository.claimTurn('session', 'user', 'turn', { path: 'DEEP', reason: 'RUNTIME_ROUTING_V2_DEEP_INPUT_SCALE' });

    expect(dataApi.request).not.toHaveBeenCalled();
    expect(serviceApi.rpc).toHaveBeenCalledWith('claim_conversation_turn', {
      p_session_id: 'session', p_user_id: 'user', p_source_turn_id: 'turn',
      p_processing_path: 'DEEP', p_routing_reason: 'RUNTIME_ROUTING_V2_DEEP_INPUT_SCALE',
    });
  });

  // CTKL-01 Step B (§12 / D-CTKL-11): the supply reaches the server authority channel by the turn alone; the definer answers.
  it('records the Readings a reply received through the server authority channel, by the turn alone', async () => {
    const dataApi = { request: jest.fn() } as unknown as jest.Mocked<SupabaseDataApiService>;
    const serviceApi = serviceApiMock();
    serviceApi.rpc.mockResolvedValue(true as never);
    const repository = new ConversationRepository(dataApi, serviceApi, new CorrelationService());
    await expect(repository.recordReadingSupply({ sourceTurnId: 'turn', hypothesisIds: ['reading-a', 'reading-b'] })).resolves.toBe(true);
    expect(dataApi.request).not.toHaveBeenCalled();
    expect(serviceApi.rpc).toHaveBeenCalledWith('record_turn_reading_supply_v2', { p_source_turn_id: 'turn', p_hypothesis_ids: ['reading-a', 'reading-b'] });
    serviceApi.rpc.mockResolvedValue(false as never);
    await expect(repository.recordReadingSupply({ sourceTurnId: 'turn', hypothesisIds: ['reading-a'] })).resolves.toBe(false);
    // ISR-01 Stage 5 (0293): the Memories, under the same law.
    await expect(repository.recordMemorySupply({ sourceTurnId: 'turn', memoryIds: ['memory-a'] })).resolves.toBe(false);
    expect(serviceApi.rpc).toHaveBeenLastCalledWith('record_turn_memory_supply_v1', { p_source_turn_id: 'turn', p_memory_ids: ['memory-a'] });
  });

  it('0317: a model\'s reply is saved only while what it rests on stands; a reply no model wrote is saved as before', async () => {
    const serviceApi = serviceApiMock();
    const repository = new ConversationRepository({ request: jest.fn() } as unknown as jest.Mocked<SupabaseDataApiService>, serviceApi, new CorrelationService());
    const reply = { sessionId: 's', userId: 'u', sourceTurnId: 't', assistantTurnId: 'a', content: 'x', safetyDisposition: 'ALLOW' as const };
    await runWithAiUsageAttribution({ userId: '11111111-1111-4111-8111-111111111111', knowledgeEpoch: 4 }, async () => {
      serviceApi.rpc.mockResolvedValue([{ user_turn: null, assistant_turn: null, changed_epoch: 7 }] as never);
      await expect(repository.finalizeTurn({ ...reply, generated: true })).rejects.toThrow('changed since it was read');
      expect(knowledgeChanged()).toBe(true);
      expect(serviceApi.rpc).toHaveBeenLastCalledWith('finalize_conversation_turn_v3', expect.objectContaining({ p_knowledge_epoch: 4 }));
      serviceApi.rpc.mockResolvedValue([] as never);
      await repository.finalizeTurn(reply);
      expect(serviceApi.rpc).toHaveBeenLastCalledWith('finalize_conversation_turn_v2', expect.not.objectContaining({ p_knowledge_epoch: expect.anything() }));
    });
  });

  // Protection & Memory Control (0320): the answer to an open question, with words a model wrote beside the result.
  it('a memory command: words a model wrote are saved with the permission they rest on; a refusal is a change of it, and an ordinary command asks nothing', async () => {
    const serviceApi = serviceApiMock();
    const repository = new ConversationRepository({ request: jest.fn() } as never, serviceApi, new CorrelationService());
    const input = { sessionId: 'session', userId: 'user', sourceTurnId: 'turn', assistantTurnId: 'assistant',
      plan: { kind: 'FORGET' as const, outcome: 'FORGOTTEN' as const, targetMemoryId: 'm1', candidateMemoryIds: ['m2'], answersCommandId: 'c1', reply: 'تم.', saysForgotten: true as const } };
    await runWithAiUsageAttribution({ userId: '11111111-1111-4111-8111-111111111111', knowledgeEpoch: 4 } as never, async () => {
      serviceApi.rpc.mockResolvedValue([{ outcome: null, user_turn: null, assistant_turn: null, changed_epoch: '5' }] as never);
      await expect(repository.finalizeMemoryControlTurn({ ...input, generated: true })).rejects.toThrow('changed since it was read');
      expect(knowledgeChanged()).toBe(true);
      expect(serviceApi.rpc).toHaveBeenLastCalledWith('server_finalize_memory_control_turn_v3',
        expect.objectContaining({ p_knowledge_epoch: 4, p_says_forgotten: true, p_answers_command_id: 'c1', p_target_memory_id: 'm1', p_candidate_memory_ids: ['m2'] }));
      serviceApi.rpc.mockResolvedValue([] as never);
      await expect(repository.finalizeMemoryControlTurn(input)).resolves.toBeUndefined();
      expect(serviceApi.rpc).toHaveBeenLastCalledWith('server_finalize_memory_control_turn_v3', expect.objectContaining({ p_knowledge_epoch: null }));
    });
  });

  it('finalizes through the server authority channel carrying safety disposition and canonical metadata only', async () => {
    const dataApi = { request: jest.fn() } as unknown as jest.Mocked<SupabaseDataApiService>;
    const serviceApi = serviceApiMock();
    const correlation = new CorrelationService();
    const repository = new ConversationRepository(dataApi, serviceApi, correlation);

    await correlation.runRequest(() => correlation.withOrchestration(() => repository.finalizeTurn({
      sessionId: 'session', userId: 'user', sourceTurnId: 'turn', assistantTurnId: 'assistant', content: 'reply', safetyDisposition: 'ALLOW',
    })));

    expect(dataApi.request).not.toHaveBeenCalled();
    const [name, body] = serviceApi.rpc.mock.calls[0];
    // QIR-006: finalization runs through the versioned migration-0063
    // authority; with no consumed formal Question the binding identity is an
    // explicit null so the same atomic command retires any leftover
    // reservation instead of binding one.
    expect(name).toBe('finalize_conversation_turn_v2');
    expect(body).toMatchObject({
      p_session_id: 'session', p_user_id: 'user', p_source_turn_id: 'turn', p_assistant_turn_id: 'assistant',
      p_content: 'reply', p_safety_disposition: 'ALLOW', p_question_binding_id: null,
      p_event_id: expect.stringMatching(/^[0-9a-f-]{36}$/), p_correlation_id: expect.stringMatching(/^[0-9a-f-]{36}$/), p_orchestration_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    expect(JSON.stringify(body)).not.toMatch(/token|idempotency/);
  });

  it('carries the consumed formal Question reservation identity through the ONE versioned finalization call', async () => {
    const dataApi = { request: jest.fn() } as unknown as jest.Mocked<SupabaseDataApiService>;
    const serviceApi = serviceApiMock();
    const correlation = new CorrelationService();
    const repository = new ConversationRepository(dataApi, serviceApi, correlation);

    await correlation.runRequest(() => correlation.withOrchestration(() => repository.finalizeTurn({
      sessionId: 'session', userId: 'user', sourceTurnId: 'turn', assistantTurnId: 'assistant', content: 'reply', safetyDisposition: 'ALLOW',
      questionBindingId: '40000000-0000-4000-8000-000000000001',
    })));

    const [name, body] = serviceApi.rpc.mock.calls[0];
    expect(name).toBe('finalize_conversation_turn_v2');
    expect(body).toMatchObject({ p_question_binding_id: '40000000-0000-4000-8000-000000000001' });
  });

  it('fails a turn through the server authority channel with a fresh event id and no content or token', async () => {
    const dataApi = { request: jest.fn() } as unknown as jest.Mocked<SupabaseDataApiService>;
    const serviceApi = serviceApiMock();
    const correlation = new CorrelationService();
    const repository = new ConversationRepository(dataApi, serviceApi, correlation);

    await correlation.runRequest(() => correlation.withOrchestration(() => repository.failTurn('session', 'user', 'turn')));

    expect(dataApi.request).not.toHaveBeenCalled();
    const [name, body] = serviceApi.rpc.mock.calls[0];
    expect(name).toBe('fail_conversation_turn');
    expect(body).toMatchObject({
      p_session_id: 'session', p_user_id: 'user', p_source_turn_id: 'turn',
      p_event_id: expect.stringMatching(/^[0-9a-f-]{36}$/), p_correlation_id: expect.stringMatching(/^[0-9a-f-]{36}$/), p_orchestration_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    expect(JSON.stringify(body)).not.toMatch(/content|idempotency|token/);
  });

  it('recovers an expired GENERATING turn through the server authority channel with canonical metadata and no user token or duration', async () => {
    const dataApi = { request: jest.fn() } as unknown as jest.Mocked<SupabaseDataApiService>;
    const serviceApi = serviceApiMock();
    const correlation = new CorrelationService();
    const repository = new ConversationRepository(dataApi, serviceApi, correlation);

    await correlation.runRequest(() => correlation.withOrchestration(() => repository.recoverExpiredGeneratingTurn('session', 'user', 'turn')));

    expect(dataApi.request).not.toHaveBeenCalled();
    const [name, body] = serviceApi.rpc.mock.calls[0];
    expect(name).toBe('recover_expired_generating_conversation_turn_v1');
    expect(body).toMatchObject({
      p_session_id: 'session', p_user_id: 'user', p_source_turn_id: 'turn',
      p_event_id: expect.stringMatching(/^[0-9a-f-]{36}$/), p_correlation_id: expect.stringMatching(/^[0-9a-f-]{36}$/), p_orchestration_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    // The application never chooses the lease policy and never forwards
    // content, tokens, or idempotency data to the recovery command.
    expect(JSON.stringify(body)).not.toMatch(/lease|duration|seconds|content|idempotency|token/);
  });

  it('returns undefined when recovery was a no-op on a live lease or terminal turn', async () => {
    const dataApi = { request: jest.fn() } as unknown as jest.Mocked<SupabaseDataApiService>;
    const repository = new ConversationRepository(dataApi, serviceApiMock(), new CorrelationService());
    await expect(repository.recoverExpiredGeneratingTurn('session', 'user', 'turn')).resolves.toBeUndefined();
  });

  it('cancels through the caller-authenticated channel, not the server authority channel', async () => {
    const cancelled: ConversationTurn = {
      id: 'turn', session_id: 'session', role: 'USER', status: 'CANCELLED', content: 'hi',
      processing_path: null, routing_reason: null, source_turn_id: null, idempotency_key: null,
      created_at: 'now', updated_at: 'now', completed_at: null,
    };
    const dataApi = { request: jest.fn().mockResolvedValue([cancelled]) } as unknown as jest.Mocked<SupabaseDataApiService>;
    const serviceApi = serviceApiMock();
    const repository = new ConversationRepository(dataApi, serviceApi, new CorrelationService());

    await expect(repository.cancelTurn('user-token', 'session', 'turn', 'user')).resolves.toEqual(cancelled);
    expect(serviceApi.rpc).not.toHaveBeenCalled();
    const [token, path] = dataApi.request.mock.calls[0];
    expect(token).toBe('user-token');
    expect(path).toBe('rpc/cancel_conversation_turn');
  });
});
