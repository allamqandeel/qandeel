import type { PostResponseIntelligenceDispatcherService } from './post-response-intelligence-dispatcher.service';
import { POST_RESPONSE_HEARTBEAT_MS, PostResponseIntelligenceConsumerService } from './post-response-intelligence-consumer.service';
import type { PostResponseRedisConsumer } from './post-response-intelligence.types';

const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

describe('PostResponseIntelligenceConsumerService', () => {
  const setup = () => {
    let rejectBlockedRead: ((reason?: unknown) => void) | undefined;
    const redis = {
      enabled: true,
      connect: jest.fn().mockResolvedValue(undefined),
      read: jest.fn().mockImplementation(() => new Promise((_resolve, reject) => { rejectBlockedRead = reject; })),
      reclaim: jest.fn().mockResolvedValue([]),
      // CTKL-01 F-7: the fenced refresh and the fenced ACK (true while this consumer owns the entry).
      touch: jest.fn().mockResolvedValue(true),
      ack: jest.fn().mockResolvedValue(true),
      close: jest.fn().mockImplementation(async () => { const reject = rejectBlockedRead; rejectBlockedRead = undefined; reject?.(new Error('connection closed')); }),
    } as unknown as jest.Mocked<PostResponseRedisConsumer>;
    const dispatcher = { dispatch: jest.fn().mockResolvedValue(true) } as unknown as jest.Mocked<PostResponseIntelligenceDispatcherService>;
    const telemetry = { recordPostResponseDispatch: jest.fn() };
    const service = new PostResponseIntelligenceConsumerService(redis, dispatcher, telemetry as never);
    return {
      redis, dispatcher, service, telemetry,
      cycle: () => (service as unknown as { cycle(): Promise<void> }).cycle(),
      run: () => (service as unknown as { run(): Promise<void> }).run(),
    };
  };

  beforeEach(() => { jest.useFakeTimers(); process.env.POST_RESPONSE_REDIS_RETRY_MS = '100'; });
  afterEach(() => { jest.useRealTimers(); delete process.env.POST_RESPONSE_REDIS_RETRY_MS; });

  it('recovers from initial connect failure and later processes work', async () => {
    const s = setup();
    s.redis.connect.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue(undefined);
    s.redis.read.mockResolvedValueOnce([{ id: 'new', envelope: 'new' }]);
    const run = s.run();
    await flush();
    expect(s.redis.connect).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(100);
    await flush();
    expect(s.redis.connect).toHaveBeenCalledTimes(2);
    expect(s.dispatcher.dispatch).toHaveBeenCalledWith('new');
    await s.service.onModuleDestroy();
    await run;
  });

  it('recovers from one reclaim failure and continues future cycles', async () => {
    const s = setup();
    s.redis.reclaim.mockRejectedValueOnce(new Error('transient')).mockResolvedValue([]);
    s.redis.read.mockResolvedValueOnce([{ id: 'after-reconnect', envelope: 'after-reconnect' }]);
    const run = s.run();
    await flush();
    expect(s.redis.connect).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(100);
    await flush();
    expect(s.redis.connect).toHaveBeenCalledTimes(2);
    expect(s.dispatcher.dispatch).toHaveBeenCalledWith('after-reconnect');
    await s.service.onModuleDestroy();
    await run;
  });

  it('uses one bounded timer instead of a busy reconnect loop', async () => {
    const s = setup();
    s.redis.connect.mockRejectedValue(new Error('unavailable'));
    const run = s.run();
    await flush();
    expect(s.redis.connect).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(99);
    expect(s.redis.connect).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await flush();
    expect(s.redis.connect).toHaveBeenCalledTimes(2);
    await s.service.onModuleDestroy();
    await run;
  });

  it('interrupts retry delay and closes cleanly on shutdown', async () => {
    const s = setup();
    s.redis.connect.mockRejectedValue(new Error('unavailable'));
    const run = s.run();
    await flush();
    await s.service.onModuleDestroy();
    await expect(run).resolves.toBeUndefined();
    expect(s.redis.connect).toHaveBeenCalledTimes(1);
    expect(s.redis.close).toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('reclaims pending work before new work and ACKs only terminal handling', async () => {
    const s = setup();
    s.redis.reclaim.mockResolvedValueOnce([{ id: 'pending', envelope: 'pending' }]);
    s.redis.read.mockResolvedValueOnce([{ id: 'new', envelope: 'new' }]);
    await s.cycle();
    expect(s.dispatcher.dispatch.mock.calls.map(call => call[0])).toEqual(['pending', 'new']);
    expect(s.redis.ack.mock.calls.map(call => call[0])).toEqual(['pending', 'new']);
  });

  it('leaves dispatch and ACK failures pending for reclaim', async () => {
    const s = setup();
    s.redis.reclaim.mockResolvedValueOnce([{ id: 'dispatch-failed', envelope: 'dispatch-failed' }]);
    s.redis.read.mockResolvedValueOnce([{ id: 'ack-failed', envelope: 'ack-failed' }]);
    s.dispatcher.dispatch.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    s.redis.ack.mockRejectedValueOnce(new Error('ack unavailable'));
    await s.cycle();
    expect(s.redis.ack).toHaveBeenCalledTimes(1);
    expect(s.redis.ack).toHaveBeenCalledWith('ack-failed');
  });

  // CTKL-01 F-7: an entry being worked on is never mistaken for abandoned work, and ownership fences every write.
  describe('CTKL-01 F-7 - fenced ownership of the entries a cycle holds', () => {
    it('reads ONE new entry per cycle, so nothing that has not started waits in a local batch', async () => {
      const s = setup();
      s.redis.read.mockResolvedValueOnce([{ id: 'new', envelope: 'new' }]);
      await s.cycle();
      expect(s.redis.read).toHaveBeenCalledWith(1);
    });

    it('refreshes every held entry every heartbeat while the dispatch runs, then stops with the cycle (no timer outlives it)', async () => {
      const s = setup();
      let finish: (value: boolean) => void = () => undefined;
      s.redis.reclaim.mockResolvedValueOnce([{ id: 'reclaimed', envelope: 'reclaimed' }]);
      s.redis.read.mockResolvedValueOnce([{ id: 'waiting', envelope: 'waiting' }]);
      s.dispatcher.dispatch.mockImplementationOnce(() => new Promise<boolean>(resolve => { finish = resolve; })).mockResolvedValueOnce(true);
      const cycle = s.cycle();
      await jest.advanceTimersByTimeAsync(0);
      expect(s.redis.touch.mock.calls).toEqual([['reclaimed']]); // ownership checked right before the work starts
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS * 3);
      // Both the running entry and the one not started yet were refreshed on each of the three beats.
      expect(s.redis.touch.mock.calls.slice(1)).toEqual([['reclaimed'], ['waiting'], ['reclaimed'], ['waiting'], ['reclaimed'], ['waiting']]);
      finish(true);
      await cycle;
      expect(s.redis.ack.mock.calls).toEqual([['reclaimed'], ['waiting']]);
      const touches = s.redis.touch.mock.calls.length;
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS * 3);
      expect(s.redis.touch.mock.calls.length).toBe(touches);
      expect(jest.getTimerCount()).toBe(0);
    });

    it('stops the heartbeat on a failing dispatch too, leaving the entry pending (unrefreshed) for the bounded reclaim', async () => {
      const s = setup();
      s.redis.read.mockResolvedValueOnce([{ id: 'boom', envelope: 'boom' }]);
      s.dispatcher.dispatch.mockRejectedValueOnce(new Error('transient'));
      await s.cycle();
      expect(s.redis.ack).not.toHaveBeenCalled();
      expect(jest.getTimerCount()).toBe(0);
    });

    it('starts nothing for an entry another consumer already owns', async () => {
      const s = setup();
      s.redis.read.mockResolvedValueOnce([{ id: 'taken', envelope: 'taken' }]);
      s.redis.touch.mockResolvedValueOnce(false);
      await s.cycle();
      expect(s.dispatcher.dispatch).not.toHaveBeenCalled();
      expect(s.redis.ack).not.toHaveBeenCalled();
      expect(s.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('event', 'ownership_lost');
    });

    it('stops refreshing an entry whose ownership was lost mid-dispatch, and records the refused ACK', async () => {
      const s = setup();
      let finish: (value: boolean) => void = () => undefined;
      s.redis.read.mockResolvedValueOnce([{ id: 'stalled', envelope: 'stalled' }]);
      s.dispatcher.dispatch.mockImplementationOnce(() => new Promise<boolean>(resolve => { finish = resolve; }));
      s.redis.touch.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      const cycle = s.cycle();
      await jest.advanceTimersByTimeAsync(POST_RESPONSE_HEARTBEAT_MS * 3);
      expect(s.redis.touch).toHaveBeenCalledTimes(2); // the start check, then the beat that found it taken - never again
      s.redis.ack.mockResolvedValueOnce(false);
      finish(true);
      await cycle;
      expect(s.telemetry.recordPostResponseDispatch).toHaveBeenCalledWith('ack', 'ownership_lost');
      expect(s.telemetry.recordPostResponseDispatch).not.toHaveBeenCalledWith('ack', 'success');
    });
  });
});
