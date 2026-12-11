/**
 * S8B-07 CP2-A.2 CP-β.2 — the Replay video export engine (record §22.10 – §22.11): it walks the exported video's schedule
 * (`replayExportSchedule`), has each drawn frame rendered OFF the UI and JS threads (the renderer port: the export's
 * worklet runtime, `./worker-renderer`), has the encoder submit its last frame again for an unchanged one (B′0, exact:
 * the same pixels), and hands every frame to the phone's hardware encoder (`./native`), whose own render thread uploads
 * and encodes it. It decides nothing about what a frame shows.
 *
 *  - Live Voice comes first, absolutely (D-5): no export starts while a call is live, and a call that begins stops the
 *    export at once — no frame, draw or encode is waited on, everything of the export is deleted, the saved Replay is
 *    untouched.
 *  - The phone is protected (D-7): an export starts only when the phone is capable; it stops at SEVERE heat, read here
 *    once a second AND by the native watchdog, which also stops an export whose rendering or encoding stalls and says so
 *    (`onStop`) — so heat and a stall stop it even while a draw or an encode never returns.
 *  - Nothing is kept by accident: the export folder is swept before it starts, and only then is the server's audio
 *    fetched into it (the audio port); any cancel, failure or refusal after the sweep deletes every file of it; the
 *    encoder keeps its file only when every frame put in came out; and the server re-checks the Replay's truth and currency before the commit (PRIV-02) — a refusal deletes everything (PRIV-03).
 *  - No duration cap, and no product entry: nothing in the app starts an export (CP2-B owns save and share), and
 *    production stays fail-closed until QAN-BL-PRIV-06 closes (§22.4).
 */
import type { LiveCallSignal } from '../original-audio';
import { EXPORT_FPS, replayExportSchedule, type ReplayCosmosScene, type ReplayExportFrame } from '../replay-cosmos';
import type { ReplayExportNative, ReplayExportStopReason } from './native';
import { noteDiag } from '../voice-call/__validation__/t11-diagnostics';

/** CP-β.3: one part of the server's audio in the export folder, and where it starts on the video's timeline (µs). */
export interface ReplayExportAudioPart {
  readonly path: string;
  readonly startUs: number;
}

/**
 * The video, as the feasibility proofs made it and the PO approved it (Q-3, 2026-11-29): 720 × 1280 at 30 fps, H.264
 * Main@4.0, VBR under an 8 Mb/s ceiling with a 10 s GOP, faststart, no duration cap. The ceiling bounds quality, it is
 * not a target.
 */
export const REPLAY_EXPORT_VIDEO = { width: 720, height: 1280, fps: EXPORT_FPS, bitrateCeiling: 8_000_000, iframeSec: 10 } as const;
/** PowerManager.THERMAL_STATUS_SEVERE: a running export stops here. */
export const REPLAY_EXPORT_STOP_THERMAL = 3;
/** The heat is read once a second of video (the native watchdog reads it on its own clock as well). */
export const REPLAY_EXPORT_THERMAL_EVERY = EXPORT_FPS;

export interface ReplayExportRenderer {
  /**
   * Draws `frame` (its plan at `frame.t`, the atmosphere at `frame.driftMs`) off the UI and JS threads: its RGBA pixels,
   * valid until the next draw resolves (a renderer may reuse one buffer; the engine submits them before the next draw).
   */
  draw(frame: ReplayExportFrame): Promise<Uint8Array>;
  dispose(): void;
}

export interface ReplayExportRequest {
  /** An opaque token naming the export's files (letters, digits, dashes). */
  readonly id: string;
  /** The scene the in-app Replay draws — its stages, its plan and its label faces (the calibrated ones, or none). */
  readonly scene: ReplayCosmosScene;
}

export interface ReplayExportPorts {
  readonly native: ReplayExportNative;
  readonly renderer: ReplayExportRenderer;
  readonly liveCall: LiveCallSignal;
  /**
   * Fetches the server's video-grade audio into `folder` (the export folder, just swept) and returns its parts in order,
   * each at its start (CP-β.3); none: the video has no audio. Called after the capability check and raced like everything
   * else: a stop never waits on it.
   */
  readonly audio: (folder: string) => Promise<readonly ReplayExportAudioPart[]>;
  /** The server's truth-and-currency re-check before the commit; false (or a failure): everything is deleted. */
  readonly revalidate: () => Promise<boolean>;
  /** Lets the app run between frames (the call signal, a cancel). */
  readonly yieldToApp: () => Promise<void>;
}

export type ReplayExportCancelCause = 'USER' | 'LIVE_CALL' | 'THERMAL';

export type ReplayExportOutcome =
  | { readonly kind: 'DONE'; readonly path: string; readonly frames: number; readonly reused: number; readonly bytes: number; readonly peakBytes: number; readonly encoder: string }
  | { readonly kind: 'REFUSED'; readonly reasons: readonly string[] }
  | { readonly kind: 'CANCELLED'; readonly cause: ReplayExportCancelCause }
  | { readonly kind: 'REVOKED' }
  // MAP-RECOVERY-01 FIX-1: `detail` keeps the audio's own bounded word (`REPLAY_EXPORT_AUDIO_<failure>`), for diagnosis.
  | { readonly kind: 'FAILED'; readonly reason: string; readonly detail?: string };

type Stopped = Extract<ReplayExportOutcome, { kind: 'CANCELLED' | 'FAILED' }>;

export interface ReplayExportRun {
  readonly done: Promise<ReplayExportOutcome>;
  cancel(): void;
}

const STOPPED = Symbol('stopped');
const AUDIO_FAILED = Symbol('audio failed');

export function startReplayVideoExport(request: ReplayExportRequest, ports: ReplayExportPorts): ReplayExportRun {
  const { native, renderer, liveCall } = ports;
  const v = REPLAY_EXPORT_VIDEO;
  let stop: Stopped | null = null;
  let wake: () => void = () => undefined;
  const stopped = new Promise<typeof STOPPED>((resolve) => { wake = () => resolve(STOPPED); });
  const end = (outcome: Stopped) => { if (stop === null) { stop = outcome; wake(); } };
  const halt = (cause: ReplayExportCancelCause) => end({ kind: 'CANCELLED', cause });
  const unsubscribe = liveCall.subscribe(() => { if (liveCall.isLive()) halt('LIVE_CALL'); });
  const onStop = (reason: ReplayExportStopReason) => (reason === 'THERMAL' ? halt('THERMAL') : end({ kind: 'FAILED', reason }));
  const watched = native.addListener('onStop', (event) => { noteDiag(`export onStop ${String(event.reason)}`); onStop(event.reason); });
  /** Whatever stops the export wins the race against a draw, a free slot or an encode that never returns. */
  const until = <T>(work: Promise<T>): Promise<T | typeof STOPPED> => Promise.race([work, stopped]);
  const stopNow = (): Stopped => stop ?? { kind: 'FAILED', reason: 'ENGINE' };

  /** Anything after the sweep may leave a file (the audio, the encode): every outcome but DONE deletes them all. */
  let touched = false;
  let committed = false;
  const run = async (): Promise<ReplayExportOutcome> => {
    if (liveCall.isLive()) return { kind: 'REFUSED', reasons: ['LIVE_CALL'] };
    native.sweep();
    const capability = native.capability(v.width, v.height, request.scene.timeline.durationMs);
    if (!capability.capable) return { kind: 'REFUSED', reasons: capability.reasons };
    try {
      touched = true;
      let audioDetail: string | null = null;
      const audioParts = await until(ports.audio(native.folder()).catch((error: unknown): typeof AUDIO_FAILED => {
        if (error instanceof Error && /^REPLAY_EXPORT_AUDIO_[A-Z_]+$/u.test(error.message)) audioDetail = error.message;
        return AUDIO_FAILED;
      }));
      if (audioParts === STOPPED || stop !== null) return stopNow();
      if (audioParts === AUDIO_FAILED) return audioDetail === null ? { kind: 'FAILED', reason: 'AUDIO' } : { kind: 'FAILED', reason: 'AUDIO', detail: audioDetail };
      const beginAt = Date.now();
      noteDiag(`export begin audioParts=${audioParts.length}`);
      const { encoder } = native.begin(request.id, v.width, v.height, v.fps, v.bitrateCeiling, v.iframeSec,
        audioParts.map((p) => p.path), audioParts.map((p) => p.startUs));
      let drawn = false;
      let frames = 0;
      let reused = 0;
      for (const frame of replayExportSchedule(request.scene, v.fps)) {
        if (frames % REPLAY_EXPORT_THERMAL_EVERY === 0 && native.thermal() >= REPLAY_EXPORT_STOP_THERMAL) halt('THERMAL');
        if (stop !== null) return stop;
        const ptsUs = Math.round((frame.index * 1e6) / v.fps);
        if (frame.reuse && drawn) {
          if (await until(native.ready()) === STOPPED) return stopNow();
          native.repeat(ptsUs);
          reused += 1;
        } else {
          const pixels = await until(renderer.draw(frame));
          if (pixels === STOPPED) return stopNow();
          if (await until(native.ready()) === STOPPED) return stopNow();
          native.frameRgba(pixels, ptsUs);
          drawn = true;
        }
        frames += 1;
        await ports.yieldToApp();
      }
      if (stop !== null) return stop;
      noteDiag(`export frames=${frames} reused=${reused} encoder=${String(encoder)} ms=${Date.now() - beginAt}`);
      const finishAt = Date.now();
      const finish = await until(native.finish());
      if (finish === STOPPED) { noteDiag(`export finish STOPPED ms=${Date.now() - finishAt}`); return stopNow(); }
      noteDiag(`export finish ms=${Date.now() - finishAt} ${JSON.stringify(finish).slice(0, 110)}`);
      if (!finish.ok || finish.framesOut !== frames) return { kind: 'FAILED', reason: finish.error ?? 'INCOMPLETE' };
      // Every part of the audio was muxed (CP-β.3), or the file is not the Replay's.
      if (finish.audioParts !== audioParts.length || (audioParts.length > 0 && finish.audioUnits === 0)) return { kind: 'FAILED', reason: 'AUDIO' };
      if (stop !== null) return stop;
      const current = await until(ports.revalidate().catch(() => false));
      noteDiag(`export revalidate=${String(current === STOPPED ? 'STOPPED' : current)}`);
      if (current === STOPPED || stop !== null) return stopNow();
      if (!current) return { kind: 'REVOKED' };
      const path = native.commit();
      committed = true;
      return { kind: 'DONE', path, frames, reused, bytes: finish.bytes, peakBytes: finish.peakBytes, encoder };
    } catch (error) {
      noteDiag(`export threw ${error instanceof Error ? error.message.slice(0, 120) : 'non-error'}`);
      try {
        noteDiag(`export report ${JSON.stringify(await native.finish()).slice(0, 150)}`);
      } catch (later) {
        noteDiag(`export report threw ${later instanceof Error ? later.message.slice(0, 100) : 'non-error'}`);
      }
      return stopNow();
    }
  };

  const done = run()
    .catch((): ReplayExportOutcome => ({ kind: 'FAILED', reason: 'ENGINE' }))
    .finally(() => {
      unsubscribe();
      watched.remove();
      if (touched && !committed) { try { native.discard(); } catch { /* the folder is swept again at the next start */ } }
      try { renderer.dispose(); } catch { /* nothing more to release */ }
    });
  return { done, cancel: () => halt('USER') };
}
