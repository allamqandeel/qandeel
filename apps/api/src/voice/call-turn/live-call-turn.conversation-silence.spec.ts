import { LiveCallConversationBinding, type LiveCallReplyOutcome, type LiveCallReplyRequest } from './live-call-conversation.port';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { LiveCallTurnEngine } from './live-call-turn.engine';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { FakeCallRecognizer, type FakeCallLine } from './testing/fake-call-recognizer';
import type { LiveCallSpeechStream } from '../call/live-call-speech.port';

/**
 * ISR-01 DEC-02 — what the call turn engine tells the connection's conversational-silence clock, on the fake recognizer
 * (no provider): who is active (the compatibility note's definition), and when the person's recognised speech restarts the
 * clock. A reading only: the scenarios also show the turn itself (commit, reply, playout) is what it always was.
 */
const FRAME = 640;
const loud = (): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2);
  return pcm;
};
const quiet = (): Buffer => Buffer.alloc(FRAME);

async function until(condition: () => boolean, ms = 4_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

function harness(script: Array<string | FakeCallLine>, options: { interims?: 'ALWAYS' | 'NEVER'; store?: InMemoryCallTurnStore; openDelayMs?: number } = {}) {
  const store = options.store ?? new InMemoryCallTurnStore();
  const binding = new LiveCallConversationBinding();
  const requests: LiveCallReplyRequest[] = [];
  /** The reply generation waits here until the test lets it go (a generation that takes as long as the scenario wants). */
  let letGo!: () => void;
  const generating = new Promise<void>((resolve) => { letGo = resolve; });
  binding.bind({
    settleSafety: async (request) => { await request.storeSafety('ALLOW'); },
    reply: async (request): Promise<LiveCallReplyOutcome> => {
      requests.push(request);
      await request.storeSafety('ALLOW');
      await generating;
      if (request.channel === 'TEXT') {
        request.release('حاضر.', { performance: plainPerformance(false), hints: [] });
        return { kind: 'COMPLETE', stages: {} };
      }
      request.release('أهلًا، أنا معك.', { performance: plainPerformance(false), hints: [] });
      return { kind: 'COMPLETE', stages: { first_release: 1 } };
    },
  });
  const recognizer = new FakeCallRecognizer(script.map((line) => (typeof line === 'string' ? { text: line } : line)),
    { finalDelayMs: 5, interims: options.interims, openDelayMs: options.openDelayMs });
  const engine = new LiveCallTurnEngine(store, binding, recognizer, fakeCallSynthesisRoute(new FakeCallSynthesis()));
  const channel = new FakeCallTurnChannel();
  channel.userEndMs = 60_000;
  const stream: LiveCallSpeechStream = engine.open(channel);
  const state = () => stream.conversationState!();
  let clock = 0;
  const seen = new Set<string>();
  const speak = async (kind: 'loud' | 'quiet', ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      channel.captureMs = clock;
      stream.push(kind === 'loud' ? loud() : quiet(), clock);
      clock += 20;
      seen.add(state());
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  const playAll = async (callTurnIndex: number) => {
    for (const p of channel.replyAudio.filter((x) => x.callTurnIndex === callTurnIndex)) {
      await stream.playout({ callTurnIndex, chunkSeq: p.chunkSeq, playedMs: (p.chunkSeq + 1) * 20 });
    }
  };
  return { store, recognizer, channel, stream, state, speak, playAll, requests, letGo: () => letGo(), seen };
}

describe('ISR-01 DEC-02 — the call turn engine\'s reading of who is active', () => {
  it('the recognizer still opening is a technical delay (ACTIVE); open, with nobody speaking, QUIET', async () => {
    const h = harness([], { openDelayMs: 30 });
    expect(h.state()).toBe('ACTIVE');
    await until(() => h.recognizer.sessions.length === 1);
    await until(() => h.state() === 'QUIET');
    await h.speak('quiet', 2_000); // silence on the uplink is not activity
    expect([...h.seen]).toEqual(['QUIET']);
    expect(h.channel.activity).toBe(0);
    h.stream.close();
  });

  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-20, 2026-12-15; a declared re-anchor): a failed
  // recognizer held the reading ACTIVE for ever, so a call on a dead recognizer could only end at its 60-minute maximum. The
  // failure is still never taken for silence: the server's VAD stands in for it (any sound is ACTIVE and restarts the clock),
  // and only the VAD's silence, with nobody else active, is QUIET (live-call-turn.call-silence-dec20.spec.ts).
  it('a recognizer that failed is never taken for silence: any sound the VAD hears is ACTIVE (it may be speech unheard)', async () => {
    const store = new InMemoryCallTurnStore();
    store.failNext = 'beginTranscription';
    const h = harness([], { store });
    await until(() => store.calls.includes('beginTranscription'));
    await new Promise((resolve) => setTimeout(resolve, 10));
    await h.speak('loud', 200);
    expect(h.state()).toBe('ACTIVE');
    expect(h.channel.activity).toBe(1); // the VAD's onset restarted the clock
    h.stream.close();
  });

  it('the person\'s recognised speech restarts the clock; the turn, its awaited reply and QANDEEL speaking are ACTIVE; then QUIET', async () => {
    const h = harness(['مرحبا يا قنديل'], { interims: 'ALWAYS' });
    await until(() => h.state() === 'QUIET');
    await h.speak('loud', 600);
    expect(h.channel.activity).toBeGreaterThan(0); // the INTERIMs: partial words are the person speaking
    expect(h.state()).toBe('ACTIVE'); // an utterance that carries recognised words
    await h.speak('quiet', 1_000);
    await until(() => h.requests.length === 1);
    // The reply is being generated and awaited: never silence, however long it takes.
    for (let i = 0; i < 20; i += 1) {
      expect(h.state()).toBe('ACTIVE');
      await h.speak('quiet', 100);
    }
    h.letGo();
    await until(() => h.channel.replyAudio.length > 0 && h.store.calls.includes('finishGeneration'));
    expect(h.state()).toBe('ACTIVE'); // QANDEEL's reply is sent and not yet heard to its end
    await h.playAll(1);
    await until(() => h.channel.of('REPLY_END').length === 1);
    expect(h.channel.of('REPLY_END')[0]).toMatchObject({ callTurnIndex: 1, deliveryState: 'COMPLETE' });
    expect(h.state()).toBe('QUIET');
    // The turn itself is the one it always was: one commit, one reply, heard whole.
    expect(h.store.commits.map((c) => c.content)).toEqual(['مرحبا يا قنديل']);
    h.stream.close();
  });

  it('a typed turn (TEXT_TURN) and its text reply are ACTIVE until the reply is closed', async () => {
    const h = harness([]);
    await until(() => h.state() === 'QUIET');
    const verdict = h.stream.textTurn({ clientTurnId: '00000000-0000-4000-8000-0000000000e1', text: 'مرحبا' });
    expect(h.state()).toBe('ACTIVE');
    await expect(verdict).resolves.toEqual({ kind: 'COMMITTED' });
    await until(() => h.requests.length === 1);
    expect(h.state()).toBe('ACTIVE'); // its reply is awaited
    h.letGo();
    await until(() => h.channel.of('REPLY_END').length === 1);
    expect(h.state()).toBe('QUIET');
    h.stream.close();
  });

  it('noise the recognizer gives no words for is not activity: HEARING only while it is young, never a reset, never a hold', async () => {
    const h = harness([[]], { interims: 'NEVER' });
    await until(() => h.state() === 'QUIET');
    await h.speak('loud', 1_000);
    expect(h.seen.has('HEARING')).toBe(true);
    expect(h.seen.has('ACTIVE')).toBe(false);
    await h.speak('loud', 2_000); // longer than the recognizer's first-words window: no longer HEARING
    expect(h.state()).toBe('QUIET');
    await h.speak('quiet', 1_200); // the utterance ends: nothing recognized, no turn
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(h.state()).toBe('QUIET');
    expect(h.channel.activity).toBe(0);
    expect(h.store.commits).toEqual([]);
    h.stream.close();
  });

  it('background noise the recognizer turns into partial words IS activity (the clock restarts on it)', async () => {
    const h = harness([[]], { interims: 'ALWAYS' });
    await until(() => h.state() === 'QUIET');
    await h.speak('loud', 600);
    expect(h.channel.activity).toBeGreaterThan(0);
    await h.speak('quiet', 1_200);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(h.store.commits).toEqual([]); // still no turn: partials never make one
    expect(h.state()).toBe('QUIET');
    h.stream.close();
  });
});
