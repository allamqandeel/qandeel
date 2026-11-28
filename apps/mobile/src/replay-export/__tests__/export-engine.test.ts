/**
 * S8B-07 CP2-A.2 CP-β.2 (record §22.10): the Replay video export engine against a fake encoder and renderer — Live Voice
 * first (D-5), the capability gate and heat (D-7), B′0 reuse, the causal schedule, the revalidation before the commit
 * (PRIV-02 / PRIV-03), and nothing of a stopped export kept. Synthetic history only.
 */
import { EXPORT_FPS, replayExportFrameCount, replayExportSchedule, type ReplayExportFrame } from '../../replay-cosmos';
import { buildReplayCosmosTimeline, UNRECORDED_AVAILABILITY, type ReplayCosmosMomentInput } from '../../replay-cosmos/timeline';
import { sceneOf } from '../../replay-cosmos/__fixtures__/synthetic-history';
import { REPLAY_EXPORT_STOP_THERMAL, REPLAY_EXPORT_VIDEO, startReplayVideoExport, type ReplayExportPorts } from '../export-engine';
import type { ReplayExportNative } from '../native';

const moments: ReplayCosmosMomentInput[] = [1, 2, 3, 4, 5, 6].map((ordinal) => ({
  ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: (ordinal - 1) * 4000,
  availability: ordinal % 2 === 0 ? UNRECORDED_AVAILABILITY : { kind: 'RECORDED' as const, atMs: (ordinal - 1) * 4000 + 1500 },
}));
const built = buildReplayCosmosTimeline(moments, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
if (!built.ok) throw new Error(built.reason);
const scene = sceneOf(built.timeline);
const schedule = [...replayExportSchedule(scene)];
const FRAMES = replayExportFrameCount(scene.timeline.durationMs);

interface Log { readonly calls: string[]; readonly frames: { texture: number; ptsUs: number }[]; readonly drawn: ReplayExportFrame[] }

function harness(opts: { capable?: readonly string[]; thermalAt?: (n: number) => number; finishOk?: boolean; frameThrowsAt?: number; revalidate?: () => Promise<boolean>; onFrame?: (n: number) => void } = {}) {
  const log: Log = { calls: [], frames: [], drawn: [] };
  let live = false;
  const listeners = new Set<() => void>();
  let thermalReads = 0;
  const native: ReplayExportNative = {
    capability: (w, h, d) => { log.calls.push(`capability ${w}x${h} ${d}`); const reasons = opts.capable ?? []; return { capable: reasons.length === 0, reasons, encoder: 'c2.fake.avc.encoder' }; },
    sweep: () => { log.calls.push('sweep'); return 0; },
    folder: () => '/data/no_backup/replay-export',
    thermal: () => { thermalReads += 1; return opts.thermalAt?.(log.frames.length) ?? 0; },
    begin: (id, w, h, fps, br, gop, audio) => { log.calls.push(`begin ${id} ${w}x${h}@${fps} ${br} ${gop} ${audio}`); return { encoder: 'c2.fake.avc.encoder' }; },
    frame: (texture, ptsUs) => {
      if (opts.frameThrowsAt === log.frames.length) throw new Error('codec');
      log.frames.push({ texture, ptsUs });
      opts.onFrame?.(log.frames.length);
    },
    finish: () => { log.calls.push('finish'); const n = log.frames.length; return { ok: opts.finishOk ?? true, encoder: 'c2.fake.avc.encoder', framesIn: n, framesOut: n, videoBytes: 1, audioUnits: 0, primingDropped: 0, encoderDelay: 0, audioRate: 0, error: opts.finishOk === false ? 'incomplete' : null, bytes: 1234 }; },
    commit: () => { log.calls.push('commit'); return '/data/no_backup/replay-export/x.mp4'; },
    discard: () => { log.calls.push('discard'); return 0; },
  };
  let texture = 100;
  const ports: ReplayExportPorts = {
    native,
    renderer: { draw: (f) => { log.drawn.push(f); texture += 1; return texture; }, dispose: () => { log.calls.push('dispose'); } },
    liveCall: { isLive: () => live, subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; } },
    revalidate: async () => { log.calls.push('revalidate'); return opts.revalidate === undefined ? true : opts.revalidate(); },
    yieldToApp: () => Promise.resolve(),
  };
  const callStarts = () => { live = true; for (const l of [...listeners]) l(); };
  return { log, ports, callStarts, setLive: (v: boolean) => { live = v; }, listeners, thermalReads: () => thermalReads };
}
const request = { id: 'export-1', scene, audioPath: '/data/no_backup/replay-export/audio.m4a' };

describe('the Replay video export engine', () => {
  it('encodes every scheduled frame at its constant-rate timestamp, resubmits the previous texture for an unchanged frame, and commits after the revalidation', async () => {
    const h = harness();
    const outcome = await startReplayVideoExport(request, h.ports).done;
    expect(outcome).toEqual({ kind: 'DONE', path: '/data/no_backup/replay-export/x.mp4', frames: FRAMES, reused: schedule.filter((f) => f.reuse).length, bytes: 1234, encoder: 'c2.fake.avc.encoder' });
    expect(h.log.calls[0]).toBe('sweep');
    expect(h.log.calls[1]).toBe(`capability 720x1280 ${scene.timeline.durationMs}`);
    expect(h.log.calls[2]).toBe(`begin export-1 720x1280@${EXPORT_FPS} 8000000 10 /data/no_backup/replay-export/audio.m4a`);
    expect(h.log.calls.slice(3)).toEqual(['finish', 'revalidate', 'commit', 'dispose']);
    expect(h.log.frames).toHaveLength(FRAMES);
    h.log.frames.forEach((f, i) => expect(f.ptsUs).toBe(Math.round((i * 1e6) / EXPORT_FPS)));
    // B′0: a reused frame is never drawn; it carries the texture drawn last.
    expect(h.log.drawn.map((f) => f.index)).toEqual(schedule.filter((f) => !f.reuse).map((f) => f.index));
    schedule.forEach((f, i) => { if (f.reuse) expect(h.log.frames[i].texture).toBe(h.log.frames[i - 1].texture); else if (i > 0) expect(h.log.frames[i].texture).not.toBe(h.log.frames[i - 1].texture); });
    expect(schedule.some((f) => f.reuse)).toBe(true);
    expect(h.listeners.size).toBe(0);
    expect(REPLAY_EXPORT_VIDEO).toEqual({ width: 720, height: 1280, fps: 30, bitrateCeiling: 8_000_000, iframeSec: 10 });
  });

  it('D-5: no export starts during a live call — nothing is begun', async () => {
    const h = harness();
    h.setLive(true);
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'REFUSED', reasons: ['LIVE_CALL'] });
    expect(h.log.calls).toEqual(['dispose']);
    expect(h.listeners.size).toBe(0);
  });

  it('D-5: a call that begins stops the export at the next frame, deletes everything, and never commits', async () => {
    const h = harness({ onFrame: (n) => { if (n === 100) h.callStarts(); } });
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'CANCELLED', cause: 'LIVE_CALL' });
    expect(h.log.frames).toHaveLength(100);
    expect(h.log.calls.slice(3)).toEqual(['discard', 'dispose']);
  });

  it('D-5: a call that begins while the server re-checks still wins: no commit', async () => {
    const h = harness({ revalidate: async () => { h.callStarts(); return true; } });
    expect(await startReplayVideoExport(request, h.ports).done).toEqual({ kind: 'CANCELLED', cause: 'LIVE_CALL' });
    expect(h.log.calls.slice(3)).toEqual(['finish', 'revalidate', 'discard', 'dispose']);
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
