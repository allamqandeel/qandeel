/**
 * @jest-environment node
 */
// R3 WP2 — the relation lines of a large live world, drawn as one mesh (`skia/strands.ts`), look like the strokes they replace:
// rasterised headlessly with CanvasKit both ways, at the resting scale, closer and at three pixels to the point.
import { TextDecoder } from 'node:util';

import type { SkImage, SkSurface } from '@shopify/react-native-skia';

import type { Entity, SceneInput, Tie } from '../core/stage';
import { createTileStore, indexOfScene } from '../core/tiles';
import { RungDraws } from '../skia/parts';
import { disposePrepared, prepareStage } from '../skia/prepare';
import { ribbonsOf, STRAND_LIGHTS, strandLightOf } from '../skia/strands';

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
}
const headless = jest.requireMock<Headless>('@shopify/react-native-skia');
const { Group } = headless;
const W = 400; const H = 400;
jest.setTimeout(300_000);
beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  (globalThis as { TextDecoder?: unknown }).TextDecoder = TextDecoder;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const init = require('canvaskit-wasm/bin/full/canvaskit') as (options: object) => Promise<unknown>;
  (globalThis as { CanvasKit?: unknown }).CanvasKit = await init({});
});

const ALL = { minX: -9e3, minY: -9e3, maxX: 9e3, maxY: 9e3 };
/** `n` relations among scattered topics; the first topic is chosen, so its own shine. */
function world(n: number): SceneInput {
  const entities: Entity[] = Array.from({ length: n }, (_, i) => { const a = i * 2.39996; const d = 190 * Math.sqrt((i + 0.5) / n); return { id: `t${i}`, kind: 'THREAD', x: Math.cos(a) * d, y: Math.sin(a) * d, dye: (i % 8) as Entity['dye'], label: '', fromRung: 0 }; });
  const ties: Tie[] = entities.map((e, i) => ({ a: e.id, b: `t${(i * 7 + 3) % n}` })).filter((t) => t.a !== t.b);
  return { world: 'PERSONAL', rungs: 5, entities, ties, focusId: 't0', rtl: false };
}
async function drawn(scene: SceneInput, mesh: boolean, scale: number, opacity = 1): Promise<Uint8Array> {
  const parts = createTileStore().strands(indexOfScene(scene), 0, ALL);
  const tiles = mesh ? parts : parts.map(({ strands: _, ...stroked }) => stroked);
  const prepared = prepareStage({ digest: '', world: 'PERSONAL', bounds: null, horizon: null, layers: [{ rung: 0, sprites: [], lines: [], labels: [], hits: [], tiles }] } as unknown as Parameters<typeof prepareStage>[0]);
  const rung = prepared.rungs[0];
  expect(rung.strands?.length).toBe(mesh ? STRAND_LIGHTS + 1 : undefined);
  expect(rung.parts!.some((part) => part.lines.length > 0)).toBe(!mesh);
  const image = await headless.drawOffscreen(headless.makeOffscreenSurface(W, H), (
    <Group matrix={[scale, 0, W / 2, 0, scale, H / 2, 0, 0, 1]}>
      <RungDraws layer={rung} atlas={null} mode="FULL" opacity={opacity} hair={1} strands={rung.strands?.[strandLightOf(opacity)]} />
    </Group>
  ));
  const pixels = image.readPixels(0, 0, { width: W, height: H, colorType: 4, alphaType: 3 }) as Uint8Array;
  disposePrepared(prepared);
  return pixels;
}
/** The light of a frame, and the mean difference of a pixel's channel between two (0 - 255). */
const light = (p: Uint8Array) => { let sum = 0; for (let i = 0; i < p.length; i += 4) sum += p[i] + p[i + 1] + p[i + 2]; return sum / (p.length / 4) / 3; };
const apart = (a: Uint8Array, b: Uint8Array) => { let sum = 0; for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 3; c += 1) sum += Math.abs(a[i + c] - b[i + c]); return sum / (a.length / 4) / 3; };

it.each([[12, 1, 1], [12, 3, 1], [150, 1, 1], [150, 3, 1], [150, 2, 0.5]])('%s relations at scale %s, opacity %s: the mesh is the strokes', async (n, scale, opacity) => {
  const scene = world(n);
  const strokes = await drawn(scene, false, scale, opacity); const mesh = await drawn(scene, true, scale, opacity);
  const all = light(strokes);
  expect(all).toBeGreaterThan(0.5);
  // Where lines of one colour cross, their light adds, as every other light of the world does (a stroked path counted them once):
  // that is the only difference, so a world of many crossings is a little brighter there and never darker.
  const more = (light(mesh) - all) / all;
  expect(more).toBeGreaterThan(-0.05);
  expect(more).toBeLessThan(n === 12 ? 0.1 : 0.25);
  expect(apart(strokes, mesh) / all).toBeLessThan(n === 12 ? 0.15 : 0.27);
});

it('a ribbon keeps as few points as still follow its curve, and one line never joins another', () => {
  const bent = { tint: 1, alpha: 1, width: 1, data: [19, ...Array.from({ length: 19 }, (_, i) => [i * 10, Math.sin((i / 18) * Math.PI) * 30]).flat()] };
  const straight = { tint: 1, alpha: 1, width: 1, data: [19, ...Array.from({ length: 19 }, (_, i) => [i * 10, 50]).flat()] };
  const sizes = [bent, straight].map((set) => ribbonsOf([set], 1, () => false).column.length);
  expect(sizes[1]).toBe(8);
  expect(sizes[0]).toBeGreaterThan(8);
  const { xy, column } = ribbonsOf([bent, straight], 1, () => false);
  expect(column).toHaveLength(sizes[0] + 2 + sizes[1]);
  expect(xy.slice(sizes[0] * 2, sizes[0] * 2 + 2)).toEqual(xy.slice(sizes[0] * 2 - 2, sizes[0] * 2));
  expect(ribbonsOf([bent, straight], 1, (set) => set === 0).column).toHaveLength(8);
});
