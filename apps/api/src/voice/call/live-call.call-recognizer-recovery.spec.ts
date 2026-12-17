import { LIVE_CALL_CONVERSATION_SILENCE, LiveCallConnection, LiveCallRegistry, type CallTransport } from './live-call.connection';
import type {
  LiveCallConversationReading, LiveCallConversationState, LiveCallSpeechSink, LiveCallSpeechStream, LiveCallTurnChannel,
} from './live-call-speech.port';
import { encodeAudioFrame, LIVE_CALL_CLOSE } from './live-call.protocol';
import { InMemoryCallAuthority, ManualClock } from './testing/in-memory-call-authority';
import { syntheticUplinkPackets } from './testing/synthetic-voice';
import { LiveCallConversationBinding } from '../call-turn/live-call-conversation.port';
import { LiveCallTurnEngine } from '../call-turn/live-call-turn.engine';
import type { RecognizerRecoveryPolicy } from '../call-turn/recognizer-recovery';
import { InMemoryCallTurnStore } from '../call-turn/testing/in-memory-call-turn-store';
import { FakeCallRecognizer } from '../call-turn/testing/fake-call-recognizer';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from '../call-turn/testing/fake-call-synthesis';

/**
 * ISR-01 ARC 1 G2 Closure (the PO's Final Decisions §5, 2026-12-15) — the connection's side of the recognizer recovery, on
 * the manual clock and the in-memory call authority:
 *   - a recognizer that could not be recovered ends the call safely and clearly through the existing server end: what the
 *     person said is drained first, the authority ends the call FAILED, the phone gets STATE ENDED (FAILED: its approved
 *     STOPPED notice, LCE-20) and a normal close; once, and never over a call that is no longer ACTIVE;
 *   - the recovery's time is not silence (the 5-minute rule and its 1 s slack unchanged);
 *   - with the real call turn engine and the fake recognizer: every reopening refused, the call is ended FAILED.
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
  closed: { code: number; reason: string } | null = null;
  bufferedBytes = 0;
  sendBinary(): void { /* reply audio is not read here */ }
  sendText(text: string): void { this.sent.push(JSON.parse(text) as Record<string, unknown>); }
  close(code: number, reason: string): void { this.closed ??= { code, reason }; }
  of(type: string): Array<Record<string, unknown>> { return this.sent.filter((m) => m.type === type); }
  last(type: string): Record<string, unknown> | undefined { return this.of(type).at(-1); }
}

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

function harness(sink?: LiveCallSpeechSink) {
  const authority = new InMemoryCallAuthority();
  const clock = new ManualClock();
  const registry = new LiveCallRegistry();
  const order: string[] = [];
  const end = authority.end.bind(authority);
  authority.end = async (input) => { order.push(`end:${input.reason}`); return end(input); };
  const speech = {
    reading: (_r: LiveCallConversationReading | undefined): LiveCallConversationState => 'QUIET',
    channels: [] as LiveCallTurnChannel[],
  };
  const scripted: LiveCallSpeechSink = {
    open: (channel) => {
      speech.channels.push(channel);
      const stream: LiveCallSpeechStream = {
        push: () => undefined, playout: async () => 'APPLIED', bargeIn: async () => 'APPLIED', textTurn: async () => ({ kind: 'COMMITTED' }),
        drain: async () => { order.push('drain'); }, close: () => { order.push('close'); },
        conversationState: (r) => speech.reading(r),
      };
      return stream;
    },
  };
  const signals: string[] = [];
  const connect = () => {
    const transport = new FakeTransport();
    const connection = new LiveCallConnection(transport, USER, clock.now() + 24 * 3_600_000, {
      store: authority, media: authority, speech: sink ?? scripted, authenticate: async () => ({ userId: USER }), registry, clock,
      signal: (op, outcome) => signals.push(`${op}:${outcome}`),
    });
    return { connection, transport };
  };
  return { authority, clock, order, speech, signals, connect };
}
type Harness = ReturnType<typeof harness>;

const hello = () => JSON.stringify({ type: 'HELLO', v: 1, callId: CALL, sessionId: SESSION, clientInstanceId: PHONE, resume: false });
const ended = (transport: FakeTransport) => transport.last('STATE')?.state === 'ENDED';

let beat = 0;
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

describe('ISR-01 G2 Closure §5 — a recognizer that cannot be recovered ends the call through the server end', () => {
  it('drains first, ends the call FAILED, tells the phone ENDED (FAILED) and closes normally; once', async () => {
    const h = harness();
    const { transport } = await activeCall(h);
    const channel = h.speech.channels[0]!;
    channel.recognitionLost!();
    channel.recognitionLost!(); // a second word of it changes nothing
    await settle();
    expect(h.order).toEqual(['drain', 'end:FAILED', 'close']);
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'FAILED' });
    expect(transport.of('REFUSED')).toEqual([]);
    expect(transport.closed).toEqual({ code: LIVE_CALL_CLOSE.NORMAL, reason: 'ENDED' });
    expect(h.authority.calls.get(CALL)!.state).toBe('ENDED');
    expect(h.signals).toContain('end:refused_expected');
  });

  it('never over a call that is no longer ACTIVE: after the person\'s END it ends nothing again', async () => {
    const h = harness();
    const { connection, transport } = await activeCall(h);
    connection.onText(JSON.stringify({ type: 'END', msgId: 1 }));
    await settle();
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'USER_ENDED' });
    h.speech.channels[0]!.recognitionLost!();
    await settle();
    expect(h.order.filter((o) => o.startsWith('end:'))).toEqual(['end:USER_ENDED']);
  });

  it('the recovery\'s time is not silence: a 20 s recovery at 4:00 holds the clock; the call ends 5:00 after it (at most 1 s late)', async () => {
    const h = harness();
    const { connection, transport, t0 } = await activeCall(h);
    expect(await idle(h, connection, transport, 4 * MIN)).toBeNull();
    const recoveryEnd = h.clock.now() + 20_000;
    h.speech.reading = () => (h.clock.now() < recoveryEnd ? 'ACTIVE' : 'QUIET'); // the engine's reading during a recovery
    expect(await idle(h, connection, transport, SILENCE - 4 * MIN + 30_000)).toBeNull(); // past 5:00 from t0
    expect(h.clock.now() - t0).toBeGreaterThan(SILENCE);
    const at = await idle(h, connection, transport, recoveryEnd + SILENCE + 2 * SLACK - h.clock.now(), 50);
    expect(at! - recoveryEnd).toBeGreaterThanOrEqual(SILENCE);
    expect(at! - recoveryEnd).toBeLessThanOrEqual(SILENCE + SLACK);
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'SERVER_ENDED' });
    // ~6,000 manual-clock probes of 50 ms after 4:30 of 1 s probes, 30 event-loop turns each: ~0.3 s alone, past Jest's
    // 5 s default on a loaded CI runner (PR #435 cycle 4). The 60 s bound of the long DEC-20 silence scenario; the clock
    // and every assertion are unchanged.
  }, 60_000);
});

describe('ISR-01 G2 Closure §5 — with the call turn engine and the fake recognizer (no provider)', () => {
  it('the recognizer dies and every reopening is refused: the call is ended FAILED, the phone told ENDED; no reconnect asked', async () => {
    const policy: RecognizerRecoveryPolicy = { maxAttempts: 3, backoffMs: [10, 10, 10], deadlineMs: 500, stableMs: 100, maxRecoveriesPerConnection: 3 };
    const recognizer = new FakeCallRecognizer([], { finalDelayMs: 5 });
    const binding = new LiveCallConversationBinding();
    binding.bind({ settleSafety: async (request) => { await request.storeSafety('ALLOW'); }, reply: async () => ({ kind: 'COMPLETE', stages: {} }) });
    const engine = new LiveCallTurnEngine(new InMemoryCallTurnStore(), binding, recognizer, fakeCallSynthesisRoute(new FakeCallSynthesis()),
      undefined, undefined, null, undefined, undefined, policy);
    const h = harness(engine);
    const { transport } = await activeCall(h);
    for (let i = 0; i < 200 && recognizer.sessions.length === 0; i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
    recognizer.refuseOpens = 99;
    recognizer.sessions[0]!.fail();
    for (let i = 0; i < 400 && !ended(transport); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      await settle();
    }
    expect(transport.last('STATE')).toMatchObject({ state: 'ENDED', endReason: 'FAILED' });
    expect(h.order).toEqual(['end:FAILED']);
    expect(transport.closed).toEqual({ code: LIVE_CALL_CLOSE.NORMAL, reason: 'ENDED' });
    expect(recognizer.opens).toBe(4);
    expect(recognizer.sessions[0]!.aborted).toBe(true);
  });
});
