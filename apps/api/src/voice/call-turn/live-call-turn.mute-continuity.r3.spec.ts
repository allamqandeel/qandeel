import { LiveCallConversationBinding, type LiveCallConversation, type LiveCallReplyOutcome, type LiveCallReplyRequest } from './live-call-conversation.port';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { LiveCallTurnEngine, type CallTurnObservation } from './live-call-turn.engine';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { FakeCallRecognizer, type FakeCallLine } from './testing/fake-call-recognizer';

/**
 * R3 WP1 (the real iPhone call of 2026-12-30) — a reply never waits for the microphone of a muted phone. Four of the
 * call's five mutes left ANDEEL silent for 2.3 – 3.3 s: the reply was held for an onset, and every decision about a held
 * reply is taken on an uplink frame, which a muted phone does not send.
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
  const recognizer = new FakeCallRecognizer(heardAs(answers), { finalDelayMs: 5 });
  const engine = new LiveCallTurnEngine(store, binding, recognizer, fakeCallSynthesisRoute(synthesis), undefined, undefined, null);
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
  return { store, recognizer, channel, stream, synthesis, observed, requests, speak, utter, committed, audioOf, play, interruptions, firstReply, onset, clock: () => clock };
}

const packets = (channel: FakeCallTurnChannel) => channel.andeel.flatMap((q) => (q.kind === 'PACKET' ? [q.clockMs] : []));

describe('R3 WP1 — a held reply and MUTE', () => {
  it('a sound that is not a turn, then MUTE: the reply plays on at once from the first packet not heard, each once, without one more uplink frame', async () => {
    const t = setup(['مرحبا', null]);
    const total = await t.firstReply();
    await t.play(1, 0);
    await t.play(1, 1);
    const synthesized = t.synthesis.requests.length;
    await t.onset();
    await t.speak('loud', 100);
    t.stream.uplinkMuted!(true);
    await until(() => t.channel.resumes.length === 1, 500);
    const [resume] = t.channel.resumes;
    expect(resume).toMatchObject({ callTurnIndex: 1, fromChunkSeq: 2 });
    expect(t.channel.replyAudio.slice(resume!.audioBefore).map((a) => a.chunkSeq)).toEqual(Array.from({ length: total - 2 }, (_, i) => i + 2));
    for (let i = 2; i < total; i += 1) await t.play(1, i);
    await until(() => t.channel.of('REPLY_END').length === 1);
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: null, closed: { deliveryState: 'COMPLETE', heardMarkMs: total * 20 } });
    expect(packets(t.channel)).toHaveLength(total);
    expect(t.interruptions()).toEqual(['PROVISIONAL:', expect.stringMatching(/^RESUMED:/u)]);
    expect(t.synthesis.requests).toHaveLength(synthesized);
    expect(t.committed()).toHaveLength(1);
    t.stream.close();
  });

  it('an onset that reaches the server after the MUTE (an older phone, or one on its way): the reply plays on at once, every time', async () => {
    const t = setup(['مرحبا']);
    await t.firstReply();
    await t.play(1, 0);
    t.stream.uplinkMuted!(true);
    for (let n = 1; n <= 3; n += 1) {
      expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: t.clock() + 200 * n })).toBe('APPLIED');
      await until(() => t.channel.resumes.length === n, 200);
      await t.play(1, n);
    }
    expect(t.interruptions().filter((x) => x === 'RESUMED:muted')).toHaveLength(3);
    expect(t.committed()).toHaveLength(1);
    t.stream.close();
  });

  it('they said words over the reply and then muted: it is their turn at once, and the reply they stopped never comes back', async () => {
    const t = setup(['مرحبا', 'خلاص وقف كده']);
    await t.firstReply();
    await t.play(1, 0);
    await t.onset();
    await t.speak('loud', 400);
    t.stream.uplinkMuted!(true);
    await until(() => t.committed().length === 2, 1_000);
    expect(t.store.commits[1]).toMatchObject({ content: 'خلاص وقف كده' });
    expect(t.store.exchanges[0]).toMatchObject({ closed: { deliveryState: 'INTERRUPTED', heardMarkMs: 20 } });
    expect(t.channel.resumes).toEqual([]);
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:turn']);
    await until(() => t.audioOf(2).length > 0); // the answer to it is spoken while they are muted
    t.stream.close();
  });

  it('NEGATIVE: a reply stopped by a typed message is not brought back by a MUTE', async () => {
    const t = setup(['مرحبا']);
    await t.firstReply();
    await t.play(1, 0);
    await t.onset();
    const typed = t.stream.textTurn({ clientTurnId: '00000000-0000-4000-8000-0000000000e1', text: 'سؤال تاني' });
    t.stream.uplinkMuted!(true);
    await typed;
    await settle();
    expect(t.channel.resumes).toEqual([]);
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED' });
    t.stream.close();
  });

  it('NEGATIVE: unmuted, nothing changes: an interruption still waits for the words, and stops the reply', async () => {
    const t = setup(['مرحبا', 'لا استنى']);
    await t.firstReply();
    await t.play(1, 0);
    t.stream.uplinkMuted!(true);
    t.stream.uplinkMuted!(false);
    await t.onset();
    await settle();
    expect(t.channel.resumes).toEqual([]);
    await t.speak('loud', 300);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:turn']);
    t.stream.close();
  });
});

describe('R3 WP1 — the MUTE ends what the person was saying (Product Owner, 2026-12-30)', () => {
  it('they speak and mute at once, with no silence sent: their words are the turn and are answered while they are muted', async () => {
    const t = setup(['عايز أسألك عن بكرة']);
    await t.speak('loud', 400);
    const said = t.clock();
    t.stream.uplinkMuted!(true);
    await until(() => t.committed().length === 1, 1_000);
    expect(t.store.commits[0]).toMatchObject({ content: 'عايز أسألك عن بكرة' });
    await until(() => t.audioOf(1).length > 0);
    expect(t.clock()).toBe(said); // not one more frame was sent
    t.stream.uplinkMuted!(false);
    await t.speak('quiet', 1_000);
    await settle();
    expect(t.committed()).toHaveLength(1); // the same words never make a second turn
    t.stream.close();
  });

  it('words said too softly for the VAD, with ANDEEL silent: they are the turn at the MUTE, and are not lost', async () => {
    const t = setup([null]);
    await t.speak('quiet', 400);
    t.recognizer.sessions[0]!.hear({ text: 'كلام هادئ', startMs: 100, endMs: 300 });
    await settle(20);
    t.stream.uplinkMuted!(true);
    await until(() => t.committed().length === 1, 1_000);
    await settle();
    expect(t.store.commits.map((c) => c.content)).toEqual(['كلام هادئ']);
    t.stream.close();
  });

  it('a pause already under way when they mute: one turn, not two', async () => {
    const t = setup(['مرحبا', 'لا يُطلب']);
    await t.speak('loud', 400);
    await t.speak('quiet', 600); // the recognizer was asked for its final; the commit silence has not passed
    t.stream.uplinkMuted!(true);
    await until(() => t.committed().length === 1, 1_000);
    await settle();
    expect(t.store.commits).toHaveLength(1);
    expect(t.store.commits[0]).toMatchObject({ content: 'مرحبا' });
    t.stream.close();
  });

  it('nothing said before the MUTE, silence or a sound with no words: no turn and no reply', async () => {
    const t = setup([null]);
    await t.speak('quiet', 400);
    t.stream.uplinkMuted!(true);
    t.stream.uplinkMuted!(false);
    await t.speak('loud', 300);
    t.stream.uplinkMuted!(true);
    await settle();
    expect(t.committed()).toEqual([]);
    expect(t.requests).toEqual([]);
    expect(t.channel.replyAudio).toEqual([]);
    t.stream.close();
  });

  it('muting while ANDEEL speaks, silent or after a sound with no words: the reply plays on whole and nothing new starts', async () => {
    const t = setup(['مرحبا', null]);
    const total = await t.firstReply();
    await t.play(1, 0);
    t.stream.uplinkMuted!(true);
    t.stream.uplinkMuted!(false);
    await t.speak('loud', 200);
    t.stream.uplinkMuted!(true);
    await settle();
    for (let i = 1; i < total; i += 1) await t.play(1, i);
    await until(() => t.channel.of('REPLY_END').length === 1);
    expect(t.store.exchanges[0]).toMatchObject({ closed: { deliveryState: 'COMPLETE', heardMarkMs: total * 20 } });
    expect(t.interruptions()).toEqual([]);
    expect(t.committed()).toHaveLength(1);
    t.stream.close();
  });

  it('unmuted before the final came and still speaking: one turn, committed at their silence', async () => {
    const t = setup(['أول الكلام', 'وآخره']);
    await t.speak('loud', 400);
    t.stream.uplinkMuted!(true);
    t.stream.uplinkMuted!(false);
    await t.speak('loud', 200);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 1);
    await settle();
    expect(t.committed()).toHaveLength(1);
    expect(t.store.commits[0]!.content).toContain('أول الكلام');
    t.stream.close();
  });
});
