/**
 * S8B-07 CP2-A.2 CP-β.2 (the PO's Q-5) — the export renderer's JS side, against a stand-in worklet runtime: ONE runtime of
 * the export's own (never the UI runtime); each frame planned on the JS thread from the in-app scene (so its faces), sent
 * as a wire frame, drawn and read back on the worker; the worker's parts released after any draw still queued, and the
 * export's own paragraphs only then. What the worker draws is the executor's (the parity tests); this is the plumbing.
 */
import { prepareStage } from '../../cosmos/skia/prepare';
import { replayExportSchedule, type ReplayCosmosScene } from '../../replay-cosmos';
import { buildReplayCosmosTimeline, type ReplayCosmosMomentInput } from '../../replay-cosmos/timeline';
import { sceneOf } from '../../replay-cosmos/__fixtures__/synthetic-history';
import { createReplayWorkerRenderer, REPLAY_EXPORT_WORLD } from '../worker-renderer';

const mockCalls: string[] = [];
let mockQueue: Promise<unknown> = Promise.resolve();
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...a: unknown[]) => unknown, ...args: unknown[]) => fn(...args),
  createWorkletRuntime: (config: { name: string }) => { mockCalls.push(`runtime ${config.name}`); return { name: config.name }; },
  // A serial queue, as the worker runtime's: each job runs after the previous one.
  runOnRuntimeAsync: (runtime: { name: string }, fn: (...a: unknown[]) => unknown, ...args: unknown[]) => {
    const job = mockQueue.then(() => { mockCalls.push(`on ${runtime.name}: ${fn.name}`); return fn(...args); });
    mockQueue = job.catch(() => undefined);
    return job;
  },
}));
jest.mock('../frame-executor', () => ({
  ...jest.requireActual('../frame-executor'),
  drawReplayWireFrame: (_skia: unknown, _canvas: unknown, _store: unknown, frame: { labels: unknown[]; unit: number }) => { mockCalls.push(`draw labels=${frame.labels.length > 0} unit=${frame.unit}`); },
}));

const image = (texture = false) => ({ width: () => 1024, height: () => 1024, isTextureBacked: () => texture, makeNonTextureImage() { mockCalls.push('raster'); return this; }, dispose: () => { mockCalls.push('image disposed'); } });
const images = { deep: image(), gas: image(), veil: image(), atlas: image() } as never;
const moments: ReplayCosmosMomentInput[] = [1, 2, 3].map((ordinal) => ({ ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: (ordinal - 1) * 4000, availability: { kind: 'RECORDED', atMs: (ordinal - 1) * 4000 + 1500 } }));
const built = buildReplayCosmosTimeline(moments, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
if (!built.ok) throw new Error(built.reason);
const base = sceneOf(built.timeline);
const scene = (faces: ReplayCosmosScene['faces']): ReplayCosmosScene => ({
  ...base, typography: 'PLATFORM_CALIBRATED', faces,
  stages: new Map([...base.stages].map(([o, s]) => [o, { stage: s.stage, prepared: prepareStage(s.stage.list) }])),
  empty: { stage: base.empty.stage, prepared: prepareStage(base.empty.stage.list) },
});

// The setup's Skia stand-in, given an offscreen surface that reads back a frame's worth of pixels.
beforeAll(() => {
  const skia = jest.requireMock<Record<string, any>>('@shopify/react-native-skia');
  // The frame is read back on the worker as a raster image; the JS side copies it into its one buffer (`dest`).
  const frameImage = { readPixels: (_x: number, _y: number, info: { width: number; height: number }, dest: Uint8Array) => { mockCalls.push(`read ${info.width}x${info.height} into ${dest.byteLength}`); dest[0] += 1; return dest; }, dispose: () => { mockCalls.push('frame image disposed'); } };
  const snapshot = { makeNonTextureImage: () => { mockCalls.push('raster frame'); return frameImage; }, dispose: () => { mockCalls.push('snapshot disposed'); } };
  const canvas = { clear: () => { mockCalls.push('clear'); }, drawPicture: () => { mockCalls.push('play picture'); } };
  const surface = { getCanvas: () => canvas, makeImageSnapshot: () => snapshot, flush: () => { mockCalls.push('flush'); }, dispose: () => { mockCalls.push('surface disposed'); } };
  // The frame is recorded as a picture and played, as the app's on-screen Canvas does.
  const picture = { dispose: () => { mockCalls.push('picture disposed'); } };
  skia.Skia.PictureRecorder = () => ({ beginRecording: () => { mockCalls.push('record'); return {}; }, finishRecordingAsPicture: () => picture, dispose: () => { mockCalls.push('recorder disposed'); } });
  skia.Skia.Surface = { ...skia.Skia.Surface, MakeOffscreen: (w: number, h: number) => { mockCalls.push(`offscreen ${w}x${h}`); return surface; } };
});

beforeEach(() => { mockCalls.length = 0; });

describe('the export renderer: the frames drawn on a worklet runtime of the export\'s own', () => {
  it('one runtime, never the UI runtime; the plan made on the JS thread, drawn and read back on the worker', async () => {
    const r = createReplayWorkerRenderer(scene(null), images);
    const frames = [...replayExportSchedule(scene(null))].filter((f) => !f.reuse && f.t > 9000).slice(0, 2);
    const first = await r.draw(frames[0]); const n0 = first[0];
    const second = await r.draw(frames[1]);
    const bytes = REPLAY_EXPORT_WORLD.width * REPLAY_EXPORT_WORLD.scale * REPLAY_EXPORT_WORLD.height * REPLAY_EXPORT_WORLD.scale * 4;
    expect(second.byteLength).toBe(bytes);
    // One buffer for the export's life (HONOR: a typed array per frame was never collected): the same array, refilled.
    expect(second).toBe(first);
    expect(second[0]).toBe(n0 + 1);
    expect(mockCalls.filter((c) => c.startsWith('read '))).toEqual([`read 720x1280 into ${bytes}`, `read 720x1280 into ${bytes}`]);
    // Each frame's GPU snapshot and raster image are released as soon as they are read.
    expect(mockCalls.filter((c) => c === 'snapshot disposed')).toHaveLength(2);
    expect(mockCalls.filter((c) => c === 'frame image disposed')).toHaveLength(2);
    expect(mockCalls.filter((c) => c.startsWith('runtime'))).toEqual(['runtime qrx-render']);
    expect(mockCalls.filter((c) => c.startsWith('on '))).toEqual(['on qrx-render: begin', 'on qrx-render: drawOnWorker', 'on qrx-render: drawOnWorker']);
    expect(mockCalls).toContain('offscreen 720x1280');
    // The app's images are not textures: drawn as they are, never copied (a copy filtered up to 3 / 255 apart on HONOR).
    expect(mockCalls.filter((c) => c === 'raster')).toHaveLength(0);
    // Each frame is recorded, played onto the cleared surface (the app's path) and flushed before it is read back.
    const frameSteps = ['record', 'draw labels=true unit=1', 'recorder disposed', 'clear', 'play picture', 'picture disposed', 'flush'];
    expect(mockCalls.filter((c) => frameSteps.includes(c) || c.startsWith('draw'))).toEqual([...frameSteps, ...frameSteps]);
    // The calibration fallback: no faces, so the live weights in points (unit 1), as the in-app Replay draws them.
    expect(mockCalls.filter((c) => c.startsWith('draw'))).toEqual(['draw labels=true unit=1', 'draw labels=true unit=1']);
  });

  it('only a texture of another context is copied to raster', async () => {
    const r = createReplayWorkerRenderer(scene(null), { deep: image(true), gas: image(), veil: image(), atlas: image(true) } as never);
    await r.draw([...replayExportSchedule(scene(null))].find((f) => !f.reuse && f.t > 9000)!);
    expect(mockCalls.filter((c) => c === 'raster')).toHaveLength(2);
    r.dispose();
  });

  it('the in-app Replay\'s calibrated faces reach the export\'s frames (K1V\'s device-pixel unit)', async () => {
    const faces = { provider: null, families: ['a', 'b'], major: { latin: 600, arabic: 600 }, ordinary: { latin: 450, arabic: 450 }, latinAxes: [], arabicAxes: [], unit: 3, platform: 'android', density: 3 } as never;
    const r = createReplayWorkerRenderer(scene(faces), images);
    const frame = [...replayExportSchedule(scene(faces))].find((f) => !f.reuse && f.t > 9000)!;
    await r.draw(frame);
    expect(mockCalls.filter((c) => c.startsWith('draw'))).toEqual(['draw labels=true unit=3']);
  });

  it('dispose releases the worker\'s parts after a draw still queued, never the app\'s images, and refuses later draws', async () => {
    const r = createReplayWorkerRenderer(scene(null), images);
    const frame = [...replayExportSchedule(scene(null))][0];
    const drawing = r.draw(frame);
    r.dispose();
    await drawing;
    await mockQueue;
    const on = mockCalls.filter((c) => c.startsWith('on '));
    expect(on).toEqual(['on qrx-render: begin', 'on qrx-render: drawOnWorker', 'on qrx-render: end']);
    expect(mockCalls).toContain('surface disposed');
    expect(mockCalls).not.toContain('image disposed');
    await expect(r.draw(frame)).rejects.toThrow('DISPOSED');
  });
});
