/**
 * S8B-07 CP2-A.2 CP-β.2 — the Replay video export engine (record §22.10): it walks the exported video's schedule
 * (`replayExportSchedule`), has each drawn frame rendered, resubmits the previous texture for an unchanged one (B′0),
 * and hands every frame to the phone's hardware encoder (`./native`). It decides nothing about what a frame shows.
 *
 *  - Live Voice comes first, absolutely (D-5): no export starts while a call is live, and a call that begins stops the
 *    export at the next frame boundary — everything of the export is deleted, the saved Replay is untouched, and the
 *    call is never waited on.
 *  - The phone is protected (D-7): an export starts only when the phone is capable, and stops at SEVERE heat.
 *  - Nothing is kept by accident: the export folder is swept before it starts; any cancel, failure or refusal deletes
 *    every file of it; the encoder keeps its file only when every frame put in came out; and the server re-checks the
 *    Replay's truth and currency before the commit (PRIV-02) — a refusal deletes everything (PRIV-03).
 *  - No duration cap, and no product entry: nothing in the app starts an export (CP2-B owns save and share), and
 *    production stays fail-closed until QAN-BL-PRIV-06 closes (§22.4).
 *
 * The renderer is a port: D-1 requires the export's frames to be drawn from the same frame facts OFF the UI and JS
 * threads, with raw-render parity against the app's element tree; that renderer and its device proof are CP-β's open
 * item, not this engine's.
 */
import type { LiveCallSignal } from '../original-audio';
import { EXPORT_FPS, replayExportSchedule, type ReplayCosmosScene, type ReplayExportFrame } from '../replay-cosmos';
import type { ReplayExportNative } from './native';

/**
 * The video, as the feasibility proofs made it (§22.2, V-B): 720 × 1280 at 30 fps, H.264 Main@4.0 (WP0 §5 KEEP), VBR
 * under an 8 Mb/s ceiling with a 10 s GOP. The ceiling bounds quality, it is not a target (§22.3: PROPOSED, the PO's).
 */
export const REPLAY_EXPORT_VIDEO = { width: 720, height: 1280, fps: EXPORT_FPS, bitrateCeiling: 8_000_000, iframeSec: 10 } as const;
/** PowerManager.THERMAL_STATUS_SEVERE: a running export stops here. */
export const REPLAY_EXPORT_STOP_THERMAL = 3;
/** The heat is read once a second of video. */
export const REPLAY_EXPORT_THERMAL_EVERY = EXPORT_FPS;

export interface ReplayExportRenderer {
  /** Draws `frame` (its facts at `frame.t`, the atmosphere at `frame.driftMs`) and returns the GPU texture to encode. */
  draw(frame: ReplayExportFrame): number;
  dispose(): void;
}

export interface ReplayExportRequest {
  /** An opaque token naming the export's files (letters, digits, dashes). */
  readonly id: string;
  readonly scene: ReplayCosmosScene;
  /** The server's video-grade audio, already written into the export folder (`native.folder()`); null: no audio. */
  readonly audioPath: string | null;
}

export interface ReplayExportPorts {
  readonly native: ReplayExportNative;
  readonly renderer: ReplayExportRenderer;
  readonly liveCall: LiveCallSignal;
  /** The server's truth-and-currency re-check before the commit; false (or a failure): everything is deleted. */
  readonly revalidate: () => Promise<boolean>;
  /** Lets the app run between frames (the call signal, a cancel). */
  readonly yieldToApp: () => Promise<void>;
}

export type ReplayExportCancelCause = 'USER' | 'LIVE_CALL' | 'THERMAL';

export type ReplayExportOutcome =
  | { readonly kind: 'DONE'; readonly path: string; readonly frames: number; readonly reused: number; readonly bytes: number; readonly encoder: string }
  | { readonly kind: 'REFUSED'; readonly reasons: readonly string[] }
  | { readonly kind: 'CANCELLED'; readonly cause: ReplayExportCancelCause }
  | { readonly kind: 'REVOKED' }
  | { readonly kind: 'FAILED'; readonly reason: string };

export interface ReplayExportRun {
  readonly done: Promise<ReplayExportOutcome>;
  cancel(): void;
}

export function startReplayVideoExport(request: ReplayExportRequest, ports: ReplayExportPorts): ReplayExportRun {
  const { native, renderer, liveCall } = ports;
  const v = REPLAY_EXPORT_VIDEO;
  let stop: ReplayExportCancelCause | null = null;
  const halt = (cause: ReplayExportCancelCause) => { if (stop === null) stop = cause; };
  const unsubscribe = liveCall.subscribe(() => { if (liveCall.isLive()) halt('LIVE_CALL'); });
  const cancelled = (): ReplayExportOutcome | null => (stop === null ? null : { kind: 'CANCELLED', cause: stop });

  let begun = false;
  let committed = false;
  const run = async (): Promise<ReplayExportOutcome> => {
    if (liveCall.isLive()) return { kind: 'REFUSED', reasons: ['LIVE_CALL'] };
    native.sweep();
    const capability = native.capability(v.width, v.height, request.scene.timeline.durationMs);
    if (!capability.capable) return { kind: 'REFUSED', reasons: capability.reasons };
    try {
      const { encoder } = native.begin(request.id, v.width, v.height, v.fps, v.bitrateCeiling, v.iframeSec, request.audioPath);
      begun = true;
      let texture: number | null = null;
      let frames = 0;
      let reused = 0;
      for (const frame of replayExportSchedule(request.scene, v.fps)) {
        if (frames % REPLAY_EXPORT_THERMAL_EVERY === 0 && native.thermal() >= REPLAY_EXPORT_STOP_THERMAL) halt('THERMAL');
        const early = cancelled();
        if (early !== null) return early;
        if (frame.reuse && texture !== null) reused += 1;
        else texture = renderer.draw(frame);
        native.frame(texture, Math.round((frame.index * 1e6) / v.fps));
        frames += 1;
        await ports.yieldToApp();
      }
      const afterFrames = cancelled();
      if (afterFrames !== null) return afterFrames;
      const finish = native.finish();
      if (!finish.ok || finish.framesOut !== frames) return { kind: 'FAILED', reason: finish.error ?? 'INCOMPLETE' };
      const afterFinish = cancelled();
      if (afterFinish !== null) return afterFinish;
      const current = await ports.revalidate().catch(() => false);
      const afterCheck = cancelled();
      if (afterCheck !== null) return afterCheck;
      if (!current) return { kind: 'REVOKED' };
      const path = native.commit();
      committed = true;
      return { kind: 'DONE', path, frames, reused, bytes: finish.bytes, encoder };
    } catch {
      return { kind: 'FAILED', reason: 'ENGINE' };
    }
  };

  const done = run()
    .catch((): ReplayExportOutcome => ({ kind: 'FAILED', reason: 'ENGINE' }))
    .finally(() => {
      unsubscribe();
      if (begun && !committed) { try { native.discard(); } catch { /* the folder is swept again at the next start */ } }
      try { renderer.dispose(); } catch { /* nothing more to release */ }
    });
  return { done, cancel: () => halt('USER') };
}
