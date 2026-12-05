// CTKL-01 F-7: the Redis adapter of the post-response consumer, against a mock client (no Redis, no network).
import { hostname } from 'node:os';
import { ACK_IF_OWNER_SCRIPT, RedisPostResponseConsumer, TOUCH_IF_OWNER_SCRIPT, postResponseConsumerName } from './redis-post-response-consumer';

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
