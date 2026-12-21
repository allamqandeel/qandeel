import { currentAiUsageAttribution } from '../../ai-usage/ai-usage-attribution';
import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import type { ConsolidationBinding } from './consolidation-binding';
import type { ConsolidationStore, GroundedRevisionWrite, WriteAnswer } from './consolidation.repository';
import { ConsolidationProviderError, type ConsolidationProposal, type ConsolidationRequest, type ConsolidationResult, type ConsolidationScope, type ConsolidationWork } from './consolidation.types';
import { ConsolidationWorker, topicFoundingItemId } from './consolidation.worker';

// Every sentence here is synthetic. The database, the gate, the permits and the provider are all fakes.

const USER = '11111111-1111-4111-8111-111111111111';
const SESSION = '22222222-2222-4222-8222-222222222222';
const WORK_ID = '33333333-3333-4333-8333-333333333333';
const ITEM_ID = '55555555-5555-4555-8555-555555555555';
const T_GERMAN = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T_WORK = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa3';
const WORK: ConsolidationWork = { workId: WORK_ID, userId: USER, sessionId: SESSION, scopeKind: 'TOPIC', scopeId: T_GERMAN, trigger: 'SIGNAL', signals: ['STATED_FACT'], attempts: 1, consentEpoch: 4, mode: 'ACTIVE' };
const SCOPE: ConsolidationScope = {
  scopeKind: 'TOPIC',
  topic: { threadId: T_GERMAN, name: 'الألماني', gist: null, headRevisionId: 'head-german' },
  units: [
    { cuId: 'cu-1', speaker: 'USER', text: 'بذاكر ألماني كل يوم ساعة عشان امتحان مارس', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-2', speaker: 'USER', text: 'my manager moved the deadline again', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
  ],
  related: [],
  others: [{ threadId: T_WORK, name: 'work', gist: null }],
  live: null,
  reconciliation: null,
};
const NAME_AND_GIST: ConsolidationProposal = { verdict: null, reattributions: [],
  topics: [{ topic: 'T1', name: 'امتحان الألماني', gist: 'بيذاكر ألماني كل يوم عشان امتحان مارس.', relations: [], evidence: [{ unit: 'U1', owner: 'CONFIRMED' }] }] };
const MOVE: ConsolidationProposal = { verdict: null, topics: [], reattributions: [{ unit: 'U2', to: 'T2', evidence: [{ unit: 'U2', owner: 'STATED' }] }] };
const APPLIED: WriteAnswer = { outcome: 'APPLIED', reasonCode: null };

interface Harness {
  readonly worker: ConsolidationWorker;
  readonly store: { [K in keyof ConsolidationStore]: jest.Mock };
  readonly gate: { begin: jest.Mock };
  readonly acquire: jest.Mock;
  readonly release: jest.Mock;
  readonly consolidate: jest.Mock;
  readonly createBinding: jest.Mock;
  readonly observed: ConsolidationResult[];
}

function harness(options: { work?: ConsolidationWork | null; scope?: ConsolidationScope | null; answer?: ConsolidationProposal | Error } = {}): Harness {
  const work = options.work === undefined ? WORK : options.work;
  const store = {
    claim: jest.fn().mockResolvedValueOnce(work).mockResolvedValue(null),
    readScope: jest.fn().mockResolvedValue(options.scope === undefined ? SCOPE : options.scope),
    readHeads: jest.fn().mockResolvedValue(new Map([[T_WORK, 'head-work']])),
    recordGroundedRevision: jest.fn().mockResolvedValue(APPLIED),
    decideReconciliation: jest.fn().mockResolvedValue(APPLIED),
    recordOpenMatter: jest.fn().mockResolvedValue(APPLIED),
    establishTopic: jest.fn().mockResolvedValue(APPLIED),
    settle: jest.fn(async (_work: ConsolidationWork, _token: string, outcome: string) => outcome),
  };
  const gate = { begin: jest.fn().mockResolvedValue({ permitted: true, consentState: 'GRANTED', epoch: 4 }) };
  const release = jest.fn().mockResolvedValue(undefined);
  const acquire = jest.fn().mockResolvedValue({ waitedMs: 0, release });
  const answer = options.answer ?? { verdict: null, topics: [], reattributions: [] };
  const consolidate = jest.fn(async (_request: ConsolidationRequest) => {
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const binding: ConsolidationBinding = { provider: { consolidate }, providerName: 'FAKE', providerModel: 'fake-model', promptVersion: 'isr-01-consolidation-v3', reasoningEffort: 'medium' };
  const createBinding = jest.fn(() => binding);
  const observed: ConsolidationResult[] = [];
  const worker = new ConsolidationWorker({ store, gate, permits: { acquire } as unknown as BackgroundPermitGate, createBinding, observe: (result) => observed.push(result) });
  return { worker, store, gate, acquire, release, consolidate, createBinding, observed };
}
const settledWith = (h: Harness): unknown[] => h.store.settle.mock.calls.map((call) => [call[2], call[3]]);

describe('ConsolidationWorker: one claimed row', () => {
  it('does nothing when no row may run now', async () => {
    const h = harness({ work: null });
    expect(await h.worker.processOne()).toBeNull();
    expect(h.gate.begin).not.toHaveBeenCalled();
    expect(h.acquire).not.toHaveBeenCalled();
    expect(h.createBinding).not.toHaveBeenCalled();
    expect(h.store.settle).not.toHaveBeenCalled();
  });

  it('claims with a fresh token and uses that same token for the scope read and the settlement', async () => {
    const h = harness();
    await h.worker.processOne();
    const token = h.store.claim.mock.calls[0][0];
    expect(token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    expect(h.store.readScope).toHaveBeenCalledWith(WORK, token);
    expect(h.store.settle).toHaveBeenCalledWith(WORK, token, 'DONE', 'UNDERSTOOD_NOTHING_NEW');
  });

  it('DISCARDS without reading or asking when consent does not permit, or its epoch moved since the row was enqueued', async () => {
    for (const consent of [{ permitted: false, consentState: 'PAUSED', epoch: 4 }, { permitted: true, consentState: 'GRANTED', epoch: 5 }, { permitted: false, consentState: 'UNAVAILABLE', epoch: null }]) {
      const h = harness();
      h.gate.begin.mockResolvedValue(consent);
      expect(await h.worker.processOne()).toMatchObject({ settled: 'DISCARDED', cognitiveOutcome: null, applied: 0 });
      expect(h.gate.begin).toHaveBeenCalledWith(USER);
      expect(h.acquire).not.toHaveBeenCalled();
      expect(h.store.readScope).not.toHaveBeenCalled();
      expect(h.createBinding).not.toHaveBeenCalled();
      expect(settledWith(h)).toEqual([['DISCARDED', null]]);
    }
  });

  it('asks for the shared background permit without waiting and never in the critical window; no permit releases the claim as RETRY', async () => {
    const h = harness();
    h.acquire.mockResolvedValue(null);
    expect(await h.worker.processOne()).toMatchObject({ settled: 'RETRY', cognitiveOutcome: null });
    expect(h.acquire.mock.calls).toEqual([[USER, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: true, maxWaitMs: 0 }]]);
    expect(h.store.readScope).not.toHaveBeenCalled();
    expect(h.createBinding).not.toHaveBeenCalled();
    expect(settledWith(h)).toEqual([['RETRY', null]]);
  });

  it('settles nothing when the row is no longer held, and returns the permit', async () => {
    const h = harness({ scope: null });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'NOT_HOLDER' });
    expect(h.store.settle).not.toHaveBeenCalled();
    expect(h.createBinding).not.toHaveBeenCalled();
    expect(h.release).toHaveBeenCalledTimes(1);
  });

  it('asks nothing for a scope the database released no unit of', async () => {
    const h = harness({ scope: { ...SCOPE, units: [] } });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'UNDERSTOOD_NOTHING_NEW' });
    expect(h.createBinding).not.toHaveBeenCalled();
    expect(h.release).toHaveBeenCalledTimes(1);
  });

  it('makes ONE provider call inside the claim\'s own attribution scope, with a binding created lazily and once', async () => {
    const h = harness();
    let attribution: unknown = null;
    h.consolidate.mockImplementation(async () => { attribution = currentAiUsageAttribution(); return { verdict: null, topics: [], reattributions: [] }; });
    h.store.claim.mockReset().mockResolvedValueOnce(WORK).mockResolvedValueOnce(WORK).mockResolvedValue(null);
    await h.worker.processOne();
    await h.worker.processOne();
    expect(h.consolidate).toHaveBeenCalledTimes(2);
    expect(h.createBinding).toHaveBeenCalledTimes(1);
    expect(attribution).toMatchObject({ userId: USER, sessionId: SESSION });
    expect(h.consolidate.mock.calls[0][0]).toMatchObject({ scopeKind: 'TOPIC', trigger: 'SIGNAL', signals: ['STATED_FACT'] });
    expect(h.release).toHaveBeenCalledTimes(2);
  });

  it('a provider failure or an unusable envelope settles FAILED / FAILED_OWED; a consent refusal is DISCARDED, not a failure', async () => {
    for (const failure of [new ConsolidationProviderError('TIMEOUT'), new ConsolidationProviderError('INVALID_STRUCTURED_OUTPUT'), new Error('anything')]) {
      const h = harness({ answer: failure });
      expect(await h.worker.processOne()).toMatchObject({ settled: 'FAILED', cognitiveOutcome: 'FAILED_OWED' });
      expect(h.store.recordGroundedRevision).not.toHaveBeenCalled();
      expect(h.release).toHaveBeenCalledTimes(1);
    }
    const envelope = harness({ answer: { topics: 'no' } as unknown as ConsolidationProposal });
    expect(await envelope.worker.processOne()).toMatchObject({ settled: 'FAILED', cognitiveOutcome: 'FAILED_OWED' });
    const refusal = harness({ answer: new ConsolidationProviderError('PROVIDER_NOT_COVERED') });
    expect(await refusal.worker.processOne()).toMatchObject({ settled: 'DISCARDED', cognitiveOutcome: null });
  });

  it('a missing provider configuration fails the row, never the worker', async () => {
    const h = harness();
    h.createBinding.mockImplementation(() => { throw new Error('MODEL_PROVIDER is required'); });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'FAILED', cognitiveOutcome: 'FAILED_OWED' });
  });
});

const writes = (h: Harness): GroundedRevisionWrite[] => h.store.recordGroundedRevision.mock.calls.map((call) => call[1]);

describe('ConsolidationWorker: the writes of a TOPIC / ITEM / EPISODE row', () => {
  it('each revision is ONE grounded write (item + statement + revision), authored CONSOLIDATION, its basis chained through the topic\'s head', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 2, refused: [] });
    const [name, gist] = writes(h);
    expect(h.store.recordGroundedRevision).toHaveBeenCalledTimes(2);
    expect([name.item.itemKind, gist.item.itemKind]).toEqual(['TOPIC_NAME', 'TOPIC_GIST']);
    // CONFIRMED names no route and no earlier reference: the person's words are recorded as STATED, nothing is promoted.
    for (const write of [name, gist]) expect(write.item).toMatchObject({ responsibility: 'CONSOLIDATION', subjectId: T_GERMAN, sessionId: SESSION, sourceCuId: 'cu-1', promptVersion: 'isr-01-consolidation-v3', references: [{ cuId: 'cu-1', owner: 'STATED' }] });
    // Only a gist carries a statement, and it travels WITH its item and revision: never a separate write.
    expect([name.statement, gist.statement]).toEqual([null, 'بيذاكر ألماني كل يوم عشان امتحان مارس.']);
    expect(name.revision).toMatchObject({ kind: 'NAME', author: 'CONSOLIDATION', reasonCode: 'CONSOLIDATED', threadId: T_GERMAN, nameText: 'امتحان الألماني', basisRevisionId: 'head-german',
      evidenceItemId: name.item.itemId, promptVersion: 'isr-01-consolidation-v3', model: 'fake-model', reasoningEffort: 'medium' });
    expect(gist.revision).toMatchObject({ kind: 'GIST', basisRevisionId: name.revision.revisionId, evidenceItemId: gist.item.itemId });
    expect(gist.revision).not.toHaveProperty('nameText');
    expect(gist.revision).not.toHaveProperty('detached');
    // The scope read stated the head: no second read.
    expect(h.store.readHeads).not.toHaveBeenCalled();
    expect(h.store.decideReconciliation).not.toHaveBeenCalled();
  });

  it('ITEM (owed): a unit re-read with hindsight is reattributed, based on the target topic\'s head read from the server', async () => {
    const h = harness({ work: { ...WORK, scopeKind: 'ITEM', trigger: 'OWED' }, scope: { ...SCOPE, scopeKind: 'ITEM', topic: null, others: [{ threadId: T_GERMAN, name: 'الألماني', gist: null }, ...SCOPE.others] }, answer: MOVE });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 1 });
    expect(h.store.readHeads.mock.calls).toEqual([[USER, SESSION]]);
    const [write] = writes(h);
    expect(write.item).toMatchObject({ responsibility: 'CONSOLIDATION', itemKind: 'UNIT_ATTRIBUTION', subjectId: T_WORK, sourceCuId: 'cu-2', references: [{ cuId: 'cu-2', owner: 'STATED' }] });
    expect(write.revision).toMatchObject({ kind: 'REATTRIBUTION', author: 'CONSOLIDATION', threadId: T_WORK, subjectCuId: 'cu-2', basisRevisionId: 'head-work' });
    expect(write.revision).not.toHaveProperty('detached');
    expect(write.statement).toBeNull();
  });

  it('a topic with no known head is offered on no basis: the database, not the worker, decides whether that is stale', async () => {
    const h = harness({ scope: { ...SCOPE, topic: { threadId: T_GERMAN, name: 'الألماني', gist: null } }, answer: NAME_AND_GIST });
    h.store.readHeads.mockResolvedValue(new Map());
    await h.worker.processOne();
    expect(h.store.readHeads).toHaveBeenCalledTimes(1);
    expect(writes(h)[0].revision).toHaveProperty('basisRevisionId', null);
  });

  it('a refused proposal costs only itself', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    h.store.recordGroundedRevision.mockResolvedValueOnce({ outcome: 'REJECTED', reasonCode: 'REVISION_BASIS_STALE' }).mockResolvedValue(APPLIED);
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'PARTLY_UNDERSTOOD', applied: 1, refused: ['REVISION_BASIS_STALE'] });
    // The refused name did not move the head: the gist still rests on the head that was read.
    expect(writes(h)[1].revision).toMatchObject({ kind: 'GIST', basisRevisionId: 'head-german' });

    const suppressed = harness({ answer: NAME_AND_GIST });
    suppressed.store.recordGroundedRevision.mockResolvedValueOnce({ outcome: 'DISCARDED_SUPPRESSED', reasonCode: null }).mockResolvedValue(APPLIED);
    expect(await suppressed.worker.processOne()).toMatchObject({ applied: 1, refused: ['DISCARDED_SUPPRESSED'] });
    expect(suppressed.store.recordGroundedRevision).toHaveBeenCalledTimes(2);

    const transport = harness({ answer: NAME_AND_GIST });
    transport.store.recordGroundedRevision.mockRejectedValueOnce(new Error('down')).mockResolvedValue(APPLIED);
    expect(await transport.worker.processOne()).toMatchObject({ settled: 'DONE', applied: 1, refused: ['KNOWLEDGE_WRITE_UNAVAILABLE'] });
  });

  it('9.4: a refused gist is ONE refused call - there is no separate statement write that could outlive it', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    h.store.recordGroundedRevision.mockResolvedValueOnce(APPLIED).mockResolvedValueOnce({ outcome: 'REJECTED', reasonCode: 'REVISION_BASIS_STALE' });
    expect(await h.worker.processOne()).toMatchObject({ applied: 1, refused: ['REVISION_BASIS_STALE'] });
    expect(Object.keys(h.store).sort()).toEqual(['claim', 'decideReconciliation', 'establishTopic', 'readHeads', 'readScope', 'recordGroundedRevision', 'recordOpenMatter', 'settle']);
    expect(writes(h)[1]).toMatchObject({ statement: 'بيذاكر ألماني كل يوم عشان امتحان مارس.', revision: { kind: 'GIST' } });
  });

  it('a proposal the validator refused is counted with the database\'s refusals, and its neighbour is still written', async () => {
    const h = harness({ answer: { verdict: null, reattributions: [{ unit: 'U9', to: 'T2', evidence: [] }], topics: NAME_AND_GIST.topics } });
    expect(await h.worker.processOne()).toMatchObject({ cognitiveOutcome: 'PARTLY_UNDERSTOOD', applied: 2, refused: ['REATTRIBUTION_UNIT_UNKNOWN'] });
  });

  it('9.3: a move to NO topic is a detached REATTRIBUTION in the ledger of the topic the unit LEAVES, resting on the person\'s own unit', async () => {
    const h = harness({ answer: { verdict: null, topics: [], reattributions: [{ unit: 'U2', to: 'NONE', evidence: [{ unit: 'U2', owner: 'STATED' }] }] } });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 1, refused: [] });
    const [write] = writes(h);
    expect(write.item).toMatchObject({ responsibility: 'CONSOLIDATION', itemKind: 'UNIT_ATTRIBUTION', subjectId: T_GERMAN, sourceCuId: 'cu-2', references: [{ cuId: 'cu-2', owner: 'STATED' }] });
    expect(write.revision).toMatchObject({ kind: 'REATTRIBUTION', threadId: T_GERMAN, subjectCuId: 'cu-2', detached: true, basisRevisionId: 'head-german', evidenceItemId: write.item.itemId });
    expect(write.statement).toBeNull();
  });

  it('9.3: a move to NO topic that cites only ANDEEL, or nothing, writes nothing', async () => {
    const scope: ConsolidationScope = { ...SCOPE, units: [...SCOPE.units, { cuId: 'cu-3', speaker: 'ASSISTANT', text: 'ده مالوش علاقة بالألماني', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false }] };
    for (const evidence of [[{ unit: 'U3', owner: 'STATED' as const }], []]) {
      const h = harness({ scope, answer: { verdict: null, topics: [], reattributions: [{ unit: 'U2', to: 'NONE', evidence }] } });
      expect(await h.worker.processOne()).toMatchObject({ applied: 0, cognitiveOutcome: 'PARTLY_UNDERSTOOD' });
      expect(h.store.recordGroundedRevision).not.toHaveBeenCalled();
    }
  });

  it('SHADOW: the writer answers SHADOW_ONLY; nothing is applied, nothing is counted as refused', async () => {
    const h = harness({ work: { ...WORK, mode: 'SHADOW' }, answer: NAME_AND_GIST });
    h.store.recordGroundedRevision.mockResolvedValue({ outcome: 'SHADOW_ONLY', reasonCode: null });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'UNDERSTOOD_NOTHING_NEW', applied: 0, refused: [] });
  });

  it('9.7: a responsibility put on HOLD mid-row releases the claim uncounted (RETRY), records no outcome and stops writing', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    h.store.recordGroundedRevision.mockResolvedValue({ outcome: 'HELD_OWED', reasonCode: null });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'RETRY', cognitiveOutcome: null, applied: 0, refused: [] });
    expect(h.store.recordGroundedRevision).toHaveBeenCalledTimes(1);
    expect(settledWith(h)).toEqual([['RETRY', null]]);
    expect(h.release).toHaveBeenCalledTimes(1);
  });

  it('a person no longer in the new architecture (NOT_ACTIVE) has the row DISCARDED, never failed', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    h.store.recordGroundedRevision.mockResolvedValue({ outcome: 'NOT_ACTIVE', reasonCode: null });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DISCARDED', cognitiveOutcome: null });
    expect(settledWith(h)).toEqual([['DISCARDED', null]]);
  });

  it('the database\'s word at the attempt bound is reported: a FAILED that is terminal is FAILED_OWED', async () => {
    const h = harness({ answer: new ConsolidationProviderError('TIMEOUT') });
    h.store.settle.mockResolvedValue('FAILED_OWED');
    expect(await h.worker.processOne()).toMatchObject({ settled: 'FAILED_OWED', cognitiveOutcome: 'FAILED_OWED' });
    expect(settledWith(h)).toEqual([['FAILED', 'FAILED_OWED']]);
  });
});

describe('ConsolidationWorker: a RECONCILIATION row', () => {
  const work: ConsolidationWork = { ...WORK, scopeKind: 'RECONCILIATION', scopeId: ITEM_ID, trigger: 'DISAGREEMENT', signals: [] };
  const scope: ConsolidationScope = { ...SCOPE, scopeKind: 'RECONCILIATION', topic: null, live: { label: 'الشغل', kind: null, confidence: null, threadId: T_WORK },
    others: [{ threadId: T_GERMAN, name: 'الألماني', gist: null, headRevisionId: 'head-german' }, { threadId: T_WORK, name: 'work', gist: null, headRevisionId: null }] };
  const adopted: ConsolidationProposal = { verdict: 'LIVE_ADOPTED', reattributions: [
    { unit: 'U2', to: 'T2', evidence: [{ unit: 'U2', owner: 'STATED' }] }, { unit: 'U1', to: 'T2', evidence: [{ unit: 'U1', owner: 'STATED' }] }], topics: [] };

  it('writes the verdict and its grounded revisions through ONE decision and nothing before it, authored RECONCILIATION, chained within the decision', async () => {
    const h = harness({ work, scope, answer: adopted });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 2, refused: [] });
    // 9.4: no evidence item or statement is written ahead of the decision - a refused decision leaves nothing.
    expect(h.store.recordGroundedRevision).not.toHaveBeenCalled();
    expect(h.store.decideReconciliation).toHaveBeenCalledTimes(1);
    const [userId, itemId, token, decision] = h.store.decideReconciliation.mock.calls[0];
    expect([userId, itemId, token]).toEqual([USER, ITEM_ID, h.store.claim.mock.calls[0][0]]);
    expect(decision).toMatchObject({ verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED' });
    const grounded: GroundedRevisionWrite[] = decision.revisions;
    expect(grounded).toHaveLength(2);
    expect(grounded[0].revision).toMatchObject({ kind: 'REATTRIBUTION', author: 'RECONCILIATION', reasonCode: 'LIVE_ADOPTED', threadId: T_WORK, subjectCuId: 'cu-2', basisRevisionId: null, evidenceItemId: grounded[0].item.itemId });
    expect(grounded[1].revision).toMatchObject({ subjectCuId: 'cu-1', basisRevisionId: grounded[0].revision.revisionId });
    expect(grounded.map((write) => [write.item.responsibility, write.statement])).toEqual([['RECONCILIATION', null], ['RECONCILIATION', null]]);
    expect(h.store.readHeads).not.toHaveBeenCalled();
  });

  it('9.3: a reconciliation may move a unit to NO topic, as a detached revision of the topic it leaves', async () => {
    const h = harness({ work, scope, answer: { verdict: 'BOTH_REFINED', topics: [], reattributions: [{ unit: 'U2', to: 'NONE', evidence: [{ unit: 'U2', owner: 'STATED' }] }] } });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 1 });
    const [write] = h.store.decideReconciliation.mock.calls[0][3].revisions as GroundedRevisionWrite[];
    expect(write.revision).toMatchObject({ kind: 'REATTRIBUTION', author: 'RECONCILIATION', threadId: T_GERMAN, subjectCuId: 'cu-2', detached: true, basisRevisionId: 'head-german' });
    expect(write.item).toMatchObject({ subjectId: T_GERMAN, references: [{ cuId: 'cu-2', owner: 'STATED' }] });
  });

  it('0287: a live reading named without a topic may be adopted by establishing it - inside the ONE decision, by the canonical establishment', async () => {
    const labelOnly: ConsolidationScope = { ...scope, live: { label: 'ضغط الشغل', kind: 'CONCERN', confidence: 'HIGH', threadId: null } };
    const h = harness({ work, scope: labelOnly, answer: { verdict: 'BOTH_REFINED', topics: [],
      reattributions: [{ unit: 'U2', to: 'NONE', evidence: [{ unit: 'U2', owner: 'STATED' }] }],
      openMatters: [{ establish: true, name: 'ضغط الشغل', gist: 'مديره بيأجل الميعاد كل مرة.', evidence: [{ unit: 'U2', owner: 'STATED' }] }] } });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 2, refused: [] });
    // Nothing is established beside the decision: a refused decision leaves no topic behind.
    expect(h.store.establishTopic).not.toHaveBeenCalled();
    expect(h.store.recordOpenMatter).not.toHaveBeenCalled();
    const decision = h.store.decideReconciliation.mock.calls[0][3];
    expect(decision).toMatchObject({ verdict: 'BOTH_REFINED', reasonCode: 'BOTH_REFINED' });
    expect(decision.revisions).toHaveLength(1);
    expect(decision.revisions[0].revision).toMatchObject({ kind: 'REATTRIBUTION', author: 'RECONCILIATION', subjectCuId: 'cu-2', detached: true });
    expect(decision.establish).toHaveLength(1);
    const [founding] = decision.establish;
    expect(founding.item).toMatchObject({ responsibility: 'CONSOLIDATION', itemKind: 'TOPIC_ESTABLISHMENT', subjectId: null, sourceCuId: 'cu-2', references: [{ cuId: 'cu-2', owner: 'STATED' }] });
    expect(founding.item.itemId).toBe(topicFoundingItemId(USER, 'cu-2'));
    expect(founding.statement).toBe('مديره بيأجل الميعاد كل مرة.');
    expect(founding.writes.map((write: { revision: { kind: string; author: string } }) => [write.revision.kind, write.revision.author]))
      .toEqual([['NAME', 'CONSOLIDATION'], ['GIST', 'CONSOLIDATION'], ['REATTRIBUTION', 'CONSOLIDATION']]);
  });

  it('0287: a verdict that changes nothing carries no establishment', async () => {
    const h = harness({ work, scope, answer: { verdict: 'DURABLE_STANDS', topics: [], reattributions: [],
      openMatters: [{ establish: true, name: 'x', gist: 'مديره بيأجل الميعاد.', evidence: [{ unit: 'U2', owner: 'STATED' }] }] } });
    h.store.decideReconciliation.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: 'DURABLE_STANDS' });
    await h.worker.processOne();
    expect(h.store.decideReconciliation.mock.calls[0][3]).toEqual({ verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_STANDS', revisions: [] });
  });

  it('DURABLE_STANDS and STILL_OPEN write no revision and no evidence item', async () => {
    const stands = harness({ work, scope, answer: { ...adopted, verdict: 'DURABLE_STANDS' } });
    stands.store.decideReconciliation.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: 'DURABLE_STANDS' });
    expect(await stands.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'UNDERSTOOD_NOTHING_NEW', applied: 0, refused: [] });
    expect(stands.store.decideReconciliation.mock.calls[0][3]).toEqual({ verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_STANDS', revisions: [] });
    expect(stands.store.recordGroundedRevision).not.toHaveBeenCalled();

    const open = harness({ work, scope, answer: { ...adopted, verdict: 'STILL_OPEN' } });
    open.store.decideReconciliation.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: 'STILL_OPEN' });
    expect(await open.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'NOT_YET_CLEAR', applied: 0 });
  });

  it('a revising verdict none of whose revisions survived decides STILL_OPEN, never an empty adoption', async () => {
    const h = harness({ work, scope, answer: { verdict: 'LIVE_ADOPTED', topics: [], reattributions: [{ unit: 'U2', to: 'T2', evidence: [] }] } });
    h.store.decideReconciliation.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: 'STILL_OPEN' });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'NOT_YET_CLEAR', applied: 0, refused: ['WITHOUT_EVIDENCE', 'VERDICT_WITHOUT_REVISIONS'] });
    expect(h.store.decideReconciliation.mock.calls[0][3]).toEqual({ verdict: 'STILL_OPEN', reasonCode: 'STILL_OPEN', revisions: [] });
  });

  it('9.5: a decision the database refuses as STALE - whatever its reason - applies nothing, stays open, and settles ONCE (no loop)', async () => {
    for (const answer of [{ outcome: 'STALE', reasonCode: 'STALE' }, { outcome: 'STALE', reasonCode: 'STALE_TOPIC_CHANGED' }, { outcome: 'STILL_OPEN', reasonCode: 'REVISION_BASIS_STALE' }, { outcome: 'REJECTED', reasonCode: 'STALE' }]) {
      const h = harness({ work, scope, answer: adopted });
      h.store.decideReconciliation.mockResolvedValue(answer);
      expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'NOT_YET_CLEAR', applied: 0, refused: [answer.reasonCode] });
      expect(settledWith(h)).toEqual([['DONE', 'NOT_YET_CLEAR']]);
      expect(h.store.decideReconciliation).toHaveBeenCalledTimes(1);
    }
  });

  it('9.7: RECONCILIATION put on HOLD mid-row releases the claim uncounted; NOT_ACTIVE discards the row', async () => {
    const held = harness({ work, scope, answer: adopted });
    held.store.decideReconciliation.mockResolvedValue({ outcome: 'HELD_OWED', reasonCode: null });
    expect(await held.worker.processOne()).toMatchObject({ settled: 'RETRY', cognitiveOutcome: null, applied: 0 });
    expect(settledWith(held)).toEqual([['RETRY', null]]);
    const legacy = harness({ work, scope, answer: adopted });
    legacy.store.decideReconciliation.mockResolvedValue({ outcome: 'NOT_ACTIVE', reasonCode: null });
    expect(await legacy.worker.processOne()).toMatchObject({ settled: 'DISCARDED', cognitiveOutcome: null });
  });

  it('a decision that does not land fails the row for the database\'s bounded retry', async () => {
    const h = harness({ work, scope, answer: adopted });
    h.store.decideReconciliation.mockRejectedValue(new Error('down'));
    expect(await h.worker.processOne()).toMatchObject({ settled: 'FAILED', cognitiveOutcome: 'FAILED_OWED' });
    expect(h.release).toHaveBeenCalledTimes(1);
  });
});

describe('ConsolidationWorker: the scan', () => {
  it('takes rows one at a time until none is left, and never overlaps itself', async () => {
    const h = harness();
    h.store.claim.mockReset().mockResolvedValueOnce(WORK).mockResolvedValueOnce(WORK).mockResolvedValue(null);
    const [first, second] = [h.worker.drain(), h.worker.drain()];
    expect(first).toBe(second);
    await first;
    expect(h.store.claim).toHaveBeenCalledTimes(3);
    expect(h.observed.map((result) => result.settled)).toEqual(['DONE', 'DONE']);
  });

  it('yields after a row that found no capacity, instead of claiming it again at once', async () => {
    const h = harness();
    h.store.claim.mockReset().mockResolvedValue(WORK);
    h.acquire.mockResolvedValue(null);
    await h.worker.drain();
    expect(h.store.claim).toHaveBeenCalledTimes(1);
  });

  it('never throws: a claim or a settlement that fails in transport ends the scan', async () => {
    const claim = harness();
    claim.store.claim.mockReset().mockRejectedValue(new Error('down'));
    await expect(claim.worker.drain()).resolves.toBeUndefined();
    const settle = harness();
    settle.store.settle.mockRejectedValue(new Error('down'));
    await expect(settle.worker.drain()).resolves.toBeUndefined();
    expect(settle.release).toHaveBeenCalledTimes(1);
  });

  it('start scans at once and stop waits for the row in flight; nothing is claimed after stop', async () => {
    const h = harness();
    h.worker.start();
    await h.worker.stop();
    const claimed = h.store.claim.mock.calls.length;
    expect(claimed).toBeGreaterThanOrEqual(1);
    expect(h.store.settle).toHaveBeenCalledTimes(1);
    h.worker.start();
    await h.worker.drain();
    expect(h.store.claim.mock.calls.length).toBe(claimed);
  });
});

describe('ConsolidationWorker: reconsideration and hearing (0275)', () => {
  const work: ConsolidationWork = { ...WORK, scopeKind: 'RECONCILIATION', scopeId: ITEM_ID, trigger: 'DISAGREEMENT', signals: [] };
  const TURN = 'eeeeeeee-eeee-5eee-8eee-eeeeeeeeeee1';
  const LATER_TURN = 'eeeeeeee-eeee-5eee-8eee-eeeeeeeeeee2';
  const base: ConsolidationScope = { ...SCOPE, scopeKind: 'RECONCILIATION', topic: null, live: { label: 'الشغل', kind: null, confidence: null, threadId: T_WORK },
    others: [{ threadId: T_GERMAN, name: 'الألماني', gist: null, headRevisionId: 'head-german' }, { threadId: T_WORK, name: 'work', gist: null, headRevisionId: null }] };
  const reconsidered: ConsolidationScope = {
    ...base, reconciliation: { turnId: TURN, reconsiderations: 1 },
    units: [{ ...base.units[0], turnId: TURN }, { ...base.units[1], turnId: TURN },
      { cuId: 'cu-3', speaker: 'USER', text: 'قصدي إن الشغل هو اللي معطلني', sessionId: SESSION, threadId: null, turnId: LATER_TURN, hearingDoubtful: false }],
  };
  const adopted: ConsolidationProposal = { verdict: 'LIVE_ADOPTED', topics: [], reattributions: [{ unit: 'U2', to: 'T2', evidence: [{ unit: 'U3', owner: 'STATED' }] }] };

  it('an item offered again is ONE ordinary row: asked once, on a request that says it is a reconsideration and marks what came since', async () => {
    const h = harness({ work, scope: reconsidered, answer: adopted });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 1, refused: [] });
    expect(h.consolidate).toHaveBeenCalledTimes(1);
    const request = h.consolidate.mock.calls[0][0] as ConsolidationRequest;
    expect(request.reconsideration).toBe(1);
    expect(request.units.map((unit) => [unit.ref, unit.later])).toEqual([['U1', false], ['U2', false], ['U3', true]]);
    // The correction rests on the NEW evidence: the later unit is the reference of the revision's item.
    const [write] = h.store.decideReconciliation.mock.calls[0][3].revisions as GroundedRevisionWrite[];
    expect(write.revision).toMatchObject({ kind: 'REATTRIBUTION', author: 'RECONCILIATION', threadId: T_WORK, subjectCuId: 'cu-2' });
    expect(write.item.references).toEqual([{ cuId: 'cu-3', owner: 'STATED' }]);
  });

  it('an item left open or stale is never asked again from here: one claim, one request, one decision, one settlement - the database re-offers it', async () => {
    for (const answer of [{ outcome: 'STALE', reasonCode: 'STALE' }, { outcome: 'NO_CHANGE', reasonCode: 'STILL_OPEN' }]) {
      const h = harness({ work, scope: reconsidered, answer: answer.outcome === 'STALE' ? adopted : { ...adopted, verdict: 'STILL_OPEN' } });
      h.store.decideReconciliation.mockResolvedValue(answer);
      await h.worker.drain();
      expect(h.consolidate).toHaveBeenCalledTimes(1);
      expect(h.store.decideReconciliation).toHaveBeenCalledTimes(1);
      expect(settledWith(h)).toEqual([['DONE', 'NOT_YET_CLEAR']]);
      // The scan asked the database for the next row and was given none: nothing here re-queues the item.
      expect(h.store.claim).toHaveBeenCalledTimes(2);
    }
  });

  it('an item that ended while its row was in flight (SUPERSEDED, UNRESOLVED: the database answers ALREADY_DECIDED) changes nothing and is not open', async () => {
    const h = harness({ work, scope: reconsidered, answer: adopted });
    h.store.decideReconciliation.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: 'ALREADY_DECIDED' });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'UNDERSTOOD_NOTHING_NEW', applied: 0, refused: [] });
  });

  it('a reconciliation whose only correction rests on doubtfully heard words decides STILL_OPEN and writes nothing', async () => {
    const doubtful: ConsolidationScope = { ...reconsidered, units: reconsidered.units.map((unit) => (unit.cuId === 'cu-3' ? { ...unit, hearingDoubtful: true } : unit)) };
    const h = harness({ work, scope: doubtful, answer: adopted });
    h.store.decideReconciliation.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: 'STILL_OPEN' });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'NOT_YET_CLEAR', applied: 0, refused: ['RESTS_ON_UNCERTAIN_HEARING', 'VERDICT_WITHOUT_REVISIONS'] });
    expect((h.consolidate.mock.calls[0][0] as ConsolidationRequest).units.map((unit) => unit.hearingDoubtful)).toEqual([false, false, true]);
    expect(h.store.decideReconciliation.mock.calls[0][3]).toEqual({ verdict: 'STILL_OPEN', reasonCode: 'STILL_OPEN', revisions: [] });
  });

  it('a consolidation: a gist resting only on doubtfully heard words is refused alone; the move resting on clear words is written', async () => {
    const scope: ConsolidationScope = { ...SCOPE, units: [{ ...SCOPE.units[0], hearingDoubtful: true }, SCOPE.units[1]] };
    const answer: ConsolidationProposal = { verdict: null,
      topics: [{ topic: 'T1', name: null, gist: 'بيذاكر ألماني كل يوم عشان امتحان مارس.', relations: [], evidence: [{ unit: 'U1', owner: 'STATED' }] }],
      reattributions: [{ unit: 'U2', to: 'T2', evidence: [{ unit: 'U2', owner: 'STATED' }] }] };
    const h = harness({ scope, answer });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'PARTLY_UNDERSTOOD', applied: 1, refused: ['RESTS_ON_UNCERTAIN_HEARING'] });
    expect(h.store.recordGroundedRevision).toHaveBeenCalledTimes(1);
    expect((h.store.recordGroundedRevision.mock.calls[0][1] as GroundedRevisionWrite).revision).toMatchObject({ kind: 'REATTRIBUTION', subjectCuId: 'cu-2' });
  });
});

describe('ConsolidationWorker: open matters (Stage 2 semantic completion, P-5)', () => {
  const OPEN_SCOPE: ConsolidationScope = { ...SCOPE, scopeKind: 'EPISODE', topic: null, units: [
    { cuId: 'cu-1', speaker: 'USER', text: 'بفكر أفتح ورشة نجارة السنة الجاية', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-2', speaker: 'USER', text: 'والورشة محتاجة مكان واسع', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false },
  ] };
  const OPEN_WORK: ConsolidationWork = { ...WORK, scopeKind: 'EPISODE', scopeId: SESSION, trigger: 'EPISODE_BOUNDARY' };
  const ANSWER = { verdict: null, topics: [], reattributions: [], openMatters: [{ gist: 'بيفكر يفتح ورشة نجارة.', evidence: [{ unit: 'U1', owner: 'STATED' }, { unit: 'U2', owner: 'STATED' }] }] } as ConsolidationProposal;

  it('records a recognised matter through the existing evidence writers, once per matter, and establishes nothing', async () => {
    const h = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: ANSWER });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 1, refused: [] });
    expect(h.store.recordGroundedRevision).not.toHaveBeenCalled();
    expect(h.store.recordOpenMatter).toHaveBeenCalledTimes(1);
    const [userId, item, statement] = h.store.recordOpenMatter.mock.calls[0];
    expect([userId, statement]).toEqual([USER, 'بيفكر يفتح ورشة نجارة.']);
    expect(item).toMatchObject({ responsibility: 'CONSOLIDATION', itemKind: 'OPEN_MATTER', subjectId: null, sessionId: SESSION, sourceCuId: 'cu-1',
      promptVersion: 'isr-01-consolidation-v3', references: [{ cuId: 'cu-1', owner: 'STATED' }, { cuId: 'cu-2', owner: 'STATED' }] });
    expect(h.store.establishTopic).not.toHaveBeenCalled();
    // the same matter, consolidated again, is the same item: nothing is recorded twice
    const again = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: ANSWER });
    await again.worker.processOne();
    expect(again.store.recordOpenMatter.mock.calls[0][1].itemId).toBe(item.itemId);
    expect(item.itemId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/u);
  });

  it('a held responsibility keeps the work owed; a matter already told changes nothing', async () => {
    const held = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: ANSWER });
    held.store.recordOpenMatter.mockResolvedValue({ outcome: 'HELD_OWED', reasonCode: null });
    expect(await held.worker.processOne()).toMatchObject({ settled: 'RETRY' });
    const told = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: ANSWER });
    told.store.recordOpenMatter.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: null });
    expect(await told.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'UNDERSTOOD_NOTHING_NEW', applied: 0 });
  });

  // Focused completion (D-2 / D-3)
  const TOPIC_ANSWER = { verdict: null, topics: [], reattributions: [], openMatters: [{ establish: true, name: 'ورشة النجارة', gist: 'بيفكر يفتح ورشة نجارة.',
    evidence: [{ unit: 'U1', owner: 'STATED' }, { unit: 'U2', owner: 'STATED' }] }] } as ConsolidationProposal;

  it('D-2: a matter judged a topic is established now - its name, its gist and its units in ledger order - and is not also kept as an open matter', async () => {
    const h = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 1, refused: [] });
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
    const again = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    await again.worker.processOne();
    expect(again.store.establishTopic.mock.calls[0][1].itemId).toBe(item.itemId);
  });

  it('D-3: nothing consolidation writes is anchored inside a conversation', async () => {
    const h = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    await h.worker.processOne();
    for (const write of h.store.establishTopic.mock.calls[0][3]) {
      expect(write.revision).not.toHaveProperty('sessionId');
      expect(write.revision).not.toHaveProperty('sourceCuId');
      expect(write.revision).not.toHaveProperty('threadId');
    }
    const renamed = harness({ answer: NAME_AND_GIST });
    await renamed.worker.processOne();
    for (const write of writes(renamed)) {
      expect(write.revision).not.toHaveProperty('sessionId');
      expect(write.revision).not.toHaveProperty('sourceCuId');
    }
  });

  it('D-2: a refused establishment leaves the matter kept as an open matter; a held one stays owed; without a usable name nothing is established', async () => {
    const refused = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    refused.store.establishTopic.mockResolvedValue({ outcome: 'REJECTED', reasonCode: 'ESTABLISHMENT_EVIDENCE_OF_A_TOPIC' });
    expect(await refused.worker.processOne()).toMatchObject({ settled: 'DONE', applied: 1, refused: ['ESTABLISHMENT_EVIDENCE_OF_A_TOPIC'] });
    expect(refused.store.recordOpenMatter).toHaveBeenCalledTimes(1);
    const held = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: TOPIC_ANSWER });
    held.store.establishTopic.mockResolvedValue({ outcome: 'HELD_OWED', reasonCode: null });
    expect(await held.worker.processOne()).toMatchObject({ settled: 'RETRY' });
    expect(held.store.recordOpenMatter).not.toHaveBeenCalled();
    const unnamed = harness({ work: OPEN_WORK, scope: OPEN_SCOPE, answer: { ...TOPIC_ANSWER, openMatters: [{ ...TOPIC_ANSWER.openMatters![0], name: null }] } as ConsolidationProposal });
    expect(await unnamed.worker.processOne()).toMatchObject({ settled: 'DONE', refused: ['NAME_UNUSABLE'] });
    expect(unnamed.store.establishTopic).not.toHaveBeenCalled();
    expect(unnamed.store.recordOpenMatter).toHaveBeenCalledTimes(1);
  });
});
