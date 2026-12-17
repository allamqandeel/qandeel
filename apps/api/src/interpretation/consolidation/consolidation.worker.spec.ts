import { currentAiUsageAttribution } from '../../ai-usage/ai-usage-attribution';
import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import type { ConsolidationBinding } from './consolidation-binding';
import type { ConsolidationStore, RevisionWrite, WriteAnswer } from './consolidation.repository';
import { ConsolidationProviderError, type ConsolidationProposal, type ConsolidationRequest, type ConsolidationResult, type ConsolidationScope, type ConsolidationWork } from './consolidation.types';
import { ConsolidationWorker } from './consolidation.worker';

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
    { cuId: 'cu-1', speaker: 'USER', text: 'بذاكر ألماني كل يوم ساعة عشان امتحان مارس', sessionId: SESSION, threadId: T_GERMAN },
    { cuId: 'cu-2', speaker: 'USER', text: 'my manager moved the deadline again', sessionId: SESSION, threadId: T_GERMAN },
  ],
  related: [],
  others: [{ threadId: T_WORK, name: 'work', gist: null }],
  live: null,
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
    recordEvidenceItem: jest.fn().mockResolvedValue(APPLIED),
    recordStatement: jest.fn().mockResolvedValue('RECORDED'),
    recordRevision: jest.fn().mockResolvedValue(APPLIED),
    decideReconciliation: jest.fn().mockResolvedValue(APPLIED),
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
  const binding: ConsolidationBinding = { provider: { consolidate }, providerName: 'FAKE', providerModel: 'fake-model', promptVersion: 'isr-01-consolidation-v1', reasoningEffort: 'medium' };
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
      expect(h.store.recordEvidenceItem).not.toHaveBeenCalled();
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

describe('ConsolidationWorker: the writes of a TOPIC / ITEM / EPISODE row', () => {
  it('each revision rests on its own evidence item, authored CONSOLIDATION, its basis chained through the topic\'s head', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 2, refused: [] });
    const items = h.store.recordEvidenceItem.mock.calls.map((call) => call[1]);
    expect(items.map((item) => item.itemKind)).toEqual(['TOPIC_NAME', 'TOPIC_GIST']);
    // CONFIRMED names no route and no earlier reference: the person's words are recorded as STATED, nothing is promoted.
    for (const item of items) expect(item).toMatchObject({ responsibility: 'CONSOLIDATION', subjectId: T_GERMAN, sessionId: SESSION, sourceCuId: 'cu-1', promptVersion: 'isr-01-consolidation-v1', references: [{ cuId: 'cu-1', owner: 'STATED' }] });
    expect(h.store.recordStatement.mock.calls).toEqual([[USER, items[1].itemId, 'بيذاكر ألماني كل يوم عشان امتحان مارس.']]);
    const revisions: RevisionWrite[] = h.store.recordRevision.mock.calls.map((call) => call[1]);
    expect(revisions[0]).toMatchObject({ kind: 'NAME', author: 'CONSOLIDATION', reasonCode: 'CONSOLIDATED', threadId: T_GERMAN, nameText: 'امتحان الألماني', basisRevisionId: 'head-german',
      evidenceItemId: items[0].itemId, sessionId: SESSION, sourceCuId: 'cu-1', promptVersion: 'isr-01-consolidation-v1', model: 'fake-model', reasoningEffort: 'medium' });
    expect(revisions[1]).toMatchObject({ kind: 'GIST', basisRevisionId: revisions[0].revisionId, evidenceItemId: items[1].itemId });
    expect(revisions[1]).not.toHaveProperty('nameText');
    // The scope read stated the head: no second read.
    expect(h.store.readHeads).not.toHaveBeenCalled();
    expect(h.store.decideReconciliation).not.toHaveBeenCalled();
  });

  it('ITEM (owed): a unit re-read with hindsight is reattributed, based on the target topic\'s head read from the server', async () => {
    const h = harness({ work: { ...WORK, scopeKind: 'ITEM', trigger: 'OWED' }, scope: { ...SCOPE, scopeKind: 'ITEM', topic: null, others: [{ threadId: T_GERMAN, name: 'الألماني', gist: null }, ...SCOPE.others] }, answer: MOVE });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 1 });
    expect(h.store.readHeads.mock.calls).toEqual([[USER, SESSION]]);
    expect(h.store.recordEvidenceItem.mock.calls[0][1]).toMatchObject({ responsibility: 'CONSOLIDATION', itemKind: 'UNIT_ATTRIBUTION', subjectId: T_WORK, sourceCuId: 'cu-2', references: [{ cuId: 'cu-2', owner: 'STATED' }] });
    expect(h.store.recordRevision.mock.calls[0][1]).toMatchObject({ kind: 'REATTRIBUTION', author: 'CONSOLIDATION', threadId: T_WORK, subjectCuId: 'cu-2', basisRevisionId: 'head-work', sourceCuId: 'cu-2' });
    expect(h.store.recordStatement).not.toHaveBeenCalled();
  });

  it('a topic with no known head is offered on no basis: the database, not the worker, decides whether that is stale', async () => {
    const h = harness({ scope: { ...SCOPE, topic: { threadId: T_GERMAN, name: 'الألماني', gist: null } }, answer: NAME_AND_GIST });
    h.store.readHeads.mockResolvedValue(new Map());
    await h.worker.processOne();
    expect(h.store.readHeads).toHaveBeenCalledTimes(1);
    expect(h.store.recordRevision.mock.calls[0][1]).toHaveProperty('basisRevisionId', null);
  });

  it('a refused proposal costs only itself', async () => {
    const h = harness({ answer: NAME_AND_GIST });
    h.store.recordRevision.mockResolvedValueOnce({ outcome: 'REJECTED', reasonCode: 'REVISION_BASIS_STALE' }).mockResolvedValue(APPLIED);
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'PARTLY_UNDERSTOOD', applied: 1, refused: ['REVISION_BASIS_STALE'] });
    // The refused name did not move the head: the gist still rests on the head that was read.
    expect(h.store.recordRevision.mock.calls[1][1]).toMatchObject({ kind: 'GIST', basisRevisionId: 'head-german' });

    const item = harness({ answer: NAME_AND_GIST });
    item.store.recordEvidenceItem.mockResolvedValueOnce({ outcome: 'DISCARDED_SUPPRESSED', reasonCode: null }).mockResolvedValue(APPLIED);
    expect(await item.worker.processOne()).toMatchObject({ applied: 1, refused: ['DISCARDED_SUPPRESSED'] });
    expect(item.store.recordRevision).toHaveBeenCalledTimes(1);

    const statement = harness({ answer: NAME_AND_GIST });
    statement.store.recordStatement.mockResolvedValue('DISCARDED');
    expect(await statement.worker.processOne()).toMatchObject({ applied: 1, refused: ['DISCARDED'] });

    const transport = harness({ answer: NAME_AND_GIST });
    transport.store.recordEvidenceItem.mockRejectedValueOnce(new Error('down')).mockResolvedValue(APPLIED);
    expect(await transport.worker.processOne()).toMatchObject({ settled: 'DONE', applied: 1, refused: ['KNOWLEDGE_WRITE_UNAVAILABLE'] });
  });

  it('a proposal the validator refused is counted with the database\'s refusals, and its neighbour is still written', async () => {
    const h = harness({ answer: { verdict: null, reattributions: [{ unit: 'U9', to: 'T2', evidence: [] }], topics: NAME_AND_GIST.topics } });
    expect(await h.worker.processOne()).toMatchObject({ cognitiveOutcome: 'PARTLY_UNDERSTOOD', applied: 2, refused: ['REATTRIBUTION_UNIT_UNKNOWN'] });
  });

  it('a move to no topic has no ledger form: it is refused by its own code and nothing is written for it', async () => {
    const h = harness({ answer: { verdict: null, topics: [], reattributions: [{ unit: 'U2', to: 'NONE', evidence: [{ unit: 'U2', owner: 'STATED' }] }] } });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'PARTLY_UNDERSTOOD', applied: 0, refused: ['REATTRIBUTION_TO_NONE_UNSUPPORTED'] });
    expect(h.store.recordEvidenceItem).not.toHaveBeenCalled();
    expect(h.store.recordRevision).not.toHaveBeenCalled();
  });

  it('SHADOW: the writers answer SHADOW_ONLY; nothing is applied, nothing is counted as refused', async () => {
    const h = harness({ work: { ...WORK, mode: 'SHADOW' }, answer: NAME_AND_GIST });
    h.store.recordEvidenceItem.mockResolvedValue({ outcome: 'SHADOW_ONLY', reasonCode: null });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'UNDERSTOOD_NOTHING_NEW', applied: 0, refused: [] });
    expect(h.store.recordStatement).not.toHaveBeenCalled();
    expect(h.store.recordRevision).not.toHaveBeenCalled();
  });
});

describe('ConsolidationWorker: a RECONCILIATION row', () => {
  const work: ConsolidationWork = { ...WORK, scopeKind: 'RECONCILIATION', scopeId: ITEM_ID, trigger: 'DISAGREEMENT', signals: [] };
  const scope: ConsolidationScope = { ...SCOPE, scopeKind: 'RECONCILIATION', topic: null, live: { label: 'الشغل', kind: null, confidence: null, threadId: T_WORK },
    others: [{ threadId: T_GERMAN, name: 'الألماني', gist: null, headRevisionId: 'head-german' }, { threadId: T_WORK, name: 'work', gist: null, headRevisionId: null }] };
  const adopted: ConsolidationProposal = { verdict: 'LIVE_ADOPTED', reattributions: [
    { unit: 'U2', to: 'T2', evidence: [{ unit: 'U2', owner: 'STATED' }] }, { unit: 'U1', to: 'T2', evidence: [{ unit: 'U1', owner: 'STATED' }] }], topics: [] };

  it('writes the verdict and its revisions through ONE decision, authored RECONCILIATION, chained within the decision', async () => {
    const h = harness({ work, scope, answer: adopted });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'KNOWLEDGE_CHANGED', applied: 2, refused: [] });
    expect(h.store.recordRevision).not.toHaveBeenCalled();
    expect(h.store.decideReconciliation).toHaveBeenCalledTimes(1);
    const [userId, itemId, token, decision] = h.store.decideReconciliation.mock.calls[0];
    expect([userId, itemId, token]).toEqual([USER, ITEM_ID, h.store.claim.mock.calls[0][0]]);
    expect(decision).toMatchObject({ verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED' });
    expect(decision.revisions).toHaveLength(2);
    expect(decision.revisions[0]).toMatchObject({ kind: 'REATTRIBUTION', author: 'RECONCILIATION', reasonCode: 'LIVE_ADOPTED', threadId: T_WORK, subjectCuId: 'cu-2', basisRevisionId: null });
    expect(decision.revisions[1]).toMatchObject({ subjectCuId: 'cu-1', basisRevisionId: decision.revisions[0].revisionId });
    expect(h.store.recordEvidenceItem.mock.calls.map((call) => call[1].responsibility)).toEqual(['RECONCILIATION', 'RECONCILIATION']);
    expect(h.store.readHeads).not.toHaveBeenCalled();
  });

  it('DURABLE_STANDS and STILL_OPEN write no revision and no evidence item', async () => {
    const stands = harness({ work, scope, answer: { ...adopted, verdict: 'DURABLE_STANDS' } });
    stands.store.decideReconciliation.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: 'DURABLE_STANDS' });
    expect(await stands.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'UNDERSTOOD_NOTHING_NEW', applied: 0, refused: [] });
    expect(stands.store.decideReconciliation.mock.calls[0][3]).toEqual({ verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_STANDS', revisions: [] });
    expect(stands.store.recordEvidenceItem).not.toHaveBeenCalled();

    const open = harness({ work, scope, answer: { ...adopted, verdict: 'STILL_OPEN' } });
    open.store.decideReconciliation.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: 'STILL_OPEN' });
    expect(await open.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'NOT_YET_CLEAR', applied: 0 });
  });

  it('a revising verdict whose every revision was refused decides STILL_OPEN, never an empty adoption', async () => {
    const h = harness({ work, scope, answer: adopted });
    h.store.recordEvidenceItem.mockResolvedValue({ outcome: 'REJECTED', reasonCode: 'EVIDENCE_NOT_OWNED' });
    h.store.decideReconciliation.mockResolvedValue({ outcome: 'NO_CHANGE', reasonCode: 'STILL_OPEN' });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'NOT_YET_CLEAR', applied: 0, refused: ['EVIDENCE_NOT_OWNED', 'EVIDENCE_NOT_OWNED'] });
    expect(h.store.decideReconciliation.mock.calls[0][3]).toEqual({ verdict: 'STILL_OPEN', reasonCode: 'STILL_OPEN', revisions: [] });
  });

  it('a decision the database refuses as stale applies nothing and stays open', async () => {
    const h = harness({ work, scope, answer: adopted });
    h.store.decideReconciliation.mockResolvedValue({ outcome: 'REJECTED', reasonCode: 'STALE' });
    expect(await h.worker.processOne()).toMatchObject({ settled: 'DONE', cognitiveOutcome: 'NOT_YET_CLEAR', applied: 0, refused: ['STALE'] });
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
