/**
 * Task 11 EVALUATION BUILD ONLY (this branch never merges). The call engine's own proof mode (no call, no server): the
 * paired PC plays a person's speech in timed bursts from its speakers while the phone plays two replies from its own, and
 * the engine reports what its microphone path gives the onset detector.
 * Order: `acoustic id=<n> gain=<dB at the source> cg=<dB in the engine> settle=<ms> onA=<frames> on=<frames> guard=<dB> prime=<0|1>`.
 */
import { requireOptionalNativeModule } from 'expo';

interface EngineNative {
  start(options: Record<string, unknown>): Promise<unknown>;
  stop(): Promise<void>;
  t11Stats(): Promise<Record<string, unknown>>;
  playCue(id: string, kind: string, forceAfterMs: number, notificationText: string | null): string;
  t11Upload(base: string, name: string): Promise<Record<string, unknown>>;
  enqueueReply(callTurnIndex: number, chunkSeq: number, offsetMs: number, packet: Uint8Array): string;
  addListener(event: string, listener: (payload: Record<string, unknown>) => void): { remove(): void };
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function decode(b64: string): Uint8Array {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = b64.split('=').join('');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let acc = 0;
  let at = 0;
  for (const ch of clean) {
    acc = (acc << 6) | A.indexOf(ch);
    bits += 6;
    if (bits >= 8) { bits -= 8; out[at] = (acc >> bits) & 0xff; at += 1; }
  }
  return out;
}

async function packetsAt(sink: string, gain: string): Promise<string[]> {
  return ((await (await fetch(sink + '/selftest-opus?gain=' + encodeURIComponent(gain))).json()) as { packets: string[] }).packets;
}

export async function runAcousticSelfTest(sink: string, order: string, note: (line: string) => void): Promise<void> {
  const o: Record<string, string> = { id: '0', gain: '0', cg: '0', settle: '0', onA: '5', on: '10', guard: '-18', prime: '0', pn: '-50', raw: '0', media: '0', byp: '0', rec: '0', ig: '-1', aec: '0', mk: '20', lead: '0', src: '', stop: '0', abs: '-50', fm: '10', og: '0', tone: '0' };
  for (const part of order.trim().split(' ')) { const at = part.indexOf('='); if (at > 0) o[part.slice(0, at)] = part.slice(at + 1); }
  const native = requireOptionalNativeModule<EngineNative>('QandeelVoiceCall');
  const tag = 'ac' + o.id;
  // Task 11 quality diagnosis: the SAME Cruz recording played the way a voice message is played (expo-audio, the media
  // session, the byte-range WAV), so the call path and the voice-message path are compared on one source and one microphone.
  if (o.media === '1') {
    try {
      const audio = await import('expo-audio');
      await audio.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: 'doNotMix' });
      note(tag + ' started media');
      await wait(3000);
      const player = audio.createAudioPlayer({ uri: sink + '/selftest-wav/range' }, { updateInterval: 250 });
      let seen = '';
      const sub = player.addListener('playbackStatusUpdate', (s) => { const k = s.playbackState + '|' + String(s.playing); if (k !== seen) { seen = k; note(tag + ' media ' + k + ' d=' + String(Math.round(s.duration))); } });
      player.play();
      await wait(14000);
      sub.remove(); player.pause(); player.remove(); player.release();
    } catch (error) {
      note(tag + ' threw ' + (error instanceof Error ? error.message.slice(0, 100) : 'non-error'));
    } finally {
      note(tag + ' END');
    }
    return;
  }
  if (native === null) { note(tag + ' no-native'); return; }
  const n = (v: unknown) => String(v);
  const subs = [
    native.addListener('onLevels', (p) => {
      if (p.tr !== undefined) note(tag + ' T ' + n(p.tr) + ' ' + n(p.at) + ' m=' + n(p.m) + ' s=' + n(p.s) + ' r=' + n(p.r));
      else if (p.setup !== undefined) note(tag + ' SETUP ' + n(p.setup));
      else note(tag + ' L a=' + n(p.audible) + ' m=' + n(p.micMaxDb) + ' r=' + n(p.refDb) + ' x=' + n(p.runMax));
    }),
    native.addListener('onBargeIn', (p) => note(tag + ' BI o=' + n(p.onsetCaptureMs) + ' d=' + n(p.detectCaptureMs))),
    native.addListener('onSpeech', (p) => note(tag + ' SP o=' + n(p.onsetCaptureMs) + ' d=' + n(p.detectCaptureMs))),
    native.addListener('onFault', (p) => note(tag + ' fault ' + JSON.stringify(p).slice(0, 80))),
  ];
  try {
    const packets = await packetsAt(sink, o.gain!);
    const primer = o.prime === '1' ? (await packetsAt(sink, String(Number(o.gain) - 20))).slice(0, 25)
      : o.prime === '2' ? ((await (await fetch(sink + '/selftest-opus?noise=' + encodeURIComponent(o.pn!))).json()) as { packets: string[] }).packets : [];
    await native.start({ audioOwner: 'PROOF', route: 'SPEAKER', bargeIn: o.stop === '1' ? 'STOP' : 'REPORT_ONLY', vad: { echoGuardDb: Number(o.guard), onsetFrames: Number(o.on), absoluteMinDb: Number(o.abs), floorMarginDb: Number(o.fm) },
      t11: { mode: o.raw === '1' ? 'default' : o.raw === '2' ? 'measurement' : 'voiceChat', agc: true, alwaysLevels: true, bypass: o.byp === '1', sessionEcho: o.raw === '1' || o.raw === '2', record: o.rec === '1', aec: o.aec === '1', makeupDb: Number(o.mk), leadMs: Number(o.lead), dataSource: o.src, outputGainDb: Number(o.og), inputGain: Number(o.ig), clientGainDb: Number(o.cg), settleMs: Number(o.settle), onsetAudible: Number(o.onA) } });
    note(tag + ' started ' + order.trim().slice(9));
    // Task 11 connect sound: the engine's own cue path, at once (as a real call would at its audio start).
    if (o.tone === '1') note(tag + ' tone ' + String(native.playCue('t11connect', 'CONNECT', 0, null)));
    note(tag + ' STAT0 ' + JSON.stringify(await native.t11Stats()));
    // 8 s without a reply: the person's speech alone (the PC's speakers), which also fixes the two clocks' offset.
    await wait(5000);
    primer.forEach((b64, i) => { native.enqueueReply(1, i, i * 20, decode(b64)); });
    if (primer.length > 0) note(tag + ' primer');
    await wait(3000);
    const half = Math.floor(packets.length / 2);
    let refused = 0;
    note(tag + ' reply 1');
    for (let i = 0; i < half; i += 1) if (native.enqueueReply(2, i, i * 20, decode(packets[i]!)) !== 'ACCEPT') refused += 1;
    await wait(half * 20 + 3000);
    note(tag + ' reply 2');
    for (let i = half; i < packets.length; i += 1) if (native.enqueueReply(3, i - half, (i - half) * 20, decode(packets[i]!)) !== 'ACCEPT') refused += 1;
    await wait((packets.length - half) * 20 + 2500);
    note(tag + ' refused=' + String(refused));
    note(tag + ' STAT1 ' + JSON.stringify(await native.t11Stats()));
    if (o.rec === '1') note(tag + ' REC ' + JSON.stringify(await native.t11Upload(sink, tag)));
  } catch (error) {
    note(tag + ' threw ' + (error instanceof Error ? error.message.slice(0, 100) : 'non-error'));
  } finally {
    try { await native.stop(); } catch { /* not running */ }
    for (const s of subs) s.remove();
    note(tag + ' END');
  }
}
