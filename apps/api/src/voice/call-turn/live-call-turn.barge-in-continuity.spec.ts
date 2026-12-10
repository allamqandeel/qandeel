import { LiveCallConversationBinding, type LiveCallConversation, type LiveCallReplyOutcome, type LiveCallReplyRequest } from './live-call-conversation.port';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { BARGE_IN_FOLLOW_MS, LiveCallTurnEngine, type CallTurnObservation } from './live-call-turn.engine';
import { LiveCallAnalysisSignal, type LiveCallAnalysisKick } from './live-call-analysis.signal';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { FakeCallRecognizer, numberedCallLines, type FakeCallLine, type FakeCallScript } from './testing/fake-call-recognizer';
import type { LiveCallSpeechStream } from '../call/live-call-speech.port';

/**
 * VOICE-RECOVERY (RECOVERY-01 step 8) — QAN-BL-VOICE-11: "after a barge-in the USER half is CLAIMED but never PERMITted
 * and no turn commits until a server restart" (LIVE-KNOWLEDGE-MOTION-01 HONOR P6).
 *
 * The demonstrated cause is not the call's turn lifecycle: the proof server's scripted recognizer answered each utterance
 * end with the next of 400 numbered lines, counted across every session of the process. Line 400 was exchange 175's turn;
 * every later finalize() was ANSWERED with no FINAL words, which the engine rightly takes as "nothing recognized" (no turn).
 * The counter lives in the process, so a reconnect and a new call went on answering nothing; a restart reset it. The same
 * cut recurred, without any barge-in, at the 400th line of the next server run.
 *
 * The first block reproduces that signature with the REAL engine and proves the corrected proof source; the rest prove the
 * engine's barge-in continuity (scenarios 1 – 10 of the recovery order).
 */

const FRAME = 640;
const loud = (): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2);
  return pcm;
};
const quiet = (): Buffer => Buffer.alloc(FRAME);
const REPLY = ['أهلًا، أنا معك.', 'قل لي أكثر.'];

async function until(condition: () => boolean, ms = 4_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}
const settle = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));

/** The proof's way of answering: a list read in order by whichever session asks, shared by the process. */
function shared(lines: Array<string | FakeCallLine>): () => FakeCallLine | undefined {
  const queue = lines.map((line) => (typeof line === 'string' ? { text: line } : line));
  return () => queue.shift();
}

function replying(requests: LiveCallReplyRequest[]): LiveCallConversation {
  return {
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
}

/** One process: the engine (a singleton in production) over one call authority and one recognizer. */
function process_(options: { recognizer: FakeCallRecognizer; store?: InMemoryCallTurnStore; synthesis?: FakeCallSynthesis; analysis?: LiveCallAnalysisSignal }) {
  const store = options.store ?? new InMemoryCallTurnStore();
  const binding = new LiveCallConversationBinding();
  const requests: LiveCallReplyRequest[] = [];
  binding.bind(replying(requests));
  const engine = new LiveCallTurnEngine(store, binding, options.recognizer, fakeCallSynthesisRoute(options.synthesis ?? new FakeCallSynthesis()), undefined, options.analysis, null);
  const observed: Array<CallTurnObservation & { readonly t: number }> = [];
  engine.observe((o) => observed.push({ ...o, t: Date.now() }));
  const count = (kind: CallTurnObservation['kind'], extra: (o: CallTurnObservation) => boolean = () => true) => observed.filter((o) => o.kind === kind && extra(o)).length;
  return { store, requests, engine, observed, count };
}

/** One connection of a call: its channel, its stream, and its uplink on the call's clock (continued across connections). */
function connect(p: ReturnType<typeof process_>, options: { epoch?: number; startClock?: number; callId?: string; sessionId?: string } = {}) {
  const channel = new FakeCallTurnChannel(undefined, options.callId, options.sessionId, options.epoch ?? 1);
  channel.userEndMs = 3_600_000;
  const stream: LiveCallSpeechStream = p.engine.open(channel);
  let clock = options.startClock ?? 0;
  const speak = async (kind: 'loud' | 'quiet', ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      channel.captureMs = clock;
      stream.push(kind === 'loud' ? loud() : quiet(), clock);
      clock += 20;
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  /** An utterance and the commit silence after it. */
  const utter = async () => {
    await speak('loud', 400);
    await speak('quiet', 1_000);
  };
  const committed = () => channel.of('TURN_COMMITTED').filter((m) => m.role === 'USER');
  const audioOf = (callTurnIndex: number) => channel.replyAudio.filter((a) => a.callTurnIndex === callTurnIndex);
  const play = (callTurnIndex: number, chunkSeq: number) => stream.playout({ callTurnIndex, chunkSeq, playedMs: (chunkSeq + 1) * 20 });
  return { channel, stream, speak, utter, committed, audioOf, play, clock: () => clock };
}

describe('QAN-BL-VOICE-11 — the P6 stall: its demonstrated cause and its correction', () => {
  it('P6 reproduced: a shared line source that has run out makes every later utterance FINAL_ACCEPTED + COMMIT_SILENCE and never COMMITTED, through a barge-in, a dropped connection and a new call; a fresh process commits at once', async () => {
    // As the proof server's 400 numbered lines, counted across the process (here 3, so the run is short).
    const recognizer = new FakeCallRecognizer(shared(['أول جملة', 'تاني جملة', 'آخر جملة']), { finalDelayMs: 5 });
    const p = process_({ recognizer });
    const a = connect(p);
    for (let i = 1; i <= 3; i += 1) {
      await a.utter();
      await until(() => a.committed().length === i);
    }
    // Exchange 3 (P6: k = 175) plays; the person speaks over it: the onset is recorded.
    await until(() => a.audioOf(3).length > 0);
    expect(await a.play(3, 0)).toBe('APPLIED');
    await a.speak('loud', 100);
    expect(await a.stream.bargeIn({ callTurnIndex: 3, captureMs: a.clock() })).toBe('APPLIED');
    const storeCommits = p.store.calls.filter((c) => c === 'commit').length;

    for (let i = 0; i < 3; i += 1) await a.utter();
    await settle();
    // The signature of P6: each utterance end is finalized, ANSWERED, and its commit silence reached, yet nothing is
    // committed, refused or held - and the call authority is never even asked (the cause is upstream of the database).
    expect(p.count('FINAL_ACCEPTED', (o) => o.kind === 'FINAL_ACCEPTED' && o.answered)).toBe(6);
    expect(p.count('ENDPOINT', (o) => o.kind === 'ENDPOINT' && o.event === 'COMMIT_SILENCE')).toBe(6);
    expect(p.count('COMMITTED')).toBe(3);
    expect(p.count('COMMIT_REFUSED') + p.count('COMMIT_HELD')).toBe(0);
    expect(p.store.calls.filter((c) => c === 'commit').length).toBe(storeCommits);
    // Exchange 3 stays as k = 175 was: barge-in recorded, never closed.
    expect(p.store.exchanges[2]).toMatchObject({ index: 3, bargeInMs: expect.any(Number), closed: null, safety: 'ALLOW' });

    // The socket drop: nothing was waiting, so the drain is immediate (P6: DRAINED, waiting 0, in 1 ms).
    await a.stream.drain();
    expect(p.observed.find((o) => o.kind === 'DRAINED')).toMatchObject({ outcome: 'DRAINED', waiting: 0 });
    a.stream.close();

    // The resumed connection (epoch 2) on the same process: still nothing.
    p.store.epoch = 2;
    const b = connect(p, { epoch: 2, startClock: a.clock() + 2_000 });
    await b.utter();
    await settle();
    expect(b.committed()).toEqual([]);
    expect(p.store.exchanges[2]!.closed).toBeNull();
    b.stream.close();

    // An End and a brand-new call on the same process: still nothing.
    const fresh = process_({ recognizer });
    const c = connect(fresh, { callId: '00000000-0000-4000-8000-0000000000c2' });
    await c.utter();
    await settle();
    expect(c.committed()).toEqual([]);
    expect(fresh.store.calls).not.toContain('commit');
    c.stream.close();

    // The restart: a new process (its source starts again) over the SAME call authority. Nothing was latched there: the
    // first utterance commits at once and N1 closes the barged exchange INTERRUPTED with what was heard.
    p.store.epoch = 3;
    const restarted = process_({ recognizer: new FakeCallRecognizer(shared(['بعد إعادة التشغيل']), { finalDelayMs: 5 }), store: p.store });
    const d = connect(restarted, { epoch: 3, startClock: b.clock() + 2_000 });
    await d.utter();
    await until(() => d.committed().length === 1);
    expect(d.committed()[0]).toMatchObject({ callTurnIndex: 4 });
    expect(p.store.exchanges[2]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN', heardMarkMs: 20 });
    d.stream.close();
  });

  it('the corrected proof source never runs out: across line 400, a barge-in, a dropped connection and a new call, every utterance commits', async () => {
    const source = numberedCallLines({ from: 398 });
    const recognizer = new FakeCallRecognizer(source, { finalDelayMs: 5 });
    const p = process_({ recognizer });
    const a = connect(p);
    for (let i = 1; i <= 3; i += 1) {
      await a.utter();
      await until(() => a.committed().length === i);
    }
    expect(p.store.commits.map((c) => c.content)).toEqual(['جملة اختبارية رقم 398', 'جملة اختبارية رقم 399', 'جملة اختبارية رقم 400']);
    await until(() => a.audioOf(3).length > 0);
    await a.play(3, 0);
    await a.speak('loud', 100);
    expect(await a.stream.bargeIn({ callTurnIndex: 3, captureMs: a.clock() })).toBe('APPLIED');
    await a.speak('loud', 300);
    await a.speak('quiet', 1_000);
    await until(() => a.committed().length === 4);
    expect(p.store.commits[3]!.content).toBe('جملة اختبارية رقم 401');
    expect(p.store.exchanges[2]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN' });
    await a.stream.drain();
    a.stream.close();

    p.store.epoch = 2;
    const b = connect(p, { epoch: 2, startClock: a.clock() + 2_000 });
    await b.utter();
    await until(() => b.committed().length === 1);
    expect(b.committed()[0]).toMatchObject({ callTurnIndex: 5 });
    b.stream.close();

    const fresh = process_({ recognizer });
    const c = connect(fresh, { callId: '00000000-0000-4000-8000-0000000000c2' });
    await c.utter();
    await until(() => c.committed().length === 1);
    expect(fresh.store.commits[0]!.content).toBe('جملة اختبارية رقم 403');
    c.stream.close();
  });

  it('the numbered source counts on without an end (one counter per source, shared by its sessions)', () => {
    const next = numberedCallLines();
    for (let i = 1; i <= 1_000; i += 1) expect(next().text).toBe(`جملة اختبارية رقم ${i}`);
    expect(numberedCallLines({ from: 5, prefix: 'line' })().text).toBe('line 5');
  });
});

describe('VOICE-RECOVERY barge-in continuity over the production engine (scenarios 1 – 10)', () => {
  const lines = (n: number, tag = 'جملة'): FakeCallScript => shared(Array.from({ length: n }, (_, i) => `${tag} ${i + 1}`));

  it('(1)(9)(10) one interruption during speech: QANDEEL stops, the exchange closes INTERRUPTED with what was heard on its track, the next turns commit without delay', async () => {
    const p = process_({ recognizer: new FakeCallRecognizer(lines(3), { finalDelayMs: 5 }) });
    const a = connect(p);
    await a.utter();
    await until(() => a.committed().length === 1);
    await until(() => a.audioOf(1).length >= 2);
    await a.play(1, 0);
    await a.play(1, 1);
    await a.speak('loud', 100);
    const onset = a.clock();
    const sent = a.audioOf(1).length;
    expect(await a.stream.bargeIn({ callTurnIndex: 1, captureMs: onset })).toBe('APPLIED');
    await a.speak('loud', 300);
    await a.speak('quiet', 1_000);
    await until(() => a.committed().length === 2);
    // (10) the exchange's marks close: the onset recorded, the heard mark the confirmed playout, the QANDEEL track holding
    // exactly the two heard packets, contiguous, nothing after the onset; no reply audio sent after the barge-in.
    expect(p.store.exchanges[0]).toMatchObject({ bargeInMs: onset, closed: { deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN', heardMarkMs: 40 } });
    expect(a.channel.qandeel.filter((q) => q.kind === 'PACKET')).toHaveLength(2);
    expect(a.audioOf(1)).toHaveLength(sent);
    expect(a.channel.of('REPLY_END').filter((e) => e.callTurnIndex === 1)).toEqual([expect.objectContaining({ deliveryState: 'INTERRUPTED' })]);
    // The person's words from the onset are their turn.
    expect(p.store.commits[1]).toMatchObject({ content: 'جملة 2', anchorStartMs: onset });
    // (9) no wait on the barge-in path: the commit follows its commit silence as quickly as an ordinary one (well inside the
    // 5 s Safety wait it would show if the barged reply's Safety were not settled).
    const silences = p.observed.filter((o) => o.kind === 'ENDPOINT' && o.event === 'COMMIT_SILENCE');
    const commits = p.observed.filter((o) => o.kind === 'COMMITTED');
    const latency = commits.map((c, i) => c.t - silences[i]!.t);
    expect(Math.max(...latency)).toBeLessThan(1_000);
    // And the call goes on: the next reply plays out whole and is recorded after the first on the QANDEEL track.
    await until(() => p.store.calls.filter((c) => c === 'finishGeneration').length >= 1 && a.audioOf(2).length > 0);
    await until(() => p.store.exchanges[1]!.generation !== 'GENERATING');
    for (let i = 0; i < a.audioOf(2).length; i += 1) await a.play(2, i);
    await until(() => a.channel.of('REPLY_END').some((e) => e.callTurnIndex === 2));
    expect(p.store.exchanges[1]!.closed).toMatchObject({ deliveryState: 'COMPLETE' });
    expect(a.channel.qandeel.filter((q) => q.kind === 'PACKET')).toHaveLength(2 + a.audioOf(2).length);
    await a.utter();
    await until(() => a.committed().length === 3);
    a.stream.close();
  });

  it('(2) consecutive interruptions: every barged reply closes INTERRUPTED once, every turn commits once, in order', async () => {
    const p = process_({ recognizer: new FakeCallRecognizer(lines(5), { finalDelayMs: 5 }) });
    const a = connect(p);
    await a.utter();
    await until(() => a.committed().length === 1);
    for (let k = 1; k <= 4; k += 1) {
      await until(() => a.audioOf(k).length > 0);
      await a.play(k, 0);
      await a.speak('loud', 60);
      expect(await a.stream.bargeIn({ callTurnIndex: k, captureMs: a.clock() })).toBe('APPLIED');
      await a.speak('loud', 300);
      await a.speak('quiet', 1_000);
      await until(() => a.committed().length === k + 1);
    }
    expect(a.committed().map((m) => m.callTurnIndex)).toEqual([1, 2, 3, 4, 5]);
    expect(p.store.commits.map((c) => c.content)).toEqual(['جملة 1', 'جملة 2', 'جملة 3', 'جملة 4', 'جملة 5']);
    expect(new Set(p.store.commits.map((c) => c.commitId)).size).toBe(5);
    for (let k = 1; k <= 4; k += 1) {
      expect(p.store.exchanges[k - 1]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN', heardMarkMs: 20 });
      expect(a.channel.of('REPLY_END').filter((e) => e.callTurnIndex === k)).toHaveLength(1);
    }
    expect(p.store.exchanges[4]!.closed).toBeNull();
    a.stream.close();
  });

  it('(3) an interruption near the end of a spoken reply: everything but the last packet heard; INTERRUPTED with exactly that, and the next turn commits', async () => {
    const p = process_({ recognizer: new FakeCallRecognizer(lines(2), { finalDelayMs: 5 }) });
    const a = connect(p);
    await a.utter();
    await until(() => a.committed().length === 1);
    await until(() => p.store.exchanges[0]!.generation !== 'GENERATING');
    const n = a.audioOf(1).length;
    expect(n).toBeGreaterThan(2);
    for (let i = 0; i < n - 1; i += 1) expect(await a.play(1, i)).toBe('APPLIED');
    await a.speak('loud', 60);
    expect(await a.stream.bargeIn({ callTurnIndex: 1, captureMs: a.clock() })).toBe('APPLIED');
    // The last packet's confirmation, arriving after the barge-in while the exchange is still open, never finishes it.
    await a.speak('loud', 300);
    await a.speak('quiet', 1_000);
    await until(() => a.committed().length === 2);
    expect(p.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN', heardMarkMs: (n - 1) * 20 });
    expect(a.channel.of('REPLY_END').filter((e) => e.callTurnIndex === 1)).toEqual([expect.objectContaining({ deliveryState: 'INTERRUPTED' })]);
    a.stream.close();
  });

  it('Task 10 (silent replies): a barge-in that no turn follows is recorded as barge_in_no_turn once; one that a turn follows is not, and a reply cut before it was heard is person_continued', async () => {
    const unheard = (p: ReturnType<typeof process_>) => p.observed.filter((o) => o.kind === 'REPLY_UNHEARD').map((o) => (o.kind === 'REPLY_UNHEARD' ? [o.callTurnIndex, o.cause] : []));
    // (a) a short sound cuts the reply and is recognized as nothing: no turn follows.
    const p = process_({ recognizer: new FakeCallRecognizer(lines(1), { finalDelayMs: 5 }) });
    const a = connect(p);
    await a.utter();
    await until(() => a.committed().length === 1);
    await until(() => a.audioOf(1).length >= 2);
    await a.play(1, 0);
    await a.speak('loud', 100);
    expect(await a.stream.bargeIn({ callTurnIndex: 1, captureMs: a.clock() })).toBe('APPLIED');
    await a.speak('loud', 200);
    await a.speak('quiet', 1_000);
    expect(unheard(p)).toEqual([]);
    await settle(BARGE_IN_FOLLOW_MS + 300);
    expect(unheard(p)).toEqual([[1, 'barge_in_no_turn']]);
    expect(a.committed()).toHaveLength(1);
    a.stream.close();
    // (b) the natural interruption: the person's words follow and become the next turn; nothing is reported as unfollowed.
    const q = process_({ recognizer: new FakeCallRecognizer(lines(2), { finalDelayMs: 5 }), synthesis: new FakeCallSynthesis({ firstByteMs: 300, chunkMs: 10 }) });
    const b = connect(q);
    await b.utter();
    await until(() => b.committed().length === 1);
    await b.speak('loud', 60);
    expect(await b.stream.bargeIn({ callTurnIndex: 1, captureMs: b.clock() })).toBe('APPLIED');
    await b.speak('loud', 300);
    await b.speak('quiet', 1_000);
    await until(() => b.committed().length === 2);
    await settle(BARGE_IN_FOLLOW_MS + 300);
    expect(unheard(q)).toEqual([[1, 'person_continued']]);
    b.stream.close();
  }, 20_000);

  it('(4) an interruption while synthesis is still producing the first audio: nothing is sent after it, the exchange closes INTERRUPTED with nothing heard, the next turn commits', async () => {
    const synthesis = new FakeCallSynthesis({ firstByteMs: 300, chunkMs: 10 });
    const p = process_({ recognizer: new FakeCallRecognizer(lines(2), { finalDelayMs: 5 }), synthesis });
    const a = connect(p);
    await a.utter();
    await until(() => a.committed().length === 1);
    await until(() => synthesis.requests.length > 0);
    expect(a.audioOf(1)).toEqual([]);
    await a.speak('loud', 60);
    expect(await a.stream.bargeIn({ callTurnIndex: 1, captureMs: a.clock() })).toBe('APPLIED');
    expect(p.requests[0]!.signal.aborted).toBe(true);
    await a.speak('loud', 300);
    await a.speak('quiet', 1_000);
    await until(() => a.committed().length === 2);
    await settle(400); // past the synthesis' first byte
    expect(a.audioOf(1)).toEqual([]);
    expect(p.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN', heardMarkMs: 0 });
    expect(a.channel.of('REPLY_END').filter((e) => e.callTurnIndex === 1)).toHaveLength(1);
    // The second reply is not disturbed by the first's stopped synthesis.
    await until(() => a.audioOf(2).length > 0);
    a.stream.close();
  });

  it('(5)(6) connection loss during an interrupted turn, then the resumed connection: the barged exchange closes once by N1 and the call goes on', async () => {
    const p = process_({ recognizer: new FakeCallRecognizer(lines(4), { finalDelayMs: 5 }) });
    const a = connect(p);
    await a.utter();
    await until(() => a.committed().length === 1);
    await until(() => a.audioOf(1).length > 0);
    await a.play(1, 0);
    await a.speak('loud', 60);
    expect(await a.stream.bargeIn({ callTurnIndex: 1, captureMs: a.clock() })).toBe('APPLIED');
    // The connection goes before the person's words are committed: the drain is bounded and leaves nothing waiting.
    await a.stream.drain();
    expect(p.observed.filter((o) => o.kind === 'DRAINED')).toEqual([expect.objectContaining({ outcome: 'DRAINED', waiting: 0 })]);
    a.stream.close();
    // The interrupted exchange is left open with its Safety stored and its onset kept, for the next connection's N1.
    expect(p.store.exchanges[0]).toMatchObject({ safety: 'ALLOW', bargeInMs: expect.any(Number), closed: null });
    const commitsAtDrop = p.store.commits.length;

    p.store.epoch = 2;
    const b = connect(p, { epoch: 2, startClock: a.clock() + 3_000 });
    await b.utter();
    await until(() => b.committed().length === 1);
    expect(b.committed()[0]).toMatchObject({ callTurnIndex: commitsAtDrop + 1 });
    const barged = p.store.exchanges[0]!;
    expect(barged.closed).toMatchObject({ deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN', heardMarkMs: 20 });
    // A subsequent successful turn: played out whole, then the next commits.
    const k = b.committed()[0]!.callTurnIndex;
    await until(() => p.store.exchanges[k - 1]!.generation !== 'GENERATING' && b.audioOf(k).length > 0);
    for (let i = 0; i < b.audioOf(k).length; i += 1) await b.play(k, i);
    await until(() => b.channel.of('REPLY_END').some((e) => e.callTurnIndex === k));
    expect(p.store.exchanges[k - 1]!.closed).toMatchObject({ deliveryState: 'COMPLETE' });
    await b.utter();
    await until(() => b.committed().length === 2);
    // Every exchange closed exactly once; only the newest is open.
    expect(p.store.exchanges.filter((e) => e.closed === null).map((e) => e.index)).toEqual([k + 1]);
    b.stream.close();
  });

  it('(5) connection loss while the person is still speaking after the barge-in: their words are committed (not lost) and the barged exchange closes by N1', async () => {
    const p = process_({ recognizer: new FakeCallRecognizer(lines(3), { finalDelayMs: 5 }) });
    const a = connect(p);
    await a.utter();
    await until(() => a.committed().length === 1);
    await until(() => a.audioOf(1).length > 0);
    await a.play(1, 0);
    await a.speak('loud', 60);
    await a.stream.bargeIn({ callTurnIndex: 1, captureMs: a.clock() });
    await a.speak('loud', 300); // still speaking when the connection goes
    await a.stream.drain();
    a.stream.close();
    expect(p.store.commits.map((c) => c.content)).toEqual(['جملة 1', 'جملة 2']);
    expect(p.store.exchanges[0]!.closed).toMatchObject({ deliveryState: 'INTERRUPTED', reason: 'NEXT_TURN' });
    expect(p.store.exchanges[1]).toMatchObject({ safety: 'ALLOW', closed: null });
    expect(p.requests).toHaveLength(1); // the drained turn is never answered over a lost call

    p.store.epoch = 2;
    const b = connect(p, { epoch: 2, startClock: a.clock() + 3_000 });
    await b.utter();
    await until(() => b.committed().length === 1);
    expect(b.committed()[0]).toMatchObject({ callTurnIndex: 3 });
    expect(p.store.exchanges[1]!.closed).toMatchObject({ reason: 'NEXT_TURN' });
    b.stream.close();
  });

  it('(7) the analysis order is moved at every commit and at the barged exchange\'s close (its halves never wait on a lost kick)', async () => {
    const kicks: Array<{ sessionId: string; reason: LiveCallAnalysisKick }> = [];
    const analysis = new LiveCallAnalysisSignal();
    analysis.bind({ kick: (sessionId, reason) => kicks.push({ sessionId, reason }) });
    const p = process_({ recognizer: new FakeCallRecognizer(lines(3), { finalDelayMs: 5 }), analysis });
    const a = connect(p);
    await a.utter();
    await until(() => a.committed().length === 1);
    await until(() => a.audioOf(1).length > 0);
    await a.play(1, 0);
    await a.speak('loud', 60);
    await a.stream.bargeIn({ callTurnIndex: 1, captureMs: a.clock() });
    await a.speak('loud', 300);
    await a.speak('quiet', 1_000);
    await until(() => a.committed().length === 2);
    const reasons = kicks.map((k) => k.reason);
    expect(reasons.filter((r) => r === 'TURN_COMMITTED')).toHaveLength(2);
    // The barged exchange's close is announced and kicks the worker, so its ASSISTANT half is claimable at once.
    expect(reasons).toContain('EXCHANGE_CLOSED');
    expect(reasons.indexOf('EXCHANGE_CLOSED')).toBeLessThan(reasons.lastIndexOf('TURN_COMMITTED'));
    expect(new Set(kicks.map((k) => k.sessionId))).toEqual(new Set([a.channel.sessionId]));
    a.stream.close();
  });

  it('(8) two calls barged at the same time: no duplicate commit, no lost words, no cross-session interference', async () => {
    const one = process_({ recognizer: new FakeCallRecognizer(lines(3, 'أ'), { finalDelayMs: 5 }) });
    const two = process_({ recognizer: new FakeCallRecognizer(lines(3, 'ب'), { finalDelayMs: 5 }) });
    const a = connect(one, { callId: '00000000-0000-4000-8000-0000000000c1', sessionId: '00000000-0000-4000-8000-0000000000b1' });
    const b = connect(two, { callId: '00000000-0000-4000-8000-0000000000c2', sessionId: '00000000-0000-4000-8000-0000000000b2' });
    const run = async (c: ReturnType<typeof connect>) => {
      await c.utter();
      await until(() => c.committed().length === 1);
      for (let k = 1; k <= 2; k += 1) {
        await until(() => c.audioOf(k).length > 0);
        await c.play(k, 0);
        await c.speak('loud', 60);
        await c.stream.bargeIn({ callTurnIndex: k, captureMs: c.clock() });
        await c.speak('loud', 300);
        await c.speak('quiet', 1_000);
        await until(() => c.committed().length === k + 1);
      }
    };
    await Promise.all([run(a), run(b)]);
    expect(one.store.commits.map((c) => c.content)).toEqual(['أ 1', 'أ 2', 'أ 3']);
    expect(two.store.commits.map((c) => c.content)).toEqual(['ب 1', 'ب 2', 'ب 3']);
    expect(one.requests.every((r) => r.sessionId === a.channel.sessionId && r.callId === a.channel.callId)).toBe(true);
    expect(two.requests.every((r) => r.sessionId === b.channel.sessionId && r.callId === b.channel.callId)).toBe(true);
    for (const c of [a, b]) expect(c.committed().map((m) => m.callTurnIndex)).toEqual([1, 2, 3]);
    a.stream.close();
    b.stream.close();
  });
});
