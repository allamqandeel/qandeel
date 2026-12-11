/**
 * Task 11 EVALUATION BUILD ONLY (this branch never merges). The call engine's own proof mode (no call, no server): the
 * paired PC plays a person's speech from its speakers while the phone plays a reply from its own, and the engine reports
 * what its microphone path gives the onset detector, once a second, under one variant of the audio setup.
 * Order: `acoustic <voiceChat|videoChat|default> <agc 0|1> <replyGainDb> <echoGuardDb> <bypass 0|1> <defaultToSpeaker 0|1>`.
 */
import { requireOptionalNativeModule } from 'expo';

interface EngineNative {
  start(options: Record<string, unknown>): Promise<unknown>;
  stop(): Promise<void>;
  enqueueReply(callTurnIndex: number, chunkSeq: number, offsetMs: number, packet: Uint8Array): string;
  addListener(event: string, listener: (payload: Record<string, unknown>) => void): { remove(): void };
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function decode(b64: string): Uint8Array {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = b64.replace(/=+$/u, '');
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

export async function runAcousticSelfTest(sink: string, order: string, note: (line: string) => void): Promise<void> {
  const [, mode = 'voiceChat', agc = '1', gain = '0', guard = '-18', bypass = '0', dts = '0', pec = '0', ds = '-', onset = '10'] = order.trim().split(' ').filter((x) => x.length > 0);
  const native = requireOptionalNativeModule<EngineNative>('QandeelVoiceCall');
  if (native === null) { note('acoustic no-native'); return; }
  const tag = `acoustic[${mode} agc=${agc} gain=${gain} guard=${guard} b=${bypass} dts=${dts} pec=${pec} ds=${ds} on=${onset}]`;
  const subs = [
    native.addListener('onLevels', (p) => note(`${tag} levels ${JSON.stringify(p)}`)),
    native.addListener('onBargeIn', (p) => note(`${tag} BARGE_IN ${JSON.stringify(p).slice(0, 140)}`)),
    native.addListener('onFault', (p) => note(`${tag} fault ${JSON.stringify(p)}`)),
  ];
  try {
    const packets = ((await (await fetch(`${sink}/selftest-opus?gain=${encodeURIComponent(gain)}`)).json()) as { packets: string[] }).packets;
    await native.start({ audioOwner: 'PROOF', route: 'SPEAKER', bargeIn: 'REPORT_ONLY', vad: { echoGuardDb: Number(guard), onsetFrames: Number(onset) },
      t11: { mode, agc: agc === '1', alwaysLevels: true, bypass: bypass === '1', defaultToSpeaker: dts === '1', sessionEcho: pec === '1', dataSource: ds === '-' ? '' : ds } });
    note(`${tag} started packets=${packets.length}`);
    await wait(6000); // the person's speech alone (the PC's speakers): the microphone path without a reply
    // Two replies with a silence between them: the second one starts with the canceller already adapted.
    let refused = 0;
    const half = Math.floor(packets.length / 2);
    for (let i = 0; i < half; i += 1) if (native.enqueueReply(1, i, i * 20, decode(packets[i]!)) !== 'ACCEPT') refused += 1;
    await wait(half * 20 + 3000);
    note(`${tag} second reply`);
    for (let i = half; i < packets.length; i += 1) if (native.enqueueReply(2, i - half, (i - half) * 20, decode(packets[i]!)) !== 'ACCEPT') refused += 1;
    note(`${tag} reply enqueued refused=${refused}`);
    await wait((packets.length - half) * 20 + 3000);
  } catch (error) {
    note(`${tag} threw ${error instanceof Error ? error.message.slice(0, 100) : 'non-error'}`);
  } finally {
    try { await native.stop(); } catch { /* not running */ }
    for (const s of subs) s.remove();
    note(`${tag} END`);
  }
}
