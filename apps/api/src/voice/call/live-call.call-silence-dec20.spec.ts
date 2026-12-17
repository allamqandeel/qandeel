import { LIVE_CALL_CONVERSATION_SILENCE, LiveCallConnection, LiveCallRegistry, type CallTransport } from './live-call.connection';
import type {
  LiveCallConversationReading, LiveCallConversationState, LiveCallSpeechSink, LiveCallSpeechStream, LiveCallTurnChannel,
} from './live-call-speech.port';
import { encodeAudioFrame } from './live-call.protocol';
import { InMemoryCallAuthority, ManualClock } from './testing/in-memory-call-authority';
import { syntheticUplinkPackets } from './testing/synthetic-voice';
import { CALL_PLAYOUT_BOUND } from '../call-turn/call-reply';

/**
 * ISR-01 DEC-20 (the PO's Final Corrective Round) — the connection's 5-minute silence end, on the manual clock and the
 * in-memory call authority, with a scripted speech stream whose reading the scenario defines (the call turn engine's own
 * reading is proven in voice/call-turn/live-call-turn.call-silence-dec20.spec.ts and call-reply.playout-bound-dec20.spec.ts):
 *   - MUTE is not activity, and the stream is told the phone is muted;
 *   - a lost playout-end confirmation: the call ends at the playout bound + 5 minutes (+ at most 1 s);
 *   - a recognizer failure is not silence (sound holds the clock), and the call still ends after 5 minutes of real silence;
 *   - a successful reconnect starts a fresh clock;
 *   - the end lands at most 1 s after the 5 minutes, whatever instant the silence began at.
 */
const USER = '00000000-0000-4000-8000-0000000000a1';
const SESSION = '00000000-0000-4000-8000-0000000000b1';
const CALL = '00000000-0000-4000-8000-0000000000c1';
const PHONE = '00000000-0000-4000-8000-0000000000d1';
const PACKETS = syntheticUplinkPackets(50);
const MIN = 60_000;
const SILENCE = LIVE_CALL_CONVERSATION_SILENCE.conversationSilenceEndMs;
const SLACK = 1_000;

class FakeTransport implements CallTransport {
  readonly sent: Array<Record<string, unknown>> = [];
  readonly binary: Buffer[] = [];
  closed: { code: number; reason: string } | null = null;
  bufferedBytes = 0;
  sendBinary(frame: Buffer): void { this.binary.push(frame); }
  sendText(text: string): void { this.sent.push(JSON.parse(text) as Record<string, unknown>); }
  close(code: number, reason: string): void { this.closed ??= { code, reason }; }
  of(type: string): Array<Record<string, unknown>> { return this.sent.filter((m) => m.type === type); }
  last(type: string): Record<string, unknown> | undefined { return this.of(type).at(-1); }
}

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

function harness() {
  const authority = new InMemoryCallAuthority();
  const clock = new ManualClock();
  const registry = new LiveCallRegistry();
  const ends: string[] = [];
  const end = authority.end.bind(authority);
  authority.end = async (input) => { ends.push(input.reason); return end(input); };
  /** The scripted stream's reading (by the connection's own clock), and every reading the connection asked for. */
  const speech = {
    reading: (_r: LiveCallConversationReading | undefined): LiveCallConversationState => 'QUIET',
    asked: [] as Array<LiveCallConversationReading | undefined>,
    channels: [] as LiveCallTurnChannel[],
  };
  const sink: LiveCallSpeechSink = {
    open: (channel) => {
      speech.channels.push(channel);
      const stream: LiveCallSpeechStream = {
        push: () => undefined, playout: async () => 'APPLIED', bargeIn: async () => 'APPLIED', textTurn: async () => ({ kind: 'COMMITTED' }),
        drain: async () => undefined, close: () => undefined,
        conversationState: (r) => { speech.asked.push(r); return speech.reading(r); },
      };
      return stream;
    },
  };
  const connect = () => {
    const transport = new FakeTransport();
    const connection = new LiveCallConnection(transport, USER, clock.now() + 24 * 3_600_000, {
      store: authority, media: authority, speech: sink, authenticate: async () => ({ userId: USER }), registry, clock, signal: () => undefined,
    });
    return { connection, transport };
  };
  return { authority, clock, ends, speech, connect };
}
type Harness = ReturnType<typeof harness>;

const hello = (resume = false) => JSON.stringify({ type: 'HELLO', v: 1, callId: CALL, sessionId: SESSION, clientInstanceId: PHONE, resume });
const ended = (transport: FakeTransport) => transport.last('STATE')?.state === 'ENDED';

let beat = 0;
/** Lets `ms` pass in `step` ms steps with a HEARTBEAT each second: the phone is connected; returns when ENDED was sent (or null). */
async function idle(h: Harness, connection: LiveCallConnection, transport: FakeTransport, ms: number, step = 1_000): Promise<number | null> {
  let sinceBeat = 0;
  for (let t = 0; t < ms; t += step) {
    const d = Math.min(step, ms - t);
    h.clock.advance(d);
    sinceBeat += d;
    if (sinceBeat >= 1_000) {
      sinceBeat = 0;
      connection.onText(JSON.stringify({ type: 'HEARTBEAT', n: (beat += 1) }));
    }
    await settle();
    if (ended(transport)) return h.clock.now();
  }
  return null;
}

async function activeCall(h: Harness) {
  const { connection, transport } = h.connect();
  connection.onText(hello());
  await settle();
  h.clock.advance(20);
  connection.onBinary(encodeAudioFrame({ epoch: 1, seq: 0, captureMs: 0, packet: PACKETS[0]! }));
  await settle();
  expect(transport.last('STATE')).toMatchObject({ state: 'ACTIVE' });
  return { connection, transport, t0: h.clock.now() };
}

describe('ISR-01 DEC-20 — MUTE is not conversational activity', () => {
  it('MUTE at 4:00 resets nothing: the call ends at 5:00 from the last activity, and every reading says muted', async () => {
    const h = harness();
    const { connection, transport, t0 } = await activeCall(h);
    await idle(h, connection, transport, 4 * MIN);
    connection.onText(JSON.stringify({ type: 'MUTE', msgId: 1, captureMs: 20 }));
    await settle();
    expect(transport.last('ACK')).toEqual({ type: 'ACK', msgId: 1 });
    const at = await idle(h, connection, transport, MIN + SLACK, 50);
    expect(at).not.toBeNull();
    expect(at! - t0).toBeGreaterThanOrEqual(SILENCE);
    expect(at! - t0).toBeLessThanOrEqual(SILENCE + SLACK);
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
    expect(h.speech.asked.at(-1)).toEqual({ muted: true });
    expect(h.speech.asked[0]).toEqual({ muted: false });
  });

  it('an utterance left open by the MUTE (no uplink after it) holds nothing while muted: the call ends 5:00 after the mute', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    await idle(h, connection, transport, MIN);
    h.speech.reading = (r) => (r?.muted ? 'QUIET' : 'ACTIVE'); // words just said, their utterance frozen by the mute
    h.speech.channels[0]!.conversationActivity!(); // the recognizer's words, at 1:00
    connection.onText(JSON.stringify({ type: 'MUTE', msgId: 1, captureMs: 20 }));
    await settle();
    const mutedAt = h.clock.now();
    const at = await idle(h, connection, transport, SILENCE + 2 * SLACK, 50);
    expect(at! - mutedAt).toBeGreaterThanOrEqual(SILENCE);
    expect(at! - mutedAt).toBeLessThanOrEqual(SILENCE + SLACK);
    expect(h.ends).toEqual(['SERVER_ENDED']);
    // ~6,000 manual-clock probes of 50 ms, 30 event-loop turns each: ~0.4 s alone, past Jest's 5 s default on a loaded CI
    // runner (PR #435 cycle 4). The same bound as the long scenario below; the clock and every assertion are unchanged.
  }, 60_000);

  it('NEGATIVE CONTROL: with the mute withheld from the reading in place, the frozen utterance holds the call past 5 minutes', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    Object.defineProperty(connection, 'muted', { get: () => false, set: () => undefined, configurable: true });
    await idle(h, connection, transport, MIN);
    h.speech.reading = (r) => (r?.muted ? 'QUIET' : 'ACTIVE');
    connection.onText(JSON.stringify({ type: 'MUTE', msgId: 1, captureMs: 20 }));
    await settle();
    expect(await idle(h, connection, transport, 2 * SILENCE)).toBeNull(); // the scenario above ends at 5:00 after the mute
  });
});

describe('ISR-01 DEC-20 — a lost playout-end confirmation never leaves the call hanging', () => {
  it('QANDEEL\'s reply sent at 1:00 (40 s of audio), its PLAYOUTs lost after 10 s: the call ends at its playout bound + 5:00 (+ at most 1 s)', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    await idle(h, connection, transport, MIN);
    const channel = h.speech.channels[0]!;
    const sentAt = h.clock.now();
    const audioMs = 40_000;
    // The engine's reading (CallReply.active): ACTIVE up to the sent audio's real-time end + the margin.
    const bound = sentAt + audioMs + CALL_PLAYOUT_BOUND.marginMs;
    h.speech.reading = () => (h.clock.now() < bound ? 'ACTIVE' : 'QUIET');
    for (let chunk = 0; chunk < audioMs / 20; chunk += 1) channel.sendReplyAudio({ callTurnIndex: 1, chunkSeq: chunk, offsetMs: chunk * 20, packet: PACKETS[0]! });
    let msgId = 0;
    for (let s = 0; s < 10; s += 1) { // the phone's progress for 10 s, then nothing (the playout-end and the rest are lost)
      connection.onText(JSON.stringify({ type: 'PLAYOUT', msgId: (msgId += 1), callTurnIndex: 1, chunkSeq: s * 50 + 49, playedMs: (s + 1) * 1_000 }));
      await idle(h, connection, transport, 1_000);
    }
    expect(await idle(h, connection, transport, bound - h.clock.now() + SILENCE - 1_000)).toBeNull();
    const at = await idle(h, connection, transport, 2 * SLACK, 50);
    expect(at! - bound).toBeGreaterThanOrEqual(SILENCE);
    expect(at! - bound).toBeLessThanOrEqual(SILENCE + SLACK);
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
    expect(h.authority.finished.get(CALL)).toMatchObject({ atMaxLength: false }); // never the 60-minute end
  });

  it('the end lands within 1 s of the 5 minutes, whatever instant the reply\'s bound falls at between two probes', async () => {
    for (const offset of [0, 1, 250, 499, 500, 777, 999]) {
      const h = harness();
      const { connection, transport } = await activeCall(h);
      const bound = h.clock.now() + 30_000 + offset;
      h.speech.reading = () => (h.clock.now() < bound ? 'ACTIVE' : 'QUIET');
      expect(await idle(h, connection, transport, 30_000 + offset + SILENCE - 2_000)).toBeNull();
      const at = await idle(h, connection, transport, 4 * SLACK, 10);
      expect(at).not.toBeNull();
      expect(at! - bound).toBeGreaterThanOrEqual(SILENCE);
      expect(at! - bound).toBeLessThanOrEqual(SILENCE + SLACK);
    }
  }, 60_000);
});

describe('ISR-01 DEC-20 — a recognizer failure is not real silence', () => {
  it('a dead recognizer read through the VAD: sound holds the clock; 5 minutes of real silence after it still end the call', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    let sound = true; // the person speaks, unheard, for 7 minutes (VAD utterances back to back)
    h.speech.reading = () => (sound ? 'ACTIVE' : 'QUIET');
    h.speech.channels[0]!.conversationActivity!(); // the VAD's onset
    expect(await idle(h, connection, transport, 7 * MIN)).toBeNull();
    sound = false;
    const quietFrom = h.clock.now();
    const at = await idle(h, connection, transport, SILENCE + 2 * SLACK, 50);
    expect(at! - quietFrom).toBeGreaterThanOrEqual(SILENCE);
    expect(at! - quietFrom).toBeLessThanOrEqual(SILENCE + SLACK);
    expect(h.ends).toEqual(['SERVER_ENDED']);
    // 7 minutes of 1 s probes, then ~6,000 of 50 ms (30 event-loop turns each): the same bounded timeout as the long
    // scenario above, for the same harness cost (PR #435 cycle 4); the clock and every assertion are unchanged.
  }, 60_000);
});

describe('ISR-01 DEC-20 — a successful reconnect starts a fresh clock', () => {
  it('lost at 4:59 and resumed at once: the call does not end at 5:00; it ends 5:00 after the resume', async () => {
    const h = harness();
    const first = await activeCall(h);
    await idle(h, first.connection, first.transport, SILENCE - 1_000);
    first.connection.onTransportClosed();
    await settle();
    expect(h.authority.calls.get(CALL)!.state).toBe('RECONNECTING');
    const second = h.connect();
    second.connection.onText(hello(true));
    await settle();
    expect(second.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2 });
    const back = h.clock.now();
    expect(await idle(h, second.connection, second.transport, SILENCE - 1_000)).toBeNull();
    const at = await idle(h, second.connection, second.transport, 2 * SLACK, 50);
    expect(at! - back).toBeGreaterThanOrEqual(SILENCE);
    expect(at! - back).toBeLessThanOrEqual(SILENCE + SLACK);
    expect(h.speech.channels).toHaveLength(2); // the resumed connection opened its own speech stream (a fresh recognizer)
  });
});
