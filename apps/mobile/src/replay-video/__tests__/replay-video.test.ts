/**
 * S8B-07 CP2-B G-1 (0207 section 10b; the PO's "G-1 FINAL AUTHORIZATION" and the order to wire «إنشاء فيديو» end to end,
 * 2026-11-30) — the creator's own video path on the phone:
 *   the API client asks exactly the four routes through the authorized seam and decodes every answer EXACTLY (a non-2xx
 *   answer or no network is UNKNOWN, never guessed at); PUBLISH alone carries the confirmation;
 *   the controller offers «إنشاء فيديو» only on the server's hint for THIS finalized version and a phone that can export;
 *   the press prepares the DOWNLOAD package alone (no consent to share or publish), a live call stops it before anything
 *   is asked, the export's audio is released whatever the outcome, and DONE hands the one working copy to the sheet,
 *   whose SHARE / PUBLISH packages, publication and «إلغاء النشر» are G-1's own routes (never the bytes-only delete).
 * The engine and the sheet's controller are their own suites' (export-engine, replay-distribution); here they are
 * replaced at their module boundary to observe what the video controller hands them.
 */
import { createReplayVideoApi, decodeVideoAvailability, decodeVideoPackage, decodeVideoPublish, decodeVideoUnpublish, type ReplayVideoApi, type ReplayVideoAvailability } from '../video-api';
import { createReplayVideoController, mintReplayVideoFileId, type ReplayVideoPorts } from '../video-controller';
import type { ReplayVideoScene } from '../scene';
import type { ReplayDistributionPorts } from '../../replay-distribution/controller';
import type { ReplayExportOutcome } from '../../replay-export';
import { replayExportFrameCount } from '../../replay-cosmos';

const mockStart = jest.fn();
jest.mock('../../replay-export', () => ({ ...jest.requireActual('../../replay-export'), startReplayVideoExport: (...args: unknown[]) => mockStart(...args) }));
const mockDistribution = jest.fn();
jest.mock('../../replay-distribution/controller', () => ({
  ...jest.requireActual('../../replay-distribution/controller'),
  createReplayDistribution: (...args: unknown[]) => mockDistribution(...args),
}));

const R = 'aaaaaaaa-0000-4000-8000-000000000001';
const V = 'bbbbbbbb-0000-4000-8000-000000000002';
const P = 'cccccccc-0000-4000-8000-000000000003';
const S = 'dddddddd-0000-4000-8000-000000000004';
const flush = async () => { for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setImmediate(resolve)); };

describe('G-1: the exact decoders', () => {
  it('the hint: exactly its three keys (REPLAY-DIST-01 M-2c: the truthful publish state); sharing or publishing never without creating', () => {
    // REPLAY-DIST-01 M-2c (0208): the truthful hint v2 - each publication state exactly as the API answers it.
    for (const state of ['AVAILABLE', 'PUBLIC_PUBLICATION_NOT_OPEN', 'NOT_AVAILABLE'] as const) {
      expect(decodeVideoAvailability({ createAvailable: true, shareAvailable: true, publishState: state })).toEqual({ create: true, share: true, publish: state });
    }
    expect(decodeVideoAvailability({ createAvailable: false, shareAvailable: false, publishState: 'NOT_AVAILABLE' })).toEqual({ create: false, share: false, publish: 'NOT_AVAILABLE' });
    expect(decodeVideoAvailability({ createAvailable: false, shareAvailable: true, publishState: 'NOT_AVAILABLE' })).toBeNull();
    expect(decodeVideoAvailability({ createAvailable: false, shareAvailable: false, publishState: 'AVAILABLE' })).toBeNull();
    expect(decodeVideoAvailability({ createAvailable: false, shareAvailable: false, publishState: 'PUBLIC_PUBLICATION_NOT_OPEN' })).toBeNull();
    expect(decodeVideoAvailability({ createAvailable: true, shareAvailable: false, publishState: 'NOT_AVAILABLE', extra: 1 })).toBeNull();
    expect(decodeVideoAvailability({ createAvailable: 'true', shareAvailable: false, publishState: 'NOT_AVAILABLE' })).toBeNull();
    expect(decodeVideoAvailability({ createAvailable: true, shareAvailable: false, publishState: 'OPEN' })).toBeNull();
    expect(decodeVideoAvailability({ createAvailable: true, shareAvailable: false, publishState: true })).toBeNull();
    // The v1 shape is not the v2 hint: refused, never read as "not open".
    expect(decodeVideoAvailability({ createAvailable: true, shareAvailable: true, publishAvailable: false })).toBeNull();
    expect(decodeVideoAvailability(null)).toBeNull();
  });

  it('a package: its own destination only, the id lower-cased; a refusal is one bounded word; anything else is UNKNOWN', () => {
    expect(decodeVideoPackage({ outcome: 'PREPARED', packageId: P.toUpperCase(), destination: 'DOWNLOAD' }, 'DOWNLOAD')).toEqual({ kind: 'PACKAGE', packageId: P, again: false });
    expect(decodeVideoPackage({ outcome: 'ALREADY_PREPARED', packageId: P, destination: 'SHARE_EXTERNALLY' }, 'SHARE_EXTERNALLY')).toEqual({ kind: 'PACKAGE', packageId: P, again: true });
    expect(decodeVideoPackage({ outcome: 'PREPARED', packageId: P, destination: 'PUBLISH_TO_PUBLIC_WORLD' }, 'DOWNLOAD')).toEqual({ kind: 'UNKNOWN' });
    expect(decodeVideoPackage({ outcome: 'PREPARED', packageId: 'x', destination: 'DOWNLOAD' }, 'DOWNLOAD')).toEqual({ kind: 'UNKNOWN' });
    for (const word of ['NOT_AVAILABLE_NOW', 'SOURCE_CHANGED', 'COMMAND_CONFLICT'] as const) expect(decodeVideoPackage({ outcome: word }, 'DOWNLOAD')).toEqual({ kind: 'REFUSED', word });
    expect(decodeVideoPackage({ outcome: 'VIDEO_NOT_ATTACHED' }, 'DOWNLOAD')).toEqual({ kind: 'UNKNOWN' });
    expect(decodeVideoPackage({ outcome: 'NOT_AVAILABLE_NOW', packageId: null }, 'DOWNLOAD')).toEqual({ kind: 'UNKNOWN' });
  });

  it('publication and withdrawal: the same package only; their own refusal words', () => {
    expect(decodeVideoPublish({ outcome: 'PUBLISHED', packageId: P }, P.toUpperCase())).toEqual({ kind: 'PUBLISHED', again: false });
    expect(decodeVideoPublish({ outcome: 'ALREADY_PUBLISHED', packageId: P }, P)).toEqual({ kind: 'PUBLISHED', again: true });
    expect(decodeVideoPublish({ outcome: 'PUBLISHED', packageId: S }, P)).toEqual({ kind: 'UNKNOWN' });
    expect(decodeVideoPublish({ outcome: 'VIDEO_NOT_ATTACHED' }, P)).toEqual({ kind: 'REFUSED', word: 'VIDEO_NOT_ATTACHED' });
    expect(decodeVideoUnpublish({ outcome: 'UNPUBLISHED', packageId: P }, P)).toEqual({ kind: 'UNPUBLISHED', again: false });
    expect(decodeVideoUnpublish({ outcome: 'ALREADY_UNPUBLISHED', packageId: P }, P)).toEqual({ kind: 'UNPUBLISHED', again: true });
    expect(decodeVideoUnpublish({ outcome: 'SOURCE_CHANGED' }, P)).toEqual({ kind: 'UNKNOWN' });
    expect(decodeVideoUnpublish({ outcome: 'COMMAND_CONFLICT' }, P)).toEqual({ kind: 'REFUSED', word: 'COMMAND_CONFLICT' });
  });
});

describe('G-1: the API client', () => {
  function server(answer: (url: string, init: { method?: string; body?: string }) => { status: number; body?: unknown } | Error) {
    const asked: { url: string; method: string | undefined; body: unknown; headers: Record<string, string> | undefined }[] = [];
    const api = createReplayVideoApi({
      baseUrl: 'https://api.test',
      fetch: async (url, init) => {
        asked.push({ url, method: init?.method, body: init?.body === undefined ? undefined : JSON.parse(init.body), headers: init?.headers });
        const a = answer(url, init ?? {});
        if (a instanceof Error) throw a;
        return { ok: a.status >= 200 && a.status < 300, status: a.status, json: async () => a.body };
      },
    });
    return { api, asked };
  }

  it('asks exactly the four routes; the identity is the seam\'s, never a field; only PUBLISH carries the confirmation', async () => {
    const { api, asked } = server((url) => url.endsWith('/video') ? { status: 200, body: { createAvailable: true, shareAvailable: false, publishState: 'NOT_AVAILABLE' } }
      : url.endsWith('/video-packages') ? { status: 200, body: { outcome: 'PREPARED', packageId: P, destination: 'DOWNLOAD' } }
        : url.endsWith('/publish') ? { status: 200, body: { outcome: 'PUBLISHED', packageId: P } } : { status: 200, body: { outcome: 'UNPUBLISHED', packageId: P } });
    expect(await api.availability(R, V)).toEqual({ create: true, share: false, publish: 'NOT_AVAILABLE' });
    expect(await api.prepare('c1', R, V, 'DOWNLOAD')).toEqual({ kind: 'PACKAGE', packageId: P, again: false });
    await api.prepare('c2', R, V, 'PUBLISH_TO_PUBLIC_WORLD');
    expect(await api.publish('c3', P)).toEqual({ kind: 'PUBLISHED', again: false });
    expect(await api.unpublish('c4', P)).toEqual({ kind: 'UNPUBLISHED', again: false });
    expect(asked.map(({ url, method, body }) => [method, url, body])).toEqual([
      ['GET', `https://api.test/replay/${R}/versions/${V}/video`, undefined],
      ['POST', `https://api.test/replay/${R}/versions/${V}/video-packages`, { commandId: 'c1', destination: 'DOWNLOAD' }],
      ['POST', `https://api.test/replay/${R}/versions/${V}/video-packages`, { commandId: 'c2', destination: 'PUBLISH_TO_PUBLIC_WORLD', confirmed: true }],
      ['POST', `https://api.test/replay/video-packages/${P}/publish`, { commandId: 'c3' }],
      ['POST', `https://api.test/replay/video-packages/${P}/unpublish`, { commandId: 'c4' }],
    ]);
    for (const { headers, body } of asked) {
      expect(Object.keys(headers ?? {}).map((k) => k.toLowerCase())).not.toContain('authorization');
      expect(JSON.stringify(body ?? {})).not.toMatch(/user|owner|token/iu);
    }
  });

  it('a non-2xx answer or no network is no answer (UNKNOWN / null): never guessed at', async () => {
    const failing = server(() => ({ status: 409, body: { outcome: 'PUBLISHED', packageId: P } }));
    expect(await failing.api.publish('c', P)).toEqual({ kind: 'UNKNOWN' });
    expect(await failing.api.availability(R, V)).toBeNull();
    const offline = server(() => new Error('offline'));
    expect(await offline.api.unpublish('c', P)).toEqual({ kind: 'UNKNOWN' });
    expect(await offline.api.prepare('c', R, V, 'DOWNLOAD')).toEqual({ kind: 'UNKNOWN' });
  });
});

describe('G-1: «إنشاء فيديو» — the video controller', () => {
  beforeEach(() => { mockStart.mockReset(); mockDistribution.mockReset(); });

  function harness(over: { hint?: ReplayVideoAvailability | null; native?: boolean; live?: boolean;
    prepare?: (destination: string) => unknown; outcome?: ReplayExportOutcome; capable?: boolean; cancelHangs?: boolean } = {}) {
    const log: string[] = [];
    let live = over.live ?? false;
    let seq = 0;
    const api: ReplayVideoApi = {
      availability: jest.fn(async () => (over.hint === undefined ? { create: true, share: true, publish: 'AVAILABLE' as const } : over.hint)),
      prepare: jest.fn(async (commandId: string, _r: string, _v: string, destination: string) => {
        log.push(`prepare ${destination} ${commandId}`);
        return (over.prepare?.(destination) ?? { kind: 'PACKAGE', packageId: P, again: false }) as never;
      }),
      publish: jest.fn(async (commandId: string, packageId: string) => { log.push(`publish ${packageId} ${commandId}`); return { kind: 'REFUSED', word: 'VIDEO_NOT_ATTACHED' } as const; }),
      unpublish: jest.fn(async (commandId: string, packageId: string) => { log.push(`unpublish ${packageId} ${commandId}`); return { kind: 'UNPUBLISHED', again: false } as const; }),
    };
    const audio = { prepare: jest.fn(), revalidate: jest.fn(), release: jest.fn(async () => { log.push('release'); }), setId: () => S };
    let resolve: (o: ReplayExportOutcome) => void = () => undefined;
    const cancel = jest.fn(() => { if (over.cancelHangs !== true) resolve({ kind: 'CANCELLED', cause: 'USER' }); });
    mockStart.mockImplementation((request: { id: string }) => {
      log.push(`export ${request.id}`);
      return { done: over.outcome !== undefined ? Promise.resolve(over.outcome) : new Promise<ReplayExportOutcome>((r) => { resolve = r; }), cancel };
    });
    mockDistribution.mockImplementation(() => ({ discard: jest.fn(() => log.push('discard')), dispose: jest.fn() }));
    const ports: ReplayVideoPorts = {
      api,
      distribution: {} as ReplayVideoPorts['distribution'],
      native: over.native === false ? null : ({ capability: () => ({ capable: over.capable ?? true, reasons: [] }) } as unknown as ReplayVideoPorts['native']),
      delivery: { discardWorkingCopy: jest.fn((path: string) => { log.push(`drop ${path}`); return true; }) } as unknown as ReplayVideoPorts['delivery'],
      audio: jest.fn((packageId: string) => { log.push(`audio ${packageId}`); return audio as never; }),
      renderer: jest.fn(() => ({ draw: jest.fn(), dispose: jest.fn() })),
      liveCall: { isLive: () => live, subscribe: () => () => undefined },
      authorization: () => ({ Authorization: 'Bearer t' }),
      newCommandId: () => `cmd-${(seq += 1)}`,
      now: () => 1000,
      yieldToApp: async () => undefined,
    };
    const scene = { scene: { timeline: { durationMs: 4000, closing: [] }, plan: { segments: [] } }, dispose: jest.fn(() => log.push('scene disposed')) } as unknown as ReplayVideoScene;
    const build = jest.fn(() => ({ scene, presentation: { textPaceMs: [], durationMs: 4000 }, images: {} as never }));
    const controller = createReplayVideoController(ports);
    return { controller, api, log, build, cancel, finish: (o: ReplayExportOutcome) => resolve(o), setLive: (v: boolean) => { live = v; } };
  }

  it('offers nothing until the server\'s hint for THIS finalized version says a video can be made, on a phone that can export', async () => {
    const h = harness();
    expect(h.controller.getState().phase).toBe('IDLE');
    h.controller.observe({ replayId: R, versionId: V });
    await flush();
    expect(h.controller.getState().phase).toBe('OFFERED');
    h.controller.observe({ replayId: R, versionId: V });
    expect(h.api.availability).toHaveBeenCalledTimes(1);
    h.controller.observe(null);
    expect(h.controller.getState().phase).toBe('IDLE');

    for (const hint of [null, { create: false, share: false, publish: 'NOT_AVAILABLE' as const }]) {
      const closed = harness({ hint });
      closed.controller.observe({ replayId: R, versionId: V });
      await flush();
      expect(closed.controller.getState().phase).toBe('IDLE');
    }
    const cannot = harness({ native: false });
    cannot.controller.observe({ replayId: R, versionId: V });
    await flush();
    expect(cannot.api.availability).not.toHaveBeenCalled();
    expect(cannot.controller.getState().phase).toBe('IDLE');
  });

  it('the press prepares the DOWNLOAD package alone, exports, releases the audio, and DONE hands the working copy to the sheet', async () => {
    const h = harness();
    h.controller.observe({ replayId: R, versionId: V });
    await flush();
    const pressed = h.controller.create(h.build);
    await flush();
    expect(h.controller.getState()).toMatchObject({ phase: 'CREATING', percent: 0 });
    // F-4 (the PO keeps the percentage): every frame the engine hands over counts, drawn or repeated, because the engine
    // lets the app run once after each. Counting the renderer's draws alone stopped near 10 %. It holds at 99 until READY.
    const engine = mockStart.mock.calls[0]?.[1] as { yieldToApp: () => Promise<void> };
    const total = replayExportFrameCount(4000);
    const half = Math.ceil(total / 2);
    for (let i = 0; i < half; i += 1) await engine.yieldToApp();
    expect(h.controller.getState()).toMatchObject({ phase: 'CREATING', percent: Math.floor((half * 100) / total) });
    for (let i = half; i < total; i += 1) await engine.yieldToApp();
    expect(h.controller.getState()).toMatchObject({ phase: 'CREATING', percent: 99 });
    expect(h.log.slice(0, 2)).toEqual(['prepare DOWNLOAD cmd-1', `audio ${P}`]);
    // HONOR H-3: the working copy's id is its shared file name; opaque, nothing of the package (nor any of its parts).
    const exported = /^export (.+)$/u.exec(h.log[2] ?? '')?.[1] ?? '';
    expect(exported).toMatch(/^QANDEEL-[0-9a-f]{8}$/u);
    expect(exported).toMatch(/^[A-Za-z0-9-]{1,64}$/u);
    expect(exported).not.toContain(P.slice(0, 8));
    expect(exported).not.toContain('video');
    expect(mintReplayVideoFileId()).not.toBe(mintReplayVideoFileId());
    h.finish({ kind: 'DONE', path: '/private/x.mp4', frames: 1, reused: 0, bytes: 1, peakBytes: 1, encoder: 'e' });
    await pressed;
    expect(h.log.slice(3)).toEqual(['scene disposed', 'release']);
    expect(h.controller.getState()).toMatchObject({ phase: 'READY', notice: null });
    expect(h.controller.copyPath()).toBe('/private/x.mp4');
    expect(JSON.stringify(h.controller.getState())).not.toContain('/private/x.mp4');
    const [request, ports] = mockDistribution.mock.calls[0] as [{ path: string; setId: string }, ReplayDistributionPorts];
    expect(request).toMatchObject({ path: '/private/x.mp4', setId: S });
    expect(ports.video.offer).toEqual({ share: true, publish: true, publishNotOpen: false });

    // The sheet's packages, publication and withdrawal are G-1's own routes.
    expect(await ports.video.prepare('SHARE_EXTERNALLY')).toBe(P);
    expect(await ports.video.publish('pub-1', P)).toBe('NOT_ATTACHED');
    expect(await ports.video.unpublish('un-1', P)).toBe('UNPUBLISHED');
    expect(h.log.slice(5)).toEqual(['prepare SHARE_EXTERNALLY cmd-3', `publish ${P} pub-1`, `unpublish ${P} un-1`]);

    h.controller.close();
    expect(h.log).toContain('discard');
    expect(h.controller.copyPath()).toBeNull();
    expect(h.controller.getState()).toMatchObject({ phase: 'OFFERED', distribution: null });
  });

  it('a live call stops it before anything is asked; a refusal, a missing scene or a phone that cannot are UNAVAILABLE', async () => {
    const live = harness({ live: true });
    live.controller.observe({ replayId: R, versionId: V });
    await flush();
    await live.controller.create(live.build);
    expect(live.log).toEqual([]);
    expect(live.controller.getState()).toMatchObject({ phase: 'OFFERED', notice: 'LIVE_CALL' });

    const refused = harness({ prepare: () => ({ kind: 'REFUSED', word: 'NOT_AVAILABLE_NOW' }) });
    refused.controller.observe({ replayId: R, versionId: V });
    await flush();
    await refused.controller.create(refused.build);
    expect(refused.build).not.toHaveBeenCalled();
    expect(refused.controller.getState()).toMatchObject({ phase: 'OFFERED', notice: 'UNAVAILABLE' });

    const unknown = harness({ prepare: () => ({ kind: 'UNKNOWN' }) });
    unknown.controller.observe({ replayId: R, versionId: V });
    await flush();
    await unknown.controller.create(unknown.build);
    expect(unknown.controller.getState().notice).toBe('FAILED');

    const noScene = harness();
    noScene.controller.observe({ replayId: R, versionId: V });
    await flush();
    await noScene.controller.create(() => null);
    expect(mockStart).not.toHaveBeenCalled();
    expect(noScene.controller.getState().notice).toBe('UNAVAILABLE');

    const incapable = harness({ capable: false });
    incapable.controller.observe({ replayId: R, versionId: V });
    await flush();
    await incapable.controller.create(incapable.build);
    expect(incapable.log).toEqual(['prepare DOWNLOAD cmd-1', 'scene disposed']);
    expect(incapable.controller.getState().notice).toBe('UNAVAILABLE');
  });

  it('MAP-RECOVERY-01 FIX-1: a failed export says so and keeps its bounded cause after the notice clears', async () => {
    const h = harness({ outcome: { kind: 'FAILED', reason: 'AUDIO', detail: 'REPLAY_EXPORT_AUDIO_FAILED' } });
    h.controller.observe({ replayId: R, versionId: V });
    await flush();
    await h.controller.create(h.build);
    expect(h.log).toContain('release');
    expect(h.controller.getState()).toMatchObject({ phase: 'OFFERED', notice: 'FAILED', cause: 'FAILED:REPLAY_EXPORT_AUDIO_FAILED' });
    h.controller.clearNotice();
    expect(h.controller.getState()).toMatchObject({ notice: null, cause: 'FAILED:REPLAY_EXPORT_AUDIO_FAILED' });
    const again = h.controller.create(h.build);
    expect(h.controller.getState()).toMatchObject({ phase: 'PREPARING', cause: null });
    await again;
  });

  it('Cancel stops the export (CANCELLED); a call that starts during it says so; the audio is released either way', async () => {
    const h = harness();
    h.controller.observe({ replayId: R, versionId: V });
    await flush();
    const pressed = h.controller.create(h.build);
    await flush();
    h.controller.cancel();
    await pressed;
    expect(h.cancel).toHaveBeenCalledTimes(1);
    expect(h.log).toContain('release');
    expect(h.controller.getState()).toMatchObject({ phase: 'OFFERED', notice: 'CANCELLED' });
    h.controller.clearNotice();
    expect(h.controller.getState().notice).toBeNull();

    const call = harness({ outcome: { kind: 'CANCELLED', cause: 'LIVE_CALL' } });
    call.controller.observe({ replayId: R, versionId: V });
    await flush();
    await call.controller.create(call.build);
    expect(call.log).toContain('release');
    expect(call.controller.getState()).toMatchObject({ phase: 'OFFERED', notice: 'LIVE_CALL' });
    expect(mockDistribution).toHaveBeenCalledTimes(0);
  });

  it('retiring the generation stops a running export and discards a finished copy', async () => {
    const h = harness();
    h.controller.observe({ replayId: R, versionId: V });
    await flush();
    void h.controller.create(h.build);
    await flush();
    h.controller.dispose();
    expect(h.cancel).toHaveBeenCalled();
  });

  // REPLAY-RECOVERY-01 (HONOR, call 2 of QANDEEL-REAL-EXPERIENCE-01 on the isolated copy): a video made from one Replay,
  // its sheet left open when Back closed the player, was drawn over the next Replay opened, and its controls took that
  // player's taps. A video belongs to the version it is made from: closing keeps it, another version ends it.
  it('a video belongs to its version: closing the player keeps it; showing another version ends it, silently', async () => {
    const A = { replayId: R, versionId: V };
    const B = { replayId: 'eeeeeeee-0000-4000-8000-000000000005', versionId: 'ffffffff-0000-4000-8000-000000000006' };
    const done: ReplayExportOutcome = { kind: 'DONE', path: '/private/x.mp4', frames: 1, reused: 0, bytes: 1, peakBytes: 1, encoder: 'e' };

    // A finished video's sheet: kept while the player is closed and when the same version opens again.
    const h = harness();
    h.controller.observe(A);
    await flush();
    const pressed = h.controller.create(h.build);
    await flush();
    h.finish(done);
    await pressed;
    expect(h.controller.getState().phase).toBe('READY');
    h.controller.observe(null);
    h.controller.observe({ ...A });
    expect(h.controller.getState().phase).toBe('READY');
    expect(h.controller.copyPath()).toBe('/private/x.mp4');
    expect(h.log).not.toContain('discard');
    // Another version: the sheet is closed and its copy discarded; that version's own offer follows.
    h.controller.observe(null);
    h.controller.observe(B);
    expect(h.log).toContain('discard');
    expect(h.controller.copyPath()).toBeNull();
    expect(h.controller.getState()).toMatchObject({ phase: 'IDLE', distribution: null, notice: null });
    await flush();
    expect(h.controller.getState().phase).toBe('OFFERED');
    expect(h.api.availability).toHaveBeenLastCalledWith(B.replayId, B.versionId);

    // A creation still running: closing keeps it; another version cancels it with no notice, and nothing reaches a sheet.
    const running = harness();
    running.controller.observe(A);
    await flush();
    const started = running.controller.create(running.build);
    await flush();
    running.controller.observe(null);
    expect(running.cancel).not.toHaveBeenCalled();
    expect(running.controller.getState().phase).toBe('CREATING');
    running.controller.observe(B);
    expect(running.cancel).toHaveBeenCalledTimes(1);
    await started;
    await flush();
    expect(running.log).toContain('release');
    expect(running.controller.getState()).toMatchObject({ phase: 'OFFERED', notice: null, distribution: null });
    expect(mockDistribution).toHaveBeenCalledTimes(1);

    // A run that finishes after it was ended: its working copy is deleted, never handed to a sheet, and its frames move
    // nothing of the version now shown.
    const late = harness({ cancelHangs: true });
    late.controller.observe(A);
    await flush();
    const lateRun = late.controller.create(late.build);
    await flush();
    const engine = mockStart.mock.calls[mockStart.mock.calls.length - 1]?.[1] as { yieldToApp: () => Promise<void> };
    late.controller.observe(B);
    await flush();
    await engine.yieldToApp();
    expect(late.controller.getState()).toMatchObject({ phase: 'OFFERED', percent: null });
    late.finish(done);
    await lateRun;
    expect(late.log).toContain('drop /private/x.mp4');
    expect(late.controller.getState()).toMatchObject({ phase: 'OFFERED', distribution: null, notice: null });
    expect(late.controller.copyPath()).toBeNull();
    expect(mockDistribution).toHaveBeenCalledTimes(1);

    // Ended while the package was still being prepared: nothing is built or exported.
    let answer: (value: unknown) => void = () => undefined;
    const preparing = harness({ prepare: () => new Promise((r) => { answer = r; }) });
    preparing.controller.observe(A);
    await flush();
    const prep = preparing.controller.create(preparing.build);
    await flush();
    expect(preparing.controller.getState().phase).toBe('PREPARING');
    preparing.controller.observe(B);
    answer({ kind: 'PACKAGE', packageId: P, again: false });
    await prep;
    expect(preparing.build).not.toHaveBeenCalled();
    expect(preparing.controller.getState().notice).toBeNull();
  });
});
