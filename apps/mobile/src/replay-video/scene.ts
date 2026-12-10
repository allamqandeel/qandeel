/**
 * S8B-07 CP2-B — the scene «إنشاء فيديو» exports: the in-app Replay's own scene (its historical stages, its presentation
 * timeline and its calibrated label faces) laid out once more at the export's size (`REPLAY_EXPORT_WORLD`), exactly as
 * CP2-A.2's accepted CP-β export built it. Composed only from COSMOS's exported functions, unchanged: nothing of COSMOS,
 * the player or the engine is altered, and nothing is invented (every drawn fact is a governed historical snapshot).
 *
 * The video is refused whole (null) unless the version is VIEWABLE, its audio presentation is held, and EVERY moment's
 * five reads are answered and drawable: a refused moment would leave a gap the video would draw around (S7-03).
 *
 * QRE-02 correction round 01 (the Product Owner's finding of 2026-12-09: the video must reproduce the knowledge
 * experience the Replay shows): the attention lane (Lane B) IS drawn in the video, from the same bound answer, through
 * the same lane (`replayAttentionLane`) and the same production fold (`replayAttentionStage`) as the in-app Replay.
 * Before, the video left it out (CP-β's export predates Lane B), so a call whose knowledge was mostly in-speech attention
 * exported as one still topic. An answer that is not BOUND to the map the video is laid out on draws no lane, exactly as
 * on the player. The closing is the guided one (`guidedReplayClosing`), as in the app.
 */
import { PixelRatio } from 'react-native';

import { disposePrepared, prepareStage } from '../cosmos/skia/prepare';
import type { ReplayCompositeController } from '../replay-composite/composite-controller';
import type { ReplayAttentionSourceState } from '../original-audio/replay-attention-source';
import { buildReplayCameraPlan, guidedReplayClosing, replayMomentScenes, replayStageTimeline, emptyReplayStage, REPLAY_COSMOS_FPS, type ReplayLabelFaces, type ReplayMomentStage } from '../replay-cosmos';
import { replayAttentionKey, replayAttentionLane, replayAttentionMarks } from '../replay-cosmos/attention-lane';
import type { ReplayCosmosScene, ReplayFrameAttention, ReplayFrameStage } from '../replay-cosmos/frame';
import { replayAttentionStage } from '../replay-cosmos/stages';
import type { ReplayPresentationClock, ReplayStageClock } from '../replay-cosmos/presentation-clock';
import { REPLAY_EXPORT_WORLD } from '../replay-export';
import type { ReplayHistoryMoment, ReplayHistoryVersion } from '../runtime-entry';

export interface ReplayVideoSceneInput {
  readonly version: ReplayHistoryVersion;
  readonly moments: readonly ReplayHistoryMoment[];
  readonly sessionId: string;
  readonly analysis: ReplayCompositeController['analysis'];
  readonly presentation: ReplayPresentationClock;
  readonly availability: ReturnType<NonNullable<ReplayStageClock['availability']>> | null;
  /** Lane B: the attention answer bound to the map the video is laid out on, and that map's digest (absent / null: no lane). */
  readonly attention?: ReplayAttentionSourceState | null;
  readonly mapDigest?: string | null;
  readonly rtl: boolean;
  /** The calibrated faces ReplayLabelWarmup settled (null: the platform's own). */
  readonly faces: ReplayLabelFaces | null;
}

export interface ReplayVideoScene {
  readonly scene: ReplayCosmosScene;
  /** Releases the prepared stages once the export no longer draws them. */
  readonly dispose: () => void;
}

const FULL_SCOPE = { kind: 'FULL' } as const;

export function buildReplayVideoScene(input: ReplayVideoSceneInput): ReplayVideoScene | null {
  const { version, moments, sessionId, rtl } = input;
  if (version.viewing.state !== 'VIEWABLE' || moments.length === 0) return null;
  const stages = new Map<number, ReplayMomentStage>();
  for (const moment of moments) {
    const read = replayMomentScenes(version, moment, sessionId, rtl, input.analysis);
    if (read.status !== 'READY') return null;
    stages.set(moment.ordinal, read.stage);
  }
  const built = replayStageTimeline(input.presentation.inputs, FULL_SCOPE,
    { kind: 'AUDIO', presentation: input.presentation, availability: input.availability }, REPLAY_COSMOS_FPS);
  if (built === null) return null;
  const timeline = guidedReplayClosing(built.timeline, stages);
  const byOrdinal = new Map<number, ReplayFrameStage>();
  for (const [ordinal, stage] of stages) byOrdinal.set(ordinal, { stage, prepared: prepareStage(stage.list) });
  const emptyStage = emptyReplayStage();
  const empty: ReplayFrameStage = { stage: emptyStage, prepared: prepareStage(emptyStage.list) };
  // Lane B: each attention state over a Lane A stage is prepared once and kept for the export's life (the export's
  // drawing thread holds every prepared part it was sent), released with the scene.
  const laneTimeline = replayAttentionLane({
    replayId: version.replayId, versionId: version.versionId, revision: version.revision, presentation: input.presentation,
    mapDigest: input.mapDigest ?? null, availability: input.availability, attention: input.attention ?? null, scope: FULL_SCOPE, fps: REPLAY_COSMOS_FPS,
  });
  const variants = new Map<string, ReplayFrameStage>();
  const serials = new WeakMap<ReplayFrameStage, number>();
  let serial = 0;
  const attention: ReplayFrameAttention | null = laneTimeline === null ? null : {
    timeline: laneTimeline,
    stageOf(base, state, about = null) {
      let id = serials.get(base);
      if (id === undefined) { serial += 1; id = serial; serials.set(base, id); }
      const key = `${id}|${about?.id ?? ''}|${replayAttentionKey(state)}`;
      let made = variants.get(key);
      if (made === undefined) {
        const stage = replayAttentionStage(base.stage, replayAttentionMarks(state), rtl, about);
        made = { stage, prepared: prepareStage(stage.list) };
        variants.set(key, made);
      }
      return made;
    },
  };
  const scene: ReplayCosmosScene = {
    timeline, plan: buildReplayCameraPlan(timeline, stages, { width: REPLAY_EXPORT_WORLD.width, height: REPLAY_EXPORT_WORLD.height }),
    stages: byOrdinal, empty, rtl, fontScale: PixelRatio.getFontScale(), typography: 'PLATFORM_CALIBRATED', fonts: null, faces: input.faces,
    ...(attention === null ? {} : { attention }),
  };
  return { scene, dispose: () => { for (const p of [...byOrdinal.values(), empty, ...variants.values()]) disposePrepared(p.prepared); variants.clear(); } };
}
