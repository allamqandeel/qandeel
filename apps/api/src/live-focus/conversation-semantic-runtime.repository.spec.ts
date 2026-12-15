import { DataApiError } from '../conversation/supabase-data-api.service';
import type { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { StaleConversationalFocusContextError } from '../conversational-focus/conversation-focus-runtime.types';
import { ConversationThreadIntegrityError } from '../thread-establishment/conversation-thread-runtime.types';
import { ConversationThreadLifecycleIntegrityError, StaleThreadIdentityContextError } from '../thread-lifecycle/conversation-thread-lifecycle-runtime.types';
import { ConversationSemanticRuntimeRepository } from './conversation-semantic-runtime.repository';
import { CognitionKnowledgeDiscardedError } from '../cognition/cognition-discard';
import { CallHalfOrderError, ConversationSemanticIntegrityError, type CommitCallHalfWithFullSemanticChainRequest, type CommitFinalizedExchangeWithFullSemanticChainRequest } from './conversation-semantic-runtime.types';

const TOKEN = '12121212-1212-4121-8121-121212121212';

const SESSION = '33333333-3333-4333-8333-333333333333';
const USER = '44444444-4444-4444-8444-444444444444';
const TURN = '11111111-1111-4111-8111-111111111111';
const BATCH = '22222222-2222-4222-8222-222222222222';
const api = (rpc: jest.Mock) => ({ rpc } as unknown as SupabaseServiceRoleApiService);

const REQUEST: CommitFinalizedExchangeWithFullSemanticChainRequest = {
  sessionId: SESSION, userId: USER, userSourceTurnId: TURN, userBatchId: BATCH,
  userUnits: [{ unitId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', spanStart: 0, spanEnd: 5 }], userFocusUnits: [], userThreadUnits: [], userLifecycleUnits: [], userLiveFocusUnits: [],
  assistantSourceTurnId: '55555555-5555-4555-8555-555555555555', assistantBatchId: '66666666-6666-4666-8666-666666666666',
  assistantUnits: [], assistantFocusUnits: [], assistantThreadUnits: [], assistantLifecycleUnits: [], assistantLiveFocusUnits: [],
  evaluatorVersion: 'cu-anchor-mapper-v1', policyVersion: 'stage-1.2-cu-commitment-v1', segmentationProvider: 'OPENAI',
  segmentationModel: 'gpt-5-mini', segmentationPromptVersion: 'cu-segmentation-anchored-v1',
  focusEvaluatorVersion: 'conversational-focus-evaluator-v1', focusPolicyVersion: 'stage-1.2-1.3-reference-attention-v1',
  focusProvider: 'OPENAI', focusModel: 'gpt-5-mini', focusPromptVersion: 'focus-resolution-anchored-v2', focusSchemaVersion: 1,
  threadEvaluatorVersion: 'thread-establishment-evaluator-v1', threadPolicyVersion: 'stage-1.3-thread-establishment-v1',
  threadProvider: 'OPENAI', threadModel: 'gpt-5-mini', threadPromptVersion: 'thread-establishment-evidence-path-v1', threadSchemaVersion: 1,
  continuityEvaluatorVersion: 'thread-continuity-evaluator-v1', continuityPolicyVersion: 'stage-1.3-thread-lifecycle-v1',
  continuityProvider: 'OPENAI', continuityModel: 'gpt-5-mini', continuityPromptVersion: 'thread-continuity-identity-v1', continuitySchemaVersion: 1,
  lifecycleReducerVersion: 'thread-lifecycle-reducer-v1', lfReducerVersion: 'live-focus-reducer-v1',
  expectedCurrentSp: null, expectedWorldThreadIdentityVersion: 0,
};
const ABSENT = {
  batch_exists: false, committed_unit_count: 0, units: [], commit_event: null, source_frontier: 0, live_head: null,
  focus_batch_exists: false, focus_semantic_count: 0, focus_attention_count: 0, focus_complete: false,
  thread_capture_state: 'ABSENT', thread_batch_exists: false, thread_unit_count: 0, thread_establishment_count: 0,
  thread_semantic_capture_state: 'ABSENT', thread_semantic_batch_exists: false, thread_semantic_unit_count: 0, continuity_binding_count: 0, lifecycle_transition_count: 0,
  full_semantic_capture_state: 'ABSENT', live_focus_batch_exists: false, live_focus_unit_count: 0, live_focus_transition_count: 0,
  live_focus_transitions: [], session_live_focus_kind: 'NONE', session_live_focus_ref: null, session_live_focus_sp: null,
};
const EMPTY_CONTEXT = {
  base_current_sp: null, base_same_sp_event_sequence: '0', prior_cus: [], reference_handles: [], focus_candidates: [],
  current_focus_candidate_id: null, prior_focus_semantics: [], focus_attention_history: [], established_thread_bindings: [],
  world_thread_identity_version: '0', session_focus_thread_bindings: [], session_thread_lifecycle_history: [],
  current_live_focus_kind: 'NONE', current_live_focus_ref: null, current_live_focus_sp: null,
};
const COMMITTED = { live_head: 1, same_sp_event_sequence: '1', world_thread_identity_version: '0', live_focus_kind: 'NONE', live_focus_ref: null, live_focus_sp: null,
  user_units: [], assistant_units: [], user_event: null, assistant_event: null, live_focus_transitions: [] };

describe('ConversationSemanticRuntimeRepository (cases 45-49)', () => {
  it('45. calls exactly the two 0071 reads, the 0070 dossier page and the ONE 0071 coordinator, with no other mutation RPC', async () => {
    const rpc = jest.fn()
      .mockResolvedValueOnce([ABSENT])
      .mockResolvedValueOnce([EMPTY_CONTEXT])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([COMMITTED]);
    const repository = new ConversationSemanticRuntimeRepository(api(rpc));
    await repository.readIntegratedBatchSnapshot({ sessionId: SESSION, userId: USER, sourceTurnId: TURN, batchId: BATCH });
    await repository.readRuntimeContext({ sessionId: SESSION, userId: USER });
    await repository.readIdentityDossierPage({ userId: USER, expectedWorldThreadIdentityVersion: 0, afterThreadId: null, limit: 32 });
    await repository.commitFinalizedExchangeWithFullSemanticChain(REQUEST);
    expect(rpc.mock.calls.map((call) => call[0])).toEqual([
      'get_conversation_full_semantic_integrated_batch_snapshot_v1',
      'get_conversation_full_semantic_runtime_context_v1',
      'get_conversation_thread_identity_dossier_page_v1',
      // RE-ANCHORED by CTKL-01 Addendum D (migration 0222; declared): the ONE FINAL coordinator is its v2, which revalidates
      // exactly current_sp and the world Thread identity version; v1 is executable by no role.
      // RE-ANCHORED by CTKL-01 T6-B (migration 0226; declared): the API reaches v2 only through the FENCED command, which
      // takes the Session clock first, checks the claim and the head of order, and runs v2 in the same transaction.
      'server_commit_finalized_exchange_v1',
    ]);
  });

  it('45b. CTKL-01 Addendum D (0222): the half commit calls the v2 half coordinator with both exact input versions and no Same-SP sequence', async () => {
    const rpc = jest.fn().mockResolvedValue([]);
    // The exchange request's shared provenance and tokens, without its two halves' coordinates and payloads.
    const shared = Object.fromEntries(Object.entries(REQUEST)
      .filter(([key]) => !/^(?:user|assistant)(?:SourceTurnId|BatchId|Units|FocusUnits|ThreadUnits|LifecycleUnits|LiveFocusUnits)$/u.test(key))) as
      Omit<CommitCallHalfWithFullSemanticChainRequest, 'callId' | 'callTurnIndex' | 'half' | 'sourceTurnId' | 'batchId' | 'units' | 'focusUnits' | 'threadUnits' | 'lifecycleUnits' | 'liveFocusUnits'>;
    const half: CommitCallHalfWithFullSemanticChainRequest = {
      ...shared, callId: '77777777-7777-4777-8777-777777777777', callTurnIndex: 1, half: 'USER', sourceTurnId: REQUEST.userSourceTurnId, batchId: REQUEST.userBatchId,
      units: REQUEST.userUnits, focusUnits: REQUEST.userFocusUnits, threadUnits: REQUEST.userThreadUnits, lifecycleUnits: REQUEST.userLifecycleUnits, liveFocusUnits: REQUEST.userLiveFocusUnits,
      expectedCurrentSp: 4, expectedWorldThreadIdentityVersion: 2,
    };
    // The empty answer is an integrity failure; only the call it made matters here.
    await new ConversationSemanticRuntimeRepository(api(rpc)).commitCallHalfWithFullSemanticChain(half).catch(() => undefined);
    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, body] = rpc.mock.calls[0] as [string, Record<string, unknown>];
    // RE-ANCHORED by CTKL-01 T6-B (migration 0226; declared): the fenced half command, v2's 39 arguments plus the claim token.
    expect(name).toBe('server_commit_call_analysis_half_v1');
    expect([body.p_expected_current_sp, body.p_expected_world_thread_identity_version]).toEqual([4, 2]);
    expect(Object.keys(body).filter((key) => key.includes('same_sp_event_sequence'))).toEqual([]);
    expect(Object.keys(body)).toHaveLength(40);
    expect(body.p_claim_token).toBeNull();
    await new ConversationSemanticRuntimeRepository(api(rpc)).commitCallHalfWithFullSemanticChain({ ...half, claimToken: TOKEN }).catch(() => undefined);
    expect((rpc.mock.calls[1] as [string, Record<string, unknown>])[1].p_claim_token).toBe(TOKEN);
  });

  it('46. the commit body carries identity, coordinates, the five canonical payloads, provenance and BOTH exact input versions (current_sp, world identity; 0222) - no SP, sequence, from value, label or Home', async () => {
    const rpc = jest.fn().mockResolvedValue([COMMITTED]);
    await new ConversationSemanticRuntimeRepository(api(rpc)).commitFinalizedExchangeWithFullSemanticChain(REQUEST);
    const body = rpc.mock.calls[0][1] as Record<string, unknown>;
    // RE-ANCHORED by CTKL-01 T6-B (0226; declared): plus the claim token (null on the written request path).
    expect(body.p_claim_token).toBeNull();
    expect(Object.keys(body).sort()).toEqual([
      'p_assistant_batch_id', 'p_assistant_focus_units', 'p_assistant_lifecycle_units', 'p_assistant_live_focus_units', 'p_assistant_source_turn_id', 'p_assistant_thread_units', 'p_assistant_units',
      'p_claim_token',
      'p_continuity_evaluator_version', 'p_continuity_model', 'p_continuity_policy_version', 'p_continuity_prompt_version', 'p_continuity_provider', 'p_continuity_schema_version',
      'p_evaluator_version', 'p_expected_current_sp', 'p_expected_world_thread_identity_version',
      'p_focus_evaluator_version', 'p_focus_model', 'p_focus_policy_version', 'p_focus_prompt_version', 'p_focus_provider', 'p_focus_schema_version',
      'p_lf_reducer_version', 'p_lifecycle_reducer_version', 'p_policy_version', 'p_segmentation_model', 'p_segmentation_prompt_version', 'p_segmentation_provider', 'p_session_id',
      'p_thread_evaluator_version', 'p_thread_model', 'p_thread_policy_version', 'p_thread_prompt_version', 'p_thread_provider', 'p_thread_schema_version',
      'p_user_batch_id', 'p_user_focus_units', 'p_user_id', 'p_user_lifecycle_units', 'p_user_live_focus_units', 'p_user_source_turn_id', 'p_user_thread_units', 'p_user_units',
    ]);
    expect(body.p_lf_reducer_version).toBe('live-focus-reducer-v1');
    const wire = JSON.stringify(body);
    // RE-ANCHORED by CTKL-01 Addendum D (0222; declared): no Same-SP sequence of any name crosses the wire any more.
    for (const forbidden of ['p_sp', 'p_session_position', 'p_same_sp_event_sequence', 'same_sp_event_sequence', 'p_live_head', 'p_live_focus_kind', 'from_kind', 'placement', 'home_', 'label', 'expected_live_focus']) {
      expect(forbidden in body).toBe(false);
      expect(wire.includes(forbidden)).toBe(false);
    }
  });

  it('47. ONLY the two exact 40001 tokens become the two typed domain errors; LF adds no third stale authority', async () => {
    const focusStale = new DataApiError(500, { databaseCode: '40001', databaseMessage: 'STALE_CONVERSATIONAL_FOCUS_CONTEXT' });
    await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(focusStale))).commitFinalizedExchangeWithFullSemanticChain(REQUEST))
      .rejects.toBeInstanceOf(StaleConversationalFocusContextError);
    const identityStale = new DataApiError(500, { databaseCode: '40001', databaseMessage: 'STALE_THREAD_IDENTITY_CONTEXT' });
    await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(identityStale))).commitFinalizedExchangeWithFullSemanticChain(REQUEST))
      .rejects.toBeInstanceOf(StaleThreadIdentityContextError);
    await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(identityStale))).readIdentityDossierPage({ userId: USER, expectedWorldThreadIdentityVersion: 0, afterThreadId: null, limit: 32 }))
      .rejects.toBeInstanceOf(StaleThreadIdentityContextError);
    for (const notStale of [
      new DataApiError(500, { databaseCode: '40001', databaseMessage: 'could not serialize access due to concurrent update' }),
      new DataApiError(500, { databaseCode: '40001', databaseMessage: 'STALE_LIVE_FOCUS_CONTEXT' }),
      new DataApiError(500, { databaseCode: '55000', databaseMessage: 'FULL_SEMANTIC_BATCH_INTEGRITY' }),
      new DataApiError(500, { databaseCode: '22023', databaseMessage: 'LIVE_FOCUS_NOT_CANONICAL' }),
      new DataApiError(500, { databaseCode: '40001', databaseMessage: 'wrapped: STALE_THREAD_IDENTITY_CONTEXT' }),
      new Error('STALE_CONVERSATIONAL_FOCUS_CONTEXT 40001'),
    ]) {
      await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(notStale))).commitFinalizedExchangeWithFullSemanticChain(REQUEST)).rejects.toBe(notStale);
    }
  });

  it('47b. PROD-RETRY-01: the FINAL coordinator and the dossier page answer PT409 (migration 0150); both tokens map exactly as under 40001', async () => {
    const focusStale = new DataApiError(409, { databaseCode: 'PT409', databaseMessage: 'STALE_CONVERSATIONAL_FOCUS_CONTEXT' });
    await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(focusStale))).commitFinalizedExchangeWithFullSemanticChain(REQUEST))
      .rejects.toBeInstanceOf(StaleConversationalFocusContextError);
    const identityStale = new DataApiError(409, { databaseCode: 'PT409', databaseMessage: 'STALE_THREAD_IDENTITY_CONTEXT' });
    await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(identityStale))).commitFinalizedExchangeWithFullSemanticChain(REQUEST))
      .rejects.toBeInstanceOf(StaleThreadIdentityContextError);
    await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(identityStale))).readIdentityDossierPage({ userId: USER, expectedWorldThreadIdentityVersion: 0, afterThreadId: null, limit: 32 }))
      .rejects.toBeInstanceOf(StaleThreadIdentityContextError);
    for (const notStale of [
      new DataApiError(409, { databaseCode: 'PT409', databaseMessage: 'STALE_LIVE_FOCUS_CONTEXT' }),
      new DataApiError(409, { databaseCode: 'PT409', databaseMessage: 'AI_PROVIDER_CALL_IDENTITY_CONFLICT' }),
      new DataApiError(409, { databaseCode: 'PT409', databaseMessage: 'wrapped: STALE_THREAD_IDENTITY_CONTEXT' }),
      new DataApiError(409, { databaseCode: 'PT409' }),
      new DataApiError(409, { databaseCode: 'pt409', databaseMessage: 'STALE_THREAD_IDENTITY_CONTEXT' }),
      new DataApiError(409, { databaseCode: ' PT409', databaseMessage: 'STALE_THREAD_IDENTITY_CONTEXT' }),
      // PostgREST also answers 23505 with HTTP 409: the status alone is never the stale condition.
      new DataApiError(409, { databaseCode: '23505', databaseMessage: 'STALE_THREAD_IDENTITY_CONTEXT' }),
      new DataApiError(409, { databaseMessage: 'STALE_THREAD_IDENTITY_CONTEXT' }),
      new DataApiError(409),
    ]) {
      await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(notStale))).commitFinalizedExchangeWithFullSemanticChain(REQUEST)).rejects.toBe(notStale);
    }
  });

  it('47c. CTKL-01 T6-B (0226): the fenced commits carry the worker\'s claim token and type their two refusals as order refusals, nothing written', async () => {
    const rpc = jest.fn().mockResolvedValue([COMMITTED]);
    await new ConversationSemanticRuntimeRepository(api(rpc)).commitFinalizedExchangeWithFullSemanticChain({ ...REQUEST, claimToken: TOKEN });
    expect((rpc.mock.calls[0] as [string, Record<string, unknown>])[1].p_claim_token).toBe(TOKEN);
    for (const [message, reason] of [['CALL_ANALYSIS_NOT_HOLDER', 'NOT_HOLDER'], ['EXCHANGE_OUT_OF_ORDER', 'OUT_OF_ORDER']] as const) {
      const refused = new DataApiError(500, { databaseCode: '55000', databaseMessage: message });
      const exchange = new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(refused))).commitFinalizedExchangeWithFullSemanticChain(REQUEST);
      await expect(exchange).rejects.toBeInstanceOf(CallHalfOrderError);
      await expect(exchange).rejects.toMatchObject({ reason });
    }
    const notHolder = new DataApiError(500, { databaseCode: '55000', databaseMessage: 'CALL_ANALYSIS_NOT_HOLDER' });
    const half = new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(notHolder))).commitCallHalfWithFullSemanticChain({ ...REQUEST, units: [], callId: 'c', callTurnIndex: 1, half: 'USER', sourceTurnId: 't', batchId: 'b' } as unknown as CommitCallHalfWithFullSemanticChainRequest);
    await expect(half).rejects.toMatchObject({ name: 'CallHalfOrderError', reason: 'NOT_HOLDER' });
    // Anything else keeps its own meaning: another code, or the same text under another code.
    for (const other of [new DataApiError(500, { databaseCode: '22023', databaseMessage: 'CALL_ANALYSIS_NOT_HOLDER' }), new DataApiError(500, { databaseCode: '55000', databaseMessage: 'FULL_SEMANTIC_BATCH_INTEGRITY' })]) {
      await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(other))).commitFinalizedExchangeWithFullSemanticChain(REQUEST)).rejects.toBe(other);
    }
  });

  it('47d. ISR-01 WP1.0 (0236): the write fence\'s refusal (55000 COGNITION_KNOWLEDGE_DISCARDED) is typed on both commits; any other text under 55000 is not', async () => {
    const discard = new DataApiError(500, { databaseCode: '55000', databaseMessage: 'COGNITION_KNOWLEDGE_DISCARDED' });
    await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(discard))).commitFinalizedExchangeWithFullSemanticChain(REQUEST))
      .rejects.toBeInstanceOf(CognitionKnowledgeDiscardedError);
    const half = { ...REQUEST, units: [], callId: 'c', callTurnIndex: 1, half: 'USER', sourceTurnId: 't', batchId: 'b' } as unknown as CommitCallHalfWithFullSemanticChainRequest;
    await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(discard))).commitCallHalfWithFullSemanticChain(half))
      .rejects.toBeInstanceOf(CognitionKnowledgeDiscardedError);
    for (const other of [new DataApiError(500, { databaseCode: '55000', databaseMessage: 'wrapped: COGNITION_KNOWLEDGE_DISCARDED' }), new DataApiError(500, { databaseCode: '22023', databaseMessage: 'COGNITION_KNOWLEDGE_DISCARDED' })]) {
      await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockRejectedValue(other))).commitFinalizedExchangeWithFullSemanticChain(REQUEST)).rejects.toBe(other);
    }
  });

  it('48. PostgREST JSON is never cast blindly: a malformed row fails closed as an integrity error', async () => {
    const badSnapshot = new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue([{ ...ABSENT, session_live_focus_kind: 'READING' }])));
    await expect(badSnapshot.readIntegratedBatchSnapshot({ sessionId: SESSION, userId: USER, sourceTurnId: TURN, batchId: BATCH })).rejects.toBeInstanceOf(ConversationSemanticIntegrityError);
    const baseBad = new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue([{ ...ABSENT, batch_exists: 'yes' }])));
    await expect(baseBad.readIntegratedBatchSnapshot({ sessionId: SESSION, userId: USER, sourceTurnId: TURN, batchId: BATCH })).rejects.toBeInstanceOf(ConversationThreadIntegrityError);
    const lifecycleBad = new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue([{ ...ABSENT, thread_semantic_batch_exists: 'yes' }])));
    await expect(lifecycleBad.readIntegratedBatchSnapshot({ sessionId: SESSION, userId: USER, sourceTurnId: TURN, batchId: BATCH })).rejects.toBeInstanceOf(ConversationThreadLifecycleIntegrityError);
    const empty = new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue([])));
    await expect(empty.readRuntimeContext({ sessionId: SESSION, userId: USER })).rejects.toBeInstanceOf(ConversationSemanticIntegrityError);
    const badCommit = new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue([{ ...COMMITTED, live_focus_kind: 'THREAD' }])));
    await expect(badCommit.commitFinalizedExchangeWithFullSemanticChain(REQUEST)).rejects.toBeInstanceOf(ConversationSemanticIntegrityError);
    const partial = new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue([{ ...ABSENT, batch_exists: true, thread_capture_state: 'PARTIAL', thread_semantic_capture_state: 'PARTIAL', full_semantic_capture_state: 'PARTIAL' }])));
    expect((await partial.readIntegratedBatchSnapshot({ sessionId: SESSION, userId: USER, sourceTurnId: TURN, batchId: BATCH })).full_semantic_capture_state).toBe('PARTIAL');
  });

  it('49. the repository is a plain class over the service-role channel, with no Nest lifecycle and no authenticated token', () => {
    const repository = new ConversationSemanticRuntimeRepository(api(jest.fn()));
    expect(Object.getPrototypeOf(repository).constructor.name).toBe('ConversationSemanticRuntimeRepository');
    expect((Reflect as { getOwnMetadataKeys?: (target: unknown) => unknown[] }).getOwnMetadataKeys?.(ConversationSemanticRuntimeRepository) ?? []).toEqual([]);
    for (const method of ['readIntegratedBatchSnapshot', 'readRuntimeContext', 'readIdentityDossierPage', 'commitFinalizedExchangeWithFullSemanticChain'] as const) {
      expect(typeof repository[method]).toBe('function');
    }
  });
});

describe('INTEL-RECOVERY-01 completion round: the three 0210 commands', () => {
  const T1 = '11111111-1111-4111-8111-111111111111';
  const T2 = '22222222-2222-4222-8222-222222222222';
  const row = (id: string, role: 'USER' | 'ASSISTANT', source: string | null) => ({
    id, session_id: SESSION, role, status: 'COMPLETED', content: 'x', processing_path: 'FAST', routing_reason: 'r', source_turn_id: source,
    idempotency_key: null, created_at: 'now', updated_at: 'now', completed_at: 'now',
  });

  it('records an understanding at its committed position, with the prompt version of the judgement that understood it, ids only (C1 / C2 / D1)', async () => {
    const rpc = jest.fn().mockResolvedValue('RECORDED');
    await new ConversationSemanticRuntimeRepository(api(rpc)).recordThreadUnderstanding({
      userId: USER, threadId: T1, topicName: 'فكرة فتح الكافيه', relations: [{ relatedThreadId: T2, relation: 'PART_OF' }],
      sessionId: SESSION, sp: 4, promptVersion: 'thread-establishment-evidence-path-deepseek-v2',
    });
    expect(rpc).toHaveBeenCalledWith('server_record_thread_semantic_knowledge_v1', {
      p_user_id: USER, p_thread_id: T1, p_topic_name: 'فكرة فتح الكافيه', p_relations: [{ relatedThreadId: T2, relation: 'PART_OF' }],
      p_prompt_version: 'thread-establishment-evidence-path-deepseek-v2', p_session_id: SESSION, p_sp: 4,
    });
  });

  it('reads the current relations among the given Threads (D1); fewer than two Threads read nothing; an unknown kind is an integrity failure', async () => {
    const rpc = jest.fn().mockResolvedValue([{ thread_id: T1, related_thread_id: T2, relation: 'CONTAINS', understood_session_id: SESSION, understood_sp: 4 }]);
    const repository = new ConversationSemanticRuntimeRepository(api(rpc));
    expect(await repository.readThreadRelations({ userId: USER, threadIds: [T1, T2] })).toEqual([{ threadId: T1, relatedThreadId: T2, relation: 'CONTAINS' }]);
    expect(rpc).toHaveBeenCalledWith('server_read_thread_relations_v1', { p_user_id: USER, p_thread_ids: [T1, T2], p_as_of_session_id: null, p_as_of_sp: null });
    expect(await repository.readThreadRelations({ userId: USER, threadIds: [T1] })).toEqual([]);
    expect(rpc).toHaveBeenCalledTimes(1);
    const withdrawn = new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue([{ thread_id: T1, related_thread_id: T2, relation: 'NOT_RELATED' }])));
    await expect(withdrawn.readThreadRelations({ userId: USER, threadIds: [T1, T2] })).rejects.toBeInstanceOf(ConversationSemanticIntegrityError);
  });

  it('reads the unanalysed written exchanges as ordered USER / ASSISTANT pairs; an unpaired turn is an integrity failure (C3)', async () => {
    const rpc = jest.fn().mockResolvedValue([row('u1', 'USER', null), row('a1', 'ASSISTANT', 'u1'), row('u2', 'USER', null), row('a2', 'ASSISTANT', 'u2')]);
    const pairs = await new ConversationSemanticRuntimeRepository(api(rpc)).readUnanalysedWrittenExchanges({ userId: USER, sessionId: SESSION, beforeUserTurnId: 'u3' });
    expect(rpc).toHaveBeenCalledWith('server_read_unanalysed_written_exchanges_v1', { p_user_id: USER, p_session_id: SESSION, p_before_user_turn_id: 'u3' });
    expect(pairs.map((p) => [p.userTurn.id, p.assistantTurn.id, p.stranded])).toEqual([['u1', 'a1', false], ['u2', 'a2', false]]);
    // D2: the reader's flag travels on the pair, never on a turn.
    const flagged = await new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue([
      { ...row('u1', 'USER', null), stranded: true }, { ...row('a1', 'ASSISTANT', 'u1'), stranded: true },
    ]))).readUnanalysedWrittenExchanges({ userId: USER, sessionId: SESSION, beforeUserTurnId: 'u3' });
    expect(flagged.map((p) => p.stranded)).toEqual([true]);
    expect('stranded' in flagged[0].userTurn || 'stranded' in flagged[0].assistantTurn).toBe(false);
    const unpaired = new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue([row('u1', 'USER', null)])));
    await expect(unpaired.readUnanalysedWrittenExchanges({ userId: USER, sessionId: SESSION, beforeUserTurnId: 'u3' })).rejects.toBeInstanceOf(ConversationSemanticIntegrityError);
  });

  it('CTKL-01 T6-B R3 (B5): reads a written exchange\'s queue state through 0226\'s read (ids only); an unknown answer is an integrity failure', async () => {
    for (const state of ['NONE', 'PENDING', 'CLAIMED', 'RETRY_WAIT', 'PARKED', 'COMPLETE', 'ABANDONED_INTEGRITY'] as const) {
      const rpc = jest.fn().mockResolvedValue(state);
      expect(await new ConversationSemanticRuntimeRepository(api(rpc)).readTextExchangeAnalysisState({ userId: USER, sessionId: SESSION, userTurnId: 'u1' })).toBe(state);
      expect(rpc).toHaveBeenCalledWith('server_read_text_exchange_analysis_state_v1', { p_user_id: USER, p_session_id: SESSION, p_user_turn_id: 'u1' });
    }
    for (const bad of ['DONE', null, 1]) {
      await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue(bad))).readTextExchangeAnalysisState({ userId: USER, sessionId: SESSION, userTurnId: 'u1' }))
        .rejects.toBeInstanceOf(ConversationSemanticIntegrityError);
    }
  });

  it('reads a turn\'s failure history as a count and a class; a malformed answer is an integrity failure (C3)', async () => {
    const rpc = jest.fn().mockResolvedValue([{ paid_failures: 3, latest_class: 'PROVIDER_TIMEOUT' }]);
    expect(await new ConversationSemanticRuntimeRepository(api(rpc)).readSemanticFailureHistory({ userId: USER, sourceTurnId: 'u1' }))
      .toEqual({ paidFailures: 3, latestClass: 'PROVIDER_TIMEOUT' });
    expect(rpc).toHaveBeenCalledWith('server_read_semantic_failure_history_v1', { p_user_id: USER, p_source_turn_id: 'u1' });
    for (const bad of [[], [{ paid_failures: -1, latest_class: null }], [{ paid_failures: '3', latest_class: null }]]) {
      await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue(bad))).readSemanticFailureHistory({ userId: USER, sourceTurnId: 'u1' }))
        .rejects.toBeInstanceOf(ConversationSemanticIntegrityError);
    }
  });
});

// ISR-01 B-6.1 (migration 0258): the precheck before any provider request is mode-aware - 0236's evidence fence, then the
// stop of the present interpretation writer (INTERPRETATION ACTIVE / HELD answers DISCARD_LEGACY_WRITER_STOPPED).
describe('ISR-01 B-6.1: the interpretation precheck asks the mode-aware fence', () => {
  it('names INTERPRETATION and the de-duplicated evidence; answers the database outcome; anything else is UNAVAILABLE', async () => {
    const rpc = jest.fn().mockResolvedValue('DISCARD_LEGACY_WRITER_STOPPED');
    await expect(new ConversationSemanticRuntimeRepository(api(rpc)).readCognitionEvidence({ userId: USER, evidenceIds: [TURN, TURN] }))
      .resolves.toBe('DISCARD_LEGACY_WRITER_STOPPED');
    expect(rpc).toHaveBeenCalledWith('server_cognition_legacy_evidence_v1', { p_user_id: USER, p_responsibility: 'INTERPRETATION', p_evidence_ids: [TURN] });
    await expect(new ConversationSemanticRuntimeRepository(api(jest.fn().mockResolvedValue(null))).readCognitionEvidence({ userId: USER, evidenceIds: [TURN] }))
      .resolves.toBe('UNAVAILABLE');
  });
});
