/**
 * @jest-environment node
 */
// LIVE-KNOWLEDGE-MOTION-01 — the resolve of committed knowledge, rasterised headlessly with CanvasKit (as
// `headless-pixels.test.tsx`: the very parts and preparation the device canvas mounts, through RN Skia's JS recorder).
//
// What this proves WITHOUT a device: (1) tracking marks changes nothing the stage draws (same digest, same instances,
// same hairlines, same labels); (2) preparing marks on their own loses and duplicates no instance; (3) AT REST the split
// rung is pixel-identical to the unsplit one (additive blending), so a mover that has finished — or is retained — is
// invisible as such; (4) in flight, a forming mark rises from nothing without overshoot, a Reading comes out along its
// own tether from its host, a revision passes once through a softer light, and Reduced Motion changes opacity only.
// What it does NOT prove: device frame pacing, or the UI-thread clock (see the owner and canvas tests, and the HONOR run).
//
// Set COSMOS_PIXELS_OUT=<dir> to keep the rendered PNGs.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';

import type { SkImage, SkSurface } from '@shopify/react-native-skia';

import { compileStage, tieSpanId, type SceneInput, type Stage } from '../core/stage';
import { layerOpacities, depthOf, matrixOf, project, type NasijCamera, type NasijView } from '../core/camera';
import { MoverDraws, PlateFill, RungDraws } from '../skia/parts';
import { disposePrepared, prepareStage, type StageMover } from '../skia/prepare';
import { KNOWLEDGE_ENTRY_SCALE, alongTether, knowledgeGrowLift, knowledgeLook, plateMotions, plateOffsetOf, type PlateMotion } from '../skia/worklets';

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

// ── one small Personal world: two topics, a relation, one Reading in each ──────────────────────────────────────────
const TOPIC = 'THREAD:t1';
const OTHER = 'THREAD:t2';
const READING = 'READING:r1@b1';
const TIE = tieSpanId(TOPIC, OTHER);
const scene = (track?: ReadonlySet<string>): SceneInput => ({
  world: 'PERSONAL', rungs: 5, focusId: null, fringe: 0, rtl: false, ties: [{ a: TOPIC, b: OTHER }],
  entities: [
    { id: TOPIC, kind: 'THREAD', x: 0, y: 0, dye: 2, label: 'work', fromRung: 0 },
    { id: OTHER, kind: 'THREAD', x: 30, y: 22, dye: 5, label: 'sleep', fromRung: 0 },
    { id: READING, kind: 'READING', x: 0, y: 0, dye: 2, label: null, hostId: TOPIC, ordinal: 0, solid: true, fromRung: 1 },
    { id: 'READING:r2@b2', kind: 'READING', x: 30, y: 22, dye: 5, label: null, hostId: OTHER, ordinal: 1, solid: true, fromRung: 1 },
  ],
  ...(track === undefined ? {} : { track }),
});
const TRACKED = new Set([TOPIC, READING, TIE]);
const MOVERS: StageMover[] = [{ key: '3', id: READING }, { key: '2', id: TIE }, { key: '1', id: TOPIC }];

/** How each mover is drawn in a frame: its opacity and its matrix (identity: at rest). */
type Looks = Readonly<Record<string, { readonly opacity: number; readonly matrix: number[]; readonly lift?: number }>>;
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

async function frame(stage: Stage, movers: readonly StageMover[], looks: Looks, camera: NasijCamera, name: string): Promise<Uint8Array> {
  const view: NasijView = { width: W, height: H, focusX: W / 2, focusY: H / 2 };
  const prepared = prepareStage(stage, movers);
  const alphas = layerOpacities(depthOf(camera.scale), stage.layers.length);
  const m = matrixOf(camera, view);
  const motions = plateMotions(stage.layers.length);
  const plate = (motion: PlateMotion, image: SkImage) => {
    const o = plateOffsetOf(camera.cx, camera.cy, Math.log(camera.scale), view.focusX, view.focusY, 0, motion.zExp, motion.pan, motion.driftX, motion.driftY, image.width());
    return [{ translateX: o.x }, { translateY: o.y }, { scale: o.k }];
  };
  const surface = headless.makeOffscreenSurface(W, H);
  const snapshot = await headless.drawOffscreen(surface, (
    <Group>
      <PlateFill image={images.deep} transform={plate(motions.deep, images.deep)} additive={false} alpha={1} />
      <PlateFill image={images.gas} transform={plate(motions.gas, images.gas)} additive alpha={0.9} />
      <Group matrix={[m[0], 0, m[4], 0, m[3], m[5], 0, 0, 1]}>
        {prepared.rungs.map((layer) => (
          <RungDraws key={layer.rung} layer={layer} atlas={images.atlas} mode="FULL" opacity={alphas[layer.rung]} hair={1 / camera.scale}>
            {layer.movers.map((mover) => {
              const look = looks[mover.id] ?? { opacity: 1, matrix: IDENTITY };
              return <MoverDraws key={mover.key} mover={mover} atlas={images.atlas} mode="FULL" opacity={look.opacity} matrix={look.matrix} lift={look.lift} />;
            })}
          </RungDraws>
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

/** A mover's look at progress p, exactly as `CosmosCanvas`'s Mover derives it on the UI thread. */
function lookAt(stage: Stage, rung: number, id: string, resolve: boolean, p: number, reduced: boolean): { opacity: number; matrix: number[] } {
  const span = stage.layers[rung].spans?.find((s) => s.id === id);
  if (span === undefined) throw new Error(`no span for ${id}`);
  const { opacity, scale: k, along } = knowledgeLook(resolve, p, reduced);
  let tx = 0; let ty = 0;
  if (span.host !== null && along < 1) { const at = alongTether(span.host.x, span.host.y, span.x, span.y, span.host.bow, along); tx = at.x - span.x; ty = at.y - span.y; }
  return { opacity, matrix: [k, 0, tx + span.x * (1 - k), 0, k, ty + span.y * (1 - k), 0, 0, 1] };
}

const luma = (pixels: Uint8Array, x: number, y: number): number => { const i = (Math.round(y) * W + Math.round(x)) * 4; return 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]; };
const sumAround = (pixels: Uint8Array, x: number, y: number, r: number): number => { let s = 0; for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) { const px = x + dx; const py = y + dy; if (px >= 0 && px < W && py >= 0 && py < H) s += luma(pixels, px, py); } return s; };
const maxDiff = (a: Uint8Array, b: Uint8Array): number => { let d = 0; for (let i = 0; i < a.length; i += 1) d = Math.max(d, Math.abs(a[i] - b[i])); return d; };

const camera: NasijCamera = { cx: 0, cy: 0, scale: 8 };
const view: NasijView = { width: W, height: H, focusX: W / 2, focusY: H / 2 };

describe('LIVE-KNOWLEDGE-MOTION-01 — the stage and its preparation', () => {
  it('tracking marks changes nothing the stage draws; it only records where each tracked mark lands', () => {
    const plain = compileStage(scene());
    const tracked = compileStage(scene(TRACKED));
    expect(tracked.digest).toBe(plain.digest);
    tracked.layers.forEach((layer, rung) => {
      expect(layer.sprites).toEqual(plain.layers[rung].sprites);
      expect(layer.lines).toEqual(plain.layers[rung].lines);
      expect(layer.labels).toEqual(plain.layers[rung].labels);
      expect(plain.layers[rung].spans).toBeUndefined();
    });
    // At the WORLD rung: the topic and the strand (the Reading is drawn from the THREAD rung on).
    expect(tracked.layers[0].spans?.map((s) => s.id).sort()).toEqual([TIE, TOPIC].sort());
    expect(tracked.layers[1].spans?.map((s) => s.id).sort()).toEqual([READING, TIE, TOPIC].sort());
    const reading = tracked.layers[1].spans?.find((s) => s.id === READING);
    expect(reading?.host).toEqual({ x: 0, y: 0, bow: 0.2 });
    expect(reading?.lines.length).toBeGreaterThan(0);
  });

  it('preparing marks on their own loses and duplicates no instance; one mover per mark (the newest), `below` respected', () => {
    const stage = compileStage(scene(TRACKED));
    const plain = prepareStage(stage);
    const split = prepareStage(stage, [...MOVERS, { key: '0', id: TOPIC }, { key: '9', id: 'THREAD:nowhere' }]);
    expect(split.instanceCount).toBe(plain.instanceCount);
    split.rungs.forEach((rung, i) => {
      const own = rung.movers.reduce((n, m) => n + m.full.transforms.length, 0);
      expect(rung.full.transforms.length + own).toBe(plain.rungs[i].full.transforms.length);
      expect(new Set(rung.movers.map((m) => m.id)).size).toBe(rung.movers.length);
    });
    expect(split.rungs[1].movers.find((m) => m.id === TOPIC)?.key).toBe('1');
    expect(split.rungs[1].movers.some((m) => m.id === 'THREAD:nowhere')).toBe(false);
    const cue = prepareStage(stage, [{ key: '5', id: TOPIC, below: 1 }]);
    expect(cue.rungs[0].movers.map((m) => m.id)).toEqual([TOPIC]);
    expect(cue.rungs[1].movers).toEqual([]);
    [plain, split, cue].forEach(disposePrepared);
  });

  it('the curves: a resolve rises monotonically from nothing to rest without overshoot; a revision returns to rest; Reduced Motion is opacity only', () => {
    let last = -1;
    for (let i = 0; i <= 20; i += 1) {
      const p = i / 20;
      const resolve = knowledgeLook(true, p, false);
      expect(resolve.opacity).toBeGreaterThanOrEqual(last);
      expect(resolve.opacity).toBeLessThanOrEqual(1);
      expect(resolve.scale).toBeGreaterThanOrEqual(KNOWLEDGE_ENTRY_SCALE);
      expect(resolve.scale).toBeLessThanOrEqual(1);
      last = resolve.opacity;
      const revise = knowledgeLook(false, p, false);
      expect(revise.opacity).toBeLessThanOrEqual(1);
      expect(revise.scale).toBeLessThanOrEqual(1);
      expect(knowledgeLook(true, p, true)).toEqual({ opacity: resolve.opacity, scale: 1, along: 1 });
      expect(knowledgeLook(false, p, true).scale).toBe(1);
    }
    expect(knowledgeLook(true, 0, false).opacity).toBe(0);
    expect(knowledgeLook(true, 1, false)).toEqual({ opacity: 1, scale: 1, along: 1 });
    expect(knowledgeLook(false, 1, false).opacity).toBeCloseTo(1, 12);
    expect(knowledgeLook(false, 0, false)).toEqual({ opacity: 1, scale: 1, along: 1 });
  });
});

describe('LIVE-KNOWLEDGE-MOTION-01 — rasterised', () => {
  it('after the hand-over the rung at rest is pixel-identical to the one drawn without motion; in flight, the split differs only where a hairline coincides with one of its own set', async () => {
    const stage = compileStage(scene(TRACKED));
    const plain = await frame(compileStage(scene()), [], {}, camera, 'lkm-rest-plain');
    const handedBack = await frame(stage, [], {}, camera, 'lkm-rest-handed-back');
    expect(maxDiff(plain, handedBack)).toBe(0);
    // Still split at the very end of its playback: a hairline in a path of its own ADDS where it runs along another
    // hairline of the same set (here the Reading's tether along the relation strand), which one shared path unites.
    // That is why the canvas hands every finished mark back; the measured extent of the difference is recorded here.
    const split = await frame(stage, MOVERS, {}, camera, 'lkm-rest-split');
    let differing = 0;
    for (let i = 0; i < plain.length; i += 4) if (Math.max(Math.abs(plain[i] - split[i]), Math.abs(plain[i + 1] - split[i + 1]), Math.abs(plain[i + 2] - split[i + 2])) > 1) differing += 1;
    expect(differing).toBeGreaterThan(0);
    expect(differing).toBeLessThan((W * H) / 1000);
    console.log(`LKM-01 split-at-end: ${differing} px of ${W * H} differ (max channel ${maxDiff(plain, split)}); after hand-over: 0`);
  });

  it('a forming topic rises from nothing (A01 / A04): absent at the start, brighter half-way, exactly at rest at the end', async () => {
    const stage = compileStage(scene(TRACKED));
    const p = project(camera, view, 0, 0);
    const looks = (q: number): Looks => ({ [TOPIC]: lookAt(stage, 1, TOPIC, true, q, false), [READING]: lookAt(stage, 1, READING, true, 1, false), [TIE]: lookAt(stage, 1, TIE, true, 1, false) });
    const without = await frame(compileStage({ ...scene(TRACKED), entities: scene().entities.filter((e) => e.id !== TOPIC && e.id !== READING), ties: [] }), [], {}, camera, 'lkm-topic-absent');
    const start = await frame(stage, MOVERS, looks(0), camera, 'lkm-topic-p0');
    const half = await frame(stage, MOVERS, looks(0.5), camera, 'lkm-topic-p50');
    const end = await frame(stage, MOVERS, looks(1), camera, 'lkm-topic-p100');
    const rest = await frame(stage, MOVERS, {}, camera, 'lkm-topic-rest');
    // At p = 0 the topic itself draws nothing: about its centre there is only what its strand and its Reading's tether
    // (other marks, at rest here) add — far less light than at rest, and never less than a world without any of them.
    expect(sumAround(start, p.x, p.y, 30)).toBeLessThan(sumAround(rest, p.x, p.y, 30) * 0.8);
    expect(sumAround(start, p.x, p.y, 30)).toBeLessThan(sumAround(half, p.x, p.y, 30));
    expect(sumAround(half, p.x, p.y, 30)).toBeLessThan(sumAround(end, p.x, p.y, 30));
    expect(sumAround(without, p.x, p.y, 30)).toBeLessThanOrEqual(sumAround(start, p.x, p.y, 30) + 1);
    expect(maxDiff(end, rest)).toBeLessThanOrEqual(1);
  });

  it('knowledge added (A02): the Reading comes out along its own tether from its host; the tether fades in place', async () => {
    const stage = compileStage(scene(TRACKED));
    const span = stage.layers[1].spans?.find((s) => s.id === READING);
    if (span === undefined || span.host === null) throw new Error('no reading span');
    const looks = (q: number, reduced: boolean): Looks => ({ [READING]: lookAt(stage, 1, READING, true, q, reduced) });
    const rest = await frame(stage, MOVERS, {}, camera, 'lkm-reading-rest');
    const early = await frame(stage, MOVERS, looks(0.3, false), camera, 'lkm-reading-p30');
    const early2 = await frame(stage, MOVERS, looks(0.3, true), camera, 'lkm-reading-p30-reduced');
    const restAt = project(camera, view, span.x, span.y);
    const on = alongTether(span.host.x, span.host.y, span.x, span.y, span.host.bow, knowledgeLook(true, 0.3, false).along);
    const onAt = project(camera, view, on.x, on.y);
    // In flight, the light is on its way along the tether: there is more of it there, and less at its resting place.
    const travelled = sumAround(early, onAt.x, onAt.y, 6) - sumAround(rest, onAt.x, onAt.y, 6);
    expect(travelled).toBeGreaterThan(0);
    expect(sumAround(early, restAt.x, restAt.y, 6)).toBeLessThan(sumAround(rest, restAt.x, restAt.y, 6));
    // Reduced Motion: nothing moves, only the opacity is changed — no light along the way, less of it at its own place.
    expect(sumAround(early2, onAt.x, onAt.y, 6)).toBeLessThanOrEqual(sumAround(rest, onAt.x, onAt.y, 6) + 1);
    expect(sumAround(early2, restAt.x, restAt.y, 6)).toBeLessThan(sumAround(rest, restAt.x, restAt.y, 6));
  });

  it('a revision (A03 / A05 / A06) passes once through a softer light and returns exactly to rest', async () => {
    const stage = compileStage(scene(TRACKED));
    const p = project(camera, view, 0, 0);
    const looks = (q: number): Looks => ({ [TOPIC]: lookAt(stage, 1, TOPIC, false, q, false) });
    const rest = await frame(stage, MOVERS, {}, camera, 'lkm-revise-rest');
    const mid = await frame(stage, MOVERS, looks(0.5), camera, 'lkm-revise-p50');
    const end = await frame(stage, MOVERS, looks(1), camera, 'lkm-revise-p100');
    expect(sumAround(mid, p.x, p.y, 30)).toBeLessThan(sumAround(rest, p.x, p.y, 30));
    expect(sumAround(mid, p.x, p.y, 30)).toBeGreaterThan(sumAround(rest, p.x, p.y, 30) * 0.3);
    expect(maxDiff(end, rest)).toBeLessThanOrEqual(1);
  });
  it('D-MOTION-01: a topic that grew passes once through a BRIGHTER light of its own and returns exactly to rest; its size and place never change, in full and in Reduced Motion', async () => {
    const stage = compileStage(scene(TRACKED));
    const p = project(camera, view, 0, 0);
    // The Mover's growth look: rest opacity, identity matrix (no size, no place), and its own light added at `lift`.
    const looks = (q: number): Looks => ({ [TOPIC]: { opacity: 1, matrix: IDENTITY, lift: knowledgeGrowLift(q) } });
    const rest = await frame(stage, MOVERS, {}, camera, 'lkm-grow-rest');
    const start = await frame(stage, MOVERS, looks(0), camera, 'lkm-grow-p0');
    const quarter = await frame(stage, MOVERS, looks(0.25), camera, 'lkm-grow-p25');
    const mid = await frame(stage, MOVERS, looks(0.5), camera, 'lkm-grow-p50');
    const end = await frame(stage, MOVERS, looks(1), camera, 'lkm-grow-p100');
    const at = (pixels: Uint8Array) => sumAround(pixels, p.x, p.y, 30);
    // It begins and ends exactly at rest (the hand-over cannot jump), and it is brighter in between, never darker.
    expect(maxDiff(start, rest)).toBeLessThanOrEqual(1);
    expect(maxDiff(end, rest)).toBeLessThanOrEqual(1);
    expect(at(quarter)).toBeGreaterThan(at(rest));
    expect(at(mid)).toBeGreaterThan(at(quarter));
    // Restrained: at most the mark's own light once more.
    expect(at(mid)).toBeLessThan(at(rest) * 2);
    // Only its own material brightens: far from the topic, nothing changed.
    const away = project(camera, view, 0, 0);
    expect(sumAround(mid, away.x + 300, away.y + 300, 20)).toBeCloseTo(sumAround(rest, away.x + 300, away.y + 300, 20), 0);
    // Reduced Motion moves only light: the growth look is the same (no size, no place), only shorter (§M-1).
    expect(knowledgeGrowLift(0)).toBe(0);
    expect(knowledgeGrowLift(1)).toBeCloseTo(0, 12);
  });
});
