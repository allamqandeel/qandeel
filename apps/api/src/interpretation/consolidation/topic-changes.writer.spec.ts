import { buildConsolidationRequest } from './brain-consolidation.provider';
import type { ConsolidationStore, GroundedRevisionWrite, WriteAnswer } from './consolidation.repository';
import type { ConsolidationProposal, ConsolidationScope } from './consolidation.types';
import { applyTopicChanges, type TopicChangesResult } from './topic-changes.writer';

// Every sentence here is synthetic. The database is a fake.

const USER = '11111111-1111-4111-8111-111111111111';
const SESSION = '22222222-2222-4222-8222-222222222222';
const T_GERMAN = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T_WORK = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa3';
const SCOPE: ConsolidationScope = {
  units: [
    { cuId: 'cu-1', speaker: 'USER', text: 'بذاكر ألماني كل يوم ساعة عشان امتحان مارس', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-2', speaker: 'USER', text: 'my manager moved the deadline again', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
  ],
  topics: [{ threadId: T_GERMAN, name: 'الألماني', gist: null, headRevisionId: 'head-german' }, { threadId: T_WORK, name: 'work', gist: null }],
};
const NAME_AND_GIST: ConsolidationProposal = { verdict: null, reattributions: [],
  topics: [{ topic: 'T1', name: 'امتحان الألماني', gist: 'بيذاكر ألماني كل يوم عشان امتحان مارس.', relations: [], evidence: [{ unit: 'U1', owner: 'CONFIRMED' }] }] };
const MOVE: ConsolidationProposal = { verdict: null, topics: [], reattributions: [{ unit: 'U2', to: 'T2', evidence: [{ unit: 'U2', owner: 'STATED' }] }] };
const APPLIED: WriteAnswer = { outcome: 'APPLIED', reasonCode: null };

interface Harness { readonly run: () => Promise<TopicChangesResult>; readonly store: Record<'readHeads' | 'recordGroundedRevision' | 'recordOpenMatter' | 'establishTopic', jest.Mock> }
function harness(options: { scope?: ConsolidationScope; answer?: ConsolidationProposal } = {}): Harness {
  const store = {
    readHeads: jest.fn().mockResolvedValue(new Map([[T_WORK, 'head-work']])),
    recordGroundedRevision: jest.fn().mockResolvedValue(APPLIED),
    recordOpenMatter: jest.fn().mockResolvedValue(APPLIED),
    establishTopic: jest.fn().mockResolvedValue(APPLIED),
  };
  const scope = options.scope ?? SCOPE;
  return { store, run: () => applyTopicChanges({ store: store as unknown as ConsolidationStore }, { userId: USER, sessionId: SESSION }, scope, buildConsolidationRequest(scope),
    options.answer ?? { verdict: null, topics: [], reattributions: [] }, { promptVersion: 'probe-v1', model: 'fake-model', reasoningEffort: 'medium' }) };
}

const writes = (h: Harness): GroundedRevisionWrite[] => h.store.recordGroundedRevision.mock.calls.map((call) => call[1]);

it('an answer that is no proposal at all is FAILED and nothing is written', async () => {
  const h = harness({ answer: { topics: 'no' } as unknown as ConsolidationProposal });
  expect(await h.run()).toEqual({ settled: 'FAILED', applied: 0, refused: [] });
  expect(h.store.recordGroundedRevision).not.toHaveBeenCalled();
});

describe('applyTopicChanges: each change is written by itself', () => {
  it('each revision is ONE grounded write (item + statement + revision), authored CONSOLIDATION, its basis chained through the topic\'s head', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    expect(await h.run()).toMatchObject({ settled: 'DONE', applied: 2, refused: [] });
    const [name, gist] = writes(h);
    expect(h.store.recordGroundedRevision).toHaveBeenCalledTimes(2);
    expect([name.item.itemKind, gist.item.itemKind]).toEqual(['TOPIC_NAME', 'TOPIC_GIST']);
    // CONFIRMED names no route and no earlier reference: the person's words are recorded as STATED, nothing is promoted.
    for (const write of [name, gist]) expect(write.item).toMatchObject({ responsibility: 'CONSOLIDATION', subjectId: T_GERMAN, sessionId: SESSION, sourceCuId: 'cu-1', promptVersion: 'probe-v1', references: [{ cuId: 'cu-1', owner: 'STATED' }] });
    // Only a gist carries a statement, and it travels WITH its item and revision: never a separate write.
    expect([name.statement, gist.statement]).toEqual([null, 'بيذاكر ألماني كل يوم عشان امتحان مارس.']);
    expect(name.revision).toMatchObject({ kind: 'NAME', author: 'CONSOLIDATION', reasonCode: 'CONSOLIDATED', threadId: T_GERMAN, nameText: 'امتحان الألماني', basisRevisionId: 'head-german',
      evidenceItemId: name.item.itemId, promptVersion: 'probe-v1', model: 'fake-model', reasoningEffort: 'medium' });
    expect(gist.revision).toMatchObject({ kind: 'GIST', basisRevisionId: name.revision.revisionId, evidenceItemId: gist.item.itemId });
    expect(gist.revision).not.toHaveProperty('nameText');
    expect(gist.revision).not.toHaveProperty('detached');
    // The scope read stated the head: no second read.
    expect(h.store.readHeads).not.toHaveBeenCalled();
  });

  it('ITEM (owed): a unit re-read with hindsight is reattributed, based on the target topic\'s head read from the server', async () => {
    const h = harness({ scope: { ...SCOPE, topics: [{ threadId: T_GERMAN, name: 'الألماني', gist: null }, SCOPE.topics[1]] }, answer: MOVE });
    expect(await h.run()).toMatchObject({ settled: 'DONE', applied: 1 });
    expect(h.store.readHeads.mock.calls).toEqual([[USER, SESSION]]);
    const [write] = writes(h);
    expect(write.item).toMatchObject({ responsibility: 'CONSOLIDATION', itemKind: 'UNIT_ATTRIBUTION', subjectId: T_WORK, sourceCuId: 'cu-2', references: [{ cuId: 'cu-2', owner: 'STATED' }] });
    expect(write.revision).toMatchObject({ kind: 'REATTRIBUTION', author: 'CONSOLIDATION', threadId: T_WORK, subjectCuId: 'cu-2', basisRevisionId: 'head-work' });
    expect(write.revision).not.toHaveProperty('detached');
    expect(write.statement).toBeNull();
  });

  it('a topic with no known head is offered on no basis: the database, not the worker, decides whether that is stale', async () => {
    const h = harness({ scope: { ...SCOPE, topics: [{ threadId: T_GERMAN, name: 'الألماني', gist: null }, SCOPE.topics[1]] }, answer: NAME_AND_GIST });
    h.store.readHeads.mockResolvedValue(new Map());
    await h.run();
    expect(h.store.readHeads).toHaveBeenCalledTimes(1);
    expect(writes(h)[0].revision).toHaveProperty('basisRevisionId', null);
  });

  it('a refused proposal costs only itself', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    h.store.recordGroundedRevision.mockResolvedValueOnce({ outcome: 'REJECTED', reasonCode: 'REVISION_BASIS_STALE' }).mockResolvedValue(APPLIED);
    expect(await h.run()).toMatchObject({ settled: 'DONE', applied: 1, refused: ['REVISION_BASIS_STALE'] });
    // The refused name did not move the head: the gist still rests on the head that was read.
    expect(writes(h)[1].revision).toMatchObject({ kind: 'GIST', basisRevisionId: 'head-german' });

    const suppressed = harness({ answer: NAME_AND_GIST });
    suppressed.store.recordGroundedRevision.mockResolvedValueOnce({ outcome: 'DISCARDED_SUPPRESSED', reasonCode: null }).mockResolvedValue(APPLIED);
    expect(await suppressed.run()).toMatchObject({ applied: 1, refused: ['DISCARDED_SUPPRESSED'] });
    expect(suppressed.store.recordGroundedRevision).toHaveBeenCalledTimes(2);

    const transport = harness({ answer: NAME_AND_GIST });
    transport.store.recordGroundedRevision.mockRejectedValueOnce(new Error('down')).mockResolvedValue(APPLIED);
    expect(await transport.run()).toMatchObject({ settled: 'DONE', applied: 1, refused: ['KNOWLEDGE_WRITE_UNAVAILABLE'] });
  });

  it('9.4: a refused gist is ONE refused call - there is no separate statement write that could outlive it', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    h.store.recordGroundedRevision.mockResolvedValueOnce(APPLIED).mockResolvedValueOnce({ outcome: 'REJECTED', reasonCode: 'REVISION_BASIS_STALE' });
    expect(await h.run()).toMatchObject({ applied: 1, refused: ['REVISION_BASIS_STALE'] });
    expect(Object.keys(h.store).sort()).toEqual(['establishTopic', 'readHeads', 'recordGroundedRevision', 'recordOpenMatter']);
    expect(writes(h)[1]).toMatchObject({ statement: 'بيذاكر ألماني كل يوم عشان امتحان مارس.', revision: { kind: 'GIST' } });
  });

  it('a proposal the validator refused is counted with the database\'s refusals, and its neighbour is still written', async () => {
    const h = harness({ answer: { verdict: null, reattributions: [{ unit: 'U9', to: 'T2', evidence: [] }], topics: NAME_AND_GIST.topics } });
    expect(await h.run()).toMatchObject({ applied: 2, refused: ['REATTRIBUTION_UNIT_UNKNOWN'] });
  });

  it('9.3: a move to NO topic is a detached REATTRIBUTION in the ledger of the topic the unit LEAVES, resting on the person\'s own unit', async () => {
    const h = harness({ answer: { verdict: null, topics: [], reattributions: [{ unit: 'U2', to: 'NONE', evidence: [{ unit: 'U2', owner: 'STATED' }] }] } });
    expect(await h.run()).toMatchObject({ settled: 'DONE', applied: 1, refused: [] });
    const [write] = writes(h);
    expect(write.item).toMatchObject({ responsibility: 'CONSOLIDATION', itemKind: 'UNIT_ATTRIBUTION', subjectId: T_GERMAN, sourceCuId: 'cu-2', references: [{ cuId: 'cu-2', owner: 'STATED' }] });
    expect(write.revision).toMatchObject({ kind: 'REATTRIBUTION', threadId: T_GERMAN, subjectCuId: 'cu-2', detached: true, basisRevisionId: 'head-german', evidenceItemId: write.item.itemId });
    expect(write.statement).toBeNull();
  });

  it('9.3: a move to NO topic that cites only ANDEEL, or nothing, writes nothing', async () => {
    const scope: ConsolidationScope = { ...SCOPE, units: [...SCOPE.units, { cuId: 'cu-3', speaker: 'ASSISTANT', text: 'ده مالوش علاقة بالألماني', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false }] };
    for (const evidence of [[{ unit: 'U3', owner: 'STATED' as const }], []]) {
      const h = harness({ scope, answer: { verdict: null, topics: [], reattributions: [{ unit: 'U2', to: 'NONE', evidence }] } });
      expect(await h.run()).toMatchObject({ applied: 0 });
      expect(h.store.recordGroundedRevision).not.toHaveBeenCalled();
    }
  });

  it('9.7: a responsibility put on HOLD mid-row releases the claim uncounted (RETRY), records no outcome and stops writing', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    h.store.recordGroundedRevision.mockResolvedValue({ outcome: 'HELD_OWED', reasonCode: null });
    expect(await h.run()).toMatchObject({ settled: 'RETRY', applied: 0, refused: [] });
    expect(h.store.recordGroundedRevision).toHaveBeenCalledTimes(1);
  });

  it('a person no longer in the new architecture (NOT_ACTIVE) has the row DISCARDED, never failed', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    h.store.recordGroundedRevision.mockResolvedValue({ outcome: 'NOT_ACTIVE', reasonCode: null });
    expect(await h.run()).toMatchObject({ settled: 'DISCARDED' });
  });

});


describe('applyTopicChanges: open matters (P-5)', () => {
  const OPEN_SCOPE: ConsolidationScope = { ...SCOPE, units: [
    { cuId: 'cu-1', speaker: 'USER', text: 'بفكر أفتح ورشة نجارة السنة الجاية', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-2', speaker: 'USER', text: 'والورشة محتاجة مكان واسع', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false },
  ] };
  const ANSWER = { verdict: null, topics: [], reattributions: [], openMatters: [{ gist: 'بيفكر يفتح ورشة نجارة.', evidence: [{ unit: 'U1', owner: 'STATED' }, { unit: 'U2', owner: 'STATED' }] }] } as ConsolidationProposal;

  it('records a recognised matter through the existing evidence writers, once per matter, and establishes nothing', async () => {
    const h = harness({ scope: OPEN_SCOPE, answer: ANSWER });
    expect(await h.run()).toMatchObject({ settled: 'DONE', applied: 1, refused: [] });
    expect(h.store.recordGroundedRevision).not.toHaveBeenCalled();
    expect(h.store.recordOpenMatter).toHaveBeenCalledTimes(1);
    const [userId, item, statement] = h.store.recordOpenMatter.mock.calls[0];
    expect([userId, statement]).toEqual([USER, 'بيفكر يفتح ورشة نجارة.']);
    expect(item).toMatchObject({ responsibility: 'CONSOLIDATION', itemKind: 'OPEN_MATTER', subjectId: null, sessionId: SESSION, sourceCuId: 'cu-1',
      promptVersion: 'probe-v1', references: [{ cuId: 'cu-1', owner: 'STATED' }, { cuId: 'cu-2', owner: 'STATED' }] });
    expect(h.store.establishTopic).not.toHaveBeenCalled();
    // the same matter, consolidated again, is the same item: nothing is recorded twice
    const again = harness({ scope: OPEN_SCOPE, answer: ANSWER });
    await again.run();
    expect(again.store.recordOpenMatter.mock.calls[0][1].itemId).toBe(item.itemId);
    expect(item.itemId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/u);
  });

  it('a held responsibility keeps the work owed; a matter already told changes nothing', async () => {
    const held = harness({ scope: OPEN_SCOPE, answer: ANSWER });
    held.store.recordOpenMatter.mockResolvedValue({ outcome: 'HELD_OWED', reasonCode: null });
    expect(await held.run()).toMatchObject({ settled: 'RETRY' });
    const told = harness({ scope: OPEN_SCOPE, answer: ANSWER });
    told.store.recordOpenMatter.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: null });
    expect(await told.run()).toMatchObject({ settled: 'DONE', applied: 0 });
  });

  // Focused completion (D-2 / D-3)
  const TOPIC_ANSWER = { verdict: null, topics: [], reattributions: [], openMatters: [{ establish: true, name: 'ورشة النجارة', gist: 'بيفكر يفتح ورشة نجارة.',
    evidence: [{ unit: 'U1', owner: 'STATED' }, { unit: 'U2', owner: 'STATED' }] }] } as ConsolidationProposal;

  it('D-2: a matter judged a topic is established now - its name, its gist and its units in ledger order - and is not also kept as an open matter', async () => {
    const h = harness({ scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    expect(await h.run()).toMatchObject({ settled: 'DONE', applied: 1, refused: [] });
    expect(h.store.recordOpenMatter).not.toHaveBeenCalled();
    expect(h.store.establishTopic).toHaveBeenCalledTimes(1);
    const [userId, item, statement, writes] = h.store.establishTopic.mock.calls[0];
    expect([userId, statement]).toEqual([USER, 'بيفكر يفتح ورشة نجارة.']);
    expect(item).toMatchObject({ responsibility: 'CONSOLIDATION', itemKind: 'TOPIC_ESTABLISHMENT', subjectId: null, sourceCuId: 'cu-1' });
    expect(writes.map((write: { revision: { kind: string } }) => write.revision.kind)).toEqual(['NAME', 'GIST', 'REATTRIBUTION', 'REATTRIBUTION']);
    expect(writes[0].revision).toMatchObject({ nameText: 'ورشة النجارة', basisRevisionId: null, author: 'CONSOLIDATION' });
    expect(writes[1]).toMatchObject({ statement: 'بيفكر يفتح ورشة نجارة.', revision: { basisRevisionId: writes[0].revision.revisionId } });
    expect(writes[3].revision).toMatchObject({ subjectCuId: 'cu-2', basisRevisionId: writes[2].revision.revisionId });
    // the same matter consolidated again is the same founding item: the database answers NO_CHANGE
    const again = harness({ scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    await again.run();
    expect(again.store.establishTopic.mock.calls[0][1].itemId).toBe(item.itemId);
  });

  it('D-3: nothing consolidation writes is anchored inside a conversation', async () => {
    const h = harness({ scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    await h.run();
    for (const write of h.store.establishTopic.mock.calls[0][3]) {
      expect(write.revision).not.toHaveProperty('sessionId');
      expect(write.revision).not.toHaveProperty('sourceCuId');
      expect(write.revision).not.toHaveProperty('threadId');
    }
    const renamed = harness({ answer: NAME_AND_GIST });
    await renamed.run();
    for (const write of writes(renamed)) {
      expect(write.revision).not.toHaveProperty('sessionId');
      expect(write.revision).not.toHaveProperty('sourceCuId');
    }
  });

  it('D-2: a refused establishment leaves the matter kept as an open matter; a held one stays owed; without a usable name nothing is established', async () => {
    const refused = harness({ scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    refused.store.establishTopic.mockResolvedValue({ outcome: 'REJECTED', reasonCode: 'ESTABLISHMENT_EVIDENCE_OF_A_TOPIC' });
    expect(await refused.run()).toMatchObject({ settled: 'DONE', applied: 1, refused: ['ESTABLISHMENT_EVIDENCE_OF_A_TOPIC'] });
    expect(refused.store.recordOpenMatter).toHaveBeenCalledTimes(1);
    const held = harness({ scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    held.store.establishTopic.mockResolvedValue({ outcome: 'HELD_OWED', reasonCode: null });
    expect(await held.run()).toMatchObject({ settled: 'RETRY' });
    expect(held.store.recordOpenMatter).not.toHaveBeenCalled();
    const unnamed = harness({ scope: OPEN_SCOPE, answer: { ...TOPIC_ANSWER, openMatters: [{ ...TOPIC_ANSWER.openMatters![0], name: null }] } as ConsolidationProposal });
    expect(await unnamed.run()).toMatchObject({ settled: 'DONE', refused: ['NAME_UNUSABLE'] });
    expect(unnamed.store.establishTopic).not.toHaveBeenCalled();
    expect(unnamed.store.recordOpenMatter).toHaveBeenCalledTimes(1);
  });
});
