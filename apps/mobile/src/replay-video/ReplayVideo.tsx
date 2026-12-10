/**
 * S8B-07 CP2-B G-1 — the Replay Player's «إنشاء فيديو»: one more quiet act in the player bar (beside the private
 * lifecycle's acts, in the same metadata type and 44 pt target), shown only when the server offers a video for the
 * version shown (finalized, or a preview left before 0209, which the server finalizes as it prepares the video); while
 * the video is made, its progress and Cancel; then the ONE finished-video sheet. No new
 * design: the player's own bar, QANDEEL's existing controls, and the sheet CP2-B already built. Every word is the closed
 * CP2-B / S7-02 Copy Gates' (`replay-distribution/copy.ts`); nothing new is written.
 */
import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Control, readerDirection, readerSide, typeStyle, usePalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import { replayViewpointKey } from '../replay-composite';
import { settledReplayLabelFaces, useReplayCosmosImages, type ReplayStageClock } from '../replay-cosmos';
import { replayPresentationClock } from '../replay-cosmos/presentation-clock';
import { replayDistributionCopy, type ReplayDistributionCopyKey } from '../replay-distribution/copy';
import { ReplayDistributionSheet } from '../replay-distribution/DistributionSheet';
import { ReplayVideoPreview } from '../replay-distribution/preview';
import { exportAudioPresentation } from '../replay-export';
import { replayMomentPaceMs, type ReplayPlayerView } from '../replay-player/player-controller';
import { createReplayAttentionSource, type ReplayAttentionSourceState } from '../original-audio/replay-attention-source';
import { presentationMapDigest } from '../original-audio/replay-availability';
import { createReplayAvailabilitySource, type ReplayAvailabilitySourceState } from '../original-audio/replay-availability-source';
import { planFor, type ReplayAudioPlan } from '../original-audio/replay-audio-clock';
import type { ReplayHistoryMoment, ReplayHistoryVersion } from '../runtime-entry';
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

/**
 * CP2-B (PO option (a)): the map a video is laid out on — the played set's once held (`played`), before it the version's
 * map read alone, which the timeline already draws (`timelinePlan`; the same rows and the same derivation). Null: none.
 */
export function videoPlan(stageClock: ReplayStageClock | null): { readonly plan: ReplayAudioPlan | null; readonly played: boolean } {
  const detail = stageClock?.detail() as { readonly plan: ReplayAudioPlan | null; readonly timelinePlan?: ReplayAudioPlan | null } | undefined;
  const played = detail?.plan ?? null;
  return { plan: played ?? detail?.timelinePlan ?? null, played: played !== null };
}

/**
 * REPLAY-RECOVERY-01 (RR-8: a video for every Replay): a Replay with no spoken message has no audio clock, and the player
 * plays it on its written paces alone, its stage neutral. Its video is laid out the same way: a plan with no run, every
 * moment a written one; the server's export audio is then silence of exactly those paces. Null when any moment is
 * spoken: a spoken moment's video always waits for its clock's map.
 */
export function writtenOnlyPlan(moments: readonly ReplayHistoryMoment[]): ReplayAudioPlan | null {
  if (moments.length === 0 || moments.some((moment) => moment.originalMedium === 'ORIGINAL_AUDIO')) return null;
  return planFor(moments, [], []);
}

/**
 * CP2-B: RB-2 / S4's historical availability for a video made before the first Play — one GET, decoded and bound by the
 * SAME source the stage uses (`createReplayAvailabilitySource`), to the map the video is laid out on. No session pin is
 * carried here: the first answer of an opening is bound the same way. Anything but BOUND lays the stage out neutral, as it
 * would on the player.
 */
export function historicalFor(controller: Pick<ReplayVideoController, 'historical'>, version: ReplayHistoryVersion,
  moments: readonly ReplayHistoryMoment[], plan: ReplayAudioPlan): Promise<ReplayAvailabilitySourceState> {
  return new Promise((resolve) => {
    const source = createReplayAvailabilitySource({
      replayId: version.replayId, versionId: version.versionId, revision: version.revision, ordinals: moments.map((moment) => moment.ordinal),
      fetch: () => controller.historical(version.replayId, version.versionId) ?? Promise.resolve({ kind: 'UNAVAILABLE' as const }),
      pinned: () => null, pin: () => undefined,
    });
    const off = source.subscribe(() => {
      const state = source.getState();
      if (state.kind === 'PENDING') return;
      off();
      source.retire();
      resolve(state);
    });
    source.observe(plan);
  });
}

/**
 * QRE-02 correction round 01: the in-speech attention answer (Lane B) for a video made before the first Play — one GET,
 * decoded and bound by the SAME source the stage uses (`createReplayAttentionSource`), to the map the video is laid out
 * on, beside the source windows the availability answer named (`pinned`). Anything but BOUND draws no lane.
 */
export function attentionFor(controller: Pick<ReplayVideoController, 'attention'>, version: ReplayHistoryVersion, plan: ReplayAudioPlan,
  pinned: string | null): Promise<ReplayAttentionSourceState> {
  return new Promise((resolve) => {
    const source = createReplayAttentionSource({
      replayId: version.replayId, versionId: version.versionId, revision: version.revision,
      fetch: () => controller.attention(version.replayId, version.versionId) ?? Promise.resolve({ kind: 'UNAVAILABLE' as const }),
      pinned: () => pinned, pin: () => undefined,
    });
    const off = source.subscribe(() => {
      const state = source.getState();
      if (state.kind === 'PENDING') return;
      off();
      source.retire();
      resolve(state);
    });
    source.observe(plan);
  });
}

/** The entry for the view shown. Always called (with no open view it offers nothing). */
export function useReplayVideoEntry(controller: ReplayVideoController, view: ReplayPlayerView | null, stageClock: ReplayStageClock | null,
  language: ChromeLanguage): ReplayVideoEntry {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const palette = usePalette();
  const copy = replayDistributionCopy(language);
  const dir = readerDirection(language);
  // The reader's edge: in Arabic every line and act of this panel starts from the right, as the rest of the Replay does.
  const side = readerSide(language);
  // The COSMOS images the in-app Replay draws with (the live canvas's own files): the video draws with the same.
  const images = useReplayCosmosImages();
  // REPLAY-RECOVERY-01 (the Product Owner's final decision 3, 2026-12-01): every viewable Replay can be made into a video,
  // a Replay left at preview before 0209 included. The server finalizes such a version inside the one prepare act; the
  // phone offers it exactly as it offers a finalized one, and the server's hint still decides.
  const versionId = view === null || view.version === null ? null
    : view.lifecycle === 'FINALIZED' && view.version.finalized ? view.version.versionId
      : view.lifecycle === 'PREVIEW_READY' && !view.version.finalized ? view.version.versionId : null;
  const replayId = view?.replayId ?? null;
  const target = useMemo(() => (replayId === null || versionId === null ? null : { replayId, versionId }), [replayId, versionId]);
  useEffect(() => { controller.observe(target); }, [controller, target]);
  useEffect(() => () => controller.close(), [controller]);
  useEffect(() => {
    if (state.notice === null) return undefined;
    const timer = setTimeout(() => controller.clearNotice(), REPLAY_VIDEO_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [controller, state.notice]);

  const create = () => void controller.create(async () => {
    const composite = view?.composite ?? null;
    const held = composite?.state();
    // CP2-B (PO option (a), 2026-11-30): the video is always the WHOLE Replay. Before the first Play the clock holds only
    // the version's map read alone (`timelinePlan`: the same server rows and `buildPresentationMap` as the played set's,
    // and the played set's own map once held), so a video asks for no Play, plays no sound and moves no place.
    const { plan: clockPlan, played } = videoPlan(stageClock);
    if (composite === null || composite === undefined || held === undefined || held.status !== 'READY' || images === null) return null;
    // REPLAY-RECOVERY-01 (RR-8): with no audio clock, a Replay of written messages alone is laid out on its paces alone.
    const plan = clockPlan ?? (stageClock === null ? writtenOnlyPlan(held.moments) : null);
    if (plan === null) return null;
    if (held.version.versionId !== versionId) return null;
    const presentation = replayPresentationClock(plan, held.moments, replayMomentPaceMs);
    if (presentation === null) return null;
    // The stage binds RB-2 / S4's availability to the played set's map only; before the first Play the video reads the same
    // answer once, bound by the same source to the map it is laid out on. A bare clock (no availability) stays without.
    const availability = played || stageClock?.availability === undefined ? stageClock?.availability?.() ?? null
      : await historicalFor(controller, held.version, held.moments, plan);
    // Lane B: the played set's own bound answer, or (before the first Play) the same answer read once for this map.
    const stageAttention = (stageClock as (ReplayStageClock & { attention?: () => ReplayAttentionSourceState }) | null)?.attention;
    const heldAttention = played && stageAttention !== undefined ? stageAttention() : null;
    const attention = stageClock === null ? null
      : heldAttention !== null && heldAttention.kind === 'BOUND' ? heldAttention
        : await attentionFor(controller, held.version, plan, availability?.kind === 'BOUND' ? availability.answer.binding.sourceWindowBindingDigest : null);
    const scene = buildReplayVideoScene({
      version: held.version, moments: held.moments, sessionId: replayViewpointKey(held.version), analysis: composite.analysis, presentation,
      availability, rtl: language === 'ar', faces: settledReplayLabelFaces() ?? null,
      attention, mapDigest: presentationMapDigest(plan.runs, plan.boundaries),
    });
    return scene === null ? null : { scene, presentation: exportAudioPresentation(presentation), images };
  });

  const action = state.phase === 'OFFERED' && target !== null ? { label: copy.createVideo, onPress: create, testID: REPLAY_VIDEO_CREATE_TEST_ID } : null;

  const text = (value: string, testID?: string) => (
    <Text testID={testID} accessibilityLiveRegion="polite" style={{ ...typeStyle('supporting'), color: palette.secondary, writingDirection: dir, textAlign: side }}>{value}</Text>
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
            <Text style={{ ...typeStyle('action'), color: palette.primary, writingDirection: dir, textAlign: side }}>{copy.cancel}</Text>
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
