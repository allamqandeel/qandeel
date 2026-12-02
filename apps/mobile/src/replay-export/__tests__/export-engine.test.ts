/**
 * S8B-07 CP2-A.2 CP-β.2 (record §22.10 – §22.11): the Replay video export engine against a fake encoder and renderer —
 * Live Voice first (D-5), the capability gate and heat (D-7), B′0 reuse, the causal schedule, the revalidation before
 * the commit (PRIV-02 / PRIV-03), nothing of a stopped export kept, and (the PO's Q-4 / Q-5) a stop that wins even
 * while a draw, a free encoder slot or the finish never returns. Synthetic history only.
 */
import { EXPORT_FPS, replayExportFrameCount, replayExportSchedule, type ReplayExportFrame } from '../../replay-cosmos';
import { buildReplayCosmosTimeline, UNRECORDED_AVAILABILITY, type ReplayCosmosMomentInput } from '../../replay-cosmos/timeline';
import { sceneOf } from '../../replay-cosmos/__fixtures__/synthetic-history';
import { REPLAY_EXPORT_STOP_THERMAL, REPLAY_EXPORT_VIDEO, startReplayVideoExport, type ReplayExportAudioPart, type ReplayExportPorts } from '../export-engine';
import type { ReplayExportFinish, ReplayExportNative, ReplayExportStopReason } from '../native';

const moments: ReplayCosmosMomentInput[] = [1, 2, 3, 4, 5, 6].map((ordinal) => ({
  ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: (ordinal - 1) * 4000,
  availability: ordinal % 2 === 0 ? UNRECORDED_AVAILABILITY : { kind: 'RECORDED' as const, atMs: (ordinal - 1) * 4000 + 1500 },
}));
const built = buildReplayCosmosTimeline(moments, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
if (!built.ok) throw new Error(built.reason);
const scene = sceneOf(built.timeline);
const schedule = [...replayExportSchedule(scene)];
const FRAMES = replayExportFrameCount(scene.timeline.durationMs);

/** A submitted frame: the drawn frame's pixels (its draw number, in byte 0) or a repeat of the last ones. */
interface Submitted { readonly kind: 'PIXELS' | 'REPEAT'; readonly drawn: number; readonly ptsUs: number }
interface Log { readonly calls: string[]; readonly frames: Submitted[]; readonly drawn: ReplayExportFrame[]; readonly audio: string[] }
const never = <T,>(): Promise<T> => new Promise<T>(() => undefined);
// CP-β.3: the server's audio in parts, each at its start on the video's timeline.
const AUDIO: readonly ReplayExportAudioPart[] = [
  { path: '/data/no_backup/replay-export/audio-000.m4a', startUs: 0 },
  { path: '/data/no_backup/replay-export/audio-001.m4a', startUs: 1_200_000_000 },
];
const BEGUN = '/data/no_backup/replay-export/audio-000.m4a|/data/no_backup/replay-export/audio-001.m4a @ 0|1200000000';

function harness(opts: {
  capable?: readonly string[]; thermalAt?: (n: number) => number; finishOk?: boolean; frameThrowsAt?: number; revalidate?: () => Promise<boolean>;
  onFrame?: (n: number) => void; drawHangsAt?: number; readyHangsAt?: number; finishHangs?: boolean; audio?: (folder: string) => Promise<readonly ReplayExportAudioPart[]>; audioPartsMuxed?: number;
} = {}) {
  // `audio` records where the audio port was asked to write, and what had happened before it was.
  const log: Log = { calls: [], frames: [], drawn: [], audio: [] };
  let live = false;
  const listeners = new Set<() => void>();
  const stops = new Set<(e: { readonly reason: ReplayExportStopReason }) => void>();
  let thermalReads = 0;
  let last = -1;
  let begun = 0;
  const submit = (kind: Submitted['kind'], drawn: number, ptsUs: number) => {
    if (opts.frameThrowsAt === log.frames.length) throw new Error('codec');
    log.frames.push({ kind, drawn, ptsUs });
    opts.onFrame?.(log.frames.length);
  };
  const finish = (): ReplayExportFinish => {
    const n = log.frames.length;
    return { ok: opts.finishOk ?? true, encoder: 'c2.fake.avc.encoder', framesIn: n, framesOut: n, videoBytes: 1, audioUnits: begun * 1000, primingDropped: begun, encoderDelay: begun > 0 ? 1024 : 0, audioRate: begun > 0 ? 48_000 : 0, audioParts: opts.audioPartsMuxed ?? begun, tailDropped: begun, error: opts.finishOk === false ? 'incomplete' : null, bytes: 1234, partialBytes: 1240, peakBytes: 2474 };
  };
  const native: ReplayExportNative = {
    capability: (w, h, d) => { log.calls.push(`capability ${w}x${h} ${d}`); const reasons = opts.capable ?? []; return { capable: reasons.length === 0, reasons, encoder: 'c2.fake.avc.encoder' }; },
    sweep: () => { log.calls.push('sweep'); return 0; },
    folder: () => '/data/no_backup/replay-export',
    thermal: () => { thermalReads += 1; return opts.thermalAt?.(log.frames.length) ?? 0; },
    fetchAudio: (url, _headers, part) => { log.calls.push(`fetchAudio ${url} ${part}`); return Promise.resolve(`/data/no_backup/replay-export/audio-00${part}.m4a`); },
    begin: (id, w, h, fps, br, gop, paths, starts) => { begun = paths.length; log.calls.push(`begin ${id} ${w}x${h}@${fps} ${br} ${gop} ${paths.join('|')} @ ${starts.join('|')}`); return { encoder: 'c2.fake.avc.encoder' }; },
    ready: () => (opts.readyHangsAt === log.frames.length ? never() : Promise.resolve()),
    frameRgba: (pixels, ptsUs) => { last = pixels[0]; submit('PIXELS', pixels[0], ptsUs); },
    repeat: (ptsUs) => submit('REPEAT', last, ptsUs),
    finish: () => { log.calls.push('finish'); return opts.finishHangs === true ? never() : Promise.resolve(finish()); },
    commit: () => { log.calls.push('commit'); return '/data/no_backup/replay-export/x.mp4'; },
    discard: () => { log.calls.push('discard'); return 0; },
    addListener: (_event, listener) => { stops.add(listener); return { remove: () => { stops.delete(listener); } }; },
  };
  const ports: ReplayExportPorts = {
    native,
    renderer: {
      draw: (f) => {
        if (opts.drawHangsAt === log.drawn.length) { log.drawn.push(f); return never(); }
        log.drawn.push(f);
        return Promise.resolve(Uint8Array.of(log.drawn.length % 256));
      },
      dispose: () => { log.calls.push('dispose'); },
    },
    liveCall: { isLive: () => live, subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; } },
    audio: (folder) => { log.audio.push(`${folder} after ${log.calls.join(', ')}`); return opts.audio === undefined ? Promise.resolve(AUDIO) : opts.audio(folder); },
    revalidate: async () => { log.calls.push('revalidate'); return opts.revalidate === undefined ? true : opts.revalidate(); },
    yieldToApp: () => Promise.resolve(),
  };
  const callStarts = () => { live = true; for (const l of [...listeners]) l(); };
  const nativeStops = (reason: ReplayExportStopReason) => { for (const s of [...stops]) s({ reason }); };
  return { log, ports, callStarts, nativeStops, setLive: (v: boolean) => { live = v; }, listeners, stops, thermalReads: () => thermalReads };
}
const request = { id: 'export-1', scene };
/** Lets every pending promise settle (the engine is then parked on whatever never returns). */
const settle = async () => { for (let i = 0; i < 50; i += 1) await Promise.resolve(); };

describe('the Replay video export engine', () => {
  it('encodes every scheduled frame at its constant-rate timestamp, repeats the last pixels exactly for an unchanged frame, and commits after the revalidation', async () => {
    const h = harness();
    const outcome = await startReplayVideoExport(request, h.ports).done;
    expect(outcome).toEqual({ kind: 'DONE', path: '/data/no_backup/replay-export/x.mp4', frames: FRAMES, reused: schedule.filter((f) => f.reuse).length, bytes: 1234, peakBytes: 2474, encoder: 'c2.fake.avc.encoder' });
    expect(h.log.calls[0]).toBe('sweep');
    expect(h.log.calls[1]).toBe(`capability 720x1280 ${scene.timeline.durationMs}`);
    expect(h.log.calls[2]).toBe(`begin export-1 720x1280@${EXPORT_FPS} 8000000 10 ${BEGUN}`);
    expect(h.log.calls.slice(3)).toEqual(['finish', 'revalidate', 'commit', 'dispose']);
    expect(h.log.frames).toHaveLength(FRAMES);
    h.log.frames.forEach((f, i) => expect(f.ptsUs).toBe(Math.round((i * 1e6) / EXPORT_FPS)));
    // B′0: a reused frame is never drawn; the encoder repeats the pixels drawn last.
    expect(h.log.drawn.map((f) => f.index)).toEqual(schedule.filter((f) => !f.reuse).map((f) => f.index));
    schedule.forEach((f, i) => {
      expect(h.log.frames[i].kind).toBe(f.reuse && i > 0 ? 'REPEAT' : 'PIXELS');
      if (f.reuse && i > 0) expect(h.log.frames[i].drawn).toBe(h.log.frames[i - 1].drawn);
    });
    expect(schedule.some((f) => f.reuse)).toBe(true);
    expect(h.listeners.size).toBe(0);
    expect(h.stops.size).toBe(0);
    expect(REPLAY_EXPORT_VIDEO).toEqual({ width: 720, height: 1280, fps: 30, bitrateCeiling: 8_000_000, iframeSec: 10 });
  });

  it('D-5: no export starts during a live call — nothing is begun', async () => {
    const h = harness();
    h.setLive(true);
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'REFUSED', reasons: ['LIVE_CALL'] });
    expect(h.log.calls).toEqual(['dispose']);
    expect(h.listeners.size).toBe(0);
    expect(h.stops.size).toBe(0);
  });

  it('D-5: a call that begins stops the export at the next frame, deletes everything, and never commits', async () => {
    const h = harness({ onFrame: (n) => { if (n === 100) h.callStarts(); } });
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'CANCELLED', cause: 'LIVE_CALL' });
    expect(h.log.frames).toHaveLength(100);
    expect(h.log.calls.slice(3)).toEqual(['discard', 'dispose']);
  });

  it('D-5 (Q-5): a call stops the export while a draw never returns — the call never waits on the renderer', async () => {
    const h = harness({ drawHangsAt: 7 });
    const run = startReplayVideoExport(request, h.ports);
    for (let i = 0; i < 40; i += 1) await settle();
    expect(h.log.drawn).toHaveLength(8);
    h.callStarts();
    expect(await run.done).toEqual({ kind: 'CANCELLED', cause: 'LIVE_CALL' });
    expect(h.log.calls.slice(3)).toEqual(['discard', 'dispose']);
  });

  it('D-5 (Q-5): a call stops the export while the encode end never returns — the call never waits on the encoder', async () => {
    const h = harness({ finishHangs: true });
    const run = startReplayVideoExport(request, h.ports);
    for (let i = 0; i < 2000 && !h.log.calls.includes('finish'); i += 1) await settle();
    expect(h.log.calls.slice(3)).toEqual(['finish']);
    h.callStarts();
    expect(await run.done).toEqual({ kind: 'CANCELLED', cause: 'LIVE_CALL' });
    expect(h.log.calls.slice(3)).toEqual(['finish', 'discard', 'dispose']);
  });

  it('D-5: a call that begins while the server re-checks still wins: no commit', async () => {
    const h = harness({ revalidate: async () => { h.callStarts(); return true; } });
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'CANCELLED', cause: 'LIVE_CALL' });
    expect(h.log.calls.slice(3)).toEqual(['finish', 'revalidate', 'discard', 'dispose']);
  });

  it('the server audio is fetched into the export folder only after its sweep and the capability check, and begins the encode', async () => {
    const h = harness();
    expect((await startReplayVideoExport(request, h.ports).done).kind).toBe('DONE');
    expect(h.log.audio).toEqual([`/data/no_backup/replay-export after sweep, capability 720x1280 ${scene.timeline.durationMs}`]);
    expect(h.log.calls[2]).toBe(`begin export-1 720x1280@${EXPORT_FPS} 8000000 10 ${BEGUN}`);
    const silent = harness({ audio: () => Promise.resolve([]) });
    expect((await startReplayVideoExport(request, silent.ports).done).kind).toBe('DONE');
    expect(silent.log.calls[2]).toBe(`begin export-1 720x1280@${EXPORT_FPS} 8000000 10  @ `);
  });

  it('D-5 (Q-5): a call stops the export while its audio is still being fetched — nothing is begun, the folder is emptied', async () => {
    const h = harness({ audio: () => never() });
    const run = startReplayVideoExport(request, h.ports);
    for (let i = 0; i < 2000 && h.log.audio.length === 0; i += 1) await settle();
    h.callStarts();
    expect(await run.done).toEqual({ kind: 'CANCELLED', cause: 'LIVE_CALL' });
    expect(h.log.calls.slice(2)).toEqual(['discard', 'dispose']);
  });

  it('CP-β.3: every audio part must be muxed — an encode that muxed fewer parts is never committed', async () => {
    const h = harness({ audioPartsMuxed: 1 });
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'FAILED', reason: 'AUDIO' });
    expect(h.log.calls.slice(3)).toEqual(['finish', 'discard', 'dispose']);
  });

  it('an audio fetch that fails fails the export before anything is encoded, and empties the folder', async () => {
    const h = harness({ audio: () => Promise.reject(new Error('network')) });
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'FAILED', reason: 'AUDIO' });
    expect(h.log.calls.slice(2)).toEqual(['discard', 'dispose']);
  });

  it('MAP-RECOVERY-01 FIX-1: the audio\'s own bounded word is kept beside AUDIO; anything else is not', async () => {
    const worded = harness({ audio: () => Promise.reject(new Error('REPLAY_EXPORT_AUDIO_FAILED')) });
    expect(await startReplayVideoExport(request, worded.ports).done).toEqual({ kind: 'FAILED', reason: 'AUDIO', detail: 'REPLAY_EXPORT_AUDIO_FAILED' });
    const other = harness({ audio: () => Promise.reject(new Error('network 10.0.0.1 down')) });
    expect(await startReplayVideoExport(request, other.ports).done).toEqual({ kind: 'FAILED', reason: 'AUDIO' });
  });

  it('D-7: an incapable phone is refused with every reason, before anything is begun', async () => {
    const h = harness({ capable: ['NO_HARDWARE_ENCODER', 'LOW_STORAGE'] });
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'REFUSED', reasons: ['NO_HARDWARE_ENCODER', 'LOW_STORAGE'] });
    expect(h.log.calls).toEqual(['sweep', `capability 720x1280 ${scene.timeline.durationMs}`, 'dispose']);
  });

  it('D-7: SEVERE heat stops the export within a second of video and deletes it', async () => {
    const h = harness({ thermalAt: (n) => (n >= 60 ? REPLAY_EXPORT_STOP_THERMAL : 2) });
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'CANCELLED', cause: 'THERMAL' });
    expect(h.log.frames).toHaveLength(60);
    expect(h.log.calls.slice(3)).toEqual(['discard', 'dispose']);
  });

  it('Q-4: the native watchdog stops a stalled export — heat, or no progress — while a draw, a slot or the finish never returns', async () => {
    // Each case is stopped only once the engine is parked on what never returns (the draw, the slot, the finish).
    const cases: [Parameters<typeof harness>[0], (log: Log) => boolean, ReplayExportStopReason, unknown][] = [
      [{ drawHangsAt: 3 }, (log) => log.drawn.length > 3, 'THERMAL', { kind: 'CANCELLED', cause: 'THERMAL' }],
      [{ drawHangsAt: 3 }, (log) => log.drawn.length > 3, 'STALL', { kind: 'FAILED', reason: 'STALL' }],
      [{ readyHangsAt: 5 }, (log) => log.frames.length === 5, 'STALL', { kind: 'FAILED', reason: 'STALL' }],
      [{ finishHangs: true }, (log) => log.calls.includes('finish'), 'ENCODER', { kind: 'FAILED', reason: 'ENCODER' }],
    ];
    for (const [opts, parked, reason, outcome] of cases) {
      const h = harness(opts);
      const run = startReplayVideoExport(request, h.ports);
      for (let i = 0; i < 2000 && !parked(h.log); i += 1) await settle();
      expect(parked(h.log)).toBe(true);
      for (let i = 0; i < 4; i += 1) await settle();
      h.nativeStops(reason);
      expect(await run.done).toEqual(outcome);
      expect(h.log.calls.at(-2)).toBe('discard');
      expect(h.log.calls.at(-1)).toBe('dispose');
      expect(h.log.calls).not.toContain('commit');
      expect(h.stops.size).toBe(0);
    }
  });

  it('the person may cancel at any frame; nothing is kept', async () => {
    let run: ReturnType<typeof startReplayVideoExport> | undefined;
    const h = harness({ onFrame: (n) => { if (n === 10) run!.cancel(); } });
    run = startReplayVideoExport(request, h.ports);
    expect(await run.done).toEqual({ kind: 'CANCELLED', cause: 'USER' });
    expect(h.log.frames).toHaveLength(10);
    expect(h.log.calls.slice(3)).toEqual(['discard', 'dispose']);
  });

  it('PRIV-02 / PRIV-03: a refused or failed revalidation deletes everything (REVOKED)', async () => {
    for (const revalidate of [async () => false, async () => { throw new Error('offline'); }]) {
      const h = harness({ revalidate });
      expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'REVOKED' });
      expect(h.log.calls.slice(3)).toEqual(['finish', 'revalidate', 'discard', 'dispose']);
    }
  });

  it('an encode that did not end cleanly, or an encoder failure mid-way, is FAILED and deleted', async () => {
    const a = harness({ finishOk: false });
    expect(await startReplayVideoExport(request, a.ports).done).toEqual({ kind: 'FAILED', reason: 'incomplete' });
    expect(a.log.calls.slice(3)).toEqual(['finish', 'discard', 'dispose']);
    const b = harness({ frameThrowsAt: 5 });
    expect(await startReplayVideoExport(request, b.ports).done).toEqual({ kind: 'FAILED', reason: 'ENGINE' });
    expect(b.log.calls.slice(3)).toEqual(['discard', 'dispose']);
  });

  it('heat is read once per second of video, never per frame', async () => {
    const h = harness();
    await startReplayVideoExport(request, h.ports).done;
    expect(h.thermalReads()).toBe(Math.ceil(FRAMES / EXPORT_FPS));
  });
});
