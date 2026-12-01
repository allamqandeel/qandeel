/**
 * S8B-07 CP2-B (contract v0.2 FINAL §10) — the preview of the working copy: expo-video (~57.0.3, the SDK 57 bundled
 * version; the task's ONLY new dependency), playing the sanitized file in place (no copy is made for it). Paused at first;
 * the system controls are the player's own.
 */
import { useVideoPlayer, VideoView } from 'expo-video';

export interface ReplayVideoPreviewProps {
  /** The working copy's file path. */
  readonly path: string;
  readonly accessibilityLabel: string;
}

export function ReplayVideoPreview({ path, accessibilityLabel }: ReplayVideoPreviewProps) {
  const player = useVideoPlayer(path.startsWith('file://') ? path : `file://${path}`, (p) => {
    p.loop = false;
  });
  return (
    <VideoView player={player} nativeControls contentFit="contain" accessibilityLabel={accessibilityLabel}
      style={{ width: '100%', aspectRatio: 9 / 16, maxHeight: 360 }} testID="qandeel-replay-distribution-preview" />
  );
}
