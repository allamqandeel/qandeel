/**
 * S8B-07 CP2-B G-1 — the Replay Player's «إنشاء فيديو»: one more quiet act in the player bar (beside the private
 * lifecycle's acts, in the same metadata type and 44 pt target), shown only when the server offers a video for the
 * finalized version shown; while the video is made, its progress and Cancel; then the ONE finished-video sheet. No new
 * design: the player's own bar, QANDEEL's existing controls, and the sheet CP2-B already built. Every word is the closed
 * CP2-B / S7-02 Copy Gates' (`replay-distribution/copy.ts`); nothing new is written.
 */
import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Control, readerDirection, typeStyle, usePalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import { replayViewpointKey } from '../replay-composite';
import { settledReplayLabelFaces, useReplayCosmosImages, type ReplayStageClock } from '../replay-cosmos';
import { replayPresentationClock } from '../replay-cosmos/presentation-clock';
import { replayDistributionCopy, type ReplayDistributionCopyKey } from '../replay-distribution/copy';
import { ReplayDistributionSheet } from '../replay-distribution/DistributionSheet';
import { ReplayVideoPreview } from '../replay-distribution/preview';
import { exportAudioPresentation } from '../replay-export';
import { replayMomentPaceMs, type ReplayPlayerView } from '../replay-player/player-controller';
import { buildReplayVideoScene } from './scene';
import type { ReplayVideoController, ReplayVideoNotice } from './video-controller';

export interface ReplayVideoAction {
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
}

export interface ReplayVideoEntry {
  /** The player bar's act, or null (nothing offered, or a video in hand). */
  readonly action: ReplayVideoAction | null;
  /** Over the player: the progress while the video is made, then the sheet; null otherwise. */
  readonly overlay: ReactNode;
}

const NOTICE: Readonly<Record<Exclude<ReplayVideoNotice, null>, ReplayDistributionCopyKey>> = {
  UNAVAILABLE: 'unavailable', FAILED: 'failed', LIVE_CALL: 'failed', CANCELLED: 'cancelled',
};

export const REPLAY_VIDEO_CREATE_TEST_ID = 'qandeel-replay-player-create-video';
/** How long a notice stays over the player. */
export const REPLAY_VIDEO_NOTICE_MS = 6000;

/** The entry for the view shown. Always called (with no open view it offers nothing). */
export function useReplayVideoEntry(controller: ReplayVideoController, view: ReplayPlayerView | null, stageClock: ReplayStageClock | null,
  language: ChromeLanguage): ReplayVideoEntry {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const palette = usePalette();
  const copy = replayDistributionCopy(language);
  const dir = readerDirection(language);
  // The COSMOS images the in-app Replay draws with (the live canvas's own files): the video draws with the same.
  const images = useReplayCosmosImages();
  const versionId = view !== null && view.lifecycle === 'FINALIZED' && view.version?.finalized === true ? view.version.versionId : null;
  const replayId = view?.replayId ?? null;
  const target = useMemo(() => (replayId === null || versionId === null ? null : { replayId, versionId }), [replayId, versionId]);
  useEffect(() => { controller.observe(target); }, [controller, target]);
  useEffect(() => () => controller.close(), [controller]);
  useEffect(() => {
    if (state.notice === null) return undefined;
    const timer = setTimeout(() => controller.clearNotice(), REPLAY_VIDEO_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [controller, state.notice]);

  const create = () => void controller.create(() => {
    const composite = view?.composite ?? null;
    const held = composite?.state();
    const plan = stageClock?.detail().plan ?? null;
    if (composite === null || composite === undefined || held === undefined || held.status !== 'READY' || plan === null || images === null) return null;
    if (held.version.versionId !== versionId) return null;
    const presentation = replayPresentationClock(plan, held.moments, replayMomentPaceMs);
    if (presentation === null) return null;
    const scene = buildReplayVideoScene({
      version: held.version, moments: held.moments, sessionId: replayViewpointKey(held.version), analysis: composite.analysis, presentation,
      availability: stageClock?.availability?.() ?? null, rtl: language === 'ar', faces: settledReplayLabelFaces() ?? null,
    });
    return scene === null ? null : { scene, presentation: exportAudioPresentation(presentation), images };
  });

  const action = state.phase === 'OFFERED' && target !== null ? { label: copy.createVideo, onPress: create, testID: REPLAY_VIDEO_CREATE_TEST_ID } : null;

  const text = (value: string, testID?: string) => (
    <Text testID={testID} accessibilityLiveRegion="polite" style={{ ...typeStyle('supporting'), color: palette.secondary, writingDirection: dir }}>{value}</Text>
  );
  let overlay: ReactNode = null;
  const path = state.phase === 'READY' ? controller.copyPath() : null;
  if (state.phase === 'READY' && state.distribution !== null) {
    overlay = (
      <View style={[styles.panel, { backgroundColor: palette.world }]}>
        <ReplayDistributionSheet controller={state.distribution} language={language} onClose={() => controller.close()}
          {...(path === null ? {} : { preview: <ReplayVideoPreview path={path} accessibilityLabel={copy.preview} /> })} />
      </View>
    );
  } else if (state.phase === 'PREPARING' || state.phase === 'CREATING') {
    overlay = (
      <View testID="qandeel-replay-video-creating" style={[styles.panel, styles.padded, { backgroundColor: palette.world }]}>
        {text(state.percent === null ? copy.creating : `${copy.creating} ${state.percent}%`)}
        {state.phase === 'CREATING' ? (
          <Control palette={palette} language={language} accessibilityLabel={copy.cancel} onPress={() => controller.cancel()}
            testID="qandeel-replay-video-cancel" style={{ alignSelf: 'stretch', paddingHorizontal: 12 }}>
            <Text style={{ ...typeStyle('action'), color: palette.primary, writingDirection: dir }}>{copy.cancel}</Text>
          </Control>
        ) : null}
      </View>
    );
  } else if (state.notice !== null) {
    overlay = <View style={[styles.panel, styles.padded, { backgroundColor: palette.world }]}>{text(copy[NOTICE[state.notice]], 'qandeel-replay-video-notice')}</View>;
  }
  return { action, overlay };
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  padded: { gap: 8, padding: 16 },
});
