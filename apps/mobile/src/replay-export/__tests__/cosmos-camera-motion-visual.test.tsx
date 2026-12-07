/**
 * @jest-environment node
 */
// COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7) — the Replay and its export through the real frame on CanvasKit
// (the production parts, the app's element tree and the export's executor), synthetic histories only:
//  - the export's executor still draws exactly the app's guided frame (raw pixels), the reader's free camera never
//    entering the plan the export draws;
//  - a frame at the reader's camera shows the SAME knowledge at t (only the camera differs);
//  - mid-zoom, a label layer far from its own scale rests; at rest the labels are drawn as before.
// With COSMOS_CAMERA_VISUAL_OUT set it also writes PNG strips (the cross-topic reveal -> follow, app vs export at matched
// times, a free-camera frame deep in AO / SP and two rejoin frames, the mid-zoom labels) for the Task 7 record.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';

import type { SkImage, SkSurface, SkTypefaceFontProvider } from '@shopify/react-native-skia';

import { rungScale, type StageWords } from '../../cosmos/core/stage';
import { prepareStage } from '../../cosmos/skia/prepare';
import {
  buildReplayCameraPlan, cameraAt, createReplayParagraphCache, emptyReplayStage, markOf, rejoinCameraAt, replayCosmosFrame, replayCosmosViewFrame, replayFrameFacts, replayFramePlan,
  type ReplayCameraView, type ReplayCosmosScene, type ReplayFrameImages, type ReplayMomentStage,
} from '../../replay-cosmos';
import { buildReplayCosmosTimeline, type ReplayCosmosTimeline } from '../../replay-cosmos/timeline';
import { CROSS_STAGES, LOSS_MARK, RELATION_ORDINAL, crossTimeline } from '../../replay-cosmos/__fixtures__/cross-topic-history';
import { KNOWLEDGE, STAGES, stageOf, type Knowledge } from '../../replay-cosmos/__fixtures__/synthetic-history';
import { createReplayExecutorStore, createReplayWireEncoder, drawReplayWireFrame } from '../frame-executor';
import { REPLAY_EXPORT_WORLD } from '../worker-renderer';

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
const skia = () => headless.getSkiaExports().Skia;

const EW = REPLAY_EXPORT_WORLD.width; const EH = REPLAY_EXPORT_WORLD.height;
const APP = { width: 390, height: 700 };
const SCALE = 2;
const ASSETS = join(__dirname, '..', '..', 'cosmos', 'assets');
const FONTS = join(__dirname, '..', '..', '..', 'assets', 'fonts', 'estedad');
const OUT = process.env.COSMOS_CAMERA_VISUAL_OUT;
/** The in-place before / after of the mid-zoom label rest writes under its own name (see the Task 7 record). */
const VARIANT = process.env.COSMOS_CAMERA_VISUAL_VARIANT ?? 'after';

jest.setTimeout(900_000);

let images: ReplayFrameImages;
let fonts: SkTypefaceFontProvider;
beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  (globalThis as { TextDecoder?: unknown }).TextDecoder = TextDecoder;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const init = require('canvaskit-wasm/bin/full/canvaskit') as (options: object) => Promise<unknown>;
  (globalThis as { CanvasKit?: unknown }).CanvasKit = await init({});
  const Skia = skia();
  const encoded = (file: string): SkImage => {
    const image = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(new Uint8Array(readFileSync(join(ASSETS, file)))));
    if (image === null) throw new Error(`no ${file}`);
    return image;
  };
  const solid = (r: number, g: number, b: number): SkImage => {
    const n = 64; const px = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i += 1) { px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255; }
    const image = Skia.Image.MakeImage({ width: n, height: n, colorType: 4, alphaType: 1 }, Skia.Data.fromBytes(px), n * 4);
    if (image === null) throw new Error('no plate');
    return image;
  };
  // Uniform plates for the pixel parity (the headless JS recorder resamples an image shader differently; see the CP-β.2
  // parity test); the strips are drawn on the same plates, so they compare like with like.
  images = { deep: solid(10, 14, 40), gas: solid(30, 12, 50), veil: solid(6, 8, 10), atlas: encoded('light-atlas.png') };
  fonts = Skia.TypefaceFontProvider.Make();
  for (const [file, family] of [['Estedad-Medium.ttf', 'QandeelEstedad-Medium'], ['Estedad-Regular.ttf', 'QandeelEstedad-Regular']] as const) {
    const face = Skia.Typeface.MakeFreeTypeFaceFromData(Skia.Data.fromBytes(new Uint8Array(readFileSync(join(FONTS, file)))));
    if (face === null) throw new Error(`no ${file}`);
    fonts.registerFont(face, family);
  }
});

const sceneOf = (timeline: ReplayCosmosTimeline, stages: ReadonlyMap<number, ReplayMomentStage>, view: { width: number; height: number }): ReplayCosmosScene => {
  const empty = emptyReplayStage();
  return {
    timeline, plan: buildReplayCameraPlan(timeline, stages, view),
    stages: new Map([...stages].map(([o, stage]) => [o, { stage, prepared: prepareStage(stage.list) }])), empty: { stage: empty, prepared: prepareStage(empty.list) },
    rtl: false, fontScale: 1, typography: 'ESTEDAD_REGULAR_MEDIUM', fonts,
  };
};

/** The app's element tree at t (or at the reader's camera), as an image. */
async function appImage(scene: ReplayCosmosScene, t: number, w: number, h: number, view: ReplayCameraView | null = null): Promise<SkImage> {
  const surface = headless.makeOffscreenSurface(w * SCALE, h * SCALE);
  const tree = view === null ? replayCosmosFrame(scene, images, t, w, h) : replayCosmosViewFrame(scene, images, t, w, h, view);
  const image = await headless.drawOffscreen(surface, <Group transform={[{ scale: SCALE }]}>{tree}</Group>);
  surface.dispose();
  return image;
}
function exportImage(scene: ReplayCosmosScene, t: number): SkImage {
  const Skia = skia(); const surface = headless.makeOffscreenSurface(EW * SCALE, EH * SCALE);
  drawReplayWireFrame(Skia, surface.getCanvas(), createReplayExecutorStore(images), createReplayWireEncoder().wire(replayFramePlan(scene, images, t, EW, EH, true, t, createReplayParagraphCache())), SCALE);
  surface.flush();
  const image = surface.makeImageSnapshot();
  surface.dispose();
  return image;
}
const pixels = (image: SkImage): Uint8Array => {
  const px = image.readPixels(0, 0, { width: image.width(), height: image.height(), colorType: 4, alphaType: 2 }) as Uint8Array | null;
  if (px === null) throw new Error('no pixels');
  return px;
};
const differing = (a: Uint8Array, b: Uint8Array) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n += 1; return n; };

/** Writes the images side by side as one PNG strip (only with COSMOS_CAMERA_VISUAL_OUT). */
function strip(name: string, frames: readonly SkImage[]): void {
  if (OUT === undefined) return;
  const Skia = skia(); const gap = 8;
  const width = frames.reduce((w, f) => w + f.width(), 0) + gap * (frames.length - 1); const height = Math.max(...frames.map((f) => f.height()));
  const surface = headless.makeOffscreenSurface(width, height); const canvas = surface.getCanvas();
  canvas.clear(Skia.Color('#000000'));
  let x = 0;
  for (const f of frames) { canvas.drawImage(f, x, 0); x += f.width() + gap; }
  surface.flush();
  const image = surface.makeImageSnapshot();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${name}.png`), image.encodeToBytes());
  image.dispose(); surface.dispose();
}

describe('the cross-topic reveal -> follow, and the app and the export at matched times', () => {
  it('the export\'s executor draws the app\'s guided frame, pixel for pixel, through the reveal and the follow', async () => {
    const tl = crossTimeline();
    const video = sceneOf(tl, CROSS_STAGES, { width: EW, height: EH });
    const app = sceneOf(tl, CROSS_STAGES, APP);
    const reveal = video.plan.segments.find((s) => s.kind === 'REVEAL_CONNECTION' && s.source.ordinal === RELATION_ORDINAL)!;
    const follow = video.plan.segments.find((s) => s.kind === 'FOLLOW_CONNECTION' && s.source.ordinal === RELATION_ORDINAL)!;
    expect(follow.source.ids).toEqual([LOSS_MARK]);
    const times = [reveal.source.atMs - 600, reveal.t0 + 300, (reveal.t0 + reveal.t1) / 2, reveal.t1 + 800, (follow.t0 + follow.t1) / 2, follow.t1 + 400];
    const exported: SkImage[] = []; const drawnApp: SkImage[] = []; const drawnVideoTree: SkImage[] = [];
    for (const t of times) {
      const e = exportImage(video, t); const a = await appImage(video, t, EW, EH);
      expect({ t, differing: differing(pixels(a), pixels(e)) }).toEqual({ t, differing: 0 });
      exported.push(e); drawnVideoTree.push(a);
      drawnApp.push(await appImage(app, t, APP.width, APP.height));
      // The same knowledge, reveal and camera intent at the same instant on both surfaces.
      const fa = replayFrameFacts(app, t); const fv = replayFrameFacts(video, t);
      expect([fa.knowledge, fa.previous, fa.mix, fa.segment]).toEqual([fv.knowledge, fv.previous, fv.mix, fv.segment]);
    }
    strip(`cross-topic-reveal-follow-export-${EW}x${EH}`, exported);
    strip(`cross-topic-reveal-follow-app-${APP.width}x${APP.height}`, drawnApp);
    for (const f of [...exported, ...drawnApp, ...drawnVideoTree]) f.dispose();
  });
});

describe('the reader\'s free camera: deep in AO / SP, and the rejoin', () => {
  // The synthetic history with the Readings' words at AO and SP (two Readings, both with evidence), so SP says one's.
  const words = (readings: readonly string[]): StageWords => ({
    words: {
      readings: new Map(readings.map((r) => [r, { state: 'SHOWN', statement: r === 'r1' ? 'The work pressure grew after the move' : 'Family time feels scarce', qualifier: null }] as const)),
      evidence: new Map(readings.map((r) => [r, [{ materialId: 'm1', role: 'SUPPORTING', text: 'Supports it · long days since the move' }, { materialId: `m-${r}`, role: 'CONTRADICTING', text: `Challenges it · a calm week (${r})` }]] as const)),
      groundings: new Map(), unclear: new Map(), questions: new Map(),
    },
    language: 'en', fromRung: 3, sessionRung: 2, evidenceRung: 4, relations: [],
  });
  const withWords = (o: number): ReplayMomentStage => {
    if (o < 4) return STAGES.get(o)!;
    const k: Knowledge = { ...KNOWLEDGE[o], readings: [{ id: 'r1', threadId: 'a1', bindingId: 'g1', boundSp: 4 }, { id: 'r2', threadId: 'b2', bindingId: 'g2', boundSp: 4 }] };
    return stageOf(o, k, { a1: 'Work', b2: 'Family', c3: 'Travel' }, [], [], [null, null, null, words(['r1', 'r2']), words(['r1', 'r2'])]);
  };
  const stages = new Map([1, 2, 3, 4, 5, 6].map((o) => [o, withWords(o)] as const));
  const tl = (() => {
    const inputs = [1, 2, 3, 4, 5, 6].map((ordinal) => ({ ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: (ordinal - 1) * 4000, availability: { kind: 'RECORDED' as const, atMs: (ordinal - 1) * 4000 + 1500 } }));
    const r = buildReplayCosmosTimeline(inputs, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
    if (!r.ok) throw new Error(r.reason);
    return r.timeline;
  })();

  it('a frame at the reader\'s camera shows the same knowledge at t; the export\'s plan at t is the guided one; the rejoin travels back', async () => {
    const scene = sceneOf(tl, stages, APP);
    const t = 21_000;
    const stage = stages.get(scene.timeline.steps.at(-1)!.ordinal)!;
    const r1 = markOf(stage.list, 4, 'READING:r1')!;
    const ao: ReplayCameraView = { camera: { cx: r1.x, cy: r1.y, scale: rungScale(3) }, anchor: { cx: r1.x, cy: r1.y, scale: rungScale(3) } };
    const sp: ReplayCameraView = { camera: { cx: r1.x, cy: r1.y, scale: rungScale(4) }, anchor: { cx: r1.x, cy: r1.y, scale: rungScale(4) } };
    const guided = cameraAt(scene.plan, t);
    // The export's plan never sees the reader's camera: its facts at t are the guided camera's.
    expect(replayFramePlan(scene, images, t, APP.width, APP.height).facts.camera).toEqual(guided.camera);
    const frames = [await appImage(scene, t, APP.width, APP.height), await appImage(scene, t, APP.width, APP.height, ao), await appImage(scene, t, APP.width, APP.height, sp)];
    // The free camera changes what is looked at (pixels), never what is known (facts).
    expect(differing(pixels(frames[0]), pixels(frames[2]))).toBeGreaterThan(1000);
    const rejoin = [0.35, 0.7].map((f) => rejoinCameraAt(sp.camera, guided.camera, APP, 700 * f)!);
    for (const camera of rejoin) frames.push(await appImage(scene, t, APP.width, APP.height, { camera, anchor: guided.anchor }));
    strip('free-camera-guided-ao-sp-rejoin35-rejoin70', frames);
    for (const f of frames) f.dispose();
  });
});

describe('mid-zoom labels: a layer far from its own scale rests', () => {
  it('during a WORLD -> THREAD approach no label layer is drawn magnified x3 or more; at rest the labels are drawn', async () => {
    const inputs = [1, 2, 3, 4, 5, 6].map((ordinal) => ({ ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: (ordinal - 1) * 4000, availability: { kind: 'RECORDED' as const, atMs: (ordinal - 1) * 4000 + 1500 } }));
    const r = buildReplayCosmosTimeline(inputs, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
    if (!r.ok) throw new Error(r.reason);
    const scene = sceneOf(r.timeline, STAGES, { width: EW, height: EH });
    // The first approach: from the world's origin at WORLD in to the first topic at THREAD (a pure WORLD -> THREAD zoom).
    const approach = scene.plan.segments[0];
    expect([approach.kind, approach.from.scale, approach.to.scale]).toEqual(['APPROACH_TOPIC', 1, rungScale(1)]);
    const times = [0.2, 0.35, 0.5, 0.65, 0.8].map((f) => approach.t0 + (approach.t1 - approach.t0) * f);
    const cache = createReplayParagraphCache();
    for (const t of times) {
      for (const layer of replayFramePlan(scene, images, t, EW, EH, true, t, cache).labels) {
        if (VARIANT === 'after') expect({ t, sc: layer.sc, drawn: layer.sc >= 3 || layer.sc <= 1 / 3 }).toEqual({ t, sc: layer.sc, drawn: false });
      }
    }
    const rest = approach.t1 + 300;
    expect(replayFramePlan(scene, images, rest, EW, EH, true, rest, cache).labels.some((l) => l.sc === 1 && l.opacity > 0.99 && l.labels.length > 0)).toBe(true);
    const frames: SkImage[] = [];
    for (const t of [...times, rest]) frames.push(await appImage(scene, t, EW, EH));
    strip(`mid-zoom-labels-${VARIANT}`, frames);
    for (const f of frames) f.dispose();
  });
});
