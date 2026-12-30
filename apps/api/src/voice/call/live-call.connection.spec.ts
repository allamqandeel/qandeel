import { readOggOpus } from './codec/ogg-opus';
import { LIVE_CALL_ADMISSION, LiveCallConnection, LiveCallRegistry, tokenDeadline, type CallTransport } from './live-call.connection';
import { NULL_LIVE_CALL_SPEECH_SINK, type LiveCallSpeechSink, type LiveCallTurnChannel, type PlayoutVerdict, type TextTurnVerdict } from './live-call-speech.port';
import { SERVICE_ROLE_RPC_DEFAULT_TIMEOUT_MS } from '../../conversation/supabase-service-role-api.service';
import { AUDIO_PACKET_MS, encodeAudioFrame, LIVE_CALL_CLOSE, LIVE_CALL_LIMITS } from './live-call.protocol';
import { InMemoryCallAuthority, ManualClock } from './testing/in-memory-call-authority';
import { syntheticUplinkPackets } from './testing/synthetic-voice';

const USER = '00000000-0000-4000-8000-0000000000a1';
const OTHER = '00000000-0000-4000-8000-0000000000a2';
const SESSION = '00000000-0000-4000-8000-0000000000b1';
const CALL = '00000000-0000-4000-8000-0000000000c1';
const PHONE = '00000000-0000-4000-8000-0000000000d1';
const PACKETS = syntheticUplinkPackets(700);

class FakeTransport implements CallTransport {
  readonly sent: Array<Record<string, unknown>> = [];
  closed: { code: number; reason: string } | null = null;
  bufferedBytes = 0;
  readonly binary: Buffer[] = [];

  sendBinary(frame: Buffer): void {
    this.binary.push(frame);
  }

  sendText(text: string): void {
    this.sent.push(JSON.parse(text) as Record<string, unknown>);
  }

  close(code: number, reason: string): void {
    this.closed ??= { code, reason };
  }

  of(type: string): Array<Record<string, unknown>> {
    return this.sent.filter((m) => m.type === type);
  }

  last(type: string): Record<string, unknown> | undefined {
    return this.of(type).at(-1);
  }
}

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

interface Harness {
  authority: InMemoryCallAuthority;
  clock: ManualClock;
  registry: LiveCallRegistry;
  signals: string[];
  kicks: string[];
  pushed: number[];
  /** RECOVERY-01 Task 9.1 v1.4 (VOICE-16): the capture instants pushed, per call and epoch (`callId#epoch`). */
  pushedBy: Map<string, number[]>;
  playouts: Array<{ callTurnIndex: number; chunkSeq: number; playedMs: number }>;
  verdict: { value: PlayoutVerdict };
  /** S8B-05 CP4: what the speech stream was given, and the call's state when it was drained. */
  bargeIns: Array<{ callTurnIndex: number; captureMs: number }>;
  texts: Array<{ clientTurnId: string; text: string }>;
  textVerdict: { value: TextTurnVerdict };
  drains: string[];
  /** R3 WP1: every MUTE (true) / UNMUTE (false) the stream was told. */
  mutes: boolean[];
  /** CTKL-01 (D-CTKL-05): every channel the speech sink was opened with. */
  channels: LiveCallTurnChannel[];
  connect: (opts?: { userId?: string; tokenExpiresAt?: number; registry?: LiveCallRegistry; timeZone?: string; warmProvider?: () => void }) => { connection: LiveCallConnection; transport: FakeTransport };
}

function harness(authenticate: (authorization: string) => Promise<{ userId: string }> = async () => ({ userId: USER })): Harness {
  const authority = new InMemoryCallAuthority();
  const clock = new ManualClock();
  const registry = new LiveCallRegistry();
  const signals: string[] = [];
  const kicks: string[] = [];
  const pushed: number[] = [];
  const pushedBy = new Map<string, number[]>();
  const playouts: Harness['playouts'] = [];
  const verdict: Harness['verdict'] = { value: 'IGNORED' };
  const bargeIns: Harness['bargeIns'] = [];
  const texts: Harness['texts'] = [];
  const textVerdict: Harness['textVerdict'] = { value: { kind: 'COMMITTED' } };
  const drains: string[] = [];
  const mutes: boolean[] = [];
  const channels: LiveCallTurnChannel[] = [];
  const speech: LiveCallSpeechSink = {
    open: (channel) => (channels.push(channel), {
      push: (_pcm, captureMs) => {
        pushed.push(captureMs);
        const key = `${channel.callId}#${channel.epoch}`;
        if (!pushedBy.has(key)) pushedBy.set(key, []);
        pushedBy.get(key)!.push(captureMs);
      },
      playout: async (input) => { playouts.push(input); return verdict.value; },
      bargeIn: async (input) => { bargeIns.push(input); return 'APPLIED'; },
      uplinkMuted: (muted) => void mutes.push(muted),
      textTurn: async (input) => { texts.push(input); return textVerdict.value; },
      drain: async () => void drains.push(authority.calls.get(CALL)?.state ?? 'NONE'),
      close: () => undefined,
    }),
  };
  return {
    authority, clock, registry, signals, kicks, pushed, pushedBy, playouts, verdict, bargeIns, texts, textVerdict, drains, mutes, channels,
    connect: (opts = {}) => {
      const transport = new FakeTransport();
      const connection = new LiveCallConnection(transport, opts.userId ?? USER, opts.tokenExpiresAt ?? clock.now() + 3_600_000, {
        store: authority, media: authority, speech, authenticate, registry: opts.registry ?? registry, clock,
        signal: (op, outcome) => void signals.push(`${op}:${outcome}`),
        analysisKick: (sessionId) => void kicks.push(sessionId),
        ...(opts.warmProvider ? { warmProvider: opts.warmProvider } : {}),
      }, '', opts.timeZone);
      return { connection, transport };
    },
  };
}

const hello = (resume = false, callId = CALL) => JSON.stringify({ type: 'HELLO', v: 1, callId, sessionId: SESSION, clientInstanceId: PHONE, resume });

/** Sends audio packets `from..from+count` with seq and captureMs given, advancing the clock 20 ms per packet. */
async function audio(h: Harness, connection: LiveCallConnection, epoch: number, from: number, count: number, seq0: number, capture0: number) {
  for (let i = 0; i < count; i += 1) {
    h.clock.advance(20);
    connection.onBinary(encodeAudioFrame({ epoch, seq: seq0 + i, captureMs: capture0 + i * 20, packet: PACKETS[(from + i) % PACKETS.length]! }));
    if (i % 25 === 24) await settle();
  }
  await settle();
}

/** Lets `ms` pass with a heartbeat every second (the phone is alive but silent). */
async function idle(h: Harness, connection: LiveCallConnection, ms: number) {
  for (let t = 0; t < ms; t += 1000) {
    h.clock.advance(Math.min(1000, ms - t));
    connection.onText(JSON.stringify({ type: 'HEARTBEAT', n: t }));
    await settle();
  }
}

async function activeCall(h: Harness) {
  const { connection, transport } = h.connect();
  connection.onText(hello());
  await settle();
  await audio(h, connection, 1, 0, 1, 0, 0);
  return { connection, transport };
}

describe('S8B-05 CP1 one live call connection (protocol v1 over the call authority)', () => {
  // CTKL-01 (D-CTKL-05): the upgrade's validated zone reaches the call turn engine on the channel; none, no key at all.
  it('opens the speech sink with the upgrade\'s time zone on the channel, and with none when the upgrade carried none', async () => {
    const zoned = harness();
    const { connection } = zoned.connect({ timeZone: 'Africa/Cairo' });
    connection.onText(hello());
    await settle();
    await audio(zoned, connection, 1, 0, 1, 0, 0);
    expect(zoned.channels).toHaveLength(1);
    expect(zoned.channels[0]!.timeZone).toBe('Africa/Cairo');
    const plain = harness();
    const other = plain.connect().connection;
    other.onText(hello());
    await settle();
    await audio(plain, other, 1, 0, 1, 0, 0);
    expect(plain.channels).toHaveLength(1);
    expect('timeZone' in plain.channels[0]!).toBe(false);
  });

  it('begins CONNECTING, activates on the first audio, records the USER track and ends on END', async () => {
    const h = harness();
    const { connection, transport } = h.connect();
    connection.onText(hello());
    await settle();
    expect(transport.last('STATE')).toMatchObject({ state: 'CONNECTING', epoch: 1, startedAt: null, callId: CALL });
    await audio(h, connection, 1, 0, 600, 0, 0);
    const active = transport.of('STATE').find((m) => m.state === 'ACTIVE');
    expect(active).toMatchObject({ epoch: 1, resumeFromCaptureMs: 0, heartbeatMs: 1000 });
    expect(typeof active!.startedAt).toBe('string');
    expect(h.pushed.length).toBe(600); // every packet decoded to 16 kHz PCM, in capture order
    connection.onText(JSON.stringify({ type: 'END', msgId: 1 }));
    await settle();
    expect(transport.last('ACK')).toEqual({ type: 'ACK', msgId: 1 });
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'USER_ENDED', epoch: null });
    expect(transport.closed).toEqual({ code: LIVE_CALL_CLOSE.NORMAL, reason: 'ENDED' });
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'ENDED', endReason: 'USER_ENDED' });
    expect(h.authority.segments.map((s) => [s.index, s.startMs, s.endMs])).toEqual([[0, 0, 10_000], [1, 10_000, 12_000]]);
    expect(h.authority.segments.reduce((n, s) => n + readOggOpus(s.bytes).packets.length, 0)).toBe(600);
    expect(h.signals).toEqual(expect.arrayContaining(['begin:success', 'activate:success', 'end:success']));
  });

  it('S8B-05 CP3 (O3b as amended by DEC-R1-1): the activation kicks the analysis worker once, with the session, after the ACTIVE state', async () => {
    const h = harness();
    const { connection, transport } = h.connect();
    connection.onText(hello());
    await settle();
    expect(h.kicks).toEqual([]);
    await audio(h, connection, 1, 0, 1, 0, 0);
    expect(transport.last('STATE')).toMatchObject({ state: 'ACTIVE' });
    expect(h.kicks).toEqual([SESSION]);
    await audio(h, connection, 1, 1, 50, 1, 20);
    expect(h.kicks).toEqual([SESSION]);
  });

  it('R3 WP1: while muted the call clock runs on (what ANDEEL says then is placed when it is heard), the stream is told, and the first packet takes it back', async () => {
    const h = harness();
    const { connection } = h.connect();
    connection.onText(hello());
    await settle();
    await audio(h, connection, 1, 0, 50, 0, 0);
    const channel = h.channels[0]!;
    expect(channel.latestCaptureMs()).toBe(980);
    connection.onText(JSON.stringify({ type: 'MUTE', msgId: 1, captureMs: 1000 }));
    await settle();
    h.clock.advance(1_530);
    expect(channel.latestCaptureMs()).toBe(980 + 1_520);
    connection.onText(JSON.stringify({ type: 'UNMUTE', msgId: 2, captureMs: 2540 }));
    await settle();
    expect(channel.latestCaptureMs()).toBe(2520);
    await audio(h, connection, 1, 0, 1, 50, 2540);
    expect(channel.latestCaptureMs()).toBe(2540);
    expect(h.mutes).toEqual([true, false]);
  });

  it('records a MUTED gap for the muted span; audio while muted is a violation', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    await audio(h, connection, 1, 1, 49, 1, 20);
    connection.onText(JSON.stringify({ type: 'MUTE', msgId: 1, captureMs: 1000 }));
    await idle(h, connection, 2000);
    connection.onText(JSON.stringify({ type: 'UNMUTE', msgId: 2, captureMs: 3000 }));
    await settle();
    await audio(h, connection, 1, 50, 50, 50, 3000);
    connection.onText(JSON.stringify({ type: 'END', msgId: 3 }));
    await settle();
    expect(transport.of('ACK').map((m) => m.msgId)).toEqual([1, 2, 3]);
    expect(h.authority.gaps).toEqual([{ track: 'USER', startMs: 1000, endMs: 3000, kind: 'MUTED' }]);
    expect(h.authority.segments.map((s) => [s.startMs, s.endMs])).toEqual([[0, 1000], [3000, 4000]]);

    const v = harness();
    const second = await activeCall(v);
    second.connection.onText(JSON.stringify({ type: 'MUTE', msgId: 1, captureMs: 20 }));
    await settle();
    await audio(v, second.connection, 1, 1, 1, 1, 20);
    expect(second.transport.last('REFUSED')).toMatchObject({ reason: 'PROTOCOL_VIOLATION' });
    expect(second.transport.closed?.code).toBe(LIVE_CALL_CLOSE.PROTOCOL_VIOLATION);
  });

  it('re-ACKs a repeated msgId without applying it again', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    connection.onText(JSON.stringify({ type: 'MUTE', msgId: 1, captureMs: 20 }));
    connection.onText(JSON.stringify({ type: 'UNMUTE', msgId: 2, captureMs: 20 }));
    connection.onText(JSON.stringify({ type: 'MUTE', msgId: 1, captureMs: 20 })); // a resend
    await settle();
    expect(transport.of('ACK').map((m) => m.msgId)).toEqual([1, 2, 1]);
    await audio(h, connection, 1, 1, 10, 1, 20); // not muted: accepted
    expect(transport.of('REFUSED')).toEqual([]);
  });

  it('drops a resent lower seq or older capture and refuses a seq jump, an unexplained hole and a wrong epoch', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    await audio(h, connection, 1, 1, 9, 1, 20);
    await audio(h, connection, 1, 5, 3, 5, 100); // resend of seq 5..7
    expect(transport.of('REFUSED')).toEqual([]);
    expect(h.pushed.length).toBe(10);

    const jump = harness();
    const a = await activeCall(jump);
    await audio(jump, a.connection, 1, 1, 1, 5, 20);
    expect(a.transport.closed?.code).toBe(LIVE_CALL_CLOSE.PROTOCOL_VIOLATION);
    // A violation loses the connection; the call is not ended (RECONNECTING for the grace).
    expect(jump.authority.calls.get(CALL)!.state).toBe('RECONNECTING');

    const hole = harness();
    const b = await activeCall(hole);
    await audio(hole, b.connection, 1, 1, 1, 1, 400);
    expect(b.transport.closed?.code).toBe(LIVE_CALL_CLOSE.PROTOCOL_VIOLATION);

    const epoch = harness();
    const c = await activeCall(epoch);
    await audio(epoch, c.connection, 2, 1, 1, 1, 20);
    expect(c.transport.closed?.code).toBe(LIVE_CALL_CLOSE.PROTOCOL_VIOLATION);
  });

  it('refuses random bytes that are not a mono 20 ms Opus packet', async () => {
    const h = harness();
    const { connection, transport } = h.connect();
    connection.onText(hello());
    await settle();
    connection.onBinary(encodeAudioFrame({ epoch: 1, seq: 0, captureMs: 0, packet: Buffer.from([0xfc, 1, 2, 3]) })); // stereo 20 ms CELT
    await settle();
    expect(transport.closed?.code).toBe(LIVE_CALL_CLOSE.PROTOCOL_VIOLATION);
    expect(h.authority.calls.get(CALL)!.startedAt).toBeNull();
  });

  it('a lost connection suspends the call and a resume continues it with a RECONNECTION gap, never a new call', async () => {
    const h = harness();
    const first = await activeCall(h);
    await audio(h, first.connection, 1, 1, 99, 1, 20);
    first.connection.onTransportClosed();
    await settle();
    expect(h.authority.calls.get(CALL)!.state).toBe('RECONNECTING');
    expect(h.authority.segments.map((s) => [s.startMs, s.endMs])).toEqual([[0, 2000]]); // flushed before suspending

    const second = h.connect();
    second.connection.onText(hello(true));
    await settle();
    expect(second.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2, resumeFromCaptureMs: 2000 });
    await audio(h, second.connection, 2, 150, 50, 0, 3000);
    second.connection.onText(JSON.stringify({ type: 'END', msgId: 1 }));
    await settle();
    expect(h.authority.gaps).toEqual([{ track: 'USER', startMs: 2000, endMs: 3000, kind: 'RECONNECTION' }]);
    expect(h.authority.segments.map((s) => [s.startMs, s.endMs])).toEqual([[0, 2000], [3000, 4000]]);
    expect(h.authority.calls.size).toBe(1);
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'ENDED', endReason: 'USER_ENDED', epoch: 2 });
  });

  it('a resume on the same instance fences the older connection, which hands over its audio first', async () => {
    const h = harness();
    const older = await activeCall(h);
    await audio(h, older.connection, 1, 1, 79, 1, 20);
    const newer = h.connect();
    newer.connection.onText(hello(true));
    await settle();
    expect(older.transport.last('REFUSED')).toMatchObject({ reason: 'FENCED' });
    expect(older.transport.closed?.code).toBe(LIVE_CALL_CLOSE.FENCED);
    expect(newer.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2, resumeFromCaptureMs: 1600 });
    // Written under epoch 1 while it still held the call: the fence (0189) refuses an older epoch, and nothing was lost.
    expect(h.authority.segments.map((s) => [s.startMs, s.endMs])).toEqual([[0, 1600]]);
    // The fenced connection changes nothing more.
    older.connection.onBinary(encodeAudioFrame({ epoch: 1, seq: 80, captureMs: 1600, packet: PACKETS[80]! }));
    await settle();
    expect(h.authority.calls.get(CALL)!.state).toBe('ACTIVE');
  });

  it('another instance\'s late segment is FENCED by the recording: it writes nothing, leaves 4003, and the phone\'s resend is the one truth', async () => {
    const h = harness();
    const older = await activeCall(h);
    await audio(h, older.connection, 1, 1, 199, 1, 20); // 4 s held in the writer's buffer, not yet a segment
    const newer = h.connect({ registry: new LiveCallRegistry() });
    newer.connection.onText(hello(true));
    await settle();
    expect(newer.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2, resumeFromCaptureMs: 0 });
    // Before its lease renewal notices, the older connection cuts a segment: the recording answers FENCED.
    for (let i = 0; i < 301; i += 25) { // the newer connection's phone stays alive meanwhile
      await audio(h, older.connection, 1, 200 + i, Math.min(25, 301 - i), 200 + i, 4000 + i * 20);
      newer.connection.onText(JSON.stringify({ type: 'HEARTBEAT', n: i }));
    }
    await settle();
    expect(older.transport.last('REFUSED')).toMatchObject({ reason: 'FENCED' });
    expect(older.transport.closed?.code).toBe(LIVE_CALL_CLOSE.FENCED);
    expect(h.authority.segments).toEqual([]);
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'ACTIVE', epoch: 2 }); // not ended FAILED
    // The phone resends from the durable end it was told, on the connection that holds the call.
    await audio(h, newer.connection, 2, 0, 100, 0, 0);
    newer.connection.onText(JSON.stringify({ type: 'END', msgId: 1 }));
    await settle();
    expect(h.authority.segments.map((s) => [s.startMs, s.endMs])).toEqual([[0, 2000]]);
    expect(h.authority.gaps).toEqual([]);
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'ENDED', endReason: 'USER_ENDED', epoch: 2 });
  });

  it('a connection on another instance learns it is fenced at its next lease renewal and leaves without suspending', async () => {
    const h = harness();
    const older = await activeCall(h);
    const newer = h.connect({ registry: new LiveCallRegistry() });
    newer.connection.onText(hello(true));
    await settle();
    for (let t = 0; t < 5; t += 1) {
      h.clock.advance(1000);
      for (const c of [older.connection, newer.connection]) c.onText(JSON.stringify({ type: 'HEARTBEAT', n: t }));
      await settle();
    }
    expect(older.transport.closed?.code).toBe(LIVE_CALL_CLOSE.FENCED);
    expect(newer.transport.closed).toBeNull();
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'ACTIVE', epoch: 2 });
  });

  it('a resume of an ended call reports ENDED and starts nothing', async () => {
    const h = harness();
    const first = await activeCall(h);
    first.connection.onText(JSON.stringify({ type: 'END', msgId: 1 }));
    await settle();
    const late = h.connect();
    late.connection.onText(hello(true));
    await settle();
    expect(late.transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'USER_ENDED' });
    expect(late.transport.closed?.code).toBe(LIVE_CALL_CLOSE.NORMAL);
    expect(h.authority.calls.size).toBe(1);
  });

  // ISR-01 (0264, QAN-BL-VOICE-22 / DEC-18): a new voice text became current while the call was ACTIVE; the person agreed
  // only to the older one. The resume authority refuses and ends the call; nothing reaches the recognizer.
  async function lostActiveCall(h: Harness) {
    const first = await activeCall(h);
    await audio(h, first.connection, 1, 1, 49, 1, 20);
    first.connection.onTransportClosed();
    await settle();
    expect(h.authority.calls.get(CALL)!.state).toBe('RECONNECTING');
    return { pushed: h.pushed.length, channels: h.channels.length };
  }

  it('QAN-BL-VOICE-22: a resume without consent to the current voice text is refused CONSENT_REQUIRED; no audio reaches the recognizer; the call ends', async () => {
    const h = harness();
    const before = await lostActiveCall(h);
    h.authority.consent = false;
    const warmed: number[] = [];
    const second = h.connect({ warmProvider: () => void warmed.push(1) });
    second.connection.onText(hello(true));
    await settle();
    await audio(h, second.connection, 2, 50, 10, 0, 1000);
    expect(second.transport.last('REFUSED')).toMatchObject({ reason: 'CONSENT_REQUIRED', msgId: null });
    expect(second.transport.last('STATE')).toBeUndefined(); // no ENDED STATE: the phone's notice is CONSENT (LC-16), not STOPPED
    expect(second.transport.closed?.code).toBe(LIVE_CALL_CLOSE.REFUSED);
    expect([h.channels.length, h.pushed.length, warmed.length]).toEqual([before.channels, before.pushed, 0]);
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED', epoch: 1 });
    expect(h.signals).toContain('resume:refused_expected');
    // Once the person agrees to the current text, a call begins and runs as before (the consent flow's next call).
    h.authority.consent = true;
    const next = h.connect();
    next.connection.onText(hello(false, '00000000-0000-4000-8000-0000000000c2'));
    await settle();
    expect(next.transport.last('STATE')).toMatchObject({ state: 'CONNECTING', epoch: 1 });
  });

  it('QAN-BL-VOICE-22 NEGATIVE CONTROL: an authority that ignores the consent at resume lets the recognizer open and audio flow', async () => {
    const h = harness();
    const before = await lostActiveCall(h);
    h.authority.consent = false;
    const resume = h.authority.resume.bind(h.authority);
    h.authority.resume = async (input) => {
      h.authority.consent = true;
      try { return await resume(input); } finally { h.authority.consent = false; }
    };
    const second = h.connect();
    second.connection.onText(hello(true));
    await settle();
    await audio(h, second.connection, 2, 50, 10, 0, 1000);
    expect(second.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2 });
    expect(h.channels.length).toBeGreaterThan(before.channels);
    expect(h.pushed.length).toBeGreaterThan(before.pushed); // the assertion of the test above would fail
  });

  // RE-ANCHORED by S8B-05 CP4 (was: BARGE_IN and TEXT_TURN are REFUSED NOT_SUPPORTED_YET, never ACKed).
  it('S8B-05 CP4: BARGE_IN goes to the speech stream once per msgId and is ACKed; before ACTIVE it is a violation', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    connection.onText(JSON.stringify({ type: 'BARGE_IN', msgId: 2, callTurnIndex: 1, captureMs: 20 }));
    await settle();
    connection.onText(JSON.stringify({ type: 'BARGE_IN', msgId: 2, callTurnIndex: 1, captureMs: 20 }));
    await settle();
    expect(h.bargeIns).toEqual([{ callTurnIndex: 1, captureMs: 20 }]);
    expect(transport.of('ACK').map((m) => m.msgId)).toEqual([2, 2]);
    expect(transport.of('REFUSED')).toEqual([]);
    const early = harness().connect();
    early.connection.onText(hello());
    await settle();
    early.connection.onText(JSON.stringify({ type: 'BARGE_IN', msgId: 1, callTurnIndex: 1, captureMs: 0 }));
    await settle();
    expect(early.transport.last('REFUSED')).toMatchObject({ reason: 'PROTOCOL_VIOLATION' });
  });

  it('S8B-05 CP4: TEXT_TURN is ACKed once committed (not moving lastMsgId), refused with its reason, and a resend is applied by its clientTurnId', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    connection.onText(JSON.stringify({ type: 'TEXT_TURN', msgId: 5, clientTurnId: CALL, text: 'أهلا' }));
    await settle();
    expect(transport.of('ACK').map((m) => m.msgId)).toEqual([5]);
    // The ACK did not move lastMsgId: a resend of the same typed turn (after a resume) is still given to the stream,
    // which answers it from its first commit (one commit per clientTurnId).
    connection.onText(JSON.stringify({ type: 'TEXT_TURN', msgId: 5, clientTurnId: CALL, text: 'أهلا' }));
    await settle();
    expect(h.texts).toEqual([{ clientTurnId: CALL, text: 'أهلا' }, { clientTurnId: CALL, text: 'أهلا' }]);
    expect(transport.of('ACK').map((m) => m.msgId)).toEqual([5, 5]);
    h.textVerdict.value = { kind: 'REFUSED', reason: 'CONSENT_REQUIRED' };
    connection.onText(JSON.stringify({ type: 'TEXT_TURN', msgId: 6, clientTurnId: SESSION, text: 'x' }));
    await settle();
    expect(transport.last('REFUSED')).toMatchObject({ reason: 'CONSENT_REQUIRED', msgId: 6 });
    expect(transport.of('ACK').map((m) => m.msgId)).toEqual([5, 5]);
    expect(transport.closed).toBeNull();
  });

  it('S8B-05 CP4: a lost connection drains its speech while the call is still ACTIVE, before its tracks close and it suspends', async () => {
    const h = harness();
    const first = await activeCall(h);
    first.connection.onTransportClosed();
    await settle();
    expect(h.drains).toEqual(['ACTIVE']);
    expect(h.authority.calls.get(CALL)!.state).toBe('RECONNECTING');
  });

  it('S8B-05 CP4: a resume on the same instance drains the older connection under its own epoch before the epoch moves on', async () => {
    const h = harness();
    const older = await activeCall(h);
    const newer = h.connect();
    newer.connection.onText(hello(true));
    await settle();
    expect(h.drains).toEqual(['ACTIVE']);
    expect(newer.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2 });
    expect(older.transport.closed?.code).toBe(LIVE_CALL_CLOSE.FENCED);
  });

  it('S8B-05 CP2: PLAYOUT goes to the speech stream once per msgId and is acknowledged; a resend is re-ACKed, never applied', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    connection.onText(JSON.stringify({ type: 'PLAYOUT', msgId: 1, callTurnIndex: 0, chunkSeq: 0, playedMs: 20 }));
    await settle();
    connection.onText(JSON.stringify({ type: 'PLAYOUT', msgId: 1, callTurnIndex: 0, chunkSeq: 0, playedMs: 20 }));
    await settle();
    expect(h.playouts).toEqual([{ callTurnIndex: 0, chunkSeq: 0, playedMs: 20 }]);
    expect(transport.of('ACK').map((m) => m.msgId)).toEqual([1, 1]);
    expect(transport.closed).toBeNull();
  });

  it('S8B-05 CP2: a PLAYOUT the reply never sent (VIOLATION) or before ACTIVE is a protocol violation', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    h.verdict.value = 'VIOLATION';
    connection.onText(JSON.stringify({ type: 'PLAYOUT', msgId: 1, callTurnIndex: 0, chunkSeq: 9, playedMs: 200 }));
    await settle();
    expect(transport.last('REFUSED')).toMatchObject({ reason: 'PROTOCOL_VIOLATION' });
    expect(transport.closed?.code).toBe(LIVE_CALL_CLOSE.PROTOCOL_VIOLATION);

    const early = harness().connect();
    early.connection.onText(hello());
    await settle();
    early.connection.onText(JSON.stringify({ type: 'PLAYOUT', msgId: 1, callTurnIndex: 0, chunkSeq: 0, playedMs: 20 }));
    await settle();
    expect(early.transport.last('REFUSED')).toMatchObject({ reason: 'PROTOCOL_VIOLATION' });
  });

  it('refuses a refreshed token of another person, and closes when the token expires unrenewed', async () => {
    const h = harness(async () => ({ userId: OTHER }));
    const { connection, transport } = await activeCall(h);
    connection.onText(JSON.stringify({ type: 'TOKEN_REFRESH', msgId: 1, accessToken: 'x.y.z' }));
    await settle();
    expect(transport.last('REFUSED')).toMatchObject({ reason: 'TOKEN_INVALID', msgId: 1 });
    expect(transport.closed?.code).toBe(LIVE_CALL_CLOSE.TOKEN);

    const e = harness();
    const expiring = e.connect({ tokenExpiresAt: e.clock.now() + 2500 });
    expiring.connection.onText(hello());
    await settle();
    await audio(e, expiring.connection, 1, 0, 1, 0, 0);
    await idle(e, expiring.connection, 3000);
    expect(expiring.transport.closed?.code).toBe(LIVE_CALL_CLOSE.TOKEN);
    expect(e.authority.calls.get(CALL)!.state).toBe('RECONNECTING');

    const r = harness();
    const renewed = r.connect({ tokenExpiresAt: r.clock.now() + 2500 });
    renewed.connection.onText(hello());
    await settle();
    renewed.connection.onText(JSON.stringify({ type: 'TOKEN_REFRESH', msgId: 1, accessToken: 'x.y.z' }));
    await settle();
    expect(renewed.transport.last('ACK')).toEqual({ type: 'ACK', msgId: 1 });
    await audio(r, renewed.connection, 1, 0, 1, 0, 0);
    await idle(r, renewed.connection, 3000);
    expect(renewed.transport.closed).toBeNull();
  });

  it('refuses CAPACITY_FULL explicitly and starts nothing', async () => {
    const h = harness();
    h.authority.capacity = 0;
    const { connection, transport } = h.connect();
    connection.onText(hello());
    await settle();
    expect(transport.last('REFUSED')).toMatchObject({ reason: 'CAPACITY_FULL' });
    expect(transport.closed?.code).toBe(LIVE_CALL_CLOSE.REFUSED);
    expect(h.authority.calls.size).toBe(0);
  });

  it('closes a socket that never says HELLO, refuses anything before HELLO, and times out a silent phone', async () => {
    const h = harness();
    const quiet = h.connect();
    h.clock.advance(3000);
    await settle();
    expect(quiet.transport.closed?.code).toBe(LIVE_CALL_CLOSE.SILENCE);
    const early = h.connect();
    early.connection.onText(JSON.stringify({ type: 'END', msgId: 1 }));
    await settle();
    expect(early.transport.closed?.code).toBe(LIVE_CALL_CLOSE.PROTOCOL_VIOLATION);

    const s = harness();
    const silent = s.connect();
    silent.connection.onText(hello());
    await settle();
    s.clock.advance(3000);
    await settle();
    expect(silent.transport.closed?.code).toBe(LIVE_CALL_CLOSE.SILENCE);
    // RE-ANCHORED by RECOVERY-01 Task 9.1 (R-5; was: ended FAILED at once): a call lost while CONNECTING is held for the
    // same phone's resume, never ACTIVE, and ends FAILED by the authority at its connect deadline when no phone returns.
    expect(s.authority.calls.get(CALL)).toMatchObject({ state: 'CONNECTING', epoch: 1 });
    expect(s.signals).toContain('suspend:connecting_held');
    s.authority.expireConnecting();
    expect(s.authority.calls.get(CALL)).toMatchObject({ state: 'ENDED', endReason: 'FAILED' });
  });

  it('warns before the maximum length and ends the call SERVER_ENDED at it', async () => {
    const h = harness();
    h.authority.endsAt = new Date(h.clock.now() + 62_000).toISOString();
    const { connection, transport } = await activeCall(h);
    await idle(h, connection, 3000);
    expect(transport.of('CALL_ENDING')).toEqual([{ type: 'CALL_ENDING', endsInMs: 60_000 }]);
    await idle(h, connection, 60_000);
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
    expect(h.authority.calls.get(CALL)!.endReason).toBe('SERVER_ENDED');
  });

  // RECOVERY-01 Task 9.1 (QAN-BL-VOICE-09): the phone tells the 60-minute end from a stop by the server's `endsAt`, which
  // every STATE carries (the phone's local trigger re-schedules T-5 / T-1 from it). The ACTIVE STATE went out before the
  // lease renewal that reads `endsAt`, so it carried null - and a connection that resumes after T-1 gets no CALL_ENDING.
  it('QAN-BL-VOICE-09: the ACTIVE STATE carries endsAt, at the activation and at a resume after T-1 (no warning is repeated)', async () => {
    const h = harness();
    const endsAt = new Date(h.clock.now() + 62_000).toISOString();
    h.authority.endsAt = endsAt;
    const first = await activeCall(h);
    expect(first.transport.of('STATE').find((m) => m.state === 'ACTIVE')).toMatchObject({ endsAt });
    await idle(h, first.connection, 3000);
    expect(first.transport.of('CALL_ENDING')).toEqual([{ type: 'CALL_ENDING', endsInMs: 60_000 }]);
    first.connection.onTransportClosed();
    await settle();
    h.clock.advance(20_000); // the app reopens 39 s before the end, after T-1

    const second = h.connect();
    second.connection.onText(hello(true));
    await settle();
    expect(second.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2, endsAt });
    await idle(h, second.connection, 40_000);
    expect(second.transport.of('CALL_ENDING')).toEqual([]); // T-5 / T-1 stay where the policy put them
    expect(second.transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED', endsAt });
    expect(h.authority.calls.get(CALL)!.endReason).toBe('SERVER_ENDED');
  });

  it('QAN-BL-VOICE-09: a resume the lease renewal finds fenced sends no ACTIVE STATE', async () => {
    const h = harness();
    const first = await activeCall(h);
    first.connection.onTransportClosed();
    await settle();
    const second = h.connect();
    const heartbeat = h.authority.heartbeat.bind(h.authority);
    h.authority.heartbeat = async (input) => { await heartbeat(input); return { outcome: 'FENCED' as const, callState: 'ACTIVE' as const, endsAt: null }; };
    second.connection.onText(hello(true));
    await settle();
    expect(second.transport.of('STATE').filter((m) => m.state === 'ACTIVE')).toEqual([]);
    expect(second.transport.closed?.code).toBe(LIVE_CALL_CLOSE.FENCED);
  });

  it('ends the call FAILED when the recording refuses the audio (consent withdrawn mid-call)', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    h.authority.consent = false;
    await audio(h, connection, 1, 1, 520, 1, 20);
    expect(transport.of('REFUSED').map((m) => m.reason)).toContain('CONSENT_REQUIRED');
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'ENDED', endReason: 'FAILED' });
    expect(transport.closed?.code).toBe(LIVE_CALL_CLOSE.REFUSED);
  });

  it('overload: a flood beyond the frame rate is refused and the connection closes 4005', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    for (let i = 0; i < 200; i += 1) connection.onText(JSON.stringify({ type: 'HEARTBEAT', n: i }));
    await settle();
    expect(transport.last('REFUSED')).toMatchObject({ reason: 'OVERLOADED' });
    expect(transport.closed?.code).toBe(LIVE_CALL_CLOSE.OVERLOADED);
  });

  it('reads the token expiry only to schedule, with a bounded fallback', () => {
    const now = 1_000_000;
    const token = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;
    expect(tokenDeadline(token({ exp: 2000 }), now)).toBe(2_000_000);
    expect(tokenDeadline('garbage', now)).toBe(now + 600_000);
    expect(tokenDeadline(token({ exp: 'x' }), now)).toBe(now + 600_000);
  });

  it('the null speech sink keeps nothing and ignores every PLAYOUT', async () => {
    const stream = NULL_LIVE_CALL_SPEECH_SINK.open({} as Parameters<LiveCallSpeechSink['open']>[0]);
    expect(stream.push(Buffer.alloc(640), 0)).toBeUndefined();
    expect(await stream.playout({ callTurnIndex: 0, chunkSeq: 0, playedMs: 20 })).toBe('IGNORED');
    expect(stream.close()).toBeUndefined();
  });
});

// RECOVERY-01 Task 9.1 (T91-X3 / R-5): a connection lost after the server began the call and before its first ACTIVE.
// Each boundary of the start: no call, HELLO accepted (CONNECTING sent, maybe never received), the first audio (ACTIVE
// sent, maybe never received). The authority (0189: an idempotent begin, epochs, a resume that keeps CONNECTING) decides;
// the connection only stops ending a never-ACTIVE call on a lost socket.
describe('RECOVERY-01 Task 9.1 (T91-X3 / R-5): startup loss after the begin, before the first ACTIVE', () => {
  const lostAfterBegin = async (h: Harness) => {
    const first = h.connect();
    first.connection.onText(hello());
    await settle();
    expect(first.transport.last('STATE')).toMatchObject({ state: 'CONNECTING', epoch: 1 });
    first.connection.onTransportClosed();
    await settle();
    return first;
  };

  it('lost before HELLO: no call exists, nothing is held', async () => {
    const h = harness();
    const { connection } = h.connect();
    connection.onTransportClosed();
    await settle();
    expect(h.authority.calls.size).toBe(0);
  });

  it('CONNECTING sent but never received: the phone begins again, the authority answers the SAME call (epoch 1), no second call, and it activates', async () => {
    const h = harness();
    await lostAfterBegin(h);
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'CONNECTING', epoch: 1 });
    const again = h.connect();
    again.connection.onText(hello(false));
    await settle();
    expect(again.transport.last('STATE')).toMatchObject({ state: 'CONNECTING', epoch: 1 });
    await audio(h, again.connection, 1, 0, 1, 0, 0);
    expect(again.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 1 });
    expect(h.authority.calls.size).toBe(1);
  });

  it('CONNECTING received, then lost: the resume continues the same call CONNECTING on epoch 2, it activates, and the old epoch is fenced', async () => {
    const h = harness();
    const first = await lostAfterBegin(h);
    const second = h.connect();
    second.connection.onText(hello(true));
    await settle();
    expect(second.transport.last('STATE')).toMatchObject({ state: 'CONNECTING', epoch: 2 });
    // A late frame of the lost connection (epoch 1) neither activates nor writes.
    first.connection.onBinary(encodeAudioFrame({ epoch: 1, seq: 0, captureMs: 0, packet: PACKETS[0]! }));
    await settle();
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'CONNECTING', epoch: 2 });
    await audio(h, second.connection, 2, 0, 1, 0, 0);
    expect(second.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2 });
    expect(await h.authority.activate({ userId: USER, callId: CALL, epoch: 1 })).toMatchObject({ outcome: 'FENCED' });
    expect(h.authority.calls.size).toBe(1);
  });

  it('lost and never back: the authority ends it FAILED at its connect deadline; a late resume is told ENDED FAILED (truthful), never a new call', async () => {
    const h = harness();
    await lostAfterBegin(h);
    h.authority.expireConnecting();
    const late = h.connect();
    late.connection.onText(hello(true));
    await settle();
    expect(late.transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'FAILED', endsAt: null });
    expect(late.transport.closed?.code).toBe(LIVE_CALL_CLOSE.NORMAL);
    expect(h.authority.calls.size).toBe(1);
  });

  it('a lost CONNECTING call never overrides the person’s end: END on the resumed connection ends it USER_ENDED', async () => {
    const h = harness();
    await lostAfterBegin(h);
    const second = h.connect();
    second.connection.onText(hello(true));
    await settle();
    second.connection.onText(JSON.stringify({ type: 'END', msgId: 1 }));
    await settle();
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'ENDED', endReason: 'USER_ENDED' });
    // An ended call stays ended: a later resume is told its one reason.
    expect(await h.authority.resume({ userId: USER, callId: CALL, clientInstanceId: PHONE })).toMatchObject({ outcome: 'ENDED', callState: 'USER_ENDED' });
  });

  it('ACTIVE sent and then lost (the phone may not have it): an ACTIVE call is suspended as before and resumes ACTIVE on epoch 2', async () => {
    const h = harness();
    const first = await activeCall(h);
    first.connection.onTransportClosed();
    await settle();
    expect(h.authority.calls.get(CALL)!.state).toBe('RECONNECTING');
    const second = h.connect();
    second.connection.onText(hello(true));
    await settle();
    expect(second.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2 });
    expect(h.authority.calls.size).toBe(1);
  });

  it('another person’s connection cannot resume, read or end the held CONNECTING call', async () => {
    const h = harness();
    await lostAfterBegin(h);
    const stranger = h.connect({ userId: OTHER });
    stranger.connection.onText(hello(true));
    await settle();
    expect(stranger.transport.of('STATE')).toEqual([]);
    expect(h.authority.calls.get(CALL)).toMatchObject({ state: 'CONNECTING', epoch: 1 });
  });
});

// RECOVERY-01 Task 9.1 (R-6): a resume that finds the call ENDED is told why, and an end at the maximum length is told so.
describe('RECOVERY-01 Task 9.1 (R-6): a resume that finds the call ended', () => {
  const endedWhileAway = async (h: Harness, reason: string, atMaxLength: boolean) => {
    const first = await activeCall(h);
    first.connection.onTransportClosed();
    await settle();
    h.authority.finish(h.authority.calls.get(CALL)!, reason, atMaxLength);
  };

  it('SERVER_ENDED at the maximum length: the ENDED STATE carries endsAt at that end (the phone says MAX_LENGTH, not «توقفت»)', async () => {
    const h = harness();
    await endedWhileAway(h, 'SERVER_ENDED', true);
    const back = h.connect();
    back.connection.onText(hello(true));
    await settle();
    expect(back.transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED', endsAt: '2026-11-02T11:00:00.000Z' });
  });

  it('SERVER_ENDED before the maximum: no endsAt (a stop, truthfully); USER_ENDED and PEER_LOST_AFTER_GRACE carry their own reason', async () => {
    for (const reason of ['SERVER_ENDED', 'USER_ENDED', 'PEER_LOST_AFTER_GRACE']) {
      const h = harness();
      await endedWhileAway(h, reason, false);
      const back = h.connect();
      back.connection.onText(hello(true));
      await settle();
      expect(back.transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: reason, endsAt: null });
    }
  });

  it('nothing is disclosed to a connection naming another session, or of another person', async () => {
    const h = harness();
    await endedWhileAway(h, 'SERVER_ENDED', true);
    const wrongSession = h.connect();
    wrongSession.connection.onText(JSON.stringify({ type: 'HELLO', v: 1, callId: CALL, sessionId: '00000000-0000-4000-8000-0000000000b9', clientInstanceId: PHONE, resume: true }));
    await settle();
    expect(wrongSession.transport.last('STATE')).toMatchObject({ state: 'ENDED', endsAt: null });
    const stranger = h.connect({ userId: OTHER });
    stranger.connection.onText(hello(true));
    await settle();
    expect(stranger.transport.of('STATE')).toEqual([]);
  });
});

// RECOVERY-01 Task 9.1, Directive v1.4 §3 (QAN-BL-VOICE-16, 4005 OVERLOADED). v1.3's real calls closed healthy resumed
// connections 4005: the phone's resend after a resume (about 100 frames) and the live audio (50 frames a second) waited in
// one 150-item inbox behind the connection's own database answers (the activation, the periodic lease renewal), and an
// answer of 1.0 – 1.3 s on a loaded host was enough. The fault injection below holds the in-memory authority's answers
// exactly as a slow database that still answers would; the invariants are the Directive's: no avoidable termination, no
// silent loss, no duplicate, in order, bounded, no storm, no cross-call interference, and a refusal that stays recoverable.
const CALL2 = '00000000-0000-4000-8000-0000000000c2';

/** Frames sent at once, no time passing: the phone's resend of what it kept after a resume. */
async function burst(connection: LiveCallConnection, epoch: number, from: number, count: number, seq0: number, capture0: number) {
  for (let i = 0; i < count; i += 1) {
    connection.onBinary(encodeAudioFrame({ epoch, seq: seq0 + i, captureMs: capture0 + i * AUDIO_PACKET_MS, packet: PACKETS[(from + i) % PACKETS.length]! }));
  }
  await settle();
}

const run = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i * AUDIO_PACKET_MS);

/** The USER track as stored: its segments in order cover the audio once, with only declared gaps between them. */
const userTrack = (h: Harness) => {
  const segments = h.authority.segments.filter((s) => s.track === 'USER').sort((a, b) => a.index - b.index);
  return { segments, indexes: segments.map((s) => s.index), spans: segments.map((s) => [s.startMs, s.endMs]) };
};

describe('RECOVERY-01 Task 9.1 v1.4 (QAN-BL-VOICE-16): a slow but answering database never closes a healthy call', () => {
  it('the audio bound is derived, not raised: the resend window plus the activation’s two database answers at the server RPC timeout', () => {
    expect(LIVE_CALL_ADMISSION.callAuthorityAnswerMs).toBe(SERVICE_ROLE_RPC_DEFAULT_TIMEOUT_MS);
    expect(LIVE_CALL_ADMISSION.maxQueuedAudioMs).toBe(LIVE_CALL_LIMITS.resendBufferMs + 2 * SERVICE_ROLE_RPC_DEFAULT_TIMEOUT_MS);
    // Control messages keep their own, unchanged bound.
    expect(LIVE_CALL_LIMITS.frameBurst).toBe(150);
  });

  it('slow activation: 6 s of live audio behind an activation that answers late — no 4005, every frame taken once, in order', async () => {
    const h = harness();
    const { connection, transport } = h.connect();
    connection.onText(hello());
    await settle();
    const release = h.authority.hold('activate');
    await audio(h, connection, 1, 0, 300, 0, 0);
    expect(transport.of('REFUSED')).toEqual([]);
    expect(h.pushedBy.get(`${CALL}#1`)).toBeUndefined(); // nothing is taken before the call is ACTIVE
    release();
    await settle();
    await settle();
    expect(transport.closed).toBeNull();
    expect(transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 1 });
    expect(h.pushedBy.get(`${CALL}#1`)).toEqual(run(0, 300));
    expect(h.authority.opCount.get('activate')).toBe(1); // asked once: no retry
  });

  it('slow periodic lease renewal, three times in a row: the audio is taken in real time while each renewal waits, one renewal at a time', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    let sent = 1;
    for (let round = 0; round < 3; round += 1) {
      const asked = h.authority.opCount.get('heartbeat') ?? 0;
      const release = h.authority.hold('heartbeat');
      await audio(h, connection, 1, sent, 300, sent, sent * AUDIO_PACKET_MS);
      sent += 300;
      // The renewal fell due and is waiting; the audio did not wait behind it.
      expect(h.authority.opCount.get('heartbeat')).toBe(asked + 1);
      expect(h.pushedBy.get(`${CALL}#1`)).toEqual(run(0, sent));
      release();
      await settle();
    }
    expect(transport.of('REFUSED')).toEqual([]);
    expect(transport.closed).toBeNull();
    expect(h.authority.calls.get(CALL)!.state).toBe('ACTIVE');
  });

  it('resume after a slow resume, with the phone’s resend and live audio under a slow renewal: no 4005, nothing lost, nothing stored twice', async () => {
    const h = harness();
    const first = await activeCall(h);
    await audio(h, first.connection, 1, 1, 599, 1, AUDIO_PACKET_MS); // 12 s: one segment is written
    first.connection.onTransportClosed();
    await settle();
    expect(h.authority.calls.get(CALL)!.state).toBe('RECONNECTING');
    const second = h.connect();
    const releaseResume = h.authority.hold('resume');
    second.connection.onText(hello(true));
    h.clock.advance(1_300);
    await settle();
    releaseResume();
    await settle();
    const state = second.transport.last('STATE')!;
    expect(state).toMatchObject({ state: 'ACTIVE', epoch: 2 });
    const from = state.resumeFromCaptureMs as number;
    // The phone resends what it kept (resendBufferMs) at once, then goes on live while a renewal answers late.
    const resend = LIVE_CALL_LIMITS.resendBufferMs / AUDIO_PACKET_MS;
    const releaseBeat = h.authority.hold('heartbeat');
    await burst(second.connection, 2, from / AUDIO_PACKET_MS, resend, 0, from);
    await audio(h, second.connection, 2, from / AUDIO_PACKET_MS + resend, 300, resend, from + resend * AUDIO_PACKET_MS);
    expect(second.transport.of('REFUSED')).toEqual([]);
    expect(h.pushedBy.get(`${CALL}#2`)).toEqual(run(from, resend + 300));
    releaseBeat();
    await settle();
    second.connection.onText(JSON.stringify({ type: 'END', msgId: 1 }));
    await settle();
    expect(second.transport.closed?.code).toBe(LIVE_CALL_CLOSE.NORMAL);
    // The stored USER track: one copy of each instant, contiguous across the resume.
    const { indexes, spans } = userTrack(h);
    expect(indexes).toEqual(indexes.map((_, i) => i));
    expect(spans[0]![0]).toBe(0);
    for (let i = 1; i < spans.length; i += 1) expect(spans[i]![0]).toBe(spans[i - 1]![1]);
    expect(spans.at(-1)![1]).toBe(from + (resend + 300) * AUDIO_PACKET_MS);
  });

  it('pressure past every bounded wait is still refused: frame 601 behind a held activation is OVERLOADED (bounded), once, and the call is recoverable', async () => {
    const h = harness();
    const { connection, transport } = h.connect();
    connection.onText(hello());
    await settle();
    const release = h.authority.hold('activate');
    const bound = LIVE_CALL_ADMISSION.maxQueuedAudioMs / AUDIO_PACKET_MS;
    await audio(h, connection, 1, 0, bound, 0, 0);
    expect(transport.of('REFUSED')).toEqual([]);
    await audio(h, connection, 1, bound, 50, bound, bound * AUDIO_PACKET_MS);
    expect(transport.of('REFUSED')).toEqual([{ type: 'REFUSED', reason: 'OVERLOADED', msgId: null }]);
    expect(h.signals.filter((s) => s === 'connection:overloaded')).toHaveLength(1);
    release();
    await settle();
    await settle();
    expect(transport.closed?.code).toBe(LIVE_CALL_CLOSE.OVERLOADED);
    // Recoverable: the same phone resumes the same call; no second call.
    const again = h.connect();
    again.connection.onText(hello(true));
    await settle();
    expect(again.transport.last('STATE')).toMatchObject({ epoch: 2 });
    expect(again.transport.closed).toBeNull();
    expect(h.authority.calls.size).toBe(1);
  });

  it('two concurrent calls are isolated: one refused under its own pressure, the other unaffected and complete', async () => {
    const h = harness();
    const a = h.connect();
    const b = h.connect({ userId: OTHER });
    a.connection.onText(hello());
    b.connection.onText(hello(false, CALL2));
    await settle();
    const release = h.authority.hold('activate');
    // Both calls' activations answer late; A's phone also floods past its bound, B's sends 6 s of live audio.
    for (let i = 0; i < 300; i += 1) {
      h.clock.advance(AUDIO_PACKET_MS);
      a.connection.onBinary(encodeAudioFrame({ epoch: 1, seq: i, captureMs: i * AUDIO_PACKET_MS, packet: PACKETS[i]! }));
      b.connection.onBinary(encodeAudioFrame({ epoch: 1, seq: i, captureMs: i * AUDIO_PACKET_MS, packet: PACKETS[i]! }));
      if (i % 25 === 24) await settle();
    }
    await burst(a.connection, 1, 300, 400, 300, 300 * AUDIO_PACKET_MS);
    expect(a.transport.last('REFUSED')).toMatchObject({ reason: 'OVERLOADED' });
    expect(b.transport.of('REFUSED')).toEqual([]);
    release();
    await settle();
    await settle();
    expect(a.transport.closed?.code).toBe(LIVE_CALL_CLOSE.OVERLOADED);
    expect(b.transport.closed).toBeNull();
    expect(b.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 1 });
    expect(h.pushedBy.get(`${CALL2}#1`)).toEqual(run(0, 300));
    expect(h.authority.calls.get(CALL2)!.state).toBe('ACTIVE');
  });
});

// RECOVERY-01 Task 9.1, Directive v1.4 §5: the call's provider connections are opened when the call starts, never awaited.
describe('RECOVERY-01 Task 9.1 v1.4 §5: the provider warm-up at call start', () => {
  it('warms once when the call begins and once when it resumes; nothing before HELLO', async () => {
    const warmed: number[] = [];
    const warmProvider = () => void warmed.push(1);
    const h = harness();
    const { connection } = h.connect({ warmProvider });
    expect(warmed).toHaveLength(0);
    connection.onText(hello());
    await settle();
    expect(warmed).toHaveLength(1);
    await audio(h, connection, 1, 0, 1, 0, 0);
    connection.onTransportClosed();
    await settle();
    const again = h.connect({ warmProvider });
    again.connection.onText(hello(true));
    await settle();
    expect(again.transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2 });
    expect(warmed).toHaveLength(2);
  });

  it('a warm-up that throws is never the call’s concern', async () => {
    const h = harness();
    const { connection, transport } = h.connect({ warmProvider: () => { throw new Error('no provider configured'); } });
    connection.onText(hello());
    await settle();
    await audio(h, connection, 1, 0, 1, 0, 0);
    expect(transport.last('STATE')).toMatchObject({ state: 'ACTIVE', epoch: 1 });
    expect(transport.closed).toBeNull();
  });
});
