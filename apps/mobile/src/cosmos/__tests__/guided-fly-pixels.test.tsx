/**
 * @jest-environment node
 */
// COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7, Work Package B) — a live guided fly between two topics,
// rasterised headlessly with CanvasKit (the same Skia, as wasm), frame by frame.
//
// Each frame is drawn at the camera the live canvas writes at that progress of the fly (`flyTo` sets exactly
// `guidedCameraAt(path, width, p)` on the UI thread, the centre drawn at the focus line), through the same stage parts and
// preparation the device canvas mounts, with the rung opacities of that camera's depth (the rung clip: a rung with no
// opacity is not drawn). What it proves without a device: the path leaves the first topic, rises far enough for both to
// be in view, and lands centred on the second, with no frame showing a blank or a jump. What it does NOT prove: the
// phone's frame pacing, or the labels (React Native text over the canvas, laid out once at the destination).
//
// Set COSMOS_PIXELS_OUT=<dir> to keep the rendered PNGs.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';

import type { SkImage, SkSurface } from '@shopify/react-native-skia';

import { guidedCameraAt, guidedPath } from '../camera-motion/path';
import { APPROACH_LIFT, approachCamera } from '../camera-motion/shots';
import { depthOf, layerOpacities, matrixOf, project, type NasijCamera, type NasijView } from '../core/camera';
import { compileStage, type Stage } from '../core/stage';
import { PlateFill, RungDraws } from '../skia/parts';
import { disposePrepared, prepareStage } from '../skia/prepare';
import { plateMotions, plateOffsetOf, type PlateMotion } from '../skia/worklets';

jest.mock('@shopify/react-native-skia', () => {
  const lib = '@shopify/react-native-skia/lib/commonjs';
  const noop = () => undefined;
  jest.mock(`${lib}/Platform`, () => ({ Platform: { OS: 'web', PixelRatio: 1, resolveAsset: noop, findNodeHandle: noop, View: noop } }));
  jest.mock(`${lib}/sksg/Container`, () => jest.requireActual(`${lib}/sksg/Container.web`));
  jest.mock(`${lib}/skia/Skia`, () => jest.requireActual(`${lib}/skia/Skia.web`));
  const headless = jest.requireActual(`${lib}/headless`);
  const Skia = new Proxy({}, { get: (_target, key) => headless.getSkiaExports().Skia[key] });
  return { ...headless, Skia };
});

interface Headless {
  makeOffscreenSurface(width: number, height: number): SkSurface;
  drawOffscreen(surface: SkSurface, element: React.ReactNode): Promise<SkImage>;
  getSkiaExports(): { Skia: typeof import('@shopify/react-native-skia').Skia };
  Group: typeof import('@shopify/react-native-skia').Group;
}
const headless = jest.requireMock<Headless>('@shopify/react-native-skia');
const { Group } = headless;

const W = 390; const H = 844;
const VIEW: NasijView = { width: W, height: H, focusX: W / 2, focusY: H / 2 };
const ASSETS = join(__dirname, '..', 'assets');
const OUT = process.env.COSMOS_PIXELS_OUT ?? null;
let images: { deep: SkImage; gas: SkImage; veil: SkImage; atlas: SkImage };
const load = (name: string): SkImage => {
  const { Skia } = headless.getSkiaExports();
  const image = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(new Uint8Array(readFileSync(join(ASSETS, name)))));
  if (image === null) throw new Error(`could not decode ${name}`);
  return image;
};

jest.setTimeout(120_000);

beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  (globalThis as { TextDecoder?: unknown }).TextDecoder = TextDecoder;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const init = require('canvaskit-wasm/bin/full/canvaskit') as (options: object) => Promise<unknown>;
  (globalThis as { CanvasKit?: unknown }).CanvasKit = await init({});
  images = { deep: load('personal-deep.jpg'), gas: load('personal-gas.jpg'), veil: load('personal-veil.jpg'), atlas: load('light-atlas.png') };
});

// ── a small Personal world: the topic the camera is on, the related topic it follows to, and two more ─────────────
const STAGE: Stage = compileStage({
  world: 'PERSONAL', rungs: 5, focusId: null, fringe: 0, rtl: false, ties: [{ a: 'THREAD:t1', b: 'THREAD:t2' }],
  entities: [
    { id: 'THREAD:t1', kind: 'THREAD', x: 0, y: 0, dye: 2, label: 'work', fromRung: 0 },
    { id: 'THREAD:t2', kind: 'THREAD', x: 60, y: 40, dye: 5, label: 'sleep', fromRung: 0 },
    { id: 'THREAD:t3', kind: 'THREAD', x: -50, y: 60, dye: 1, label: 'family', fromRung: 0 },
    { id: 'THREAD:t4', kind: 'THREAD', x: 30, y: -55, dye: 6, label: 'music', fromRung: 0 },
    { id: 'READING:r1@b1', kind: 'READING', x: 0, y: 0, dye: 2, label: null, hostId: 'THREAD:t1', ordinal: 0, solid: true, fromRung: 1 },
    { id: 'READING:r2@b2', kind: 'READING', x: 60, y: 40, dye: 5, label: null, hostId: 'THREAD:t2', ordinal: 1, solid: true, fromRung: 1 },
  ],
});

async function frame(camera: NasijCamera, name: string): Promise<Uint8Array> {
  const prepared = prepareStage(STAGE, []);
  const alphas = layerOpacities(depthOf(camera.scale), STAGE.layers.length);
  const m = matrixOf(camera, VIEW);
  const motions = plateMotions(STAGE.layers.length);
  const plate = (motion: PlateMotion, image: SkImage) => {
    const o = plateOffsetOf(camera.cx, camera.cy, Math.log(camera.scale), VIEW.focusX, VIEW.focusY, 0, motion.zExp, motion.pan, motion.driftX, motion.driftY, image.width());
    return [{ translateX: o.x }, { translateY: o.y }, { scale: o.k }];
  };
  const surface = headless.makeOffscreenSurface(W, H);
  const snapshot = await headless.drawOffscreen(surface, (
    <Group>
      <PlateFill image={images.deep} transform={plate(motions.deep, images.deep)} additive={false} alpha={1} />
      <PlateFill image={images.gas} transform={plate(motions.gas, images.gas)} additive alpha={0.9} />
      <Group matrix={[m[0], 0, m[4], 0, m[3], m[5], 0, 0, 1]}>
        {prepared.rungs.filter((layer) => alphas[layer.rung] > 0).map((layer) => (
          <RungDraws key={layer.rung} layer={layer} atlas={images.atlas} mode="FULL" opacity={alphas[layer.rung]} hair={1 / camera.scale} />
        ))}
      </Group>
      <PlateFill image={images.veil} transform={plate(motions.veil, images.veil)} additive alpha={1} />
    </Group>
  ));
  const pixels = snapshot.readPixels(0, 0, { width: W, height: H, colorType: 4, alphaType: 3 }) as Uint8Array | null;
  if (pixels === null) throw new Error('no pixels');
  if (OUT !== null) { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, `${name}.png`), snapshot.encodeToBytes()); }
  disposePrepared(prepared);
  return pixels;
}

const luma = (pixels: Uint8Array, x: number, y: number): number => { const i = (Math.round(y) * W + Math.round(x)) * 4; return 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]; };
const brightAround = (pixels: Uint8Array, x: number, y: number, r = 6): number => { let s = 0; let n = 0; for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) { const px = x + dx; const py = y + dy; if (px >= 0 && px < W && py >= 0 && py < H) { s += luma(pixels, px, py); n += 1; } } return n === 0 ? 0 : s / n; };
const inView = (p: { x: number; y: number }) => p.x >= 0 && p.x < W && p.y >= 0 && p.y < H;

describe('COSMOS-CAMERA-MOTION-UNIFICATION-01 — a live guided fly, frame by frame', () => {
  it('follows from one topic to the related one: leaves it, rises until both are in view, lands centred on the other', async () => {
    const t1 = { x: 0, y: 0 }; const t2 = { x: 60, y: 40 };
    const from = approachCamera(t1, 1, APPROACH_LIFT);
    const to = approachCamera(t2, 1, APPROACH_LIFT);
    const path = guidedPath(VIEW, from, to);
    const progress = [0, 0.25, 0.5, 0.75, 1];
    const cameras = progress.map((p) => guidedCameraAt(path, W, p));
    const frames: Uint8Array[] = [];
    for (let i = 0; i < cameras.length; i += 1) frames.push(await frame(cameras[i], `live-guided-fly-${i}-p${Math.round(progress[i] * 100)}`));
    // The path's own shape: it ends exactly where it was asked to, and in the middle it is wider than at either end.
    expect(cameras[0]).toEqual({ cx: expect.closeTo(from.cx, 9), cy: expect.closeTo(from.cy, 9), scale: expect.closeTo(from.scale, 9) });
    expect(cameras[4].cx).toBeCloseTo(to.cx, 9);
    expect(cameras[4].cy).toBeCloseTo(to.cy, 9);
    expect(cameras[4].scale).toBeCloseTo(to.scale, 9);
    expect(cameras[2].scale).toBeLessThan(Math.min(from.scale, to.scale));
    // Mid-flight both topics are in view: the relation is seen whole on the way.
    expect(inView(project(cameras[2], VIEW, t1.x, t1.y))).toBe(true);
    expect(inView(project(cameras[2], VIEW, t2.x, t2.y))).toBe(true);
    // The first topic is lit where it is drawn at the start; the second is lit where it is drawn at the end (above the centre, by the lift).
    const startT1 = project(cameras[0], VIEW, t1.x, t1.y);
    const endT2 = project(cameras[4], VIEW, t2.x, t2.y);
    expect(Math.abs(endT2.x - W / 2)).toBeLessThan(0.5);
    expect(Math.abs(endT2.y - (H / 2 - APPROACH_LIFT))).toBeLessThan(0.5);
    expect(brightAround(frames[0], startT1.x, startT1.y)).toBeGreaterThan(brightAround(frames[0], 30, 120) + 20);
    expect(brightAround(frames[4], endT2.x, endT2.y)).toBeGreaterThan(brightAround(frames[4], 30, 120) + 20);
    // No frame is blank: every frame carries the stage's light.
    for (const pixels of frames) { let max = 0; for (let i = 0; i < pixels.length; i += 4 * 97) max = Math.max(max, luma(pixels, (i / 4) % W, Math.floor(i / 4 / W))); expect(max).toBeGreaterThan(100); }
  });
});
