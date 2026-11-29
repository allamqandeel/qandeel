/**
 * S8B-07 CP2-A.2 CP-β.2 (D-1, the PO's Q-5 of 2026-11-29) — the export's renderer: the frame executor run on the
 * export's OWN worklet runtime (`createWorkletRuntime`, its own thread), never the UI runtime and never the JS thread.
 *
 *  - The JS thread plans each drawn frame (`replayFramePlan`: numbers, and the scene's prepared parts) and sends it as a
 *    wire frame; nothing is drawn, rasterised or read back there.
 *  - The worker draws it with the executor on its own GPU surface at the video's 720 × 1280 (2 px/pt), flushes it, and
 *    reads its RGBA pixels back; the native encoder's own render thread uploads and encodes them.
 *  - The labels are the in-app Replay's: the same scene, so the same faces — K1V's calibrated faces when the scene has
 *    them, the live weights when it has none (the calibration fallback) — laid out once in the export's own paragraph
 *    cache, so no paragraph is ever shared with the app's thread.
 *  - The plates and the atlas are the app's images, made raster (never another context's texture) on the worker.
 */
import { AlphaType, ColorType, Skia, type SkSurface } from '@shopify/react-native-skia';
import { createWorkletRuntime, runOnRuntimeAsync } from 'react-native-worklets';

import { createReplayParagraphCache, disposeReplayParagraphCache, replayFramePlan, type ReplayCosmosScene, type ReplayExportFrame, type ReplayFrameImages } from '../replay-cosmos';
import type { ReplayExportRenderer } from './export-engine';
import { createReplayExecutorStore, createReplayWireEncoder, drawReplayWireFrame, type ReplayExecutorStore, type ReplayWireFrame } from './frame-executor';

/** The video's world: 360 × 640 points at 2 pixels per point (720 × 1280). */
export const REPLAY_EXPORT_WORLD = { width: 360, height: 640, scale: 2 } as const;

interface WorkerState { readonly surface: SkSurface; readonly store: ReplayExecutorStore }
const KEY = '__qandeelReplayExport';

function begin(images: ReplayFrameImages, width: number, height: number): void {
  'worklet';
  const surface = Skia.Surface.MakeOffscreen(width, height);
  if (surface === null) throw new Error('NO_GPU_SURFACE');
  // A raster image is itself; a texture of another context is copied to raster, never drawn across contexts.
  const raster = (image: ReplayFrameImages['deep']) => { const r = image.makeNonTextureImage(); if (r === null) throw new Error('NO_RASTER_IMAGE'); return r; };
  const own = { deep: raster(images.deep), gas: raster(images.gas), veil: raster(images.veil), atlas: raster(images.atlas) };
  (globalThis as unknown as Record<string, WorkerState>)[KEY] = { surface, store: createReplayExecutorStore(own) };
}

function drawOnWorker(frame: ReplayWireFrame, scale: number, width: number, height: number): Uint8Array {
  'worklet';
  const state = (globalThis as unknown as Record<string, WorkerState | undefined>)[KEY];
  if (state === undefined) throw new Error('NOT_BEGUN');
  const canvas = state.surface.getCanvas();
  drawReplayWireFrame(Skia, canvas, state.store, frame, scale);
  state.surface.flush();
  const pixels = canvas.readPixels(0, 0, { width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Premul });
  if (pixels === null) throw new Error('READBACK');
  return pixels as Uint8Array;
}

function end(): void {
  'worklet';
  const g = globalThis as unknown as Record<string, WorkerState | undefined>;
  const state = g[KEY];
  g[KEY] = undefined;
  if (state === undefined) return;
  for (const draws of state.store.lens.values()) for (const d of draws) d.paint.dispose();
  // The images may be the app's own (a raster image is itself): they are never disposed here.
  state.surface.dispose();
}

/** A renderer for one export of `scene`, drawn with the app's own `images`. */
export function createReplayWorkerRenderer(scene: ReplayCosmosScene, images: ReplayFrameImages): ReplayExportRenderer {
  const w = REPLAY_EXPORT_WORLD;
  const pw = w.width * w.scale; const ph = w.height * w.scale;
  // Its thread is `qrx-render_queue`. Linux keeps a thread name's first 15 characters, so the export's threads are told
  // apart there (qrx-render_queu, and the encoder's qrx-gl, qrx-codec, qrx-watch): the device proof reads them.
  const runtime = createWorkletRuntime({ name: 'qrx-render' });
  const cache = createReplayParagraphCache();
  const wires = createReplayWireEncoder();
  const ready = runOnRuntimeAsync(runtime, begin, images, pw, ph);
  let disposed = false;
  return {
    draw(frame: ReplayExportFrame) {
      if (disposed) return Promise.reject(new Error('DISPOSED'));
      const wire = wires.wire(replayFramePlan(scene, images, frame.t, w.width, w.height, true, frame.driftMs, cache));
      return ready.then(() => runOnRuntimeAsync(runtime, drawOnWorker, wire, w.scale, pw, ph));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      // The worker's queue is serial: its parts are released after any draw still on it, then the paragraphs here.
      ready.catch(() => undefined).then(() => runOnRuntimeAsync(runtime, end)).catch(() => undefined).finally(() => disposeReplayParagraphCache(cache));
    },
  };
}
