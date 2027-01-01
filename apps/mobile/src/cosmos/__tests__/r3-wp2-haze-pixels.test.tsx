/**
 * @jest-environment node
 */
// R3 WP2 — the diffuse light of a crowded region of a large live world, prepared once as one image (`skia/haze.ts`), looks like the
// discs it replaces: rasterised headlessly with CanvasKit both ways with the real atlas, at rest and closer.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';

import type { SkImage, SkSurface } from '@shopify/react-native-skia';

import type { Entity, SceneInput } from '../core/stage';
import { createTileStore, indexOfScene, tilesIn } from '../core/tiles';
import { RungDraws } from '../skia/parts';
import { disposePrepared, prepareStage } from '../skia/prepare';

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
  Group: typeof import('@shopify/react-native-skia').Group;
  Skia: typeof import('@shopify/react-native-skia').Skia;
}
const headless = jest.requireMock<Headless>('@shopify/react-native-skia');
const { Group } = headless;
const W = 400; const H = 400;
let atlas: SkImage;
jest.setTimeout(300_000);
beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  (globalThis as { TextDecoder?: unknown }).TextDecoder = TextDecoder;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const init = require('canvaskit-wasm/bin/full/canvaskit') as (options: object) => Promise<unknown>;
  (globalThis as { CanvasKit?: unknown }).CanvasKit = await init({});
  // The browser's offscreen surface needs a browser; the software one stands in for it.
  (headless.Skia.Surface as { MakeOffscreen: unknown }).MakeOffscreen = (width: number, height: number) => headless.Skia.Surface.Make(width, height);
  atlas = headless.Skia.Image.MakeImageFromEncoded(headless.Skia.Data.fromBytes(new Uint8Array(readFileSync(join(__dirname, '..', 'assets', 'light-atlas.png')))))!;
});

const world: SceneInput = {
  world: 'PERSONAL', rungs: 5, ties: [], focusId: null, rtl: false,
  entities: Array.from({ length: 60 }, (_, i): Entity => { const a = i * 2.39996; const d = 620 * Math.sqrt((i + 0.5) / 60); return { id: `t${i}`, kind: 'THREAD', x: Math.cos(a) * d, y: Math.sin(a) * d, dye: (i % 8) as Entity['dye'], label: null, fromRung: 0 }; }),
};
async function drawn(hazy: boolean, scale: number, opacity: number): Promise<Uint8Array> {
  const index = indexOfScene(world); const store = createTileStore();
  const tiles = tilesIn(index, 0, { minX: -9e3, minY: -9e3, maxX: 9e3, maxY: 9e3 }).map((key) => store.make(index, key));
  const prepared = prepareStage({ digest: '', world: 'PERSONAL', bounds: null, horizon: null, layers: [{ rung: 0, sprites: [], lines: [], labels: [], hits: [], tiles }] } as unknown as Parameters<typeof prepareStage>[0], [], null, hazy ? atlas : null);
  const rung = prepared.rungs[0];
  expect(rung.parts!.some((part) => part.haze !== undefined)).toBe(hazy);
  const image = await headless.drawOffscreen(headless.Skia.Surface.Make(W, H)!, (
    <Group matrix={[scale, 0, W / 2, 0, scale, H / 2, 0, 0, 1]}><RungDraws layer={rung} atlas={atlas} mode="FULL" opacity={opacity} hair={1} /></Group>
  ));
  const pixels = image.readPixels(0, 0, { width: W, height: H, colorType: 4, alphaType: 2 }) as Uint8Array;
  disposePrepared(prepared);
  return pixels;
}

it.each([[1, 1], [2.5, 1], [1, 0.3], [0.6, 0.3]])('the prepared light at scale %s, opacity %s, is the light of the discs', async (scale, opacity) => {
  const discs = await drawn(false, scale, opacity); const haze = await drawn(true, scale, opacity);
  let sum = 0; let off = 0;
  for (let i = 0; i < discs.length; i += 1) { if (i % 4 === 3) continue; const d = Math.abs(discs[i] - haze[i]); sum += discs[i]; off += d; }
  expect(sum / (W * H * 3)).toBeGreaterThan(5);
  expect(off / sum).toBeLessThan(0.05);
});
