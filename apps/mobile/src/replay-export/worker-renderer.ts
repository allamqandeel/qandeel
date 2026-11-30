/**
 * S8B-07 CP2-A.2 CP-β.2 (D-1, the PO's Q-5 of 2026-11-29) — the export's renderer: the frame executor run on the
 * export's OWN worklet runtime (`createWorkletRuntime`, its own thread), never the UI runtime and never the JS thread.
 *
 *  - The JS thread plans each drawn frame (`replayFramePlan`: numbers, and the scene's prepared parts) and sends it as a
 *    wire frame; nothing is drawn, rasterised or read back there.
 *  - The worker records it with the executor as a picture and plays it on its own GPU surface (as the app's on-screen
 *    Canvas plays its recorded picture) at the video's 720 × 1280 (2 px/pt), flushes it, and
 *    reads it back as a raster image; the JS thread copies that into one reused buffer for the native encoder, whose
 *    own render thread uploads and encodes it.
 *  - The labels are the in-app Replay's: the same scene, so the same faces — K1V's calibrated faces when the scene has
 *    them, the live weights when it has none (the calibration fallback) — laid out once in the export's own paragraph
 *    cache, so no paragraph is ever shared with the app's thread.
 *  - The plates and the atlas are the app's images, drawn as they are (a texture of another context alone is copied).
 */
import { AlphaType, ColorType, Skia, type SkImage, type SkRect, type SkSurface } from '@shopify/react-native-skia';
import { createWorkletRuntime, runOnRuntimeAsync } from 'react-native-worklets';

import { createReplayParagraphCache, disposeReplayParagraphCache, replayFramePlan, type ReplayCosmosScene, type ReplayExportFrame, type ReplayFrameImages } from '../replay-cosmos';
import type { ReplayExportRenderer } from './export-engine';
import { createReplayExecutorStore, createReplayWireEncoder, drawReplayWireFrame, type ReplayExecutorStore, type ReplayWireFrame } from './frame-executor';

/** The video's world: 360 × 640 points at 2 pixels per point (720 × 1280). */
export const REPLAY_EXPORT_WORLD = { width: 360, height: 640, scale: 2 } as const;

/**
 * RN Skia 2.7.0's native `SkImage.readPixels(srcX, srcY, info, dest, bytesPerRow)` writes into `dest` and returns it
 * (cpp/api/JsiSkImage.h, Android and iOS alike); its TypeScript declaration omits the last two parameters.
 */
type SkImageInto = { readPixels(srcX: number, srcY: number, info: object, dest: Uint8Array, bytesPerRow: number): Uint8Array | null };

/** RN Skia 2.7.0's native SkImage exports isTextureBacked (cpp/api/JsiSkImage.h); its TypeScript declaration omits it. */
type SkImageTexture = { isTextureBacked(): boolean };

interface WorkerState { readonly surface: SkSurface; readonly store: ReplayExecutorStore; readonly bounds: SkRect }
const KEY = '__qandeelReplayExport';

function begin(images: ReplayFrameImages, width: number, height: number): void {
  'worklet';
  const surface = Skia.Surface.MakeOffscreen(width, height);
  if (surface === null) throw new Error('NO_GPU_SURFACE');
  // An image that is not a texture (the app's plates and atlas: encoded, decoded on use) is drawn as it is, as the app
  // draws it. Only a texture of another context is copied to raster, never drawn across contexts. (RN Skia's
  // makeNonTextureImage is makeRasterImage: a decoded COPY, which the GPU filtered up to 3 / 255 away from the app's
  // image on HONOR 2026-11-29.)
  const own = (image: ReplayFrameImages['deep']) => {
    if (!(image as unknown as SkImageTexture).isTextureBacked()) return image;
    const r = image.makeNonTextureImage(); if (r === null) throw new Error('NO_RASTER_IMAGE'); return r;
  };
  const mine = { deep: own(images.deep), gas: own(images.gas), veil: own(images.veil), atlas: own(images.atlas) };
  (globalThis as unknown as Record<string, WorkerState>)[KEY] = { surface, store: createReplayExecutorStore(mine), bounds: Skia.XYWHRect(0, 0, width, height) };
}

/**
 * Draws one frame and reads it back from the GPU ON THE WORKER, as a raster image. The image crosses to the JS thread by
 * reference (a host object, never copied); no typed array is made per frame on either runtime. (HONOR 2026-11-29: a
 * typed array per frame was never collected by either runtime's GC — 3.7 MB a frame, +2.7 GB over a 77 s export.)
 */
function drawOnWorker(frame: ReplayWireFrame, scale: number): SkImage {
  'worklet';
  const state = (globalThis as unknown as Record<string, WorkerState | undefined>)[KEY];
  if (state === undefined) throw new Error('NOT_BEGUN');
  // Recorded as a picture and played, as the app's on-screen <Canvas> draws (RN Skia's native recorder plays its
  // picture on the view): the export's pixels are then the app's exactly. (HONOR 2026-11-29: drawn straight onto the
  // surface, the plates' filtering differed from the app's picture by up to 3 / 255 on ~28 % of the pixels.)
  const recorder = Skia.PictureRecorder();
  drawReplayWireFrame(Skia, recorder.beginRecording(state.bounds), state.store, frame, scale);
  const picture = recorder.finishRecordingAsPicture();
  recorder.dispose();
  const canvas = state.surface.getCanvas();
  canvas.clear(Float32Array.of(0, 0, 0, 0));
  canvas.drawPicture(picture);
  picture.dispose();
  state.surface.flush();
  const snapshot = state.surface.makeImageSnapshot();
  const raster = snapshot.makeNonTextureImage();
  snapshot.dispose();
  if (raster === null) throw new Error('READBACK');
  return raster;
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
  // Its own thread. On Android (worklets 0.10.1) that thread is named `mqt_v_js`, like the app's JS thread, so the
  // device proof tells it apart by its tid (born with the export), beside the encoder's qrx-gl, qrx-codec and qrx-watch.
  const runtime = createWorkletRuntime({ name: 'qrx-render' });
  const cache = createReplayParagraphCache();
  const wires = createReplayWireEncoder();
  const ready = runOnRuntimeAsync(runtime, begin, images, pw, ph);
  // ONE buffer for the export's whole life: each frame's raster image is copied into it and disposed at once. The
  // pixels a draw resolves with are therefore valid until the next draw resolves (the engine hands them to the
  // encoder, which copies them, before it asks for another frame).
  const pixels = new Uint8Array(pw * ph * 4);
  const info = { width: pw, height: ph, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Premul };
  let disposed = false;
  return {
    draw(frame: ReplayExportFrame) {
      if (disposed) return Promise.reject(new Error('DISPOSED'));
      const wire = wires.wire(replayFramePlan(scene, images, frame.t, w.width, w.height, true, frame.driftMs, cache));
      return ready.then(() => runOnRuntimeAsync(runtime, drawOnWorker, wire, w.scale)).then((image) => {
        try {
          if ((image as SkImageInto).readPixels(0, 0, info, pixels, pw * 4) === null) throw new Error('READBACK');
          return pixels;
        } finally { image.dispose(); }
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      // The worker's queue is serial: its parts are released after any draw still on it, then the paragraphs here.
      ready.catch(() => undefined).then(() => runOnRuntimeAsync(runtime, end)).catch(() => undefined).finally(() => disposeReplayParagraphCache(cache));
    },
  };
}
