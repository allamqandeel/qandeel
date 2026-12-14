import { LiveCallConversationBinding, type LiveCallConversation, type LiveCallReplyOutcome, type LiveCallReplyRequest } from './live-call-conversation.port';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { LiveCallTurnEngine, type CallTurnObservation } from './live-call-turn.engine';
import { CALL_RECOVERY_LINES, type CallFailureLine } from './call-failure-line';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { FakeCallRecognizer, type FakeCallLine } from './testing/fake-call-recognizer';

/**
 * RECOVERY-01 Task 11 — FINAL CALL RELIABILITY CORRECTION, over the production engine. The cases are the acceptance call
 * of 2026-12-12 (call 0886e34f), read from its own recording and exchanges:
 *   - reply #12: the phone held QANDEEL's reply for a speech onset; the person spoke below the server endpointer's level,
 *     the recognizer gave FINAL words on its own, and the endpointer never opened an utterance. No commit could come and
 *     the no-speech resume waited for those words to leave: the reply stayed held, in silence, until the person spoke
 *     again ~10 s later.
 *   - replies #1, #3, #7: short sounds held the reply (the phone cuts it at once) and it resumed only after the commit
 *     silence and the recognizer's final: 0.7–2.0 s of silence inside the reply.
 *   - reply #5: its speech failed, the recovery line was sent and the exchange closed; a short sound cut the line 240 ms in
 *     and nothing resumed it (the exchange was closed): the person waited in silence.
 */

const FRAME = 640;
const tone = (amplitude: number): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? amplitude : -amplitude, i * 2);
  return pcm;
};
const REPLY = ['أهلًا، أنا معك في هذا.', 'قل لي أكثر عن الذي حدث.'];
const LINE_PACKETS = 6;

async function until(condition: () => boolean, ms = 4_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}
const settle = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

function setup(options: { answers: Array<string | null>; failFirstReply?: boolean }) {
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
      // Reply #5: nothing of the first reply can be spoken (its speech failed): the recovery line is all it has.
      if (options.failFirstReply && requests.length === 1) return { kind: 'FAILED', failure: 'UNKNOWN', stages: {} };
      for (const piece of REPLY) {
        if (request.signal.aborted) return { kind: 'WITHHELD_TAIL', stages: {} };
        request.release(piece, { performance: plainPerformance(false), hints: [] });
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      return { kind: 'COMPLETE', stages: { first_release: 1 } };
    },
  };
  binding.bind(conversation);
  const queue = [...options.answers];
  const script = (): FakeCallLine | undefined => {
    const next = queue.shift();
    return next === null || next === undefined ? undefined : { text: next };
  };
  const recognizer = new FakeCallRecognizer(script, { finalDelayMs: 5 });
  const line = Object.fromEntries(Object.keys(CALL_RECOVERY_LINES).map((id) => [id, Array.from({ length: LINE_PACKETS }, (_, i) => Buffer.from([0xf8, i + 1]))])) as unknown as CallFailureLine;
  const synthesis = new FakeCallSynthesis();
  const engine = new LiveCallTurnEngine(store, binding, recognizer, fakeCallSynthesisRoute(synthesis), undefined, undefined, line);
  const observed: CallTurnObservation[] = [];
  engine.observe((o) => observed.push(o));
  const channel = new FakeCallTurnChannel();
  channel.reversible = true;
  channel.userEndMs = 3_600_000;
  const stream = engine.open(channel);
  let clock = 0;
  /** `loud` is speech for the endpointer; `faint` is sound below its level (a recognizer may still hear words in it). */
  const speak = async (kind: 'loud' | 'faint' | 'quiet', ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      channel.captureMs = clock;
      stream.push(kind === 'loud' ? tone(2_000) : kind === 'faint' ? tone(150) : Buffer.alloc(FRAME), clock);
      clock += 20;
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  const committed = () => channel.of('TURN_COMMITTED').filter((m) => m.role === 'USER');
  const audioOf = (callTurnIndex: number) => channel.replyAudio.filter((a) => a.callTurnIndex === callTurnIndex);
  const play = (callTurnIndex: number, chunkSeq: number) => stream.playout({ callTurnIndex, chunkSeq, playedMs: (chunkSeq + 1) * 20 });
  const interruptions = () => observed.flatMap((o) => (o.kind === 'INTERRUPTION' ? [`${o.phase}:${o.cause ?? ''}`] : []));
  const session = () => recognizer.sessions[0]!;
  /** The first turn committed and its reply sent (or, when it fails, its recovery line); returns how many packets. */
  const firstReply = async (): Promise<number> => {
    await speak('loud', 400);
    await speak('quiet', 1_000);
    await until(() => committed().length === 1);
    await until(() => store.exchanges[0]!.generation !== 'GENERATING' && audioOf(1).length >= 4);
    await settle();
    return audioOf(1).length;
  };
  return { store, channel, stream, observed, requests, synthesis, speak, committed, audioOf, play, interruptions, session, firstReply, clock: () => clock };
}

const packets = (channel: FakeCallTurnChannel) => channel.qandeel.flatMap((q) => (q.kind === 'PACKET' ? [q.clockMs] : []));

describe('RECOVERY-01 Task 11 — final call reliability (protocol v4)', () => {
  it('reply #12: words the recognizer gives while the endpointer hears no speech, during a hold, are the person\'s turn (never a held reply waiting for ever)', async () => {
    const t = setup({ answers: ['مرحبا'] });
    await t.firstReply();
    await t.play(1, 0);
    await t.play(1, 1);
    const onset = t.clock();
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: onset })).toBe('APPLIED');
    // The person speaks below the endpointer's level: it opens no utterance, and nothing else would ever commit.
    t.session().hearsWords = false;
    await t.speak('faint', 600);
    t.session().hear({ text: 'نشوف ايه بالظبط', startMs: onset + 40, endMs: onset + 580 });
    await t.speak('quiet', 1_200);
    await until(() => t.committed().length === 2);
    expect(t.requests[1]!.content).toBe('نشوف ايه بالظبط');
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:turn']);
    expect(t.channel.resumes).toEqual([]);
    // The interruption is recorded at its onset and the held reply is closed by the turn (what was heard is kept).
    await until(() => t.store.exchanges[0]!.closed !== null);
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: onset, closed: { deliveryState: 'INTERRUPTED', heardMarkMs: 40 } });
    t.stream.close();
  });

  it('reply #12 (control): words recognized during a hold that are only the reply\'s own echo (ending before the onset) are no turn: the reply plays on', async () => {
    const t = setup({ answers: ['مرحبا'] });
    const total = await t.firstReply();
    await t.play(1, 0);
    const clockStart = t.clock();
    await t.speak('quiet', 300);
    await t.play(1, 1);
    const onset = t.clock();
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: onset })).toBe('APPLIED');
    t.session().hear({ text: 'أهلًا', startMs: clockStart + 40, endMs: onset - 60 });
    await t.speak('quiet', 1_200);
    await until(() => t.channel.resumes.length === 1);
    expect(t.channel.resumes[0]).toMatchObject({ callTurnIndex: 1, fromChunkSeq: 2 });
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'RESUMED:no_turn']);
    for (let i = 2; i < total; i += 1) await t.play(1, i);
    await until(() => t.store.exchanges[0]!.closed !== null);
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'COMPLETE' });
    expect(t.committed()).toHaveLength(1);
    t.stream.close();
  });

  it('replies #1/#3/#7: a short sound with no words (a recognizer that gives words as it hears them gave none) resumes the reply once the sound ended, before the commit silence', async () => {
    const t = setup({ answers: ['مرحبا', null] });
    const total = await t.firstReply();
    await t.play(1, 0);
    await t.play(1, 1);
    t.session().hearsWords = false;
    await t.speak('loud', 100);
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: t.clock() - 100 })).toBe('APPLIED');
    await t.speak('loud', 100);
    // Half a second of silence after the sound: the endpointer's FINALIZE, before its 800 ms commit silence.
    await t.speak('quiet', 520);
    await until(() => t.channel.resumes.length === 1, 1_000);
    expect(t.channel.resumes[0]).toMatchObject({ callTurnIndex: 1, fromChunkSeq: 2 });
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'RESUMED:no_words']);
    // The utterance still ends as before: nothing recognized, no turn, and nothing is resumed twice.
    await t.speak('quiet', 600);
    await settle();
    expect(t.committed()).toHaveLength(1);
    expect(t.channel.resumes).toHaveLength(1);
    for (let i = 2; i < total; i += 1) await t.play(1, i);
    await until(() => t.store.exchanges[0]!.closed !== null);
    expect(t.store.exchanges[0]).toMatchObject({ bargeInMs: null, closed: { deliveryState: 'COMPLETE' } });
    const clocks = packets(t.channel);
    expect(clocks).toHaveLength(total);
    for (let i = 3; i < total; i += 1) expect(clocks[i]! - clocks[i - 1]!).toBe(20);
    t.stream.close();
  });

  it('a quick resume neither generates nor synthesizes again and never repeats what the phone played: it resends from the heard mark, each chunk once', async () => {
    const t = setup({ answers: ['مرحبا', null] });
    const total = await t.firstReply();
    const synthesized = t.synthesis.requests.length;
    await t.play(1, 0);
    await t.play(1, 1);
    await t.play(1, 2);
    t.session().hearsWords = false;
    await t.speak('loud', 200);
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: t.clock() - 200 })).toBe('APPLIED');
    await t.speak('quiet', 520);
    await until(() => t.channel.resumes.length === 1, 1_000);
    // Heard: chunks 0, 1, 2 (60 ms). The resume starts at chunk 3; the phone's own ledger plays the rest.
    expect(t.channel.resumes[0]).toMatchObject({ callTurnIndex: 1, fromChunkSeq: 3 });
    const resent = t.channel.replyAudio.slice(t.channel.resumes[0]!.audioBefore).filter((a) => a.callTurnIndex === 1).map((a) => a.chunkSeq);
    expect(resent).toEqual(Array.from({ length: total - 3 }, (_, i) => i + 3));
    expect(t.requests).toHaveLength(1);
    expect(t.synthesis.requests).toHaveLength(synthesized);
    t.stream.close();
  });

  it('real speech whose words the recognizer gives only after the quick resume is still the person\'s turn: no word is dropped', async () => {
    const t = setup({ answers: ['مرحبا', null] });
    await t.firstReply();
    await t.play(1, 0);
    await t.play(1, 1);
    t.session().hearsWords = false;
    const onset = t.clock();
    await t.speak('loud', 240);
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: onset })).toBe('APPLIED');
    await t.speak('quiet', 520);
    await until(() => t.channel.resumes.length === 1, 1_000);
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'RESUMED:no_words']);
    // The recognizer's words for that sound come late (its first words can take ~2.4 s): they are not lost.
    t.session().hear({ text: 'لا استنى', startMs: onset, endMs: onset + 240 });
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.requests[1]!.content).toBe('لا استنى');
    t.stream.close();
  });

  it('a short real word over the reply (the recognizer gives words for it) is never resumed early: it is the person\'s turn', async () => {
    const t = setup({ answers: ['مرحبا', 'استنى'] });
    await t.firstReply();
    await t.play(1, 0);
    await t.play(1, 1);
    await t.speak('loud', 100);
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: t.clock() - 100 })).toBe('APPLIED');
    await t.speak('loud', 300);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.requests[1]!.content).toBe('استنى');
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:turn']);
    expect(t.channel.resumes).toEqual([]);
    t.stream.close();
  });

  it('reply #5: a short sound that cuts the recovery line after the exchange closed holds it; no turn follows and the line plays on from where it was cut', async () => {
    const t = setup({ answers: ['مرحبا', null], failFirstReply: true });
    expect(await t.firstReply()).toBe(LINE_PACKETS);
    await until(() => t.store.exchanges[0]!.closed !== null);
    expect(t.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'FAILED' });
    await t.play(1, 0);
    await t.play(1, 1);
    const sent = t.channel.replyAudio.length;
    await t.speak('loud', 100);
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: t.clock() - 100 })).toBe('APPLIED');
    expect(t.interruptions()).toEqual(['PROVISIONAL:']);
    await t.speak('loud', 200);
    await t.speak('quiet', 1_000);
    await until(() => t.channel.resumes.length === 1);
    expect(t.channel.resumes[0]).toMatchObject({ callTurnIndex: 1, fromChunkSeq: 2 });
    // Exactly the line's packets not heard follow, once, with their own chunkSeq; nothing is asked of the brain again.
    expect(t.channel.replyAudio.slice(sent).map((a) => [a.callTurnIndex, a.chunkSeq])).toEqual(Array.from({ length: LINE_PACKETS - 2 }, (_, i) => [1, i + 2]));
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'RESUMED:no_turn']);
    expect(t.requests).toHaveLength(1);
    // The QANDEEL track: every line packet once, in order; the hold is a gap; the rest of the line is where it was heard.
    for (let i = 2; i < LINE_PACKETS; i += 1) await t.play(1, i);
    const clocks = packets(t.channel);
    expect(clocks).toHaveLength(LINE_PACKETS);
    expect(clocks[2]! - clocks[1]!).toBeGreaterThan(1_000);
    for (let i = 3; i < LINE_PACKETS; i += 1) expect(clocks[i]! - clocks[i - 1]!).toBe(20);
    expect(t.store.exchanges[0]!.bargeInMs).toBeNull();
    t.stream.close();
  });

  it('reply #5 (control): when the person does speak over the recovery line, it is their turn and the line is not resumed', async () => {
    const t = setup({ answers: ['مرحبا', 'ألو'], failFirstReply: true });
    await t.firstReply();
    await t.play(1, 0);
    await t.speak('loud', 100);
    expect(await t.stream.bargeIn({ callTurnIndex: 1, captureMs: t.clock() - 100 })).toBe('APPLIED');
    await t.speak('loud', 300);
    await t.speak('quiet', 1_000);
    await until(() => t.committed().length === 2);
    expect(t.requests[1]!.content).toBe('ألو');
    expect(t.interruptions()).toEqual(['PROVISIONAL:', 'CONFIRMED:turn']);
    expect(t.channel.resumes).toEqual([]);
    t.stream.close();
  });
});
