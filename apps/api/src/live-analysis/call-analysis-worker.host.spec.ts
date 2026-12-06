// CTKL-01 T6-B (coordinator follow-ups 2 and 3): the worker host's in-process wiring of the frontier wake (the post-response
// lane-done publisher) and of the content-free counters (B4 observability).
import { Inject, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PostResponseIntelligenceModule } from '../post-response-intelligence/post-response-intelligence.module';
import { POST_RESPONSE_REDIS_CONSUMER, type PostResponseRedisConsumer } from '../post-response-intelligence/post-response-intelligence.types';
import { RedisPostResponseConsumer } from '../post-response-intelligence/redis-post-response-consumer';
import { CallAnalysisWorkerHost, callAnalysisTelemetry, laneDoneFrontierWake } from './call-analysis-worker.host';

const USER = '44444444-4444-4444-8444-444444444444';
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('CTKL-01 T6-B: the call analysis worker host wiring', () => {
  it('frontier wake: a settled frontier is published on the lane-done channel as the person\'s opaque id, never awaited', async () => {
    const publishLaneDone = jest.fn(async () => undefined);
    const wake = laneDoneFrontierWake({ publishLaneDone });
    expect(wake).toBeDefined();
    wake?.(USER);
    expect(publishLaneDone).toHaveBeenCalledWith(USER);
  });

  it('frontier wake is best effort: a refused or failing publication fails nothing; no publisher, no wake', async () => {
    const rejecting = laneDoneFrontierWake({ publishLaneDone: jest.fn(async () => { throw new Error('REDIS_UNAVAILABLE'); }) });
    expect(() => rejecting?.(USER)).not.toThrow();
    await flush();
    const throwing = laneDoneFrontierWake({ publishLaneDone: jest.fn(() => { throw new Error('sync'); }) as unknown as PostResponseRedisConsumer['publishLaneDone'] });
    expect(() => throwing?.(USER)).not.toThrow();
    expect(laneDoneFrontierWake(undefined)).toBeUndefined();
    expect(laneDoneFrontierWake(null)).toBeUndefined();
    expect(laneDoneFrontierWake({} as Pick<PostResponseRedisConsumer, 'publishLaneDone'>)).toBeUndefined();
  });

  it('the post-response module shares its ONE lane-done publisher with an importing module (the host receives it)', async () => {
    @Injectable()
    class Probe { constructor(@Inject(POST_RESPONSE_REDIS_CONSUMER) readonly redis: PostResponseRedisConsumer) {} }
    @Module({ imports: [PostResponseIntelligenceModule], providers: [Probe] })
    class Importer {}
    const moduleRef = await Test.createTestingModule({ imports: [Importer] }).compile();
    try {
      const probe = moduleRef.get(Probe);
      expect(probe.redis).toBeInstanceOf(RedisPostResponseConsumer);
      expect(typeof probe.redis.publishLaneDone).toBe('function');
    } finally {
      await moduleRef.close();
    }
  });

  it('the host hands its worker the frontier wake and the counters (the worker\'s deps carry both, wired to the injected parts)', async () => {
    const saved = { env: process.env.NODE_ENV, flag: process.env.LIVE_CALL_ANALYSIS_WORKER };
    process.env.NODE_ENV = 'development';
    delete process.env.LIVE_CALL_ANALYSIS_WORKER;
    const publishLaneDone = jest.fn(async () => undefined);
    const recordOperationalOutcome = jest.fn();
    let bound: unknown = null;
    const signal = { bind: (w: unknown) => { bound = w; } };
    const serviceApi = { rpc: jest.fn(async () => []) };
    const host = new CallAnalysisWorkerHost(serviceApi as never, {} as never, { acquire: async () => null } as never, {} as never, signal as never, 6_164_000,
      null, { publishLaneDone } as never, { recordOperationalOutcome } as never);
    try {
      host.onModuleInit();
      const deps = (bound as { deps: { frontierSettled?: (u: string) => void; observe?: (o: unknown) => void; maxClaimHoldMs?: number } } | null)?.deps;
      // CTKL-01 T6-B R3: the claim bound ConversationModule derives reaches the worker unchanged.
      expect(deps?.maxClaimHoldMs).toBe(6_164_000);
      expect(deps?.frontierSettled).toBeDefined();
      deps?.frontierSettled?.(USER);
      expect(publishLaneDone).toHaveBeenCalledWith(USER);
      deps?.observe?.({ kind: 'SETTLED', sessionId: 'S', callTurnIndex: 1, half: 'USER', at: 1, outcome: 'PROVIDER_FAILURE', failure: 'DEFERRED', queueState: 'PARKED' });
      expect(recordOperationalOutcome).toHaveBeenCalledWith('CALL_ANALYSIS', 'settle', 'parked');
    } finally {
      await host.onModuleDestroy();
      process.env.NODE_ENV = saved.env;
      if (saved.flag === undefined) delete process.env.LIVE_CALL_ANALYSIS_WORKER; else process.env.LIVE_CALL_ANALYSIS_WORKER = saved.flag;
    }
  });

  it('B4 observability: every settlement is counted by the queue state it left (PARKED among them), and a stopped heartbeat by why; nothing else, no content', () => {
    const recordOperationalOutcome = jest.fn();
    const observe = callAnalysisTelemetry({ recordOperationalOutcome });
    const base = { sessionId: 'S', callTurnIndex: 3, half: 'USER' as const, at: 1 };
    for (const queueState of ['PARKED', 'RETRY_WAIT', 'COMPLETE', 'ABANDONED_INTEGRITY', 'PENDING']) {
      observe?.({ kind: 'SETTLED', ...base, outcome: 'PROVIDER_FAILURE', failure: 'PROVIDER_UNREACHABLE', queueState });
    }
    observe?.({ kind: 'SETTLED', ...base, outcome: 'RELEASE', failure: null, queueState: null });
    observe?.({ kind: 'HEARTBEAT', ...base, outcome: 'LOST' });
    observe?.({ kind: 'HEARTBEAT', ...base, outcome: 'BOUND_REACHED' });
    observe?.({ kind: 'KICK', sessionId: 'S', reason: 'SCAN', at: 1 });
    observe?.({ kind: 'CLAIMED', ...base, attempt: 1 });
    // CTKL-01 T6-B R3: a recovery signal is one count, never its sessions or how many it woke
    observe?.({ kind: 'RECOVERY_WAKE', sessions: 7, at: 1 });
    expect(recordOperationalOutcome.mock.calls).toEqual([
      ['CALL_ANALYSIS', 'settle', 'parked'],
      ['CALL_ANALYSIS', 'settle', 'retry_wait'],
      ['CALL_ANALYSIS', 'settle', 'complete'],
      ['CALL_ANALYSIS', 'settle', 'abandoned_integrity'],
      ['CALL_ANALYSIS', 'settle', 'pending'],
      ['CALL_ANALYSIS', 'claim_heartbeat', 'lost'],
      ['CALL_ANALYSIS', 'claim_heartbeat', 'bound_reached'],
      ['CALL_ANALYSIS', 'recovery_wake', 'woken'],
    ]);
    expect(JSON.stringify(recordOperationalOutcome.mock.calls)).not.toMatch(/PROVIDER_UNREACHABLE|"S"|USER/u);
    expect(callAnalysisTelemetry(undefined)).toBeUndefined();
  });
});
