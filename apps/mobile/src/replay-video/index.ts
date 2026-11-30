/**
 * S8B-07 CP2-B G-1 — «إنشاء فيديو» inside the Replay Player, end to end (the ONE product surface that starts an export).
 */
export { createReplayVideoApi, decodeVideoAvailability, decodeVideoPackage, decodeVideoPublish, decodeVideoUnpublish,
  type ReplayVideoApi, type ReplayVideoApiConfig, type ReplayVideoAvailability, type ReplayVideoDestination } from './video-api';
export { buildReplayVideoScene, type ReplayVideoScene, type ReplayVideoSceneInput } from './scene';
export { createReplayVideoController, type ReplayVideoController, type ReplayVideoPorts, type ReplayVideoState, type ReplayVideoTarget } from './video-controller';
export { REPLAY_VIDEO_AUDIO_ASKS, REPLAY_VIDEO_AUDIO_WAIT_MS, createReplayVideoRuntime, type ReplayVideoTransports } from './runtime';
export { REPLAY_VIDEO_CREATE_TEST_ID, REPLAY_VIDEO_NOTICE_MS, useReplayVideoEntry, type ReplayVideoAction, type ReplayVideoEntry } from './ReplayVideo';
