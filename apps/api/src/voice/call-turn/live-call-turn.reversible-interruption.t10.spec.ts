import { LiveCallConversationBinding, type LiveCallConversation, type LiveCallReplyOutcome, type LiveCallReplyRequest } from './live-call-conversation.port';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { FALSE_NUMERIC_MAX_SPEECH_MS, LiveCallTurnEngine, type CallTurnObservation } from './live-call-turn.engine';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { FakeCallRecognizer, type FakeCallLine } from './testing/fake-call-recognizer';

/**
 * RECOVERY-01 Task 10 (QRE-02) — the reversible interruption, over the production engine (the Product Owner's "Silent Reply
 * Reliability — Final PO Correction Authorization", §4 cases 1 – 8). REAL-03 exchange #5: a 0.3 s sound cut QANDEEL's reply,
 * nothing was recognized, no turn followed, and both sides waited 15 s. Towards a phone that can resume (protocol v4) the
 * onset now HOLDS the reply; what the sound becomes decides: a turn stops it for good, nothing lets it play on.
 */

const FRAME = 640;
const loud = (): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2);
  return pcm;
};
const quiet = (): Buffer => Buffer.alloc(FRAME);
const REPLY = ['أهلًا، أنا معك في هذا.', 'قل لي أكثر عن الذي حدث.'];

async function until(condition: () => boolean, ms = 4_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}
const settle = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

/** What each utterance end is recognized as, in order: words, or `null` for nothing (a sound that is not speech). */
function heardAs(answers: Array<string | null>): () => FakeCallLine | undefined {
  const queue = [...answers];
  return () => {
    const next = queue.shift();
    return next === null || next === undefined ? undefined : { text: next };
  };
}

function setup(answers: Array<string | null>, reversible = true) {
  const store = new InMemoryCallTurnStore();
  const binding = new LiveCallConversationBinding();
  const requests: LiveCallReplyRequest[] = [];
  const conversation: LiveCallConversation = {
    settleSafety: async (request) => {
      await request.storeSafety('ALLOW');
    },
    reply: async (request): Promise<LiveCallReplyOutcome> => {
      requests.push(request);
      await request.storeSafety('ALLOW');
      for (const piece of REPLY) {
        if (request.signal.aborted) return { kind: 'WITHHELD_TAIL', stages: {} };
        request.release(piece, { performance: plainPerformance(false), hints: [] });
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      return { kind: 'COMPLETE', stages: { first_release: 1 } };
    },
  };
  binding.bind(conversation);
  const synthesis = new FakeCallSynthesis();
  const engine = new LiveCallTurnEngine(store, binding, new FakeCallRecognizer(heardAs(answers), { finalDelayMs: 5 }), fakeCallSynthesisRoute(synthesis), undefined, undefined, null);
  const observed: CallTurnObservation[] = [];
  engine.observe((o) => observed.push(o));
  const channel = new FakeCallTurnChannel();
  channel.reversible = reversible;
  channel.userEndMs = 3_600_000;
  const stream = engine.open(channel);
  let clock = 0;
  const speak = async (kind: 'loud' | 'quiet', ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      channel.captureMs = clock;
      stream.push(kind === 'loud' ? loud() : quiet(), clock);
      clock += 20;
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  const utter = async () => {
    await speak('loud', 400);
    await speak('quiet', 1_000);
  };
  const committed = () => channel.of('TURN_COMMITTED').filter((m) => m.role === 'USER');
  const audioOf = (callTurnIndex: number) => channel.replyAudio.filter((a) => a.callTurnIndex === callTurnIndex);
  const play = (callTurnIndex: number, chunkSeq: number) => stream.playout({ callTurnIndex, chunkSeq, playedMs: (chunkSeq + 1) * 20 });
  const interruptions = () => observed.flatMap((o) => (o.kind === 'INTERRUPTION' ? [`${o.phase}:${o.cause ?? ''}`] : []));
  /** The first turn committed and its whole reply produced and sent; returns how many packets it has. */
  const firstReply = async (): Promise<number> => {
    await utter();
    await until(() => committed().length === 1);
    await until(() => store.exchanges[0]!.generation !== 'GENERATING' && audioOf(1).length >= 4);
    await settle();
    return audioOf(1).length;
  };
  /** The phone's cut: its final heard mark was sent (by `play`), then BARGE_IN at the onset. */
  const onset = async () => {
    await speak('loud', 100);
    return stream.bargeIn({ callTurnIndex: 1, captureMs: clock - 100 });
  };
  return { store, channel, stream, synthesis, observed, requests, speak, utter, committed, audioOf, play, interruptions, firstReply, onset, clock: () => clock };
}

const packets = (channel: FakeCallTurnChannel) => channel.qandeel.flatMap((q) => (q.kind === 'PACKET' ? [q.clockMs] : []));

describe('RECOVERY-01 Task 10 — reversible interruption (protocol v4)', () => {
  it('(1)(2) a brief sound that is not a turn: QANDEEL is held, then resumes from what was heard and plays to its end; nothing is said twice, nothing is asked of the brain or the voice again', async () => {
    const t = setup(['مرحبا', null]);
    const total = await t.firstReply();
    await t.play(1, 0);
    await t.play(1, 1);
    const synthesized = t.synthesis.requests.length;
    expect(await t.onset()).toBe('APPLIED');
    // Held: nothing is recorded as a barge-in, nothing closes, the reply is not aborted.
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: null, closed: null });
    expect(t.requests[0]!.signal.aborted).toBe(false);
    await t.speak('loud', 200);
    await t.speak('quiet', 1_000);
    await until(() => t.channel.resumes.length === 1);
    // REPLY_RESUME names the first packet not heard, and exactly those packets follow, once, with their own chunkSeq.
    const [resume] = t.channel.resumes;
    expect(resume).toMatchObject({ callTurnIndex: 1, fromChunkSeq: 2 });
    expect(t.channel.replyAudio.slice(resume!.audioBefore).map((a) => [a.callTurnIndex, a.chunkSeq, a.offsetMs]))
      .toEqual(Array.from({ length: total - 2 }, (_, i) => [1, i + 2, (i + 2) * 20]));
    for (let i = 2; i < total; i += 1) await t.play(1, i);
    await until(() => t.channel.of('REPLY_END').some((e) => e.callTurnIndex === 1));
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: null, closed: { deliveryState: 'COMPLETE', heardMarkMs: total * 20 } });
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'RESUMED:no_turn']);
    expect(t.committed()).toHaveLength(1);
    expect(t.requests).toHaveLength(1);
    expect(t.synthesis.requests.length).toBe(synthesized);
    // The QANDEEL track holds every packet once, in order, with the suspension as a gap (what was heard, when it was heard).
    const clocks = packets(t.channel);
    expect(clocks).toHaveLength(total);
    expect(clocks[2]! - clocks[1]!).toBeGreaterThan(1_000);
    for (let i = 3; i < total; i += 1) expect(clocks[i]! - clocks[i - 1]!).toBe(20);
    expect(t.observed.some((o) => o.kind === 'REPLY_UNHEARD')).toBe(false);
    t.stream.close();
  });

  it('(3) a genuine interruption: QANDEEL yields at once, the person\'s words are the next turn, the reply closes INTERRUPTED with its onset and never resumes', async () => {
    const t = setup(['مرحبا', 'لا استنى، عندي سؤال']);
    await t.firstReply();
    await t.play(1, 0);
    const sent = t.audioOf(1).length;
    expect(await t.onset()).toBe('APPLIED');
    const at = t.clock() - 100;
    await t.speak('loud', 600);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: at, closed: { deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN', heardMarkMs: 20 } });
    expect(t.store.commits[1]).toMatchObject({ content: 'لا استنى، عندي سؤال', anchorStartMs: at });
    expect(t.channel.resumes).toEqual([]);
    expect(t.audioOf(1)).toHaveLength(sent);
    expect(t.requests[0]!.signal.aborted).toBe(true);
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:turn']);
    await until(() => t.audioOf(2).length > 0);
    t.stream.close();
  });

  it('(4) a brief sound followed by continued speech before the commit silence: one turn, no resumption in between', async () => {
    const t = setup(['مرحبا', 'آه بس أنا قصدي حاجة تانية']);
    await t.firstReply();
    await t.play(1, 0);
    expect(await t.onset()).toBe('APPLIED');
    await t.speak('loud', 200);
    await t.speak('quiet', 400);
    await t.speak('loud', 500);
    expect(t.channel.resumes).toEqual([]);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.channel.resumes).toEqual([]);
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED' });
    t.stream.close();
  });

  it('(4)(6) a sound, the reply resumes, then the person really interrupts: the second onset holds it again and their turn stops it; no packet is sent after it', async () => {
    const t = setup(['مرحبا', null, 'طيب اسمعني']);
    const total = await t.firstReply();
    await t.play(1, 0);
    expect(await t.onset()).toBe('APPLIED');
    await t.speak('loud', 200);
    await t.speak('quiet', 1_000);
    await until(() => t.channel.resumes.length === 1);
    await t.play(1, 1);
    await t.play(1, 2);
    const sent = t.channel.replyAudio.length;
    expect(await t.onset()).toBe('APPLIED');
    const at = t.clock() - 100;
    await t.speak('loud', 500);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.channel.resumes).toHaveLength(1);
    expect(t.channel.replyAudio.filter((a) => a.callTurnIndex === 1)).toHaveLength(sent);
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: at, closed: { deliveryState: 'INTERRUPTED', heardMarkMs: 60 } });
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'RESUMED:no_turn', 'PROVISIONAL:', 'CONFIRMED:turn']);
    expect(total).toBeGreaterThan(3);
    t.stream.close();
  });

  it('(5) a false detection (the phone reports an onset, the server hears no speech at all): the reply resumes once the commit silence has passed', async () => {
    const t = setup(['مرحبا']);
    const total = await t.firstReply();
    await t.play(1, 0);
    await t.play(1, 1);
    await t.play(1, 2);
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: t.clock() })).toBe('APPLIED');
    await t.speak('quiet', 700);
    expect(t.channel.resumes).toEqual([]);
    await t.speak('quiet', 200);
    await until(() => t.channel.resumes.length === 1);
    expect(t.channel.resumes[0]).toMatchObject({ callTurnIndex: 1, fromChunkSeq: 3 });
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'RESUMED:no_speech']);
    for (let i = 3; i < total; i += 1) await t.play(1, i);
    await until(() => t.store.exchanges[0]!.closed !== null);
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'COMPLETE' });
    t.stream.close();
  });

  it('(6) repeated brief sounds: each holds and resumes; every packet reaches the track exactly once, in order, never overlapping', async () => {
    const t = setup(['مرحبا', null, null, null]);
    const total = await t.firstReply();
    let heard = 0;
    for (let round = 0; round < 3 && heard + 1 < total; round += 1) {
      await t.play(1, heard);
      heard += 1;
      expect(await t.onset()).toBe('APPLIED');
      await t.speak('loud', 200);
      await t.speak('quiet', 1_000);
      await until(() => t.channel.resumes.length === round + 1);
      expect(t.channel.resumes[round]).toMatchObject({ callTurnIndex: 1, fromChunkSeq: heard });
    }
    for (let i = heard; i < total; i += 1) await t.play(1, i);
    await until(() => t.store.exchanges[0]!.closed !== null);
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: null, closed: { deliveryState: 'COMPLETE', heardMarkMs: total * 20 } });
    const clocks = packets(t.channel);
    expect(clocks).toHaveLength(total);
    for (let i = 1; i < total; i += 1) expect(clocks[i]!).toBeGreaterThanOrEqual(clocks[i - 1]! + 20);
    expect(t.committed()).toHaveLength(1);
    t.stream.close();
  });

  it('(7) the connection goes while the reply is held: the interruption becomes final with its onset recorded, nothing resumes, nothing is left running', async () => {
    const t = setup(['مرحبا', null]);
    await t.firstReply();
    await t.play(1, 0);
    expect(await t.onset()).toBe('APPLIED');
    const at = t.clock() - 100;
    await t.stream.drain();
    t.stream.close();
    await settle(200);
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: at, closed: null, safety: 'ALLOW' });
    expect(t.channel.resumes).toEqual([]);
    expect(t.requests[0]!.signal.aborted).toBe(true);
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:closing']);
    // The call ending at once (no drain) is as safe.
    const u = setup(['مرحبا', null]);
    await u.firstReply();
    await u.play(1, 0);
    expect(await u.onset()).toBe('APPLIED');
    u.stream.close();
    await settle(1_200);
    expect(u.channel.resumes).toEqual([]);
    expect(u.requests[0]!.signal.aborted).toBe(true);
  });

  it('(7) a typed message while the reply is held stops it for good', async () => {
    const t = setup(['مرحبا', null]);
    await t.firstReply();
    await t.play(1, 0);
    expect(await t.onset()).toBe('APPLIED');
    const verdict = await t.stream.textTurn({ clientTurnId: '00000000-0000-4000-8000-00000000aa01', text: 'رسالة مكتوبة' });
    expect(verdict).toEqual({ kind: 'COMMITTED' });
    await t.speak('quiet', 1_200);
    expect(t.channel.resumes).toEqual([]);
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED' });
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:text']);
    t.stream.close();
  });

  it('(8) a phone that cannot resume (v1 – v3): the barge-in is final at once, exactly as before', async () => {
    const t = setup(['مرحبا', null], false);
    await t.firstReply();
    await t.play(1, 0);
    expect(await t.onset()).toBe('APPLIED');
    expect(t.store.exchanges[0]!.bargeInMs).not.toBeNull();
    expect(t.requests[0]!.signal.aborted).toBe(true);
    await t.speak('loud', 200);
    await t.speak('quiet', 1_000);
    await settle(100);
    expect(t.channel.resumes).toEqual([]);
    expect(t.interruptions()).toEqual([]);
    t.stream.close();
  });
});

/**
 * RECOVERY-01 Task 10 — the recurring false numeric transcription ("Final Interruption Correction"). The three recorded
 * incidents, as the recognizer returned them: one FINAL "0." (band HIGH) for a voiced sound of 300 ms (call 2adf440c #20),
 * 320 ms (REAL-03 540cf340 #6) and 240 ms (ef295053 #10). Only the third was made over a reply that was still playing; the
 * first came 1.1 s after QANDEEL's reply had played out, the second after a reply an older phone had already cut for good.
 */
const INCIDENTS = [['2adf440c #20', 300], ['540cf340 #6 (REAL-03)', 320], ['ef295053 #10', 240]] as const;

describe('RECOVERY-01 Task 10 — false numeric transcription inside the reversible interruption', () => {
  const numeric = (t: ReturnType<typeof setup>) => t.observed.flatMap((o) => (o.kind === 'FALSE_NUMERIC' ? [o] : []));
  /** The sound: `ms` of voice, cut by the phone 100 ms in (BARGE_IN), then silence to the commit. */
  const sound = async (t: ReturnType<typeof setup>, ms: number, bargeIn = true) => {
    if (bargeIn) expect(await t.onset()).toBe('APPLIED');
    await t.speak('loud', bargeIn ? ms - 100 : ms);
    await t.speak('quiet', 1_000);
  };

  it.each(INCIDENTS)('incident %s (%i ms, "0." HIGH) over QANDEEL\'s reply: not a turn; the held reply resumes from what was heard with the audio already produced, and the recognition is kept', async (_name, ms) => {
    const t = setup(['مرحبا', '0.']);
    const total = await t.firstReply();
    await t.play(1, 0);
    await t.play(1, 1);
    const synthesized = t.synthesis.requests.length;
    const startMs = t.clock();
    await sound(t, ms);
    await until(() => t.channel.resumes.length === 1);
    expect(t.channel.resumes[0]).toMatchObject({ callTurnIndex: 1, fromChunkSeq: 2 });
    expect(t.channel.replyAudio.slice(t.channel.resumes[0]!.audioBefore).map((a) => a.chunkSeq)).toEqual(Array.from({ length: total - 2 }, (_, i) => i + 2));
    for (let i = 2; i < total; i += 1) await t.play(1, i);
    await until(() => t.channel.of('REPLY_END').some((e) => e.callTurnIndex === 1));
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: null, closed: { deliveryState: 'COMPLETE', heardMarkMs: total * 20 } });
    expect(t.committed()).toHaveLength(1);
    expect(t.requests).toHaveLength(1);
    expect(t.synthesis.requests.length).toBe(synthesized);
    expect(packets(t.channel)).toHaveLength(total);
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'RESUMED:false_numeric']);
    // The original recognition, whole, for diagnosis.
    expect(numeric(t)).toEqual([expect.objectContaining({ outcome: 'resumed', callTurnIndex: 1, text: '0.', band: 'HIGH', startMs, speechMs: ms })]);
    t.stream.close();
  });

  it('the same sound the phone never cut (no BARGE_IN): not a turn, and the reply simply plays on, once', async () => {
    const t = setup(['مرحبا', '0.']);
    const total = await t.firstReply();
    await t.play(1, 0);
    await sound(t, 240, false);
    await until(() => numeric(t).length === 1);
    expect(numeric(t)[0]).toMatchObject({ outcome: 'reply_continued', callTurnIndex: 1, text: '0.', speechMs: 240 });
    for (let i = 1; i < total; i += 1) await t.play(1, i);
    await until(() => t.channel.of('REPLY_END').some((e) => e.callTurnIndex === 1));
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'COMPLETE' });
    expect(t.committed()).toHaveLength(1);
    expect(t.channel.resumes).toEqual([]);
    expect(t.audioOf(1)).toHaveLength(total);
    t.stream.close();
  });

  it('NEGATIVE — a numeric answer while QANDEEL is silent is the person\'s turn (incident 2adf440c #20 as recorded: after the reply had played out)', async () => {
    const t = setup(['مرحبا', '0.']);
    const total = await t.firstReply();
    for (let i = 0; i < total; i += 1) await t.play(1, i);
    await until(() => t.channel.of('REPLY_END').some((e) => e.callTurnIndex === 1));
    await sound(t, 300, false);
    await until(() => t.committed().length === 2);
    expect(t.store.commits[1]).toMatchObject({ content: '0.' });
    expect(numeric(t)).toEqual([expect.objectContaining({ outcome: 'kept_turn', callTurnIndex: null, text: '0.' })]);
    t.stream.close();
  });

  it('NEGATIVE — over a reply that cannot be taken up again (an older phone, as REAL-03 #6 was recorded) it stays a turn: nothing is dropped into silence', async () => {
    const t = setup(['مرحبا', '0.'], false);
    await t.firstReply();
    await t.play(1, 0);
    await sound(t, 320);
    await until(() => t.committed().length === 2);
    expect(t.store.commits[1]).toMatchObject({ content: '0.' });
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED' });
    expect(numeric(t)).toEqual([expect.objectContaining({ outcome: 'kept_turn' })]);
    t.stream.close();
  });

  it.each([
    ['a numeral spoken for as long as the threshold', '5.', FALSE_NUMERIC_MAX_SPEECH_MS],
    ['a longer numeric answer', '25', 600],
    ['a numeral with a word', 'لا 3', 300],
    ['a short word that is not a numeral', 'لا', 240],
    ['an Arabic-Indic numeral spoken at length', '٧', 500],
  ] as const)('NEGATIVE — %s over the reply is a genuine interruption: the turn is committed and answered, the reply does not resume', async (_name, text, ms) => {
    const t = setup(['مرحبا', text]);
    await t.firstReply();
    await t.play(1, 0);
    await sound(t, ms);
    await until(() => t.committed().length === 2);
    expect(t.store.commits[1]).toMatchObject({ content: text });
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN' });
    expect(t.channel.resumes).toEqual([]);
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:turn']);
    expect(numeric(t).filter((o) => o.outcome !== 'kept_turn')).toEqual([]);
    await until(() => t.audioOf(2).length > 0);
    t.stream.close();
  });

  it('speech after the resumed reply is heard as always: the false numeral is set aside, the person\'s next words interrupt and are the next turn', async () => {
    const t = setup(['مرحبا', '0.', 'استنى، عندي سؤال']);
    await t.firstReply();
    await t.play(1, 0);
    await sound(t, 240);
    await until(() => t.channel.resumes.length === 1);
    await t.play(1, 1);
    expect(await t.onset()).toBe('APPLIED');
    await t.speak('loud', 600);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.store.commits[1]).toMatchObject({ content: 'استنى، عندي سؤال' });
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED', heardMarkMs: 40 });
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'RESUMED:false_numeric', 'PROVISIONAL:', 'CONFIRMED:turn']);
    expect(t.channel.resumes).toHaveLength(1);
    t.stream.close();
  });

  it('a false numeral joined by continued speech before the commit silence is one turn, whole (nothing of it is dropped)', async () => {
    const t = setup(['مرحبا', '0. لا استنى']);
    await t.firstReply();
    await t.play(1, 0);
    expect(await t.onset()).toBe('APPLIED');
    await t.speak('loud', 140);
    await t.speak('quiet', 400);
    await t.speak('loud', 500);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.store.commits[1]).toMatchObject({ content: '0. لا استنى' });
    expect(t.channel.resumes).toEqual([]);
    t.stream.close();
  });
});
