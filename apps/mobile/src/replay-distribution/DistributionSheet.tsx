/**
 * S8B-07 CP2-B (contract v0.2 FINAL §2, §10) — the ONE sheet after DONE, with QANDEEL's existing components (no new
 * design system, no share engine of its own): the preview, then in any order and as often as wanted — save to the phone,
 * share, publish in Public World after an explicit confirmation (then the upload's progress and its cancel, then
 * «published» with unpublishing, «إلغاء النشر»). Only the destinations the server authorizes are offered: behind REPLAY_AUDIO_DISTRIBUTION
 * and I-06C, so in production (both closed) it offers nothing. Every word is the copy gate's (`copy.ts`).
 */
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Control, readerDirection, readerSide, typeStyle, usePalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import { replayDistributionCopy, type ReplayDistributionCopyKey } from './copy';
import type { ReplayDistributionController, ReplayDistributionNotice } from './controller';

export const REPLAY_DISTRIBUTION_SHEET_TEST_ID = 'qandeel-replay-distribution';
/** How often the sheet applies the working copy's deadline while it is open. */
export const REPLAY_DISTRIBUTION_TICK_MS = 15_000;

const NOTICE: Readonly<Record<Exclude<ReplayDistributionNotice, null>, ReplayDistributionCopyKey>> = {
  SAVED: 'saved', SAVE_DENIED: 'saveDenied', HANDED: 'handed', SHARE_DONE: 'shareDone', PUBLISHED: 'published', WITHDRAWN: 'withdrawn',
  LIVE_CALL: 'liveCall', TOO_LARGE: 'tooLarge', UNAVAILABLE: 'unavailable', FAILED: 'failed', EXPIRED: 'expired', CANCELLED: 'cancelled',
};

export interface ReplayDistributionSheetProps {
  readonly controller: ReplayDistributionController;
  readonly language: ChromeLanguage;
  /** The preview (expo-video's player of the working copy, `ReplayVideoPreview`); none while the copy is gone. */
  readonly preview?: ReactNode;
  /** The sheet is closed (the copy is discarded first). */
  readonly onClose: () => void;
}

export function ReplayDistributionSheet({ controller, language, preview, onClose }: ReplayDistributionSheetProps) {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const palette = usePalette();
  const copy = replayDistributionCopy(language);
  const [confirming, setConfirming] = useState(false);
  const dir = readerDirection(language);
  // The reader's edge: in Arabic every line and act of this panel starts from the right, as the rest of the Replay does.
  const side = readerSide(language);

  useEffect(() => {
    void controller.open();
    const timer = setInterval(() => controller.tick(), REPLAY_DISTRIBUTION_TICK_MS);
    return () => clearInterval(timer);
  }, [controller]);

  const text = (key: ReplayDistributionCopyKey, role: 'action' | 'supporting' = 'supporting', color: string = palette.secondary) => (
    <Text style={{ ...typeStyle(role), color, writingDirection: dir, textAlign: side }}>{copy[key]}</Text>
  );
  const action = (key: ReplayDistributionCopyKey, onPress: () => void, testID: string) => (
    <Control key={testID} palette={palette} language={language} accessibilityLabel={copy[key]} onPress={onPress} testID={testID}
      style={{ alignSelf: 'stretch', paddingHorizontal: 12 }}>
      {text(key, 'action', palette.primary)}
    </Control>
  );

  const live = state.phase === 'READY';
  const busy = state.activity !== null;
  const uploading = state.activity?.kind === 'PUBLISH';
  const percent = uploading && state.activity.total > 0 ? Math.floor((state.activity.sent * 100) / state.activity.total) : null;

  return (
    <View testID={REPLAY_DISTRIBUTION_SHEET_TEST_ID} style={{ gap: 8, padding: 16 }}>
      <Text accessibilityRole="header" style={{ ...typeStyle('action'), color: palette.primary, writingDirection: dir, textAlign: side }}>{copy.title}</Text>
      {live && preview !== undefined ? <View accessibilityLabel={copy.preview} style={{ alignItems: side === 'right' ? 'flex-end' : 'flex-start' }}>{preview}</View> : null}
      {live && !busy && state.offered.save ? action('save', () => void controller.save(), 'qandeel-replay-distribution-save') : null}
      {live && !busy && state.offered.share ? action('share', () => void controller.share(), 'qandeel-replay-distribution-share') : null}
      {live && !busy && state.offered.publish && !state.published && !confirming
        ? action('publish', () => setConfirming(true), 'qandeel-replay-distribution-publish') : null}
      {/* REPLAY-DIST-01 M-2c, FINAL CORRECTION F-1: while the shared Public gate is closed the publish act stays VISIBLE as
          a disabled control (never hidden): pressing it does nothing (no confirmation, no package, no upload), and the
          approved line under it says why. */}
      {live && !busy && state.offered.publishNotOpen && !state.published
        ? <View testID="qandeel-replay-distribution-publish-not-open" style={{ gap: 4 }}>
            <Control palette={palette} language={language} accessibilityLabel={`${copy.publish}. ${copy.publishNotOpen}`}
              accessibilityState={{ disabled: true }} onPress={() => undefined} testID="qandeel-replay-distribution-publish-unavailable"
              style={{ alignSelf: 'stretch', paddingHorizontal: 12 }}>
              {text('publish', 'action', palette.secondary)}
            </Control>
            {text('publishNotOpen')}
          </View> : null}
      {live && !busy && confirming ? (
        <View testID="qandeel-replay-distribution-confirm" style={{ gap: 8 }}>
          {text('publishConfirmText')}
          {action('publishConfirm', () => { setConfirming(false); void controller.publish(true); }, 'qandeel-replay-distribution-publish-confirm')}
          {action('cancel', () => setConfirming(false), 'qandeel-replay-distribution-publish-back')}
        </View>
      ) : null}
      {uploading ? (
        <View testID="qandeel-replay-distribution-uploading" style={{ gap: 8 }}>
          <Text accessibilityLiveRegion="polite" style={{ ...typeStyle('supporting'), color: palette.secondary, writingDirection: dir, textAlign: side }}>
            {percent === null ? copy.uploading : `${copy.uploading} ${percent}%`}
          </Text>
          {action('cancel', () => void controller.cancel(), 'qandeel-replay-distribution-cancel')}
        </View>
      ) : null}
      {state.activity?.kind === 'SAVE' ? action('cancel', () => void controller.cancel(), 'qandeel-replay-distribution-save-cancel') : null}
      {state.published && !busy ? (
        <View style={{ gap: 8 }}>
          {state.notice !== 'PUBLISHED' ? text('published') : null}
          {live ? action('withdraw', () => void controller.withdraw(), 'qandeel-replay-distribution-withdraw') : null}
        </View>
      ) : null}
      {state.notice !== null ? (
        <Text testID="qandeel-replay-distribution-notice" accessibilityLiveRegion="polite"
          style={{ ...typeStyle('supporting'), color: palette.secondary, writingDirection: dir, textAlign: side }}>{copy[NOTICE[state.notice]]}</Text>
      ) : null}
      {action('discard', () => { controller.discard(); onClose(); }, 'qandeel-replay-distribution-close')}
    </View>
  );
}
