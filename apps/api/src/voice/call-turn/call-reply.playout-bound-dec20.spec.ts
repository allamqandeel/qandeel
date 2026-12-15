import { randomUUID } from 'node:crypto';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { CALL_PLAYOUT_BOUND, CallReply } from './call-reply';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute, type FakeCallSynthesisOptions } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { LIVE_CALL_LIMITS } from '../call/live-call.protocol';
import { SpeechSynthesisFailure } from '../speech-synthesis.adapter';

/**
 * ISR-01 DEC-20 (the PO's Final Corrective Round) — QANDEEL's reply holds the call's silence clock only while its audio can
 * still be playing on the phone: the time-bound of the audio sent (20 ms a packet, in real time from when it was sent),
 * re-read from the phone's own PLAYOUT progress, plus CALL_PLAYOUT_BOUND.marginMs. A lost playout-end confirmation no longer
 * holds the call (it held it to the 60-minute maximum). The reading decides nothing else: the exchange, its mark, its track
 * and its close are what they always were (P1 – P3). The scenarios run on a virtual clock (`now`), and the reply's pacing
 * waits advance it, as the phone's real-time playback would.
 */
const FIRST = 'أهلًا بك، سعيد بسماع صوتك.';
const CALM = { performance: plainPerformance(false), hints: [] };
const MARGIN = CALL_PLAYOUT_BOUND.marginMs;

const commitInput = (content: string) => ({
  userId: 'u', callId: 'c', epoch: 1, turnId: randomUUID(), commitId: randomUUID(), channel: 'SPEECH' as const, content, band: 'HIGH' as const, anchorStartMs: 0, anchorEndMs: 20,
  terms: [], closeAssistantTurnId: randomUUID(), closeEventId: randomUUID(),
});

async function until(condition: () => boolean, ms = 20_000): Promise<void> {
  const deadline = performance.now() + ms;
  while (!condition()) {
    if (performance.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

async function exchange(synthesis: FakeCallSynthesisOptions = {}, extra: Partial<ConstructorParameters<typeof CallReply>[0]> = {}) {
  const store = new InMemoryCallTurnStore();
  const channel = new FakeCallTurnChannel();
  channel.captureMs = 5_000;
  const clock = { t: 1_000_000 };
  /** The server-clock instant each REPLY_AUDIO packet left (the bound's own input, recomputed here independently). */
  const sentAt: number[] = [];
  const send = channel.sendReplyAudio.bind(channel);
  channel.sendReplyAudio = (packet) => { sentAt.push(clock.t); send(packet); };
  const committed = await store.commit(commitInput('مرحبا'));
  await store.storeSafety({ callTurnIndex: committed.callTurnIndex!, disposition: 'ALLOW' });
  const reply = new CallReply({
    store, route: fakeCallSynthesisRoute(new FakeCallSynthesis(synthesis)), channel, signal: () => undefined, observe: () => undefined,
    now: () => clock.t, sleep: async (ms: number) => { clock.t += ms; }, ...extra,
  }, committed.callTurnIndex!);
  /** The sent audio's real-time end on the server's clock: each packet plays 20 ms, from when it was sent at the earliest. */
  const due = () => sentAt.reduce((end, at) => Math.max(end, at) + 20, sentAt[0] ?? 0);
  const play = async (from: number, to: number) => {
    for (let seq = from; seq < to; seq += 1) await reply.playout({ chunkSeq: seq, playedMs: (seq + 1) * 20 });
  };
  const ended = () => channel.of('REPLY_END');
  const finished = () => store.calls.includes('finishGeneration');
  return { store, channel, clock, reply, sentAt, due, play, ended, finished };
}
type Exchange = Awaited<ReturnType<typeof exchange>>;

/** Whether the reply reads active at `at` on the virtual clock (the clock is left there). */
const activeAt = (h: Exchange, at: number): boolean => {
  h.clock.t = at;
  return h.reply.active;
};

/** A reply produced and sent whole, with the phone's confirmations of all but its last `lost` packets. */
async function lostEnd(lost: number, extra: Partial<ConstructorParameters<typeof CallReply>[0]> = {}) {
  const h = await exchange({}, extra);
  h.reply.release(FIRST, CALM);
  h.reply.generationEnded('COMPLETE');
  await until(h.finished);
  const sent = h.channel.replyAudio.length;
  await h.play(0, sent - lost);
  return { h, sent };
}

describe('ISR-01 DEC-20 — a call reply holds the silence clock only up to the time-bound of the audio it sent', () => {
  it('the margin is the protocol\'s own transport-silence bound (3 s), declared and frozen; the protocol is unchanged', () => {
    expect(CALL_PLAYOUT_BOUND).toEqual({ marginMs: 3_000 });
    expect(CALL_PLAYOUT_BOUND.marginMs).toBe(LIVE_CALL_LIMITS.silenceTimeoutMs);
    expect(Object.isFrozen(CALL_PLAYOUT_BOUND)).toBe(true);
  });

  it('a lost playout-end confirmation: ACTIVE until the sent audio\'s real-time end + the margin, then not; the exchange stays open as before', async () => {
    const { h, sent } = await lostEnd(3);
    expect(sent).toBeGreaterThan(3);
    const bound = h.due() + MARGIN;
    expect(bound).toBeGreaterThanOrEqual(h.sentAt[0]! + sent * 20 + MARGIN); // never before the whole reply could play
    expect(activeAt(h, bound - 1)).toBe(true);
    expect(activeAt(h, bound)).toBe(false);
    expect(activeAt(h, bound + 60 * 60_000)).toBe(false); // and it never comes back by itself
    // Nothing else moved: no close, no REPLY_END, the mark where the phone left it (P1 – P3 unchanged).
    expect(h.ended()).toEqual([]);
    expect(h.reply.closed).toBe(false);
    expect(h.store.exchanges[0]!.closed).toBeNull();
    // The confirmation, late but arriving: it is applied and the exchange closes PLAYED_OUT exactly as it always did.
    await h.play(sent - 3, sent);
    await until(() => h.ended().length === 1);
    expect(h.ended()[0]).toMatchObject({ deliveryState: 'COMPLETE' });
    expect(h.store.exchanges[0]!.closed).toMatchObject({ reason: 'PLAYED_OUT', heardMarkMs: sent * 20 });
  });

  it('the confirmed end closes the reply at once (unchanged): not ACTIVE from that moment', async () => {
    const { h } = await lostEnd(0);
    await until(() => h.ended().length === 1);
    expect(activeAt(h, h.sentAt[0]!)).toBe(false);
  });

  it('a phone that plays late moves the bound with its own PLAYOUT progress (a real reply is never counted over)', async () => {
    const h = await exchange();
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    const sent = h.channel.replyAudio.length;
    const sendBound = h.due() + MARGIN;
    // The phone began playing 2.5 s after the audio arrived: its first marks come late, then nothing more (lost).
    h.clock.t = h.due() + 2_500;
    await h.play(0, 2);
    const lateBound = h.clock.t + (sent * 20 - 20) + MARGIN; // from its first mark (the later of the two readings)
    expect(lateBound).toBeGreaterThan(sendBound);
    expect(activeAt(h, sendBound)).toBe(true); // the send-time bound alone would have let it go here
    expect(activeAt(h, lateBound - 1)).toBe(true);
    expect(activeAt(h, lateBound)).toBe(false);
  });

  it('a real long reply (about 2.5 minutes, paced in real time, every confirmation lost) is ACTIVE for all of it: never cut early', async () => {
    const h = await exchange({ charsPerChunk: 1 });
    for (let i = 0; i < 48; i += 1) h.reply.release(`${FIRST} ${FIRST} ${FIRST} ${i}`, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished, 120_000);
    const sent = h.channel.replyAudio.length;
    expect(sent * 20).toBeGreaterThan(150_000);
    const first = h.sentAt[0]!;
    // The pacing held the audio ahead of playback (10 s lookahead, segments in flight): the sends spread over the reply.
    expect(h.sentAt[h.sentAt.length - 1]! - first).toBeGreaterThan(sent * 20 - 30_000);
    for (let at = first; at < first + sent * 20 + MARGIN; at += 5_000) expect(activeAt(h, at)).toBe(true);
    expect(activeAt(h, h.due() + MARGIN - 1)).toBe(true);
    expect(activeAt(h, h.due() + MARGIN)).toBe(false);
  }, 180_000);

  it('barge-in is unchanged: an interrupted reply is not QANDEEL\'s activity at once; a held one is, whatever the bound', async () => {
    const stopped = await lostEnd(3);
    stopped.h.reply.interrupt(5_100);
    expect(activeAt(stopped.h, stopped.h.sentAt[0]!)).toBe(false);

    const held = await lostEnd(3);
    held.h.channel.reversible = true;
    expect(held.h.reply.hold(5_100)).toBe(true);
    expect(activeAt(held.h, held.h.due() + MARGIN + 60_000)).toBe(true); // the hold, not the playout, decides (Task 10)
    // Resumed a minute later: the phone plays again from the first packet not heard, and the bound counts from now.
    const resumedAt = held.h.clock.t;
    held.h.sentAt.length = 0;
    expect(held.h.reply.resume()).toBe(true);
    const resent = held.h.channel.resumes.at(-1)!;
    expect(resent.fromChunkSeq).toBe(held.sent - 3);
    expect(activeAt(held.h, resumedAt + 3 * 20 + MARGIN - 1)).toBe(true);
    expect(activeAt(held.h, resumedAt + 3 * 20 + MARGIN)).toBe(false);
  });

  it('the recovery line after the reply\'s speech is part of the bound (it plays after it)', async () => {
    const line = { id: 'CALL-R-01' as const, packets: Array.from({ length: 50 }, () => Buffer.from([0xf0, 1])) };
    const h = await exchange({ script: (text) => (text.includes('يومك') ? new SpeechSynthesisFailure('REJECTED', false, true) : null) },
      { failureLine: () => line });
    h.reply.release(FIRST, CALM);
    h.reply.release('كيف كان يومك حتى الآن؟', CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    const spoken = h.channel.replyAudio.length - 50;
    expect(spoken).toBeGreaterThan(0);
    expect(h.channel.replyAudio.slice(spoken).every((p) => p.packet[0] === 0xf0)).toBe(true);
    expect(h.due()).toBeGreaterThanOrEqual(h.sentAt[0]! + (spoken + 50) * 20); // the line's second counts after the speech
    expect(activeAt(h, h.due() + MARGIN - 1)).toBe(true);
    expect(activeAt(h, h.due() + MARGIN)).toBe(false);
  });

  it('NEGATIVE CONTROL: with the DEC-02 reading restored in place, a lost playout-end holds the reply ACTIVE for ever', async () => {
    const { h } = await lostEnd(3);
    const reply = h.reply as unknown as { closedState: unknown; held: boolean; interrupted: boolean };
    Object.defineProperty(h.reply, 'active', {
      get: () => (reply.closedState !== null ? false : reply.held ? true : !reply.interrupted && !h.reply.signal.aborted),
    });
    expect(activeAt(h, h.due() + MARGIN)).toBe(true); // the scenario above asserts false at this instant
    expect(activeAt(h, h.due() + 60 * 60_000)).toBe(true); // up to the call's 60-minute maximum
  });

  it('NEGATIVE CONTROL: with the send-time bound disabled in place, a long reply whose confirmations are lost reads as over too early', async () => {
    const h = await exchange({ charsPerChunk: 1 });
    (h.reply as unknown as { sentForPlayout: (chunkSeq: number) => void }).sentForPlayout = () => undefined;
    for (let i = 0; i < 4; i += 1) h.reply.release(`${FIRST} ${FIRST} ${i}`, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished, 60_000);
    expect(activeAt(h, h.sentAt[0]! + 1_000)).toBe(false); // the long-reply scenario asserts true here
  }, 90_000);
});
