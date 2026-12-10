import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { SemanticRetryReplay, withRetryReplay } from './retry-replay-brain-client';
import type { StructuredBrainClient, StructuredBrainRequest } from './structured-brain-client';

const USER = '11111111-1111-4111-8111-111111111111';
const TURN_A = '22222222-2222-4222-8222-222222222222';
const TURN_B = '33333333-3333-4333-8333-333333333333';
const options = { timeout: 8000, maxRetries: 0 as const, signal: new AbortController().signal };
const request = (data: string, instructions = 'I'): StructuredBrainRequest => ({ instructions, schema: { type: 'object' }, data, maxTokens: 100 });

/** A provider that answers each request with a fresh, numbered answer, and fails the ones it is told to. */
function provider(failOn: (data: string, attempt: number) => boolean = () => false) {
  const calls: string[] = [];
  const client: StructuredBrainClient = {
    complete: jest.fn(async (req: StructuredBrainRequest) => {
      calls.push(req.data);
      if (failOn(req.data, calls.filter((d) => d === req.data).length)) throw new Error('timeout');
      return { content: `{"answer":"${req.data}#${calls.length}"}`, usage: { inputTokens: 10, cachedInputTokens: 0, outputTokens: 5, reasoningTokens: 0 } };
    }),
  };
  return { client, calls };
}
const inTurn = <T>(turn: string, work: () => Promise<T>): Promise<T> => runWithAiUsageAttribution({ userId: USER, sourceTurnId: turn }, work);

describe('RECOVERY-01 Task 10 (QRE-02 correction, Workstream B): a retried half does not pay again for the answers it has', () => {
  it('QRE-02: after a later call of the chain fails, the retry replays the earlier answers and asks only for the failed one', async () => {
    const replay = new SemanticRetryReplay();
    // unit-3 misses its deadline once; the half is then retried from its first call.
    const { client, calls } = provider((data, attempt) => data === 'unit-3' && attempt === 1);
    const brain = withRetryReplay('FOCUS_RESOLUTION', client, replay);
    const first = await inTurn(TURN_A, async () => {
      const a = await brain.complete(request('unit-1'), options);
      const b = await brain.complete(request('unit-2'), options);
      await expect(brain.complete(request('unit-3'), options)).rejects.toThrow('timeout');
      return [a.content, b.content];
    });
    const retried = await inTurn(TURN_A, async () => [
      (await brain.complete(request('unit-1'), options)).content,
      (await brain.complete(request('unit-2'), options)).content,
      (await brain.complete(request('unit-3'), options)).content,
    ]);
    // The same answers, byte for byte, and the provider was asked again only for the unit that had failed.
    expect(retried.slice(0, 2)).toEqual(first);
    expect(calls).toEqual(['unit-1', 'unit-2', 'unit-3', 'unit-3']);
    expect(replay.replayed).toBe(2);
    // A replayed answer reports no usage of its own: nothing was sent, nothing is charged twice.
    await inTurn(TURN_A, async () => expect((await brain.complete(request('unit-1'), options)).usage).toBeNull());
  });

  it('without a provider failure nothing is ever replayed: a half retried for another reason asks afresh', async () => {
    const replay = new SemanticRetryReplay();
    const { client, calls } = provider();
    const brain = withRetryReplay('FOCUS_RESOLUTION', client, replay);
    const answers = await inTurn(TURN_A, async () => [
      (await brain.complete(request('unit-1'), options)).content,
      (await brain.complete(request('unit-1'), options)).content,
    ]);
    expect(answers[0]).not.toBe(answers[1]);
    expect(calls).toHaveLength(2);
    expect(replay.replayed).toBe(0);
  });

  it('an answer received AFTER the turn\'s last failure is not replayed (only what the failure made the half lose)', async () => {
    const replay = new SemanticRetryReplay();
    const { client, calls } = provider((data, attempt) => data === 'unit-1' && attempt === 1);
    const brain = withRetryReplay('FOCUS_RESOLUTION', client, replay);
    await inTurn(TURN_A, async () => {
      await expect(brain.complete(request('unit-1'), options)).rejects.toThrow();
      await brain.complete(request('unit-1'), options);
      await brain.complete(request('unit-1'), options);
    });
    expect(calls).toHaveLength(3);
  });

  it('is tied to the source turn, the function and the exact request; another turn\'s failure replays nothing here', async () => {
    const replay = new SemanticRetryReplay();
    const { client, calls } = provider((data) => data === 'fails');
    const focus = withRetryReplay('FOCUS_RESOLUTION', client, replay);
    const formation = withRetryReplay('THREAD_FORMATION', client, replay);
    await inTurn(TURN_A, () => focus.complete(request('same'), options));
    await inTurn(TURN_B, async () => { await expect(focus.complete(request('fails'), options)).rejects.toThrow(); });
    // Turn B failed, turn A did not: A asks afresh. B never received 'same': it asks too.
    await inTurn(TURN_A, () => focus.complete(request('same'), options));
    await inTurn(TURN_B, () => focus.complete(request('same'), options));
    expect(calls).toEqual(['same', 'fails', 'same', 'same']);
    // Now A fails: its earlier answer is replayed for the same function and request only.
    await inTurn(TURN_A, async () => { await expect(focus.complete(request('fails'), options)).rejects.toThrow(); });
    await inTurn(TURN_A, () => focus.complete(request('same'), options));
    expect(calls).toHaveLength(5);
    await inTurn(TURN_A, () => formation.complete(request('same'), options));
    await inTurn(TURN_A, () => focus.complete(request('same', 'other instructions'), options));
    await inTurn(TURN_A, () => focus.complete(request('same!'), options));
    expect(calls).toHaveLength(8);
  });

  it('expires, is bounded, keeps no unusable answer, and is the plain client outside an attributed turn', async () => {
    let now = 0;
    const replay = new SemanticRetryReplay({ ttlMs: 1000, maxAnswers: 2 }, () => now);
    const { client, calls } = provider((data) => data === 'fails');
    const brain = withRetryReplay('FOCUS_RESOLUTION', client, replay);
    const fail = () => inTurn(TURN_A, async () => { await expect(brain.complete(request('fails'), options)).rejects.toThrow(); });
    await inTurn(TURN_A, () => brain.complete(request('one'), options));
    await fail();
    now = 1001;
    await fail();
    await inTurn(TURN_A, () => brain.complete(request('one'), options));
    expect(calls.filter((d) => d === 'one')).toHaveLength(2);
    // Bounded: the oldest answer leaves when a third arrives.
    await inTurn(TURN_A, () => brain.complete(request('two'), options));
    await inTurn(TURN_A, () => brain.complete(request('three'), options));
    await fail();
    const before = calls.length;
    await inTurn(TURN_A, () => brain.complete(request('one'), options));
    await inTurn(TURN_A, () => brain.complete(request('three'), options));
    expect(calls.length - before).toBe(1);
    // An answer with no content is never kept.
    const empty: StructuredBrainClient = { complete: jest.fn().mockResolvedValue({ content: undefined, usage: null }) };
    const guarded = withRetryReplay('FOCUS_RESOLUTION', empty, replay);
    await inTurn(TURN_B, () => guarded.complete(request('x'), options));
    replay.failed(TURN_B);
    await inTurn(TURN_B, () => guarded.complete(request('x'), options));
    expect(empty.complete).toHaveBeenCalledTimes(2);
    // No source turn: call for call.
    const plain = provider();
    const outside = withRetryReplay('FOCUS_RESOLUTION', plain.client, replay);
    await outside.complete(request('q'), options);
    await runWithAiUsageAttribution({ userId: USER }, () => outside.complete(request('q'), options));
    expect(plain.calls).toHaveLength(2);
  });
});
