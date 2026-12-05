import { SESSION_WRITE_LEASE_POLICY, SessionWriteLeaseTimeoutError, runWithPostResponseSession, withSessionWriteLease } from './session-write-lease';

const USER = '44444444-4444-4444-8444-444444444444';
const SESSION = '33333333-3333-4333-8333-333333333333';

/** The service-role channel: answers the acquire with the scripted outcomes (the last one repeats), records every call. */
function transport(outcomes: string[], options: { releaseFails?: boolean } = {}) {
  const calls: Array<{ name: string; body: Record<string, unknown>; at: number }> = [];
  let index = 0;
  const rpc = jest.fn(async (name: string, body: Record<string, unknown>) => {
    calls.push({ name, body, at: Date.now() });
    if (name === 'server_acquire_session_semantic_write_lease_v1') return [{ outcome: outcomes[Math.min(index++, outcomes.length - 1)], lease_until: null }];
    if (name === 'server_release_session_semantic_lease_v1') { if (options.releaseFails) throw new Error('unavailable'); return [{ outcome: 'RELEASED' }]; }
    throw new Error(`unexpected ${name}`);
  });
  return { rpc, calls, names: () => calls.map(call => call.name) };
}
const scope = (t: ReturnType<typeof transport>) => ({ userId: USER, sessionId: SESSION, transport: { rpc: t.rpc as never } });

describe('CTKL-01 AEA M1 + S2 - the short session write lease around a clock-advancing post-response write', () => {
  beforeEach(() => { jest.useFakeTimers(); jest.spyOn(Math, 'random').mockReturnValue(0.5); });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

  it('outside a post-response scope it is a pass-through: no lease call at all', async () => {
    const work = jest.fn(async () => 'written');
    await expect(withSessionWriteLease(work)).resolves.toBe('written');
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('ACQUIRED: acquire (the subject\'s user and session, a fresh holder), the write, then the release fenced by that same holder', async () => {
    const t = transport(['ACQUIRED']);
    const order: string[] = [];
    const result = await runWithPostResponseSession(scope(t), () => withSessionWriteLease(async () => { order.push(`write after ${t.names().join(',')}`); return 7; }));
    expect(result).toBe(7);
    expect(order).toEqual(['write after server_acquire_session_semantic_write_lease_v1']);
    expect(t.names()).toEqual(['server_acquire_session_semantic_write_lease_v1', 'server_release_session_semantic_lease_v1']);
    const [acquire, release] = t.calls;
    expect(acquire.body).toEqual({ p_user_id: USER, p_session_id: SESSION, p_holder: expect.stringMatching(/^[0-9a-f-]{36}$/u) });
    expect(release.body).toEqual({ p_session_id: SESSION, p_holder: acquire.body.p_holder });
  });

  it('each write takes its own holder, and the lease is released even when the write fails (a failed release is swallowed)', async () => {
    const t = transport(['ACQUIRED'], { releaseFails: true });
    await runWithPostResponseSession(scope(t), async () => {
      await withSessionWriteLease(async () => 1);
      await expect(withSessionWriteLease(async () => { throw new Error('write failed'); })).rejects.toThrow('write failed');
    });
    const holders = t.calls.filter(call => call.name === 'server_acquire_session_semantic_write_lease_v1').map(call => call.body.p_holder);
    expect(new Set(holders).size).toBe(2);
    expect(t.names()).toEqual(['server_acquire_session_semantic_write_lease_v1', 'server_release_session_semantic_lease_v1', 'server_acquire_session_semantic_write_lease_v1', 'server_release_session_semantic_lease_v1']);
  });

  it('NOT_REQUIRED (a text session) runs the write and is remembered for the rest of that one dispatch; a new dispatch asks again', async () => {
    const t = transport(['NOT_REQUIRED']);
    const work = jest.fn(async () => true);
    await runWithPostResponseSession(scope(t), async () => { await withSessionWriteLease(work); await withSessionWriteLease(work); await withSessionWriteLease(work); });
    expect(work).toHaveBeenCalledTimes(3);
    expect(t.names()).toEqual(['server_acquire_session_semantic_write_lease_v1']);
    await runWithPostResponseSession(scope(t), () => withSessionWriteLease(work));
    expect(t.names()).toEqual(['server_acquire_session_semantic_write_lease_v1', 'server_acquire_session_semantic_write_lease_v1']);
  });

  it('NOT_FOUND runs the write (its own guards refuse what is not the subject\'s) and is remembered like NOT_REQUIRED', async () => {
    const t = transport(['NOT_FOUND']);
    const work = jest.fn(async () => true);
    await runWithPostResponseSession(scope(t), async () => { await withSessionWriteLease(work); await withSessionWriteLease(work); });
    expect(work).toHaveBeenCalledTimes(2);
    expect(t.names()).toEqual(['server_acquire_session_semantic_write_lease_v1']);
  });

  it('BUSY: waits with bounded jittered backoff (50 ms doubling to 1 s) keeping ITS holder (the reservation is its), then writes once acquired', async () => {
    const t = transport(['BUSY', 'BUSY', 'BUSY', 'BUSY', 'BUSY', 'BUSY', 'ACQUIRED']);
    const work = jest.fn(async () => 'ok');
    const started = Date.now();
    const done = runWithPostResponseSession(scope(t), () => withSessionWriteLease(work));
    await jest.advanceTimersByTimeAsync(5_000);
    await expect(done).resolves.toBe('ok');
    const acquires = t.calls.filter(call => call.name === 'server_acquire_session_semantic_write_lease_v1');
    expect(acquires).toHaveLength(7);
    expect(new Set(acquires.map(call => call.body.p_holder)).size).toBe(1);
    // Math.random = 0.5 -> 75 % of each backoff: 50, 100, 200, 400, 800, 1000 ms.
    expect(acquires.slice(1).map((call, i) => call.at - acquires[i].at)).toEqual([38, 75, 150, 300, 600, 750]);
    expect(work).toHaveBeenCalledTimes(1);
    expect(t.names().at(-1)).toBe('server_release_session_semantic_lease_v1');
    expect(acquires[6].at - started).toBeLessThan(SESSION_WRITE_LEASE_POLICY.waitCeilingMs);
  });

  it('the 150 s ceiling: it releases its OWN reservation (S2, fenced by its holder) and throws - the write never ran', async () => {
    const t = transport(['BUSY']);
    const work = jest.fn(async () => 'never');
    const started = Date.now();
    const done = runWithPostResponseSession(scope(t), () => withSessionWriteLease(work));
    const outcome = done.catch((error: unknown) => error);
    await jest.advanceTimersByTimeAsync(SESSION_WRITE_LEASE_POLICY.waitCeilingMs + 2_000);
    expect(await outcome).toBeInstanceOf(SessionWriteLeaseTimeoutError);
    expect(work).not.toHaveBeenCalled();
    const acquire = t.calls.find(call => call.name === 'server_acquire_session_semantic_write_lease_v1')!;
    const release = t.calls.at(-1)!;
    expect(release.name).toBe('server_release_session_semantic_lease_v1');
    expect(release.body).toEqual({ p_session_id: SESSION, p_holder: acquire.body.p_holder });
    expect(release.at - started).toBeGreaterThanOrEqual(SESSION_WRITE_LEASE_POLICY.waitCeilingMs);
    expect(release.at - started).toBeLessThan(SESSION_WRITE_LEASE_POLICY.waitCeilingMs + SESSION_WRITE_LEASE_POLICY.maxBackoffMs + 1);
  });

  it('an unknown or malformed outcome throws before the write', async () => {
    for (const rows of [[{ outcome: 'GRANTED' }], [], [{ outcome: 'ACQUIRED' }, { outcome: 'ACQUIRED' }], null]) {
      const work = jest.fn(async () => true);
      const rpc = jest.fn(async () => rows);
      await expect(runWithPostResponseSession({ userId: USER, sessionId: SESSION, transport: { rpc: rpc as never } }, () => withSessionWriteLease(work)))
        .rejects.toThrow('POST_RESPONSE_SESSION_WRITE_LEASE_UNKNOWN_OUTCOME');
      expect(work).not.toHaveBeenCalled();
    }
  });

  it('a transport failure of the acquire propagates (a genuine failure for the ledger policy) and nothing is written', async () => {
    const work = jest.fn(async () => true);
    const rpc = jest.fn(async () => { throw new Error('Server conversation authority is unavailable.'); });
    await expect(runWithPostResponseSession({ userId: USER, sessionId: SESSION, transport: { rpc: rpc as never } }, () => withSessionWriteLease(work))).rejects.toThrow('unavailable');
    expect(work).not.toHaveBeenCalled();
  });
});
