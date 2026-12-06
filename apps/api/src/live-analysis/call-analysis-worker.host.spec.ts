// CTKL-01 T6-B (coordinator follow-ups 2 and 3): the worker host's in-process wiring of the frontier wake (the post-response
// lane-done publisher) and of the content-free counters (B4 observability).
import { Inject, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PostResponseIntelligenceModule } from '../post-response-intelligence/post-response-intelligence.module';
import { POST_RESPONSE_REDIS_CONSUMER, type PostResponseRedisConsumer } from '../post-response-intelligence/post-response-intelligence.types';
import { RedisPostResponseConsumer } from '../post-response-intelligence/redis-post-response-consumer';
import { CallAnalysisWorkerHost, analysisProvider, callAnalysisTelemetry, laneDoneFrontierWake, providerAnsweredRecovery } from './call-analysis-worker.host';
import { providerAnswered, withProviderReachability } from '../ai-usage/provider-reachability';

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
    // TASK 6 OC-B: a budget deferral is one count, never its session, turn or instant
    observe?.({ kind: 'BUDGET_DEFERRED', sessionId: 'S', callTurnIndex: 3, until: '2026-12-07T00:00:00.000Z', at: 1 });
    expect(recordOperationalOutcome.mock.calls).toEqual([
      ['CALL_ANALYSIS', 'settle', 'parked'],
      ['CALL_ANALYSIS', 'settle', 'retry_wait'],
      ['CALL_ANALYSIS', 'settle', 'complete'],
      ['CALL_ANALYSIS', 'settle', 'abandoned_integrity'],
      ['CALL_ANALYSIS', 'settle', 'pending'],
      ['CALL_ANALYSIS', 'claim_heartbeat', 'lost'],
      ['CALL_ANALYSIS', 'claim_heartbeat', 'bound_reached'],
      ['CALL_ANALYSIS', 'recovery_wake', 'woken'],
      ['CALL_ANALYSIS', 'claim', 'budget_deferred'],
    ]);
    expect(JSON.stringify(recordOperationalOutcome.mock.calls)).not.toMatch(/PROVIDER_UNREACHABLE|"S"|USER|2026-12-07/u);
    expect(callAnalysisTelemetry(undefined)).toBeUndefined();
  });

  // TASK 6 OC-B (QAN-BL-INTEL-14): the event that actually unblocks a parked provider-path item - an answer of the analysis
  // layers' provider in this process, from the accounting boundary's SUCCEEDED settlement - reaches the worker's recovery signal.
  it('OC-B: a SUCCEEDED settlement of the analysis provider reaches the worker; another provider, a FAILED settlement or no selection does not; removal stops it', () => {
    const worker = { providerAnswered: jest.fn() };
    const stop = providerAnsweredRecovery(worker, 'OPENAI');
    const telemetry = { recordAiProviderCallAccounting: jest.fn(), recordAiProviderCallSettlement: jest.fn() };
    const signals = withProviderReachability(telemetry);
    const usage = { completeness: 'ABSENT' } as never;
    signals.recordAiProviderCallSettlement('OPENAI', 'CONVERSATION_REPLY', 'SUCCEEDED', usage);
    signals.recordAiProviderCallSettlement('OPENAI', 'HYPOTHESIS_INTENT_EXTRACTION', 'FAILED', usage);
    signals.recordAiProviderCallSettlement('DEEPSEEK', 'CU_SEGMENTATION', 'SUCCEEDED', usage);
    signals.recordAiProviderCallSettlement('OPENAI', 'PERSONAL_UNDERSTANDING_CAPTURE', 'CANCELLED_BEFORE_PROVIDER', usage);
    expect(worker.providerAnswered).toHaveBeenCalledTimes(1);
    // the telemetry is unchanged: every settlement still reaches it, with its own arguments
    expect(telemetry.recordAiProviderCallSettlement).toHaveBeenCalledTimes(4);
    signals.recordAiProviderCallAccounting('settle', 'success');
    expect(telemetry.recordAiProviderCallAccounting).toHaveBeenCalledWith('settle', 'success');
    stop();
    providerAnswered('OPENAI');
    expect(worker.providerAnswered).toHaveBeenCalledTimes(1);
    // no selected provider: nothing is listened to
    const none = { providerAnswered: jest.fn() };
    const stopNone = providerAnsweredRecovery(none, null);
    providerAnswered('OPENAI');
    providerAnswered('DEEPSEEK');
    expect(none.providerAnswered).not.toHaveBeenCalled();
    stopNone();
    expect(analysisProvider({ MODEL_PROVIDER: 'openai' } as NodeJS.ProcessEnv)).toBe('OPENAI');
    expect(analysisProvider({ MODEL_PROVIDER: 'deepseek' } as NodeJS.ProcessEnv)).toBe('DEEPSEEK');
    expect(analysisProvider({} as NodeJS.ProcessEnv)).toBeNull();
  });

  it('OC-B: the evidence is fail-soft both ways - a failing telemetry still tells the answer, a failing listener fails no settlement', () => {
    const worker = { providerAnswered: jest.fn(() => { throw new Error('listener down'); }) };
    const stop = providerAnsweredRecovery(worker, 'OPENAI');
    const heard = { providerAnswered: jest.fn() };
    const stopHeard = providerAnsweredRecovery(heard, 'OPENAI');
    const signals = withProviderReachability({ recordAiProviderCallAccounting: jest.fn(), recordAiProviderCallSettlement: jest.fn(() => { throw new Error('meter down'); }) });
    expect(() => signals.recordAiProviderCallSettlement('OPENAI', 'CONVERSATION_REPLY', 'SUCCEEDED', { completeness: 'ABSENT' } as never)).toThrow('meter down');
    expect(heard.providerAnswered).toHaveBeenCalledTimes(1);
    expect(() => providerAnswered('OPENAI')).not.toThrow();
    expect(heard.providerAnswered).toHaveBeenCalledTimes(2);
    stop();
    stopHeard();
  });

  it('OC-B: the host subscribes its worker to the selected provider answers at start and unsubscribes at destroy', async () => {
    const saved = { env: process.env.NODE_ENV, flag: process.env.LIVE_CALL_ANALYSIS_WORKER, provider: process.env.MODEL_PROVIDER };
    process.env.NODE_ENV = 'development';
    process.env.MODEL_PROVIDER = 'openai';
    delete process.env.LIVE_CALL_ANALYSIS_WORKER;
    let bound: { providerAnswered(): void } | null = null;
    const signal = { bind: (w: { providerAnswered(): void } | null) => { if (w) bound = w; } };
    const host = new CallAnalysisWorkerHost({ rpc: jest.fn(async () => []) } as never, {} as never, { acquire: async () => null } as never, {} as never, signal as never, 6_164_000);
    try {
      host.onModuleInit();
      expect(bound).not.toBeNull();
      const spy = jest.spyOn(bound as unknown as { providerAnswered(): void }, 'providerAnswered');
      providerAnswered('OPENAI');
      providerAnswered('DEEPSEEK');
      expect(spy).toHaveBeenCalledTimes(1);
      await host.onModuleDestroy();
      providerAnswered('OPENAI');
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      await host.onModuleDestroy();
      process.env.NODE_ENV = saved.env;
      if (saved.flag === undefined) delete process.env.LIVE_CALL_ANALYSIS_WORKER; else process.env.LIVE_CALL_ANALYSIS_WORKER = saved.flag;
      if (saved.provider === undefined) delete process.env.MODEL_PROVIDER; else process.env.MODEL_PROVIDER = saved.provider;
    }
  });
});
