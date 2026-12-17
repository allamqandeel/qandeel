import { LiveCallConversationBinding, type LiveCallReplyOutcome } from './live-call-conversation.port';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { LiveCallTurnEngine } from './live-call-turn.engine';
import { CALL_PLAYOUT_BOUND } from './call-reply';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { FakeCallRecognizer, type FakeCallLine } from './testing/fake-call-recognizer';
import type { LiveCallConversationReading, LiveCallConversationState, LiveCallSpeechStream } from '../call/live-call-speech.port';
import { RECOGNIZER_RECOVERY, type RecognizerRecoveryPolicy } from './recognizer-recovery';

/**
 * ISR-01 DEC-20 (the PO's Final Corrective Round) — the call turn engine's reading of who is active, on the fake recognizer
 * (no provider):
 *   - a recognizer failure is not real silence, and no longer holds the call for ever: the server's VAD stands in for it
 *     (sound = ACTIVE, its onset restarts the clock; only the VAD's silence is QUIET);
 *   - MUTE is not conversational activity: what waits only on the person's uplink is not held over a mute;
 *   - QANDEEL's reply whose playout-end confirmation is lost holds the clock only up to the time-bound of its audio;
 *   - a reconnect (a new stream) opens a fresh recognizer.
 * A reading only: the turn, the queue, the commit and the reply are what they always were.
 *
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (§5 Recognizer recovery, 2026-12-15; a declared re-anchor): a
 * failed recognizer is now recovered inside the connection, and its recovery is a technical delay (ACTIVE). The VAD reading
 * these scenarios prove is left only for a recognizer that could not be recovered, while the call it ends is being ended
 * (the connection's server end, live-call.call-recognizer-recovery.spec.ts). So the scenarios that read it run with no
 * recovery attempt left (NO_RECOVERY: the failure is at once a lost recognizer); their assertions are unchanged.
 */
const NO_RECOVERY: RecognizerRecoveryPolicy = Object.freeze({ ...RECOGNIZER_RECOVERY, maxAttempts: 0 });
const FRAME = 640;
const loud = (): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2);
  return pcm;
};
const quiet = (): Buffer => Buffer.alloc(FRAME);

async function until(condition: () => boolean, ms = 6_000): Promise<void> {
  const deadline = performance.now() + ms;
  while (!condition()) {
    if (performance.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

function harness(script: Array<string | FakeCallLine>, options: { interims?: 'ALWAYS' | 'NEVER'; store?: InMemoryCallTurnStore; holdReply?: boolean; recovery?: RecognizerRecoveryPolicy } = {}) {
  const store = options.store ?? new InMemoryCallTurnStore();
  const binding = new LiveCallConversationBinding();
  let letGo!: () => void;
  const generating = new Promise<void>((resolve) => { letGo = resolve; });
  if (!options.holdReply) letGo();
  binding.bind({
    settleSafety: async (request) => { await request.storeSafety('ALLOW'); },
    reply: async (request): Promise<LiveCallReplyOutcome> => {
      await request.storeSafety('ALLOW');
      await generating;
      request.release('أهلًا، أنا معك.', { performance: plainPerformance(false), hints: [] });
      return { kind: 'COMPLETE', stages: { first_release: 1 } };
    },
  });
  const recognizer = new FakeCallRecognizer(script.map((line) => (typeof line === 'string' ? { text: line } : line)), { finalDelayMs: 5, interims: options.interims });
  const engine = new LiveCallTurnEngine(store, binding, recognizer, fakeCallSynthesisRoute(new FakeCallSynthesis()), undefined, undefined, undefined, undefined, undefined, options.recovery);
  const channel = new FakeCallTurnChannel();
  channel.userEndMs = 600_000;
  const stream: LiveCallSpeechStream = engine.open(channel);
  const state = (reading?: LiveCallConversationReading) => stream.conversationState!(reading);
  let clock = 0;
  const seen = new Set<LiveCallConversationState>();
  const speak = async (kind: 'loud' | 'quiet', ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      channel.captureMs = clock;
      stream.push(kind === 'loud' ? loud() : quiet(), clock);
      clock += 20;
      seen.add(state());
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  return { engine, store, recognizer, channel, stream, state, speak, seen, letGo: () => letGo() };
}

/** A recognizer that dies in the middle of the call: its stream ends and the next audio sent to it fails. */
async function deadMidCall(h: ReturnType<typeof harness>) {
  await until(() => h.recognizer.sessions.length === 1 && h.state() === 'QUIET');
  h.recognizer.sessions[0]!.abort();
  await h.speak('quiet', 100);
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe('ISR-01 DEC-20 — a recognizer failure is not silence, and the failure path terminates', () => {
  it('a recognizer that dies mid-call: the VAD stands in; sound is ACTIVE and restarts the clock, its silence is QUIET again', async () => {
    const h = harness([], { interims: 'NEVER', recovery: NO_RECOVERY });
    await deadMidCall(h);
    expect(h.state()).toBe('QUIET'); // nobody makes a sound: no longer held for ever (it was ACTIVE to the 60-minute end)
    const before = h.channel.activity;
    h.seen.clear();
    await h.speak('loud', 1_500); // the person speaks, unheard by any recognizer
    expect(h.channel.activity).toBe(before + 1); // the VAD's onset restarted the clock
    expect([...h.seen]).toContain('ACTIVE');
    expect(h.seen.has('HEARING')).toBe(false); // no first-words window to wait on: every sound counts as activity
    expect(h.state()).toBe('ACTIVE');
    await h.speak('quiet', 1_200); // 800 ms of commit silence: the utterance closes with no words (no turn)
    await until(() => h.state() === 'QUIET');
    expect(h.store.commits).toEqual([]);
    h.stream.close();
  });

  it('a recognizer refused at its opening: the same (quiet is QUIET, sound is ACTIVE)', async () => {
    const store = new InMemoryCallTurnStore();
    store.failNext = 'beginTranscription';
    const h = harness([], { store, recovery: NO_RECOVERY });
    await until(() => store.calls.includes('beginTranscription'));
    await new Promise((resolve) => setTimeout(resolve, 10));
    await h.speak('quiet', 400);
    expect(h.state()).toBe('QUIET');
    await h.speak('loud', 400);
    expect(h.state()).toBe('ACTIVE');
    expect(h.channel.activity).toBe(1);
    h.stream.close();
  });

  it('a reconnect (the next connection\'s stream) opens a fresh recognizer: words count again, and sound without words is not activity', async () => {
    const h = harness([], { interims: 'NEVER' });
    await deadMidCall(h);
    h.stream.close();
    const channel = new FakeCallTurnChannel();
    const fresh = h.engine.open(channel);
    await until(() => h.recognizer.sessions.length === 2 && fresh.conversationState!() === 'QUIET');
    for (let t = 0; t < 4_000; t += 20) {
      fresh.push(loud(), t);
      await new Promise((resolve) => setImmediate(resolve));
    }
    expect(fresh.conversationState!()).toBe('QUIET'); // noise the live recognizer gives no words for (DEC-02, unchanged)
    expect(channel.activity).toBe(0);
    fresh.close();
  });

  it('NEGATIVE CONTROL: with the DEC-02 reading of a failed recognizer restored in place, the call is held ACTIVE for ever', async () => {
    const h = harness([], { interims: 'NEVER', recovery: NO_RECOVERY });
    await deadMidCall(h);
    const session = h.stream as unknown as { recognitionFailed: boolean; conversationState: (r?: LiveCallConversationReading) => LiveCallConversationState };
    const reading = session.conversationState.bind(session);
    session.conversationState = (r) => (session.recognitionFailed ? 'ACTIVE' : reading(r));
    await h.speak('quiet', 2_000);
    expect(h.state()).toBe('ACTIVE'); // the first scenario asserts QUIET here
    h.stream.close();
  });
});

describe('ISR-01 DEC-20 — MUTE is not conversational activity', () => {
  it('words said just before MUTE (the utterance still open, no uplink after it): QUIET while muted, ACTIVE unmuted', async () => {
    const h = harness(['مرحبا يا قنديل'], { interims: 'ALWAYS' });
    await until(() => h.state() === 'QUIET');
    await h.speak('loud', 600); // recognised words; then the phone sends MUTE: no more frames (audio while muted is a violation)
    expect(h.state()).toBe('ACTIVE');
    expect(h.state({ muted: true })).toBe('QUIET');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(h.state({ muted: true })).toBe('QUIET'); // the endpointer is frozen: nothing will move until the uplink returns
    expect(h.state({ muted: false })).toBe('ACTIVE');
    // UNMUTE: the uplink returns and the same turn goes on to its commit, exactly as before (the reading changed nothing).
    await h.speak('quiet', 1_200);
    await until(() => h.store.commits.length === 1);
    expect(h.store.commits.map((c) => c.content)).toEqual(['مرحبا يا قنديل']);
    h.stream.close();
  });

  it('MUTE does not hide QANDEEL: a reply awaited or playing while muted is ACTIVE', async () => {
    const h = harness(['مرحبا'], { interims: 'ALWAYS', holdReply: true });
    await until(() => h.state() === 'QUIET');
    await h.speak('loud', 600);
    await h.speak('quiet', 1_200);
    await until(() => h.store.commits.length === 1);
    expect(h.state({ muted: true })).toBe('ACTIVE'); // its reply is being generated
    h.letGo();
    await until(() => h.channel.replyAudio.length > 0 && h.store.calls.includes('finishGeneration'));
    expect(h.state({ muted: true })).toBe('ACTIVE'); // QANDEEL speaking, within its playout bound
    h.stream.close();
  });

  it('a dead recognizer while muted: the frozen VAD holds nothing either', async () => {
    const h = harness([], { interims: 'NEVER', recovery: NO_RECOVERY });
    await deadMidCall(h);
    await h.speak('loud', 400); // sound, then MUTE: the VAD's utterance stays open with no frame to close it
    expect(h.state()).toBe('ACTIVE');
    expect(h.state({ muted: true })).toBe('QUIET');
    h.stream.close();
  });
});

describe('ISR-01 DEC-20 — a lost playout-end confirmation holds the clock only up to the time-bound of the audio', () => {
  afterEach(() => jest.restoreAllMocks());

  it('the reply\'s last PLAYOUT lost: ACTIVE until its audio\'s real-time end + the margin, then QUIET; the exchange is left open as before', async () => {
    let now = 5_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const h = harness(['مرحبا يا قنديل'], { interims: 'ALWAYS' });
    await until(() => h.state() === 'QUIET');
    await h.speak('loud', 600);
    await h.speak('quiet', 1_200);
    await until(() => h.channel.replyAudio.length > 0 && h.store.calls.includes('finishGeneration'));
    const sent = h.channel.replyAudio.length;
    for (let seq = 0; seq < sent - 2; seq += 1) await h.stream.playout({ callTurnIndex: 1, chunkSeq: seq, playedMs: (seq + 1) * 20 });
    // Every packet left at `now` (the clock is still): the audio plays to now + sent × 20 ms at the latest.
    const bound = now + sent * 20 + CALL_PLAYOUT_BOUND.marginMs;
    now = bound - 1;
    expect(h.state()).toBe('ACTIVE');
    now = bound;
    expect(h.state()).toBe('QUIET');
    now = bound + 55 * 60_000;
    expect(h.state()).toBe('QUIET');
    expect(h.channel.of('REPLY_END')).toEqual([]); // nothing closed it: the next turn, the call's end or the sweep will
    h.stream.close();
  });
});
