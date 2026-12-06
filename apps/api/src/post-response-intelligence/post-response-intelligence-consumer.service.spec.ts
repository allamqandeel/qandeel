import type { PostResponseIntelligenceDispatcherService } from './post-response-intelligence-dispatcher.service';
import {
  POST_RESPONSE_FRONTIER_WAIT_CEILING_MS_DEFAULT, POST_RESPONSE_HEARTBEAT_MS, POST_RESPONSE_READINESS_POLICY, POST_RESPONSE_RETRY_POLICY, PostResponseIntelligenceConsumerService,
  postResponseConcurrency, postResponseFrontierWaitCeilingMs, postResponseHoldLimit, postResponseUserHoldLimit,
} from './post-response-intelligence-consumer.service';
import { UnavailableFrontierRecovery, type FrontierRecoveryPort, type PostResponseReadiness, type PostResponseRedisConsumer, type RedisRuntimeEventEntry } from './post-response-intelligence.types';
import type { PostResponseBackgroundGate } from '../live-analysis/post-response-background-gate';

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const SESSION = '33333333-3333-4333-8333-333333333333';
const user = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const turn = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const envelope = (u: number, t: number) => JSON.stringify({ event_type: 'ConversationTurnCompleted', subject_user_id: user(u), subject_session_id: SESSION, subject_turn_id: turn(t) });
const turnOf = (raw: string): string => { try { return (JSON.parse(raw) as { subject_turn_id: string }).subject_turn_id; } catch { return raw; } };
const READY: PostResponseReadiness = { frontier: 'ESTABLISHED', pendingPredecessorTurnId: null };
const PENDING: PostResponseReadiness = { frontier: 'PENDING', pendingPredecessorTurnId: null };
const NOT_ESTABLISHED: PostResponseReadiness = { frontier: 'NOT_ESTABLISHED', pendingPredecessorTurnId: null };
const NEVER: PostResponseReadiness = { frontier: 'NEVER', pendingPredecessorTurnId: null };

/** One stream, one group, THIS consumer's pending entries (owner-fenced touch / ack), XAUTOCLAIM after 30 s idle. */
class FakeRedis {
  readonly enabled = true;
  protected open = false;
  private readonly entries: RedisRuntimeEventEntry[] = [];
  private next = 0;
  readonly pel = new Map<string, number>();
  readonly acked: string[] = [];
  readonly maxIdle = new Map<string, number>();
  private readonly waiters = new Set<() => void>();
  private readonly closers = new Set<() => void>();
  publish(id: string, raw: string): void { this.entries.push({ id, envelope: raw }); for (const wake of [...this.waiters]) wake(); }
  private take(count: number): RedisRuntimeEventEntry[] {
    const batch = this.entries.slice(this.next, this.next + count); this.next += batch.length;
    for (const entry of batch) this.pel.set(entry.id, Date.now());
    return batch;
  }
  protected idle(id: string): void { const at = this.pel.get(id); if (at !== undefined) this.maxIdle.set(id, Math.max(this.maxIdle.get(id) ?? 0, Date.now() - at)); }
  /** Another consumer now owns it. */
  steal(id: string): void { this.pel.delete(id); }
  readonly connect = jest.fn(async () => { this.open = true; });
  readonly read = jest.fn(async (count = 10) => {
    if (!this.open) throw new Error('REDIS_UNAVAILABLE');
    const ready = this.take(count); if (ready.length > 0) return ready;
    await new Promise<void>((resolve, reject) => {
      const done = () => { clearTimeout(timer); this.waiters.delete(done); this.closers.delete(close); resolve(); };
      const close = () => { clearTimeout(timer); this.waiters.delete(done); this.closers.delete(close); reject(new Error('connection closed')); };
      const timer = setTimeout(done, 1_000);
      this.waiters.add(done); this.closers.add(close);
    });
    return this.take(count);
  });
  readonly reclaim = jest.fn(async () => {
    if (!this.open) throw new Error('REDIS_UNAVAILABLE');
    for (const [id, at] of this.pel) if (Date.now() - at >= 30_000) { this.idle(id); this.pel.set(id, Date.now()); return [this.entries.find(entry => entry.id === id)!]; }
    return [];
  });
  readonly touch = jest.fn(async (id: string) => { if (!this.open) throw new Error('REDIS_UNAVAILABLE'); if (!this.pel.has(id)) return false; this.idle(id); this.pel.set(id, Date.now()); return true; });
  readonly ack = jest.fn(async (id: string) => { if (!this.open) throw new Error('REDIS_UNAVAILABLE'); if (!this.pel.has(id)) return false; this.idle(id); this.pel.delete(id); this.acked.push(id); return true; });
  readonly close = jest.fn(async () => { this.open = false; for (const close of [...this.closers]) close(); });
}

/** CTKL-01 AEA measurement defects: the same fake with the optional adapter methods (one fenced touch for many ids, lane-done pub/sub). */
class PubSubRedis extends FakeRedis {
  private laneDoneHandler: ((userId: string) => void) | undefined;
  readonly published: string[] = [];
  readonly setLaneDoneHandler = jest.fn((handler: ((userId: string) => void) | undefined) => { this.laneDoneHandler = handler; });
  readonly publishLaneDone = jest.fn(async (userId: string) => { if (!this.open) throw new Error('REDIS_UNAVAILABLE'); this.published.push(userId); });
  readonly touchMany = jest.fn(async (ids: readonly string[]) => {
    if (!this.open) throw new Error('REDIS_UNAVAILABLE');
    return ids.map(id => { if (!this.pel.has(id)) return false; this.idle(id); this.pel.set(id, Date.now()); return true; });
  });
  /** Another instance acknowledged a terminal dispatch of this user. */
  laneDone(userId: string): void { this.laneDoneHandler?.(userId); }
}

interface Harness {
  redis: FakeRedis;
  service: PostResponseIntelligenceConsumerService;
  dispatch: jest.Mock<Promise<boolean>, [string, unknown?]>;
  readiness: jest.Mock<Promise<PostResponseReadiness>, [string, string, string]>;
  gate: { enter: jest.Mock };
  telemetry: { recordPostResponseDispatch: jest.Mock; recordPostResponseReadinessWait: jest.Mock };
  /** turn ids in the order their dispatch started, and the running count per user / overall. */
  started: string[];
  maxRunning: number;
  maxRunningPerUser: number;
  run(): Promise<void>;
  stop(): Promise<void>;
}

function harness(options: { concurrency?: number; holdLimit?: number; userHoldLimit?: number; redis?: FakeRedis; withGate?: boolean; dispatch?: (raw: string) => Promise<boolean>; recovery?: FrontierRecoveryPort } = {}): Harness {
  if (options.concurrency !== undefined) process.env.POST_RESPONSE_CONCURRENCY = String(options.concurrency);
  if (options.holdLimit !== undefined) process.env.POST_RESPONSE_HOLD_LIMIT = String(options.holdLimit);
  if (options.userHoldLimit !== undefined) process.env.POST_RESPONSE_USER_HOLD_LIMIT = String(options.userHoldLimit);
  const redis = options.redis ?? new FakeRedis();
  const running = new Map<string, number>();
  let runningAll = 0;
  const h = { redis, started: [] as string[], maxRunning: 0, maxRunningPerUser: 0 } as Partial<Harness> & { started: string[]; maxRunning: number; maxRunningPerUser: number };
  const inner = options.dispatch ?? (async () => true);
  h.dispatch = jest.fn(async (raw: string, _options?: unknown) => {
    let userId = raw; try { userId = (JSON.parse(raw) as { subject_user_id?: string }).subject_user_id ?? raw; } catch { /* unreadable */ }
    h.started.push(turnOf(raw));
    runningAll++; running.set(userId, (running.get(userId) ?? 0) + 1);
    h.maxRunning = Math.max(h.maxRunning, runningAll); h.maxRunningPerUser = Math.max(h.maxRunningPerUser, running.get(userId)!);
    try { return await inner(raw); } finally { runningAll--; running.set(userId, running.get(userId)! - 1); }
  });
  h.readiness = jest.fn(async (_userId: string, _sessionId: string, _turnId: string) => READY);
  h.gate = { enter: jest.fn(async () => ({ release: jest.fn(async () => undefined) })) };
  h.telemetry = { recordPostResponseDispatch: jest.fn(), recordPostResponseReadinessWait: jest.fn() };
  const service = new PostResponseIntelligenceConsumerService(redis as unknown as PostResponseRedisConsumer, { dispatch: h.dispatch } as unknown as PostResponseIntelligenceDispatcherService,
    h.telemetry as never, options.withGate === false ? undefined : h.gate as unknown as PostResponseBackgroundGate, { readiness: h.readiness! }, options.recovery);
  h.service = service;
  let task: Promise<void> | undefined;
  h.run = () => { task = (service as unknown as { run(): Promise<void> }).run(); return task; };
  h.stop = async () => { await service.onModuleDestroy(); await task; };
  return h as Harness;
}

/** A dispatch that answers when the test says so. */
function controlled(): { dispatch: (raw: string) => Promise<boolean>; finish(turnId: string, terminal?: boolean): void; pending(): string[] } {
  const open = new Map<string, (terminal: boolean) => void>();
  return {
    dispatch: (raw) => new Promise<boolean>(resolve => open.set(turnOf(raw), resolve)),
    finish: (turnId, terminal = true) => { const resolve = open.get(turnId); open.delete(turnId); resolve?.(terminal); },
    pending: () => [...open.keys()],
  };
}

describe('PostResponseIntelligenceConsumerService', () => {
  beforeEach(() => { jest.useFakeTimers(); process.env.POST_RESPONSE_REDIS_RETRY_MS = '100'; jest.spyOn(Math, 'random').mockReturnValue(0.5); });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); delete process.env.POST_RESPONSE_REDIS_RETRY_MS; delete process.env.POST_RESPONSE_CONCURRENCY; delete process.env.POST_RESPONSE_FRONTIER_WAIT_CEILING_MS; delete process.env.POST_RESPONSE_HOLD_LIMIT; delete process.env.POST_RESPONSE_USER_HOLD_LIMIT; });

  describe('the Redis connection (unchanged behaviour)', () => {
    it('recovers from initial connect failure and later processes work', async () => {
      const h = harness();
      h.redis.connect.mockRejectedValueOnce(new Error('unavailable'));
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await flush();
      expect(h.redis.connect).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(100);
      expect(h.redis.connect).toHaveBeenCalledTimes(2);
      expect(h.started).toEqual([turn(1)]);
      expect(h.redis.acked).toEqual(['1-0']);
      await h.stop();
    });

    it('recovers from one reclaim failure and continues', async () => {
      const h = harness();
      h.redis.reclaim.mockRejectedValueOnce(new Error('transient'));
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await flush();
      await jest.advanceTimersByTimeAsync(100);
      expect(h.redis.connect).toHaveBeenCalledTimes(2);
      expect(h.redis.acked).toEqual(['1-0']);
      await h.stop();
    });

    it('uses one bounded timer instead of a busy reconnect loop, and closes cleanly on shutdown', async () => {
      const h = harness();
      h.redis.connect.mockRejectedValue(new Error('unavailable'));
      void h.run();
      await flush();
      await jest.advanceTimersByTimeAsync(99);
      expect(h.redis.connect).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(h.redis.connect).toHaveBeenCalledTimes(2);
      await h.stop();
      expect(h.redis.close).toHaveBeenCalled();
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  describe('CTKL-01 AEA S1 - bounded, fair concurrency across users', () => {
    it('POST_RESPONSE_CONCURRENCY: default 4, bounded 1..16', () => {
      expect(postResponseConcurrency(undefined)).toBe(4);
      expect(postResponseConcurrency('')).toBe(4);
      expect(postResponseConcurrency('not a number')).toBe(4);
      expect(postResponseConcurrency('0')).toBe(1);
      expect(postResponseConcurrency('7.9')).toBe(7);
      expect(postResponseConcurrency('99')).toBe(16);
    });

    it('POST_RESPONSE_HOLD_LIMIT: default 64, bounded 8..256; POST_RESPONSE_USER_HOLD_LIMIT: default 4, bounded 1..32', () => {
      expect([undefined, '', 'not a number', '3', '100.7', '999'].map(value => postResponseHoldLimit(value))).toEqual([64, 64, 64, 8, 100, 256]);
      expect([undefined, '', 'not a number', '0', '5.5', '99'].map(value => postResponseUserHoldLimit(value))).toEqual([4, 4, 4, 1, 5, 32]);
    });

    it('runs at most POST_RESPONSE_CONCURRENCY dispatches at once and holds at most POST_RESPONSE_HOLD_LIMIT entries (no longer 2 x concurrency)', async () => {
      const c = controlled();
      const h = harness({ concurrency: 2, holdLimit: 8, dispatch: c.dispatch });
      for (let n = 1; n <= 12; n++) h.redis.publish(`${n}-0`, envelope(n, n));
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(c.pending()).toHaveLength(2);
      expect(h.redis.pel.size).toBe(8); // read only what it can hold: the hold limit
      expect(Math.max(...h.redis.read.mock.calls.map(call => call[0] as number))).toBeLessThanOrEqual(8);
      for (let round = 0; round < 12; round++) { for (const id of c.pending()) c.finish(id); await jest.advanceTimersByTimeAsync(10); }
      expect(h.redis.acked).toHaveLength(12);
      expect(h.maxRunning).toBe(2);
      await h.stop();
    });

    it('runs at most one dispatch per user, in stream order', async () => {
      const c = controlled();
      const h = harness({ concurrency: 4, dispatch: c.dispatch });
      for (let n = 1; n <= 3; n++) h.redis.publish(`${n}-0`, envelope(1, n));
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(c.pending()).toEqual([turn(1)]);
      c.finish(turn(1)); await jest.advanceTimersByTimeAsync(10);
      c.finish(turn(2)); await jest.advanceTimersByTimeAsync(10);
      c.finish(turn(3)); await jest.advanceTimersByTimeAsync(10);
      expect(h.started).toEqual([turn(1), turn(2), turn(3)]);
      expect(h.maxRunningPerUser).toBe(1);
      await h.stop();
    });

    it('serves users round-robin among ready lanes: a waiting user is served before another turn of the user just served', async () => {
      const c = controlled();
      const h = harness({ concurrency: 2, dispatch: c.dispatch });
      h.redis.publish('1-0', envelope(9, 90)); // user 9 occupies one slot throughout
      h.redis.publish('2-0', envelope(1, 1));
      h.redis.publish('3-0', envelope(1, 2));
      h.redis.publish('4-0', envelope(2, 3));
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(c.pending()).toEqual([turn(90), turn(1)]);
      c.finish(turn(1)); await jest.advanceTimersByTimeAsync(10);
      c.finish(turn(3)); await jest.advanceTimersByTimeAsync(10);
      c.finish(turn(2)); c.finish(turn(90)); await jest.advanceTimersByTimeAsync(10);
      expect(h.started).toEqual([turn(90), turn(1), turn(3), turn(2)]);
      await h.stop();
    });
  });

  describe('CTKL-01 AEA S3 + M3 - readiness before acquire', () => {
    it('a frontier wait acquires nothing and consumes no attempt: no permit, no dispatch until the frontier is established (500 ms, doubling)', async () => {
      const h = harness();
      const checkedAt: number[] = [];
      let answers = 0;
      h.readiness.mockImplementation(async () => { checkedAt.push(Date.now()); return ++answers <= 3 ? { frontier: 'NOT_ESTABLISHED', pendingPredecessorTurnId: null } : READY; });
      const t0 = Date.now();
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(1_000);
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(h.gate.enter).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(3_000);
      expect(checkedAt.map(at => at - t0)).toEqual([0, 500, 1_500, 3_500]);
      expect(h.gate.enter).toHaveBeenCalledTimes(1);
      expect(h.dispatch).toHaveBeenCalledTimes(1);
      expect(h.redis.acked).toEqual(['1-0']);
      expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', 'not_ready');
      expect(h.dispatch.mock.calls[0]).toEqual([envelope(1, 1)]); // no frontier final
      expect(h.telemetry.recordPostResponseReadinessWait.mock.calls).toEqual([['not_established', 'ready', 3_500]]);
      // T6-B4: the wait was counted ONCE when it started (by reason, no id): started minus the histogram's count = waiting now.
      expect(h.telemetry.recordPostResponseDispatch.mock.calls.filter(([op, outcome]: [string, string]) => op === 'event' && outcome.startsWith('wait_started_'))).toEqual([['event', 'wait_started_not_established']]);
      await h.stop();
    });

    it('the readiness backoff is bounded at 8 s; a NEVER frontier dispatches at once with the frontier final FRONTIER_NEVER', async () => {
      const h = harness();
      const checkedAt: number[] = [];
      h.readiness.mockImplementation(async (_u, _s, t) => { checkedAt.push(Date.now()); return t === turn(2) ? { frontier: 'NEVER', pendingPredecessorTurnId: null } : { frontier: 'NOT_ESTABLISHED', pendingPredecessorTurnId: null }; });
      h.redis.publish('1-0', envelope(1, 1));
      h.redis.publish('2-0', envelope(2, 2));
      void h.run();
      await jest.advanceTimersByTimeAsync(60_000);
      expect(h.started).toEqual([turn(2)]);
      expect(h.dispatch.mock.calls[0]).toEqual([envelope(2, 2), { frontierFinal: 'FRONTIER_NEVER' }]);
      const gaps = checkedAt.slice(1).map((at, i) => at - checkedAt[i]).filter(gap => gap > 0);
      expect(Math.max(...gaps)).toBe(POST_RESPONSE_READINESS_POLICY.maxBackoffMs);
      h.readiness.mockResolvedValue(READY);
      await jest.advanceTimersByTimeAsync(8_000);
      await h.stop();
    });

    it('POST_RESPONSE_FRONTIER_WAIT_CEILING_MS (when the frontier recovery is asked): default 150 000 (today\'s give-up point: 5 deliveries x the 30 s reclaim), a positive integer otherwise', () => {
      expect(POST_RESPONSE_FRONTIER_WAIT_CEILING_MS_DEFAULT).toBe(5 * 30_000);
      expect(postResponseFrontierWaitCeilingMs(undefined)).toBe(150_000);
      expect(postResponseFrontierWaitCeilingMs('')).toBe(150_000);
      expect(postResponseFrontierWaitCeilingMs('20000')).toBe(20_000);
      expect(postResponseFrontierWaitCeilingMs('2500.9')).toBe(2_500);
      for (const bad of ['0', '-5', 'soon', 'Infinity']) expect(postResponseFrontierWaitCeilingMs(bad)).toBe(150_000);
    });

    it('NOT_ESTABLISHED never ends at the ceiling: the frontier recovery is asked once per crossing and the entry keeps waiting (no permit, no dispatch, no attempt)', async () => {
      const recover = jest.fn(async () => 'UNAVAILABLE' as const);
      const h = harness({ recovery: { recover } });
      const checkedAt: number[] = [];
      let established = false;
      h.readiness.mockImplementation(async () => { checkedAt.push(Date.now()); return established ? READY : NOT_ESTABLISHED; });
      const t0 = Date.now();
      const recoveredAt: number[] = [];
      recover.mockImplementation(async () => { recoveredAt.push(Date.now() - t0); return 'UNAVAILABLE' as const; });
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(149_000);
      expect(recover).not.toHaveBeenCalled();
      // Checks at 0, 0.5, 1.5, 3.5, 7.5 s, then every 8 s: 151.5 s is the first at the ceiling; the next crossing is one
      // ceiling after it, at the first check >= 301.5 s (303.5 s).
      await jest.advanceTimersByTimeAsync(160_000);
      expect(recoveredAt).toEqual([151_500, 303_500]);
      expect(recover).toHaveBeenCalledWith({ userId: user(1), sessionId: SESSION, turnId: turn(1) });
      expect(h.gate.enter).not.toHaveBeenCalled();
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(h.redis.acked).toEqual([]);
      expect(h.redis.maxIdle.get('1-0')).toBeLessThanOrEqual(POST_RESPONSE_HEARTBEAT_MS); // F-7: held and refreshed throughout
      expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', 'frontier_recovery_unavailable');
      expect(h.telemetry.recordPostResponseReadinessWait).not.toHaveBeenCalled(); // a crossing is a counter, not a sample
      established = true;
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_READINESS_POLICY.maxBackoffMs);
      expect(h.dispatch.mock.calls).toEqual([[envelope(1, 1)]]); // runs normally: no frontier final, nothing SKIPPED
      // Exactly one sample for the one wait, at its end.
      expect(h.telemetry.recordPostResponseReadinessWait.mock.calls).toEqual([['not_established', 'ready', checkedAt.at(-1)! - t0]]);
      await h.stop();
    });

    it('the ceiling is configurable (POST_RESPONSE_FRONTIER_WAIT_CEILING_MS); every recovery outcome keeps the wait, and a failing recovery counts as UNAVAILABLE', async () => {
      process.env.POST_RESPONSE_FRONTIER_WAIT_CEILING_MS = '10000';
      const outcomes = ['RECOVERY_SCHEDULED', 'NOTHING_TO_RECOVER', 'THROW'];
      const recover = jest.fn(async () => { const next = outcomes.shift(); if (next === 'THROW' || next === undefined) throw new Error('down'); return next as 'RECOVERY_SCHEDULED' | 'NOTHING_TO_RECOVER'; });
      const h = harness({ recovery: { recover } });
      h.readiness.mockResolvedValue(NOT_ESTABLISHED);
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(15_000);
      expect(recover).not.toHaveBeenCalled();
      // Checks at 0, 0.5, 1.5, 3.5, 7.5, 15.5 s, then every 8 s; each crossing restarts the ceiling: 15.5, 31.5, 47.5, 63.5 s.
      await jest.advanceTimersByTimeAsync(31_000);
      expect(recover).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(20_000);
      expect(recover).toHaveBeenCalledTimes(4);
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(h.gate.enter).not.toHaveBeenCalled();
      for (const label of ['frontier_recovery_scheduled', 'frontier_recovery_nothing', 'frontier_recovery_unavailable']) expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', label);
      await h.stop();
    });

    it('the shipped default recovery answers UNAVAILABLE and the wait continues', async () => {
      await expect(new UnavailableFrontierRecovery().recover()).resolves.toBe('UNAVAILABLE');
      process.env.POST_RESPONSE_FRONTIER_WAIT_CEILING_MS = '1000';
      const h = harness(); // no recovery injected: the default
      h.readiness.mockResolvedValue(NOT_ESTABLISHED);
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(60_000);
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', 'frontier_recovery_unavailable');
      expect(h.telemetry.recordPostResponseDispatch).not.toHaveBeenCalledWith('event', 'frontier_recovery_scheduled');
      await h.stop();
    });

    it('PENDING (a live call-analysis item exists) waits with NO ceiling, never asks the recovery and consumes no attempt; once ESTABLISHED it runs normally', async () => {
      const recover = jest.fn(async () => 'RECOVERY_SCHEDULED' as const);
      const h = harness({ recovery: { recover } });
      let pending = true;
      h.readiness.mockImplementation(async () => pending ? PENDING : READY);
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(3 * POST_RESPONSE_FRONTIER_WAIT_CEILING_MS_DEFAULT); // 450 s, three times the ceiling
      expect(h.gate.enter).not.toHaveBeenCalled();
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(h.redis.acked).toEqual([]);
      expect(h.redis.maxIdle.get('1-0')).toBeLessThanOrEqual(POST_RESPONSE_HEARTBEAT_MS); // F-7: kept, never reclaimable
      expect(h.telemetry.recordPostResponseReadinessWait).not.toHaveBeenCalled();
      expect(recover).not.toHaveBeenCalled();
      pending = false;
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_READINESS_POLICY.maxBackoffMs);
      expect(h.dispatch.mock.calls).toEqual([[envelope(1, 1)]]); // no frontier final
      expect(h.gate.enter).toHaveBeenCalledTimes(1);
      const [[reason, outcome, waited]] = h.telemetry.recordPostResponseReadinessWait.mock.calls;
      expect([reason, outcome]).toEqual(['pending', 'ready']);
      expect(waited).toBeGreaterThan(3 * POST_RESPONSE_FRONTIER_WAIT_CEILING_MS_DEFAULT);
      await h.stop();
    });

    it('PENDING resolving to NEVER dispatches with FRONTIER_NEVER (the call item was abandoned for integrity)', async () => {
      const h = harness();
      let answer = PENDING;
      h.readiness.mockImplementation(async () => answer);
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(20_000);
      expect(h.dispatch).not.toHaveBeenCalled();
      answer = NEVER;
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_READINESS_POLICY.maxBackoffMs);
      expect(h.dispatch.mock.calls).toEqual([[envelope(1, 1), { frontierFinal: 'FRONTIER_NEVER' }]]);
      expect(h.telemetry.recordPostResponseReadinessWait.mock.calls.map(call => call.slice(0, 2))).toEqual([['pending', 'never']]);
      await h.stop();
    });

    it('NEVER at the first check dispatches at once with FRONTIER_NEVER and records no wait', async () => {
      const h = harness();
      h.readiness.mockResolvedValue(NEVER);
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(h.dispatch.mock.calls).toEqual([[envelope(1, 1), { frontierFinal: 'FRONTIER_NEVER' }]]);
      expect(h.telemetry.recordPostResponseReadinessWait).not.toHaveBeenCalled();
      await h.stop();
    });

    it('a pending predecessor holds even a NEVER entry, with no ceiling and no recovery for the predecessor wait', async () => {
      process.env.POST_RESPONSE_FRONTIER_WAIT_CEILING_MS = '1000';
      const recover = jest.fn(async () => 'RECOVERY_SCHEDULED' as const);
      const h = harness({ recovery: { recover } });
      let predecessorDone = false;
      h.readiness.mockImplementation(async () => predecessorDone ? NEVER : { frontier: 'NEVER', pendingPredecessorTurnId: turn(1) });
      h.redis.publish('2-0', envelope(1, 2));
      void h.run();
      await jest.advanceTimersByTimeAsync(400_000);
      expect(h.dispatch).not.toHaveBeenCalled();
      predecessorDone = true;
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_READINESS_POLICY.maxBackoffMs);
      expect(h.dispatch.mock.calls).toEqual([[envelope(1, 2), { frontierFinal: 'FRONTIER_NEVER' }]]);
      expect(h.telemetry.recordPostResponseReadinessWait.mock.calls.map(call => call.slice(0, 2))).toEqual([['predecessor', 'never']]);
      expect(recover).not.toHaveBeenCalled();
      await h.stop();
    });

    it('a dispatch that stays non-terminal after the frontier final is retried with the flag recomputed from a fresh readiness answer', async () => {
      let calls = 0;
      const h = harness({ dispatch: async () => ++calls >= 2 });
      let answer = NEVER;
      h.readiness.mockImplementation(async () => answer);
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(h.dispatch.mock.calls).toEqual([[envelope(1, 1), { frontierFinal: 'FRONTIER_NEVER' }]]);
      answer = READY; // e.g. the dispatch was non-terminal for another reason: the retry asks again and carries no flag
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_RETRY_POLICY.firstBackoffMs);
      expect(h.dispatch.mock.calls[1]).toEqual([envelope(1, 1)]);
      expect(h.redis.acked).toEqual(['1-0']);
      await h.stop();
    });

    describe('the NOT_ESTABLISHED ceiling counts NOT_ESTABLISHED time only (coordinator decision Q4)', () => {
      /** Readiness by elapsed time: [untilMs, answer] segments; the recovery calls' times, relative to the start. */
      function timeline(segments: ReadonlyArray<readonly [number, PostResponseReadiness]>) {
        process.env.POST_RESPONSE_FRONTIER_WAIT_CEILING_MS = '10000';
        const recoveredAt: number[] = [];
        const answers: Array<{ at: number; frontier: string; predecessor: boolean }> = [];
        const t0 = Date.now();
        const recover = jest.fn(async () => { recoveredAt.push(Date.now() - t0); return 'UNAVAILABLE' as const; });
        const h = harness({ recovery: { recover } });
        h.readiness.mockImplementation(async () => {
          const at = Date.now() - t0;
          const answer = segments.find(([until]) => at < until)?.[1] ?? READY;
          answers.push({ at, frontier: answer.frontier, predecessor: answer.pendingPredecessorTurnId !== null });
          return answer;
        });
        const firstAt = (from: number, frontier: string) => answers.find(a => a.at >= from && a.frontier === frontier && !a.predecessor)!.at;
        return { h, recover, recoveredAt, answers, firstAt };
      }
      const WAITING_ON_PREDECESSOR: PostResponseReadiness = { frontier: 'NOT_ESTABLISHED', pendingPredecessorTurnId: turn(9) };

      it('a long predecessor wait does not count: the ceiling runs from the first NOT_ESTABLISHED answer', async () => {
        const t = timeline([[200_000, WAITING_ON_PREDECESSOR], [Number.POSITIVE_INFINITY, NOT_ESTABLISHED]]);
        t.h.redis.publish('1-0', envelope(1, 1));
        void t.h.run();
        await jest.advanceTimersByTimeAsync(250_000);
        const firstNotEstablished = t.firstAt(200_000, 'NOT_ESTABLISHED');
        // Checks are 8 s apart by then: counted 0, 8, 16 s - the crossing is at the third NOT_ESTABLISHED answer.
        expect(t.recoveredAt[0] - firstNotEstablished).toBe(16_000);
        expect(t.h.dispatch).not.toHaveBeenCalled();
        await t.h.stop();
      });

      it('a PENDING answer resets it: after PENDING the count starts again from nothing', async () => {
        const t = timeline([[8_000, NOT_ESTABLISHED], [40_000, PENDING], [Number.POSITIVE_INFINITY, NOT_ESTABLISHED]]);
        t.h.redis.publish('1-0', envelope(1, 1));
        void t.h.run();
        await jest.advanceTimersByTimeAsync(80_000);
        const again = t.firstAt(40_000, 'NOT_ESTABLISHED');
        expect(t.recoveredAt.filter(at => at < again)).toEqual([]);
        // Without the reset the 7.5 s counted before PENDING would cross at the second answer (again + 8 s).
        expect(t.recoveredAt[0] - again).toBe(16_000);
        await t.h.stop();
      });

      it('a predecessor answer pauses it: the time before is kept, the predecessor wait itself is not counted', async () => {
        const t = timeline([[8_000, NOT_ESTABLISHED], [100_000, WAITING_ON_PREDECESSOR], [Number.POSITIVE_INFINITY, NOT_ESTABLISHED]]);
        t.h.redis.publish('1-0', envelope(1, 1));
        void t.h.run();
        await jest.advanceTimersByTimeAsync(140_000);
        const again = t.firstAt(100_000, 'NOT_ESTABLISHED');
        expect(t.recoveredAt.filter(at => at < again)).toEqual([]); // the ~92 s predecessor wait counted nothing
        // 7.5 s kept + 8 s after resuming = 15.5 s >= 10 s: the crossing is at the second answer after resuming.
        expect(t.recoveredAt[0] - again).toBe(8_000);
        await t.h.stop();
      });
    });

    it('waits for a pending predecessor of the same user, then runs - once', async () => {
      const h = harness();
      let predecessorDone = false;
      h.readiness.mockImplementation(async () => predecessorDone ? READY : { frontier: 'ESTABLISHED', pendingPredecessorTurnId: turn(1) });
      h.redis.publish('2-0', envelope(1, 2));
      void h.run();
      await jest.advanceTimersByTimeAsync(5_000);
      expect(h.dispatch).not.toHaveBeenCalled();
      predecessorDone = true;
      await jest.advanceTimersByTimeAsync(8_000);
      expect(h.started).toEqual([turn(2)]);
      expect(h.gate.enter).toHaveBeenCalledTimes(1);
      expect(h.telemetry.recordPostResponseReadinessWait.mock.calls.map(call => call.slice(0, 2))).toEqual([['predecessor', 'ready']]);
      await h.stop();
    });

    it('an out-of-order lane never deadlocks: a successor read first waits, its predecessor read later runs first', async () => {
      const h = harness();
      h.readiness.mockImplementation(async (_u, _s, t) => t === turn(2) && !h.redis.acked.includes('2-0') ? { frontier: 'ESTABLISHED', pendingPredecessorTurnId: turn(1) } : READY);
      h.redis.publish('1-0', envelope(1, 2)); // turn 2 published first
      h.redis.publish('2-0', envelope(1, 1)); // its predecessor, turn 1, behind it
      void h.run();
      await jest.advanceTimersByTimeAsync(2_000);
      expect(h.started).toEqual([turn(1), turn(2)]);
      expect(h.redis.acked).toEqual(['2-0', '1-0']);
      await h.stop();
    });

    it('re-checks the user\'s waiting entries at once when a local dispatch of that user finishes (not after the backoff)', async () => {
      const c = controlled();
      const h = harness({ dispatch: c.dispatch });
      const turn2CheckedAt: number[] = [];
      h.readiness.mockImplementation(async (_u, _s, t) => {
        if (t !== turn(2)) return READY;
        turn2CheckedAt.push(Date.now());
        return h.redis.acked.includes('2-0') ? READY : { frontier: 'ESTABLISHED', pendingPredecessorTurnId: turn(1) };
      });
      h.redis.publish('1-0', envelope(1, 2));
      void h.run();
      await jest.advanceTimersByTimeAsync(15_600); // turn 2 was checked at 0, 0.5, 1.5, 3.5, 7.5 and 15.5 s: its next check is due at 23.5 s
      h.redis.publish('2-0', envelope(1, 1)); // the predecessor arrives (its entry) and runs
      await jest.advanceTimersByTimeAsync(1_000); // read BLOCK 1 s at most
      expect(c.pending()).toEqual([turn(1)]);
      const before = turn2CheckedAt.length;
      await jest.advanceTimersByTimeAsync(1_000);
      c.finish(turn(1));
      await jest.advanceTimersByTimeAsync(10);
      expect(turn2CheckedAt.length).toBe(before + 1); // checked at once, well before its 8 s backoff would elapse
      expect(c.pending()).toEqual([turn(2)]);
      c.finish(turn(2)); await jest.advanceTimersByTimeAsync(10);
      await h.stop();
    });

    it('an envelope with no readable subject goes straight to the dispatcher (no readiness, no lane wait)', async () => {
      const h = harness();
      h.redis.publish('1-0', 'not json');
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(h.dispatch).toHaveBeenCalledWith('not json');
      expect(h.readiness).not.toHaveBeenCalled();
      expect(h.redis.acked).toEqual(['1-0']);
      await h.stop();
    });

    it('a permit not granted keeps the entry and retries it in-process (no 30 s reclaim, no attempt)', async () => {
      const h = harness();
      h.gate.enter.mockResolvedValueOnce(null);
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', 'deferred');
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_READINESS_POLICY.firstBackoffMs);
      expect(h.dispatch).toHaveBeenCalledTimes(1);
      expect(h.redis.acked).toEqual(['1-0']);
      expect(h.redis.maxIdle.get('1-0') ?? 0).toBeLessThan(30_000);
      await h.stop();
    });

    it('a non-terminal dispatch is retried in-process after a FIXED 30 s (today\'s reclaim cadence) and acknowledged once terminal', async () => {
      let calls = 0;
      const h = harness({ dispatch: async () => ++calls >= 3 });
      const at: number[] = [];
      h.dispatch.mockImplementation(async () => { at.push(Date.now()); return ++calls >= 3; });
      const t0 = Date.now();
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(70_000);
      expect(POST_RESPONSE_RETRY_POLICY).toEqual({ firstBackoffMs: 30_000, maxBackoffMs: 30_000 });
      // A genuine failure keeps today's recovery time: deliveries 30 s apart, the fifth (MAX_ATTEMPTS) at 120 s.
      expect(at.map(value => value - t0)).toEqual([0, 30_000, 60_000]);
      expect(h.redis.acked).toEqual(['1-0']);
      expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', 'retry');
      await h.stop();
    });

    it('deadlock safety over the per-user share of a FULL hold: a predecessor read late is kept, the successors it unblocks are let go (reclaimed later) and everything runs in order', async () => {
      const h = harness({ concurrency: 1, holdLimit: 8, userHoldLimit: 2 }); // a full hold of 8; one user's share 2
      // Nine turns of one user published newest first; the predecessor rule over un-acknowledged turns: turn n waits for every turn below it.
      const entryOf = new Map(Array.from({ length: 9 }, (_, i) => [turn(9 - i), `${i + 1}-0`] as const));
      h.readiness.mockImplementation(async (_u, _s, t) => {
        const n = Number(t.slice(-12));
        for (let k = 1; k < n; k++) if (!h.redis.acked.includes(entryOf.get(turn(k))!)) return { frontier: 'ESTABLISHED', pendingPredecessorTurnId: turn(k) };
        return READY;
      });
      for (let n = 9; n >= 1; n--) h.redis.publish(entryOf.get(turn(n))!, envelope(1, n));
      void h.run();
      await jest.advanceTimersByTimeAsync(240_000);
      expect(h.started).toEqual(Array.from({ length: 9 }, (_, i) => turn(i + 1))); // each once, in turn order
      expect([...h.redis.acked].sort()).toEqual([...entryOf.values()].sort());
      expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', 'user_hold_released');
      expect(h.redis.reclaim.mock.results.length).toBeGreaterThan(0);
      await h.stop();
    });

    it('B2: nothing is let go while the hold has room - one user with twenty waiting turns keeps them all (no 30 s reclaim on its path)', async () => {
      const h = harness({ concurrency: 1 }); // the shipped hold (64) and share (4)
      let waiting = true;
      h.readiness.mockImplementation(async () => waiting ? PENDING : READY);
      for (let t = 1; t <= 20; t++) h.redis.publish(`${t}-0`, envelope(1, t));
      void h.run();
      await jest.advanceTimersByTimeAsync(5_000);
      expect(h.telemetry.recordPostResponseDispatch).not.toHaveBeenCalledWith('event', 'user_hold_released');
      expect(h.telemetry.recordPostResponseDispatch).not.toHaveBeenCalledWith('event', 'released');
      waiting = false;
      await jest.advanceTimersByTimeAsync(20_000); // well inside the 30 s reclaim window
      expect(h.started).toEqual(Array.from({ length: 20 }, (_, i) => turn(i + 1)));
      expect(h.redis.acked).toEqual(Array.from({ length: 20 }, (_, i) => `${i + 1}-0`));
      await h.stop();
    });
  });

  describe('CTKL-01 AEA - liveness of a full hold (coordinator decision Q1)', () => {
    it('a full hold whose every lane head waits on a predecessor not held here progresses: one released per cycle, everything runs in per-user order', async () => {
      const h = harness({ concurrency: 1, holdLimit: 8 }); // holds at most 8
      const USERS = 8;
      const entryOf = new Map(Array.from({ length: USERS }, (_, i) => [turn((i + 1) * 10 + 1), `${USERS + i + 1}-0`] as const));
      const predecessorOf = new Map(Array.from({ length: USERS }, (_, i) => [turn((i + 1) * 10 + 2), turn((i + 1) * 10 + 1)] as const));
      h.readiness.mockImplementation(async (_u, _s, t) => {
        const predecessor = predecessorOf.get(t);
        return predecessor && !h.redis.acked.includes(entryOf.get(predecessor)!) ? { frontier: 'ESTABLISHED', pendingPredecessorTurnId: predecessor } : READY;
      });
      // Eight users, each one's successor published first: the hold fills with eight lane HEADS that all wait.
      for (let u = 1; u <= USERS; u++) h.redis.publish(`${u}-0`, envelope(u, u * 10 + 2));
      for (let u = 1; u <= USERS; u++) h.redis.publish(`${USERS + u}-0`, envelope(u, u * 10 + 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(5_000);
      expect(h.telemetry.recordPostResponseDispatch.mock.calls.filter(([op, outcome]) => op === 'event' && outcome === 'released')).toHaveLength(1);
      await jest.advanceTimersByTimeAsync(120_000);
      expect([...h.redis.acked].sort()).toEqual(Array.from({ length: 2 * USERS }, (_, i) => `${i + 1}-0`).sort());
      const order = (first: string, then: string) => expect(h.redis.acked.indexOf(first)).toBeLessThan(h.redis.acked.indexOf(then));
      for (let u = 1; u <= USERS; u++) order(`${USERS + u}-0`, `${u}-0`); // each user: turn u1 before turn u2
      for (let u = 1; u <= USERS; u++) expect(h.started.filter(t => t === turn(u * 10 + 2))).toHaveLength(1); // each ran once
      await h.stop();
    });

    it('never lets go of an entry whose predecessor is held here, nor one waiting on its frontier', async () => {
      const h = harness({ concurrency: 1 });
      let stuck = true;
      h.readiness.mockImplementation(async (_u, _s, t) => t === turn(2) ? (h.redis.acked.includes('1-0') ? READY : { frontier: 'ESTABLISHED', pendingPredecessorTurnId: turn(1) }) : stuck ? PENDING : READY);
      h.redis.publish('1-0', envelope(1, 1)); // waits on its own PENDING frontier
      h.redis.publish('2-0', envelope(1, 2)); // waits on turn 1, which is held here
      void h.run();
      await jest.advanceTimersByTimeAsync(60_000);
      expect(h.telemetry.recordPostResponseDispatch).not.toHaveBeenCalledWith('event', 'released');
      stuck = false;
      await jest.advanceTimersByTimeAsync(10_000);
      expect(h.redis.acked).toEqual(['1-0', '2-0']);
      await h.stop();
    });
  });

  describe('CTKL-01 AEA - measurement defects 1 (per-user hold) and 2 (cross-instance hand-off)', () => {
    it('defect 1: over a FULL hold, the user holding the most entries gives up its newest ones (unacknowledged; back through the reclaim) so another user is never blocked behind them', async () => {
      const h = harness({ concurrency: 1, holdLimit: 8, userHoldLimit: 2 });
      let user1: PostResponseReadiness = PENDING; // user 1's turns wait on their frontier
      h.readiness.mockImplementation(async u => u === user(1) ? user1 : READY);
      for (let t = 1; t <= 9; t++) h.redis.publish(`${t}-0`, envelope(1, t));
      h.redis.publish('10-0', envelope(2, 10));
      void h.run();
      await jest.advanceTimersByTimeAsync(2_000);
      expect(h.started).toEqual([turn(10)]); // user 2 ran although user 1's nine waiting turns filled the hold
      expect(h.redis.acked).toEqual(['10-0']);
      expect(h.telemetry.recordPostResponseDispatch.mock.calls.filter(([op, outcome]) => op === 'event' && outcome === 'user_hold_released')).toHaveLength(3); // 8 and 9 to read 9 and 10; then 7, once, to make room before a read that found nothing
      expect(['7-0', '8-0', '9-0'].every(id => h.redis.pel.has(id))).toBe(true); // let go, NOT acknowledged: still pending
      expect(h.telemetry.recordPostResponseDispatch).not.toHaveBeenCalledWith('event', 'released');
      user1 = READY;
      await jest.advanceTimersByTimeAsync(120_000);
      expect(h.started).toEqual([turn(10), ...Array.from({ length: 9 }, (_, i) => turn(i + 1))]); // each once, in order
      expect(h.redis.acked).toEqual(['10-0', ...Array.from({ length: 9 }, (_, i) => `${i + 1}-0`)]);
      expect(h.redis.reclaim.mock.results.length).toBeGreaterThan(0);
      await h.stop();
    });

    it('defect 1: the heartbeat refreshes every held entry with ONE fenced touchMany per beat when the adapter offers it; a refused id is ownership lost', async () => {
      const redis = new PubSubRedis();
      const h = harness({ redis });
      h.readiness.mockResolvedValue(PENDING);
      for (let n = 1; n <= 3; n++) redis.publish(`${n}-0`, envelope(n, n));
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(redis.touchMany).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS);
      expect(redis.touchMany).toHaveBeenCalledTimes(1);
      expect([...redis.touchMany.mock.calls[0][0]].sort()).toEqual(['1-0', '2-0', '3-0']);
      redis.steal('2-0');
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS);
      expect(redis.touchMany).toHaveBeenCalledTimes(2);
      expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', 'ownership_lost');
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS);
      expect([...redis.touchMany.mock.calls[2][0]].sort()).toEqual(['1-0', '3-0']); // dropped, never refreshed again
      h.readiness.mockResolvedValue(READY);
      await jest.advanceTimersByTimeAsync(20_000);
      expect([...redis.acked].sort()).toEqual(['1-0', '3-0']);
      expect(h.started).not.toContain(turn(2));
      await h.stop();
    });

    it('defect 2: a lane-done message from ANY instance re-checks that user\'s waiting entries at once (not after the backoff); another user\'s message re-checks nothing', async () => {
      const redis = new PubSubRedis();
      const h = harness({ redis });
      let predecessorDone = false;
      const checks: number[] = [];
      h.readiness.mockImplementation(async () => { checks.push(Date.now()); return predecessorDone ? READY : { frontier: 'ESTABLISHED', pendingPredecessorTurnId: turn(1) }; });
      redis.publish('2-0', envelope(1, 2)); // turn 1 runs on another instance
      void h.run();
      expect(redis.setLaneDoneHandler).toHaveBeenCalledWith(expect.any(Function));
      await jest.advanceTimersByTimeAsync(15_600); // checked at 0, 0.5, 1.5, 3.5, 7.5 and 15.5 s: the next check is due at 23.5 s
      const before = checks.length;
      predecessorDone = true; // the other instance acknowledged turn 1
      redis.laneDone(user(2));
      await jest.advanceTimersByTimeAsync(10);
      expect(checks.length).toBe(before);
      redis.laneDone(user(1));
      await jest.advanceTimersByTimeAsync(10);
      expect(checks.length).toBe(before + 1); // at once, about 8 s before its backoff would elapse
      expect(h.started).toEqual([turn(2)]);
      await h.stop();
      expect(redis.setLaneDoneHandler).toHaveBeenLastCalledWith(undefined); // the subscription ends with the consumer
    });

    it('defect 2: announces the user only after a successful OWNER ACK of a terminal dispatch (never non-terminal, refused, or subject-less)', async () => {
      const redis = new PubSubRedis();
      const c = controlled();
      const h = harness({ redis, dispatch: c.dispatch });
      redis.publish('1-0', envelope(1, 1));
      redis.publish('2-0', envelope(2, 2));
      redis.publish('3-0', envelope(3, 3));
      redis.publish('4-0', 'not json');
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(c.pending().sort()).toEqual([turn(1), turn(2), turn(3), 'not json'].sort());
      c.finish(turn(2), false); // non-terminal: retried later, nothing announced
      redis.steal('3-0');
      c.finish(turn(3)); // terminal, but the ACK is refused (another owner): nothing announced
      c.finish('not json'); // acknowledged, but no user: nothing announced
      await jest.advanceTimersByTimeAsync(10);
      expect(redis.published).toEqual([]);
      redis.publishLaneDone.mockRejectedValueOnce(new Error('REDIS_UNAVAILABLE'));
      c.finish(turn(1)); // terminal + owner ACK: announced (a failed publish changes nothing else)
      await jest.advanceTimersByTimeAsync(10);
      expect(redis.publishLaneDone.mock.calls).toEqual([[user(1)]]);
      expect(redis.acked.sort()).toEqual(['1-0', '4-0']);
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_RETRY_POLICY.firstBackoffMs);
      c.finish(turn(2));
      await jest.advanceTimersByTimeAsync(10);
      expect(redis.published).toEqual([user(2)]);
      await h.stop();
    });
  });

  describe('CTKL-01 F-7 - fenced ownership of every held entry', () => {
    it('refreshes EVERY held entry each heartbeat - one running and one waiting behind it in its lane', async () => {
      const c = controlled();
      const h = harness({ dispatch: c.dispatch });
      h.redis.publish('1-0', envelope(1, 1));
      h.redis.publish('2-0', envelope(1, 2)); // same user: waits while turn 1 runs (never checked meanwhile)
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      const waitingTouches = () => h.redis.touch.mock.calls.filter(call => call[0] === '2-0').length;
      const runningTouches = () => h.redis.touch.mock.calls.filter(call => call[0] === '1-0').length;
      expect(waitingTouches()).toBe(0);
      const running0 = runningTouches();
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS * 6);
      expect(waitingTouches()).toBe(6);
      expect(runningTouches() - running0).toBe(6);
      expect(h.redis.maxIdle.get('2-0')).toBeLessThanOrEqual(POST_RESPONSE_HEARTBEAT_MS);
      c.finish(turn(1)); await jest.advanceTimersByTimeAsync(10);
      c.finish(turn(2)); await jest.advanceTimersByTimeAsync(10);
      expect(h.redis.acked).toEqual(['1-0', '2-0']);
      const touches = h.redis.touch.mock.calls.length;
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS * 3);
      expect(h.redis.touch.mock.calls.length).toBe(touches); // nothing held, nothing refreshed
      await h.stop();
    });

    it('starts nothing for an entry another consumer already owns, and drops it silently', async () => {
      const h = harness();
      h.redis.publish('1-0', envelope(1, 1));
      h.redis.touch.mockImplementationOnce(async () => false);
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(h.readiness).not.toHaveBeenCalled();
      expect(h.redis.ack).not.toHaveBeenCalled();
      expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', 'ownership_lost');
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS * 2);
      expect(h.redis.touch).toHaveBeenCalledTimes(1); // never refreshed or checked again
      await h.stop();
    });

    it('a waiting entry whose ownership is lost is dropped at the next heartbeat and never dispatched', async () => {
      const h = harness();
      h.readiness.mockResolvedValue({ frontier: 'NOT_ESTABLISHED', pendingPredecessorTurnId: null });
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(5_000);
      h.redis.steal('1-0');
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS);
      const touches = h.redis.touch.mock.calls.length;
      h.readiness.mockResolvedValue(READY);
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS * 3);
      expect(h.redis.touch.mock.calls.length).toBe(touches);
      expect(h.dispatch).not.toHaveBeenCalled();
      await h.stop();
    });

    it('a dispatch whose entry was taken mid-run is not acknowledged from under the new owner (fenced ACK), and not retried', async () => {
      const c = controlled();
      const h = harness({ dispatch: c.dispatch });
      h.redis.publish('1-0', envelope(1, 1));
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      h.redis.steal('1-0');
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS);
      c.finish(turn(1), false); // even non-terminal: a lost entry is dropped, never re-dispatched
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_RETRY_POLICY.maxBackoffMs * 2);
      expect(h.dispatch).toHaveBeenCalledTimes(1);
      expect(h.redis.acked).toEqual([]);
      await h.stop();
    });

    it('records a refused ACK as ownership_lost', async () => {
      const h = harness();
      h.redis.publish('1-0', envelope(1, 1));
      h.redis.ack.mockImplementationOnce(async () => false);
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(h.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('ack', 'ownership_lost');
      expect(h.telemetry.recordPostResponseDispatch).not.toHaveBeenCalledWith('ack', 'success');
      await h.stop();
    });
  });

  describe('shutdown', () => {
    it('stops cleanly: the running dispatch finishes and is acknowledged, nothing new starts, no timer outlives it, no recursion', async () => {
      const c = controlled();
      const h = harness({ concurrency: 1, dispatch: c.dispatch });
      h.readiness.mockImplementation(async (_u, _s, t) => t === turn(3) ? { frontier: 'NOT_ESTABLISHED', pendingPredecessorTurnId: null } : READY);
      h.redis.publish('1-0', envelope(1, 1));
      h.redis.publish('2-0', envelope(1, 3));
      void h.run();
      await jest.advanceTimersByTimeAsync(10);
      expect(c.pending()).toEqual([turn(1)]);
      const stopped = h.stop();
      c.finish(turn(1));
      await jest.advanceTimersByTimeAsync(2_000);
      await expect(stopped).resolves.toBeUndefined();
      expect(h.redis.acked).toEqual(['1-0']);
      expect(h.dispatch).toHaveBeenCalledTimes(1);
      expect(jest.getTimerCount()).toBe(0);
      await jest.advanceTimersByTimeAsync(60_000);
      expect(h.dispatch).toHaveBeenCalledTimes(1);
    });
  });
});
