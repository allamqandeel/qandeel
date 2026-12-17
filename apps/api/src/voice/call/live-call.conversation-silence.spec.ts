import { LIVE_CALL_CONVERSATION_SILENCE, LiveCallConnection, LiveCallRegistry, type CallTransport } from './live-call.connection';
import type { LiveCallConversationState, LiveCallSpeechSink, LiveCallSpeechStream, LiveCallTurnChannel } from './live-call-speech.port';
import { encodeAudioFrame, LIVE_CALL_CLOSE, LIVE_CALL_LIMITS } from './live-call.protocol';
import { InMemoryCallAuthority, ManualClock } from './testing/in-memory-call-authority';
import { syntheticUplinkPackets } from './testing/synthetic-voice';

/**
 * ISR-01 DEC-02 — the live call ends after 5 minutes of REAL two-sided silence (the compatibility note
 * docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_DEC02_CALL_SILENCE_COMPATIBILITY_v1.md). The connection's
 * clock, on the existing manual clock and in-memory call authority; the speech stream is a scripted stand-in whose state
 * the scenario sets (the call turn engine's own reading of that state is proven in
 * voice/call-turn/live-call-turn.conversation-silence.spec.ts, on the fake recognizer).
 */
const USER = '00000000-0000-4000-8000-0000000000a1';
const SESSION = '00000000-0000-4000-8000-0000000000b1';
const CALL = '00000000-0000-4000-8000-0000000000c1';
const PHONE = '00000000-0000-4000-8000-0000000000d1';
const PACKETS = syntheticUplinkPackets(50);
const MIN = 60_000;
const SILENCE = LIVE_CALL_CONVERSATION_SILENCE.conversationSilenceEndMs;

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

function harness(options: { reportsState?: boolean } = {}) {
  const authority = new InMemoryCallAuthority();
  const clock = new ManualClock();
  const registry = new LiveCallRegistry();
  const signals: string[] = [];
  const ends: string[] = [];
  const end = authority.end.bind(authority);
  authority.end = async (input) => { ends.push(input.reason); return end(input); };
  /** What the scripted speech stream reports, and the channel each connection opened it with. */
  const speech = { state: 'QUIET' as LiveCallConversationState, channels: [] as LiveCallTurnChannel[], drains: 0 };
  const sink: LiveCallSpeechSink = {
    open: (channel) => {
      speech.channels.push(channel);
      const stream: LiveCallSpeechStream = {
        push: () => undefined, playout: async () => 'APPLIED', bargeIn: async () => 'APPLIED', textTurn: async () => ({ kind: 'COMMITTED' }),
        drain: async () => void (speech.drains += 1), close: () => undefined,
        ...(options.reportsState === false ? {} : { conversationState: () => speech.state }),
      };
      return stream;
    },
  };
  const connect = () => {
    const transport = new FakeTransport();
    const connection = new LiveCallConnection(transport, USER, clock.now() + 24 * 3_600_000, {
      store: authority, media: authority, speech: sink, authenticate: async () => ({ userId: USER }), registry, clock,
      signal: (op, outcome) => void signals.push(`${op}:${outcome}`),
    });
    return { connection, transport };
  };
  return { authority, clock, signals, ends, speech, connect };
}
type Harness = ReturnType<typeof harness>;

const hello = (resume = false) => JSON.stringify({ type: 'HELLO', v: 1, callId: CALL, sessionId: SESSION, clientInstanceId: PHONE, resume });

/** `count` audio frames from `seq0` / `capture0`, 20 ms each (the phone's uplink: sound that carries no recognised speech). */
async function audio(h: Harness, connection: LiveCallConnection, epoch: number, count: number, seq0: number, capture0: number) {
  for (let i = 0; i < count; i += 1) {
    h.clock.advance(20);
    connection.onBinary(encodeAudioFrame({ epoch, seq: seq0 + i, captureMs: capture0 + i * 20, packet: PACKETS[(seq0 + i) % PACKETS.length]! }));
    if (i % 25 === 24) await settle();
  }
  await settle();
}

/** Lets `ms` pass with a HEARTBEAT every second: the phone is connected and nobody is active. */
let beat = 0;
async function idle(h: Harness, connection: LiveCallConnection, ms: number) {
  for (let t = 0; t < ms; t += 1000) {
    h.clock.advance(Math.min(1000, ms - t));
    connection.onText(JSON.stringify({ type: 'HEARTBEAT', n: (beat += 1) }));
    await settle();
  }
}

/** A call made ACTIVE by its first audio frame; `t0` is the instant it became ACTIVE (the clock starts there). */
async function activeCall(h: Harness) {
  const { connection, transport } = h.connect();
  connection.onText(hello());
  await settle();
  await audio(h, connection, 1, 1, 0, 0);
  expect(transport.last('STATE')).toMatchObject({ state: 'ACTIVE' });
  return { connection, transport, t0: h.clock.now() };
}

const ended = (transport: FakeTransport) => transport.last('STATE')?.state === 'ENDED';

describe('ISR-01 DEC-02 — the live call ends after 5 minutes of real two-sided silence', () => {
  it('the governed value is 5 minutes, and the frozen protocol limits (the 3 s transport silence included) are untouched', () => {
    expect(LIVE_CALL_CONVERSATION_SILENCE).toEqual({ conversationSilenceEndMs: 300_000, conversationProbeMs: 1_000 });
    expect(Object.isFrozen(LIVE_CALL_CONVERSATION_SILENCE)).toBe(true);
    expect(LIVE_CALL_LIMITS.silenceTimeoutMs).toBe(3000);
    expect(Object.keys(LIVE_CALL_LIMITS)).not.toContain('conversationSilenceEndMs');
  });

  it('silence 4:59 keeps the call; 5:00 ends it SERVER_ENDED, not at the maximum length, through the 60-minute end\'s own path', async () => {
    const h = harness();
    const { connection, transport, t0 } = await activeCall(h);
    await idle(h, connection, SILENCE - 1000);
    expect(h.clock.now() - t0).toBe(4 * MIN + 59_000);
    expect(ended(transport)).toBe(false);
    expect(h.authority.calls.get(CALL)!.state).toBe('ACTIVE');
    await idle(h, connection, 999);
    expect(ended(transport)).toBe(false); // 4:59.999
    await idle(h, connection, 1);
    expect(h.clock.now() - t0).toBe(SILENCE);
    // The end: the same server end as the 60-minute maximum (store.end SERVER_ENDED, after the speech is drained and the
    // tracks flushed), not at the maximum length; no new reason, no notice, no new message.
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED', epoch: null });
    expect(h.ends).toEqual(['SERVER_ENDED']);
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
    expect(h.authority.finished.get(CALL)).toMatchObject({ atMaxLength: false });
    expect(transport.of('CALL_ENDING')).toEqual([]);
    expect(transport.closed).toEqual({ code: LIVE_CALL_CLOSE.NORMAL, reason: 'ENDED' });
    expect(h.signals).toContain('end:success');
    expect(new Set(transport.sent.map((m) => m.type))).toEqual(new Set(['STATE']));
  });

  it('the recording and the finished-call record are finalised as for the 60-minute end', async () => {
    const run = async (end: 'SILENCE' | 'MAX_LENGTH') => {
      const h = harness();
      if (end === 'MAX_LENGTH') h.authority.endsAt = new Date(h.clock.now() + 2 * MIN).toISOString();
      const { connection, transport } = await activeCall(h);
      await audio(h, connection, 1, 150, 1, 20); // 3 s of the person's audio on the USER track (no recognised speech)
      await idle(h, connection, end === 'SILENCE' ? SILENCE : 2 * MIN);
      return { h, transport };
    };
    for (const end of ['SILENCE', 'MAX_LENGTH'] as const) {
      const { h, transport } = await run(end);
      expect(h.ends).toEqual(['SERVER_ENDED']);
      expect(h.speech.drains).toBe(1); // what the person was saying is committed first
      expect(h.authority.recordingState).toBe('STORED');
      expect(h.authority.trackState('USER').endMs).toBe(3020); // every frame received was written before the end
      expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
      expect(transport.closed).toEqual({ code: LIVE_CALL_CLOSE.NORMAL, reason: 'ENDED' });
    }
  });

  it('audio frames that carry no recognised speech are not activity: 5 minutes of uplink sound still end the call at 5:00', async () => {
    const h = harness();
    const { connection, transport, t0 } = await activeCall(h);
    await audio(h, connection, 1, SILENCE / 20 - 1, 1, 20);
    expect(h.clock.now() - t0).toBe(SILENCE - 20);
    expect(ended(transport)).toBe(false);
    await audio(h, connection, 1, 1, SILENCE / 20, SILENCE);
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
  });

  it('recognised user speech at 4:30 resets the clock (noise the recognizer turns into words is activity too)', async () => {
    const h = harness();
    const { connection, transport, t0 } = await activeCall(h);
    await idle(h, connection, 4 * MIN + 30_000);
    h.speech.channels[0]!.conversationActivity!(); // the recognizer's words (an INTERIM), at 4:30
    await idle(h, connection, SILENCE - 1);
    expect(h.clock.now() - t0).toBe(9 * MIN + 30_000 - 1);
    expect(ended(transport)).toBe(false);
    await idle(h, connection, 1);
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
  });

  it('a TEXT_TURN resets the clock', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    await idle(h, connection, 4 * MIN);
    connection.onText(JSON.stringify({ type: 'TEXT_TURN', msgId: 1, clientTurnId: '00000000-0000-4000-8000-0000000000e1', text: 'مرحبا' }));
    await settle();
    expect(transport.last('ACK')).toEqual({ type: 'ACK', msgId: 1 });
    await idle(h, connection, SILENCE - 1);
    expect(ended(transport)).toBe(false);
    await idle(h, connection, 1);
    expect(ended(transport)).toBe(true);
  });

  it('QANDEEL speaking a long reply (REPLY_AUDIO sent, PLAYOUT confirmed for 7 minutes) holds the clock; the silence counts from its end', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    await idle(h, connection, MIN);
    const channel = h.speech.channels[0]!;
    let msgId = 0;
    for (let chunk = 0; chunk < 7 * 60; chunk += 1) { // one packet a second for 7 minutes, each confirmed playing
      channel.sendReplyAudio({ callTurnIndex: 1, chunkSeq: chunk, offsetMs: chunk * 20, packet: PACKETS[0]! });
      connection.onText(JSON.stringify({ type: 'PLAYOUT', msgId: (msgId += 1), callTurnIndex: 1, chunkSeq: chunk, playedMs: chunk * 20 + 20 }));
      await idle(h, connection, 1000);
    }
    expect(ended(transport)).toBe(false); // 8 minutes into the call
    expect(transport.binary.length).toBe(7 * 60);
    expect(transport.of('ACK').length).toBe(7 * 60);
    // The last PLAYOUT was applied now: the silence counts from here.
    await idle(h, connection, SILENCE - 1);
    expect(ended(transport)).toBe(false);
    await idle(h, connection, 1);
    expect(ended(transport)).toBe(true);
  });

  it('a reply generation taking 6 minutes (the stream ACTIVE, nothing sent) does not end the call; the silence counts from its end', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    await idle(h, connection, 4 * MIN);
    h.speech.state = 'ACTIVE'; // a turn committed, its reply awaited
    await idle(h, connection, 6 * MIN);
    expect(ended(transport)).toBe(false);
    h.speech.state = 'QUIET'; // the reply came to nothing (closed FAILED): nobody is active from now
    // The clock starts from zero at its first reading of the end (the probe: never earlier than 5:00, at most 1 s later).
    await idle(h, connection, SILENCE - 1);
    expect(ended(transport)).toBe(false);
    await idle(h, connection, LIVE_CALL_CONVERSATION_SILENCE.conversationProbeMs + 1);
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
  });

  it('RECONNECTING for 3 minutes in the middle does not count: the connection that holds the call again starts from zero', async () => {
    const h = harness();
    const first = await activeCall(h);
    await idle(h, first.connection, 3 * MIN);
    first.connection.onTransportClosed();
    await settle();
    expect(h.authority.calls.get(CALL)!.state).toBe('RECONNECTING');
    h.clock.advance(3 * MIN); // no connection: nothing runs, nothing ends
    await settle();
    expect(h.authority.calls.get(CALL)!.state).toBe('RECONNECTING');
    const second = h.connect();
    second.connection.onText(hello(true));
    await settle();
    expect(second.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2 });
    const back = h.clock.now();
    await idle(h, second.connection, 2 * MIN); // 3 + 2 minutes of silence outside the reconnection: still on
    expect(ended(second.transport)).toBe(false);
    await idle(h, second.connection, SILENCE - 2 * MIN - 1);
    expect(h.clock.now() - back).toBe(SILENCE - 1);
    expect(ended(second.transport)).toBe(false);
    await idle(h, second.connection, 1);
    expect(second.transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
    expect(h.ends).toEqual(['SERVER_ENDED']);
  });

  it('CONNECTING never counts: the clock starts when the call becomes ACTIVE', async () => {
    const h = harness();
    const { connection, transport } = h.connect();
    connection.onText(hello());
    await settle();
    await idle(h, connection, 6 * MIN);
    expect(transport.last('STATE')).toMatchObject({ state: 'CONNECTING' });
    await audio(h, connection, 1, 1, 0, 0);
    expect(transport.last('STATE')).toMatchObject({ state: 'ACTIVE' });
    await idle(h, connection, SILENCE - 1);
    expect(ended(transport)).toBe(false);
    await idle(h, connection, 1);
    expect(ended(transport)).toBe(true);
  });

  it('sound the recognizer may still give words for (HEARING) at 5:00 resets nothing, but no end is decided over it', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    await idle(h, connection, SILENCE - 2000);
    h.speech.state = 'HEARING';
    await idle(h, connection, 4000);
    expect(ended(transport)).toBe(false); // 5:02, sound arriving
    h.speech.state = 'QUIET'; // no word came: it was not speech
    await idle(h, connection, 1000);
    expect(ended(transport)).toBe(true); // at once, not 5 minutes later: HEARING was not activity
  });

  it('a speech stream that reports no state (no engine composed) is QUIET: only the connection\'s own activity resets', async () => {
    const h = harness({ reportsState: false });
    const { connection, transport } = await activeCall(h);
    await idle(h, connection, SILENCE - 1);
    expect(ended(transport)).toBe(false);
    await idle(h, connection, 1);
    expect(ended(transport)).toBe(true);
  });

  it('the 60-minute maximum is unchanged when the conversation is active all along', async () => {
    const h = harness();
    h.authority.endsAt = new Date(h.clock.now() + 9 * MIN).toISOString();
    const { connection, transport } = await activeCall(h);
    for (let m = 0; m < 9; m += 1) {
      h.speech.channels[0]!.conversationActivity!();
      await idle(h, connection, MIN);
    }
    expect(transport.of('CALL_ENDING').map((m) => m.endsInMs)).toEqual([5 * MIN, MIN]);
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
    expect(h.ends).toEqual(['SERVER_ENDED']);
  });

  it('NEGATIVE CONTROL: with the reset disabled in place, the speech at 4:30 is ignored and the call ends at 5:00', async () => {
    const h = harness();
    const { connection, transport, t0 } = await activeCall(h);
    (connection as unknown as { conversationActivity: () => void }).conversationActivity = () => undefined;
    await idle(h, connection, 4 * MIN + 30_000);
    h.speech.channels[0]!.conversationActivity!();
    await idle(h, connection, 30_000);
    expect(h.clock.now() - t0).toBe(SILENCE);
    expect(ended(transport)).toBe(true); // the reset scenario above asserts the opposite at this instant
  });
});
