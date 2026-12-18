import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import type { ConsolidationStore } from './consolidation.repository';
import { ConsolidationWorker } from './consolidation.worker';
import { EPISODE_BOUNDARY_OFFER_POLICY, offerClosedEpisodes, offerEndedEpisodes } from './episode-boundary-offer';

// D-4: an ended episode is offered by the product, once, with no further message. Every id here is synthetic.

const USER = '11111111-1111-4111-8111-111111111111';
const OTHER = '11111111-1111-4111-8111-222222222222';
const S1 = '22222222-2222-4222-8222-222222222221';
const S2 = '22222222-2222-4222-8222-222222222222';
const T = (n: number) => `33333333-3333-4333-8333-33333333333${n}`;

type Handler = (body: Record<string, unknown>) => unknown;
function fakeRpc(handlers: Record<string, Handler>) {
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  return {
    calls,
    named: (name: string) => calls.filter((call) => call.name === name).map((call) => call.body),
    async rpc<R>(name: string, body: Record<string, unknown>): Promise<R> {
      calls.push({ name, body });
      const handler = handlers[name];
      if (handler === undefined) throw new Error(`unexpected ${name}`);
      return handler(body) as R;
    },
  };
}
const episode = (first: number, last: number, over: Record<string, unknown> = {}) => ({ first_turn_id: T(first), last_turn_id: T(last), is_open: false, user_turn_count: 1, ...over });

describe('offerClosedEpisodes', () => {
  it('offers each closed episode that holds a message of the person, as EPISODE / EPISODE_BOUNDARY with its bounds; nothing else', async () => {
    const rpc = fakeRpc({
      server_read_conversation_episodes_v1: () => [
        episode(1, 2),
        episode(3, 4, { user_turn_count: 0 }),
        episode(5, 6, { is_open: true }),
        { first_turn_id: null, last_turn_id: null, is_open: false, user_turn_count: 0 },
      ],
      server_enqueue_consolidation_v1: () => [{ outcome: 'ENQUEUED' }],
    });
    await expect(offerClosedEpisodes(rpc, USER, S1)).resolves.toBe(1);
    expect(rpc.named('server_read_conversation_episodes_v1')).toEqual([{ p_user_id: USER, p_session_id: S1 }]);
    expect(rpc.named('server_enqueue_consolidation_v1')).toEqual([
      { p_user_id: USER, p_work: { scopeKind: 'EPISODE', scopeId: T(1), sessionId: S1, trigger: 'EPISODE_BOUNDARY', signals: [], firstTurnId: T(1), lastTurnId: T(2) } },
    ]);
  });

  it('an enqueue that fails costs only itself; an empty or unreadable answer offers nothing', async () => {
    let n = 0;
    const rpc = fakeRpc({
      server_read_conversation_episodes_v1: () => [episode(1, 2), episode(3, 4)],
      server_enqueue_consolidation_v1: () => { n += 1; if (n === 1) throw new Error('down'); return []; },
    });
    await expect(offerClosedEpisodes(rpc, USER, S1)).resolves.toBe(1);
    expect(rpc.named('server_enqueue_consolidation_v1')).toHaveLength(2);
    await expect(offerClosedEpisodes(fakeRpc({ server_read_conversation_episodes_v1: () => null }), USER, S1)).resolves.toBe(0);
  });
});

describe('offerEndedEpisodes', () => {
  it('asks the database which conversations have an unoffered tail (the silence floor and the bound only) and takes each through the reader and the enqueue', async () => {
    const rpc = fakeRpc({
      server_consolidation_ended_conversations_v1: () => [{ user_id: USER, session_id: S1 }, { user_id: OTHER, session_id: S2 }, { user_id: 7, session_id: null }],
      server_read_conversation_episodes_v1: (body) => (body.p_session_id === S1 ? [episode(1, 2)] : [episode(3, 4, { is_open: true })]),
      server_enqueue_consolidation_v1: () => [{ outcome: 'ENQUEUED' }],
    });
    await expect(offerEndedEpisodes(rpc)).resolves.toBe(1);
    expect(rpc.named('server_consolidation_ended_conversations_v1')).toEqual([
      { p_quiet_ms: EPISODE_BOUNDARY_OFFER_POLICY.quietFloorMs, p_limit: EPISODE_BOUNDARY_OFFER_POLICY.limit }]);
    expect(EPISODE_BOUNDARY_OFFER_POLICY.quietFloorMs).toBe(60_000); // the silence's lower bound (0240), never the boundary
    // each conversation is read for ITS person; the open tail is left for a later ask
    expect(rpc.named('server_read_conversation_episodes_v1')).toEqual([{ p_user_id: USER, p_session_id: S1 }, { p_user_id: OTHER, p_session_id: S2 }]);
    expect(rpc.named('server_enqueue_consolidation_v1').map((body) => body.p_user_id)).toEqual([USER]);
  });

  it('never throws: an unavailable database, or one conversation that cannot be read, offers the rest or nothing', async () => {
    await expect(offerEndedEpisodes(fakeRpc({ server_consolidation_ended_conversations_v1: () => { throw new Error('down'); } }))).resolves.toBe(0);
    const rpc = fakeRpc({
      server_consolidation_ended_conversations_v1: () => [{ user_id: USER, session_id: S1 }, { user_id: USER, session_id: S2 }],
      server_read_conversation_episodes_v1: (body) => { if (body.p_session_id === S1) throw new Error('down'); return [episode(3, 4)]; },
      server_enqueue_consolidation_v1: () => [],
    });
    await expect(offerEndedEpisodes(rpc)).resolves.toBe(1);
  });

  it('nothing answered (everyone LEGACY today): one read, no reader, no enqueue', async () => {
    const rpc = fakeRpc({ server_consolidation_ended_conversations_v1: () => [] });
    await expect(offerEndedEpisodes(rpc)).resolves.toBe(0);
    expect(rpc.calls.map((call) => call.name)).toEqual(['server_consolidation_ended_conversations_v1']);
  });
});

describe('ConsolidationWorker: the scan offers ended episodes (D-4)', () => {
  function worker(offer?: jest.Mock) {
    const order: string[] = [];
    const claim = jest.fn(async () => { order.push('claim'); return null; });
    const instance = new ConsolidationWorker({
      store: { claim } as unknown as ConsolidationStore,
      gate: { begin: jest.fn() },
      permits: { acquire: jest.fn() } as unknown as BackgroundPermitGate,
      createBinding: jest.fn(),
      ...(offer ? { offerEndedEpisodes: async () => { order.push('offer'); return offer(); } } : {}),
    });
    return { instance, claim, order };
  }
  afterEach(() => { jest.restoreAllMocks(); });

  it('offers before it claims, at most once per interval, from the same scan (no timer of its own)', async () => {
    let now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const offer = jest.fn().mockResolvedValue(1);
    const w = worker(offer);
    await w.instance.drain();
    expect(w.order).toEqual(['offer', 'claim']);
    now += EPISODE_BOUNDARY_OFFER_POLICY.intervalMs - 1;
    await w.instance.drain();
    expect(offer).toHaveBeenCalledTimes(1);
    now += 1;
    await w.instance.drain();
    expect(offer).toHaveBeenCalledTimes(2);
    expect(w.claim).toHaveBeenCalledTimes(3);
  });

  it('an offer that fails never stops the scan; without the dependency nothing is offered; nothing after stop', async () => {
    const failing = worker(jest.fn().mockRejectedValue(new Error('down')));
    await expect(failing.instance.drain()).resolves.toBeUndefined();
    expect(failing.order).toEqual(['offer', 'claim']);
    const none = worker();
    await none.instance.drain();
    expect(none.order).toEqual(['claim']);
    const offer = jest.fn().mockResolvedValue(0);
    const stopped = worker(offer);
    await stopped.instance.stop();
    await stopped.instance.drain();
    expect(offer).not.toHaveBeenCalled();
  });
});
