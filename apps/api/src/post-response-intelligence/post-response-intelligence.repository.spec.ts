import { PostResponseIntelligenceRepository } from './post-response-intelligence.repository';

// Focused transport contract for the migration-0038 Information Gap sync
// boundary: exactly one narrow service-role RPC carrying only the execution
// identity, a strictly parsed typed result, and sanitized failures. No user
// token, user ID, target list, version, missing code or Question text ever
// leaves the process.
describe('PostResponseIntelligenceRepository.syncInformationGaps', () => {
  const executionId = '10000000-0000-4000-8000-000000000005';
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://database.example.test/';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
  });

  const respond = (body: unknown, ok = true) => {
    const mock = jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => body });
    globalThis.fetch = mock as unknown as typeof fetch;
    return mock;
  };

  it('POSTs only the execution identity to the exact narrow RPC with service-role authority', async () => {
    const mock = respond({ status: 'NO_INFORMATION_GAPS', gaps: [] });
    await expect(new PostResponseIntelligenceRepository().syncInformationGaps(executionId))
      .resolves.toEqual({ status: 'NO_INFORMATION_GAPS', gaps: [] });
    expect(mock).toHaveBeenCalledTimes(1);
    const [url, init] = mock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe('https://database.example.test/rest/v1/rpc/sync_post_response_information_gaps_v1');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ p_execution_id: executionId });
    expect(init.headers.apikey).toBe('service-role-test-key');
    expect(init.headers.Authorization).toBe('Bearer service-role-test-key');
    const serialized = JSON.stringify({ url, body: init.body, headers: init.headers });
    expect(serialized).not.toMatch(/user_id|hypothesis|target_version|missing_information|question|token|jwt/iu);
  });

  it('returns the strictly parsed typed result for a canonical gap payload', async () => {
    const gaps = [{
      ordinal: 1,
      informationGapId: '20000000-0000-4000-8000-000000000001',
      hypothesisId: '30000000-0000-4000-8000-000000000001',
      targetVersion: 2,
      missingInformationCode: 'UNVERIFIED_ASSUMPTIONS',
    }];
    respond({ status: 'INFORMATION_GAPS_AVAILABLE', gaps });
    await expect(new PostResponseIntelligenceRepository().syncInformationGaps(executionId))
      .resolves.toEqual({ status: 'INFORMATION_GAPS_AVAILABLE', gaps });
  });

  it('returns the bounded QUARANTINED result instead of throwing', async () => {
    respond({ status: 'QUARANTINED', reason: 'SOURCE_INTEGRITY_FAILURE' });
    await expect(new PostResponseIntelligenceRepository().syncInformationGaps(executionId))
      .resolves.toEqual({ status: 'QUARANTINED', reason: 'SOURCE_INTEGRITY_FAILURE' });
  });

  it.each([
    ['an unknown status', { status: 'GAPS_READY', gaps: [] }],
    ['an unparseable gap entry', { status: 'INFORMATION_GAPS_AVAILABLE', gaps: [{ ordinal: 1 }] }],
    ['a bare boolean', true],
  ])('never trusts HTTP 2xx alone: %s is a sanitized failure', async (_label, body) => {
    respond(body);
    await expect(new PostResponseIntelligenceRepository().syncInformationGaps(executionId))
      .rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
  });

  it('sanitizes a non-2xx response', async () => {
    respond({ message: 'permission denied for function sync_post_response_information_gaps_v1' }, false);
    await expect(new PostResponseIntelligenceRepository().syncInformationGaps(executionId))
      .rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
  });

  it('sanitizes a transport-level failure', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED 10.0.0.1:5432')) as unknown as typeof fetch;
    await expect(new PostResponseIntelligenceRepository().syncInformationGaps(executionId))
      .rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
  });

  it('fails closed when the service-role configuration is absent', async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const mock = respond({ status: 'NO_INFORMATION_GAPS', gaps: [] });
    await expect(new PostResponseIntelligenceRepository().syncInformationGaps(executionId))
      .rejects.toThrow('POST_RESPONSE_DATABASE_DISABLED');
    expect(mock).not.toHaveBeenCalled();
  });
});

// S8A-03 CP2: the ONE atomic capture command (v1 0171, v2 0172; v3 0173 since Open Understanding, CP2 amendment §10).
// Parallel arrays only (no jsonb argument on a Memory writer); the database derives the owner from the execution.
describe('PostResponseIntelligenceRepository.completeUnderstandingCapture', () => {
  const executionId = '10000000-0000-4000-8000-000000000005';
  const originalFetch = globalThis.fetch;
  const saved = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
  beforeEach(() => { process.env.SUPABASE_URL = 'https://database.example.test/'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key'; });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (saved.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = saved.url;
    if (saved.key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = saved.key;
  });
  const respond = (body: unknown, ok = true) => {
    const mock = jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => body });
    globalThis.fetch = mock as unknown as typeof fetch;
    return mock;
  };
  const command = {
    items: [{ memoryId: 'a1', type: 'PERSONAL_FACT' as const, content: 'أنا ساكن في المعادي.', importance: 0.65, expiresAt: null, slot: 'RESIDENCE' as const,
      temporal: 'CURRENT' as const, subject: 'SELF' as const, personName: null, personRelation: null, terms: ['ساكن', 'معاد'] },
    { memoryId: 'a2', type: 'PERSONAL_FACT' as const, content: 'سلمى بقت مدرسة إنجليزي.', importance: 0.65, expiresAt: null, slot: null,
      temporal: 'CURRENT' as const, subject: 'OTHER' as const, personName: 'سلمى', personRelation: 'مراتي', terms: ['مدرس'] }],
    index: [{ memoryId: 'b2', slot: null, temporal: 'CURRENT' as const, terms: ['شغل'] }],
    reaffirmed: ['c3'],
    ended: ['d4'],
    forget: ['e5'],
    corrections: [{ targetMemoryId: 'f6', memoryId: 'g7', type: 'PERSONAL_FACT' as const, content: 'ليلى عندها 8 سنين.', importance: 0.65, slot: null,
      temporal: 'CURRENT' as const, terms: ['ليلى'] }],
    audit: [{ part: 'fact' as const, index: 0, verdict: 'KEPT' }],
  };

  it('sends one service-role RPC with aligned parallel arrays, person labels, forget / correct and the flattened terms', async () => {
    const fetchMock = respond('COMPLETED');
    await expect(new PostResponseIntelligenceRepository().completeUnderstandingCapture(executionId, command)).resolves.toBe('COMPLETED');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    // RE-ANCHORED by S8B-03 (CP1, E6): the v4 command (v3 is its wrapper), with the typed confirmations (none here).
    expect(url).toBe('https://database.example.test/rest/v1/rpc/complete_post_response_personal_capture_v4');
    expect(JSON.parse(init.body)).toEqual({
      p_execution_id: executionId, p_memory_ids: ['a1', 'a2'], p_types: ['PERSONAL_FACT', 'PERSONAL_FACT'],
      p_contents: ['أنا ساكن في المعادي.', 'سلمى بقت مدرسة إنجليزي.'], p_importances: [0.65, 0.65], p_expires_at: [null, null],
      p_slots: ['RESIDENCE', null], p_temporals: ['CURRENT', 'CURRENT'], p_subjects: ['SELF', 'OTHER'],
      p_person_names: [null, 'سلمى'], p_person_relations: [null, 'مراتي'], p_index_memory_ids: ['b2'],
      p_index_slots: [null], p_index_temporals: ['CURRENT'], p_term_memory_ids: ['a1', 'a1', 'a2', 'b2', 'g7'], p_terms: ['ساكن', 'معاد', 'مدرس', 'شغل', 'ليلى'],
      p_reaffirmed_memory_ids: ['c3'], p_ended_memory_ids: ['d4'], p_forget_memory_ids: ['e5'],
      p_correct_memory_ids: ['f6'], p_correct_new_ids: ['g7'], p_correct_types: ['PERSONAL_FACT'], p_correct_contents: ['ليلى عندها 8 سنين.'],
      p_correct_importances: [0.65], p_correct_slots: [null], p_correct_temporals: ['CURRENT'], p_confirmed_memory_ids: [],
    });
    // No identity the database derives itself, no address form (not adopted), and the content-free audit never leaves the API.
    expect(JSON.parse(init.body)).not.toHaveProperty('p_user_id');
    expect(init.body).not.toMatch(/address|audit|KEPT/u);
  });

  it('maps NO_OP and fails closed on any other answer or transport failure', async () => {
    respond('NO_OP');
    await expect(new PostResponseIntelligenceRepository().completeUnderstandingCapture(executionId, command)).resolves.toBe('NO_OP');
    for (const [body, ok] of [[true, true], [null, true], ['COMPLETED', false]] as const) {
      respond(body, ok);
      await expect(new PostResponseIntelligenceRepository().completeUnderstandingCapture(executionId, command)).rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
    }
  });
});

// CTKL-01 Step B (0213, D-CTKL-10 Option R): a validated plan that carries the authorized Reading relations records them
// FIRST, while the candidate claim is still open, then runs the pinned grounded completion; a plan without them is the
// pinned one call; a proposal the database does not take stops before the completion.
describe('PostResponseIntelligenceRepository.completeCandidateProvider', () => {
  const executionId = '10000000-0000-4000-8000-000000000005';
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  beforeEach(() => { process.env.SUPABASE_URL = 'https://database.example.test/'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key'; });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
  });
  const candidate = {
    hypothesisId: '30000000-0000-4000-8000-000000000001', statement: 'You push harder at the end of the month.', type: 'BEHAVIORAL' as const, domain: 'WORK' as const,
    scope: 'CONVERSATION_SESSION:20000000-0000-4000-8000-000000000002', supportingEvidenceIds: ['memory:30000000-0000-4000-8000-000000000003'],
    contradictingEvidenceIds: [], assumptions: [], disconfirmingConditions: [],
  };
  const grounding = [{ hypothesisId: candidate.hypothesisId, handles: [] }];
  const relationships = [{ hypothesisId: candidate.hypothesisId, relatedReadingIds: ['30000000-0000-4000-8000-000000000002'] }];
  const answering = (value: boolean) => { const mock = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => value }); globalThis.fetch = mock as unknown as typeof fetch; return mock; };
  const calls = (mock: jest.Mock) => mock.mock.calls.map(([url, init]) => [String(url).split('/rest/v1/')[1], JSON.parse((init as RequestInit).body as string)]);

  it('records the relations before the grounded completion, and only when the plan carries them', async () => {
    const mock = answering(true);
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding, readingRelationships: relationships })).resolves.toBe(true);
    expect(calls(mock)).toEqual([
      ['rpc/propose_post_response_reading_relationships_v1', { p_execution_id: executionId, p_relationships: relationships }],
      ['rpc/complete_post_response_grounded_candidates_v1', { p_execution_id: executionId, p_result_code: 'VALIDATED_CANDIDATES', p_result_payload: [candidate], p_subject_grounding: grounding }],
    ]);
    mock.mockClear();
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding })).resolves.toBe(true);
    expect(calls(mock).map(([rpc]) => rpc)).toEqual(['rpc/complete_post_response_grounded_candidates_v1']);
    mock.mockClear();
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'NO_ACCEPTED_CANDIDATES' })).resolves.toBe(true);
    expect(calls(mock)).toEqual([['rpc/complete_post_response_candidate_provider_effect_v1', { p_execution_id: executionId, p_result_code: 'NO_ACCEPTED_CANDIDATES', p_result_payload: null }]]);
  });

  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214): the Retrieval Keys proposal is recorded the same way, after the relations and
  // before the grounded completion; refused, nothing becomes durable.
  it('CTKL-01 0214: records the Retrieval Keys proposal before the grounded completion, and stops when it is refused', async () => {
    const keys = [{ hypothesisId: candidate.hypothesisId, retrievalKeys: ['month end'], retrievalTerms: ['push', 'harder', 'month', 'end'] }];
    const mock = answering(true);
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding, readingRelationships: relationships, readingRetrievalKeys: keys })).resolves.toBe(true);
    expect(calls(mock)).toEqual([
      ['rpc/propose_post_response_reading_relationships_v1', { p_execution_id: executionId, p_relationships: relationships }],
      ['rpc/propose_post_response_reading_retrieval_keys_v1', { p_execution_id: executionId, p_proposal: keys }],
      ['rpc/complete_post_response_grounded_candidates_v1', { p_execution_id: executionId, p_result_code: 'VALIDATED_CANDIDATES', p_result_payload: [candidate], p_subject_grounding: grounding }],
    ]);
    const refused = answering(false);
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding, readingRetrievalKeys: keys })).resolves.toBe(false);
    expect(calls(refused).map(([rpc]) => rpc)).toEqual(['rpc/propose_post_response_reading_retrieval_keys_v1']);
  });

  it('a proposal the database does not take stops before the completion: nothing becomes durable without its relations', async () => {
    const mock = answering(false);
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding, readingRelationships: relationships })).resolves.toBe(false);
    expect(calls(mock).map(([rpc]) => rpc)).toEqual(['rpc/propose_post_response_reading_relationships_v1']);
  });
});

// CTKL-01 AEA (S3 + M3; migration 0220): the readiness port, asked before the ledger acquire.
describe('PostResponseIntelligenceRepository.readiness', () => {
  const USER = '00000000-0000-4000-8000-000000000001';
  const SESSION = '00000000-0000-4000-8000-000000000002';
  const TURN = '00000000-0000-4000-8000-000000000003';
  const PREDECESSOR = '00000000-0000-4000-8000-000000000004';
  const originalFetch = globalThis.fetch;
  beforeEach(() => { process.env.SUPABASE_URL = 'https://database.example.test/'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key'; });
  afterEach(() => { globalThis.fetch = originalFetch; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; });
  const respond = (body: unknown, ok = true) => {
    const mock = jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => body });
    globalThis.fetch = mock as unknown as typeof fetch;
    return mock;
  };

  it('POSTs the subject identities only to server_post_response_readiness_v1 and parses the one row', async () => {
    const mock = respond([{ frontier: 'ESTABLISHED', pending_predecessor_turn_id: null }]);
    await expect(new PostResponseIntelligenceRepository().readiness(USER, SESSION, TURN)).resolves.toEqual({ frontier: 'ESTABLISHED', pendingPredecessorTurnId: null });
    const [url, init] = mock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://database.example.test/rest/v1/rpc/server_post_response_readiness_v1');
    expect(JSON.parse(init.body as string)).toEqual({ p_user_id: USER, p_session_id: SESSION, p_source_turn_id: TURN });
    respond([{ frontier: 'NOT_ESTABLISHED', pending_predecessor_turn_id: PREDECESSOR }]);
    await expect(new PostResponseIntelligenceRepository().readiness(USER, SESSION, TURN)).resolves.toEqual({ frontier: 'NOT_ESTABLISHED', pendingPredecessorTurnId: PREDECESSOR });
    respond([{ frontier: 'NEVER', pending_predecessor_turn_id: null }]);
    await expect(new PostResponseIntelligenceRepository().readiness(USER, SESSION, TURN)).resolves.toEqual({ frontier: 'NEVER', pendingPredecessorTurnId: null });
  });

  it('fails closed on anything but exactly one well-formed row, and on a transport failure', async () => {
    for (const body of [[], null, {}, [{ frontier: 'ESTABLISHED', pending_predecessor_turn_id: null }, { frontier: 'ESTABLISHED', pending_predecessor_turn_id: null }],
      [{ frontier: 'READY', pending_predecessor_turn_id: null }], [{ frontier: 'ESTABLISHED' }], [{ frontier: 'ESTABLISHED', pending_predecessor_turn_id: 'not-a-uuid' }],
      [{ frontier: null, pending_predecessor_turn_id: null }], [null]]) {
      respond(body);
      await expect(new PostResponseIntelligenceRepository().readiness(USER, SESSION, TURN)).rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
    }
    respond({}, false);
    await expect(new PostResponseIntelligenceRepository().readiness(USER, SESSION, TURN)).rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
  });
});

// CTKL-01 AEA (M1): exactly the seven clock-advancing post-response write RPCs run inside the short session write lease.
describe('the session write lease wraps exactly the seven clock-advancing post-response writes', () => {
  const { readFileSync } = jest.requireActual<typeof import('node:fs')>('node:fs');
  const { join } = jest.requireActual<typeof import('node:path')>('node:path');
  const wrapped = (file: string) => [...readFileSync(join(__dirname, file), 'utf8').matchAll(/withSessionWriteLease\(\s*\(\)\s*=>\s*this\.(?:booleanRpc|request)<?[^(]*\(\s*'(?:rpc\/)?([a-z0-9_]+)'/gu)].map(match => match[1]);
  const calls = (file: string) => (readFileSync(join(__dirname, file), 'utf8').match(/withSessionWriteLease\(/gu) ?? []).length;

  it('five in the post-response repository, two in the background data API, and no other call of the guard there', () => {
    expect(wrapped('post-response-intelligence.repository.ts').sort()).toEqual([
      'complete_post_response_personal_capture_v4', 'execute_post_response_confidence_batch_v1', 'execute_post_response_hypothesis_update_batch_v1',
      'persist_post_response_hypothesis_generation_v1', 'sync_post_response_information_gaps_v1',
    ]);
    expect(calls('post-response-intelligence.repository.ts')).toBe(5);
    expect(wrapped('../background-intelligence/background-intelligence-data-api.service.ts').sort()).toEqual([
      'background_record_memory_v1', 'background_reevaluate_withdrawn_hypothesis_evidence_v2',
    ]);
    expect(calls('../background-intelligence/background-intelligence-data-api.service.ts')).toBe(2);
  });

  it('inside a live-call dispatch scope the write runs between the acquire and the holder-fenced release', async () => {
    const { runWithPostResponseSession } = jest.requireActual<typeof import('../live-analysis/session-write-lease')>('../live-analysis/session-write-lease');
    process.env.SUPABASE_URL = 'https://database.example.test/'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key';
    const order: string[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async (url: string) => { order.push(String(url).split('/rpc/')[1]); return { ok: true, status: 200, json: async () => true }; }) as unknown as typeof fetch;
    const rpc = jest.fn(async (name: string) => { order.push(name); return [{ outcome: name.startsWith('server_acquire') ? 'ACQUIRED' : 'RELEASED' }]; });
    try {
      await expect(runWithPostResponseSession({ userId: '00000000-0000-4000-8000-000000000001', sessionId: '00000000-0000-4000-8000-000000000002', transport: { rpc: rpc as never } },
        () => new PostResponseIntelligenceRepository().persistHypothesisGeneration('10000000-0000-4000-8000-000000000005'))).resolves.toBe(true);
      expect(order).toEqual(['server_acquire_session_semantic_write_lease_v1', 'persist_post_response_hypothesis_generation_v1', 'server_release_session_semantic_lease_v1']);
    } finally {
      globalThis.fetch = originalFetch; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }
  });
});
