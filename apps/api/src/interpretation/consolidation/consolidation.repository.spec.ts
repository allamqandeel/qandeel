import { ConsolidationRepository, type GroundedRevisionWrite } from './consolidation.repository';
import type { ConsolidationWork } from './consolidation.types';

// Every sentence here is synthetic. The database is a jest function.

const USER = '11111111-1111-4111-8111-111111111111';
const SESSION = '22222222-2222-4222-8222-222222222222';
const WORK_ID = '33333333-3333-4333-8333-333333333333';
const TOKEN = '44444444-4444-4444-8444-444444444444';
const T1 = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T2 = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa2';
const TURN = '55555555-5555-4555-8555-555555555555';
const ROW = { work_id: WORK_ID, user_id: USER, session_id: SESSION, scope_kind: 'TOPIC', scope_id: T1, trigger: 'SIGNAL', signals: ['STATED_FACT', 'NOT_A_SIGNAL'], attempts: 1, consent_epoch: '4', mode: 'ACTIVE' };
const WORK: ConsolidationWork = { workId: WORK_ID, userId: USER, sessionId: SESSION, scopeKind: 'TOPIC', scopeId: T1, trigger: 'SIGNAL', signals: ['STATED_FACT'], attempts: 1, consentEpoch: 4, mode: 'ACTIVE' };
const repositoryOf = (answer: unknown) => {
  const rpc = jest.fn().mockResolvedValue(answer);
  return { rpc, repository: new ConsolidationRepository({ rpc }) };
};

describe('ConsolidationRepository', () => {
  it('claims ONE row by its token and reads it defensively', async () => {
    const { rpc, repository } = repositoryOf([ROW]);
    expect(await repository.claim(TOKEN)).toEqual(WORK);
    expect(rpc.mock.calls).toEqual([['server_claim_consolidation_work_v1', { p_claim_token: TOKEN }]]);
    for (const none of [[], null, [{ ...ROW, scope_kind: 'WORLD' }], [{ ...ROW, trigger: 'WHIM' }], [{ ...ROW, mode: 'LEGACY' }], [{ ...ROW, work_id: null }], [{ ...ROW, consent_epoch: 'x' }]]) {
      expect(await repositoryOf(none).repository.claim(TOKEN)).toBeNull();
    }
    expect(await repositoryOf([{ ...ROW, session_id: null, signals: null }]).repository.claim(TOKEN)).toMatchObject({ sessionId: null, signals: [] });
  });

  it('reads a TOPIC scope: its units are the topic\'s own, the others keep their gist', async () => {
    const { rpc, repository } = repositoryOf({
      topic: { threadId: T1, name: 'الألماني', gist: 'بيتعلم ألماني.', currentGistRevisionId: 'g', currentNameRevisionId: 'n' },
      units: [{ cuId: 'cu-1', speaker: 'USER', text: 'بذاكر كل يوم', sessionId: SESSION, sp: 3, committedAt: 'x' }, { cuId: 'cu-2', speaker: 'SYSTEM', text: 'x' }, { cuId: 'cu-3', speaker: 'USER', text: '' }, 'junk'],
      related: [{ threadId: T2, name: 'السفر', relation: 'PART_OF' }, { threadId: T2 }],
      others: [{ threadId: T2, name: 'السفر', gist: 'ناوي يسافر.' }, { name: 'no id' }],
    });
    expect(await repository.readScope(WORK, TOKEN)).toEqual({
      scopeKind: 'TOPIC',
      topic: { threadId: T1, name: 'الألماني', gist: 'بيتعلم ألماني.' },
      units: [{ cuId: 'cu-1', speaker: 'USER', text: 'بذاكر كل يوم', sessionId: SESSION, threadId: T1, turnId: null, hearingDoubtful: false }],
      related: [{ threadId: T2, name: 'السفر', relation: 'PART_OF' }],
      others: [{ threadId: T2, name: 'السفر', gist: 'ناوي يسافر.' }],
      live: null,
      reconciliation: null,
    });
    expect(rpc.mock.calls).toEqual([['server_read_consolidation_scope_v1', { p_user_id: USER, p_work_id: WORK_ID, p_claim_token: TOKEN }]]);
  });

  it('reads a RECONCILIATION scope with each unit\'s current attribution, the live reading and a stated head', async () => {
    const { repository } = repositoryOf({
      item: { itemId: 'x', turnId: TURN }, live: { label: 'الشغل', kind: 'TOPIC', confidence: 0.7, threadRef: T2, anchorClockMs: 1, evidenceClockMs: 2 },
      units: [{ cuId: 'cu-1', speaker: 'USER', text: 'my manager moved the deadline', threadId: T1, turnId: TURN, hearingDoubtful: true }, { cuId: 'cu-2', speaker: 'ASSISTANT', text: 'again?', hearingDoubtful: true }],
      others: [{ threadId: T1, name: 'الألماني', gist: null, headRevisionId: 'h-1' }, { threadId: T2, name: 'work', gist: null, headRevisionId: null }],
    });
    expect(await repository.readScope({ ...WORK, scopeKind: 'RECONCILIATION' }, TOKEN)).toEqual({
      scopeKind: 'RECONCILIATION', topic: null,
      // 0275: the unit's turn and its committed hearing; QANDEEL's words are never "heard", whatever the answer says.
      units: [{ cuId: 'cu-1', speaker: 'USER', text: 'my manager moved the deadline', sessionId: SESSION, threadId: T1, turnId: TURN, hearingDoubtful: true },
        { cuId: 'cu-2', speaker: 'ASSISTANT', text: 'again?', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false }],
      related: [],
      others: [{ threadId: T1, name: 'الألماني', gist: null, headRevisionId: 'h-1' }, { threadId: T2, name: 'work', gist: null, headRevisionId: null }],
      live: { label: 'الشغل', kind: 'TOPIC', confidence: '0.7', threadId: T2 },
      reconciliation: { turnId: TURN, reconsiderations: 0 },
    });
  });

  it('0275: reads how many times a reconciliation was offered again, beside the item; only an explicit true makes a unit doubtful', async () => {
    const read = async (answer: Record<string, unknown>) => repositoryOf({ item: { itemId: 'x', turnId: TURN }, units: [], others: [], ...answer }).repository.readScope({ ...WORK, scopeKind: 'RECONCILIATION' }, TOKEN);
    expect((await read({ reconsiderations: 2 }))?.reconciliation).toEqual({ turnId: TURN, reconsiderations: 2 });
    for (const unreadable of [undefined, null, -1, 1.5, '2']) expect((await read({ reconsiderations: unreadable }))?.reconciliation).toEqual({ turnId: TURN, reconsiderations: 0 });
    expect((await read({ item: null, reconsiderations: 2 }))?.reconciliation).toBeNull();
    const units = (await read({ units: [{ cuId: 'a', speaker: 'USER', text: 'x', hearingDoubtful: 'true' }, { cuId: 'b', speaker: 'USER', text: 'x', hearingDoubtful: true, turnId: TURN }, { cuId: 'c', speaker: 'USER', text: 'x' }] }))?.units;
    expect(units?.map((unit) => [unit.cuId, unit.hearingDoubtful, unit.turnId])).toEqual([['a', false, null], ['b', true, TURN], ['c', false, null]]);
    // Another scope never carries a reconciliation, whatever the answer holds.
    expect((await repositoryOf({ item: { turnId: TURN }, reconsiderations: 3, units: [], others: [] }).repository.readScope(WORK, TOKEN))?.reconciliation).toBeNull();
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

  it('answers no scope when the worker no longer holds the row', async () => {
    expect(await repositoryOf(null).repository.readScope(WORK, TOKEN)).toBeNull();
    expect(await repositoryOf('NOT_HOLDER').repository.readScope(WORK, TOKEN)).toBeNull();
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

  it('decides a reconciliation in one call - each revision with its own item and statement - and settles the row with its cognitive outcome', async () => {
    const decision = repositoryOf([{ outcome: 'STALE', reason_code: 'STALE' }]);
    expect(await decision.repository.decideReconciliation(USER, 'item-1', TOKEN, { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_STANDS', revisions: [] })).toEqual({ outcome: 'STALE', reasonCode: 'STALE' });
    expect(decision.rpc.mock.calls).toEqual([['server_decide_reconciliation_v1', { p_user_id: USER, p_item_id: 'item-1', p_claim_token: TOKEN, p_decision: { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_STANDS', revisions: [] } }]]);
    const refined = repositoryOf([{ outcome: 'APPLIED', reason_code: 'BOTH_REFINED' }]);
    await refined.repository.decideReconciliation(USER, 'item-1', TOKEN, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_REFINED', revisions: [GROUNDED] });
    expect(refined.rpc.mock.calls[0][1].p_decision.revisions).toEqual([{ item: ITEM_PAYLOAD, statement: 'بيذاكر كل يوم.', revision: GROUNDED.revision }]);

    const settle = repositoryOf('DONE');
    expect(await settle.repository.settle(WORK, TOKEN, 'DONE', 'KNOWLEDGE_CHANGED')).toBe('DONE');
    expect(settle.rpc.mock.calls).toEqual([['server_settle_consolidation_work_v1', { p_user_id: USER, p_work_id: WORK_ID, p_claim_token: TOKEN, p_outcome: 'DONE', p_cognitive_outcome: 'KNOWLEDGE_CHANGED' }]]);
    expect(await repositoryOf('NOT_HOLDER').repository.settle(WORK, TOKEN, 'RETRY', null)).toBe('NOT_HOLDER');
    expect(await repositoryOf(null).repository.settle(WORK, TOKEN, 'RETRY', null)).toBe('UNREADABLE');
  });
});
