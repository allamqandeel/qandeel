// CTKL-01 F-7: the Redis adapter of the post-response consumer, against a mock client (no Redis, no network).
import { hostname } from 'node:os';
import { createClient } from 'redis';
import { ACK_IF_OWNER_SCRIPT, CLAIM_FROM_DEAD_OWNER_SCRIPT, POST_RESPONSE_LANE_DONE_CHANNEL, RedisPostResponseConsumer, TOUCH_IF_OWNER_SCRIPT, TOUCH_MANY_IF_OWNER_SCRIPT, parseClaimReply, postResponseConsumerName } from './redis-post-response-consumer';

// Only connect() creates clients; every other test injects its client.
jest.mock('redis', () => ({ createClient: jest.fn() }));

const STREAM = 'qandeel:runtime-events:v1';
const GROUP = 'qandeel-post-response-intelligence-v1';

function withClient(name = 'consumer-under-test') {
  const previous = process.env.POST_RESPONSE_CONSUMER_NAME;
  process.env.POST_RESPONSE_CONSUMER_NAME = name;
  const adapter = new RedisPostResponseConsumer();
  if (previous === undefined) delete process.env.POST_RESPONSE_CONSUMER_NAME; else process.env.POST_RESPONSE_CONSUMER_NAME = previous;
  const client = {
    isReady: true,
    xReadGroup: jest.fn().mockResolvedValue([{ name: STREAM, messages: [{ id: '1-0', message: { envelope: 'e1' } }] }]),
    xAutoClaim: jest.fn().mockResolvedValue({ nextId: '0-0', messages: [{ id: '2-0', message: { envelope: 'e2' } }, null], deletedMessages: [] }),
    eval: jest.fn(),
  };
  (adapter as unknown as { client: typeof client }).client = client;
  return { adapter, client };
}

describe('RedisPostResponseConsumer - CTKL-01 F-7', () => {
  const saved = { stream: process.env.RUNTIME_EVENT_STREAM, group: process.env.POST_RESPONSE_CONSUMER_GROUP };
  beforeEach(() => { delete process.env.RUNTIME_EVENT_STREAM; delete process.env.POST_RESPONSE_CONSUMER_GROUP; });
  afterAll(() => {
    if (saved.stream !== undefined) process.env.RUNTIME_EVENT_STREAM = saved.stream;
    if (saved.group !== undefined) process.env.POST_RESPONSE_CONSUMER_GROUP = saved.group;
  });

  it('names each process instance uniquely (host, pid and a random suffix) and still honours an explicit name', () => {
    const first = postResponseConsumerName({});
    const second = postResponseConsumerName({});
    expect(first).toMatch(new RegExp(`^api-${hostname().replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}-${process.pid}-[0-9a-f]{8}$`, 'u'));
    expect(second).not.toBe(first);
    expect(postResponseConsumerName({ POST_RESPONSE_CONSUMER_NAME: 'pinned-consumer' })).toBe('pinned-consumer');
  });

  it('reads the requested count (the consumer asks for one) and keeps the batch of 10 for direct callers', async () => {
    const { adapter, client } = withClient();
    await expect(adapter.read(1)).resolves.toEqual([{ id: '1-0', envelope: 'e1' }]);
    expect(client.xReadGroup).toHaveBeenLastCalledWith(GROUP, 'consumer-under-test', { key: STREAM, id: '>' }, { COUNT: 1, BLOCK: 1000 });
    await adapter.read();
    expect(client.xReadGroup).toHaveBeenLastCalledWith(GROUP, 'consumer-under-test', { key: STREAM, id: '>' }, { COUNT: 10, BLOCK: 1000 });
  });

  it('reclaims abandoned work one entry at a time behind the unchanged 30 000 ms stale-idle window', async () => {
    const { adapter, client } = withClient();
    await expect(adapter.reclaim()).resolves.toEqual([{ id: '2-0', envelope: 'e2' }]);
    expect(client.xAutoClaim).toHaveBeenCalledWith(STREAM, GROUP, 'consumer-under-test', 30000, '0-0', { COUNT: 1 });
  });

  it('touches and acknowledges through one atomic owner-checked script each, and reports a lost ownership as false', async () => {
    const { adapter, client } = withClient();
    client.eval.mockResolvedValueOnce(1).mockResolvedValueOnce(0).mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await expect(adapter.touch('7-0')).resolves.toBe(true);
    await expect(adapter.touch('7-0')).resolves.toBe(false);
    await expect(adapter.ack('7-0')).resolves.toBe(true);
    await expect(adapter.ack('7-0')).resolves.toBe(false);
    expect(client.eval.mock.calls).toEqual([
      [TOUCH_IF_OWNER_SCRIPT, { keys: [STREAM], arguments: [GROUP, 'consumer-under-test', '7-0'] }],
      [TOUCH_IF_OWNER_SCRIPT, { keys: [STREAM], arguments: [GROUP, 'consumer-under-test', '7-0'] }],
      [ACK_IF_OWNER_SCRIPT, { keys: [STREAM], arguments: [GROUP, 'consumer-under-test', '7-0'] }],
      [ACK_IF_OWNER_SCRIPT, { keys: [STREAM], arguments: [GROUP, 'consumer-under-test', '7-0'] }],
    ]);
  });

  it('checks the pending owner BEFORE it claims or acknowledges, in the same script (the fence)', () => {
    for (const [script, write] of [[TOUCH_IF_OWNER_SCRIPT, "redis.call('XCLAIM',KEYS[1],ARGV[1],ARGV[2],0,ARGV[3],'JUSTID')"], [ACK_IF_OWNER_SCRIPT, "redis.call('XACK',KEYS[1],ARGV[1],ARGV[3])"]] as const) {
      const check = script.indexOf("redis.call('XPENDING',KEYS[1],ARGV[1],ARGV[3],ARGV[3],1)");
      const owner = script.indexOf('p[1][2]==ARGV[2]');
      expect(check).toBe(script.indexOf('redis.call(')); // the first command the script issues
      expect(owner).toBeGreaterThan(check);
      expect(script.indexOf(write)).toBeGreaterThan(owner);
      expect(script.split('redis.call(').length - 1).toBe(2); // exactly the check and the one fenced write
    }
  });

  it('refuses every command when the client is not ready', async () => {
    const { adapter, client } = withClient();
    client.isReady = false;
    await expect(adapter.touch('1-0')).rejects.toThrow('REDIS_UNAVAILABLE');
    await expect(adapter.ack('1-0')).rejects.toThrow('REDIS_UNAVAILABLE');
    expect(client.eval).not.toHaveBeenCalled();
  });
});

describe('RedisPostResponseConsumer - CTKL-01 AEA measurement defects (batched fenced touch, lane-done pub/sub)', () => {
  const USER = '00000000-0000-4000-8000-000000000001';
  const saved = { url: process.env.REDIS_URL, stream: process.env.RUNTIME_EVENT_STREAM, group: process.env.POST_RESPONSE_CONSUMER_GROUP };
  beforeEach(() => { delete process.env.RUNTIME_EVENT_STREAM; delete process.env.POST_RESPONSE_CONSUMER_GROUP; process.env.REDIS_URL = 'redis://fake:6379'; (createClient as jest.Mock).mockReset(); });
  afterAll(() => {
    for (const [key, value] of [['REDIS_URL', saved.url], ['RUNTIME_EVENT_STREAM', saved.stream], ['POST_RESPONSE_CONSUMER_GROUP', saved.group]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  function connectable(options: { subscribeFails?: boolean } = {}) {
    const subscriber = {
      isOpen: false, on: jest.fn(),
      connect: jest.fn(async () => { subscriber.isOpen = true; }),
      subscribe: jest.fn(async (_channel: string, _listener: (message: unknown, channel: unknown) => void) => { if (options.subscribeFails) throw new Error('SUBSCRIBE_FAILED'); }),
      unsubscribe: jest.fn(async () => undefined),
      quit: jest.fn(async () => { subscriber.isOpen = false; }),
      destroy: jest.fn(() => { subscriber.isOpen = false; }),
    };
    const client = {
      isOpen: false, isReady: false, on: jest.fn(),
      connect: jest.fn(async () => { client.isOpen = true; client.isReady = true; }),
      xGroupCreate: jest.fn(async () => 'OK'),
      duplicate: jest.fn(() => subscriber),
      publish: jest.fn(async () => 1),
      eval: jest.fn(),
      quit: jest.fn(async () => { client.isOpen = false; client.isReady = false; }),
      destroy: jest.fn(),
    };
    (createClient as jest.Mock).mockReturnValue(client);
    const previous = process.env.POST_RESPONSE_CONSUMER_NAME;
    process.env.POST_RESPONSE_CONSUMER_NAME = 'consumer-under-test';
    const adapter = new RedisPostResponseConsumer();
    if (previous === undefined) delete process.env.POST_RESPONSE_CONSUMER_NAME; else process.env.POST_RESPONSE_CONSUMER_NAME = previous;
    return { adapter, client, subscriber };
  }

  it('touchMany: ONE atomic script, the owner check of each id before its XCLAIM; true per id only while owned; nothing sent for no ids; an unexpected reply is an error', async () => {
    const loop = TOUCH_MANY_IF_OWNER_SCRIPT.indexOf('for i=3,#ARGV do');
    const check = TOUCH_MANY_IF_OWNER_SCRIPT.indexOf("redis.call('XPENDING',KEYS[1],ARGV[1],ARGV[i],ARGV[i],1)");
    const owner = TOUCH_MANY_IF_OWNER_SCRIPT.indexOf('p[1][2]==ARGV[2]');
    const claim = TOUCH_MANY_IF_OWNER_SCRIPT.indexOf("redis.call('XCLAIM',KEYS[1],ARGV[1],ARGV[2],0,ARGV[i],'JUSTID')");
    expect(loop).toBeGreaterThanOrEqual(0);
    expect(check).toBe(TOUCH_MANY_IF_OWNER_SCRIPT.indexOf('redis.call('));
    expect([loop < check, check < owner, owner < claim]).toEqual([true, true, true]);
    expect(TOUCH_MANY_IF_OWNER_SCRIPT.split('redis.call(').length - 1).toBe(2); // the check and the one fenced write, per id
    const { adapter, client } = withClient();
    client.eval.mockResolvedValueOnce([1, 0, 1]);
    await expect(adapter.touchMany(['1-0', '2-0', '3-0'])).resolves.toEqual([true, false, true]);
    expect(client.eval).toHaveBeenCalledWith(TOUCH_MANY_IF_OWNER_SCRIPT, { keys: [STREAM], arguments: [GROUP, 'consumer-under-test', '1-0', '2-0', '3-0'] });
    await expect(adapter.touchMany([])).resolves.toEqual([]);
    expect(client.eval).toHaveBeenCalledTimes(1);
    client.eval.mockResolvedValueOnce([1]);
    await expect(adapter.touchMany(['1-0', '2-0'])).rejects.toThrow('REDIS_UNEXPECTED_REPLY');
    client.isReady = false;
    await expect(adapter.touchMany(['1-0'])).rejects.toThrow('REDIS_UNAVAILABLE');
  });

  it('publishLaneDone publishes ONLY a user UUID, on the lane-done channel', async () => {
    const { adapter, client } = connectable();
    await adapter.connect();
    await adapter.publishLaneDone(USER);
    await adapter.publishLaneDone('not-a-uuid');
    await adapter.publishLaneDone(`${USER} extra`);
    expect(POST_RESPONSE_LANE_DONE_CHANNEL).toBe('qandeel:post-response:lane-done:v1');
    expect(client.publish.mock.calls).toEqual([[POST_RESPONSE_LANE_DONE_CHANNEL, USER]]);
    await adapter.close();
    await expect(adapter.publishLaneDone(USER)).rejects.toThrow('REDIS_UNAVAILABLE');
  });

  it('subscribes on a dedicated DUPLICATED connection when a handler is set; malformed or foreign messages are ignored; close unsubscribes and quits it', async () => {
    const { adapter, client, subscriber } = connectable();
    const handler = jest.fn();
    adapter.setLaneDoneHandler(handler);
    await adapter.connect();
    expect(client.duplicate).toHaveBeenCalledTimes(1);
    expect(subscriber.connect).toHaveBeenCalledTimes(1);
    expect(subscriber.subscribe).toHaveBeenCalledWith(POST_RESPONSE_LANE_DONE_CHANNEL, expect.any(Function));
    const listener = subscriber.subscribe.mock.calls[0][1];
    listener(USER, POST_RESPONSE_LANE_DONE_CHANNEL);
    listener(USER, 'some:other:channel');
    listener('not-a-uuid', POST_RESPONSE_LANE_DONE_CHANNEL);
    listener(`${USER};DROP`, POST_RESPONSE_LANE_DONE_CHANNEL);
    listener(Buffer.from(USER), POST_RESPONSE_LANE_DONE_CHANNEL);
    expect(handler.mock.calls).toEqual([[USER]]);
    handler.mockImplementationOnce(() => { throw new Error('handler failed'); });
    expect(() => listener(USER, POST_RESPONSE_LANE_DONE_CHANNEL)).not.toThrow();
    await adapter.close();
    expect(subscriber.unsubscribe).toHaveBeenCalledWith(POST_RESPONSE_LANE_DONE_CHANNEL);
    expect(subscriber.quit).toHaveBeenCalledTimes(1);
    expect(subscriber.unsubscribe.mock.invocationCallOrder[0]).toBeLessThan(subscriber.quit.mock.invocationCallOrder[0]);
    expect(client.quit).toHaveBeenCalledTimes(1);
  });

  it('no handler: no duplicated connection; a failing subscription costs only the fast hand-off (the stream connection stays up); Redis disabled: nothing is created', async () => {
    const plain = connectable();
    await plain.adapter.connect();
    expect(plain.client.duplicate).not.toHaveBeenCalled();
    await plain.adapter.close();
    const failing = connectable({ subscribeFails: true });
    failing.adapter.setLaneDoneHandler(jest.fn());
    await expect(failing.adapter.connect()).resolves.toBeUndefined();
    expect(failing.subscriber.destroy).toHaveBeenCalledTimes(1);
    expect(failing.client.isReady).toBe(true);
    await failing.adapter.close();
    expect(failing.subscriber.quit).not.toHaveBeenCalled();
    delete process.env.REDIS_URL;
    const disabled = connectable();
    disabled.adapter.setLaneDoneHandler(jest.fn());
    (createClient as jest.Mock).mockClear();
    await expect(disabled.adapter.connect()).rejects.toThrow('REDIS_DISABLED');
    expect(createClient).not.toHaveBeenCalled();
    expect(disabled.adapter.enabled).toBe(false);
  });
});

describe('RedisPostResponseConsumer - Task 6 OC stream A: prompt take-over of a PROVEN dead consumer (no idle timer), the 30 s window as fallback', () => {
  const saved = { stream: process.env.RUNTIME_EVENT_STREAM, group: process.env.POST_RESPONSE_CONSUMER_GROUP, url: process.env.REDIS_URL };
  beforeEach(() => { delete process.env.RUNTIME_EVENT_STREAM; delete process.env.POST_RESPONSE_CONSUMER_GROUP; (createClient as jest.Mock).mockReset(); });
  afterAll(() => {
    for (const [key, value] of [['REDIS_URL', saved.url], ['RUNTIME_EVENT_STREAM', saved.stream], ['POST_RESPONSE_CONSUMER_GROUP', saved.group]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  function observing() {
    const { adapter, client } = withClient();
    const live = { names: ['consumer-under-test', 'peer'] as string[] };
    const extended = Object.assign(client, {
      clientList: jest.fn(async () => live.names.map((name) => ({ id: 1, name }))),
      xPending: jest.fn(async () => ({ pending: 1, firstId: '3-0', lastId: '3-0', consumers: [{ name: 'peer', deliveriesCounter: 1 }] })),
    });
    return { adapter, client: extended, live };
  }

  it('the script checks that the dead consumer still owns the entry before it claims it, in one atomic call', () => {
    expect(CLAIM_FROM_DEAD_OWNER_SCRIPT.indexOf("redis.call('XPENDING',KEYS[1],ARGV[1],'-','+',1,ARGV[3])")).toBeGreaterThanOrEqual(0);
    expect(CLAIM_FROM_DEAD_OWNER_SCRIPT.indexOf("redis.call('XPENDING'")).toBeLessThan(CLAIM_FROM_DEAD_OWNER_SCRIPT.indexOf("redis.call('XCLAIM',KEYS[1],ARGV[1],ARGV[2],0,p[1][1])"));
  });

  it('a consumer SEEN live and then gone (its connection closed) is proven dead: one of its entries is taken over at once, before the 30 s window', async () => {
    const { adapter, client, live } = observing();
    await expect(adapter.reclaim()).resolves.toEqual([{ id: '2-0', envelope: 'e2' }]);
    expect(client.eval).not.toHaveBeenCalled();
    live.names = ['consumer-under-test'];
    client.eval.mockResolvedValueOnce([['3-0', ['envelope', 'e3']]]);
    client.xAutoClaim.mockClear();
    await expect(adapter.reclaim()).resolves.toEqual([{ id: '3-0', envelope: 'e3' }]);
    expect(client.eval).toHaveBeenCalledWith(CLAIM_FROM_DEAD_OWNER_SCRIPT, { keys: [STREAM], arguments: [GROUP, 'consumer-under-test', 'peer'] });
    expect(client.xAutoClaim).not.toHaveBeenCalled();
  });

  it('a consumer never seen live by this connection is never proven dead (old code, a Redis restart, a death before we connected): the 30 s window only', async () => {
    const { adapter, client, live } = observing();
    live.names = ['consumer-under-test'];
    await expect(adapter.reclaim()).resolves.toEqual([{ id: '2-0', envelope: 'e2' }]);
    expect(client.eval).not.toHaveBeenCalled();
    expect(client.xAutoClaim).toHaveBeenCalledWith(STREAM, GROUP, 'consumer-under-test', 30000, '0-0', { COUNT: 1 });
  });

  it('a dead consumer that holds nothing more is forgotten; an emptied claim falls back to the window', async () => {
    const { adapter, client, live } = observing();
    await adapter.reclaim();
    live.names = ['consumer-under-test'];
    client.eval.mockResolvedValueOnce([]);
    await expect(adapter.reclaim()).resolves.toEqual([{ id: '2-0', envelope: 'e2' }]);
    client.xPending.mockResolvedValue({ pending: 0, firstId: null, lastId: null, consumers: null } as never);
    client.eval.mockClear();
    await adapter.reclaim();
    client.xPending.mockResolvedValue({ pending: 1, firstId: '4-0', lastId: '4-0', consumers: [{ name: 'peer', deliveriesCounter: 1 }] });
    await adapter.reclaim();
    expect(client.eval).not.toHaveBeenCalled();
  });

  it('CLIENT LIST refused (a managed Redis): the fast path is off for this connection, the window still reclaims', async () => {
    const { adapter, client } = observing();
    client.clientList.mockRejectedValue(new Error('NOPERM'));
    await expect(adapter.reclaim()).resolves.toEqual([{ id: '2-0', envelope: 'e2' }]);
    await expect(adapter.reclaim()).resolves.toEqual([{ id: '2-0', envelope: 'e2' }]);
    expect(client.clientList).toHaveBeenCalledTimes(1);
    expect(client.eval).not.toHaveBeenCalled();
  });

  it('every connection carries the consumer name (the liveness the take-over reads), and a new connection forgets what the old one saw', async () => {
    process.env.REDIS_URL = 'redis://fake:6379';
    const client = { isOpen: false, isReady: false, on: jest.fn(), connect: jest.fn(async () => { client.isOpen = true; client.isReady = true; }), xGroupCreate: jest.fn(async () => 'OK'), quit: jest.fn(async () => { client.isOpen = false; client.isReady = false; }), destroy: jest.fn() };
    (createClient as jest.Mock).mockReturnValue(client);
    const previous = process.env.POST_RESPONSE_CONSUMER_NAME;
    process.env.POST_RESPONSE_CONSUMER_NAME = 'consumer-under-test';
    const adapter = new RedisPostResponseConsumer();
    if (previous === undefined) delete process.env.POST_RESPONSE_CONSUMER_NAME; else process.env.POST_RESPONSE_CONSUMER_NAME = previous;
    (adapter as unknown as { observedLive: Set<string> }).observedLive.add('peer');
    await adapter.connect();
    expect(createClient).toHaveBeenCalledWith({ url: 'redis://fake:6379', name: 'consumer-under-test' });
    expect([...(adapter as unknown as { observedLive: Set<string> }).observedLive]).toEqual([]);
    await adapter.close();
  });

  it('parseClaimReply keeps only well-formed entries with an envelope', () => {
    expect(parseClaimReply([['5-0', ['envelope', 'e5']], ['6-0', ['other', 'x']], null, 'junk', ['7-0', 'no-fields']])).toEqual([{ id: '5-0', envelope: 'e5' }]);
    expect(parseClaimReply(null)).toEqual([]);
  });
});
