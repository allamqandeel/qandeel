/**
 * Task 11 EVALUATION BUILD ONLY (this branch never merges). The native Replay export, on the physical iPhone's own
 * hardware encoder, with nobody touching the phone: one server-shaped audio part of about a second under 20 s of video
 * (the case that stopped the first physical exports), through begin / frames / finish / sanitize / commit, then deleted.
 * It runs only when the paired PC's sink answers `run` (the PC decides, once), and reports content-free notes.
 */
import { runAcousticSelfTest } from './t11-acoustic-selftest';
import { runPlaybackSelfTest } from './t11-playback-selftest';
import { loadReplayExportNative } from '../../replay-export/native';

const W = 720;
const H = 1280;
const FPS = 30;
const FRAMES = 600;

export async function runExportSelfTest(sink: string, note: (line: string) => void): Promise<void> {
  let order: string;
  try {
    order = await (await fetch(`${sink}/selftest`)).text();
  } catch {
    return;
  }
  if (order.trim().startsWith('acoustic')) { await runAcousticSelfTest(sink, order, note); return; }
  if (order.trim() === 'play') { await runPlaybackSelfTest(sink, note).catch((e: unknown) => note(`playtest threw ${e instanceof Error ? e.message.slice(0, 90) : 'non-error'}`)); return; }
  if (order.trim() !== 'run') return;
  const native = loadReplayExportNative();
  if (native === null) { note('selftest no-native'); return; }
  let stopReason = 'none';
  const watched = native.addListener('onStop', (event) => { stopReason = String(event.reason); note(`selftest onStop ${stopReason}`); });
  const began = Date.now();
  let frame = -1;
  try {
    native.sweep();
    note(`selftest capability ${JSON.stringify(native.capability(W, H, Math.round((FRAMES * 1000) / FPS))).slice(0, 120)}`);
    const audio = await native.fetchAudio(`${sink}/selftest-audio`, {}, 0);
    note('selftest audio fetched');
    const { encoder } = native.begin('t11-selftest', W, H, FPS, 8_000_000, 10, [audio], [0]);
    note(`selftest begin encoder=${String(encoder)}`);
    const pixels = new Uint8Array(W * H * 4).fill(255);
    for (frame = 0; frame < FRAMES; frame += 1) {
      const ptsUs = Math.round((frame * 1e6) / FPS);
      await native.ready();
      if (frame % 3 === 2) native.repeat(ptsUs);
      else {
        // A moving band, so the frames differ and the encoder has real work.
        const row = (frame * 8) % H;
        pixels.fill(frame & 0xff, row * W * 4, Math.min(H, row + 64) * W * 4);
        native.frameRgba(pixels, ptsUs);
      }
      if (frame % 150 === 149) note(`selftest frame=${frame + 1} ms=${Date.now() - began} thermal=${native.thermal()}`);
      if (frame % 10 === 9) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    const finish = await native.finish();
    note(`selftest finish ms=${Date.now() - began} ${JSON.stringify(finish).slice(0, 170)}`);
    if (finish.ok && finish.framesOut === FRAMES) {
      const path = native.commit();
      note(`selftest COMMITTED ${path.split('/').pop() ?? ''} bytes=${finish.bytes}`);
    } else {
      note('selftest NOT-COMMITTED');
    }
  } catch (error) {
    note(`selftest threw frame=${frame} ms=${Date.now() - began} stop=${stopReason} ${error instanceof Error ? error.message.slice(0, 110) : 'non-error'}`);
    try {
      note(`selftest report ${JSON.stringify(await native.finish()).slice(0, 150)}`);
    } catch (later) {
      note(`selftest report threw ${later instanceof Error ? later.message.slice(0, 90) : 'non-error'}`);
    }
  } finally {
    watched.remove();
    try { native.discard(); } catch { /* nothing to discard */ }
    note(`selftest swept=${native.sweep()} END`);
  }
}
