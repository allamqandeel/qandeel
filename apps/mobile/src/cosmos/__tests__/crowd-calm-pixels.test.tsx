/**
 * @jest-environment node
 */
// RECOVERY-01 Task 11 (Product Owner, 2026-12-14: the world's visual calm, "scalable, not a fix for today's data") — the
// Personal world, rasterised headlessly with CanvasKit exactly as the app draws it (plates, rung sprites, veil, lens), at
// 4, 10, 22, 50, 100 and 500 SYNTHETIC topics in three kinds of overlap: packed (one disk however many), even (the disk
// grows with the count) and clustered (three tight knots). For every case:
//  - the sky never washes out: little of the cluster is hueless bright (the defect: 20 % at 22 packed, 91 % at 500);
//  - it never darkens: its mean light is never below the 4-topic world's of the same layout;
//  - it keeps its colour: lit pixels keep a strong hue on average (the defect: 4 - 27 at 22 - 500 crowded topics).
// Measured on the code before the calm (the same frames, Task 11 record): washed 20 % (22 packed), 61 % (100), 91 % (500),
// 63 % (500 clustered); mean chroma 27 (22 clustered), 20 (100 packed), 4 (500 packed). After: washed at most 3.8 %, chroma
// at least 33, light never below the 4-topic world's.
// Set QANDEEL_T11_METRICS=<file> to write the measured table.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';

import type { SkImage, SkSurface } from '@shopify/react-native-skia';

import { layerOpacities, depthOf, matrixOf, type NasijCamera, type NasijView } from '../core/camera';
import { compileStage, type Dye, type Entity, type Stage } from '../core/stage';
import { Lens, PlateFill, RungDraws } from '../skia/parts';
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
const ASSETS = join(__dirname, '..', 'assets');
let images: { deep: SkImage; gas: SkImage; veil: SkImage; atlas: SkImage };
const load = (name: string): SkImage => {
  const { Skia } = headless.getSkiaExports();
  const image = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(new Uint8Array(readFileSync(join(ASSETS, name)))));
  if (image === null) throw new Error(`could not decode ${name}`);
  return image;
};
jest.setTimeout(900_000);
beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  (globalThis as { TextDecoder?: unknown }).TextDecoder = TextDecoder;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const init = require('canvaskit-wasm/bin/full/canvaskit') as (options: object) => Promise<unknown>;
  (globalThis as { CanvasKit?: unknown }).CanvasKit = await init({});
  images = { deep: load('personal-deep.jpg'), gas: load('personal-gas.jpg'), veil: load('personal-veil.jpg'), atlas: load('light-atlas.png') };
});


type Layout = 'packed' | 'even' | 'clustered';
/** `n` synthetic topics laid out by `layout`, and the radius (world points) the cluster occupies. */
function topics(n: number, layout: Layout): { entities: Entity[]; r: number } {
  const golden = (i: number, m: number, r: number, cx = 0, cy = 0) => { const a = i * 2.39996; const d = r * Math.sqrt((i + 0.5) / m); return [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; };
  let r = 150; const pos: number[][] = [];
  if (layout === 'packed') for (let i = 0; i < n; i += 1) pos.push(golden(i, n, 150));
  if (layout === 'even') { r = 150 * Math.sqrt(n / 22); for (let i = 0; i < n; i += 1) pos.push(golden(i, n, r)); }
  if (layout === 'clustered') { r = 170; const c = [[-90, -60], [80, -40], [0, 100]]; for (let i = 0; i < n; i += 1) { const k = i % 3; pos.push(golden(Math.floor(i / 3), Math.ceil(n / 3), 40, c[k]![0], c[k]![1])); } }
  return { r, entities: pos.map(([x, y], i) => ({ id: `THREAD:synthetic-${i}`, kind: 'THREAD' as const, x: x!, y: y!, dye: (i % 8) as Dye, label: `Synthetic topic ${i + 1}`, fromRung: 0 })) };
}

async function frame(stage: Stage, camera: NasijCamera): Promise<Uint8Array> {
  const view: NasijView = { width: W, height: H, focusX: W / 2, focusY: H / 2 };
  const prepared = prepareStage(stage);
  const alphas = layerOpacities(depthOf(camera.scale), stage.layers.length);
  const m = matrixOf(camera, view);
  const motions = plateMotions(stage.layers.length);
  const at = (motion: PlateMotion, image: SkImage) => {
    const o = plateOffsetOf(camera.cx, camera.cy, Math.log(camera.scale), view.focusX, view.focusY, 0, motion.zExp, motion.pan, motion.driftX, motion.driftY, image.width());
    return [{ translateX: o.x }, { translateY: o.y }, { scale: o.k }];
  };
  const surface = headless.makeOffscreenSurface(W, H);
  const snapshot = await headless.drawOffscreen(surface, (
    <Group>
      <PlateFill image={images.deep} transform={at(motions.deep, images.deep)} additive={false} alpha={1} />
      <PlateFill image={images.gas} transform={at(motions.gas, images.gas)} additive alpha={0.9} />
      <Group matrix={[m[0], 0, m[4], 0, m[3], m[5], 0, 0, 1]}>
        {prepared.rungs.map((layer) => <RungDraws key={layer.rung} layer={layer} atlas={images.atlas} mode="FULL" opacity={alphas[layer.rung]} hair={1 / camera.scale} />)}
      </Group>
      <PlateFill image={images.veil} transform={at(motions.veil, images.veil)} additive alpha={1} />
      <Lens width={W} height={H} />
    </Group>
  ));
  const pixels = snapshot.readPixels(0, 0, { width: W, height: H, colorType: 4, alphaType: 3 }) as Uint8Array;
  disposePrepared(prepared);
  return pixels;
}
/** Inside radius r of the glass centre: near-white %, washed (hueless bright) %, mean luma, lit % (luma > 60), mean chroma of lit pixels. */
function stats(p: Uint8Array, r: number) {
  let n = 0; let white = 0; let washed = 0; let luma = 0; let lit = 0; let chroma = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    if (Math.hypot(x - W / 2, y - H / 2) > r) continue;
    const i = (y * W + x) * 4; const c = [p[i], p[i + 1], p[i + 2]]; const lo = Math.min(...c); const hi = Math.max(...c);
    const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    n += 1; luma += l; if (lo >= 235) white += 1; if (hi - lo < 40 && l > 200) washed += 1; if (l > 60) { lit += 1; chroma += hi - lo; }
  }
  return { white: +(100 * white / n).toFixed(1), washed: +(100 * washed / n).toFixed(1), luma: +(luma / n).toFixed(1), lit: +(100 * lit / n).toFixed(1), chroma: lit === 0 ? 0 : +(chroma / lit).toFixed(1) };
}

const COUNTS = [4, 10, 22, 50, 100, 500];
it('at 4 - 500 topics, packed, even or clustered, the Personal world neither washes out nor darkens, and keeps its colour', async () => {
  const rows: { layout: Layout; n: number; white: number; washed: number; luma: number; lit: number; chroma: number }[] = [];
  for (const layout of ['packed', 'even', 'clustered'] as Layout[]) {
    for (const n of COUNTS) {
      const { entities, r } = topics(n, layout);
      const scale = Math.min(1, 165 / (r + 120));
      const stage = compileStage({ world: 'PERSONAL', rungs: 5, entities, focusId: null, rtl: false });
      rows.push({ layout, n, ...stats(await frame(stage, { cx: 0, cy: 0, scale }), Math.min(W / 2, (r + 40) * scale + 30)) });
    }
  }
  const out = process.env.QANDEEL_T11_METRICS; if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
  for (const row of rows) {
    const base = rows.find((b) => b.layout === row.layout && b.n === 4)!;
    expect({ ...row, washedOk: row.washed <= 5 }).toEqual(expect.objectContaining({ washedOk: true }));
    expect({ ...row, darkOk: row.luma >= base.luma * 0.95 }).toEqual(expect.objectContaining({ darkOk: true }));
    expect({ ...row, hueOk: row.chroma >= 30 }).toEqual(expect.objectContaining({ hueOk: true }));
  }
});
