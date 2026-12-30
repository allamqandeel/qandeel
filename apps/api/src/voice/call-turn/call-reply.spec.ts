import { randomUUID } from 'node:crypto';
import { composeSpeechStyle, plainPerformance } from '../../speech-rendering/speech-performance';
import { CALL_SPEECH_PACING, CALL_SPEECH_STREAM, CallReply, callRetrievalTerms, type CallReplyEvent } from './call-reply';
import { InMemoryCallTurnStore } from './testing/in-memory-call-turn-store';
import { FakeCallSynthesis, fakeCallSynthesisRoute, type FakeCallSynthesisOptions } from './testing/fake-call-synthesis';
import { FakeCallTurnChannel } from './testing/fake-call-turn-channel';
import type { ListenSynthesisRoute } from '../listen/listen-synthesis.route';
import { SpeechAdmissionGuard, SpeechAdmissionRefused } from '../speech-admission.guard';
import { speechRetryDelayMs } from '../speech-retry.policy';
import { SpeechSynthesisFailure } from '../speech-synthesis.adapter';

/**
 * The production retry limits, quoted (a call spec imports no provider adapter); vertex-speech.adapter.spec.ts pins the
 * route's own VERTEX_SPEECH_LIMITS to these values.
 */
const PRODUCTION_RETRY_LIMITS = { retryBaseMs: 1_000, retryCapMs: 4_000, retryAfterMaxMs: 4_000 };

const FIRST = 'أهلًا بك، سعيد بسماع صوتك.';
const SECOND = 'كيف كان يومك حتى الآن؟';
const CALM = { performance: plainPerformance(false), hints: [] };

const commitInput = (content: string) => ({
  userId: 'u', callId: 'c', epoch: 1, turnId: randomUUID(), commitId: randomUUID(), channel: 'SPEECH' as const, content, band: 'HIGH' as const, anchorStartMs: 0, anchorEndMs: 20,
  terms: [], closeAssistantTurnId: randomUUID(), closeEventId: randomUUID(),
});

async function until(condition: () => boolean, ms = 3_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

async function exchange(synthesis: FakeCallSynthesisOptions = {}, extra: Partial<ConstructorParameters<typeof CallReply>[0]> = {}, route: Partial<ListenSynthesisRoute> = {}) {
  const store = new InMemoryCallTurnStore();
  const channel = new FakeCallTurnChannel();
  channel.captureMs = 5_000;
  const adapter = new FakeCallSynthesis(synthesis);
  const events: CallReplyEvent[] = [];
  const signals: string[] = [];
  const committed = await store.commit(commitInput('مرحبا'));
  await store.storeSafety({ callTurnIndex: committed.callTurnIndex!, disposition: 'ALLOW' });
  const reply = new CallReply({
    store, route: fakeCallSynthesisRoute(adapter, route), channel, signal: (op, outcome) => signals.push(`${op}:${outcome}`), observe: (e) => events.push(e), now: Date.now,
    ...extra,
  }, committed.callTurnIndex!);
  const finished = () => store.calls.includes('finishGeneration');
  /** Confirms the sent packets `from..to` (exclusive), each at its end. */
  const play = async (from: number, to: number) => {
    for (let seq = from; seq < to; seq += 1) await reply.playout({ chunkSeq: seq, playedMs: (seq + 1) * 20 });
  };
  const ends = () => channel.of('REPLY_END');
  return { store, channel, adapter, events, signals, reply, finished, play, ends, ex: () => store.exchanges[0]! };
}

describe('S8B-05 CP2 a call reply: synthesis, REPLY_AUDIO, PLAYOUT truth and the one close (CA-05-02)', () => {
  it('COMPLETE: every piece spoken in order, the phone confirms it all, closed PLAYED_OUT with the whole text', async () => {
    const h = await exchange();
    h.reply.release(FIRST, CALM);
    h.reply.release(SECOND, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    const sent = h.channel.replyAudio.length;
    expect(sent).toBeGreaterThan(0);
    expect(h.channel.replyAudio.map((p) => [p.callTurnIndex, p.chunkSeq, p.offsetMs])).toEqual(
      Array.from({ length: sent }, (_, i) => [1, i, i * 20]));
    expect(h.adapter.requests.every((r) => r.hint !== null)).toBe(true);
    await h.play(0, sent);
    await until(() => h.ends().length === 1);
    expect(h.ends()).toEqual([{ type: 'REPLY_END', callTurnIndex: 1, chunks: sent, deliveryState: 'COMPLETE' }]);
    expect(h.ex().closed).toMatchObject({ deliveryState: 'COMPLETE', heardMarkMs: sent * 20, text: FIRST + SECOND, reason: 'PLAYED_OUT' });
    // The ANDEEL track: NOT_SPEAKING up to the reply's clock start, then each confirmed packet at its instant.
    expect(h.channel.andeel[0]).toEqual({ kind: 'SILENCE', endMs: 5_000 });
    expect(h.channel.andeel.slice(1)).toEqual(Array.from({ length: sent }, (_, i) => ({ kind: 'PACKET', clockMs: 5_000 + i * 20 })));
    // AI-COST-01: one ledger row per synthesis attempt, each settled with the provider's usage.
    const rows = [...h.store.ledger.values()];
    expect(rows.length).toBe(h.adapter.requests.length);
    expect(rows.every((r) => r.kind === 'SPEECH' && r.callTurnIndex === 1 && r.outcome === 'SUCCEEDED' && r.usage.AUDIO_OUTPUT_TOKEN! > 0)).toBe(true);
    expect(h.events.filter((e) => e.kind === 'FIRST_AUDIO')).toHaveLength(1);
    // A confirmation after the close changes nothing.
    expect(await h.reply.playout({ chunkSeq: 0, playedMs: 20 })).toBe('IGNORED');
    expect(h.events.some((e) => e.kind === 'LATE' && e.what === 'PLAYOUT')).toBe(true);
  });

  it('RECOVERY-01 Task 8: each piece is synthesized with the style of the direction in effect over it (the same cut as Listen)', async () => {
    const h = await exchange();
    h.reply.release(FIRST, { performance: { language: 'ar-EG', directions: [{ at: 0, text: 'warm, unhurried' }], sensitive: false }, hints: [] });
    h.reply.release(SECOND, { performance: { language: 'ar-EG', directions: [{ at: 0, text: 'lighter, a smile' }], sensitive: true }, hints: [] });
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    expect(h.adapter.requests.map((r) => r.hint)).toEqual([
      composeSpeechStyle('ar-EG', 'warm, unhurried', false), composeSpeechStyle('ar-EG', 'lighter, a smile', true)]);
    expect(h.adapter.requests.map((r) => r.text).join(' ')).not.toMatch(/warm|lighter|Delivery|\[\[/u);
  });

  it('INTERRUPTED by the next turn (N1): only the pieces whose audio was wholly heard become the reply text', async () => {
    const h = await exchange();
    h.reply.release(FIRST, CALM);
    h.reply.release(SECOND, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    const firstEnd = h.ex().segments.find((s) => s.seq === 0)!.endMs;
    await h.play(0, firstEnd / 20 + 1);
    const next = await h.store.commit(commitInput('لحظة'));
    expect(next.closed).toMatchObject({ callTurnIndex: 1, deliveryState: 'INTERRUPTED' });
    h.reply.closedBy(next.closed!.deliveryState);
    expect(h.ends()).toEqual([expect.objectContaining({ deliveryState: 'INTERRUPTED' })]);
    expect(h.ex().closed).toMatchObject({ text: FIRST, reason: 'NEXT_TURN' });
    expect(h.reply.signal.aborted).toBe(true);
  });

  it('0317: they took back what the rest may rest on: what was made is played whole, the waiting sentence is never asked of the voice, and no failure is told', async () => {
    for (const takenBack of [true, false]) {
      let stands = true;
      const h = await exchange({ firstByteMs: 20 });
      h.reply.release(FIRST, { ...CALM, use: { stands: () => true, end: () => undefined, epoch: null } });
      if (takenBack) stands = false;
      h.reply.release(SECOND, { ...CALM, use: { stands: () => stands, end: () => { stands = false; }, epoch: null } });
      h.reply.generationEnded('WITHHELD_TAIL');
      await until(h.finished);
      expect(h.adapter.requests).toHaveLength(takenBack ? 1 : 2);
      expect(h.channel.replyAudio.length).toBeGreaterThan(0);
      expect(h.signals.filter((one) => /failure|refused/u.test(one))).toEqual([]);
    }
  });

  it('0323: refused by the database (another server changed it): the voice is not asked, and it is no failure of the voice', async () => {
    const h = await exchange();
    let over = false;
    const begin = jest.spyOn(h.store, 'beginSpeech').mockResolvedValue('KNOWLEDGE_CHANGED');
    h.reply.release(FIRST, { ...CALM, use: { stands: () => !over, end: () => { over = true; }, epoch: 4 } });
    h.reply.release(SECOND, { ...CALM, use: { stands: () => !over, end: () => { over = true; }, epoch: 4 } });
    h.reply.generationEnded('WITHHELD_TAIL');
    await until(h.finished);
    expect(begin.mock.calls[0]![0]).toMatchObject({ restsOn: { epoch: 4 } });
    expect([h.adapter.requests.length, h.channel.replyAudio.length]).toEqual([0, 0]);
    expect(h.signals.filter((one) => one.startsWith('synthesis:'))).toEqual([]);
  });

  it('0323: taken back while a sentence is being made: what is made after it is not played; NEGATIVE CONTROL: it is when nothing was taken back', async () => {
    const heard: number[] = [];
    for (const takenBack of [true, false]) {
      let stands = true;
      const h = await exchange({ firstByteMs: 5, chunkMs: 20 });
      h.reply.release(FIRST, { ...CALM, use: { stands: () => stands, end: () => { stands = false; }, epoch: null } });
      await until(() => h.channel.replyAudio.length > 0);
      if (takenBack) stands = false;
      h.reply.generationEnded('WITHHELD_TAIL');
      await until(h.finished);
      heard.push(h.channel.replyAudio.length);
      expect(h.signals.filter((one) => /failure|refused/u.test(one))).toEqual([]);
    }
    expect(heard[0]).toBeGreaterThan(0);
    expect(heard[0]).toBeLessThan(heard[1]!);
  });

  it('INTERRUPTED before any audio was heard: the reply text is empty and nothing is on the ANDEEL track', async () => {
    const h = await exchange({ firstByteMs: 50 });
    h.reply.release(FIRST, CALM);
    const next = await h.store.commit(commitInput('لا، انتظر'));
    h.reply.closedBy(next.closed!.deliveryState);
    expect(h.ex().closed).toMatchObject({ deliveryState: 'INTERRUPTED', heardMarkMs: 0, text: '' });
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(h.channel.replyAudio).toEqual([]);
    expect(h.channel.andeel).toEqual([]);
    // The cancelled attempt is settled once, never as a success, and no late chunk is sent.
    expect([...h.store.ledger.values()].every((r) => r.outcome !== 'SUCCEEDED')).toBe(true);
  });

  it('WITHHELD_TAIL: what was released is spoken and heard; the close keeps the generation\'s state', async () => {
    const h = await exchange();
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('WITHHELD_TAIL');
    await until(h.finished);
    await h.play(0, h.channel.replyAudio.length);
    await until(() => h.ends().length === 1);
    expect(h.ends()[0]).toMatchObject({ deliveryState: 'WITHHELD_TAIL' });
    expect(h.ex().closed).toMatchObject({ text: FIRST, reason: 'PLAYED_OUT' });
  });

  it('FAILED: a generation that produced no audio closes GENERATION_FAILED at once, with no synthesis and no ledger row', async () => {
    const h = await exchange();
    h.reply.generationEnded('FAILED');
    await until(() => h.ends().length === 1);
    expect(h.ends()).toEqual([{ type: 'REPLY_END', callTurnIndex: 1, chunks: 0, deliveryState: 'FAILED' }]);
    expect(h.ex().closed).toMatchObject({ deliveryState: 'FAILED', text: '', reason: 'GENERATION_FAILED' });
    expect(h.store.ledger.size).toBe(0);
  });

  it('PLAYOUT: a chunk never sent, or a mark outside its chunk, is a violation; an older or repeated mark is ignored (P1)', async () => {
    const h = await exchange();
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    const sent = h.channel.replyAudio.length;
    expect(await h.reply.playout({ chunkSeq: sent, playedMs: (sent + 1) * 20 })).toBe('VIOLATION');
    expect(await h.reply.playout({ chunkSeq: 1, playedMs: 10 })).toBe('VIOLATION');
    expect(await h.reply.playout({ chunkSeq: 1, playedMs: 40 })).toBe('APPLIED');
    const written = h.channel.andeel.length;
    expect(await h.reply.playout({ chunkSeq: 0, playedMs: 20 })).toBe('IGNORED');
    expect(await h.reply.playout({ chunkSeq: 1, playedMs: 40 })).toBe('IGNORED');
    expect(h.channel.andeel.length).toBe(written);
    expect(h.ex().markMs).toBe(40);
  });

  it('one close wins: PLAYED_OUT and the next turn racing give ONE REPLY_END and one frozen truth (P2)', async () => {
    const h = await exchange();
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    const playing = h.play(0, h.channel.replyAudio.length);
    const next = await h.store.commit(commitInput('تمام'));
    if (next.closed) h.reply.closedBy(next.closed.deliveryState);
    await playing;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(h.ends()).toHaveLength(1);
    expect(h.ends()[0]!.deliveryState).toBe(h.ex().closed!.deliveryState);
  });

  it('a known failure before audio is retried once, each attempt its own ledger row; the reply still plays', async () => {
    const h = await exchange({ failFirst: 1 });
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    const outcomes = [...h.store.ledger.values()].map((r) => r.outcome);
    expect(outcomes[0]).toBe('FAILED');
    expect(outcomes.slice(1).every((o) => o === 'SUCCEEDED')).toBe(true);
    expect(h.channel.replyAudio.length).toBeGreaterThan(0);
  });

  it('the call retrieval terms follow 0190 (lower-case, 2 – 48 characters, at most 64, no duplicates)', () => {
    const terms = callRetrievalTerms('Coffee coffee قهوة القهوة a');
    expect(terms).toEqual([...new Set(terms)]);
    expect(terms.every((t) => t === t.toLowerCase() && t.length >= 2 && t.length <= 48)).toBe(true);
    expect(callRetrievalTerms('كلمة '.repeat(200)).length).toBeLessThanOrEqual(64);
  });
});

describe('CTKL-01 QAN-BL-VOICE-10 a call reply that produced no speech is never silent', () => {
  const line = (id: 'CALL-R-01' | 'CALL-R-02' | 'CALL-R-03' | 'CALL-R-EN', n: number) => ({ id, packets: Array.from({ length: n }, (_, i) => Buffer.from([i + 1])) });

  it('the generation own failure kind chooses the line, played before the close, once', async () => {
    const asked: string[] = [];
    const h = await exchange({}, { failureLine: (cause) => { asked.push(cause); return line('CALL-R-03', 3); } });
    h.reply.generationEnded('FAILED', 'TIMEOUT');
    h.reply.generationEnded('FAILED', 'PERMANENT');
    await until(() => h.ends().length === 1);
    expect(asked).toEqual(['TIMEOUT']);
    expect(h.channel.replyAudio).toHaveLength(3);
    expect(h.events.find((e) => e.kind === 'FAILURE_LINE')).toMatchObject({ line: 'CALL-R-03', cause: 'TIMEOUT', chunks: 3 });
    expect(h.ends()[0]).toMatchObject({ chunks: 3, deliveryState: 'FAILED' });
  });

  it('a FAILED generation without a kind is UNKNOWN; a generated text whose voice never came is SPEECH', async () => {
    const asked: string[] = [];
    const failing = await exchange({}, { failureLine: (cause) => { asked.push(cause); return null; } });
    failing.reply.generationEnded('FAILED');
    await until(() => failing.ends().length === 1);
    const speech = await exchange({ failFirst: 99 }, { failureLine: (cause) => { asked.push(cause); return null; } });
    speech.reply.release(FIRST, CALM);
    speech.reply.generationEnded('COMPLETE');
    await until(() => speech.ends().length === 1);
    expect(asked).toEqual(['UNKNOWN', 'SPEECH']);
    expect(speech.ends()[0]).toMatchObject({ deliveryState: 'FAILED' });
  });

  it('no line after delivered speech: a reply cut after its first audio closes without any announcement', async () => {
    const asked: string[] = [];
    const h = await exchange({}, { failureLine: (cause) => { asked.push(cause); return line('CALL-R-02', 2); } });
    h.reply.release(FIRST, CALM);
    await until(() => h.channel.replyAudio.length > 0);
    h.reply.generationEnded('FAILED', 'TRANSIENT');
    await h.play(0, h.channel.replyAudio.length);
    await until(() => h.ends().length === 1);
    expect(asked).toEqual([]);
    expect(h.events.some((e) => e.kind === 'FAILURE_LINE')).toBe(false);
  });

  it('an interrupted reply plays nothing and never finishes (the close that follows keeps what was heard)', async () => {
    const asked: string[] = [];
    const h = await exchange({}, { failureLine: (cause) => { asked.push(cause); return line('CALL-R-02', 2); } });
    h.reply.interrupt(100);
    h.reply.generationEnded('FAILED', 'INTERRUPTED');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(asked).toEqual([]);
    expect(h.channel.replyAudio).toEqual([]);
    expect(h.finished()).toBe(false);
  });

  it('a finish the authority cannot take now is retried on the bounded schedule, and the line does not wait for it', async () => {
    const delays: number[] = [];
    const h = await exchange({}, { failureLine: () => line('CALL-R-01', 1), sleep: async (ms) => { delays.push(ms); } });
    const finish = h.store.finishGeneration.bind(h.store);
    let refusals = 2;
    h.store.finishGeneration = async (input) => { if (refusals-- > 0) throw new Error('unavailable'); return finish(input); };
    h.reply.generationEnded('FAILED', 'UNAVAILABLE');
    await until(() => h.ends().length === 1);
    expect(delays).toEqual([250, 500]);
    expect(h.channel.replyAudio).toHaveLength(1);
    expect(h.ex().closed).toMatchObject({ deliveryState: 'FAILED', reason: 'GENERATION_FAILED' });
  });

  it('a close that keeps failing stops after the last bounded attempt (never an endless loop), the line already heard', async () => {
    const delays: number[] = [];
    const h = await exchange({}, { failureLine: () => line('CALL-R-03', 3), sleep: async (ms) => { delays.push(ms); } });
    h.store.close = async () => { throw new Error('unavailable'); };
    h.reply.generationEnded('FAILED', 'TRANSIENT');
    await until(() => h.signals.includes('close:unavailable'));
    expect(delays).toEqual([250, 500, 1_000, 2_000, 4_000]);
    expect(h.channel.replyAudio).toHaveLength(3);
    expect(h.ends()).toEqual([]);
  });
});

describe('RECOVERY-01 Task 9.1 QAN-BL-VOICE-10 — speech capacity and segment recovery in a call reply', () => {
  const OVERLOADED = () => new SpeechSynthesisFailure('OVERLOADED', false, true);
  const line = (n: number) => ({ id: 'CALL-R-01' as const, packets: Array.from({ length: n }, (_, i) => Buffer.from([0xf0, i + 1])) });

  /** A virtual clock that moves only by the waits the reply takes, and the route's real policy at its slowest jitter. */
  function paced(random = () => 0.999_999) {
    let t = 0;
    const waits: number[] = [];
    return {
      waits,
      now: () => t,
      extra: { now: () => t, sleep: async (ms: number) => { waits.push(ms); t += ms; } },
      route: { retryDelayMs: (retry: number, retryAfterMs: number | null) => speechRetryDelayMs(PRODUCTION_RETRY_LIMITS, retry, retryAfterMs, random) },
    };
  }

  it('negative control (HONOR, 2026-11-27): a 429 burst on the first segment is recovered by the backoff, not lost after one quick retry', async () => {
    const p = paced();
    const h = await exchange({ script: [OVERLOADED(), OVERLOADED()] }, p.extra, p.route);
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    expect([...h.store.ledger.values()].map((r) => r.outcome)).toEqual(['FAILED', 'FAILED', 'SUCCEEDED']);
    expect(p.waits).toEqual([999, 1999]); // 0.5–1 s, then 1–2 s: inside the first segment's 3 s
    expect(h.channel.replyAudio.length).toBeGreaterThan(0);
    expect(h.events.some((e) => e.kind === 'FAILURE_LINE')).toBe(false);
    expect(h.signals.filter((s) => s.startsWith('synthesis_retry:'))).toEqual(['synthesis_retry:scheduled', 'synthesis_retry:scheduled', 'synthesis_retry:recovered']);
  });

  // RECOVERY-01 Task 11: a voice the provider refused for capacity (429) is the temporary-problem cause, never "connection".
  it('the first segment stops at its 3 s budget and the person hears the SPEECH_BUSY line; no attempt is made past it', async () => {
    const p = paced();
    const asked: string[] = [];
    const h = await exchange({ script: () => OVERLOADED() }, { ...p.extra, failureLine: (cause) => { asked.push(cause); return line(4); } }, p.route);
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => h.ends().length === 1);
    expect(h.adapter.requests).toHaveLength(3);
    expect(p.waits).toEqual([999, 1999]);
    expect(asked).toEqual(['SPEECH_BUSY']);
    expect(h.ends()[0]).toMatchObject({ deliveryState: 'FAILED', chunks: 4 });
    expect(h.signals).toContain('synthesis_retry:exhausted');
  });

  it('a later segment, prepared while the one before it plays, has 7 s: four attempts at most', async () => {
    const p = paced();
    const h = await exchange({ script: (text) => (text.includes('يومك') ? OVERLOADED() : null) }, p.extra, p.route);
    h.reply.release(FIRST, CALM);
    h.reply.release(SECOND, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    expect(h.adapter.requests.filter((r) => r.text.includes('يومك'))).toHaveLength(4);
    expect(p.waits).toEqual([999, 1999, 3999]);
  });

  it('honours Retry-After as the wait, and makes no retry when it asks for longer than the policy waits', async () => {
    const short = paced(() => 0);
    const a = await exchange({ script: [new SpeechSynthesisFailure('OVERLOADED', false, true, 2_500)] }, short.extra, short.route);
    a.reply.release(FIRST, CALM);
    a.reply.generationEnded('COMPLETE');
    await until(a.finished);
    expect(short.waits).toEqual([2_500]);
    expect([...a.store.ledger.values()].map((r) => r.outcome)).toEqual(['FAILED', 'SUCCEEDED']);

    const long = paced(() => 0);
    const b = await exchange({ script: [new SpeechSynthesisFailure('OVERLOADED', false, true, 30_000)] }, long.extra, long.route);
    b.reply.release(FIRST, CALM);
    b.reply.generationEnded('COMPLETE');
    await until(() => b.ends().length === 1);
    expect(b.adapter.requests).toHaveLength(1);
    expect(b.ends()[0]).toMatchObject({ deliveryState: 'FAILED' });
  });

  it('never retries what may not be retried: a refusal, a timeout, a denied credential', async () => {
    for (const failure of [new SpeechSynthesisFailure('REJECTED', false, true), new SpeechSynthesisFailure('TIMEOUT', false, true),
      new SpeechSynthesisFailure('UNAUTHORIZED', false, true)]) {
      const p = paced();
      const h = await exchange({ script: [failure] }, p.extra, p.route);
      h.reply.release(FIRST, CALM);
      h.reply.generationEnded('COMPLETE');
      await until(() => h.ends().length === 1);
      expect(h.adapter.requests).toHaveLength(1);
    }
  });

  it('RECOVERY-01 Task 9.1 (D-T91-4): a 429 that names a per-day quota (permanent) is never retried; a pacing 429 is', async () => {
    const dead = paced(() => 0);
    const h = await exchange({ script: [new SpeechSynthesisFailure('OVERLOADED', false, true, null, true)] }, dead.extra, dead.route);
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => h.ends().length === 1);
    expect(h.adapter.requests).toHaveLength(1);
    expect(dead.waits).toEqual([]);
    expect(h.ends()[0]).toMatchObject({ deliveryState: 'FAILED' });
    const pacing = paced(() => 0);
    const p = await exchange({ script: [new SpeechSynthesisFailure('OVERLOADED', false, true)] }, pacing.extra, pacing.route);
    p.reply.release(FIRST, CALM);
    p.reply.generationEnded('COMPLETE');
    await until(p.finished);
    expect(p.adapter.requests).toHaveLength(2);
  });

  // RECOVERY-01 Task 11 (PO device finding, 2026-12-12): after two 429s the instance's pace refused a reply's segment and the
  // reply's audio ended there with the "connection problem" line, although nothing had been asked of the provider.
  it('a segment the instance’s pace refuses waits and asks again inside its budget (no provider request while refused)', async () => {
    const p = paced();
    const real = new SpeechAdmissionGuard({ maxInFlight: 4, maxQueued: 8, maxQueueWaitMs: 1_000, breakerErrors: 5, breakerWindowMs: 60_000, breakerOpenMs: 30_000 });
    let refusals = 2;
    const admission = Object.assign(Object.create(real), {
      enter: async (o: Parameters<SpeechAdmissionGuard['enter']>[0]) => { if (refusals > 0) { refusals -= 1; throw new SpeechAdmissionRefused('RATE_LIMITED'); } return real.enter(o); },
    }) as SpeechAdmissionGuard;
    const asked: string[] = [];
    const h = await exchange({}, { ...p.extra, failureLine: (cause) => { asked.push(cause); return line(4); } }, { ...p.route, admission });
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    expect(h.adapter.requests).toHaveLength(1); // the refusals cost nothing: one request, after them
    expect(p.waits).toEqual([999, 1999]);
    expect(asked).toEqual([]);
    expect(h.channel.replyAudio.length).toBeGreaterThan(0);
    expect(h.signals).toEqual(expect.arrayContaining(['synthesis:overloaded', 'synthesis_retry:admission_wait', 'synthesis_retry:recovered']));
  });

  it('a segment the pace keeps refusing past its budget ends with the temporary line (SPEECH_BUSY), never the connection line', async () => {
    const p = paced();
    const real = new SpeechAdmissionGuard({ maxInFlight: 4, maxQueued: 8, maxQueueWaitMs: 1_000, breakerErrors: 5, breakerWindowMs: 60_000, breakerOpenMs: 30_000 });
    const admission = Object.assign(Object.create(real), {
      enter: async () => { throw new SpeechAdmissionRefused('RATE_LIMITED'); },
    }) as SpeechAdmissionGuard;
    const asked: string[] = [];
    const h = await exchange({}, { ...p.extra, failureLine: (cause) => { asked.push(cause); return line(4); } }, { ...p.route, admission });
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => h.ends().length === 1);
    expect(h.adapter.requests).toHaveLength(0);
    expect(p.waits).toEqual([999, 1999]); // bounded by the first segment's 3 s budget
    expect(asked).toEqual(['SPEECH_BUSY']);
  });

  it('the instance’s admission slot is free during the backoff (another reply may use it), and is taken again for the retry', async () => {
    const admission = new SpeechAdmissionGuard({ maxInFlight: 1, maxQueued: 0, maxQueueWaitMs: 10, breakerErrors: 5, breakerWindowMs: 60_000, breakerOpenMs: 30_000 });
    let resume!: () => void;
    const backingOff = new Promise<void>((resolve) => { resume = resolve; });
    let waiting = false;
    const h = await exchange({ script: [OVERLOADED()] }, { sleep: async () => { waiting = true; await backingOff; } }, { admission, retryDelayMs: () => 600 });
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => waiting);
    const other = await admission.enter(); // refused QUEUE_FULL if the backing-off segment still held the one slot
    other();
    resume();
    await until(h.finished);
    expect([...h.store.ledger.values()].map((r) => r.outcome)).toEqual(['FAILED', 'SUCCEEDED']);
  });

  it('a backoff ends at once when the reply is interrupted: no later attempt, no further ledger row', async () => {
    let waiting = false;
    const h = await exchange({ script: [OVERLOADED()] }, { sleep: () => { waiting = true; return new Promise<void>(() => undefined); } }, { retryDelayMs: () => 600 });
    h.reply.release(FIRST, CALM);
    await until(() => waiting);
    h.reply.interrupt(1_000);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(h.adapter.requests).toHaveLength(1);
    expect([...h.store.ledger.values()].map((r) => r.outcome)).toEqual(['FAILED']);
  });

  it('an open breaker is waited out inside the budget (it reached no provider and wrote nothing), then the segment is made', async () => {
    const p = paced();
    const admission = new SpeechAdmissionGuard({ maxInFlight: 4, maxQueued: 8, maxQueueWaitMs: 1_000, breakerErrors: 1, breakerWindowMs: 60_000, breakerOpenMs: 1_500 }, p.now);
    admission.recordFailure(new SpeechSynthesisFailure('UNAVAILABLE', false, true));
    const h = await exchange({}, p.extra, { ...p.route, admission });
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    expect(p.waits[0]).toBe(1_500);
    expect([...h.store.ledger.values()].map((r) => r.outcome)).toEqual(['SUCCEEDED']);
    expect(h.signals).toEqual(expect.arrayContaining(['synthesis:overloaded', 'synthesis_retry:admission_wait', 'synthesis_retry:recovered']));
  });

  it('speech lost part-way: the SPEECH line follows the spoken audio (chunkSeq continuing), heard on the ANDEEL track, never stored as the reply', async () => {
    const asked: string[] = [];
    const h = await exchange({ script: (text) => (text.includes('يومك') ? new SpeechSynthesisFailure('REJECTED', false, true) : null) },
      { failureLine: (cause) => { asked.push(cause); return line(5); } });
    h.reply.release(FIRST, CALM);
    h.reply.release(SECOND, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    const spoken = h.ex().segments.find((s) => s.seq === 0)!.endMs / 20;
    expect(asked).toEqual(['SPEECH']);
    expect(h.channel.replyAudio).toHaveLength(spoken + 5);
    expect(h.channel.replyAudio.map((p) => [p.chunkSeq, p.offsetMs])).toEqual(Array.from({ length: spoken + 5 }, (_, i) => [i, i * 20]));
    expect(h.channel.replyAudio.slice(spoken).map((p) => p.packet[0])).toEqual([0xf0, 0xf0, 0xf0, 0xf0, 0xf0]);
    expect(h.signals).toContain('failure_line:played_after_speech');
    // The phone's marks: one inside the reply, then the line's last packet.
    await h.reply.playout({ chunkSeq: 3, playedMs: 80 });
    expect(await h.reply.playout({ chunkSeq: spoken + 4, playedMs: (spoken + 5) * 20 })).toBe('APPLIED');
    await until(() => h.ends().length === 1);
    expect(h.ends()[0]).toMatchObject({ deliveryState: 'WITHHELD_TAIL', chunks: spoken + 5 });
    expect(h.ex().closed).toMatchObject({ deliveryState: 'WITHHELD_TAIL', heardMarkMs: spoken * 20, text: FIRST, reason: 'PLAYED_OUT' });
    // Reply packets at their instants from the reply's clock start (its first mark: capture 5 000 + 20 - 80), then the
    // line's right after them, with no hole and no overlap.
    expect(h.channel.andeel.filter((q) => q.kind === 'PACKET').map((q) => (q as { clockMs: number }).clockMs))
      .toEqual(Array.from({ length: spoken + 5 }, (_, i) => 4_940 + i * 20));
  });

  it('no line after speech when the person is already speaking again; none for a brain-withheld tail', async () => {
    const speaking = await exchange({ script: (text) => (text.includes('يومك') ? new SpeechSynthesisFailure('REJECTED', false, true) : null) },
      { failureLine: () => null });
    speaking.reply.release(FIRST, CALM);
    speaking.reply.release(SECOND, CALM);
    speaking.reply.generationEnded('COMPLETE');
    await until(speaking.finished);
    expect(speaking.signals).toContain('failure_line:none');
    expect(speaking.events.some((e) => e.kind === 'FAILURE_LINE')).toBe(false);

    const asked: string[] = [];
    const withheld = await exchange({}, { failureLine: (cause) => { asked.push(cause); return line(2); } });
    withheld.reply.release(FIRST, CALM);
    withheld.reply.generationEnded('WITHHELD_TAIL');
    await until(withheld.finished);
    expect(asked).toEqual([]);
  });
});

describe('RECOVERY-01 Task 9.1 (R-3): no paid retry for a segment that can no longer be spoken', () => {
  it('the first segment fails for good; the second, already running, fails retryably later and is NOT attempted again', async () => {
    const order: number[] = [];
    let attempt = 0;
    const h = await exchange({
      // The first segment's attempt fails at once; the second's (already pipelined) fails 30 ms later.
      firstByteMs: () => { attempt += 1; order.push(attempt); return attempt === 1 ? 0 : 30; },
      script: (text) => (text.includes('أهلًا') ? new SpeechSynthesisFailure('REJECTED', false, true) : new SpeechSynthesisFailure('OVERLOADED', false, true)),
    }, { failureLine: () => null });
    h.reply.release(FIRST, CALM);
    h.reply.release(SECOND, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const second = h.adapter.requests.filter((r) => r.text.includes('يومك'));
    expect(second).toHaveLength(1);
    expect(h.adapter.requests).toHaveLength(2);
    expect(h.signals).not.toContain('synthesis_retry:scheduled');
    expect(h.signals).not.toContain('synthesis_retry:exhausted');
    expect(h.ends()[0]).toMatchObject({ deliveryState: 'FAILED' });
  });
});

describe('RECOVERY-01 Task 9.1 closure — speech is asked for at the pace it is heard (Gemini 429 bursts on long replies)', () => {
  /** Six sentences of about 4 s of audio each (the fake makes 40 ms per 0.25 character). */
  const SENTENCES = Array.from({ length: 6 }, (_, i) => `جملة رقم ${i + 1} من رد طويل.`);

  function virtualClock() {
    let t = 0;
    return { now: () => t, extra: { now: () => t, sleep: async (ms: number) => { t += ms; } } };
  }

  it('a long reply: the first two segments at once, every later one only while at most 10 s are produced and unheard; all spoken once', async () => {
    const clock = virtualClock();
    const asked: Array<{ at: number; unheardMs: number }> = [];
    let reply: CallReply | null = null;
    const h = await exchange({
      charsPerChunk: 0.25,
      script: () => { asked.push({ at: clock.now(), unheardMs: reply!.producedMs - clock.now() }); return null; },
    }, clock.extra);
    reply = h.reply;
    for (const sentence of SENTENCES) h.reply.release(sentence, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished, 10_000);
    expect(h.adapter.requests).toHaveLength(SENTENCES.length);
    expect(new Set(h.adapter.requests.map((r) => r.text)).size).toBe(SENTENCES.length);
    expect(asked.slice(0, 2).map((a) => a.at)).toEqual([0, 0]);
    // Decided at the lookahead; by the time the provider is asked, the one segment still synthesizing beside it (about
    // 4 s here) may have added its audio: never more.
    for (const a of asked.slice(2)) expect(a.unheardMs).toBeLessThanOrEqual(CALL_SPEECH_PACING.lookaheadMs + 4_000);
    // Paced, not burst: the last segment is asked for after the person has heard part of the reply.
    expect(asked[asked.length - 1]!.at).toBeGreaterThan(0);
    expect(h.events.some((e) => e.kind === 'FAILURE_LINE')).toBe(false);
    const sent = h.channel.replyAudio.length;
    await h.play(0, sent);
    await until(() => h.ends().length === 1);
    expect(h.ends()[0]).toMatchObject({ deliveryState: 'COMPLETE', chunks: sent });
    expect(h.ex().closed).toMatchObject({ text: SENTENCES.join('') });
  });

  it('a confirmed playout is never needed: with no confirmation at all the reply still finishes (played time follows the clock)', async () => {
    const clock = virtualClock();
    const h = await exchange({ charsPerChunk: 0.25 }, clock.extra);
    for (const sentence of SENTENCES) h.reply.release(sentence, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished, 10_000);
    expect(h.adapter.requests).toHaveLength(SENTENCES.length);
  });

  // The real call of 2026-12-30, reply 5: the time the reply was held counted as heard, so its last sentence waited 8 s
  // for the instance's rate, and became the recovery line with 24 s of audio still to be played.
  it('R3 WP1: the time a reply is held is not heard: a segment waits for the rate as long as the audio really ahead lasts, and nothing is lost', async () => {
    let t = 0;
    const waits: Array<{ aheadMs: number; waitMs: number }> = [];
    const real = new SpeechAdmissionGuard({ maxInFlight: 4, maxQueued: 8, maxQueueWaitMs: 1_000, breakerErrors: 5, breakerWindowMs: 60_000, breakerOpenMs: 30_000 });
    let reply: CallReply | null = null;
    const admission = Object.assign(Object.create(real), {
      enter: async (o: Parameters<SpeechAdmissionGuard['enter']>[0]) => {
        waits.push({ aheadMs: o!.neededInMs!, waitMs: o!.maxRateWaitMs! });
        // The third segment: held again while it waits, and the wait it was given runs out.
        if (waits.length === 3) {
          reply!.hold(9_000);
          t += o!.maxRateWaitMs! + 1;
          throw new SpeechAdmissionRefused('RATE_LIMITED');
        }
        return real.enter(o);
      },
    }) as SpeechAdmissionGuard;
    const lines: string[] = [];
    const h = await exchange({ charsPerChunk: 0.25 }, { now: () => t, sleep: () => new Promise(() => undefined), failureLine: (cause) => { lines.push(cause); return null; } }, { admission });
    h.channel.reversible = true;
    reply = h.reply;
    h.reply.release(SENTENCES[0]!, CALM);
    h.reply.release(SENTENCES[1]!, CALM);
    await until(() => h.signals.filter((s) => s === 'synthesis:success').length === 2);
    const produced = h.reply.producedMs;
    // 1 s heard, then held for 4 s.
    t = 1_000;
    await h.play(0, 50);
    h.reply.hold(5_000);
    t = 5_000;
    expect(h.reply.resume()).toBe(true);
    h.reply.release(SENTENCES[2]!, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => waits.length >= 3);
    expect(waits[2]).toEqual({ aheadMs: produced - 1_000, waitMs: Math.max(7_000, produced - 1_000 - CALL_SPEECH_PACING.rateMarginMs) });
    await until(() => h.adapter.requests.length === 3);
    expect(h.reply.resume()).toBe(true);
    await until(h.finished);
    expect(lines).toEqual([]);
    expect(h.reply.producedMs).toBeGreaterThan(produced);
  });

  // The real call of 2026-12-30 (second), replies 7 and 8: after two refusals of an EARLIER turn the instance's own pace fell to
  // 7 a minute. The voice service accepted everything it was asked from then on, yet both replies ended with the recovery
  // line, because the server gave the last segment up without asking for it.
  const paceRefuses = (clock: ReturnType<typeof virtualClock>) => {
    const asks: Array<boolean> = [];
    const real = new SpeechAdmissionGuard({ maxInFlight: 4, maxQueued: 8, maxQueueWaitMs: 1_000, breakerErrors: 5, breakerWindowMs: 60_000, breakerOpenMs: 30_000 });
    const admission = Object.assign(Object.create(real), {
      enter: async (o: Parameters<SpeechAdmissionGuard['enter']>[0]) => {
        asks.push(o!.first === true);
        // The pace has no room for a later segment: its whole wait passes.
        if (!o!.first) { await clock.extra.sleep(o!.maxRateWaitMs! + 1); throw new SpeechAdmissionRefused('RATE_LIMITED'); }
        return real.enter(o);
      },
    }) as SpeechAdmissionGuard;
    return { asks, admission };
  };

  it('R3 WP1: a segment the instance’s own pace held past its budget is asked for once before the reply is given up: the reply is whole', async () => {
    const clock = virtualClock();
    const { asks, admission } = paceRefuses(clock);
    const lines: string[] = [];
    const h = await exchange({}, { ...clock.extra, failureLine: (cause) => { lines.push(cause); return null; } }, { admission });
    h.reply.release(SENTENCES[0]!, CALM);
    h.reply.release(SENTENCES[1]!, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    expect(lines).toEqual([]);
    expect(h.adapter.requests).toHaveLength(2);
    expect(asks.filter((first) => first)).toHaveLength(2);
    expect(h.signals).toEqual(expect.arrayContaining(['synthesis_retry:recovered']));
  });

  it('R3 WP1: that one request is the last: refused by the voice service, the temporary line follows and nothing more is asked', async () => {
    const clock = virtualClock();
    const { admission } = paceRefuses(clock);
    const lines: string[] = [];
    const h = await exchange({ script: [null, ...Array.from({ length: 3 }, () => new SpeechSynthesisFailure('OVERLOADED', false, true))] }, { ...clock.extra, failureLine: (cause) => { lines.push(cause); return null; } }, { admission });
    h.reply.release(SENTENCES[0]!, CALM);
    h.reply.release(SENTENCES[1]!, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    expect(lines).toEqual(['SPEECH_BUSY']);
    expect(h.adapter.requests).toHaveLength(2);
  });

  it('interrupted while paced: no segment is asked for after the barge-in (no audio made for nothing)', async () => {
    const clock = virtualClock();
    const h = await exchange({ charsPerChunk: 0.25 }, { now: clock.now });
    for (const sentence of SENTENCES) h.reply.release(sentence, CALM);
    h.reply.generationEnded('COMPLETE');
    // Real time does not move the virtual clock: the reply holds at its lookahead.
    await until(() => h.adapter.requests.length >= 3 && h.channel.replyAudio.length >= 300);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const before = h.adapter.requests.length;
    expect(before).toBeLessThan(SENTENCES.length);
    const next = await h.store.commit(commitInput('لحظة'));
    h.reply.closedBy(next.closed!.deliveryState);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(h.reply.signal.aborted).toBe(true);
    expect(h.adapter.requests).toHaveLength(before);
  });

});

describe('RECOVERY-01 Task 9.1 closure — a speech segment is judged by its progress, not by a total timer (C02#3)', () => {
  const SHORT = 'مرحبًا يا صديقي.';
  const line = (n: number) => ({ id: 'CALL-R-01' as const, packets: Array.from({ length: n }, (_, i) => Buffer.from([0xf0, i + 1])) });

  it('a slow stream that keeps delivering is heard whole: the route bound is only a 3× backstop, and 2.5 s gaps are kept', async () => {
    const h = await exchange({ chunkMs: 2_500 });
    h.reply.release(SHORT, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished, 15_000);
    expect(h.adapter.requests).toHaveLength(1);
    expect(h.adapter.requests[0]!.timeoutMs).toBe(10_000 * CALL_SPEECH_STREAM.wholeBackstopFactor);
    const sent = h.channel.replyAudio.length;
    await h.play(0, sent);
    await until(() => h.ends().length === 1);
    expect(h.ends()[0]).toMatchObject({ deliveryState: 'COMPLETE' });
    expect(h.events.some((e) => e.kind === 'FAILURE_LINE')).toBe(false);
  }, 20_000);

  it('a stream that stops delivering for 3 s after its audio began is a TIMEOUT: not retried, the recovery line follows the speech', async () => {
    const asked: string[] = [];
    const h = await exchange({ chunkMs: 3_600 }, { failureLine: (cause) => { asked.push(cause); return line(3); } });
    h.reply.release(SHORT, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => asked.length === 1 && h.finished(), 15_000);
    expect(h.adapter.requests).toHaveLength(1);
    expect(asked).toEqual(['SPEECH']);
    expect(h.signals).toContain('synthesis:provider_failure');
  }, 20_000);
});

describe('RECOVERY-01 Task 9.1 closure — two calls under one provider quota (the C03 ∥ C04 429 storm)', () => {
  /** A provider that answers 429 past `quota` requests in any `windowMs` (a refused request does not count), as Gemini TTS did. */
  function quotaProvider(quota: number, windowMs: number) {
    const accepted: number[] = [];
    const refused: string[] = [];
    const asked: Array<{ text: string; at: number }> = [];
    const script = (text: string) => {
      const now = Date.now();
      asked.push({ text, at: now });
      while (accepted.length > 0 && now - accepted[0]! >= windowMs) accepted.shift();
      if (accepted.length >= quota) {
        refused.push(text);
        return new SpeechSynthesisFailure('OVERLOADED', false, true);
      }
      accepted.push(now);
      return null;
    };
    return { script, refused, asked };
  }
  const RATE_LIMITS = {
    maxInFlight: 4, maxQueued: 8, maxQueueWaitMs: 1_000, breakerErrors: 5, breakerWindowMs: 60_000, breakerOpenMs: 30_000,
    // The real proportions, 1.5 s standing for a minute: 15 a "minute" (600 a real minute), 3 back to back, floor 6.
    rate: { perMinute: 600, minPerMinute: 240, burst: 3, overloadedFactor: 0.7, overloadedCooldownMs: 200 },
  };
  const A = Array.from({ length: 12 }, (_, i) => `الجملة ${i + 1} من المكالمة الأولى.`);
  const B = Array.from({ length: 8 }, (_, i) => `الجملة ${i + 1} من المكالمة الثانية.`);

  async function pair(limits: ConstructorParameters<typeof SpeechAdmissionGuard>[0], quota = 24) {
    const provider = quotaProvider(quota, 1_500);
    const admission = new SpeechAdmissionGuard(limits);
    const retryDelayMs = (retry: number, retryAfterMs: number | null) => speechRetryDelayMs({ retryBaseMs: 100, retryCapMs: 400, retryAfterMaxMs: 400 }, retry, retryAfterMs);
    const lines: string[] = [];
    const failureLine = (cause: string) => { lines.push(cause); return { id: 'CALL-R-01' as const, packets: [Buffer.from([0xf0, 1])] }; };
    const a = await exchange({ script: provider.script }, { failureLine }, { admission, retryDelayMs });
    const b = await exchange({ script: provider.script }, { failureLine }, { admission, retryDelayMs });
    for (const sentence of A) a.reply.release(sentence, CALM);
    a.reply.generationEnded('COMPLETE');
    await new Promise((resolve) => setTimeout(resolve, 30));
    const bReleasedAt = Date.now();
    for (const sentence of B) b.reply.release(sentence, CALM);
    b.reply.generationEnded('COMPLETE');
    await until(() => a.finished() && b.finished(), 25_000);
    return { a, b, provider, lines, bReleasedAt };
  }

  it('paced by the instance rate: no 429 at all, every segment of both calls asked for once and spoken, the second call starts at once', async () => {
    const { a, b, provider, lines, bReleasedAt } = await pair(RATE_LIMITS);
    expect(provider.refused).toEqual([]);
    expect(lines).toEqual([]);
    expect(a.adapter.requests.map((r) => r.text)).toEqual(A);
    expect(b.adapter.requests.map((r) => r.text)).toEqual(B);
    for (const h of [a, b]) expect(h.signals.filter((x) => x.startsWith('synthesis') && x !== 'synthesis:success')).toEqual([]);
    // Paced, not refused: the 20 segments were spread out (15 a "minute" of 1.5 s, 3 back to back).
    const asked = provider.asked.map((x) => x.at);
    expect(Math.max(...asked) - Math.min(...asked)).toBeGreaterThanOrEqual(1_000);
    // The second call's first segment is never held by the pacing: it did not wait behind the first call's long reply.
    const bFirst = provider.asked.find((x) => x.text === B[0])!;
    expect(bFirst.at - bReleasedAt).toBeLessThan(150);
  }, 20_000);

  it('a provider capacity BELOW the configured rate (it moves): 429s slow the pace, no storm follows, both calls are spoken whole', async () => {
    const { a, b, provider, lines } = await pair(RATE_LIMITS, 8);
    expect(provider.refused.length).toBeGreaterThan(0);
    // Measured: 5 (no slowdown on a 429: 15; no rate at all: 14 and two recovery lines).
    expect(provider.refused.length).toBeLessThanOrEqual(6);
    expect(lines).toEqual([]);
    // Every segment spoken; a refused attempt is retried (the same text again), never a different order or a loss.
    expect(a.adapter.requests.map((r) => r.text).filter((t, i, all) => all.indexOf(t) === i)).toEqual(A);
    expect(b.adapter.requests.map((r) => r.text).filter((t, i, all) => all.indexOf(t) === i)).toEqual(B);
    for (const h of [a, b]) expect(h.events.some((e) => e.kind === 'FAILURE_LINE')).toBe(false);
  }, 40_000);
});

describe('RECOVERY-01 Task 11 — a reply never STARTS over a person who is speaking (the start is withheld, never lost)', () => {
  const THIRD = 'أنا أسمعك جيدًا.';
  const ALL = [FIRST, SECOND, THIRD];
  const withheld = (h: Awaited<ReturnType<typeof exchange>>) => h.events.flatMap((e) => (e.kind === 'REPLY_WITHHELD' ? [e.phase] : []));
  const quiet = () => new Promise((resolve) => setTimeout(resolve, 150));
  /** A reply whose person may be speaking: the engine's predicate, as a switch. */
  const speaking = async (synthesis: FakeCallSynthesisOptions = {}, initially = true) => {
    const person = { speaking: initially, asked: 0 };
    const h = await exchange(synthesis, { personSpeaking: () => { person.asked += 1; return person.speaking; } });
    return { ...h, person };
  };

  it('(a) the person is speaking before the first audio: no packet is sent and no synthesis is started', async () => {
    const h = await speaking();
    for (const piece of ALL) h.reply.release(piece, CALM);
    h.reply.generationEnded('COMPLETE');
    await quiet();
    expect(h.adapter.requests).toEqual([]);
    expect(h.store.ledger.size).toBe(0);
    expect(h.channel.replyAudio).toEqual([]);
    expect(withheld(h)).toEqual(['WITHHELD']);
    // Withheld is not failed: the generation is not finished, nothing is closed, no recovery line is asked for.
    expect(h.finished()).toBe(false);
    expect(h.ends()).toEqual([]);
    expect(h.events.some((e) => e.kind === 'FIRST_AUDIO' || e.kind === 'FAILURE_LINE')).toBe(false);
    expect(h.reply.hearing).toMatchObject({ withheld: true, heardMs: 0 });
    h.reply.abort();
  });

  it('(a) speech that begins while synthesis is in flight: what was asked for ends and is kept, nothing new is asked for, nothing is sent', async () => {
    const h = await speaking({ firstByteMs: 40 }, false);
    for (const piece of ALL) h.reply.release(piece, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => h.adapter.requests.length === 2); // two at a time, already asked for
    h.person.speaking = true;
    await quiet();
    expect(h.adapter.requests.map((r) => r.text)).toEqual([FIRST, SECOND]);
    expect([...h.store.ledger.values()].map((r) => r.outcome)).toEqual(['SUCCEEDED', 'SUCCEEDED']); // not cancelled
    expect(h.channel.replyAudio).toEqual([]);
    expect(withheld(h)).toEqual(['WITHHELD']);
    expect(h.finished()).toBe(false);

    // (b) their speech ended without a turn: the whole reply, from chunk 0, in order, complete.
    h.person.speaking = false;
    expect(h.reply.releaseWithheld()).toBe(true);
    expect(h.channel.replyAudio.length).toBeGreaterThan(0); // what was kept goes at once
    await until(h.finished);
    const sent = h.channel.replyAudio.length;
    expect(h.channel.replyAudio.map((p) => [p.chunkSeq, p.offsetMs])).toEqual(Array.from({ length: sent }, (_, i) => [i, i * 20]));
    expect(h.adapter.requests.map((r) => r.text)).toEqual(ALL); // each segment asked for once
    expect(h.channel.resumes).toEqual([]); // the phone never had it: no REPLY_RESUME
    expect(withheld(h)).toEqual(['WITHHELD', 'RELEASED']);
    expect(h.events.filter((e) => e.kind === 'FIRST_AUDIO')).toHaveLength(1);
    await h.play(0, sent);
    await until(() => h.ends().length === 1);
    expect(h.ends()).toEqual([{ type: 'REPLY_END', callTurnIndex: 1, chunks: sent, deliveryState: 'COMPLETE' }]);
    expect(h.ex().closed).toMatchObject({ deliveryState: 'COMPLETE', heardMarkMs: sent * 20, text: ALL.join(''), reason: 'PLAYED_OUT' });
    expect(h.reply.releaseWithheld()).toBe(false);
  });

  it('(b) withheld before any synthesis, then released: the reply is synthesized and delivered whole from chunk 0', async () => {
    const h = await speaking();
    for (const piece of ALL) h.reply.release(piece, CALM);
    h.reply.generationEnded('COMPLETE');
    await quiet();
    h.person.speaking = false;
    expect(h.reply.releaseWithheld()).toBe(true);
    await until(h.finished);
    const sent = h.channel.replyAudio.length;
    expect(sent).toBeGreaterThan(0);
    expect(h.channel.replyAudio.map((p) => p.chunkSeq)).toEqual(Array.from({ length: sent }, (_, i) => i));
    await h.play(0, sent);
    await until(() => h.ends().length === 1);
    expect(h.ex().closed).toMatchObject({ deliveryState: 'COMPLETE', text: ALL.join(''), reason: 'PLAYED_OUT' });
  });

  it('(b) a start still kept once the person is quiet goes with the next packet produced, whole (never stranded)', async () => {
    const h = await speaking({ firstByteMs: 30, chunkMs: 10 }, false);
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    h.person.speaking = true;
    await until(() => withheld(h).length === 1);
    expect(h.channel.replyAudio).toEqual([]);
    h.person.speaking = false; // no release is called: the reply itself sees it
    await until(h.finished);
    const sent = h.channel.replyAudio.length;
    expect(h.channel.replyAudio.map((p) => p.chunkSeq)).toEqual(Array.from({ length: sent }, (_, i) => i));
    expect(withheld(h)).toEqual(['WITHHELD', 'RELEASED']);
    await h.play(0, sent);
    await until(() => h.ends().length === 1);
    expect(h.ex().closed).toMatchObject({ deliveryState: 'COMPLETE', text: FIRST });
  });

  it('(c) their speech became the next turn: closed INTERRUPTED by NEXT_TURN, heard 0, and no packet was ever sent', async () => {
    const h = await speaking({ firstByteMs: 40 }, false);
    for (const piece of ALL) h.reply.release(piece, CALM);
    h.person.speaking = true;
    await quiet(); // two segments produced and kept
    expect(h.reply.hearing).toEqual({ bargedIn: false, audioSent: true, heardMs: 0, withheld: true });
    const next = await h.store.commit(commitInput('وكمان عايز أقول'));
    expect(next.closed).toMatchObject({ callTurnIndex: 1, deliveryState: 'INTERRUPTED' });
    h.reply.closedBy(next.closed!.deliveryState);
    expect(h.ex().closed).toMatchObject({ deliveryState: 'INTERRUPTED', heardMarkMs: 0, text: '', reason: 'NEXT_TURN' });
    // The phone is told the truth: it was sent no chunk of this reply.
    expect(h.ends()).toEqual([{ type: 'REPLY_END', callTurnIndex: 1, chunks: 0, deliveryState: 'INTERRUPTED' }]);
    h.person.speaking = false;
    expect(h.reply.releaseWithheld()).toBe(false);
    await quiet();
    expect(h.channel.replyAudio).toEqual([]);
    expect(h.channel.andeel).toEqual([]);
    expect(h.adapter.requests.map((r) => r.text)).toEqual([FIRST, SECOND]);
    expect(h.events.some((e) => e.kind === 'FIRST_AUDIO' || e.kind === 'FAILURE_LINE')).toBe(false);
    expect(h.signals.some((s) => s.startsWith('failure_line'))).toBe(false);
  });

  it('(d) the person speaks AFTER the first packet was sent: nothing is withheld, the reply is exactly as without the predicate', async () => {
    const h = await speaking({ chunkMs: 2 }, false);
    for (const piece of ALL) h.reply.release(piece, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => h.channel.replyAudio.length > 0);
    h.person.speaking = true;
    const askedAtFirstAudio = h.person.asked;
    await until(h.finished);
    expect(h.person.asked).toBe(askedAtFirstAudio); // never consulted once audio began
    expect(withheld(h)).toEqual([]);
    const sent = h.channel.replyAudio.length;
    expect(h.channel.replyAudio.map((p) => p.chunkSeq)).toEqual(Array.from({ length: sent }, (_, i) => i));
    expect(h.adapter.requests.map((r) => r.text)).toEqual(ALL);
    await h.play(0, sent);
    await until(() => h.ends().length === 1);
    expect(h.ends()).toEqual([{ type: 'REPLY_END', callTurnIndex: 1, chunks: sent, deliveryState: 'COMPLETE' }]);
    expect(h.ex().closed).toMatchObject({ deliveryState: 'COMPLETE', text: ALL.join('') });
  });

  it('(e) the call ends or the connection is lost while withheld: stopped, and nothing kept is ever sent', async () => {
    const h = await speaking({ firstByteMs: 40 }, false);
    for (const piece of ALL) h.reply.release(piece, CALM);
    h.person.speaking = true;
    await quiet();
    h.reply.interrupt(null); // the engine's drain / close
    h.person.speaking = false;
    expect(h.reply.signal.aborted).toBe(true);
    expect(h.reply.releaseWithheld()).toBe(false);
    h.reply.generationEnded('COMPLETE');
    await quiet();
    expect(h.channel.replyAudio).toEqual([]);
    expect(h.adapter.requests.map((r) => r.text)).toEqual([FIRST, SECOND]);
    // Left for the close that follows (N1, the call's end, the sweep), as any interrupted reply: never finished as FAILED.
    expect(h.finished()).toBe(false);
    expect(h.events.some((e) => e.kind === 'FAILURE_LINE')).toBe(false);
  });
});

describe('RECOVERY-01 Task 11 — final call reliability: the first segment\'s retry and the downlink pace', () => {
  const OVERLOADED = () => new SpeechSynthesisFailure('OVERLOADED', false, true);
  const PRODUCTION = { retryBaseMs: 1_000, retryCapMs: 4_000, retryAfterMaxMs: 4_000 };

  it('reply #5: a backoff drawn past the first segment\'s budget is shortened to end at it, so the third attempt is still made (never given up 1.3 s into 3 s)', async () => {
    // A virtual clock: each provider refusal takes 140 ms (reply #5: ~140 ms each), each wait takes what it waits.
    let t = 0;
    const waits: number[] = [];
    const h = await exchange(
      { script: (_text, attempt) => (attempt <= 2 ? ((t += 140), OVERLOADED()) : null) },
      { now: () => t, sleep: async (ms: number) => { waits.push(ms); t += ms; } },
      { retryDelayMs: (retry: number, retryAfterMs: number | null) => speechRetryDelayMs(PRODUCTION, retry, retryAfterMs, () => 0.999_999) },
    );
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    // 140 + 999 + 140 = 1 279 ms used; the draw (1 999) would end past 3 000: the wait ends at the budget instead.
    expect(waits).toEqual([999, 1_721]);
    expect([...h.store.ledger.values()].map((r) => r.outcome)).toEqual(['FAILED', 'FAILED', 'SUCCEEDED']);
    expect(h.channel.replyAudio.length).toBeGreaterThan(0);
    expect(h.events.some((e) => e.kind === 'FAILURE_LINE')).toBe(false);
    expect(h.signals.filter((s) => s.startsWith('synthesis_retry:'))).toEqual(['synthesis_retry:scheduled', 'synthesis_retry:scheduled', 'synthesis_retry:recovered']);
  });

  it('a remainder shorter than half the drawn backoff is not waited for: the segment ends at once with its line (no hurried retry)', async () => {
    let t = 0;
    const waits: number[] = [];
    const asked: string[] = [];
    const h = await exchange(
      { script: () => ((t += 900), OVERLOADED()) },
      { now: () => t, sleep: async (ms: number) => { waits.push(ms); t += ms; }, failureLine: (cause) => { asked.push(cause); return { id: 'CALL-R-03' as const, packets: [Buffer.from([0xf0, 1])] }; } },
      { retryDelayMs: (retry: number, retryAfterMs: number | null) => speechRetryDelayMs(PRODUCTION, retry, retryAfterMs, () => 0.999_999) },
    );
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => h.ends().length === 1);
    // 900 + 999 + 900 = 2 799 ms used: 201 ms left is under half of the 1 999 drawn.
    expect(waits).toEqual([999]);
    expect(h.adapter.requests).toHaveLength(2);
    expect(asked).toEqual(['SPEECH_BUSY']);
  });

  it('downlink: a reply whose speech is ready ahead of its playback says `continuous` once, at its end', async () => {
    const h = await exchange();
    h.reply.release(FIRST, CALM);
    h.reply.release(SECOND, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    await h.play(0, h.channel.replyAudio.length);
    await until(() => h.ends().length === 1);
    expect(h.signals.filter((s) => s.startsWith('downlink:'))).toEqual(['downlink:continuous']);
  });

  it('downlink: a later segment whose first audio leaves after the audio before it has played says `starved` (a gap the person hears)', async () => {
    let attempt = 0;
    const h = await exchange({ firstByteMs: () => (attempt++ === 0 ? 0 : 600) });
    h.reply.release(FIRST, CALM);
    h.reply.release(SECOND, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(h.finished);
    await h.play(0, h.channel.replyAudio.length);
    await until(() => h.ends().length === 1);
    expect(h.signals.filter((s) => s.startsWith('downlink:'))).toEqual(['downlink:starved']);
  });

  it('downlink: a reply that sent nothing says nothing of its pace', async () => {
    const h = await exchange({ failFirst: 99 }, { failureLine: () => null });
    h.reply.release(FIRST, CALM);
    h.reply.generationEnded('COMPLETE');
    await until(() => h.ends().length === 1);
    expect(h.signals.some((s) => s.startsWith('downlink:'))).toBe(false);
  });
});
