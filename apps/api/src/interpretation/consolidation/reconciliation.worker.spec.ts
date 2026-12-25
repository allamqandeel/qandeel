import { currentAiUsageAttribution } from '../../ai-usage/ai-usage-attribution';
import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import type { ConsolidationStore, GroundedRevisionWrite, ReconciliationDecision, WriteAnswer } from './consolidation.repository';
import { ConsolidationProviderError, type CallDisagreement, type ConsolidationScope, type DisagreementProposal, type ReconciliationRequest } from './consolidation.types';
import { ReconciliationWorker, type ReconciliationResult } from './reconciliation.worker';
import { topicFoundingItemId } from './topic-changes.writer';

// Every sentence here is synthetic. The database, the gate, the permits and the provider are all fakes.

const USER = '11111111-1111-4111-8111-111111111111';
const SESSION = '22222222-2222-4222-8222-222222222222';
const CALL = '33333333-3333-4333-8333-333333333333';
const T_GERMAN = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T_WORK = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa3';
const WORDS = ['my manager moved the deadline again', 'والشغل كله اتكوم عليا', 'بذاكر ألماني كل يوم', 'قصدي الشغل هو اللي معطلني'];
const SCOPE: ConsolidationScope = {
  units: WORDS.map((text, at) => ({ cuId: `cu-${at + 1}`, speaker: 'USER' as const, text, sessionId: SESSION, threadId: T_GERMAN, turnId: `turn-${at + 1}`, hearingDoubtful: false })),
  topics: [{ threadId: T_GERMAN, name: 'الألماني', gist: null, headRevisionId: 'head-german' }, { threadId: T_WORK, name: 'work', gist: null, headRevisionId: null }],
};
const item = (at: number): CallDisagreement => ({ workId: `work-${at}`, itemId: `item-${at}`, turnId: `turn-${at}`, live: { label: 'الشغل', kind: 'TOPIC', confidence: 'HIGH', threadId: T_WORK } });
const APPLIED: WriteAnswer = { outcome: 'APPLIED', reasonCode: null };
const move = (at: number, unit = at, to = 'T2'): DisagreementProposal => ({ disagreement: `D${at}`, settledWith: null, verdict: 'LIVE_ADOPTED', topics: [],
  reattributions: [{ unit: `U${unit}`, to, evidence: [{ unit: `U${unit}`, owner: 'STATED' }] }], openMatters: [] });
const quiet = (at: number, verdict: DisagreementProposal['verdict'], settledWith: string | null = null): DisagreementProposal => ({ disagreement: `D${at}`, settledWith, verdict, topics: [], reattributions: [], openMatters: [] });

type Answer = readonly DisagreementProposal[] | Error;
function harness(options: { count?: number; scope?: ConsolidationScope; answers?: Answer[]; room?: number } = {}) {
  const items = Array.from({ length: options.count ?? 1 }, (_, at) => item(at + 1));
  const work = { userId: USER, sessionId: SESSION, callId: CALL, epoch: 4, items: items.map(({ workId, itemId }) => ({ workId, itemId })) };
  const store = {
    claimCall: jest.fn().mockResolvedValueOnce(work).mockResolvedValue(null),
    readCall: jest.fn().mockResolvedValue({ scope: options.scope ?? SCOPE, disagreements: items }),
    readHeads: jest.fn().mockResolvedValue(new Map()),
    decideReconciliation: jest.fn(async (_user: string, _item: string, _token: string, decision: ReconciliationDecision): Promise<WriteAnswer> =>
      (decision.verdict === 'LIVE_ADOPTED' || decision.verdict === 'BOTH_REFINED' ? APPLIED : { outcome: 'NO_CHANGE', reasonCode: decision.verdict })),
    settleCall: jest.fn().mockResolvedValue(undefined),
  };
  const gate = { begin: jest.fn().mockResolvedValue({ permitted: true, consentState: 'GRANTED', epoch: 4 }) };
  const release = jest.fn().mockResolvedValue(undefined);
  const acquire = jest.fn().mockResolvedValue({ waitedMs: 0, release });
  const answers = [...(options.answers ?? [items.map((_, at) => quiet(at + 1, 'DURABLE_STANDS'))])];
  const reconcile = jest.fn(async (_request: ReconciliationRequest) => { const answer = answers.length > 1 ? answers.shift() as Answer : answers[0]; if (answer instanceof Error) throw answer; return answer; });
  const createBinding = jest.fn(() => ({ provider: { reconcile }, providerName: 'FAKE', providerModel: 'fake-model', promptVersion: 'probe-v1', reasoningEffort: 'medium', maxOutputTokens: (options.room ?? 10) * 800 }));
  const observed: ReconciliationResult[] = [];
  const worker = new ReconciliationWorker({ store: store as unknown as ConsolidationStore, gate, permits: { acquire } as unknown as BackgroundPermitGate, createBinding, observe: (result) => observed.push(result) });
  const decisions = (): [string, ReconciliationDecision][] => store.decideReconciliation.mock.calls.map((call) => [call[1], call[3]]);
  const settled = (): unknown[] => store.settleCall.mock.calls.map((call) => call[2].map((entry: { outcome: string; cognitiveOutcome: string | null }) => [entry.outcome, entry.cognitiveOutcome]));
  return { worker, store, gate, acquire, release, reconcile, createBinding, observed, decisions, settled };
}

describe('ReconciliationWorker: one claimed call', () => {
  it('nothing to do: nothing is asked of anyone', async () => {
    const h = harness(); h.store.claimCall.mockReset().mockResolvedValue(null);
    expect(await h.worker.processOne()).toBeNull();
    for (const unused of [h.gate.begin, h.acquire, h.createBinding, h.store.settleCall]) expect(unused).not.toHaveBeenCalled();
  });

  it('every disagreement of the call is ONE request over one reading of the world, inside its own attribution, and each is decided by itself', async () => {
    const h = harness({ count: 3 });
    let attribution: unknown = null;
    h.reconcile.mockImplementation(async () => { attribution = currentAiUsageAttribution(); return [move(1), quiet(2, 'DURABLE_STANDS'), quiet(3, 'STILL_OPEN')]; });
    expect(await h.worker.processOne()).toMatchObject({ callId: CALL, requests: 1 });
    const token = h.store.claimCall.mock.calls[0][0];
    expect([h.store.readCall.mock.calls.length, h.store.readCall.mock.calls[0][1], h.reconcile.mock.calls.length]).toEqual([1, token, 1]);
    expect(h.reconcile.mock.calls[0][0].disagreements).toEqual([1, 2, 3].map((at) => ({ ref: `D${at}`, units: [`U${at}`], live: { label: 'الشغل', kind: 'TOPIC', confidence: 'HIGH', topicRef: 'T2' } })));
    expect(attribution).toMatchObject({ userId: USER, sessionId: SESSION });
    expect(h.decisions().map(([id, decision]) => [id, decision.verdict, decision.revisions.length])).toEqual([['item-1', 'LIVE_ADOPTED', 1], ['item-2', 'DURABLE_STANDS', 0], ['item-3', 'STILL_OPEN', 0]]);
    expect(h.settled()).toEqual([[['DONE', 'KNOWLEDGE_CHANGED'], ['DONE', 'UNDERSTOOD_NOTHING_NEW'], ['DONE', 'NOT_YET_CLEAR']]]);
    expect(h.store.settleCall.mock.calls[0].slice(0, 2)).toEqual([USER, token]);
    expect(h.release).toHaveBeenCalledTimes(1);
  });

  it('consent that does not permit, or that moved since, discards; no capacity asks again uncounted; neither reads nor asks', async () => {
    for (const consent of [{ permitted: false, consentState: 'PAUSED', epoch: 4 }, { permitted: true, consentState: 'GRANTED', epoch: 5 }, { permitted: false, consentState: 'UNAVAILABLE', epoch: null }]) {
      const h = harness({ count: 2 }); h.gate.begin.mockResolvedValue(consent);
      await h.worker.processOne();
      expect([h.settled(), h.acquire.mock.calls.length, h.store.readCall.mock.calls.length]).toEqual([[[['DISCARDED', null], ['DISCARDED', null]]], 0, 0]);
    }
    const h = harness({ count: 2 }); h.acquire.mockResolvedValue(null);
    await h.worker.processOne();
    expect(h.acquire.mock.calls).toEqual([[USER, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: true, maxWaitMs: 0 }]]);
    expect([h.settled(), h.store.readCall.mock.calls.length, h.createBinding.mock.calls.length]).toEqual([[[['RETRY', null], ['RETRY', null]]], 0, 0]);
  });

  it('a world the database released no word of is not asked about', async () => {
    const h = harness({ scope: { ...SCOPE, units: [] } });
    await h.worker.processOne();
    expect([h.settled(), h.createBinding.mock.calls.length]).toEqual([[[['DONE', 'UNDERSTOOD_NOTHING_NEW']]], 0]);
  });

  it('a provider that failed, or no provider at all, leaves every one of them to be asked again; a consent refusal is no failure', async () => {
    for (const failure of [new ConsolidationProviderError('TIMEOUT'), new Error('anything')]) {
      const h = harness({ count: 2, answers: [failure] });
      expect(await h.worker.processOne()).toMatchObject({ requests: 1 });
      expect(h.settled()).toEqual([[['FAILED', 'FAILED_OWED'], ['FAILED', 'FAILED_OWED']]]);
    }
    const none = harness(); none.createBinding.mockImplementation(() => { throw new Error('MODEL_PROVIDER is required'); });
    await none.worker.processOne(); expect(none.settled()).toEqual([[['FAILED', 'FAILED_OWED']]]);
    const refusal = harness({ answers: [new ConsolidationProviderError('PROVIDER_NOT_COVERED')] });
    await refusal.worker.processOne(); expect(refusal.settled()).toEqual([[['DISCARDED', null]]]);
  });
});

describe('ReconciliationWorker: one request is the preference, not a ceiling', () => {
  it('a call with more to decide than one answer has room for is asked in parts, each on the world the part before it left', async () => {
    const h = harness({ count: 3, room: 2, answers: [[move(1), move(2)], [quiet(1, 'DURABLE_STANDS')]] });
    expect(await h.worker.processOne()).toMatchObject({ requests: 2 });
    const [first, second] = h.reconcile.mock.calls.map((call) => call[0]);
    expect([first.disagreements.length, second.disagreements.length]).toEqual([2, 1]);
    expect(second.units.map((unit) => unit.topicRef)).toEqual(['T2', 'T2', 'T1', 'T1']);
    expect(h.settled()[0]).toHaveLength(3);
  });

  it('an answer that lost some of them is asked for those alone, and an unusable one in halves; what still has no decision is owed', async () => {
    const lost = harness({ count: 3, answers: [[quiet(1, 'DURABLE_STANDS'), quiet(3, 'DURABLE_STANDS')], [quiet(1, 'STILL_OPEN')]] });
    expect(await lost.worker.processOne()).toMatchObject({ requests: 2 });
    expect(lost.settled()).toEqual([[['DONE', 'UNDERSTOOD_NOTHING_NEW'], ['DONE', 'NOT_YET_CLEAR'], ['DONE', 'UNDERSTOOD_NOTHING_NEW']]]);
    for (const unusable of [new ConsolidationProviderError('INVALID_STRUCTURED_OUTPUT'), []]) {
      const h = harness({ count: 2, answers: [unusable, [quiet(1, 'DURABLE_STANDS')], new ConsolidationProviderError('INVALID_STRUCTURED_OUTPUT')] });
      expect(await h.worker.processOne()).toMatchObject({ requests: 3 });
      expect(h.settled()).toEqual([[['DONE', 'UNDERSTOOD_NOTHING_NEW'], ['FAILED', 'FAILED_OWED']]]);
    }
  });
});

describe('ReconciliationWorker: what a decision writes', () => {
  it('its verdict and grounded revisions through ONE decision; the next decision rests on the heads this one moved', async () => {
    const h = harness({ count: 2, answers: [[move(1), move(2)]] });
    await h.worker.processOne();
    const [[, first], [, second]] = h.decisions();
    const revision = (decision: ReconciliationDecision): GroundedRevisionWrite => decision.revisions[0];
    expect(revision(first).revision).toMatchObject({ kind: 'REATTRIBUTION', author: 'RECONCILIATION', reasonCode: 'LIVE_ADOPTED', threadId: T_WORK, subjectCuId: 'cu-1', basisRevisionId: null, evidenceItemId: revision(first).item.itemId, promptVersion: 'probe-v1', model: 'fake-model' });
    expect(revision(first).item).toMatchObject({ responsibility: 'RECONCILIATION', references: [{ cuId: 'cu-1', owner: 'STATED' }] });
    expect(revision(second).revision).toMatchObject({ subjectCuId: 'cu-2', basisRevisionId: revision(first).revision.revisionId });
  });

  it('a change that serves several is made once: the others rest on it, whether they say so or ask for it again', async () => {
    const said = harness({ count: 2, answers: [[quiet(1, 'LIVE_ADOPTED', 'D2'), move(2)]] });
    await said.worker.processOne();
    expect(said.decisions().map(([id, decision]) => [id, decision.verdict, decision.revisions.length, decision.settledWith])).toEqual([['item-2', 'LIVE_ADOPTED', 1, undefined], ['item-1', 'LIVE_ADOPTED', 0, 'item-2']]);
    expect(said.settled()).toEqual([[['DONE', 'KNOWLEDGE_CHANGED'], ['DONE', 'KNOWLEDGE_CHANGED']]]);
    const repeated = harness({ count: 2, answers: [[move(1, 3), move(2, 3)]] });
    await repeated.worker.processOne();
    expect(repeated.decisions()[1]).toMatchObject(['item-2', { verdict: 'LIVE_ADOPTED', revisions: [], settledWith: 'item-1' }]);
  });

  it('a live reading that named no topic may be adopted by establishing one, inside the decision; a unit may go to no topic', async () => {
    const h = harness({ answers: [[{ ...move(1, 1, 'NONE'), verdict: 'BOTH_REFINED', openMatters: [{ name: 'ضغط الشغل', gist: 'مديره بيأجل الميعاد كل مرة.', evidence: [{ unit: 'U1', owner: 'STATED' }] }] }]] });
    await h.worker.processOne();
    const [[, decision]] = h.decisions();
    expect(decision.revisions[0].revision).toMatchObject({ kind: 'REATTRIBUTION', threadId: T_GERMAN, subjectCuId: 'cu-1', detached: true, basisRevisionId: 'head-german' });
    const [founding] = decision.establish as NonNullable<ReconciliationDecision['establish']>;
    expect(founding.item).toMatchObject({ itemId: topicFoundingItemId(USER, 'cu-1'), responsibility: 'CONSOLIDATION', itemKind: 'TOPIC_ESTABLISHMENT', subjectId: null, sourceCuId: 'cu-1' });
    expect([founding.statement, founding.writes.map((write) => write.revision.kind)]).toEqual(['مديره بيأجل الميعاد كل مرة.', ['NAME', 'GIST', 'REATTRIBUTION']]);
  });

  it('a verdict that would change something and proposes nothing usable leaves the matter open; doubtfully heard words support nothing', async () => {
    const bare = harness({ answers: [[{ ...move(1), reattributions: [{ unit: 'U1', to: 'T2', evidence: [] }] }]] });
    await bare.worker.processOne();
    expect(bare.decisions()).toEqual([['item-1', { verdict: 'STILL_OPEN', reasonCode: 'STILL_OPEN', revisions: [] }]]);
    const doubtful = harness({ scope: { ...SCOPE, units: SCOPE.units.map((unit) => ({ ...unit, hearingDoubtful: true })) }, answers: [[move(1)]] });
    await doubtful.worker.processOne();
    expect(doubtful.observed[0].items[0]).toMatchObject({ cognitiveOutcome: 'NOT_YET_CLEAR', refused: ['RESTS_ON_UNCERTAIN_HEARING', 'VERDICT_WITHOUT_REVISIONS'] });
  });

  it('one that the database refused as stale stays open and costs only itself; the next rests on the heads as they were', async () => {
    const h = harness({ count: 2, answers: [[move(1), move(2)]] });
    h.store.decideReconciliation.mockResolvedValueOnce({ outcome: 'STALE', reasonCode: 'STALE' });
    await h.worker.processOne();
    expect(h.decisions()[1][1].revisions[0].revision).toMatchObject({ basisRevisionId: null });
    expect(h.settled()).toEqual([[['DONE', 'NOT_YET_CLEAR'], ['DONE', 'KNOWLEDGE_CHANGED']]]);
  });

  it('a hold asks again uncounted, a withdrawal discards, a decision that did not land is owed, one already decided changes nothing', async () => {
    const cases: [WriteAnswer | Error, unknown][] = [[{ outcome: 'HELD_OWED', reasonCode: null }, ['RETRY', null]], [{ outcome: 'NOT_ACTIVE', reasonCode: null }, ['DISCARDED', null]],
      [new Error('down'), ['FAILED', 'FAILED_OWED']], [{ outcome: 'NO_CHANGE', reasonCode: 'ALREADY_DECIDED' }, ['DONE', 'UNDERSTOOD_NOTHING_NEW']]];
    for (const [answer, outcome] of cases) {
      const h = harness({ answers: [[move(1)]] });
      if (answer instanceof Error) h.store.decideReconciliation.mockRejectedValue(answer); else h.store.decideReconciliation.mockResolvedValue(answer);
      await h.worker.processOne();
      expect(h.settled()).toEqual([[outcome]]);
    }
  });
});

describe('ReconciliationWorker: the scan', () => {
  it('takes one call at a time until none is left, never overlaps itself, yields where there was no capacity, and never throws', async () => {
    const h = harness(); const work = await h.store.claimCall();
    h.store.claimCall.mockReset().mockResolvedValueOnce(work).mockResolvedValueOnce(work).mockResolvedValue(null);
    const [first, second] = [h.worker.drain(), h.worker.drain()];
    expect(first).toBe(second);
    await first;
    expect([h.store.claimCall.mock.calls.length, h.observed.length]).toEqual([3, 2]);
    const busy = harness(); busy.store.claimCall.mockReset().mockResolvedValue(work); busy.acquire.mockResolvedValue(null);
    await busy.worker.drain(); expect(busy.store.claimCall).toHaveBeenCalledTimes(1);
    const down = harness(); down.store.settleCall.mockRejectedValue(new Error('down'));
    await expect(down.worker.drain()).resolves.toBeUndefined();
  });

  it('start scans at once and stop waits for the call in flight; nothing is claimed after stop', async () => {
    const h = harness(); h.worker.start(); await h.worker.stop();
    const claimed = h.store.claimCall.mock.calls.length;
    expect([claimed >= 1, h.store.settleCall.mock.calls.length]).toEqual([true, 1]);
    h.worker.start(); await h.worker.drain();
    expect(h.store.claimCall.mock.calls.length).toBe(claimed);
  });
});
