import { capabilityStates } from '../capabilities/qandeel-capability-catalogue';
import { UNREAD_TURN_CAPABILITIES, type CapabilityReadOutcome } from '../reply-intents/reply-intents.service';
import { CALL_CAPABILITY_READ, CallCapabilityRead } from './live-call-capability-read';

// RECOVERY-01 Task 9.1, Directive v1.4 §4 — the call's capability read: normal, slow, failing, refused, recovery, isolation.
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000a2';
const S1 = '00000000-0000-4000-8000-0000000000b1';
const S2 = '00000000-0000-4000-8000-0000000000b2';
// ISR-01 integration (DEC-11, A1-P4): a LAST_KNOWN_GOOD reading keeps the capability states and names no topic.
const stale = (capabilities: { readonly states: unknown; readonly topics: readonly string[] }) => ({ states: capabilities.states, topics: [] });
const read = (introductions: boolean) => ({
  outcome: 'READ' as const,
  capabilities: { states: capabilityStates({ sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: true, liveCall: true, introductions, publicEntry: false }), topics: ['T'] },
});

/** A reader whose answers the test gives, in order, each when released. */
class Reader {
  readonly calls: Array<{ token: string; sessionId: string | null; answer: (outcome: CapabilityReadOutcome | Error) => void }> = [];
  readonly fn = (token: string, sessionId: string | null) => new Promise<CapabilityReadOutcome>((resolve, reject) => {
    this.calls.push({ token, sessionId, answer: (outcome) => (outcome instanceof Error ? reject(outcome) : resolve(outcome)) });
  });
}

const POLICY = { ...CALL_CAPABILITY_READ, boundMs: 40 };
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('RECOVERY-01 Task 9.1 v1.4 §4: the live call capability read', () => {
  it('the policy: a 250 ms bound, a last-known-good of at most 30 s, a bounded number of people', () => {
    expect(CALL_CAPABILITY_READ).toEqual({ boundMs: 250, lastKnownGoodMaxAgeMs: 30_000, maxEntries: 512 });
  });

  it('normal: an answer within the bound is the turn’s truth (READ)', async () => {
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, POLICY);
    const turn = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    expect(reader.calls[0]).toMatchObject({ token: 'tok-a', sessionId: S1 });
    reader.calls[0]!.answer(read(true));
    expect(await turn).toEqual({ capabilities: read(true).capabilities, source: 'READ' });
  });

  it('slow with nothing kept: the turn does not wait past the bound and is UNREAD (UNKNOWN, never AVAILABLE)', async () => {
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, POLICY);
    const started = Date.now();
    const turn = await subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    expect(Date.now() - started).toBeLessThan(POLICY.boundMs + 200);
    expect(turn).toEqual({ capabilities: UNREAD_TURN_CAPABILITIES, source: 'UNREAD' });
    reader.calls[0]!.answer(read(true));
  });

  it('slow and failing after a recent read: the same person and conversation get their recent reading (LAST_KNOWN_GOOD)', async () => {
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, POLICY);
    const first = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[0]!.answer(read(true));
    await first;
    // Slow: not answered within the bound.
    expect(await subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 })).toEqual({ capabilities: stale(read(true).capabilities), source: 'LAST_KNOWN_GOOD' });
    // Failing: a transport failure (FAILED) and a thrown error alike.
    const failed = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[2]!.answer({ outcome: 'FAILED' });
    expect((await failed).source).toBe('LAST_KNOWN_GOOD');
    const thrown = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[3]!.answer(new Error('socket hang up'));
    expect((await thrown).source).toBe('LAST_KNOWN_GOOD');
    reader.calls[1]!.answer(read(true));
  });

  it('recent only: a reading older than 30 s is never used', async () => {
    let now = 1_000_000;
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, POLICY, () => now);
    const first = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[0]!.answer(read(true));
    await first;
    now += 30_000;
    const atEdge = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[1]!.answer({ outcome: 'FAILED' });
    expect((await atEdge).source).toBe('LAST_KNOWN_GOOD');
    now += 1;
    const stale = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[2]!.answer({ outcome: 'FAILED' });
    expect(await stale).toEqual({ capabilities: UNREAD_TURN_CAPABILITIES, source: 'UNREAD' });
  });

  it('the cache never stands in for a permission: a refusal is UNREAD and drops the kept reading', async () => {
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, POLICY);
    const first = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[0]!.answer(read(true));
    await first;
    const refused = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[1]!.answer({ outcome: 'REFUSED' });
    expect(await refused).toEqual({ capabilities: UNREAD_TURN_CAPABILITIES, source: 'UNREAD' });
    const after = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[2]!.answer({ outcome: 'FAILED' });
    expect((await after).source).toBe('UNREAD');
  });

  it('a refusal that arrives after the bound still drops the kept reading for the next turn', async () => {
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, POLICY);
    const first = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[0]!.answer(read(true));
    await first;
    expect((await subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 })).source).toBe('LAST_KNOWN_GOOD');
    reader.calls[1]!.answer({ outcome: 'REFUSED' });
    await flush();
    const next = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[2]!.answer({ outcome: 'FAILED' });
    expect((await next).source).toBe('UNREAD');
  });

  it('recovery: a read that missed the bound still completes and refreshes the kept reading (the newer truth wins)', async () => {
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, POLICY);
    const first = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[0]!.answer(read(true));
    await first;
    expect((await subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 })).source).toBe('LAST_KNOWN_GOOD');
    // The late answer says introductions are no longer available: the next fallback uses it, never the older reading.
    reader.calls[1]!.answer(read(false));
    await flush();
    const next = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[2]!.answer({ outcome: 'FAILED' });
    expect(await next).toEqual({ capabilities: stale(read(false).capabilities), source: 'LAST_KNOWN_GOOD' });
    // And a healthy read is READ again.
    const healthy = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[3]!.answer(read(false));
    expect((await healthy).source).toBe('READ');
  });

  it('isolation: another person, or another conversation of the same person, never receives a kept reading', async () => {
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, POLICY);
    const first = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[0]!.answer(read(true));
    await first;
    for (const [userId, sessionId, token] of [[B, S1, 'tok-b'], [A, S2, 'tok-a']] as const) {
      const other = subject.forTurn({ userId, accessToken: token, sessionId });
      await flush();
      reader.calls.at(-1)!.answer({ outcome: 'FAILED' });
      expect(await other).toEqual({ capabilities: UNREAD_TURN_CAPABILITIES, source: 'UNREAD' });
    }
    // Each read went with that person's own token.
    expect(reader.calls.map((c) => c.token)).toEqual(['tok-a', 'tok-b', 'tok-a']);
  });

  it('bounded: at most maxEntries people are kept; the oldest is dropped first', async () => {
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, { ...POLICY, maxEntries: 2 });
    for (const session of [S1, S2, '00000000-0000-4000-8000-0000000000b3']) {
      const turn = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: session });
      await flush();
      reader.calls.at(-1)!.answer(read(true));
      await turn;
    }
    const oldest = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls.at(-1)!.answer({ outcome: 'FAILED' });
    expect((await oldest).source).toBe('UNREAD');
    const newer = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S2 });
    await flush();
    reader.calls.at(-1)!.answer({ outcome: 'FAILED' });
    expect((await newer).source).toBe('LAST_KNOWN_GOOD');
  });
});

describe('ISR-01 DEC-11 / A1-P4: a stale reading never names a topic', () => {
  it('the fallback after a failed read keeps the states and drops the topics the fresh read had named', async () => {
    const reader = new Reader();
    const subject = new CallCapabilityRead(reader.fn, CALL_CAPABILITY_READ, () => 0, null);
    const first = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[0]!.answer(read(true));
    expect((await first).capabilities.topics).toEqual(['T']);
    const next = subject.forTurn({ userId: A, accessToken: 'tok-a', sessionId: S1 });
    await flush();
    reader.calls[1]!.answer({ outcome: 'FAILED' });
    const fallback = await next;
    expect(fallback.source).toBe('LAST_KNOWN_GOOD');
    expect(fallback.capabilities.states).toEqual(read(true).capabilities.states);
    expect(fallback.capabilities.topics).toEqual([]);
  });
});
