import { ConsolidationRepository, type CallReconciliation, type GroundedRevisionWrite } from './consolidation.repository';

// Every sentence here is synthetic. The database is a jest function.

const USER = '11111111-1111-4111-8111-111111111111';
const SESSION = '22222222-2222-4222-8222-222222222222';
const WORK_ID = '33333333-3333-4333-8333-333333333333';
const TOKEN = '44444444-4444-4444-8444-444444444444';
const T1 = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T2 = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa2';
const TURN = '55555555-5555-4555-8555-555555555555';
const CALL = '66666666-6666-4666-8666-666666666666';
const WORK: CallReconciliation = { userId: USER, sessionId: SESSION, callId: CALL, epoch: 4, items: [{ workId: WORK_ID, itemId: 'item-1' }, { workId: 'w-2', itemId: 'item-2' }] };
const repositoryOf = (answer: unknown) => {
  const rpc = jest.fn().mockResolvedValue(answer);
  return { rpc, repository: new ConsolidationRepository({ rpc }) };
};

describe('ConsolidationRepository', () => {
  it('claims every waiting disagreement of ONE call by its token and reads the answer defensively', async () => {
    const { rpc, repository } = repositoryOf({ ...WORK, items: [...WORK.items, { workId: 'no item' }, 'junk'] });
    expect(await repository.claimCall(TOKEN)).toEqual(WORK);
    expect(rpc.mock.calls).toEqual([['server_claim_call_reconciliations_v1', { p_claim_token: TOKEN }]]);
    for (const none of [null, [], { ...WORK, items: [] }, { ...WORK, callId: null }, { ...WORK, epoch: 'x' }]) expect(await repositoryOf(none).repository.claimCall(TOKEN)).toBeNull();
  });

  it('reads the call once: its units with their hearing and turn, the topics with a stated head, and each disagreement with what was heard live', async () => {
    const { rpc, repository } = repositoryOf({
      units: [{ cuId: 'cu-1', speaker: 'USER', text: 'my manager moved the deadline', threadId: T1, turnId: TURN, hearingDoubtful: true }, { cuId: 'cu-2', speaker: 'ASSISTANT', text: 'again?', hearingDoubtful: true },
        { cuId: 'cu-3', speaker: 'USER', text: 'x', hearingDoubtful: 'true' }, { cuId: 'cu-4', speaker: 'SYSTEM', text: 'x' }, { cuId: 'cu-5', speaker: 'USER', text: '' }],
      others: [{ threadId: T1, name: 'الألماني', gist: null, headRevisionId: 'h-1' }, { threadId: T2, name: 'work', gist: null }, { name: 'no id' }],
      items: [{ itemId: 'item-1', turnId: TURN, live: { label: 'الشغل', kind: 'TOPIC', confidence: 0.7, threadRef: T2 } }],
    });
    expect(await repository.readCall(WORK, TOKEN)).toEqual({
      scope: {
        // Only the database's own explicit true makes a unit doubtful; ANDEEL's words are never "heard".
        units: [{ cuId: 'cu-1', speaker: 'USER', text: 'my manager moved the deadline', sessionId: SESSION, threadId: T1, turnId: TURN, hearingDoubtful: true },
          { cuId: 'cu-2', speaker: 'ASSISTANT', text: 'again?', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false },
          { cuId: 'cu-3', speaker: 'USER', text: 'x', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false }],
        topics: [{ threadId: T1, name: 'الألماني', gist: null, headRevisionId: 'h-1' }, { threadId: T2, name: 'work', gist: null }],
      },
      // The second was released by nothing: it is not guessed.
      disagreements: [{ workId: WORK_ID, itemId: 'item-1', turnId: TURN, live: { label: 'الشغل', kind: 'TOPIC', confidence: '0.7', threadId: T2 } }],
    });
    expect(rpc.mock.calls).toEqual([['server_read_call_reconciliations_v1', { p_user_id: USER, p_claim_token: TOKEN }]]);
    for (const none of [null, 'NOT_HOLDER']) expect(await repositoryOf(none).repository.readCall(WORK, TOKEN)).toBeNull();
  });

  it('0275: reads the reconciliation backlog as content-free counts, dropping what it cannot read', async () => {
    const { rpc, repository } = repositoryOf([
      { state: 'STILL_OPEN', reason_code: 'STALE', items: 2, reconsiderations: 3 },
      { state: 'UNRESOLVED', reason_code: 'RECONSIDERATION_BOUND_REACHED', items: '1', reconsiderations: '3' },
      { state: 'OPEN', reason_code: null, items: 1, reconsiderations: 0 },
      { state: 'open', items: 1, reconsiderations: 0 }, { state: 'SUPERSEDED', items: -1, reconsiderations: 0 }, 'junk',
    ]);
    expect(await repository.reconciliationBacklog(USER)).toEqual([
      { state: 'STILL_OPEN', reasonCode: 'STALE', items: 2, reconsiderations: 3 },
      { state: 'UNRESOLVED', reasonCode: 'RECONSIDERATION_BOUND_REACHED', items: 1, reconsiderations: 3 },
      { state: 'OPEN', reasonCode: null, items: 1, reconsiderations: 0 },
    ]);
    expect(rpc.mock.calls).toEqual([['server_reconciliation_backlog_v1', { p_user_id: USER }]]);
    expect(await repositoryOf(null).repository.reconciliationBacklog(USER)).toEqual([]);
  });

  it('reads the ledger heads through the server\'s topic reader, and none when it does not land', async () => {
    const { rpc, repository } = repositoryOf([{ thread_id: T1, head_revision_id: 'h-1' }, { thread_id: T2, head_revision_id: null }, { head_revision_id: 'orphan' }]);
    expect([...(await repository.readHeads(USER, SESSION))]).toEqual([[T1, 'h-1'], [T2, null]]);
    expect(rpc.mock.calls).toEqual([['server_read_interpretation_topics_v1', { p_user_id: USER, p_session_id: SESSION }]]);
    const failing = new ConsolidationRepository({ rpc: jest.fn().mockRejectedValue(new Error('down')) });
    expect((await failing.readHeads(USER, null)).size).toBe(0);
  });

  const GROUNDED: GroundedRevisionWrite = {
    item: { itemId: 'i-1', responsibility: 'CONSOLIDATION', itemKind: 'TOPIC_GIST', subjectId: T1, sessionId: SESSION, sourceCuId: 'cu-1', promptVersion: 'isr-01-consolidation-v3', references: [{ cuId: 'cu-1', owner: 'STATED' }] },
    statement: 'بيذاكر كل يوم.',
    revision: { revisionId: 'r-1', kind: 'GIST', author: 'CONSOLIDATION', reasonCode: 'CONSOLIDATED', threadId: T1, basisRevisionId: null, evidenceItemId: 'i-1', sessionId: SESSION,
      sourceCuId: 'cu-1', promptVersion: 'isr-01-consolidation-v3', model: 'm', reasoningEffort: 'medium' },
  };
  const ITEM_PAYLOAD = { itemId: 'i-1', responsibility: 'CONSOLIDATION', itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_GIST', subjectId: T1, sessionId: SESSION, sourceCuId: 'cu-1',
    promptVersion: 'isr-01-consolidation-v3', references: [{ cuId: 'cu-1', owner: 'STATED' }] };

  it('9.4: records the evidence item, its statement and the revision in ONE call, and never through the three separate writers', async () => {
    const applied = repositoryOf([{ outcome: 'APPLIED', reason_code: null }]);
    expect(await applied.repository.recordGroundedRevision(USER, GROUNDED)).toEqual({ outcome: 'APPLIED', reasonCode: null });
    expect(applied.rpc.mock.calls).toEqual([['server_record_grounded_revision_v1', { p_user_id: USER, p_item: ITEM_PAYLOAD, p_statement: 'بيذاكر كل يوم.', p_revision: GROUNDED.revision }]]);
    expect(applied.rpc.mock.calls[0][1].p_revision).toHaveProperty('basisRevisionId', null);

    // A kind that is not a gist carries no statement; a move to no topic carries the decreed mark (9.3).
    const detached: GroundedRevisionWrite = { item: { ...GROUNDED.item, itemKind: 'UNIT_ATTRIBUTION' }, statement: null,
      revision: { ...GROUNDED.revision, kind: 'REATTRIBUTION', subjectCuId: 'cu-1', detached: true } };
    const moved = repositoryOf([{ outcome: 'REJECTED', reason_code: 'REVISION_BASIS_STALE' }]);
    expect(await moved.repository.recordGroundedRevision(USER, detached)).toEqual({ outcome: 'REJECTED', reasonCode: 'REVISION_BASIS_STALE' });
    expect(moved.rpc.mock.calls[0][1]).toMatchObject({ p_statement: null, p_revision: { kind: 'REATTRIBUTION', threadId: T1, subjectCuId: 'cu-1', detached: true } });

    // An answer that cannot be read is never "applied".
    expect(await repositoryOf([]).repository.recordGroundedRevision(USER, GROUNDED)).toEqual({ outcome: 'UNREADABLE', reasonCode: null });
    expect(await repositoryOf([{ outcome: 'applied; drop', reason_code: 'free text' }]).repository.recordGroundedRevision(USER, GROUNDED)).toEqual({ outcome: 'UNREADABLE', reasonCode: null });
    for (const gone of ['recordEvidenceItem', 'recordStatement', 'recordRevision']) expect(applied.repository).not.toHaveProperty(gone);
  });

  it('decides a reconciliation in one call - each revision with its own item and statement - and settles each with its cognitive outcome', async () => {
    const decision = repositoryOf([{ outcome: 'STALE', reason_code: 'STALE' }]);
    expect(await decision.repository.decideReconciliation(USER, 'item-1', TOKEN, { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_STANDS', revisions: [] })).toEqual({ outcome: 'STALE', reasonCode: 'STALE' });
    expect(decision.rpc.mock.calls).toEqual([['server_decide_reconciliation_v1', { p_user_id: USER, p_item_id: 'item-1', p_claim_token: TOKEN, p_decision: { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_STANDS', revisions: [] } }]]);
    const refined = repositoryOf([{ outcome: 'APPLIED', reason_code: 'BOTH_REFINED' }]);
    await refined.repository.decideReconciliation(USER, 'item-1', TOKEN, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_REFINED', revisions: [GROUNDED] });
    expect(refined.rpc.mock.calls[0][1].p_decision.revisions).toEqual([{ item: ITEM_PAYLOAD, statement: 'بيذاكر كل يوم.', revision: GROUNDED.revision }]);

    const shared = repositoryOf([{ outcome: 'APPLIED', reason_code: null }]);
    await shared.repository.decideReconciliation(USER, 'item-2', TOKEN, { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED', revisions: [], settledWith: 'item-1' });
    expect(shared.rpc.mock.calls[0][1].p_decision).toEqual({ verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED', settledWith: 'item-1', revisions: [] });

    const settle = repositoryOf(null);
    await settle.repository.settleCall(USER, TOKEN, [{ workId: WORK_ID, outcome: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED' }]);
    expect(settle.rpc.mock.calls).toEqual([['server_settle_call_reconciliations_v1', { p_user_id: USER, p_claim_token: TOKEN, p_outcomes: [{ workId: WORK_ID, outcome: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED' }] }]]);
  });
});
