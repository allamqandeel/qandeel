import { currentAiUsageAttribution } from '../../ai-usage/ai-usage-attribution';
import type { ActivationMode } from '../../cognition/cognition.types';
import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import type { ConsolidationStore } from '../consolidation/consolidation.repository';
import type { ConsolidationWork } from '../consolidation/consolidation.types';
import type { StewardshipBinding } from './stewardship-binding';
import type { StewardshipStore, StewardshipTrigger } from './stewardship.repository';
import { StewardshipWorker, withEpisodeSettledHook, type StewardshipGate } from './stewardship.worker';
import { EPISODE, RECENT, SESSION_A, T, U, topic, unit, world } from './stewardship-world.fixture';
import { StewardshipProviderError, type StewardshipAnswer, type StewardshipWorld } from './stewardship.types';

// Every sentence is synthetic. No provider and no database is reached: every port is a jest function.

const USER = 'dddddddd-dddd-5ddd-8ddd-ddddddddddd1';
const TRIGGER: StewardshipTrigger = { userId: USER, sessionId: SESSION_A, episodeId: EPISODE, consentEpoch: 4 };
const A = topic(T(1), 'German course', 'learning German', [unit(U(1), 'the German course is the same as my language class')], { headRevisionId: 'rev-a' });
const B = topic(T(2), 'German courses', 'learning German', [unit(U(2), 'German class on monday')], { headRevisionId: 'rev-b' });
const WORLD = world([A, B]);
const MERGE: StewardshipAnswer = {
  act: { kind: 'MERGE', topic: 'T2', otherTopic: 'T1', units: [], moves: [], relation: null, name: null, statement: null, evidence: [{ unit: 'U1', owner: 'STATED' }] },
};

function harness(options: { mode?: ActivationMode; worlds?: (StewardshipWorld | null)[]; answer?: StewardshipAnswer | Error; written?: { outcome: string; reasonCode: string | null }[];
  permitted?: boolean; epoch?: number; permit?: boolean; maxAsks?: number } = {}) {
  const worlds = [...(options.worlds ?? [WORLD, WORLD, WORLD])];
  const written = [...(options.written ?? [{ outcome: 'APPLIED', reasonCode: null }])];
  const release = jest.fn().mockResolvedValue(undefined);
  const attributions: unknown[] = [];
  const steward = jest.fn(async () => {
    attributions.push(currentAiUsageAttribution());
    if (options.answer instanceof Error) throw options.answer;
    return options.answer ?? MERGE;
  });
  const store = {
    readWorld: jest.fn(async () => (worlds.length > 1 ? worlds.shift() : worlds[0]) ?? null),
    recordAct: jest.fn(async () => written.shift() ?? { outcome: 'APPLIED', reasonCode: null }),
  } satisfies StewardshipStore;
  const gate = {
    mode: jest.fn(async () => options.mode ?? 'ACTIVE'),
    begin: jest.fn(async () => ({ permitted: options.permitted ?? true, consentState: 'GRANTED_CURRENT' as const, epoch: options.epoch ?? 4 })),
    recordFailure: jest.fn(async () => null),
  } satisfies StewardshipGate;
  const permits: BackgroundPermitGate = { acquire: jest.fn(async () => (options.permit === false ? null : { waitedMs: 0, release })) };
  const binding: StewardshipBinding = { provider: { steward }, providerName: 'OPENAI', providerModel: 'gpt-6-luna', promptVersion: 'isr-01-stewardship-v2', reasoningEffort: 'medium' };
  const createBinding = jest.fn(() => binding);
  const observe = jest.fn();
  const worker = new StewardshipWorker({ store, gate, permits, createBinding, observe, ...(options.maxAsks === undefined ? {} : { maxAsksPerEpisode: options.maxAsks }) });
  return { worker, store, gate, permits, steward, createBinding, release, attributions, observe };
}

describe('the run: mode, consent, permit', () => {
  it('LEGACY (every hosted person): nothing is read, asked, permitted or written', async () => {
    const h = harness({ mode: 'LEGACY' });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'NOT_ACTIVE', asked: 0, acts: [] });
    expect(h.gate.begin).not.toHaveBeenCalled();
    expect(h.permits.acquire).not.toHaveBeenCalled();
    expect(h.store.readWorld).not.toHaveBeenCalled();
    expect(h.createBinding).not.toHaveBeenCalled();
  });

  it('HELD: nothing is asked or paid for', async () => {
    const h = harness({ mode: 'HELD' });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'HELD' });
    expect(h.store.readWorld).not.toHaveBeenCalled();
  });

  it('consent not permitted, or its epoch moved since the episode was consolidated: DISCARDED before any read', async () => {
    for (const h of [harness({ permitted: false }), harness({ epoch: 5 })]) {
      await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'DISCARDED' });
      expect(h.store.readWorld).not.toHaveBeenCalled();
    }
  });

  it('asks ONE background permit without waiting, outside the reply\'s critical window; none -> NO_PERMIT, nothing read', async () => {
    const h = harness({ permit: false });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'NO_PERMIT' });
    expect(h.permits.acquire).toHaveBeenCalledWith(USER, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: true, maxWaitMs: 0 });
    expect(h.store.readWorld).not.toHaveBeenCalled();
  });
});

describe('the run: signal -> one call -> validation -> stability -> one act', () => {
  it('ACTIVE: one duplicate signal, one call inside the person\'s attribution, one MERGE act offered, the world read again after it', async () => {
    const h = harness();
    const result = await h.worker.run(TRIGGER);
    expect(result).toEqual({ userId: USER, episodeId: EPISODE, ran: 'DONE', signals: 1, asked: 1, acts: [{ kind: 'MERGE', signal: 'LIKELY_DUPLICATE', outcome: 'APPLIED', reasonCode: null }], refused: [],
      decisions: [{ signal: 'LIKELY_DUPLICATE', threadIds: [T(1), T(2)], outcome: 'ACT', code: 'MERGE:APPLIED' }] });
    expect(h.attributions).toEqual([{ userId: USER, sessionId: SESSION_A }]);
    expect(h.store.recordAct).toHaveBeenCalledTimes(1);
    const [userId, act] = h.store.recordAct.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(userId).toBe(USER);
    expect(act).toMatchObject({ kind: 'MERGE', author: 'STEWARDSHIP', reasonCode: 'STEWARDSHIP_LIKELY_DUPLICATE', threadId: T(2), intoThreadId: T(1),
      basis: { [T(2)]: 'rev-b', [T(1)]: 'rev-a' }, promptVersion: 'isr-01-stewardship-v2', model: 'gpt-6-luna', reasoningEffort: 'medium',
      evidence: { item: { responsibility: 'STEWARDSHIP', itemClass: 'IDENTITY', references: [{ cuId: U(1), owner: 'STATED' }] }, statement: null } });
    expect(h.store.readWorld).toHaveBeenCalledTimes(2);
    expect(h.release).toHaveBeenCalledTimes(1);
  });

  it('a "no act" answer writes nothing', async () => {
    const h = harness({ answer: { act: null } });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'DONE', asked: 1, acts: [], refused: [] });
    expect(h.store.recordAct).not.toHaveBeenCalled();
  });

  it('a topic inside the stability window is not even asked about (nothing paid)', async () => {
    const h = harness({ worlds: [world([A, { ...B, revisedAt: RECENT }])] });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'DONE', signals: 1, asked: 0 });
    expect(h.createBinding).not.toHaveBeenCalled();
  });

  it('the episode\'s act bound reached: nothing is asked', async () => {
    const h = harness({ worlds: [world([A, B], { actsThisEpisode: 3 })] });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ asked: 0 });
  });

  it('a validator refusal (a merge on a reported word) and a stability refusal (a reversal without new evidence) write nothing', async () => {
    const reported = harness({ answer: { act: { ...MERGE.act!, evidence: [{ unit: 'U1', owner: 'REPORTED' }] } } });
    await expect(reported.worker.run(TRIGGER)).resolves.toMatchObject({ refused: ['MERGE_WITHOUT_IDENTITY'], acts: [] });
    const split = { actId: 'x', author: 'STEWARDSHIP' as const, kind: 'SPLIT' as const, committedAt: '2026-12-15T00:00:00.000Z', threadIds: [T(1), T(2)], cuIds: [] };
    const reversal = harness({ worlds: [world([A, B], { acts: [split] })] });
    await expect(reversal.worker.run(TRIGGER)).resolves.toMatchObject({ refused: ['STEWARDSHIP_REVERSAL_WITHOUT_NEW_EVIDENCE'], acts: [] });
    expect(reported.store.recordAct).not.toHaveBeenCalled();
    expect(reversal.store.recordAct).not.toHaveBeenCalled();
  });

  it('the writer\'s word ends or continues the run: NOT_ACTIVE / HELD_OWED / a fence stop it; a refusal is recorded; a stale basis re-reads the world', async () => {
    await expect(harness({ written: [{ outcome: 'NOT_ACTIVE', reasonCode: null }] }).worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'NOT_ACTIVE' });
    await expect(harness({ written: [{ outcome: 'HELD_OWED', reasonCode: null }] }).worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'HELD' });
    await expect(harness({ written: [{ outcome: 'SKIPPED_NOT_PERMITTED', reasonCode: 'CONSENT_PAUSED' }] }).worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'DISCARDED' });
    const overruled = harness({ written: [{ outcome: 'REJECTED', reasonCode: 'ACT_OVERRULES_PERSON' }] });
    await expect(overruled.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'DONE', refused: ['ACT_OVERRULES_PERSON'] });
    expect(overruled.store.readWorld).toHaveBeenCalledTimes(1);
    const stale = harness({ written: [{ outcome: 'REJECTED', reasonCode: 'REVISION_BASIS_STALE' }] });
    await expect(stale.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'DONE', refused: ['REVISION_BASIS_STALE'] });
    expect(stale.store.readWorld).toHaveBeenCalledTimes(2);
    expect(stale.store.recordAct).toHaveBeenCalledTimes(1);
  });

  it('SHADOW: the verdict counts toward the bound and its topics are not acted on again in the run', async () => {
    const h = harness({ mode: 'SHADOW', written: [{ outcome: 'SHADOW_ONLY', reasonCode: null }] });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'DONE', acts: [{ outcome: 'SHADOW_ONLY' }] });
    expect(h.store.readWorld).toHaveBeenCalledTimes(1);
  });

  it('bounds the calls per episode', async () => {
    const C = topic(T(3), 'German lessons', 'learning German', [unit(U(3), 'German lessons')]);
    const h = harness({ worlds: [world([A, B, C])], answer: { act: null }, maxAsks: 2 });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ signals: 3, asked: 2 });
  });

  it('PO proof B: every act carries the configured episode bound; the writer refusing on it (another process reached it) ends the asks', async () => {
    const C = topic(T(3), 'German lessons', 'learning German', [unit(U(3), 'German lessons')]);
    const h = harness({ worlds: [world([A, B, C])], written: [{ outcome: 'REJECTED', reasonCode: 'STEWARDSHIP_EPISODE_ACT_BOUND' }] });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'DONE', signals: 3, asked: 1, refused: ['STEWARDSHIP_EPISODE_ACT_BOUND'] });
    expect(h.store.recordAct).toHaveBeenCalledTimes(1);
    const [, act] = h.store.recordAct.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(act).toMatchObject({ episodeId: EPISODE, episodeActBound: 3 });
  });
});

describe('the run: failures', () => {
  it('a provider failure is recorded FAILED_OWED for STEWARDSHIP (0241 counts it) and ends the run', async () => {
    const h = harness({ answer: new StewardshipProviderError('TIMEOUT') });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'FAILED', asked: 1 });
    expect(h.gate.recordFailure).toHaveBeenCalledWith(USER, {
      responsibility: 'STEWARDSHIP', mode: 'ACTIVE', decisionKind: 'STEWARDSHIP_RUN', reasonCode: 'STEWARDSHIP_TIMEOUT', subjectIds: [EPISODE], sessionId: SESSION_A,
      consentEpoch: 4, promptVersion: 'isr-01-stewardship-v2', model: 'gpt-6-luna', reasoningEffort: 'medium',
    }, expect.any(StewardshipProviderError));
    expect(h.release).toHaveBeenCalled();
  });

  it('a consent refusal of the provider sent nothing: DISCARDED, never a failure', async () => {
    const h = harness({ answer: new StewardshipProviderError('PROVIDER_NOT_COVERED') });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'DISCARDED' });
    expect(h.gate.recordFailure).not.toHaveBeenCalled();
  });

  it('an answer that is no envelope is a failure of the provider', async () => {
    const h = harness({ answer: {} as StewardshipAnswer });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'FAILED' });
    expect(h.gate.recordFailure).toHaveBeenCalledWith(USER, expect.objectContaining({ reasonCode: 'STEWARDSHIP_INVALID_STRUCTURED_OUTPUT' }), undefined);
  });

  it('a binding that cannot be built (no provider selected) is a failure, recorded once, before any call', async () => {
    const h = harness();
    h.createBinding.mockImplementation(() => { throw new Error('MODEL_PROVIDER must be openai or deepseek.'); });
    await expect(h.worker.run(TRIGGER)).resolves.toMatchObject({ ran: 'FAILED', asked: 0 });
    expect(h.gate.recordFailure).toHaveBeenCalledWith(USER, expect.objectContaining({ reasonCode: 'STEWARDSHIP_BINDING_UNAVAILABLE' }), expect.any(Error));
  });
});

describe('the queue', () => {
  it('queues each settled episode once, drains it, and does not run it twice in this process', async () => {
    const h = harness();
    h.worker.enqueue(TRIGGER);
    h.worker.enqueue(TRIGGER);
    expect(h.worker.queued).toBe(1);
    await h.worker.drain();
    expect(h.worker.queued).toBe(0);
    h.worker.enqueue(TRIGGER);
    expect(h.worker.queued).toBe(0);
    expect(h.observe).toHaveBeenCalledTimes(1);
  });

  it('a run with no permit goes back to the queue for the next scan', async () => {
    const h = harness({ permit: false });
    h.worker.enqueue(TRIGGER);
    await h.worker.drain();
    expect(h.worker.queued).toBe(1);
    await h.worker.stop();
    h.worker.enqueue({ ...TRIGGER, episodeId: 'other' });
    expect(h.worker.queued).toBe(1);
  });
});

describe('withEpisodeSettledHook (the trigger seam)', () => {
  const work = (over: Partial<ConsolidationWork>): ConsolidationWork => ({
    workId: 'w', userId: USER, sessionId: SESSION_A, scopeKind: 'EPISODE', scopeId: EPISODE, trigger: 'EPISODE_BOUNDARY', signals: [], attempts: 1, consentEpoch: 4, mode: 'ACTIVE', ...over,
  });
  const storeOf = (settled: string): ConsolidationStore => ({
    claim: jest.fn(), readScope: jest.fn(), readHeads: jest.fn(), recordGroundedRevision: jest.fn(), decideReconciliation: jest.fn(),
    recordOpenMatter: jest.fn(), establishTopic: jest.fn(), settle: jest.fn(async () => settled),
  });

  it('hands over an EPISODE row the database settled DONE, after the settlement, and changes no answer', async () => {
    const hook = jest.fn();
    const wrapped = withEpisodeSettledHook(storeOf('DONE'), hook);
    await expect(wrapped.settle(work({}), 'token', 'DONE', 'KNOWLEDGE_CHANGED')).resolves.toBe('DONE');
    expect(hook).toHaveBeenCalledWith(TRIGGER);
  });

  it('nothing for another scope, another outcome, a claim no longer held, or no conversation', async () => {
    const hook = jest.fn();
    await withEpisodeSettledHook(storeOf('DONE'), hook).settle(work({ scopeKind: 'TOPIC' }), 't', 'DONE', null);
    await withEpisodeSettledHook(storeOf('FAILED_OWED'), hook).settle(work({}), 't', 'FAILED', null);
    await withEpisodeSettledHook(storeOf('NOT_HOLDER'), hook).settle(work({}), 't', 'DONE', null);
    await withEpisodeSettledHook(storeOf('DONE'), hook).settle(work({ sessionId: null }), 't', 'DONE', null);
    expect(hook).not.toHaveBeenCalled();
  });

  it('a hook that throws never fails the settlement; every other method is the store\'s own', async () => {
    const store = storeOf('DONE');
    const wrapped = withEpisodeSettledHook(store, () => { throw new Error('x'); });
    await expect(wrapped.settle(work({}), 't', 'DONE', null)).resolves.toBe('DONE');
    await wrapped.claim('t');
    await wrapped.readHeads(USER, null);
    expect(store.claim).toHaveBeenCalledWith('t');
    expect(store.readHeads).toHaveBeenCalledWith(USER, null);
  });
});
