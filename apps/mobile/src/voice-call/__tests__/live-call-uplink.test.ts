/**
 * R3 WP1 (QAN-BL-VOICE-24) — the uplink port. The JS reference against the cases the two native ones hold
 * (`LiveCallUplinkTest.kt`, `LiveCallUplinkTests.swift`), and the client over a native-shaped transport: the packets never
 * pass through JavaScript, and what JavaScript writes still stands where the frozen protocol wants it.
 */
import type { LiveCallSocket } from '../live-call-client';
import { LiveCallSession } from '../live-call-session';
import { JsLiveCallUplink, type LiveCallUplink } from '../live-call-uplink';
import type { VoiceCallEngine } from '../voice-call-engine';
import { FakeCallEngine } from '../__fixtures__/live-call-fakes';
import { CALL_ID, CLIENT_ID, ManualTimers, packet, SESSION_ID, state } from '../__fixtures__/live-call-test-kit';

class Wire {
  readonly sent: string[] = [];
  send(data: string | ArrayBuffer): void {
    if (typeof data === 'string') {
      const m = data.startsWith('{') ? JSON.parse(data) as { type: string; msgId?: number } : { type: data };
      this.sent.push(m.msgId === undefined ? m.type : `${m.type}#${m.msgId}`);
    } else {
      const v = new DataView(data);
      this.sent.push(`e${v.getUint32(4)}:A${v.getUint32(8)}@${v.getUint32(12)}`);
    }
  }
}
const control = (msgId: number, text: string, over: Partial<{ ownAckOnly: boolean; playoutOf: number }> = {}) =>
  ({ msgId, text, ownAckOnly: false, playoutOf: null, ...over });
const speak = (u: JsLiveCallUplink, from: number, to: number) => { for (let ms = from; ms <= to; ms += 20) u.audio(ms, packet(ms / 20)); };
function live() {
  const uplink = new JsLiveCallUplink(new ManualTimers());
  const wire = new Wire();
  uplink.attach(wire);
  uplink.resume({ epoch: 1, lastMsgId: 0, resuming: false, fromCaptureMs: 0 });
  return { uplink, wire };
}

describe('the JS uplink holds the native cases', () => {
  it('only a live connection carries audio; what waited goes first', () => {
    const uplink = new JsLiveCallUplink(new ManualTimers());
    const wire = new Wire();
    speak(uplink, 0, 20);
    uplink.attach(wire);
    uplink.raw('HELLO');
    speak(uplink, 40, 40);
    uplink.resume({ epoch: 3, lastMsgId: 0, resuming: false, fromCaptureMs: 0 });
    speak(uplink, 60, 60);
    expect(wire.sent).toEqual(['HELLO', 'e3:A0@0', 'e3:A1@20', 'e3:A2@40', 'e3:A3@60']);
    expect(uplink.counters()).toEqual({ audioSent: 4, audioBuffered: 3 });
  });

  it('a resume settles what was applied and resends the rest once, in order', () => {
    const { uplink } = live();
    speak(uplink, 0, 180);
    uplink.control(control(1, 'P1', { playoutOf: 1 }));
    uplink.control(control(2, 'T2', { ownAckOnly: true }));
    uplink.control(control(3, 'END'));
    uplink.settle(3);
    uplink.detach();
    speak(uplink, 200, 220);
    const second = new Wire();
    uplink.attach(second);
    expect(uplink.resume({ epoch: 2, lastMsgId: 9, resuming: true, fromCaptureMs: 140 })).toEqual({ controls: 1, audio: 5 });
    expect(second.sent).toEqual(['e2:A7@140', 'e2:A8@160', 'e2:A9@180', 'T2', 'e2:A10@200', 'e2:A11@220']);
  });

  it('keeps the newest PLAYOUT of a reply, two seconds of audio, and nothing once the call is over', () => {
    const { uplink, wire } = live();
    uplink.detach();
    for (let i = 1; i <= 5; i += 1) uplink.control(control(i, `P${i}`, { playoutOf: 7 }));
    speak(uplink, 0, 5000);
    const next = new Wire();
    uplink.attach(next);
    expect(uplink.resume({ epoch: 1, lastMsgId: 0, resuming: true, fromCaptureMs: 0 })).toEqual({ controls: 1, audio: 100 });
    expect(next.sent.slice(0, 2)).toEqual(['P5', 'e1:A151@3020']);
    uplink.clear();
    speak(uplink, 5020, 5100);
    uplink.control(control(9, 'END'));
    expect(next.sent).toHaveLength(101);
    expect(wire.sent).toEqual([]);
  });
});

/** An engine with its own link: packets go into the uplink from the "capture thread", never through `subscribe`. */
function nativeCall() {
  const timers = new ManualTimers();
  const wire = new Wire();
  const js = new JsLiveCallUplink(timers);
  const calls: string[] = [];
  const uplink: LiveCallUplink = new Proxy(js, {
    get: (target, key) => {
      const value = Reflect.get(target, key) as unknown;
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        calls.push(String(key));
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
  let socket: LiveCallSocket | null = null;
  const engine = new FakeCallEngine() as FakeCallEngine & VoiceCallEngine;
  engine.openTransport = () => ({
    uplink,
    openSocket: () => {
      js.attach(wire);
      socket = { binaryType: 'arraybuffer', onopen: null, onmessage: null, onclose: null, onerror: null, send: () => { throw new Error('ONLY_THE_UPLINK_WRITES'); }, close: () => undefined };
      return socket;
    },
  });
  const session = new LiveCallSession({
    url: 'wss://api.example.test/voice/calls/connect', accessToken: () => 'tok', callId: CALL_ID, sessionId: SESSION_ID, clientInstanceId: CLIENT_ID,
    timers, engine, engineOptions: { route: 'SPEAKER', capture: 'VOICE_COMMUNICATION', aec: true, bargeIn: 'STOP' },
  });
  session.start();
  socket!.onopen!();
  socket!.onmessage!({ data: JSON.stringify(state({ state: 'ACTIVE', epoch: 1, resumeFromCaptureMs: 0 })) });
  return { session, engine, js, wire, calls, timers };
}

describe('a call whose engine owns its uplink', () => {
  it('sends everything through the uplink; the microphone needs nothing from JavaScript', () => {
    const { js, wire } = nativeCall();
    speak(js, 0, 60);
    expect(wire.sent).toEqual(['HELLO', 'e1:A0@0', 'e1:A1@20', 'e1:A2@40', 'e1:A3@60']);
  });

  it('closes the gate before MUTE and opens it after UNMUTE', () => {
    const { session, js, wire, calls } = nativeCall();
    speak(js, 0, 20);
    calls.length = 0;
    expect(session.setMuted(true)).toBe(true);
    expect(calls).toEqual(['setMuted', 'nextCaptureMs', 'control']);
    speak(js, 40, 60);
    calls.length = 0;
    expect(session.setMuted(false)).toBe(true);
    expect(calls).toEqual(['nextCaptureMs', 'control', 'setMuted']);
    speak(js, 80, 80);
    expect(wire.sent).toEqual(['HELLO', 'e1:A0@0', 'e1:A1@20', 'MUTE#1', 'UNMUTE#2', 'e1:A2@80']);
  });

  it('brackets a hold once its MUTE stands, also when the person had muted before it', () => {
    const { session, engine, calls } = nativeCall();
    calls.length = 0;
    engine.emit({ type: 'hold', captureMs: 100, cause: 'FOCUS' });
    expect(calls).toEqual(['setMuted', 'control', 'holdBracketed']);
    engine.emit({ type: 'resume', captureMs: 900 });
    session.setMuted(true);
    calls.length = 0;
    engine.emit({ type: 'hold', captureMs: 1000, cause: 'FOCUS' });
    expect(calls).toEqual(['holdBracketed']);
  });

  it('tells the uplink every second that it is alive, and clears it when the call is over', async () => {
    const { session, calls, timers } = nativeCall();
    calls.length = 0;
    timers.advance(3000);
    expect(calls.filter((c) => c === 'alive')).toHaveLength(3);
    await session.dispose();
    expect(calls.at(-1)).toBe('clear');
    calls.length = 0;
    timers.advance(5000);
    expect(calls).toEqual([]);
  });
});
