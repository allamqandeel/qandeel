/**
 * @jest-environment node
 */
// S8B-07 CP2-A.2 CP-β.2 (D-1; the PO's Q-5 of 2026-11-29) — the desktop raw-frame parity gate of the export's executor.
//
// The SAME frame is drawn twice on CanvasKit (the same Skia, as wasm), at the video's 720 × 1280 (2 px/pt):
//  - A: the app's element tree, `replayCosmosFrame` (the production parts), through React Native Skia's recorder;
//  - B: the export's executor, `drawReplayWireFrame`, from the same frame's plan sent as wire frames.
// Every pixel is compared. Synthetic history only; labels in the bundled Estedad (live weights) and in a K1V-shaped
// calibrated face set (unit 2, so the device-pixel branch is drawn too).
//
// What it does NOT prove: the phone's GPU, the worker runtime, or the native recorder (the device proof does). One known
// difference of this headless path: its JS recorder hands an image shader's (filter, mipmap) to the CUBIC resampler, so
// the plates here are uniform colour images, which every resampler draws alike; the device proof compares real plates.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';

import type { SkImage, SkSurface, SkTypefaceFontProvider } from '@shopify/react-native-skia';

import type { StageLabel } from '../../cosmos/core/stage';
import { BLOOM_VEIL } from '../../cosmos/skia/CosmosCanvas';
import { prepareStage } from '../../cosmos/skia/prepare';
import { createReplayParagraphCache, ESTEDAD_FAMILY_MEDIUM, ESTEDAD_FAMILY_REGULAR, replayCosmosFrame, replayFramePlan, type ReplayCosmosScene, type ReplayFrameImages } from '../../replay-cosmos';
import type { ReplayLabelFaces } from '../../replay-cosmos/label-typography';
import { buildReplayCosmosTimeline, UNRECORDED_AVAILABILITY, type ReplayCosmosMomentInput } from '../../replay-cosmos/timeline';
import { VIEW, sceneOf } from '../../replay-cosmos/__fixtures__/synthetic-history';
import { createReplayExecutorStore, createReplayWireEncoder, drawReplayWireFrame } from '../frame-executor';

jest.mock('@shopify/react-native-skia', () => {
  // The library's own headless entry, with its web (CanvasKit) parts in place of the native ones this preset resolves.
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
const skia = () => headless.getSkiaExports().Skia;

const SCALE = 2;
const PW = VIEW.width * SCALE; const PH = VIEW.height * SCALE;
const ASSETS = join(__dirname, '..', '..', 'cosmos', 'assets');
const FONTS = join(__dirname, '..', '..', '..', 'assets', 'fonts', 'estedad');

jest.setTimeout(180_000);

let images: ReplayFrameImages;
let fonts: SkTypefaceFontProvider;
beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  (globalThis as { TextDecoder?: unknown }).TextDecoder = TextDecoder;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const init = require('canvaskit-wasm/bin/full/canvaskit') as (options: object) => Promise<unknown>;
  (globalThis as { CanvasKit?: unknown }).CanvasKit = await init({});
  const Skia = skia();
  const solid = (r: number, g: number, b: number): SkImage => {
    const n = 64; const px = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i += 1) { px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255; }
    const image = Skia.Image.MakeImage({ width: n, height: n, colorType: 4, alphaType: 1 }, Skia.Data.fromBytes(px), n * 4);
    if (image === null) throw new Error('no plate');
    return image;
  };
  const atlas = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(new Uint8Array(readFileSync(join(ASSETS, 'light-atlas.png')))));
  if (atlas === null) throw new Error('no atlas');
  images = { deep: solid(10, 14, 40), gas: solid(30, 12, 50), veil: solid(6, 8, 10), atlas };
  fonts = Skia.TypefaceFontProvider.Make();
  for (const [file, family] of [['Estedad-Medium.ttf', ESTEDAD_FAMILY_MEDIUM], ['Estedad-Regular.ttf', ESTEDAD_FAMILY_REGULAR]] as const) {
    const face = Skia.Typeface.MakeFreeTypeFaceFromData(Skia.Data.fromBytes(new Uint8Array(readFileSync(join(FONTS, file)))));
    if (face === null) throw new Error(`no ${file}`);
    fonts.registerFont(face, family);
  }
});

// Six moments of 4 s, each disclosed 1.5 s into its window (as the typography tests).
const moments: ReplayCosmosMomentInput[] = [1, 2, 3, 4, 5, 6].map((ordinal) => ({
  ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: (ordinal - 1) * 4000,
  availability: ordinal === 6 ? UNRECORDED_AVAILABILITY : { kind: 'RECORDED', atMs: (ordinal - 1) * 4000 + 1500 },
}));
function sceneWith(typography: ReplayCosmosScene['typography'], faces: ReplayLabelFaces | null): ReplayCosmosScene {
  const r = buildReplayCosmosTimeline(moments, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
  if (!r.ok) throw new Error(r.reason);
  const scene = sceneOf(r.timeline);
  return {
    ...scene, typography, fonts, faces,
    stages: new Map([...scene.stages].map(([o, s]) => [o, { stage: s.stage, prepared: prepareStage(s.stage.list) }])),
    empty: { stage: scene.empty.stage, prepared: prepareStage(scene.empty.stage.list) },
  };
}
const calibrated = (): ReplayLabelFaces => ({
  provider: fonts, families: [ESTEDAD_FAMILY_MEDIUM, ESTEDAD_FAMILY_REGULAR], major: { arabic: 560, latin: 600 }, ordinary: { arabic: 470, latin: 480 },
  arabicAxes: [], latinAxes: [], unit: 2, platform: 'android', density: 2,
} as unknown as ReplayLabelFaces);

const read = (image: SkImage): Uint8Array => {
  const px = image.readPixels(0, 0, { width: PW, height: PH, colorType: 4, alphaType: 2 }) as Uint8Array | null;
  if (px === null) throw new Error('no pixels');
  return px;
};
async function elementTree(scene: ReplayCosmosScene, t: number, labels: boolean): Promise<Uint8Array> {
  const surface = headless.makeOffscreenSurface(PW, PH);
  return read(await headless.drawOffscreen(surface, <Group transform={[{ scale: SCALE }]}>{replayCosmosFrame(scene, images, t, VIEW.width, VIEW.height, labels)}</Group>));
}
function executor(scene: ReplayCosmosScene, times: readonly number[], labels: boolean): Uint8Array[] {
  // One store and one encoder across the frames, as one export: a part is sent once, then named by its id.
  const Skia = skia();
  const store = createReplayExecutorStore(images);
  const encoder = createReplayWireEncoder();
  const cache = createReplayParagraphCache();
  return times.map((t) => {
    const surface = headless.makeOffscreenSurface(PW, PH);
    drawReplayWireFrame(Skia, surface.getCanvas(), store, encoder.wire(replayFramePlan(scene, images, t, VIEW.width, VIEW.height, labels, t, cache)), SCALE);
    surface.flush();
    return read(surface.makeImageSnapshot());
  });
}
const compare = (a: Uint8Array, b: Uint8Array) => {
  let differing = 0; let max = 0;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a[i + 3] - b[i + 3]));
    if (d > 0) differing += 1;
    if (d > max) max = d;
  }
  return { differing, max };
};
const inkOf = (a: Uint8Array, b: Uint8Array): number => compare(a, b).differing;

// Mid-reveal (two stages mixed, label layers below 0.999), at rest, the Reading's reveal, and the closing knowledge.
const TIMES = [1_700, 9_000, 13_700, 24_000];

describe('the export executor draws exactly the frame the app draws (raw-frame parity, desktop)', () => {
  for (const [name, typography, faces] of [
    ['the live weights (Estedad, unit 1)', 'ESTEDAD_REGULAR_MEDIUM', () => null],
    ['K1V-shaped calibrated faces (unit 2)', 'PLATFORM_CALIBRATED', calibrated],
  ] as const) {
    it(`${name}: every pixel of every frame equals the element tree's`, async () => {
      const scene = sceneWith(typography, faces());
      const fromExecutor = executor(scene, TIMES, true);
      for (const [i, t] of TIMES.entries()) {
        const fromTree = await elementTree(scene, t, true);
        expect({ t, ...compare(fromTree, fromExecutor[i]) }).toEqual({ t, differing: 0, max: 0 });
      }
    });
  }

  // SEMANTIC-ZOOM-RICHNESS-01, Knowledge Bloom clarification (2026-12-04): words over another luminous mark stand across
  // it with a leader (two strokes) and every word label carries its soft veil (a blurred rounded rect). The synthetic
  // history has no words, so each rung gains two: the selected statement (the strongest veil) and an ordinary one.
  it('the clarification veils and two-stroke leaders: every pixel of every frame equals the element tree', async () => {
    const base = sceneWith('ESTEDAD_REGULAR_MEDIUM', null);
    const withWords = (stage: ReplayCosmosScene['empty']['stage']): ReplayCosmosScene['empty']['stage'] => ({
      ...stage,
      list: { ...stage.list, layers: stage.list.layers.map((layer) => {
        const [h0, h1] = layer.hits;
        if (h0 === undefined) return layer;
        const said = (id: string, h: typeof h0, text: string, selected: boolean): StageLabel => ({ id, text, x: h.x, y: h.y, ax: h.x, ay: h.y, words: true, lines: selected ? 0 : 2,
          whole: selected, emphasis: selected, major: false, tint: 2 });
        return { ...layer, labels: [...layer.labels, said(`W${layer.rung}#words`, h0, 'تقلق حين يتأخّر العمل عن موعده', true),
          ...(h1 === undefined ? [] : [said(`V${layer.rung}#words`, h1, 'You worry when work runs late', false)])] };
      }) },
    });
    const scene: ReplayCosmosScene = { ...base, stages: new Map([...base.stages].map(([o, s]) => [o, { ...s, stage: withWords(s.stage) }])) };
    const plans = TIMES.map((t) => replayFramePlan(scene, images, t, VIEW.width, VIEW.height, true));
    // Not vacuous: the frames carry veils (the selected statement's among them) and leaders.
    expect(plans.flatMap((p) => p.labels.flatMap((l) => l.veils.map((v) => v.alpha)))).toContain(BLOOM_VEIL.selected);
    expect(plans.some((p) => p.labels.some((l) => l.leaders.length > 0))).toBe(true);
    const fromExecutor = executor(scene, TIMES, true);
    for (const [i, t] of TIMES.entries()) {
      const fromTree = await elementTree(scene, t, true);
      expect({ t, ...compare(fromTree, fromExecutor[i]) }).toEqual({ t, differing: 0, max: 0 });
    }
  });

  it('the comparison sees the labels and the world (it is not comparing two empty frames)', async () => {
    const scene = sceneWith('ESTEDAD_REGULAR_MEDIUM', null);
    const [withLabels] = executor(scene, [19_000], true);
    const [world] = executor(scene, [19_000], false);
    expect(inkOf(withLabels, world)).toBeGreaterThan(500);
    const [early] = executor(scene, [100], false);
    expect(inkOf(world, early)).toBeGreaterThan(500);
  });
});
