import { PostResponseDatabaseError } from './post-response-database-error';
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
      temporal: 'CURRENT' as const, terms: ['ليلى'], personName: 'ليلى', personRelation: 'بنتي' },
    { targetMemoryId: 'h8', memoryId: 'i9', type: 'PERSONAL_FACT' as const, content: 'أنا ساكن في طنطا.', importance: 0.65, slot: 'RESIDENCE' as const,
      temporal: 'CURRENT' as const, terms: ['طنط'] }],
    audit: [{ part: 'fact' as const, index: 0, verdict: 'KEPT' }],
  };

  it('sends one service-role RPC with aligned parallel arrays, person labels, forget / correct and the flattened terms', async () => {
    const fetchMock = respond('COMPLETED');
    await expect(new PostResponseIntelligenceRepository().completeUnderstandingCapture(executionId, command, 3)).resolves.toBe('COMPLETED');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    // RE-ANCHORED by S8B-03 (CP1, E6): the v4 command (v3 is its wrapper), with the typed confirmations (none here).
    // RE-ANCHORED by CTKL-01 C-16 (0224): v5 = v4 run only by the attempt holding the claim (p_attempt).
    // RE-ANCHORED by CTKL-01 Task 6 D (0228, candidate): v6 = the fenced v4 plus each correction's verified person label
    // (NULL when the correction named nobody) and the coverage of the turn's compound Memory.
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4, Knowledge Integrity (0290; declared): v7 = v6 and, in the same
    // transaction, the provenance of what it wrote and the further records a correction replaces (p_lineage).
    expect(url).toBe('https://database.example.test/rest/v1/rpc/complete_post_response_personal_capture_v7');
    expect(JSON.parse(init.body)).toEqual({
      p_execution_id: executionId, p_memory_ids: ['a1', 'a2'], p_types: ['PERSONAL_FACT', 'PERSONAL_FACT'],
      p_contents: ['أنا ساكن في المعادي.', 'سلمى بقت مدرسة إنجليزي.'], p_importances: [0.65, 0.65], p_expires_at: [null, null],
      p_slots: ['RESIDENCE', null], p_temporals: ['CURRENT', 'CURRENT'], p_subjects: ['SELF', 'OTHER'],
      p_person_names: [null, 'سلمى'], p_person_relations: [null, 'مراتي'], p_index_memory_ids: ['b2'],
      p_index_slots: [null], p_index_temporals: ['CURRENT'], p_term_memory_ids: ['a1', 'a1', 'a2', 'b2', 'g7', 'i9'], p_terms: ['ساكن', 'معاد', 'مدرس', 'شغل', 'ليلى', 'طنط'],
      p_reaffirmed_memory_ids: ['c3'], p_ended_memory_ids: ['d4'], p_forget_memory_ids: ['e5'],
      p_correct_memory_ids: ['f6', 'h8'], p_correct_new_ids: ['g7', 'i9'], p_correct_types: ['PERSONAL_FACT', 'PERSONAL_FACT'],
      p_correct_contents: ['ليلى عندها 8 سنين.', 'أنا ساكن في طنطا.'], p_correct_importances: [0.65, 0.65], p_correct_slots: [null, 'RESIDENCE'],
      p_correct_temporals: ['CURRENT', 'CURRENT'], p_correct_person_names: ['ليلى', null], p_correct_person_relations: ['بنتي', null],
      p_confirmed_memory_ids: [], p_lineage: { sources: [], supersedes: [] }, p_attempt: 3,
    });
    // No identity the database derives itself, no address form (not adopted), and the content-free audit never leaves the API.
    expect(JSON.parse(init.body)).not.toHaveProperty('p_user_id');
    expect(init.body).not.toMatch(/address|audit|KEPT/u);
  });

  it('sends the provenance and the many-to-one targets in the SAME command, ids only; with a formation part, the formation command v2', async () => {
    const sourced = { ...command,
      items: [{ ...command.items[0], sources: { turnIds: ['t-1'], memoryIds: ['k-1'] } }, command.items[1]],
      corrections: [{ ...command.corrections[0], alsoTargetMemoryIds: ['x1', 'x2'], sources: { turnIds: [], memoryIds: ['f6'] } }, command.corrections[1]] };
    const lineage = { sources: [{ memoryId: 'a1', turnIds: ['t-1'], memoryIds: ['k-1'] }, { memoryId: 'g7', turnIds: [], memoryIds: ['f6'] }],
      supersedes: [{ memoryId: 'g7', targetIds: ['x1', 'x2'] }] };
    let fetchMock = respond('COMPLETED');
    await expect(new PostResponseIntelligenceRepository().completeUnderstandingCapture(executionId, sourced, 1)).resolves.toBe('COMPLETED');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://database.example.test/rest/v1/rpc/complete_post_response_personal_capture_v7');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).p_lineage).toEqual(lineage);
    const formation = { readings: [], moves: [], pendingOpen: [], pendingResolved: [], pendingDropped: [] };
    fetchMock = respond('COMPLETED');
    await expect(new PostResponseIntelligenceRepository().completeUnderstandingCapture(executionId, sourced, 1, formation as never)).resolves.toBe('COMPLETED');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://database.example.test/rest/v1/rpc/complete_post_response_knowledge_formation_v2');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect([body.p_lineage, body.p_formation]).toEqual([lineage, formation]);
  });

  it('maps NO_OP and fails closed on any other answer or transport failure', async () => {
    respond('NO_OP');
    await expect(new PostResponseIntelligenceRepository().completeUnderstandingCapture(executionId, command, 3)).resolves.toBe('NO_OP');
    for (const [body, ok] of [[true, true], [null, true], ['COMPLETED', false]] as const) {
      respond(body, ok);
      await expect(new PostResponseIntelligenceRepository().completeUnderstandingCapture(executionId, command, 3)).rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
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
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding, readingRelationships: relationships }, 3)).resolves.toBe(true);
    expect(calls(mock)).toEqual([
      ['rpc/propose_post_response_reading_relationships_v2', { p_execution_id: executionId, p_relationships: relationships, p_attempt: 3 }],
      ['rpc/complete_post_response_grounded_candidates_v2', { p_execution_id: executionId, p_result_code: 'VALIDATED_CANDIDATES', p_result_payload: [candidate], p_subject_grounding: grounding, p_attempt: 3 }],
    ]);
    mock.mockClear();
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding }, 3)).resolves.toBe(true);
    expect(calls(mock).map(([rpc]) => rpc)).toEqual(['rpc/complete_post_response_grounded_candidates_v2']);
    mock.mockClear();
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'NO_ACCEPTED_CANDIDATES' }, 3)).resolves.toBe(true);
    expect(calls(mock)).toEqual([['rpc/complete_post_response_candidate_provider_effect_v2', { p_execution_id: executionId, p_result_code: 'NO_ACCEPTED_CANDIDATES', p_result_payload: null, p_attempt: 3 }]]);
  });

  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214): the Retrieval Keys proposal is recorded the same way, after the relations and
  // before the grounded completion; refused, nothing becomes durable.
  it('CTKL-01 0214: records the Retrieval Keys proposal before the grounded completion, and stops when it is refused', async () => {
    const keys = [{ hypothesisId: candidate.hypothesisId, retrievalKeys: ['month end'], retrievalTerms: ['push', 'harder', 'month', 'end'] }];
    const mock = answering(true);
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding, readingRelationships: relationships, readingRetrievalKeys: keys }, 3)).resolves.toBe(true);
    expect(calls(mock)).toEqual([
      ['rpc/propose_post_response_reading_relationships_v2', { p_execution_id: executionId, p_relationships: relationships, p_attempt: 3 }],
      ['rpc/propose_post_response_reading_retrieval_keys_v2', { p_execution_id: executionId, p_proposal: keys, p_attempt: 3 }],
      ['rpc/complete_post_response_grounded_candidates_v2', { p_execution_id: executionId, p_result_code: 'VALIDATED_CANDIDATES', p_result_payload: [candidate], p_subject_grounding: grounding, p_attempt: 3 }],
    ]);
    const refused = answering(false);
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding, readingRetrievalKeys: keys }, 3)).resolves.toBe(false);
    expect(calls(refused).map(([rpc]) => rpc)).toEqual(['rpc/propose_post_response_reading_retrieval_keys_v2']);
  });

  it('a proposal the database does not take stops before the completion: nothing becomes durable without its relations', async () => {
    const mock = answering(false);
    await expect(new PostResponseIntelligenceRepository().completeCandidateProvider(executionId, { code: 'VALIDATED_CANDIDATES', candidates: [candidate], subjectGroundings: grounding, readingRelationships: relationships }, 3)).resolves.toBe(false);
    expect(calls(mock).map(([rpc]) => rpc)).toEqual(['rpc/propose_post_response_reading_relationships_v2']);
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

// CTKL-01 Addendum D (migration 0222): the analysis commits revalidate exactly their inputs, so post-response takes NO
// session lease at all - the 0220 short write lease was retired before shipping. The seven clock-advancing writes are plain
// single RPCs again (each still serializes on the Session clock row lock in the database).
describe('post-response takes no session lease: the seven clock-advancing writes are single RPCs', () => {
  const { readFileSync } = jest.requireActual<typeof import('node:fs')>('node:fs');
  const { join } = jest.requireActual<typeof import('node:path')>('node:path');
  const source = (file: string) => readFileSync(join(__dirname, file), 'utf8');

  it('neither the post-response repository nor the background data API names a session lease', () => {
    for (const file of ['post-response-intelligence.repository.ts', '../background-intelligence/background-intelligence-data-api.service.ts', 'post-response-intelligence-consumer.service.ts']) {
      expect(source(file)).not.toMatch(/withSessionWriteLease|runWithPostResponseSession|session-write-lease|semantic_write_lease|session_semantic_lease/u);
    }
    // RE-ANCHORED by CTKL-01 C-16 (0224): the fenced v5 / v2 commands (each runs the earlier command inside the owner fence);
    // the Information Gap synchronization keeps QIR-006's stable v1 entry point (idempotent, deliberately unfenced).
    // RE-ANCHORED by CTKL-01 Task 6 D (0228, candidate): the capture is v6 (v5's fence, then the labels and the coverage).
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4, Knowledge Integrity (0290; declared): the capture is v7 (v6, then its lineage).
    for (const rpc of ['complete_post_response_personal_capture_v7', 'execute_post_response_confidence_batch_v2', 'execute_post_response_hypothesis_update_batch_v2',
      'persist_post_response_hypothesis_generation_v2', 'sync_post_response_information_gaps_v1']) {
      expect(source('post-response-intelligence.repository.ts')).toMatch(new RegExp(`\\(\\s*'(?:rpc/)?${rpc}'`, 'u'));
    }
  });

  it('a clock-advancing write issues exactly its own RPC - no acquire, no release', async () => {
    process.env.SUPABASE_URL = 'https://database.example.test/'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key';
    const order: string[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async (url: string) => { order.push(String(url).split('/rpc/')[1]); return { ok: true, status: 200, json: async () => true }; }) as unknown as typeof fetch;
    try {
      await expect(new PostResponseIntelligenceRepository().persistHypothesisGeneration('10000000-0000-4000-8000-000000000005', 3)).resolves.toBe(true);
      expect(order).toEqual(['persist_post_response_hypothesis_generation_v2']);
    } finally {
      globalThis.fetch = originalFetch; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }
  });
});

// CTKL-01 C-16 (QAN-BL-INTEL-13, migration 0224): the fenced ledger transport. Every command that changes the execution
// carries the caller's attempt (the execution's attempt_count), the bounded re-claim and the MEMORY_WRITE recovery are
// strictly parsed, and anything else is a sanitized transport failure - never a fabricated success.
describe('PostResponseIntelligenceRepository fenced recovery transport (0224)', () => {
  const executionId = '10000000-0000-4000-8000-000000000005';
  const memoryId = '20000000-0000-4000-8000-000000000007';
  const originalFetch = globalThis.fetch;
  beforeEach(() => { process.env.SUPABASE_URL = 'https://database.example.test/'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key'; });
  afterEach(() => { globalThis.fetch = originalFetch; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; });
  const respond = (body: unknown) => {
    const mock = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body });
    globalThis.fetch = mock as unknown as typeof fetch;
    return mock;
  };
  const sent = (mock: jest.Mock) => mock.mock.calls.map(([url, init]) => [String(url).split('/rest/v1/')[1], JSON.parse((init as RequestInit).body as string)]);

  it('claims, completes and finishes through the fenced commands with the attempt', async () => {
    const repo = new PostResponseIntelligenceRepository();
    let mock = respond(true);
    await expect(repo.claim(executionId, 'INTENT_PROVIDER', 2)).resolves.toBe(true);
    await expect(repo.completeMemory(executionId, { decision: 'SKIP', reason: 'NO_STABLE_FACT' } as never, 2)).resolves.toBe(true);
    await expect(repo.completeIntent(executionId, { status: 'NOT_AUTHORIZED' } as never, 2)).resolves.toBe(true);
    await expect(repo.completeAssociation(executionId, { code: 'NO_ASSOCIATION' }, 2)).resolves.toBe(true);
    await expect(repo.executeHypothesisUpdateBatch(executionId, [], 2)).resolves.toBe(true);
    await expect(repo.finish(executionId, 'COMPLETED', 'COMPLETED', 'DONE', 2)).resolves.toBe(true);
    expect(sent(mock)).toEqual([
      ['rpc/claim_post_response_intelligence_effect_v2', { p_execution_id: executionId, p_effect_key: 'INTENT_PROVIDER', p_attempt: 2 }],
      ['rpc/complete_post_response_memory_write_effect_v2', { p_execution_id: executionId, p_result_code: 'NO_FRESH_EVIDENCE', p_result_reference: null, p_attempt: 2 }],
      ['rpc/complete_post_response_intent_provider_effect_v2', { p_execution_id: executionId, p_result_code: 'INTENT_NOT_AUTHORIZED', p_result_payload: null, p_attempt: 2 }],
      ['rpc/complete_post_response_association_provider_effect_v2', { p_execution_id: executionId, p_result_code: 'NO_ASSOCIATION', p_result_payload: null, p_attempt: 2 }],
      ['rpc/execute_post_response_hypothesis_update_batch_v2', { p_execution_id: executionId, p_invocation_ids: [], p_attempt: 2 }],
      ['rpc/finish_post_response_intelligence_execution_v2', { p_execution_id: executionId, p_state: 'COMPLETED', p_outcome_code: 'COMPLETED', p_stage: 'DONE', p_attempt: 2 }],
    ]);
    mock = respond('NO_OP');
    await expect(repo.executeConfidenceBatch(executionId, 2)).resolves.toBe('NO_OP');
    await expect(repo.completeHimBrainContextMaterialization(executionId, { code: 'NO_HIM_BRAIN_CONTEXT' } as never, 2)).resolves.toBe('NO_OP');
    expect(sent(mock).map(([rpc, body]) => [rpc, body.p_attempt])).toEqual([
      ['rpc/execute_post_response_confidence_batch_v2', 2], ['rpc/complete_post_response_him_brain_context_materialization_v2', 2]]);
    mock = respond([]);
    await repo.effects(executionId);
    expect(sent(mock)).toEqual([['rpc/list_post_response_intelligence_effects_v2', { p_execution_id: executionId }]]);
  });

  it('reclaim: the four typed answers, and a transport failure on anything else', async () => {
    const repo = new PostResponseIntelligenceRepository();
    for (const answer of ['RECLAIMED', 'RECOVERY_EXHAUSTED', 'NOT_CLAIMED', 'FENCED'] as const) {
      const mock = respond(answer);
      await expect(repo.reclaim(executionId, 'CANDIDATE_PROVIDER', 4)).resolves.toBe(answer);
      expect(sent(mock)).toEqual([['rpc/reclaim_post_response_intelligence_effect_v1', { p_execution_id: executionId, p_effect_key: 'CANDIDATE_PROVIDER', p_attempt: 4 }]]);
    }
    for (const wrong of ['COMPLETED', true, null, ['RECLAIMED']]) {
      respond(wrong);
      await expect(repo.reclaim(executionId, 'INTENT_PROVIDER', 4)).rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
    }
  });

  it('Task 6 OC - redriveRecoveryAutomatically (0230): the four typed answers, and a transport failure on anything else', async () => {
    const repo = new PostResponseIntelligenceRepository();
    for (const answer of ['REDRIVEN', 'FENCED', 'DELIVERY_CEILING', 'NOT_EXHAUSTED'] as const) {
      const mock = respond(answer);
      await expect(repo.redriveRecoveryAutomatically(executionId, 'MEMORY_WRITE', 3)).resolves.toBe(answer);
      expect(sent(mock)).toEqual([['rpc/redrive_post_response_recovery_automatically_v1', { p_execution_id: executionId, p_effect_key: 'MEMORY_WRITE', p_attempt: 3 }]]);
    }
    for (const wrong of ['RECLAIMED', 'REDRIVE_PENDING', true, null, ['REDRIVEN']]) {
      respond(wrong);
      await expect(repo.redriveRecoveryAutomatically(executionId, 'INTENT_PROVIDER', 3)).rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
    }
  });

  it('recoverMemoryWrite: committed -> COMPLETED from the CURRENT standing; not committed -> RECLAIMED; strict otherwise', async () => {
    const repo = new PostResponseIntelligenceRepository();
    const row = (outcome: unknown, result_reference: unknown, disposition: unknown) => [{ outcome, result_reference, disposition }];
    let mock = respond(row('COMPLETED', `memory:${memoryId}`, 'CURRENT'));
    await expect(repo.recoverMemoryWrite(executionId, 2)).resolves.toEqual({ outcome: 'COMPLETED', disposition: 'CURRENT', freshEvidenceId: `memory:${memoryId}` });
    expect(sent(mock)).toEqual([['rpc/recover_post_response_memory_write_v1', { p_execution_id: executionId, p_attempt: 2 }]]);
    // ENDED (review R2-PO1): standing CURRENT but ended by the person - completed with no fresh Evidence.
    for (const disposition of ['WITHDRAWN', 'CORRECTED', 'LAPSED', 'NOT_SELF', 'UNATTRIBUTED', 'OTHER', 'ENDED']) {
      respond(row('COMPLETED', null, disposition));
      await expect(repo.recoverMemoryWrite(executionId, 2)).resolves.toEqual({ outcome: 'COMPLETED', disposition, freshEvidenceId: null });
    }
    respond(row('RECLAIMED', null, 'NOT_COMMITTED'));
    await expect(repo.recoverMemoryWrite(executionId, 2)).resolves.toEqual({ outcome: 'RECLAIMED' });
    for (const outcome of ['RECOVERY_EXHAUSTED', 'NOT_CLAIMED', 'FENCED']) {
      respond(row(outcome, null, null));
      await expect(repo.recoverMemoryWrite(executionId, 2)).resolves.toEqual({ outcome });
    }
    // A forgotten / corrected Memory can never come back as fresh Evidence, and nothing malformed is accepted.
    for (const wrong of [row('COMPLETED', `memory:${memoryId}`, 'WITHDRAWN'), row('COMPLETED', null, 'FORGOTTEN'), row('COMPLETED', `memory:${memoryId}`, 'ENDED'), row('COMPLETED', null, 'CURRENT'), row('COMPLETED', 'memory:x', 'CURRENT'),
      row('COMPLETED', null, 'NOT_COMMITTED'), row('RECLAIMED', null, 'CURRENT'), row('RECLAIMED', `memory:${memoryId}`, 'NOT_COMMITTED'),
      row('FENCED', `memory:${memoryId}`, null), row('DONE', null, null), [], null, 'COMPLETED']) {
      mock = respond(wrong);
      await expect(repo.recoverMemoryWrite(executionId, 2)).rejects.toThrow('POST_RESPONSE_DATABASE_UNAVAILABLE');
    }
  });
});

// CTKL-01 C-16 (review F1 / F2): the fenced acquire, and a typed Data API failure the dispatcher classifies without
// reading message text - LOST (UNAVAILABLE: the outcome is unknown) or ANSWERED with a refusal (REFUSED).
describe('PostResponseIntelligenceRepository C-16 transport typing and the fenced acquire', () => {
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
  const answer = (status: number, body: unknown) => {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: status < 400, status, json: async () => { if (body === undefined) throw new Error('no json'); return body; } }) as unknown as typeof fetch;
  };
  const failureOf = async () => {
    try { await new PostResponseIntelligenceRepository().persistHypothesisGeneration(executionId, 2); } catch (error) {
      expect(error).toBeInstanceOf(PostResponseDatabaseError);
      expect((error as Error).message).toBe('POST_RESPONSE_DATABASE_UNAVAILABLE');
      return (error as PostResponseDatabaseError).failure;
    }
    throw new Error('expected a failure');
  };

  it('acquires through the fenced acquire', async () => {
    const mock = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [{ id: executionId, attempt_count: 1 }] });
    globalThis.fetch = mock as unknown as typeof fetch;
    await new PostResponseIntelligenceRepository().acquire({ id: executionId, eventId: executionId, userId: executionId, sessionId: executionId, sourceTurnId: executionId, eventVersion: '2.0', processingPath: 'FAST', safetyDisposition: 'ALLOW' });
    expect(String(mock.mock.calls[0][0])).toBe('https://database.example.test/rest/v1/rpc/acquire_post_response_intelligence_execution_v2');
  });

  it('a fetch that threw (connection lost, the request deadline) is a LOST round trip', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('ECONNRESET')) as unknown as typeof fetch;
    await expect(failureOf()).resolves.toBe('UNAVAILABLE');
  });

  it.each([
    [503, undefined], [502, undefined], [504, { code: 'PGRST003' }], [408, undefined], [429, undefined], [500, undefined],
    [503, { code: '08006' }], [500, { code: '57P01' }], [500, { code: '57014' }], [500, { code: '55P03' }], [500, { code: '40001' }], [500, { code: '40P01' }], [503, { code: '53300' }],
  ])('HTTP %s %j is a LOST round trip (a transient class PostgreSQL / PostgREST define)', async (status, body) => {
    answer(status, body);
    await expect(failureOf()).resolves.toBe('UNAVAILABLE');
  });

  it.each([
    [400, { code: '22023' }], [500, { code: '55000' }], [409, { code: 'PT409' }], [403, { code: '42501' }], [404, { code: 'PGRST202' }], [400, { code: 'P0001' }], [400, undefined],
  ])('HTTP %s %j is a deterministic REFUSAL: the same request would get the same answer', async (status, body) => {
    answer(status, body);
    await expect(failureOf()).resolves.toBe('REFUSED');
  });

  // Review R2-N2: the body of a 2xx answer that cannot be read (the deadline aborted it, the connection dropped) or is not
  // JSON is a LOST round trip - the command may have committed - never a deterministic refusal.
  it.each([
    ['the body read aborts', () => Promise.reject(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }))],
    ['the body is not JSON', () => Promise.reject(new SyntaxError('Unexpected token < in JSON'))],
  ])('a 2xx whose %s is a LOST round trip', async (_label, json) => {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json }) as unknown as typeof fetch;
    await expect(failureOf()).resolves.toBe('UNAVAILABLE');
  });

  it('a malformed 2xx answer stays an untyped failure (never an interruption)', async () => {
    answer(200, [{ outcome: 'DONE', result_reference: null, disposition: null }]);
    const error = await new PostResponseIntelligenceRepository().recoverMemoryWrite(executionId, 2).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(PostResponseDatabaseError);
  });
});
