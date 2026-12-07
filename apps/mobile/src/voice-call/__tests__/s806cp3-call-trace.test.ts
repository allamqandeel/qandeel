/**
 * RECOVERY-01 Task 9.1 (R-7) — the iOS Targeted Gate's call trace (validation only): each change of the session's
 * CallOwner reaches the loopback proof server in order, as closed enumerations, and nothing of the call waits on it.
 */
import type { CallOwner, CallOwnerState, CallStage } from '../../call';
import type { LiveCallNotice } from '../live-call-copy';
import { PROOF_CALL_COMMANDS_BASE } from '../__validation__/s806cp3-call-commands';
import { followProofCallTrace, traceOf } from '../__validation__/s806cp3-call-trace';

function owner(initial: CallStage = 'IDLE') {
  let state = { stage: initial, notice: null, record: null } as unknown as CallOwnerState;
  const listeners = new Set<() => void>();
  const value = {
    getState: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); },
  } as unknown as CallOwner;
  const set = (stage: CallStage, notice: LiveCallNotice | null = null, stopped: boolean | null = null) => {
    state = { ...state, stage, notice, record: stopped === null ? null : { callId: 'c', lengthMs: 1, stopped } } as CallOwnerState;
    for (const listener of [...listeners]) listener();
  };
  return { value, set, listeners };
}

const flush = async () => { for (let i = 0; i < 50; i += 1) await Promise.resolve(); };
const query = (url: string) => Object.fromEntries(new URL(url).searchParams.entries());

describe('the proof call trace', () => {
  it('traces only what the app decided: the stage, the notice, an unchosen end', () => {
    expect(traceOf({ stage: 'ACTIVE', notice: null, record: null } as unknown as CallOwnerState)).toEqual({ stage: 'ACTIVE', notice: 'NONE', stopped: 'NO' });
    expect(traceOf({ stage: 'IDLE', notice: 'STOPPED', record: { stopped: true } } as unknown as CallOwnerState)).toEqual({ stage: 'IDLE', notice: 'STOPPED', stopped: 'YES' });
  });

  it('posts each change of the owner, in order and once, to the loopback proof server; a repeated state is not posted', async () => {
    jest.useFakeTimers();
    const o = owner();
    let current: CallOwner | null = null;
    const posted: string[] = [];
    const fetch = jest.fn(async (url: string, init: { method: string }) => { expect(init.method).toBe('POST'); posted.push(url); });
    const stop = followProofCallTrace({ owner: () => current, fetch, now: () => 42, ownerCheckMs: 500 });
    expect(fetch).not.toHaveBeenCalled();
    current = o.value;
    jest.advanceTimersByTime(500);
    await flush();
    o.set('PREPARING');
    o.set('CONNECTING');
    o.set('CONNECTING');
    o.set('RECONNECTING');
    o.set('ACTIVE');
    o.set('IDLE', 'STOPPED', true);
    await flush();
    expect(posted.every((url) => url.startsWith(`${PROOF_CALL_COMMANDS_BASE}/proof/call/trace?`))).toBe(true);
    expect(posted.map(query)).toEqual([
      { seq: '1', stage: 'IDLE', notice: 'NONE', stopped: 'NO', at: '42' },
      { seq: '2', stage: 'PREPARING', notice: 'NONE', stopped: 'NO', at: '42' },
      { seq: '3', stage: 'CONNECTING', notice: 'NONE', stopped: 'NO', at: '42' },
      { seq: '4', stage: 'RECONNECTING', notice: 'NONE', stopped: 'NO', at: '42' },
      { seq: '5', stage: 'ACTIVE', notice: 'NONE', stopped: 'NO', at: '42' },
      { seq: '6', stage: 'IDLE', notice: 'STOPPED', stopped: 'YES', at: '42' },
    ]);
    stop();
    expect(o.listeners.size).toBe(0);
    o.set('PREPARING');
    await flush();
    expect(posted).toHaveLength(6);
    jest.useRealTimers();
  });

  it('a failed request is dropped: the trace goes on and nothing throws into the call', async () => {
    const o = owner('CONNECTING');
    const posted: string[] = [];
    const fetch = jest.fn(async (url: string) => { posted.push(url); if (posted.length === 1) throw new Error('proof server down'); });
    const stop = followProofCallTrace({ owner: () => o.value, fetch, ownerCheckMs: 60_000 });
    await flush();
    expect(() => o.set('ACTIVE')).not.toThrow();
    await flush();
    expect(posted.map((url) => query(url).stage)).toEqual(['CONNECTING', 'ACTIVE']);
    stop();
  });
});
