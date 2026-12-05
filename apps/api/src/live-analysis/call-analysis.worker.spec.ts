import type { ConversationTurn } from '../conversation/conversation.types';
import { CallHalfOrderError, ConversationSemanticIntegrityError, ConversationSemanticUnavailableError } from '../live-focus/conversation-semantic-runtime.types';
import type { BackgroundPermitGate } from './background-permits';
import type { CallAnalysisClaim, CallAnalysisSettleOutcome, CallAnalysisStore, UnsettledCallExchange } from './call-analysis.repository';
import { CallAnalysisWorker, callAnalysisStart, type CallAnalysisObservation, type CallAnalysisWorkerDeps } from './call-analysis.worker';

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
  const w = new CallAnalysisWorker({ store, semantic, permits, safety, start: 'AFTER_FIRST_AUDIO', observe: (o) => observations.push(o), ...overrides });
  return { w, observations, permits, semantic, safety, release };
}

describe('S8B-05 CP3: the durable ordered analysis worker', () => {
  it('drains the order head first: pre-call exchanges, then each half; a half settles RELEASE after its commit, an exchange COMPLETE', async () => {
    const store = fakeStore([claimed('EXCHANGE', 0, 'p1', 'ap1'), claimed('USER', 1, 'u1'), claimed('ASSISTANT', 1, 'a1')]);
    const { w, semantic, permits, release } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(semantic.establishExchange).toHaveBeenCalledWith(USER, expect.objectContaining({ id: 'p1' }), expect.objectContaining({ id: 'ap1' }),
      { backgroundPermitHeld: true, mode: 'PROVIDER', analysisPath: 'CALL_EXCHANGE', attempt: 1 });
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
      expect((semantic.establishCallHalf.mock.calls[0] as unknown[])[3]).toEqual({ mode: expected, attempt: 4 });
    }
  });

  it('INTEL-RECOVERY-01: within the paid attempts the provider is always asked, and the class is not even read', async () => {
    const store = Object.assign(fakeStore([claimed('USER', 1, 'u1', null, 3)]), { readFailureClass: jest.fn(async () => 'PROVIDER_REJECTED') });
    const { w, semantic } = worker(store);
    (w as unknown as { stopped: boolean }).stopped = false;
    await w.drain(SESSION);
    expect(store.readFailureClass).not.toHaveBeenCalled();
    expect((semantic.establishCallHalf.mock.calls[0] as unknown[])[3]).toEqual({ mode: 'PROVIDER', attempt: 3 });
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
      // The failure is settled with its truthful, unpaid class (0226 parks it with the doubling, capped at 300 s).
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
    expect(store.readCallContext).toHaveBeenCalledWith(USER, SESSION, CALL, 16);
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
    expect(semantic.establishExchange).toHaveBeenCalledWith(USER, expect.objectContaining({ id: 'r1' }), expect.objectContaining({ id: 'ar1' }),
      { backgroundPermitHeld: true, mode: 'PROVIDER', analysisPath: 'CALL_EXCHANGE', attempt: 1 });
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
    expect((b.semantic.establishExchange.mock.calls[0] as unknown[])[3]).toEqual({ backgroundPermitHeld: true, mode: 'PROVIDER', analysisPath: 'CALL_EXCHANGE', attempt: 2 });
    expect(reclaimed.inputs.map((i) => [i.callId, i.outcome])).toEqual([[null, 'COMPLETE']]);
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
