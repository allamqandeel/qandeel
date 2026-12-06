/**
 * @jest-environment node
 */
// MAP-RECOVERY-01 M5 — historical Replay and exported-video fidelity, over synthetic histories only (no customer content).
//
// The Product Owner saw one topic title through a ~14-minute exported video. This proof runs the PRODUCTION chain over
// server-shaped Replay wires (`../__fixtures__/map-recovery-01-replay-wire.ts`): the client decoder, `replayMomentScenes`
// (the stage of every moment, its names as they stood at that moment's analysis), the presentation timeline, the camera
// plan, `replayFramePlan`, and both renderers — the app's element tree (`replayCosmosFrame`) and the export's executor
// (`drawReplayWireFrame`) — on CanvasKit at the video's 720 × 1280. It checks, at many positions of each video:
//  - every moment draws exactly the knowledge of the analysis it shows (OWN / HELD / ABSENT), never a later one;
//  - every topic known then is on the stage, and its name — QANDEEL's, the person's alias after the rename, never before —
//    is the label the frame actually draws inside the frame;
//  - the player's frame and the video's frame are the same pixels (player / export parity), at positions reached by seek;
//  - the source plays first: no moment's analysis is drawn before that moment's own window begins.
// With MAP_RECOVERY_FRAMES_OUT set, it also writes the export's frames as PNG (every frame of the export schedule for the
// multi-topic history; a sample for the long one) for an MP4 to be encoded from them and inspected outside the test.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';

import type { SkImage, SkSurface, SkTypefaceFontProvider } from '@shopify/react-native-skia';

import { PERSONAL_DEPTHS } from '../../cosmos/core/adapters';
import { prepareStage } from '../../cosmos/skia/prepare';
import type { ReplayAnalysisState } from '../../replay-composite/composite-controller';
import { replayViewpointKey } from '../../replay-composite/projection-adapter';
import { replayWireClient } from '../../replay-composite/__fixtures__/replay-wire';
import {
  buildReplayCameraPlan, createReplayParagraphCache, emptyReplayStage, knowledgeAt, markOf, marksOf, replayCosmosFrame, replayExportSchedule,
  replayFramePlan, replayMomentScenes, type ReplayCosmosScene, type ReplayFrameImages, type ReplayMomentStage,
} from '../../replay-cosmos';
import { buildReplayCosmosTimeline, type ReplayCosmosMomentInput } from '../../replay-cosmos/timeline';
import type { ReplayHistoryMoment, ReplayHistoryVersion } from '../../runtime-entry';
import { createReplayExecutorStore, createReplayWireEncoder, drawReplayWireFrame } from '../frame-executor';
import { REPLAY_EXPORT_WORLD } from '../worker-renderer';
import {
  MULTI_TOPIC, RELATED_TOPICS, SINGLE_TOPIC, TOPIC_IDS, analysisTcOf, healthyLongHistory, knownAt, relationsAt, stalledLongHistory, syntheticReplayWire,
  type SyntheticHistory,
} from '../__fixtures__/map-recovery-01-replay-wire';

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

const W = REPLAY_EXPORT_WORLD.width; const H = REPLAY_EXPORT_WORLD.height; const SCALE = REPLAY_EXPORT_WORLD.scale;
const PW = W * SCALE; const PH = H * SCALE;
const ASSETS = join(__dirname, '..', '..', 'cosmos', 'assets');
const FONTS = join(__dirname, '..', '..', '..', 'assets', 'fonts', 'estedad');
const OUT = process.env.MAP_RECOVERY_FRAMES_OUT;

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
  for (const [file, family] of [['Estedad-Medium.ttf', 'QandeelEstedad-Medium'], ['Estedad-Regular.ttf', 'QandeelEstedad-Regular']] as const) {
    const face = Skia.Typeface.MakeFreeTypeFaceFromData(Skia.Data.fromBytes(new Uint8Array(readFileSync(join(FONTS, file)))));
    if (face === null) throw new Error(`no ${file}`);
    fonts.registerFont(face, family);
  }
});

/** The production client over the synthetic wire; each analysis mapped exactly as the composite controller maps it. */
async function decode(history: SyntheticHistory) {
  const wire = syntheticReplayWire(history);
  const client = replayWireClient(wire);
  const version = await client.version(wire.replayId, wire.versionId);
  const moments = await client.moments(wire.replayId, wire.versionId);
  if (version.kind !== 'FOUND' || moments.kind !== 'FOUND') throw new Error(`the synthetic wire must decode: ${version.kind} / ${moments.kind}`);
  const states = new Map<string, ReplayAnalysisState>();
  for (const m of moments.moments) for (const depth of PERSONAL_DEPTHS) {
    const answer = await client.momentAnalysis(wire.replayId, wire.versionId, m.ordinal, depth);
    if (answer.kind !== 'ANSWERED') throw new Error(`analysis ${m.ordinal} ${depth}: ${answer.kind}`);
    const a = answer.analysis;
    states.set(`${m.ordinal} ${depth}`, a.outcome === 'ANALYSIS_NOT_CURRENTLY_AVAILABLE' ? { status: 'NOT_CURRENTLY_AVAILABLE' } : a.outcome === 'NOT_ANALYZED' ? { status: 'NOT_ANALYZED' } : { status: 'AVAILABLE', analysis: a } as ReplayAnalysisState);
  }
  return { version: version.version, moments: moments.moments, analysisOf: (o: number, d: string) => states.get(`${o} ${d}`) ?? null };
}

/** Every moment's stage through `replayMomentScenes` (the in-app Replay's and the video's own builder). */
function stagesOf(version: ReplayHistoryVersion, moments: readonly ReplayHistoryMoment[], analysisOf: (o: number, d: string) => ReplayAnalysisState | null, rtl = false) {
  const stages = new Map<number, ReplayMomentStage>();
  for (const m of moments) {
    const read = replayMomentScenes(version, m, replayViewpointKey(version), rtl, analysisOf as never);
    if (read.status !== 'READY') throw new Error(`moment ${m.ordinal}: ${JSON.stringify(read)}`);
    stages.set(m.ordinal, read.stage);
  }
  return stages;
}

/** The presentation timeline: each message's window, its analysis disclosed `lag` ms into it (never before it begins). */
function sceneOf(moments: readonly ReplayHistoryMoment[], stages: Map<number, ReplayMomentStage>, windowMs: number, lag = 1500): ReplayCosmosScene {
  const inputs: ReplayCosmosMomentInput[] = moments.map((m, i) => ({
    ordinal: m.ordinal, tc: m.tc, windowStartMs: i * windowMs, windowEndMs: (i + 1) * windowMs, completeAtMs: i * windowMs,
    availability: { kind: 'RECORDED', atMs: i * windowMs + lag },
  }));
  const r = buildReplayCosmosTimeline(inputs, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
  if (!r.ok) throw new Error(r.reason);
  const empty = emptyReplayStage();
  return {
    timeline: r.timeline, plan: buildReplayCameraPlan(r.timeline, stages, { width: W, height: H }),
    stages: new Map([...stages].map(([o, stage]) => [o, { stage, prepared: prepareStage(stage.list) }])),
    empty: { stage: empty, prepared: prepareStage(empty.list) },
    rtl: false, fontScale: 1, typography: 'ESTEDAD_REGULAR_MEDIUM', fonts,
  };
}

const cache = createReplayParagraphCache();
/** The names frame t draws INSIDE the frame (a label layer at least half visible, its box intersecting the view). */
function drawnNames(scene: ReplayCosmosScene, t: number): string[] {
  const plan = replayFramePlan(scene, images, t, W, H, true, t, cache);
  const cur = plan.facts.knowledge === null ? scene.empty.stage : scene.stages.get(plan.facts.knowledge)?.stage ?? scene.empty.stage;
  const prev = plan.facts.previous === null ? scene.empty.stage : scene.stages.get(plan.facts.previous)?.stage ?? scene.empty.stage;
  const out = new Set<string>();
  for (const layer of plan.labels) {
    if (layer.opacity < 0.5) continue;
    const stage = layer.key.startsWith('prev') ? prev : cur;
    const texts = new Map(stage.list.layers.flatMap((l) => l.labels.map((label) => [label.id, label.text] as const)));
    for (const label of layer.labels) {
      const x = W / 2 + layer.tx + layer.sc * (label.left - W / 2);
      const y = H / 2 + layer.ty + layer.sc * (label.top - H / 2);
      const w = label.paragraph.getMaxWidth() * layer.sc; const h = label.paragraph.getHeight() * layer.sc;
      if (x + w > 0 && x < W && y + h > 0 && y < H) out.add(texts.get(label.id) ?? `?${label.id}`);
    }
  }
  return [...out].sort();
}

const read = (image: SkImage): Uint8Array => {
  const px = image.readPixels(0, 0, { width: PW, height: PH, colorType: 4, alphaType: 2 }) as Uint8Array | null;
  if (px === null) throw new Error('no pixels');
  return px;
};
async function playerPixels(scene: ReplayCosmosScene, t: number): Promise<Uint8Array> {
  const surface = headless.makeOffscreenSurface(PW, PH);
  const image = await headless.drawOffscreen(surface, <Group transform={[{ scale: SCALE }]}>{replayCosmosFrame(scene, images, t, W, H, true)}</Group>);
  const px = read(image);
  image.dispose(); surface.dispose();
  return px;
}
function exporter(scene: ReplayCosmosScene) {
  const Skia = skia(); const store = createReplayExecutorStore(images); const encoder = createReplayWireEncoder(); const own = createReplayParagraphCache();
  // Each frame's surface and image are released at once: a whole video's frames would exhaust the wasm heap otherwise.
  return (t: number, drift = t, png = false): { px: Uint8Array; png: Uint8Array | null } => {
    const surface = headless.makeOffscreenSurface(PW, PH);
    drawReplayWireFrame(Skia, surface.getCanvas(), store, encoder.wire(replayFramePlan(scene, images, t, W, H, true, drift, own)), SCALE);
    surface.flush();
    const image = surface.makeImageSnapshot();
    const out = { px: png ? new Uint8Array(0) : read(image), png: png ? image.encodeToBytes() : null };
    image.dispose(); surface.dispose();
    return out;
  };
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

/** The history through the production chain, at `windowMs` per message. */
async function replayOf(history: SyntheticHistory, windowMs: number) {
  const { version, moments, analysisOf } = await decode(history);
  const stages = stagesOf(version, moments, analysisOf);
  return { moments, stages, scene: sceneOf(moments, stages, windowMs) };
}
/** The names the analysis a moment shows held then (the truth the frame must never exceed). */
const truthAt = (history: SyntheticHistory, ordinal: number): string[] => {
  const tc = analysisTcOf(history.moments[ordinal - 1]);
  return tc === null ? [] : knownAt(history, tc).map((k) => k.name).sort();
};
const nameOf = (history: SyntheticHistory, index: number, tc: number) => knownAt(history, tc).find((k) => k.id === history.topics[index].id)?.name;

const WINDOW = 8000;
const A0 = 'Work and my manager'; const A1 = 'My job'; const B0 = 'عائلتي'; const C0 = 'السفر 2026';

describe('MAP-RECOVERY-01 M5: the multi-topic history, through the production Replay chain', () => {
  it('every moment\'s stage is exactly the analysis it shows: OWN / HELD / ABSENT, its topics and its names AS THEY STOOD then', async () => {
    const { moments, stages } = await replayOf(MULTI_TOPIC, WINDOW);
    expect(moments.map((m) => `${m.ordinal}:${m.analysisState}:${m.analysisTc}`)).toEqual([
      '1:ABSENT:null', '2:OWN:2', '3:HELD:2', '4:OWN:4', '5:HELD:4', '6:OWN:6', '7:OWN:7', '8:HELD:7', '9:OWN:9', '10:OWN:10', '11:HELD:10', '12:OWN:12', '13:HELD:12', '14:OWN:14',
    ]);
    for (const m of moments) {
      const stage = stages.get(m.ordinal)!;
      const labels = [...new Set(stage.list.layers[0].labels.map((l) => l.text))].sort();
      expect({ ordinal: m.ordinal, labels }).toEqual({ ordinal: m.ordinal, labels: truthAt(MULTI_TOPIC, m.ordinal) });
      expect(marksOf(stage.list).threads.length).toBe(truthAt(MULTI_TOPIC, m.ordinal).length);
    }
    // The rename is never applied backwards; the earlier name is never shown after it.
    for (const m of moments) {
      const labels = stages.get(m.ordinal)!.list.layers.flatMap((l) => l.labels.map((x) => x.text));
      if (m.ordinal < 10) expect(labels).not.toContain(A1);
      else expect(labels).not.toContain(A0);
    }
    // The Readings (A develops at 7; the connection on B at 9) are on the stage from their positions, never before.
    expect(marksOf(stages.get(6)!.list).readings).toEqual([]);
    expect(marksOf(stages.get(8)!.list).readings).toHaveLength(1);
    expect(marksOf(stages.get(9)!.list).readings).toHaveLength(2);
    // The ABSENT interval is the empty stage — nothing fabricated for it.
    expect(marksOf(stages.get(1)!.list)).toEqual({ threads: [], readings: [] });
  });

  it('the camera represents each event at its own position: a return to A, A developing, a connection, the rename', async () => {
    const { scene } = await replayOf(MULTI_TOPIC, WINDOW);
    const A = `THREAD:${MULTI_TOPIC.topics[0].id}`; const B = `THREAD:${MULTI_TOPIC.topics[1].id}`;
    const shots = scene.plan.segments.map((s) => `${s.kind}#${s.source.ordinal}:${s.source.ids.map((id) => (id === A ? 'A' : id === B ? 'B' : id.startsWith('THREAD:') ? 'C' : 'R')).join(',')}`);
    expect(shots).toEqual([
      'APPROACH_TOPIC#2:A', 'APPROACH_TOPIC#4:B',
      'APPROACH_TOPIC#6:A', // BEFORE MAP-RECOVERY-01: no shot — the return to A was never on screen
      'REVEAL_CONNECTION#7:R', 'FOLLOW_CONNECTION#7:R', 'REVEAL_CONNECTION#9:R', 'FOLLOW_CONNECTION#9:R',
      'APPROACH_TOPIC#10:A', // BEFORE MAP-RECOVERY-01: no shot — the camera stayed on B, so «My job» was never on screen
      'FRAME_ESTABLISHED_TOPICS#12:C', 'CLOSING_OVERVIEW#14:',
    ]);
    // Every shot starts at or after its step's disclosure: the camera never anticipates an event.
    for (const s of scene.plan.segments) expect(s.t0).toBeGreaterThanOrEqual(s.source.atMs);
  });

  it('the frame draws the event\'s topic by name, inside the frame, at each position — and never a name the moment did not know', async () => {
    const { scene } = await replayOf(MULTI_TOPIC, WINDOW);
    // At rest, late in each message's window (as a person watching would see it).
    const atRest = (ordinal: number) => drawnNames(scene, (ordinal - 1) * WINDOW + 7000);
    expect(atRest(1)).toEqual([]);
    expect(atRest(2)).toEqual([A0]);
    expect(atRest(4)).toEqual([B0]);
    expect(atRest(6)).toEqual([A0]);
    expect(atRest(7)).toEqual([A0]);
    expect(atRest(9)).toEqual([B0]);
    expect(atRest(10)).toEqual([A1]);
    expect(atRest(11)).toEqual([A1]);
    for (const o of [12, 13, 14]) expect(atRest(o)).toEqual([A1, C0, B0].sort());
    // Every 250 ms of the whole Replay: what is drawn is a subset of what the moment's analysis knew (no hindsight).
    for (let t = 0; t <= scene.timeline.durationMs; t += 250) {
      const k = knowledgeAt(scene.timeline, t);
      const truth = k === null ? [] : truthAt(MULTI_TOPIC, k);
      for (const name of drawnNames(scene, t)) expect({ t, k, name, known: truth.includes(name) }).toEqual({ t, k, name, known: true });
    }
    expect(nameOf(MULTI_TOPIC, 0, 9)).toBe(A0);
    expect(nameOf(MULTI_TOPIC, 0, 10)).toBe(A1);
  });

  it('source first: no moment\'s analysis is drawn before its own message begins; the ABSENT message still plays', async () => {
    const { scene } = await replayOf(MULTI_TOPIC, WINDOW);
    for (const m of MULTI_TOPIC.moments) {
      const start = (m.ordinal - 1) * WINDOW;
      for (const t of [start - 1, start + 500, start + 1499]) {
        if (t < 0) continue;
        expect({ ordinal: m.ordinal, t, k: knowledgeAt(scene.timeline, t) }).not.toEqual({ ordinal: m.ordinal, t, k: m.ordinal });
      }
      expect(knowledgeAt(scene.timeline, start + 1500)).toBe(m.ordinal);
    }
    // The ABSENT first message is part of the timeline (its window plays), drawn as nothing.
    expect(scene.timeline.durationMs).toBe(MULTI_TOPIC.moments.length * WINDOW);
    expect(drawnNames(scene, 3000)).toEqual([]);
  });

  it('player / export parity and seek: the video\'s frames equal the player\'s, in any order (forward, backward, jumps)', async () => {
    const { scene } = await replayOf(MULTI_TOPIC, WINDOW);
    // A reveal mixing two stages, rests at B / the return to A / A's connection / the renamed A, the three-topic frame.
    const TIMES = [9_700, 31_000, 47_000, 55_000, 79_000, 95_000];
    const order = [5, 0, 4, 1, 3, 2]; // the export's executor, sought backwards and forwards with one store
    const draw = exporter(scene);
    const exported = new Map<number, Uint8Array>();
    for (const i of order) exported.set(TIMES[i], draw(TIMES[i]).px);
    for (const t of TIMES) {
      const player = await playerPixels(scene, t);
      expect({ t, ...compare(player, exported.get(t)!) }).toEqual({ t, differing: 0, max: 0 });
    }
    // In sequence, the same frames again: a seek draws what playing draws.
    const again = exporter(scene);
    for (const t of TIMES) expect({ t, ...compare(again(t).px, exported.get(t)!) }).toEqual({ t, differing: 0, max: 0 });
    // The comparison sees content: the renamed rest differs from the ABSENT opening.
    expect(compare(exported.get(79_000)!, draw(3_000).px).differing).toBeGreaterThan(500);
  });

  (OUT === undefined ? it.skip : it)('writes the export\'s frames (5 per second of the export schedule) for the MP4 and its inspection', async () => {
    const { scene } = await replayOf(MULTI_TOPIC, WINDOW);
    const dir = join(OUT!, 'multi-topic'); mkdirSync(dir, { recursive: true });
    const draw = exporter(scene);
    const index: string[] = ['frame,t_ms,video_s,knowledge,segment,drawn'];
    let n = 0;
    for (const frame of replayExportSchedule(scene)) {
      if (frame.index % 6 !== 0) continue;
      writeFileSync(join(dir, `f${String(n).padStart(5, '0')}.png`), draw(frame.t, frame.driftMs, true).png!);
      index.push([n, Math.round(frame.t), (frame.index / 30).toFixed(3), frame.facts.knowledge, frame.facts.segment ?? '', JSON.stringify(drawnNames(scene, frame.t))].join(','));
      n += 1;
    }
    writeFileSync(join(dir, 'index.csv'), index.join('\n'));
    expect(n).toBeGreaterThan(500);
  }, 3_600_000);
});

/** The thread–thread strands a stage's layer draws: a strand's wide stroke whose two ends are two drawn topics. */
function strandsOf(stage: ReplayMomentStage, rung = 0): string[] {
  const layer = stage.list.layers[rung];
  if (layer === undefined) return [];
  const threads = marksOf(stage.list).threads.map((id) => ({ id, at: markOf(stage.list, rung, id) })).filter((t) => t.at !== null);
  const endOf = (x: number, y: number) => threads.find((t) => Math.abs(t.at!.x - x) < 1e-6 && Math.abs(t.at!.y - y) < 1e-6)?.id;
  const out = new Set<string>();
  for (const set of layer.lines) {
    if (set.width !== 5) continue;
    for (let i = 0; i < set.data.length;) {
      const n = set.data[i];
      const a = endOf(set.data[i + 1], set.data[i + 2]); const b = endOf(set.data[i + 2 * n - 1], set.data[i + 2 * n]);
      if (a !== undefined && b !== undefined) out.add([a, b].sort().join('|'));
      i += 1 + 2 * n;
    }
  }
  return [...out].sort();
}
const letter = (id: string) => (id === `THREAD:${TOPIC_IDS.A}` ? 'A' : id === `THREAD:${TOPIC_IDS.B}` ? 'B' : id === `THREAD:${TOPIC_IDS.C}` ? 'C' : 'R');
const pairs = (list: readonly string[]) => list.map((p) => p.split('|').map(letter).join('–'));
const topicShot = (s: { kind: string; source: { ids: readonly string[] } }) => s.kind === 'REVEAL_CONNECTION' && s.source.ids.length > 0 && s.source.ids.every((id) => id.startsWith('THREAD:'));

describe('MAP-RECOVERY-01 FIX-2 / FIX-4: established topic relations, through the production Replay chain', () => {
  it('every moment carries exactly the relations known at its analysis TC — understood, corrected, withdrawn — and draws them as strands', async () => {
    const { moments, stages } = await replayOf(RELATED_TOPICS, WINDOW);
    const seen = moments.map((m) => {
      const stage = stages.get(m.ordinal)!;
      const tc = analysisTcOf(RELATED_TOPICS.moments[m.ordinal - 1]);
      const truth = tc === null ? [] : relationsAt(RELATED_TOPICS, tc).map((r) => `THREAD:${r.a}|THREAD:${r.b}`);
      expect({ ordinal: m.ordinal, relations: stage.relations.map((r) => `${r.a}|${r.b}`) }).toEqual({ ordinal: m.ordinal, relations: truth });
      // The strand is drawn on the WORLD rung and every deeper one, with no focus: the relation is on the map itself.
      for (let rung = 0; rung < stage.list.layers.length; rung += 1) expect({ ordinal: m.ordinal, rung, strands: strandsOf(stage, rung) }).toEqual({ ordinal: m.ordinal, rung, strands: truth });
      return `${m.ordinal}:${stage.relations.map((r) => `${pairs([`${r.a}|${r.b}`])[0]} ${r.kind}`).join(',')}`;
    });
    expect(seen).toEqual([
      '1:', '2:', '3:', '4:', '5:',
      '6:A–B RELATED', '7:A–B RELATED', '8:A–B RELATED', // understood at 6 (never before it)
      '9:A–B PART_OF', '10:A–B PART_OF', '11:A–B PART_OF', // corrected at 9
      '12:A–B PART_OF,A–C RELATED,B–C RELATED', '13:A–B PART_OF,A–C RELATED,B–C RELATED', // C and its two relations at once
      '14:A–C RELATED,B–C RELATED', // A–B withdrawn at 14: its strand is gone, never redrawn
    ]);
    // BEFORE: the same conversation as the map drew it before FIX-2 — no relation, no strand, at any moment.
    const before = await replayOf(MULTI_TOPIC, WINDOW);
    for (const stage of before.stages.values()) { expect(stage.relations).toEqual([]); expect(strandsOf(stage)).toEqual([]); }
  });

  it('a relation recorded before one of its topics was established is not drawn until that topic is (no hindsight, no leaked endpoint)', async () => {
    // The ledger knows B–C from 3, but C is established only at 12: until then the relation is not the moment's to show.
    const early: SyntheticHistory = { ...RELATED_TOPICS, name: 'relation recorded before its endpoint', relations: [[3, TOPIC_IDS.B, TOPIC_IDS.C, 'RELATED']] };
    const { stages } = await replayOf(early, WINDOW);
    for (const [ordinal, stage] of stages) {
      const expected = ordinal >= 12 ? [`THREAD:${TOPIC_IDS.B}|THREAD:${TOPIC_IDS.C}`] : [];
      expect({ ordinal, strands: strandsOf(stage), relations: stage.relations.length }).toEqual({ ordinal, strands: expected, relations: expected.length });
    }
  });

  it('the camera frames each relation change at its own position, after the topic shot; close-together events are delayed, never dropped', async () => {
    const { scene } = await replayOf(RELATED_TOPICS, WINDOW);
    const shots = scene.plan.segments.map((s) => `${s.kind}#${s.source.ordinal}:${s.source.ids.map(letter).join(',')}`);
    // DECLARED RE-ANCHOR (COSMOS-CAMERA-MOTION-UNIFICATION-01, RECOVERY-01 Task 7: FOLLOW to a related topic): A–B is
    // newly understood at 6 while the camera is aimed at A (its return shot), so after the reveal holds the camera follows
    // the relation to B at THREAD ('FOLLOW_CONNECTION#6:B'). That is the ONLY difference from the previous pin (the later
    // shots are the same, only delayed); the corrected (9), multi-relation (12) and withdrawn (14) changes do not follow.
    expect(shots).toEqual([
      'APPROACH_TOPIC#2:A', 'APPROACH_TOPIC#4:B',
      'APPROACH_TOPIC#6:A', 'REVEAL_CONNECTION#6:A,B', // the return to A, then A–B understood
      'FOLLOW_CONNECTION#6:B', // Task 7: the camera follows the newly understood relation to B
      'REVEAL_CONNECTION#7:R', 'FOLLOW_CONNECTION#7:R',
      'REVEAL_CONNECTION#9:A,B', 'REVEAL_CONNECTION#9:R', 'FOLLOW_CONNECTION#9:R', // A–B corrected, then B's connection
      'APPROACH_TOPIC#10:A',
      'FRAME_ESTABLISHED_TOPICS#12:C', 'REVEAL_CONNECTION#12:A,C,B', // C, then its two relations framed together
      'REVEAL_CONNECTION#14:A,B', // A–B withdrawn
      'CLOSING_OVERVIEW#14:',
    ]);
    // Sequential, never anticipating: each shot starts at or after its event's disclosure and after the previous shot ends.
    let free = 0;
    for (const s of scene.plan.segments) { expect(s.t0).toBeGreaterThanOrEqual(Math.max(s.source.atMs, free)); free = s.t1; }
    // Every relation change has its shot (none permanently omitted).
    for (const ordinal of [6, 9, 12, 14]) expect(scene.plan.segments.some((s) => topicShot(s) && s.source.ordinal === ordinal)).toBe(true);
    // BEFORE: no relation shot at all.
    const before = await replayOf(MULTI_TOPIC, WINDOW);
    expect(before.scene.plan.segments.filter(topicShot)).toEqual([]);
  });

  it('before / after on the video frames: identical until a relation is known; then the strand is in the pixels, player = export', async () => {
    const after = await replayOf(RELATED_TOPICS, WINDOW);
    const before = await replayOf(MULTI_TOPIC, WINDOW);
    const drawAfter = exporter(after.scene); const drawBefore = exporter(before.scene);
    // Moments 1–5: no relation known; the two videos are the same pixels.
    for (const t of [3_000, 15_000, 31_000, 38_000]) expect({ t, ...compare(drawAfter(t).px, drawBefore(t).px) }).toEqual({ t, differing: 0, max: 0 });
    // From the relation's disclosure the after-video differs (the strand, and the camera framing it).
    for (const t of [47_000, 71_000, 95_000, 111_000]) expect(compare(drawAfter(t).px, drawBefore(t).px).differing).toBeGreaterThan(200);
    // The player draws the same strands as the export.
    for (const t of [47_000, 71_000, 95_000, 111_000]) expect({ t, ...compare(await playerPixels(after.scene, t), drawAfter(t).px) }).toEqual({ t, differing: 0, max: 0 });
    if (OUT !== undefined) {
      const dir = join(OUT, 'relations-before-after'); mkdirSync(dir, { recursive: true });
      for (const t of [31_000, 47_000, 71_000, 95_000, 111_000]) {
        writeFileSync(join(dir, `before-${t}.png`), drawBefore(t, t, true).png!);
        writeFileSync(join(dir, `after-${t}.png`), drawAfter(t, t, true).png!);
      }
    }
  });

  (OUT === undefined ? it.skip : it)('writes the related-topics export frames (5 per second) for the MP4 with relations', async () => {
    const { scene } = await replayOf(RELATED_TOPICS, WINDOW);
    const dir = join(OUT!, 'related-topics'); mkdirSync(dir, { recursive: true });
    const draw = exporter(scene);
    const index: string[] = ['frame,t_ms,video_s,knowledge,segment,strands'];
    let n = 0;
    for (const frame of replayExportSchedule(scene)) {
      if (frame.index % 6 !== 0) continue;
      writeFileSync(join(dir, `f${String(n).padStart(5, '0')}.png`), draw(frame.t, frame.driftMs, true).png!);
      const k = frame.facts.knowledge === null ? null : scene.stages.get(frame.facts.knowledge)?.stage ?? null;
      index.push([n, Math.round(frame.t), (frame.index / 30).toFixed(3), frame.facts.knowledge, frame.facts.segment ?? '', JSON.stringify(k === null ? [] : pairs(strandsOf(k)).join(' '))].join(','));
      n += 1;
    }
    writeFileSync(join(dir, 'index.csv'), index.join('\n'));
    expect(n).toBeGreaterThan(500);
  }, 3_600_000);
});

describe('MAP-RECOVERY-01 M5: the single-topic control', () => {
  it('one topic for the whole conversation: one title on every frame is the truth, and it is always that topic\'s name', async () => {
    const { scene } = await replayOf(SINGLE_TOPIC, WINDOW);
    expect(scene.plan.segments.map((s) => `${s.kind}#${s.source.ordinal}`)).toEqual(['APPROACH_TOPIC#1', 'CLOSING_OVERVIEW#8']);
    for (let t = 0; t <= scene.timeline.durationMs; t += 500) {
      const drawn = drawnNames(scene, t);
      expect(drawn.length).toBeLessThanOrEqual(1);
      if (drawn.length === 1) expect(drawn).toEqual([A0]);
    }
    expect(drawnNames(scene, scene.timeline.durationMs - 1)).toEqual([A0]);
  });
});

describe('MAP-RECOVERY-01 M5: a long Replay comparable to the Product Owner\'s (893.5 s)', () => {
  const COUNT = 80; const LONG = 893_500 / COUNT; // ~11.2 s per message, as the QRE-01 call 2 export
  it('stalled analysis (cause A): one topic established early, every later moment HELD at it — one title for the whole video, truthfully', async () => {
    const history = stalledLongHistory(COUNT, 11);
    const { moments, scene } = await replayOf(history, LONG);
    expect(moments.filter((m) => m.analysisState === 'HELD')).toHaveLength(COUNT - 11);
    expect(scene.timeline.durationMs).toBeCloseTo(893_500, -1);
    let frames = 0; const seen = new Set<string>();
    for (const frame of replayExportSchedule(scene)) {
      frames += 1;
      if (frame.index % 150 === 0) for (const name of drawnNames(scene, frame.t)) seen.add(name);
    }
    expect(frames).toBe(Math.round(893_500 * 30 / 1000) + 60);
    expect([...seen]).toEqual([A0]);
  });

  it('the same length with the analysis kept up: every topic appears from its own position and the video does not stay on one title', async () => {
    const history = healthyLongHistory(COUNT);
    const { scene } = await replayOf(history, LONG);
    const firstSeen = new Map<string, number>();
    for (let t = 0; t <= scene.timeline.durationMs; t += 2000) {
      const k = knowledgeAt(scene.timeline, t);
      for (const name of drawnNames(scene, t)) {
        expect(k === null ? [] : truthAt(history, k)).toContain(name);
        if (!firstSeen.has(name)) firstSeen.set(name, t);
      }
    }
    expect([...firstSeen.keys()].sort()).toEqual([A0, C0, B0].sort());
    // Each first appears within its establishing message's window (+ the camera's approach), never before it.
    const third = Math.floor(COUNT / 3);
    for (const [name, sp] of [[A0, 2], [B0, third], [C0, 2 * third]] as const) {
      expect(firstSeen.get(name)!).toBeGreaterThanOrEqual((sp - 1) * LONG);
      expect(firstSeen.get(name)!).toBeLessThan(sp * LONG);
    }
  });

  (OUT === undefined ? it.skip : it)('writes sampled export frames of both long videos for inspection', async () => {
    for (const [name, history] of [['long-stalled', stalledLongHistory(COUNT, 11)], ['long-healthy', healthyLongHistory(COUNT)]] as const) {
      const { scene } = await replayOf(history, LONG);
      const dir = join(OUT!, name); mkdirSync(dir, { recursive: true });
      const draw = exporter(scene);
      const index: string[] = ['frame,t_ms,video_s,knowledge,drawn'];
      let n = 0;
      for (const frame of replayExportSchedule(scene)) {
        if (frame.index % 300 !== 0) continue; // one frame every 10 s of video
        writeFileSync(join(dir, `f${String(n).padStart(5, '0')}.png`), draw(frame.t, frame.driftMs, true).png!);
        index.push([n, Math.round(frame.t), (frame.index / 30).toFixed(3), frame.facts.knowledge, JSON.stringify(drawnNames(scene, frame.t))].join(','));
        n += 1;
      }
      writeFileSync(join(dir, 'index.csv'), index.join('\n'));
      expect(n).toBeGreaterThan(80);
    }
  }, 3_600_000);
});
