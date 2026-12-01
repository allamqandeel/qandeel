/**
 * S8B-07 CP2-B — the scene «إنشاء فيديو» exports: the in-app Replay's own scene (its historical stages, its presentation
 * timeline and its calibrated label faces) laid out once more at the export's size (`REPLAY_EXPORT_WORLD`), exactly as
 * CP2-A.2's accepted CP-β export built it. Composed only from COSMOS's exported functions, unchanged: nothing of COSMOS,
 * the player or the engine is altered, and nothing is invented (every drawn fact is a governed historical snapshot).
 *
 * The video is refused whole (null) unless the version is VIEWABLE, its audio presentation is held, and EVERY moment's
 * five reads are answered and drawable: a refused moment would leave a gap the video would draw around (S7-03).
 * The attention lane (Lane B) is not drawn in the video, as in the accepted CP-β export; the in-app Replay keeps it.
 */
import { PixelRatio } from 'react-native';

import { disposePrepared, prepareStage } from '../cosmos/skia/prepare';
import type { ReplayCompositeController } from '../replay-composite/composite-controller';
import { buildReplayCameraPlan, replayMomentScenes, replayStageTimeline, emptyReplayStage, REPLAY_COSMOS_FPS, type ReplayLabelFaces, type ReplayMomentStage } from '../replay-cosmos';
import type { ReplayCosmosScene, ReplayFrameStage } from '../replay-cosmos/frame';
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
  const timeline = built.timeline;
  const byOrdinal = new Map<number, ReplayFrameStage>();
  for (const [ordinal, stage] of stages) byOrdinal.set(ordinal, { stage, prepared: prepareStage(stage.list) });
  const emptyStage = emptyReplayStage();
  const empty: ReplayFrameStage = { stage: emptyStage, prepared: prepareStage(emptyStage.list) };
  const scene: ReplayCosmosScene = {
    timeline, plan: buildReplayCameraPlan(timeline, stages, { width: REPLAY_EXPORT_WORLD.width, height: REPLAY_EXPORT_WORLD.height }),
    stages: byOrdinal, empty, rtl, fontScale: PixelRatio.getFontScale(), typography: 'PLATFORM_CALIBRATED', fonts: null, faces: input.faces,
  };
  return { scene, dispose: () => { for (const p of [...byOrdinal.values(), empty]) disposePrepared(p.prepared); } };
}
