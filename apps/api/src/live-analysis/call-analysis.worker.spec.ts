import type { ConversationTurn } from '../conversation/conversation.types';
import { CALL_CONTEXT_POLICY } from '../conversation/live-call-reply.service';
import { CallHalfOrderError, ConversationSemanticIntegrityError, ConversationSemanticUnavailableError } from '../live-focus/conversation-semantic-runtime.types';
import type { BackgroundPermitGate } from './background-permits';
import { CallAnalysisRepository, type CallAnalysisClaim, type CallAnalysisSettleOutcome, type CallAnalysisStore, type UnsettledCallExchange } from './call-analysis.repository';
import { CALL_ANALYSIS_POLICY, CallAnalysisWorker, callAnalysisClaimBoundMs, callAnalysisStart, configuredLayerTimeoutMs, type CallAnalysisObservation, type CallAnalysisWorkerDeps } from './call-analysis.worker';

/** The layers' default timeouts and the unit batch (what ConversationModule's callAnalysisChainTimeouts reads with no override). */
const TEST_CHAIN = { segmentationMs: 5_000, focusMs: 8_000, threadMs: 8_000, continuityMs: 8_000, unitsPerHalf: 64 };
const TEST_CLAIM_BOUND_MS = callAnalysisClaimBoundMs(CALL_ANALYSIS_POLICY.permitWaitMs, TEST_CHAIN);

const SESSION = '33333333-3333-4333-8333-333333333333';
const USER = '44444444-4444-4444-8444-444444444444';
const CALL = '99999999-9999-4999-8999-999999999999';
const delivery = { liveHead: 1, liveFocus: { kind: 'NONE' as const }, committedEvents: [], liveFocusTransitions: [] };

function turn(id: string, role: 'USER' | 'ASSISTANT', status: ConversationTurn['status'] = 'COMPLETED'): ConversationTurn {
  return {
    id, session_id: SESSION, role, status, content: 'x', processing_path: null, routing_reason: null, source_turn_id: role === 'ASSISTANT' ? 'u1' : null,
    idempotency_key: null, created_at: 'now', updated_at: 'now', completed_at: null,
  };
}

/** A queue in memory: the claims are scripted in order; settlements are recorded. */
function fakeStore(claims: CallAnalysisClaim[], unsettled: UnsettledCallExchange[] = []) {
  const settled: { half: string; outcome: CallAnalysisSettleOutcome; failureCode: string | null }[] = [];
  const store: CallAnalysisStore & { settled: typeof settled; closes: number; stored: string[] } = {
    settled, closes: 0, stored: [],
    listSessions: jest.fn(async () => [{ sessionId: SESSION, userId: USER }]),
    claim: jest.fn(async () => claims.shift() ?? { outcome: 'IDLE' as const }),
    settle: jest.fn(async (input) => {
      settled.push({ half: input.half, outcome: input.outcome, failureCode: input.failureCode });
      return { outcome: input.half === 'EXCHANGE' || input.outcome !== 'RELEASE' ? 'SETTLED' as const : 'ALREADY_SETTLED' as const, queueState: 'COMPLETE', nextAttemptAt: null };
    }),
    readTurns: jest.fn(async (_user, _session, ids: readonly string[]) => ids.map((id) => turn(id, id.startsWith('a') ? 'ASSISTANT' : 'USER', id === 'u1' ? 'GENERATING' : 'COMPLETED'))),
    listUnsettledExchanges: jest.fn(async () => unsettled.splice(0)),
    readCallContext: jest.fn(async () => []),
    storeSafety: jest.fn(async (_u, _c, _i, disposition: string) => { store.stored.push(disposition); return 'STORED'; }),
    closeEndedExchange: jest.fn(async () => { store.closes += 1; return 'CLOSED'; }),
  };
  return store;
}
const claimed = (half: 'EXCHANGE' | 'USER' | 'ASSISTANT', index: number, turnId: string, assistantTurnId: string | null = null, attemptCount = 1): CallAnalysisClaim => ({
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221): a claim names whether its item is provider-free (false: a call's own item).
  outcome: 'CLAIMED', callId: CALL, callTurnIndex: index, half, userId: USER, turnId, assistantTurnId, attemptCount, providerFree: false,
});
/** A provider-unavailable establishment whose cause carries the provider-neutral code (INTEL-RECOVERY-01). */
const providerFailure = (code: 'UNAVAILABLE' | 'TIMEOUT' | 'PROVIDER_ERROR') =>
  new ConversationSemanticUnavailableError('PROVIDER_UNAVAILABLE', { cause: Object.assign(new Error('segmentation unavailable'), { providerCode: code }) });
function worker(store: CallAnalysisStore, overrides: Partial<CallAnalysisWorkerDeps> = {}) {
  const observations: CallAnalysisObservation[] = [];
  const release = jest.fn(async () => undefined);
  const permits: BackgroundPermitGate = { acquire: jest.fn(async () => ({ waitedMs: 0, release })) };
  const semantic = {
    establishCallHalf: jest.fn(async () => ({ outcome: 'COMMITTED' as const, delivery })),
    establishExchange: jest.fn(async () => delivery),
  };
  const safety = { settleEndedCallSafety: jest.fn(async (request: { storeSafety: (d: 'ALLOW' | 'GUIDED' | 'BLOCK') => Promise<void> }) => request.storeSafety('GUIDED')) };
  const w = new CallAnalysisWorker({ store, semantic, permits, safety, start: 'AFTER_FIRST_AUDIO', maxClaimHoldMs: TEST_CLAIM_BOUND_MS, observe: (o) => observations.push(o), ...overrides });
  return { w, observations, permits, semantic, safety, release };
}

describe('S8B-05 CP3: the durable ordered analysis worker', () => {
  it('drains the order head first: pre-call exchanges, then each half; a half settles RELEASE after its commit, an exchange COMPLETE', async () => {
    const store = fakeStore([claimed('EXCHANGE', 0, 'p1', 'ap1'), claimed('USER', 1, 'u1'), claimed('ASSISTANT', 1, 'a1')]);
    const { w, semantic, permits, release } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    // RE-ANCHORED by CTKL-01 T6-B (0226): the worker hands its claim token to the establishment (the commit is fenced by it).
    expect(semantic.establishExchange).toHaveBeenCalledWith(USER, expect.objectContaining({ id: 'p1' }), expect.objectContaining({ id: 'ap1' }),
      { backgroundPermitHeld: true, mode: 'PROVIDER', analysisPath: 'CALL_EXCHANGE', attempt: 1, claimToken: expect.any(String) });
    expect(semantic.establishCallHalf.mock.calls.map((c) => [(c as unknown[])[1], ((c as unknown[])[2] as ConversationTurn).status])).toEqual([
      [{ callId: CALL, callTurnIndex: 1, half: 'USER' }, 'GENERATING'],
      [{ callId: CALL, callTurnIndex: 1, half: 'ASSISTANT' }, 'COMPLETED'],
    ]);
    expect(store.settled.map((s) => [s.half, s.outcome])).toEqual([['EXCHANGE', 'COMPLETE'], ['USER', 'RELEASE'], ['ASSISTANT', 'RELEASE']]);
    expect(permits.acquire).toHaveBeenCalledWith(USER, 'CALL_ANALYSIS', expect.objectContaining({ respectCriticalWindow: true, maxWaitMs: 15_000 }));
    expect(release).toHaveBeenCalledTimes(3);
  });

  it('M1′ (AT_COMMIT) does not respect the critical window; M1 is the default and AT_COMMIT only when set', async () => {
    const store = fakeStore([claimed('USER', 1, 'u1')]);
    const { w, permits } = worker(store, { start: 'AT_COMMIT' });
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(permits.acquire).toHaveBeenCalledWith(USER, 'CALL_ANALYSIS', expect.objectContaining({ respectCriticalWindow: false, maxWaitMs: 15_000 }));
    expect(callAnalysisStart({})).toBe('AFTER_FIRST_AUDIO');
    expect(callAnalysisStart({ LIVE_CALL_ANALYSIS_START: 'AT_COMMIT' })).toBe('AT_COMMIT');
    expect(callAnalysisStart({ LIVE_CALL_ANALYSIS_START: 'at_commit' })).toBe('AFTER_FIRST_AUDIO');
  });

  // RE-ANCHORED (INTEL-RECOVERY-01): a failure is settled with its provider-neutral class, not "PROVIDER_UNAVAILABLE"
  // for every rejection; the queue's retry and integrity semantics are unchanged.
  it('never skips: a provider outage is a counted retry, an integrity failure is reported, an ordering refusal is released uncounted', async () => {
    const store = fakeStore([claimed('USER', 1, 'u1'), claimed('USER', 1, 'u1'), claimed('USER', 1, 'u1'), claimed('USER', 1, 'u1'), claimed('USER', 1, 'u1'), claimed('USER', 1, 'u1')]);
    const { w, semantic } = worker(store);
    semantic.establishCallHalf
      .mockRejectedValueOnce(providerFailure('UNAVAILABLE'))
      .mockRejectedValueOnce(providerFailure('TIMEOUT'))
      .mockRejectedValueOnce(new ConversationSemanticUnavailableError('PROVIDER_UNAVAILABLE'))
      .mockRejectedValueOnce(new ConversationSemanticIntegrityError('INVALID_CALL_HALF_RELATION'))
      .mockRejectedValueOnce(new CallHalfOrderError('OUT_OF_ORDER'))
      .mockRejectedValueOnce(new Error('socket hang up'));
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(store.settled.map((s) => [s.outcome, s.failureCode])).toEqual([
      ['PROVIDER_FAILURE', 'PROVIDER_UNREACHABLE'],
      ['PROVIDER_FAILURE', 'PROVIDER_TIMEOUT'],
      ['PROVIDER_FAILURE', 'PROVIDER_REJECTED'],
      ['INTEGRITY_FAILURE', 'INVALID_CALL_HALF_RELATION'],
      ['RELEASE', null],
      ['PROVIDER_FAILURE', 'TRANSPORT'],
    ]);
  });

  it('INTEL-RECOVERY-01: after the paid attempts, a paid or internal failure completes PROVIDER_FREE; an unreachable provider is waited for', async () => {
    for (const [latest, expected] of [
      ['PROVIDER_TIMEOUT', 'PROVIDER_FREE'], ['PROVIDER_REJECTED', 'PROVIDER_FREE'], ['INTERNAL', 'PROVIDER_FREE'], ['STALE', 'PROVIDER_FREE'],
      ['PROVIDER_UNREACHABLE', 'PROVIDER'], ['TRANSPORT', 'PROVIDER'], [null, 'PROVIDER'],
    ] as const) {
      const store = Object.assign(fakeStore([claimed('USER', 1, 'u1', null, 4)]), { readFailureClass: jest.fn(async () => latest) });
      const { w, semantic } = worker(store);
      (w as unknown as { stopped: boolean }).stopped = false;
      await w.drain(SESSION);
      expect(store.readFailureClass).toHaveBeenCalledWith(USER, 'u1');
      // RE-ANCHORED by CTKL-01 T6-B (0226): the worker hands its claim token to the establishment (the commit is fenced by it).
      expect((semantic.establishCallHalf.mock.calls[0] as unknown[])[3]).toEqual({ mode: expected, attempt: 4, claimToken: expect.any(String) });
    }
  });

  it('INTEL-RECOVERY-01: within the paid attempts the provider is always asked, and the class is not even read', async () => {
    const store = Object.assign(fakeStore([claimed('USER', 1, 'u1', null, 3)]), { readFailureClass: jest.fn(async () => 'PROVIDER_REJECTED') });
    const { w, semantic } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(store.readFailureClass).not.toHaveBeenCalled();
    // RE-ANCHORED by CTKL-01 T6-B (0226): the worker hands its claim token to the establishment (the commit is fenced by it).
    expect((semantic.establishCallHalf.mock.calls[0] as unknown[])[3]).toEqual({ mode: 'PROVIDER', attempt: 3, claimToken: expect.any(String) });
  });

  it('no permit within the bound: released uncounted, nothing read, nothing established', async () => {
    const store = fakeStore([claimed('USER', 1, 'u1')]);
    const { w, semantic } = worker(store, { permits: { acquire: jest.fn(async () => null) } });
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(store.settled).toEqual([{ half: 'USER', outcome: 'RELEASE', failureCode: null }]);
    expect(store.readTurns).not.toHaveBeenCalled();
    expect(semantic.establishCallHalf).not.toHaveBeenCalled();
    await w.stop();
  });

  it('T6-B4: an unreachable provider is settled as a counted, unpaid failure; a PARKED item is asked again at the next attempt the database sets, never in a loop', async () => {
    jest.useFakeTimers({ now: Date.parse('2026-12-06T00:00:00Z') });
    try {
      const store = fakeStore([claimed('USER', 1, 'u1', null, 3), { outcome: 'WAITING', nextAttemptAt: new Date(Date.now() + 8_000).toISOString() }]);
      const { w, semantic } = worker(store);
      semantic.establishCallHalf.mockRejectedValueOnce(providerFailure('UNAVAILABLE'));
      (w as unknown as { stopped: boolean }).stopped = false;
      await w.drain(SESSION);
      // The failure is settled with its truthful, unpaid class (0225 parks it with the doubling, capped at 300 s).
      expect(store.settled).toEqual([{ half: 'USER', outcome: 'PROVIDER_FAILURE', failureCode: 'PROVIDER_UNREACHABLE' }]);
      expect(store.claim).toHaveBeenCalledTimes(2);
      // Nothing is asked before the database's next attempt: no claim, no provider call while the item is parked.
      await jest.advanceTimersByTimeAsync(7_900);
      expect(store.claim).toHaveBeenCalledTimes(2);
      expect(semantic.establishCallHalf).toHaveBeenCalledTimes(1);
      // At the next attempt the worker asks again once (the probe); the order is IDLE in this fake, so the drain ends.
      await jest.advanceTimersByTimeAsync(200);
      expect(store.claim).toHaveBeenCalledTimes(3);
      await jest.advanceTimersByTimeAsync(60_000);
      expect(store.claim).toHaveBeenCalledTimes(3);
      await w.stop();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a missing turn is an integrity failure; WAITING and BUSY end the drain without a claim being lost', async () => {
    const store = fakeStore([claimed('USER', 1, 'u1'), { outcome: 'WAITING', nextAttemptAt: new Date(Date.now() + 60_000).toISOString() }]);
    (store.readTurns as jest.Mock).mockResolvedValueOnce([]);
    const { w } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(store.settled).toEqual([{ half: 'USER', outcome: 'INTEGRITY_FAILURE', failureCode: 'CALL_ANALYSIS_TURN_MISSING' }]);
    expect(store.claim).toHaveBeenCalledTimes(2);
    await w.stop();
  });

  it('S3: an ended call\'s exchange without Safety is judged by the same gate over the 0191 reader, stored once, then closed', async () => {
    const open: UnsettledCallExchange = { userId: USER, sessionId: SESSION, callId: CALL, callTurnIndex: 3, userTurnId: 'u3', content: 'x', safetyDisposition: null };
    const store = fakeStore([], [open]);
    const { w, safety, observations } = worker(store);
    await w.sweep();
    expect(safety.settleEndedCallSafety).toHaveBeenCalledTimes(1);
    const [request] = safety.settleEndedCallSafety.mock.calls[0] as unknown as [{ readContext: () => Promise<unknown> }];
    await request.readContext();
    expect(store.readCallContext).toHaveBeenCalledWith(USER, SESSION, CALL, CALL_CONTEXT_POLICY.readLimit);
    expect(store.stored).toEqual(['GUIDED']);
    expect(store.closes).toBe(1);
    expect(observations.filter((o) => o.kind === 'S3')).toEqual([expect.objectContaining({ result: 'CLOSED', callTurnIndex: 3 })]);
  });

  it('S3: a context that cannot be read leaves the exchange OPEN - no default disposition, no close', async () => {
    const open: UnsettledCallExchange = { userId: USER, sessionId: SESSION, callId: CALL, callTurnIndex: 3, userTurnId: 'u3', content: 'x', safetyDisposition: null };
    const store = fakeStore([], [open]);
    const { w, observations } = worker(store, { safety: { settleEndedCallSafety: jest.fn(async () => { throw new Error('CALL_CONTEXT_UNAVAILABLE'); }) } });
    await w.sweep();
    expect(store.stored).toEqual([]);
    expect(store.closes).toBe(0);
    expect(observations.filter((o) => o.kind === 'S3')).toEqual([expect.objectContaining({ result: 'LEFT_OPEN' })]);
  });

  it('S3: an exchange whose Safety is already stored is closed without recomputing it', async () => {
    const open: UnsettledCallExchange = { userId: USER, sessionId: SESSION, callId: CALL, callTurnIndex: 2, userTurnId: 'u2', content: 'x', safetyDisposition: 'ALLOW' };
    const store = fakeStore([], [open]);
    const { w, safety } = worker(store);
    await w.sweep();
    expect(safety.settleEndedCallSafety).not.toHaveBeenCalled();
    expect(store.closes).toBe(1);
  });

  it('a permit wait in L2\'s window is woken by the reply\'s first audio, not slept past', async () => {
    const store = fakeStore([claimed('USER', 1, 'u1')]);
    let woken = false;
    let resolveSeen: () => void = () => undefined;
    const seen = new Promise<void>((r) => { resolveSeen = r; });
    const permits: BackgroundPermitGate = {
      acquire: jest.fn(async (_u, _k, request) => {
        const wake = request.wake!();
        resolveSeen();
        await wake;
        woken = true;
        return { waitedMs: 1, release: async () => undefined };
      }),
    };
    const { w } = worker(store, { permits });
    (w as unknown as { stopped: boolean }).stopped = false;
    const drain = w.drain(SESSION);
    await seen;
    expect(woken).toBe(false);
    w.kick(SESSION, 'TURN_COMMITTED');
    await new Promise((resolve) => setImmediate(resolve));
    expect(woken).toBe(false);
    w.kick(SESSION, 'FIRST_AUDIO');
    await drain;
    expect(woken).toBe(true);
    await w.stop();
  });

  it('the permit goes back when the provider work ends, before the settlement; a closed exchange wakes capacity waits', async () => {
    const store = fakeStore([claimed('USER', 1, 'u1')]);
    const order: string[] = [];
    const permits: BackgroundPermitGate = {
      acquire: jest.fn(async () => ({ waitedMs: 0, release: async () => { order.push('release'); } })),
      capacityMayHaveChanged: jest.fn(),
    };
    const settle = store.settle;
    store.settle = jest.fn(async (input) => { order.push('settle'); return settle(input); });
    const { w } = worker(store, { permits });
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(order).toEqual(['release', 'settle']);
    w.kick(SESSION, 'FIRST_AUDIO');
    expect(permits.capacityMayHaveChanged).not.toHaveBeenCalled();
    w.kick(SESSION, 'EXCHANGE_CLOSED');
    expect(permits.capacityMayHaveChanged).toHaveBeenCalledTimes(1);
    await w.stop();
  });

  it('a kick is in memory and runs nothing once stopped', async () => {
    const store = fakeStore([claimed('USER', 1, 'u1')]);
    const { w } = worker(store);
    w.kick(SESSION, 'TURN_COMMITTED');
    await new Promise((resolve) => setImmediate(resolve));
    expect(store.claim).not.toHaveBeenCalled();
  });

  it('INTEL-LIVE-01 CP1: a settled USER / ASSISTANT half is followed by its attention settlement; an EXCHANGE never; the scan sweeps', async () => {
    const store = fakeStore([claimed('EXCHANGE', 0, 'p1', 'ap1'), claimed('USER', 1, 'u1'), claimed('ASSISTANT', 1, 'a1')]);
    const attention = { settle: jest.fn(async () => ({})), settleDue: jest.fn(async () => 0) };
    const { w } = worker(store, { attentionSettlement: attention });
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    await new Promise((resolve) => setImmediate(resolve));
    expect(attention.settle.mock.calls).toEqual([[USER, CALL, 1, 'USER'], [USER, CALL, 1, 'ASSISTANT']]);
    await w.scan();
    expect(attention.settleDue).toHaveBeenCalledWith(20);
  });

  it('INTEL-LIVE-01 CP1: a failing attention settlement never fails the queue; without the lane nothing is settled', async () => {
    const store = fakeStore([claimed('USER', 1, 'u1')]);
    const attention = { settle: jest.fn(async () => { throw new Error('down'); }), settleDue: jest.fn(async () => { throw new Error('down'); }) };
    const { w } = worker(store, { attentionSettlement: attention });
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    await w.scan();
    expect(store.settled.map((x) => x.outcome)).toEqual(['RELEASE']);
    const plain = fakeStore([claimed('USER', 1, 'u1')]);
    const { w: w2 } = worker(plain);
    (w2 as unknown as { stopped: boolean }).stopped = false;
    await expect(w2.drain(SESSION)).resolves.toBeUndefined();
  });
});

describe('INTEL-RECOVERY-01 completion round (C3): no park-and-wait after the last paid failure', () => {
  const drain = async (attemptCount: number, failures: unknown[]) => {
    const store = Object.assign(fakeStore([claimed('USER', 1, 'u1', null, attemptCount)]), { readFailureClass: jest.fn(async () => null) });
    const { w, semantic } = worker(store);
    for (const failure of failures) semantic.establishCallHalf.mockRejectedValueOnce(failure);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    const modes = semantic.establishCallHalf.mock.calls.map((call) => ((call as unknown[])[3] as { mode: string }).mode);
    return { store, modes };
  };

  it('the third paid attempt failing for a paid or internal reason completes provider-free in the SAME claim - the session is not held behind a park', async () => {
    for (const failure of [providerFailure('TIMEOUT'), providerFailure('PROVIDER_ERROR'), new ConversationSemanticUnavailableError('SEMANTIC_INPUT_REJECTED'),
      new ConversationSemanticUnavailableError('STALE_CONTEXT_RETRY_EXHAUSTED')]) {
      const { store, modes } = await drain(3, [failure]);
      expect(modes).toEqual(['PROVIDER', 'PROVIDER_FREE']);
      expect(store.settled.map((s) => s.outcome)).toEqual(['RELEASE']);
    }
  });

  it('an unreachable provider, a transport failure or an integrity failure on the third attempt is NOT completed provider-free', async () => {
    for (const [failure, outcome] of [
      [providerFailure('UNAVAILABLE'), 'PROVIDER_FAILURE'], [new Error('socket hang up'), 'PROVIDER_FAILURE'],
      [new ConversationSemanticIntegrityError('INVALID_CALL_HALF_RELATION'), 'INTEGRITY_FAILURE'], [new CallHalfOrderError('OUT_OF_ORDER'), 'RELEASE'],
    ] as const) {
      const { store, modes } = await drain(3, [failure]);
      expect(modes).toEqual(['PROVIDER']);
      expect(store.settled.map((s) => s.outcome)).toEqual([outcome]);
    }
  });

  it('before the last paid attempt a paid failure stays a counted retry: the provider is asked again later, nothing completed early', async () => {
    for (const attempt of [1, 2]) {
      const { store, modes } = await drain(attempt, [providerFailure('TIMEOUT')]);
      expect(modes).toEqual(['PROVIDER']);
      expect(store.settled.map((s) => [s.outcome, s.failureCode])).toEqual([['PROVIDER_FAILURE', 'PROVIDER_TIMEOUT']]);
    }
  });

  it('a provider-free completion that itself fails is settled truthfully, never retried with a provider in the same claim', async () => {
    const { store, modes } = await drain(3, [providerFailure('TIMEOUT'), new Error('socket hang up')]);
    expect(modes).toEqual(['PROVIDER', 'PROVIDER_FREE']);
    expect(store.settled.map((s) => [s.outcome, s.failureCode])).toEqual([['PROVIDER_FAILURE', 'TRANSPORT']]);
  });
});

describe('CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221): call-less EXCHANGE items of a durably recovered written exchange', () => {
  const callLess = (index: number, turnId: string, assistantTurnId: string, attemptCount = 1, providerFree = false): CallAnalysisClaim => ({
    outcome: 'CLAIMED', callId: null, callTurnIndex: index, half: 'EXCHANGE', userId: USER, turnId, assistantTurnId, attemptCount, providerFree,
  });
  /** Records every settlement input in full (the call key included). */
  const recording = (claims: CallAnalysisClaim[], extra: Partial<CallAnalysisStore> = {}) => {
    const store = fakeStore(claims);
    const inputs: Parameters<CallAnalysisStore['settle']>[0][] = [];
    const settle = store.settle;
    store.settle = jest.fn(async (input) => { inputs.push(input); return settle(input); });
    return Object.assign(store, extra, { inputs });
  };
  const modesOf = (semantic: ReturnType<typeof worker>['semantic']) =>
    semantic.establishExchange.mock.calls.map((call) => ((call as unknown[])[3] as { mode: string }).mode);

  it('a call-less item is established through the same establishExchange and settled COMPLETE on its NULL call key; no attention settlement', async () => {
    const attention = { settle: jest.fn(async () => undefined), settleDue: jest.fn(async () => 0) };
    const store = recording([callLess(1, 'r1', 'ar1')]);
    const { w, semantic } = worker(store, { attentionSettlement: attention });
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    // RE-ANCHORED by CTKL-01 T6-B (0226): the worker hands its claim token to the establishment (the commit is fenced by it).
    expect(semantic.establishExchange).toHaveBeenCalledWith(USER, expect.objectContaining({ id: 'r1' }), expect.objectContaining({ id: 'ar1' }),
      { backgroundPermitHeld: true, mode: 'PROVIDER', analysisPath: 'CALL_EXCHANGE', attempt: 1, claimToken: expect.any(String) });
    expect(store.inputs.map((i) => [i.callId, i.callTurnIndex, i.half, i.outcome])).toEqual([[null, 1, 'EXCHANGE', 'COMPLETE']]);
    expect(attention.settle).not.toHaveBeenCalled();
    expect(semantic.establishCallHalf).not.toHaveBeenCalled();
  });

  it('a provider_free item (a STRANDED exchange) is completed PROVIDER_FREE with no provider request and no class read', async () => {
    const readFailureClass = jest.fn(async () => 'PROVIDER_TIMEOUT');
    const store = recording([callLess(1, 'r1', 'ar1', 1, true)], { readFailureClass });
    const { w, semantic } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(modesOf(semantic)).toEqual(['PROVIDER_FREE']);
    expect(readFailureClass).not.toHaveBeenCalled();
    expect(store.inputs.map((i) => i.outcome)).toEqual(['COMPLETE']);
  });

  it('attempts seeded from the request\'s paid failures share ONE bound of three: seeded 3 -> claim 4 completes provider-free; seeded 2 -> claim 3 is the last paid attempt', async () => {
    const spent = recording([callLess(1, 'r1', 'ar1', 4)], { readFailureClass: jest.fn(async () => 'PROVIDER_TIMEOUT') });
    const first = worker(spent);
    (first.w as unknown as { stopped: boolean }).stopped = false;
    await first.w.drain(SESSION);
    expect(modesOf(first.semantic)).toEqual(['PROVIDER_FREE']);
    const last = recording([callLess(1, 'r1', 'ar1', 3)], { readFailureClass: jest.fn(async () => null) });
    const second = worker(last);
    second.semantic.establishExchange.mockRejectedValueOnce(providerFailure('TIMEOUT'));
    (second.w as unknown as { stopped: boolean }).stopped = false;
    await second.w.drain(SESSION);
    expect(modesOf(second.semantic)).toEqual(['PROVIDER', 'PROVIDER_FREE']);
    expect(last.inputs.map((i) => [i.callId, i.outcome])).toEqual([[null, 'COMPLETE']]);
  });

  it('an integrity failure is settled twice (the database abandons it) and the order moves on to the next exchange - a blocked one never blocks later knowledge', async () => {
    const store = recording([callLess(1, 'r1', 'ar1', 1), callLess(1, 'r1', 'ar1', 2), callLess(2, 'r2', 'ar2', 1)]);
    const { w, semantic } = worker(store);
    semantic.establishExchange
      .mockRejectedValueOnce(new ConversationSemanticIntegrityError('INVALID_CALL_HALF_RELATION'))
      .mockRejectedValueOnce(new ConversationSemanticIntegrityError('INVALID_CALL_HALF_RELATION'));
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(store.inputs.map((i) => [i.callId, i.callTurnIndex, i.outcome, i.failureCode])).toEqual([
      [null, 1, 'INTEGRITY_FAILURE', 'INVALID_CALL_HALF_RELATION'],
      [null, 1, 'INTEGRITY_FAILURE', 'INVALID_CALL_HALF_RELATION'],
      [null, 2, 'COMPLETE', null],
    ]);
  });

  it('a lapsed claim is reclaimed by another worker: the same item, its next attempt, established once more through the replay path', async () => {
    const dying = recording([callLess(1, 'r1', 'ar1', 1)]);
    dying.settle = jest.fn(async () => { throw new Error('process killed'); });
    const a = worker(dying);
    (a.w as unknown as { stopped: boolean }).stopped = false;
    await a.w.drain(SESSION);
    const reclaimed = recording([callLess(1, 'r1', 'ar1', 2)]);
    const b = worker(reclaimed);
    (b.w as unknown as { stopped: boolean }).stopped = false;
    await b.w.drain(SESSION);
    expect(b.semantic.establishExchange).toHaveBeenCalledTimes(1);
    // RE-ANCHORED by CTKL-01 T6-B (0226): the worker hands its claim token to the establishment (the commit is fenced by it).
    expect((b.semantic.establishExchange.mock.calls[0] as unknown[])[3]).toEqual({ backgroundPermitHeld: true, mode: 'PROVIDER', analysisPath: 'CALL_EXCHANGE', attempt: 2, claimToken: expect.any(String) });
    expect(reclaimed.inputs.map((i) => [i.callId, i.outcome])).toEqual([[null, 'COMPLETE']]);
  });

  // CTKL-01 T6-B R3 (review item 3b, 0225 R3-1), RE-ANCHORED by TASK 6 OC-B (QAN-BL-INTEL-14): the recovery signal is sent when
  // the analysis provider ANSWERED in this instance (providerAnswered, the accounting boundary's SUCCEEDED settlement) - not
  // only after this worker's own PROVIDER commit, which one person alone never has while their parked head blocks their only
  // session. Parked provider-path items are woken (once each in their life, by the database), their sessions kicked. At most
  // one signal per scanIntervalMs. A commit no longer signals by itself (its provider calls are the accounted answers).
  it('OC-B: a provider answer signals recovery once per scan interval and kicks the woken sessions; a commit alone signals nothing; a failing wake fails nothing', async () => {
    jest.useFakeTimers({ now: 5_000_000, doNotFake: ['setImmediate'] });
    const store = Object.assign(fakeStore([claimed('USER', 1, 'u1'), claimed('ASSISTANT', 1, 'a1')]), {
      wakeRecovered: jest.fn(async (_limit: number) => ['s-woken-1', 's-woken-2']),
    });
    const { w, observations } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    // a PROVIDER commit by itself sends nothing (superseded trigger)
    await w.drain(SESSION);
    await jest.advanceTimersByTimeAsync(0);
    expect(store.wakeRecovered).not.toHaveBeenCalled();
    // the provider answered: one signal, the woken sessions kicked
    w.providerAnswered();
    await jest.advanceTimersByTimeAsync(0);
    expect(store.wakeRecovered).toHaveBeenCalledTimes(1);
    expect(store.wakeRecovered).toHaveBeenCalledWith(CALL_ANALYSIS_POLICY.scanLimit);
    expect(observations.filter((o) => o.kind === 'RECOVERY_WAKE').map((o) => (o as { sessions: number }).sessions)).toEqual([2]);
    expect(observations.filter((o) => o.kind === 'KICK' && (o as { reason: string }).reason === 'SCAN').map((o) => (o as { sessionId: string }).sessionId)).toEqual(['s-woken-1', 's-woken-2']);
    // further answers inside the interval are not a second signal (rate bound); after it, the next answer signals again
    w.providerAnswered();
    w.providerAnswered();
    await jest.advanceTimersByTimeAsync(0);
    expect(store.wakeRecovered).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(CALL_ANALYSIS_POLICY.scanIntervalMs);
    w.providerAnswered();
    await jest.advanceTimersByTimeAsync(0);
    expect(store.wakeRecovered).toHaveBeenCalledTimes(2);
    await w.stop();
    // a stopped worker signals nothing
    w.providerAnswered();
    expect(store.wakeRecovered).toHaveBeenCalledTimes(2);

    const failing = Object.assign(fakeStore([claimed('USER', 1, 'u1')]), { wakeRecovered: jest.fn(async () => { throw new Error('db down'); }) });
    const f3 = worker(failing);
    (f3.w as unknown as { stopped: boolean }).stopped = false;
    expect(() => f3.w.providerAnswered()).not.toThrow();
    await f3.w.drain(SESSION);
    await jest.advanceTimersByTimeAsync(0);
    expect(failing.wakeRecovered).toHaveBeenCalledTimes(1);
    expect(failing.settled.map((s) => s.outcome)).toEqual(['RELEASE']);
    await f3.w.stop();
    jest.useRealTimers();
  });

  // TASK 6 OC-B: the daily attempt budget (0191) parks the head durably until the budget allows; the worker counts that
  // deferral (content-free), asks again at its time and never skips the item.
  it('OC-B: a head refused by the daily attempt budget is observed as BUDGET_DEFERRED once, nothing is established or settled, and the session is asked again', async () => {
    const until = new Date(Date.now() + 3_600_000).toISOString();
    const store = fakeStore([{ outcome: 'BUDGET_EXHAUSTED', nextAttemptAt: until, callTurnIndex: 7 }]);
    const { w, semantic, observations } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(observations.filter((o) => o.kind === 'BUDGET_DEFERRED')).toEqual([{ kind: 'BUDGET_DEFERRED', sessionId: SESSION, callTurnIndex: 7, until, at: expect.any(Number) }]);
    expect(semantic.establishCallHalf).not.toHaveBeenCalled();
    expect(semantic.establishExchange).not.toHaveBeenCalled();
    expect(store.settled).toEqual([]);
    // asked again at its time (the timer is bounded by maxTimerMs; the claim then answers WAITING until the budget allows)
    expect((w as unknown as { timers: Map<string, unknown> }).timers.has(SESSION)).toBe(true);
    await w.stop();
  });

  it('a call half that arrives without its call is refused before any provider work (the database CHECK forbids it)', async () => {
    const half: CallAnalysisClaim = { outcome: 'CLAIMED', callId: null, callTurnIndex: 1, half: 'USER', userId: USER, turnId: 'u1', assistantTurnId: null, attemptCount: 1, providerFree: false };
    const store = recording([half]);
    const { w, semantic } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(semantic.establishCallHalf).not.toHaveBeenCalled();
    expect(store.inputs.map((i) => [i.outcome, i.failureCode])).toEqual([['INTEGRITY_FAILURE', 'CALL_ANALYSIS_ORDER_INVALID']]);
  });
});

/**
 * CTKL-01 T6-B (migration 0226, coordinator follow-ups 1 - 3): the claim's token fences the commit, the claim has a heartbeat
 * while the provider is asked, and an item that settled for good wakes the post-response frontier. The store below models
 * 0191 / 0226's lease rules exactly: a claim lasts the item lease (120 s); another worker's claim answers WAITING while it is
 * live and takes the item once it lapsed; a renewal extends only a LIVE claim (never revives one); the commit's fence admits
 * only the holder of the live claim.
 */
describe('CTKL-01 T6-B (0226): the claim fence, the heartbeat and the frontier wake', () => {
  const LEASE_MS = 120_000;
  function leasedStore() {
    const item = { token: null as string | null, leaseUntil: 0, state: 'PENDING' as 'PENDING' | 'CLAIMED' | 'COMPLETE', attempts: 0 };
    const commits: string[] = [];
    const renewals: string[] = [];
    const store: CallAnalysisStore & { item: typeof item; commits: string[]; renewals: string[]; claims: string[]; answers: string[]; fence(token: string | undefined): void } = {
      item, commits, renewals, claims: [], answers: [],
      listSessions: jest.fn(async () => [{ sessionId: SESSION, userId: USER }]),
      claim: jest.fn(async (_session: string, token: string) => {
        store.claims.push(token);
        if (item.state === 'COMPLETE') { store.answers.push('IDLE'); return { outcome: 'IDLE' as const }; }
        if (item.state === 'CLAIMED' && item.leaseUntil > Date.now() && item.token !== token) {
          store.answers.push('WAITING');
          return { outcome: 'WAITING' as const, nextAttemptAt: new Date(item.leaseUntil).toISOString() };
        }
        store.answers.push('CLAIMED');
        item.state = 'CLAIMED'; item.token = token; item.leaseUntil = Date.now() + LEASE_MS; item.attempts += 1;
        return claimed('USER', 1, 'u1', null, item.attempts);
      }),
      renew: jest.fn(async (input) => {
        renewals.push(input.claimToken);
        if (item.state !== 'CLAIMED' || item.token !== input.claimToken || item.leaseUntil <= Date.now()) return { outcome: 'LOST' as const, leaseUntil: null };
        item.leaseUntil = Date.now() + LEASE_MS;
        return { outcome: 'RENEWED' as const, leaseUntil: new Date(item.leaseUntil).toISOString() };
      }),
      settle: jest.fn(async (input) => {
        if (item.token !== input.claimToken) return { outcome: 'NOT_HOLDER' as const, queueState: item.state, nextAttemptAt: null };
        item.token = null; item.leaseUntil = 0;
        if (input.outcome === 'RELEASE' && item.state === 'CLAIMED') item.state = 'PENDING';
        return { outcome: item.state === 'COMPLETE' ? 'ALREADY_SETTLED' as const : 'SETTLED' as const, queueState: item.state, nextAttemptAt: null };
      }),
      /** 0226's fence: the holder of the LIVE claim, or CALL_ANALYSIS_NOT_HOLDER with nothing written. */
      fence(token: string | undefined) {
        if (item.state !== 'CLAIMED' || token === undefined || item.token !== token || item.leaseUntil <= Date.now()) throw new CallHalfOrderError('NOT_HOLDER');
        commits.push(token);
        item.state = 'COMPLETE';
      },
      readTurns: jest.fn(async (_user, _session, ids: readonly string[]) => ids.map((id) => turn(id, 'USER', 'COMPLETED'))),
      listUnsettledExchanges: jest.fn(async () => []),
      readCallContext: jest.fn(async () => []),
      storeSafety: jest.fn(async () => 'STORED'),
      closeEndedExchange: jest.fn(async () => 'CLOSED'),
    };
    return store;
  }
  /** A half whose provider work takes `ms`, then commits through the store's fence with the token it was given. */
  const slowHalf = (store: ReturnType<typeof leasedStore>, ms: number) => jest.fn(async (_user: string, _item: unknown, _turn: unknown, options?: { claimToken?: string }) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    store.fence(options?.claimToken);
    return { outcome: 'COMMITTED' as const, delivery };
  });

  afterEach(() => jest.useRealTimers());

  it('the token the worker claimed with is the token its establishment commits with (half and exchange)', async () => {
    const store = fakeStore([claimed('USER', 1, 'u1'), claimed('EXCHANGE', 2, 'p2', 'ap2')]);
    const { w, semantic } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    const tokens = (store.claim as jest.Mock).mock.calls.map((call) => (call as unknown[])[1]);
    expect(((semantic.establishCallHalf.mock.calls[0] as unknown[])[3] as { claimToken: string }).claimToken).toBe(tokens[0]);
    expect(((semantic.establishExchange.mock.calls[0] as unknown[])[3] as { claimToken: string }).claimToken).toBe(tokens[1]);
    expect(tokens[0]).not.toBe(tokens[1]);
  });

  it('a long provider call keeps its claim: the heartbeat renews it, a second worker answers WAITING, and the holder commits', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    const store = leasedStore();
    const a = worker(store);
    a.semantic.establishCallHalf = slowHalf(store, 200_000) as unknown as jest.Mock;
    (a.w as unknown as { stopped: boolean }).stopped = false;
    const draining = a.w.drain(SESSION);
    await jest.advanceTimersByTimeAsync(150_000);
    // 150 s after the claim - past the 120 s item lease - another instance's worker asks for the same session.
    const b = worker(store);
    (b.w as unknown as { stopped: boolean }).stopped = false;
    await b.w.drain(SESSION);
    await b.w.stop();
    expect(b.semantic.establishCallHalf).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(60_000);
    await draining;
    await a.w.stop();
    // A claims, B (150 s later) answers WAITING, A commits, A's next claim finds the order empty.
    expect(store.answers).toEqual(['CLAIMED', 'WAITING', 'IDLE']);
    expect(store.commits).toEqual([store.claims[0]]);
    expect(store.renewals.length).toBeGreaterThanOrEqual(6);
    expect(store.renewals.every((token) => token === store.claims[0])).toBe(true);
    expect(store.item.state).toBe('COMPLETE');
  });

  // RE-ANCHORED by CTKL-01 T6-B R3 (review item 7): the stale worker's attempt asked the provider, so its NOT_HOLDER is a
  // counted paid timeout (PROVIDER_FAILURE / PROVIDER_TIMEOUT), never a refunded RELEASE. Its settlement finds the item
  // moved (NOT_HOLDER at the database) and changes nothing; the holder commits once.
  it('a worker whose claim lapsed and moved commits nothing: the fence refuses it (NOT_HOLDER), its paid attempt is counted (never refunded), and the holder commits once', async () => {
    jest.useFakeTimers({ now: 2_000_000 });
    const store = leasedStore();
    const a = worker(store);
    a.semantic.establishCallHalf = slowHalf(store, 200_000) as unknown as jest.Mock;
    // The stalled worker's heartbeat never reaches the database (every renewal is lost in transport).
    store.renew = jest.fn(async () => { throw new Error('socket hang up'); });
    (a.w as unknown as { stopped: boolean }).stopped = false;
    const draining = a.w.drain(SESSION);
    await jest.advanceTimersByTimeAsync(130_000);
    const b = worker(store);
    b.semantic.establishCallHalf = slowHalf(store, 10_000) as unknown as jest.Mock;
    (b.w as unknown as { stopped: boolean }).stopped = false;
    const takeover = b.w.drain(SESSION);
    await jest.advanceTimersByTimeAsync(80_000);
    await Promise.all([draining, takeover]);
    await a.w.stop();
    await b.w.stop();
    // A claims; its claim lapses unrenewed; B takes it over (transfer); A's commit is fenced; B commits once.
    expect(store.answers.slice(0, 2)).toEqual(['CLAIMED', 'CLAIMED']);
    expect(store.commits).toEqual([store.claims[1]]);
    const settledA = a.observations.filter((o) => o.kind === 'SETTLED');
    expect(settledA.map((o) => (o as { outcome: string }).outcome)).toEqual(['PROVIDER_FAILURE']);
    expect(settledA.map((o) => (o as { failure: string | null }).failure)).toEqual(['PROVIDER_TIMEOUT']);
    expect(store.item.state).toBe('COMPLETE');
  });

  it('R3 item 7: an untransferred lapsed claim whose paid call came back after the lease is settled as the counted failure it was - no refund', async () => {
    jest.useFakeTimers({ now: 2_500_000 });
    const store = leasedStore();
    // one claim only: the item's retry (a RETRY_WAIT in the database) is not this test's subject
    const firstClaim = store.claim;
    store.claim = jest.fn(async (session: string, token: string) => (store.claims.length === 0 ? firstClaim(session, token) : { outcome: 'IDLE' as const }));
    const a = worker(store);
    a.semantic.establishCallHalf = slowHalf(store, 200_000) as unknown as jest.Mock;
    store.renew = jest.fn(async () => { throw new Error('socket hang up'); });
    (a.w as unknown as { stopped: boolean }).stopped = false;
    const draining = a.w.drain(SESSION);
    await jest.advanceTimersByTimeAsync(200_000);
    await draining;
    await a.w.stop();
    const settle = (store.settle as jest.Mock).mock.calls.map(([input]) => [input.outcome, input.failureCode]);
    expect(settle[0]).toEqual(['PROVIDER_FAILURE', 'PROVIDER_TIMEOUT']);
    expect(settle.some(([outcome]) => outcome === 'RELEASE')).toBe(false);
    expect(store.commits).toEqual([]);
  });

  it('R3 item 7: a NOT_HOLDER of a PROVIDER_FREE attempt (nothing paid) is still released uncounted', async () => {
    jest.useFakeTimers({ now: 2_700_000 });
    const store = leasedStore();
    const free = { ...(claimed('USER', 1, 'u1') as Extract<CallAnalysisClaim, { outcome: 'CLAIMED' }>), providerFree: true };
    store.claim = jest.fn(async (_session: string, token: string) => {
      if (store.item.state !== 'PENDING') return { outcome: 'IDLE' as const };
      store.item.state = 'CLAIMED'; store.item.token = token; store.item.leaseUntil = Date.now() + LEASE_MS;
      return free;
    });
    const a = worker(store);
    a.semantic.establishCallHalf = jest.fn(async () => { store.item.token = 'moved'; throw new CallHalfOrderError('NOT_HOLDER'); }) as unknown as jest.Mock;
    (a.w as unknown as { stopped: boolean }).stopped = false;
    await a.w.drain(SESSION);
    await a.w.stop();
    expect((store.settle as jest.Mock).mock.calls.map(([input]) => input.outcome)).toEqual(['RELEASE']);
  });

  it('the heartbeat stops at the first LOST (observed, never retried) and at its bound', async () => {
    jest.useFakeTimers({ now: 3_000_000 });
    const lost = leasedStore();
    const a = worker(lost);
    a.semantic.establishCallHalf = slowHalf(lost, 100_000) as unknown as jest.Mock;
    lost.renew = jest.fn(async () => ({ outcome: 'LOST' as const, leaseUntil: null }));
    (a.w as unknown as { stopped: boolean }).stopped = false;
    const draining = a.w.drain(SESSION);
    await jest.advanceTimersByTimeAsync(100_000);
    await draining;
    await a.w.stop();
    expect(lost.renew).toHaveBeenCalledTimes(1);
    expect(a.observations.filter((o) => o.kind === 'HEARTBEAT').map((o) => (o as { outcome: string }).outcome)).toEqual(['LOST']);

    const bounded = leasedStore();
    const c = worker(bounded);
    c.semantic.establishCallHalf = slowHalf(bounded, TEST_CLAIM_BOUND_MS + 50_000) as unknown as jest.Mock;
    (c.w as unknown as { stopped: boolean }).stopped = false;
    const long = c.w.drain(SESSION);
    await jest.advanceTimersByTimeAsync(TEST_CLAIM_BOUND_MS + 50_000);
    await long;
    await c.w.stop();
    // RE-ANCHORED by R3 (review item 7): the bound is DERIVED (callAnalysisClaimBoundMs), no longer the 600 s literal. Every
    // 30 s beat strictly before the bound renews; the first beat at or after it stops - a worker still busy then loses the
    // claim one lease later (transferable). This one committed at bound + 50 s.
    expect(bounded.renewals).toHaveLength(Math.ceil(TEST_CLAIM_BOUND_MS / CALL_ANALYSIS_POLICY.heartbeatMs) - 1);
    expect(bounded.commits).toHaveLength(1);
    expect(c.observations.filter((o) => o.kind === 'HEARTBEAT').map((o) => (o as { outcome: string }).outcome)).toEqual(['BOUND_REACHED']);
  });

  it('R3 item 7: the claim bound is derived from the configured layer timeouts x the stale-context attempts (no literal of its own)', () => {
    // permit wait + one segmentation + 2 halves x 64 units x (focus + thread + continuity) x (1 + 1 stale-context retry)
    expect(callAnalysisClaimBoundMs(15_000, TEST_CHAIN)).toBe(15_000 + 5_000 + 2 * 64 * (8_000 + 8_000 + 8_000) * 2);
    expect(callAnalysisClaimBoundMs(15_000, { segmentationMs: 1_000, focusMs: 2_000, threadMs: 2_000, continuityMs: 2_000, unitsPerHalf: 64 }))
      .toBe(15_000 + 1_000 + 2 * 64 * 6_000 * 2);
    // a layer's environment value is used only when it is a positive integer (the layer's own loader refuses it at start)
    expect(configuredLayerTimeoutMs({ FOCUS_RESOLUTION_TIMEOUT_MS: '2000' }, 'FOCUS_RESOLUTION_TIMEOUT_MS', 8_000)).toBe(2_000);
    expect(configuredLayerTimeoutMs({ FOCUS_RESOLUTION_TIMEOUT_MS: 'x' }, 'FOCUS_RESOLUTION_TIMEOUT_MS', 8_000)).toBe(8_000);
    expect(configuredLayerTimeoutMs({}, 'FOCUS_RESOLUTION_TIMEOUT_MS', 8_000)).toBe(8_000);
  });

  it('R3 item 4 (review S1): the heartbeat is stopped - its in-flight renewal awaited - BEFORE the item is settled; no LOST is reported after it', async () => {
    jest.useFakeTimers({ now: 3_500_000 });
    const store = leasedStore();
    const order: string[] = [];
    let finishRenew: (() => void) | null = null;
    const baseRenew = store.renew!.bind(store);
    store.renew = jest.fn(async (input) => {
      order.push('renew-start');
      await new Promise<void>((resolve) => { finishRenew = resolve; });
      const r = await baseRenew(input);
      order.push('renew-end');
      return r;
    });
    const baseSettle = store.settle;
    store.settle = jest.fn(async (input) => { order.push('settle'); return baseSettle(input); });
    const a = worker(store);
    // the half returns while the 30 s beat's renewal is still in flight
    a.semantic.establishCallHalf = jest.fn(async (_u: string, _i: unknown, _t: unknown, options?: { claimToken?: string }) => {
      await new Promise((resolve) => setTimeout(resolve, 30_500));
      store.fence(options?.claimToken);
      setTimeout(() => finishRenew?.(), 1_000);
      return { outcome: 'COMMITTED' as const, delivery };
    }) as unknown as jest.Mock;
    (a.w as unknown as { stopped: boolean }).stopped = false;
    const draining = a.w.drain(SESSION);
    await jest.advanceTimersByTimeAsync(40_000);
    await draining;
    await a.w.stop();
    expect(order).toEqual(['renew-start', 'renew-end', 'settle']);
    expect(a.observations.filter((o) => o.kind === 'HEARTBEAT')).toEqual([]);
  });

  it('frontier wake: an item that settled for good (COMPLETE / ABANDONED_INTEGRITY) wakes the person\'s frontier; a PARKED or RETRY_WAIT one does not; a failing wake fails nothing', async () => {
    for (const [queueState, woken] of [['COMPLETE', true], ['ABANDONED_INTEGRITY', true], ['PARKED', false], ['RETRY_WAIT', false], ['PENDING', false]] as const) {
      const store = fakeStore([claimed('USER', 1, 'u1')]);
      store.settle = jest.fn(async () => ({ outcome: 'SETTLED' as const, queueState, nextAttemptAt: null }));
      const frontierSettled = jest.fn(() => { throw new Error('publisher down'); });
      const { w } = worker(store, { frontierSettled });
      (w as unknown as { stopped: boolean }).stopped = false;
      await expect(w.drain(SESSION)).resolves.toBeUndefined();
      expect(frontierSettled.mock.calls).toEqual(woken ? [[USER]] : []);
    }
  });
});

describe('CTKL-01 T6-B R3 (0225 R3-1): the repository\'s recovery wake', () => {
  it('calls 0225\'s wake with its limit and answers each woken session once', async () => {
    const rpc = jest.fn().mockResolvedValue([{ session_id: 's1' }, { session_id: 's2' }, { session_id: 's1' }]);
    expect(await new CallAnalysisRepository({ rpc } as never).wakeRecovered(50)).toEqual(['s1', 's2']);
    expect(rpc).toHaveBeenCalledWith('server_wake_recovered_call_analysis_v1', { p_limit: 50 });
  });
});
