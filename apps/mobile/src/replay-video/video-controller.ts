/**
 * S8B-07 CP2-B G-1 — «إنشاء فيديو» inside the Replay Player: the ONE product entry that starts an export (the Product
 * Owner's "G-1 FINAL AUTHORIZATION" and the order to wire the button end to end, 2026-11-30; it re-anchors CP2-A.2's
 * "no product surface starts an export" and the record's §23.4 (6)).
 *
 *  1. The server's hint first: nothing is offered unless the API says a video can be made for THIS finalized version
 *     now (in production the gate and the seam are closed, so nothing is ever offered), and the phone can export.
 *  2. The press prepares the DOWNLOAD package — «إنشاء فيديو» is no consent to share or publish — then exports through
 *     CP2-A.2's engine, unchanged: the server's audio for that package, the scene the in-app Replay draws, the native
 *     encoder and sanitizer. A live call stops it at once (the engine's own rule).
 *  3. DONE hands the one working copy to the distribution sheet (save, share, publish, «إلغاء النشر»), whose SHARE and
 *     PUBLISH packages are their own (G-1); the export's audio parts are released (the set's deadline then runs).
 *
 * Nothing here holds a path in its visible state, writes a word of its own, or logs anything.
 */
import type { ReplayDeliveryNative } from '../replay-export/native';
import type { ReplayExportAudio, ReplayExportNative, ReplayExportOutcome, ReplayExportPresentation, ReplayExportRenderer, ReplayExportRun } from '../replay-export';
import { startReplayVideoExport, REPLAY_EXPORT_VIDEO } from '../replay-export';
import { noteDiag } from '../voice-call/__validation__/t11-diagnostics';
import { replayExportSceneFrameCount } from '../replay-cosmos';
import type { ReplayCosmosScene, ReplayFrameImages } from '../replay-cosmos/frame';
import { createEvidenceQueue } from '../replay-distribution/evidence-queue';
import { createReplayDistribution, type ReplayDistributionController } from '../replay-distribution/controller';
import type { ReplayDistributionClient } from '../replay-distribution/client';
import type { LiveCallSignal } from '../original-audio';
import type { TransientAvailabilityResult } from '../original-audio/transient-media-api';
import type { ReplayVideoApi, ReplayVideoAvailability } from './video-api';
import type { ReplayVideoScene } from './scene';

/**
 * The working copy's export id, and so its file name: `QANDEEL-` and 8 random hex digits, nothing of the Replay, its
 * package, its date or its people. A share hands this file to other apps under its own name (HONOR H-3, 2026-11-30: the
 * chooser showed `video-<packageId>.mp4`), so it is as opaque as the Gallery copy's (dash, not underscore: the native
 * modules' export-id rule is letters, digits and dashes).
 */
export function mintReplayVideoFileId(): string {
  const bytes = new Uint8Array(4);
  const source = (globalThis as { crypto?: { getRandomValues?: (b: Uint8Array) => Uint8Array } }).crypto;
  if (typeof source?.getRandomValues === 'function') source.getRandomValues(bytes);
  else for (let i = 0; i < 4; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return `QANDEEL-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export interface ReplayVideoPorts {
  readonly api: ReplayVideoApi;
  /** The Replay Media Service's delivery routes (the working copy's destinations, checks, upload). */
  readonly distribution: ReplayDistributionClient;
  /** The native export, or null where it cannot export (Android below API 29, or no module): nothing is offered. */
  readonly native: ReplayExportNative | null;
  /** The native delivery (save, share, upload); null: nothing is offered. */
  readonly delivery: ReplayDeliveryNative | null;
  readonly audio: (packageId: string, commandId: string, presentation: ReplayExportPresentation) => ReplayExportAudio;
  readonly renderer: (scene: ReplayCosmosScene, images: ReplayFrameImages) => ReplayExportRenderer;
  readonly liveCall: LiveCallSignal;
  readonly authorization: () => Record<string, string> | null;
  readonly newCommandId: () => string;
  /** The phone's monotonic clock, ms. */
  readonly now: () => number;
  readonly yieldToApp: () => Promise<void>;
  /**
   * CP2-B (PO option (a), 2026-11-30): RB-2 / S4's own historical-availability GET, on the Replay Media Service, for a video
   * made before the first Play (the player's stage has then asked none). Absent: such a video is laid out without one.
   */
  readonly historical?: (replayId: string, versionId: string) => Promise<TransientAvailabilityResult>;
  /**
   * QRE-02 correction round 01: the version's in-speech attention answer (Lane B), on the same service, for a video made
   * before the first Play. Absent: such a video draws no attention lane.
   */
  readonly attention?: (replayId: string, versionId: string) => Promise<TransientAvailabilityResult>;
}

/** What `create` lays the video out from: the scene, its presentation and the images. */
export interface ReplayVideoBuilt {
  readonly scene: ReplayVideoScene;
  readonly presentation: ReplayExportPresentation;
  readonly images: ReplayFrameImages;
}

export interface ReplayVideoTarget {
  readonly replayId: string;
  readonly versionId: string;
}

export type ReplayVideoPhase = 'IDLE' | 'OFFERED' | 'PREPARING' | 'CREATING' | 'READY';
export type ReplayVideoNotice = null | 'UNAVAILABLE' | 'FAILED' | 'LIVE_CALL' | 'CANCELLED';

export interface ReplayVideoState {
  readonly phase: ReplayVideoPhase;
  /** CREATING: how many of the video's frames are encoded, in percent (0 – 99; READY ends it), or null before CREATING. */
  readonly percent: number | null;
  readonly notice: ReplayVideoNotice;
  /**
   * MAP-RECOVERY-01 FIX-1: the bounded word behind the last attempt's notice (the engine's reason, the audio's own word,
   * the refusal's reasons), kept after the notice clears, for diagnosis only: never shown, never logged, no content.
   */
  readonly cause: string | null;
  /** READY: the finished video's sheet. */
  readonly distribution: ReplayDistributionController | null;
}

export interface ReplayVideoController {
  getState(): ReplayVideoState;
  subscribe(listener: () => void): () => void;
  /**
   * The finalized version the player shows (null: none): its hint is asked once per version. A video belongs to the
   * version it is made from (REPLAY-RECOVERY-01): closing the player keeps it, so its creation runs on and its sheet is
   * shown again when that same version is opened, but showing ANY other version ends it. A creation still running is
   * cancelled without a notice and a sheet still kept is closed, its copy discarded, so one Replay's video is never shown
   * over another's.
   */
  observe(target: ReplayVideoTarget | null): void;
  /**
   * «إنشاء فيديو». `build` lays out the scene from what the player holds now; null refuses the video whole. It may wait
   * (CP2-B: before the first Play it reads the historical availability for the version's whole map, once).
   */
  create(build: () => ReplayVideoBuilt | null | Promise<ReplayVideoBuilt | null>): Promise<void>;
  /** The historical availability for a video made before the first Play (`ReplayVideoPorts.historical`); null: none. */
  historical(replayId: string, versionId: string): Promise<TransientAvailabilityResult> | null;
  /** The attention answer for a video made before the first Play (`ReplayVideoPorts.attention`); null: none. */
  attention(replayId: string, versionId: string): Promise<TransientAvailabilityResult> | null;
  cancel(): void;
  /** The notice has been shown long enough. */
  clearNotice(): void;
  /** READY: the working copy's file, for the sheet's preview only (never in the visible state); null otherwise. */
  copyPath(): string | null;
  /** The sheet is closed (its copy discarded); the button is offered again. */
  close(): void;
  dispose(): void;
}

const IDLE: ReplayVideoState = Object.freeze({ phase: 'IDLE', percent: null, notice: null, cause: null, distribution: null });

export function createReplayVideoController(ports: ReplayVideoPorts): ReplayVideoController {
  let state: ReplayVideoState = IDLE;
  const listeners = new Set<() => void>();
  let target: ReplayVideoTarget | null = null;
  let hint: ReplayVideoAvailability | null = null;
  let asked = 0;
  let run: ReplayExportRun | null = null;
  let copy: string | null = null;
  let disposed = false;
  // The version the video in hand (PREPARING, CREATING or READY) is made from, and its generation: a creation whose
  // generation has been retired ends silently, wherever it is.
  let owner: ReplayVideoTarget | null = null;
  let generation = 0;

  const set = (patch: Partial<ReplayVideoState>) => {
    state = { ...state, ...patch };
    for (const l of [...listeners]) l();
  };
  const offered = () => hint !== null && hint.create && ports.native !== null && ports.delivery !== null;
  const same = (a: ReplayVideoTarget | null, b: ReplayVideoTarget | null) => a?.replayId === b?.replayId && a?.versionId === b?.versionId;
  const retire = () => {
    generation += 1;
    owner = null;
    run?.cancel();
    copy = null;
    const d = state.distribution;
    if (d !== null) { d.discard(); d.dispose(); }
    set({ phase: 'IDLE', percent: null, notice: null, cause: null, distribution: null });
  };

  /**
   * CP2-B FINAL CORRECTION F-4 (the PO keeps the percentage): the percentage counts every frame handed to the encoder,
   * drawn or repeated. The engine lets the app run exactly once after each frame it submits (`yieldToApp`), so that is
   * where a frame is counted. Counting only the renderer's draws stopped near 10 %, because an unchanged frame is
   * repeated, never drawn. It never reaches 100 before READY: the encoder's finish and the server's re-check follow.
   */
  const counting = (yieldToApp: () => Promise<void>, total: number, mine: number): (() => Promise<void>) => {
    let frames = 0;
    return () => {
      frames += 1;
      const percent = Math.min(99, Math.floor((frames * 100) / Math.max(1, total)));
      if (mine === generation && state.phase === 'CREATING' && percent !== state.percent) set({ percent });
      return yieldToApp();
    };
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    observe(next) {
      if (same(next, target)) return;
      target = next;
      hint = null;
      asked += 1;
      const ask = asked;
      if (next !== null && owner !== null && !same(next, owner)) retire();
      if (state.phase === 'OFFERED' || state.phase === 'IDLE') set({ phase: 'IDLE', notice: null });
      if (next === null || ports.native === null || ports.delivery === null) return;
      void ports.api.availability(next.replayId, next.versionId).then((answer) => {
        if (disposed || ask !== asked) return;
        hint = answer;
        if (state.phase === 'IDLE') set({ phase: offered() ? 'OFFERED' : 'IDLE' });
      });
    },

    async create(build) {
      const native = ports.native;
      const delivery = ports.delivery;
      const at = target;
      if (state.phase !== 'OFFERED' || native === null || delivery === null || at === null || hint === null) return;
      if (ports.liveCall.isLive()) { set({ notice: 'LIVE_CALL', cause: 'LIVE_CALL' }); return; }
      owner = at;
      const mine = generation;
      const retired = () => disposed || mine !== generation;
      set({ phase: 'PREPARING', percent: null, notice: null, cause: null });
      const prepared = await ports.api.prepare(ports.newCommandId(), at.replayId, at.versionId, 'DOWNLOAD');
      if (retired()) return;
      if (prepared.kind !== 'PACKAGE') {
        set({ phase: 'OFFERED', notice: prepared.kind === 'REFUSED' ? 'UNAVAILABLE' : 'FAILED', cause: `PREPARE_${prepared.kind}` });
        return;
      }
      const built = await build();
      if (retired()) { built?.scene.dispose(); return; }
      if (built === null) { set({ phase: 'OFFERED', notice: 'UNAVAILABLE', cause: 'SCENE_UNAVAILABLE' }); return; }
      const { scene, presentation, images } = built;
      const capability = native.capability(REPLAY_EXPORT_VIDEO.width, REPLAY_EXPORT_VIDEO.height, scene.scene.timeline.durationMs);
      if (!capability.capable) { scene.dispose(); set({ phase: 'OFFERED', notice: 'UNAVAILABLE', cause: `INCAPABLE:${capability.reasons.join(',')}` }); return; }
      const audio = ports.audio(prepared.packageId, ports.newCommandId(), presentation);
      const total = replayExportSceneFrameCount(scene.scene);
      set({ phase: 'CREATING', percent: 0 });
      const started = startReplayVideoExport({ id: mintReplayVideoFileId(), scene: scene.scene }, {
        native, renderer: ports.renderer(scene.scene, images), liveCall: ports.liveCall,
        audio: (folder) => audio.prepare(folder), revalidate: () => audio.revalidate(), yieldToApp: counting(ports.yieldToApp, total, mine),
      });
      run = started;
      let outcome: ReplayExportOutcome;
      try { outcome = await started.done; } finally { if (run === started) run = null; scene.dispose(); }
      const setId = audio.setId();
      // The parts are released whatever the outcome: the set's own deadline (first release + 1 h) then runs.
      void audio.release().catch(() => undefined);
      if (retired()) {
        // A video finished for a version no longer shown is never handed to a sheet: its working copy is deleted.
        if (outcome.kind === 'DONE') { try { delivery.discardWorkingCopy(outcome.path); } catch { /* swept at the next start */ } }
        return;
      }
      if (outcome.kind !== 'DONE' || setId === null) {
        const notice: ReplayVideoNotice = outcome.kind === 'CANCELLED'
          ? (outcome.cause === 'LIVE_CALL' ? 'LIVE_CALL' : outcome.cause === 'USER' ? 'CANCELLED' : 'UNAVAILABLE')
          : outcome.kind === 'REFUSED' || outcome.kind === 'REVOKED' ? 'UNAVAILABLE' : 'FAILED';
        const cause = outcome.kind === 'FAILED' ? `FAILED:${outcome.detail ?? outcome.reason}` : outcome.kind === 'REFUSED' ? `REFUSED:${outcome.reasons.join(',')}`
          : outcome.kind === 'CANCELLED' ? `CANCELLED:${outcome.cause}` : outcome.kind === 'REVOKED' ? 'REVOKED' : 'NO_EXPORT_SET';
        noteDiag(`video end notice=${notice} cause=${cause} setId=${setId === null ? 0 : 1}`);
        set({ phase: offered() ? 'OFFERED' : 'IDLE', percent: null, notice, cause });
        return;
      }
      noteDiag('video DONE');
      const shown = hint;
      const distribution = createReplayDistribution({ path: outcome.path, setId, doneAt: ports.now() }, {
        client: ports.distribution, native: delivery, evidence: createEvidenceQueue(ports.distribution, ports.now), now: ports.now,
        newCommandId: ports.newCommandId, authorization: ports.authorization,
        liveCall: { active: () => ports.liveCall.isLive(), subscribe: (listener) => ports.liveCall.subscribe(() => listener(ports.liveCall.isLive())) },
        video: {
          offer: { share: shown?.share === true, publish: shown?.publish === 'AVAILABLE', publishNotOpen: shown?.publish === 'PUBLIC_PUBLICATION_NOT_OPEN' },
          async prepare(destination) {
            const answer = await ports.api.prepare(ports.newCommandId(), at.replayId, at.versionId, destination);
            return answer.kind === 'PACKAGE' ? answer.packageId : null;
          },
          async publish(commandId, packageId) {
            const answer = await ports.api.publish(commandId, packageId);
            return answer.kind === 'PUBLISHED' ? 'PUBLISHED' : answer.kind === 'UNKNOWN' ? 'UNKNOWN' : answer.word === 'VIDEO_NOT_ATTACHED' ? 'NOT_ATTACHED' : 'REFUSED';
          },
          async unpublish(commandId, packageId) {
            const answer = await ports.api.unpublish(commandId, packageId);
            return answer.kind === 'UNPUBLISHED' ? 'UNPUBLISHED' : answer.kind === 'UNKNOWN' ? 'UNKNOWN' : 'REFUSED';
          },
        },
      });
      copy = outcome.path;
      set({ phase: 'READY', percent: null, notice: null, distribution });
    },

    historical: (replayId, versionId) => ports.historical?.(replayId, versionId) ?? null,
    attention: (replayId, versionId) => ports.attention?.(replayId, versionId) ?? null,

    cancel() {
      run?.cancel();
    },

    clearNotice() {
      if (state.notice !== null) set({ notice: null });
    },

    copyPath: () => (state.phase === 'READY' ? copy : null),

    close() {
      copy = null;
      const d = state.distribution;
      if (d !== null) { d.discard(); d.dispose(); }
      set({ phase: offered() ? 'OFFERED' : 'IDLE', distribution: null, notice: null });
    },

    dispose() {
      disposed = true;
      copy = null;
      run?.cancel();
      const d = state.distribution;
      if (d !== null) { d.discard(); d.dispose(); }
      listeners.clear();
    },
  };
}
