import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RecognizedWord } from '../batch-transcription-jobs.port';
import { buildHeardWordMap } from '../asr-confidence/heard-word-map';
import type { LiveCallSpeechStream } from '../call/live-call-speech.port';
import { plainPerformance } from '../../speech-rendering/speech-performance';
import { LiveCallConversationBinding, type LiveCallReplyOutcome, type LiveCallReplyRequest } from './live-call-conversation.port';
import { LiveCallTurnEngine } from './live-call-turn.engine';
import type { CallTurnStore } from './call-turn.store';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import { FakeCallRecognizer, type FakeCallLine } from './testing/fake-call-recognizer';

/**
 * ISR-01 WP1.4 (0239) — the call path's hearing map of a committed USER spoken turn. A pure bookkeeping addition OFF the
 * turn's path: the turn's commit, its reply, its order and its messages are the same with it, without it, when it fails
 * and when it never answers; it is scheduled after the reply has started and never awaited. Synthetic words only.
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
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

const w = (...pairs: Array<[string, number | null]>): RecognizedWord[] =>
  pairs.map(([text, confidence], i) => ({ text, confidence, startMs: i * 300, endMs: i * 300 + 250 }));

function harness(script: FakeCallLine[], options: { store?: CallTurnStore; thresholdHigh?: number } = {}) {
  const store = (options.store ?? new InMemoryCallTurnStore()) as InMemoryCallTurnStore;
  const binding = new LiveCallConversationBinding();
  const requests: LiveCallReplyRequest[] = [];
  const order: string[] = [];
  binding.bind({
    settleSafety: async (request) => {
      order.push(`settle:${request.callTurnIndex}`);
      await request.storeSafety('ALLOW');
    },
    reply: async (request): Promise<LiveCallReplyOutcome> => {
      requests.push(request);
      order.push(`reply:${request.callTurnIndex}:maps=${store.heardMaps?.length ?? 0}`);
      await request.storeSafety('ALLOW');
      for (const piece of REPLY) {
        if (request.signal.aborted) return { kind: 'WITHHELD_TAIL', stages: {} };
        request.release(piece, { performance: plainPerformance(false), hints: [] });
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      return { kind: 'COMPLETE', stages: { first_release: 1 } };
    },
  });
  const recognizer = new FakeCallRecognizer(script, { finalDelayMs: 5 });
  const engine = new LiveCallTurnEngine(store, binding, recognizer, fakeCallSynthesisRoute(new FakeCallSynthesis()), undefined, undefined, null,
    undefined, options.thresholdHigh);
  const channel = new FakeCallTurnChannel();
  channel.userEndMs = 60_000;
  const stream: LiveCallSpeechStream = engine.open(channel);
  let clock = 0;
  const speak = async (kind: 'loud' | 'quiet', ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      channel.captureMs = clock;
      stream.push(kind === 'loud' ? loud() : quiet(), clock);
      clock += 20;
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  const playAll = async (callTurnIndex: number) => {
    for (const p of channel.replyAudio.filter((x) => x.callTurnIndex === callTurnIndex)) {
      await stream.playout({ callTurnIndex, chunkSeq: p.chunkSeq, playedMs: (p.chunkSeq + 1) * 20 });
    }
  };
  return { store, requests, order, channel, stream, speak, playAll };
}

/** One spoken turn of two FINAL segments (the provider's transcript keeps its punctuation), answered and played out. */
const TWO_FINALS: FakeCallLine[] = [
  { text: 'مرحبا يا قنديل.', words: w(['مرحبا', 0.99], ['يا', 0.97], ['قنديل', 0.8]) },
  { text: 'عندي 3 مواعيد بكرة', words: w(['عندي', 0.95], ['3', 0.6], ['مواعيد', 0.9], ['بكرة', 0.5]) },
];
const stripWords = (lines: FakeCallLine[]): FakeCallLine[] => lines.map((line) => {
  const { words: _words, ...rest } = line as { words?: unknown; text: string };
  return rest;
});

async function oneTurn(h: ReturnType<typeof harness>) {
  await h.speak('loud', 400);
  await h.speak('quiet', 600);
  await h.speak('loud', 300);
  await h.speak('quiet', 1_000);
  await until(() => h.channel.of('TURN_COMMITTED').length === 1);
  await until(() => h.store.calls.includes('finishGeneration'));
  await h.playAll(1);
  await until(() => h.channel.of('REPLY_END').length === 1);
  await settle();
}

describe('ISR-01 WP1.4 — the committed call turn\'s hearing map (call STT path)', () => {
  it('records the map of the EXACT committed content (two FINALs, punctuation, a digit), bound to the committed turn', async () => {
    const h = harness(TWO_FINALS);
    await oneTurn(h);
    const content = h.store.commits[0]!.content!;
    expect(content).toBe('مرحبا يا قنديل. عندي 3 مواعيد بكرة');
    expect(h.store.heardMaps).toHaveLength(1);
    const recorded = h.store.heardMaps[0]!;
    expect(recorded.turnId).toBe(h.store.exchanges[0]!.userTurnId);
    expect(recorded.content).toBe(content);
    const expected = buildHeardWordMap(content, TWO_FINALS.map((l) => l as { text: string; words: RecognizedWord[] }), 0.85);
    expect(expected.kind).toBe('MAP');
    expect(recorded.map).toEqual((expected as { map: unknown }).map);
    expect(recorded.map.starts).toEqual([0, 6, 9, 16, 21, 23, 30]);
    expect(JSON.stringify(recorded.map)).not.toMatch(/[؀-ۿ]/u);
    h.stream.close();
  }, 15_000);

  it('the reply is told, with the turn itself, which words were heard uncertainly; nothing when all were clear or none are reported', async () => {
    const ask = async (line: FakeCallLine) => { const h = harness([line]); await oneTurn(h); h.stream.close(); return h.requests[0]!; };
    expect((await ask({ text: 'ببعت تلاتة ونص', words: w(['ببعت', 0.95], ['تلاتة', 0.6], ['ونص', 0.4]) } as FakeCallLine)).heardUnsurely).toEqual(['تلاتة', 'ونص']);
    expect(await ask({ text: 'ببعت تلاتة', words: w(['ببعت', 0.95], ['تلاتة', 0.9]) } as FakeCallLine)).not.toHaveProperty('heardUnsurely');
    expect(await ask({ text: 'ببعت تلاتة' } as FakeCallLine)).not.toHaveProperty('heardUnsurely');
  }, 15_000);

  it('is scheduled after the reply has started: the conversation is asked to reply before any map exists', async () => {
    const h = harness(TWO_FINALS);
    await oneTurn(h);
    expect(h.order[0]).toBe('reply:1:maps=0');
    expect(h.store.heardMaps).toHaveLength(1);
    h.stream.close();
  }, 15_000);

  it('the T_HIGH in force for the call\'s recognizer is the one recorded', async () => {
    const h = harness(TWO_FINALS, { thresholdHigh: 0.9 });
    await oneTurn(h);
    expect(h.store.heardMaps[0]!.map.thresholdHigh).toBe(0.9);
    h.stream.close();
  }, 15_000);

  it('a pure addition: commits, store commands, reply and messages are identical with the map, without words, failing, or never answering', async () => {
    const shape = (h: ReturnType<typeof harness>) => ({
      commits: h.store.commits.map((c) => ({ content: c.content, band: c.band, channel: c.channel, anchorStartMs: c.anchorStartMs, anchorEndMs: c.anchorEndMs })),
      calls: h.store.calls,
      replies: h.requests.map((r) => ({ content: r.content, callTurnIndex: r.callTurnIndex })),
      messages: h.channel.sent.map((m) => m.type),
      closed: h.store.exchanges.map((e) => e.closed?.deliveryState ?? null),
    });
    const withMap = harness(TWO_FINALS);
    await oneTurn(withMap);
    const withoutWords = harness(stripWords(TWO_FINALS));
    await oneTurn(withoutWords);
    const throwing = new InMemoryCallTurnStore();
    throwing.heardWords = 'THROW';
    const failing = harness(TWO_FINALS, { store: throwing });
    await oneTurn(failing);
    const hanging = new InMemoryCallTurnStore();
    hanging.heardWords = 'HANG';
    const stuck = harness(TWO_FINALS, { store: hanging });
    await oneTurn(stuck);

    expect(withMap.store.heardMaps).toHaveLength(1);
    expect(withoutWords.store.heardMaps).toEqual([]);
    expect(failing.store.heardMaps).toEqual([]);
    expect(stuck.store.heardMaps).toEqual([]);
    const baseline = shape(withoutWords);
    expect(shape(withMap)).toEqual(baseline);
    expect(shape(failing)).toEqual(baseline);
    expect(shape(stuck)).toEqual(baseline);
    for (const h of [withMap, withoutWords, failing, stuck]) h.stream.close();
  }, 40_000);

  it('a store without the optional command records nothing and the call goes on', async () => {
    const store = new InMemoryCallTurnStore();
    (store as { recordHeardWords?: unknown }).recordHeardWords = undefined;
    const h = harness(TWO_FINALS, { store });
    await oneTurn(h);
    expect(h.store.heardMaps).toEqual([]);
    expect(h.channel.of('REPLY_END')).toHaveLength(1);
    h.stream.close();
  }, 15_000);

  it('a drained turn (committed, never answered) gets its map too', async () => {
    const h = harness([{ text: 'مرحبا', words: w(['مرحبا', 0.99]) }, { text: 'كنت بقول', words: w(['كنت', 0.7], ['بقول', 0.95]) }]);
    await h.speak('loud', 400);
    await h.speak('quiet', 1_000);
    await until(() => h.channel.of('TURN_COMMITTED').length === 1);
    await h.speak('loud', 300);
    await h.stream.drain();
    await settle();
    expect(h.store.commits.map((c) => c.content)).toEqual(['مرحبا', 'كنت بقول']);
    expect(h.requests).toHaveLength(1);
    expect(h.store.heardMaps.map((m) => m.content)).toEqual(['مرحبا', 'كنت بقول']);
    expect(h.store.heardMaps[1]!.map.confidences).toEqual([0.7, 0.95]);
    h.stream.close();
  }, 15_000);
});

describe('ISR-01 WP1.4 — no await on the call\'s hot path (static)', () => {
  const source = readFileSync(join(__dirname, 'live-call-turn.engine.ts'), 'utf8');
  const body = (name: string) => {
    const start = source.indexOf(`  private ${name}(`);
    expect(start).toBeGreaterThan(0);
    const end = source.indexOf('\n  }\n', start);
    return source.slice(start, end);
  };

  it('the hearing map is never awaited, and its recorder awaits nothing', () => {
    expect(source).not.toMatch(/await[^;\n]*recordHearing/u);
    expect(source).not.toMatch(/await[^;\n]*recordHeardWords/u);
    const recorder = body('recordHearing');
    expect(recorder).not.toMatch(/\bawait\b/u);
    expect(recorder).toMatch(/setImmediate\(/u);
    expect(recorder).toMatch(/\.catch\(\(\) => undefined\)/u);
  });

  it('commitSpoken gains no await: the same awaits as before WP1.4', () => {
    const commit = body('async commitSpoken');
    expect((commit.match(/\bawait\b/gu) ?? []).length).toBe(5);
  });
});
