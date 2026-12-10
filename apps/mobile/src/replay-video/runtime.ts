/**
 * S8B-07 CP2-B G-1 — «إنشاء فيديو» for one runtime generation: its controller on the generation's own transports (the
 * API's creator path and the Replay Media Service, each bound to the bundle's auth generation) and the live call that
 * outranks it. The integration owner obtains it per generation and disposes it on retire; it builds nothing itself.
 */
import { TransientMediaApiClient, type LiveCallSignal } from '../original-audio';
import type { TransientMediaFetch } from '../original-audio/transient-media-api';
import { createReplayDistributionClient } from '../replay-distribution/client';
import { createReplayExportAudio, createReplayWorkerRenderer, loadReplayExportNative, type ReplayExportAudioFetch } from '../replay-export';
import { loadReplayDeliveryNative } from '../replay-export/native';
import { timeSlicedYield } from '../replay-export/export-yield';
import type { ReplayVideoApi } from './video-api';
import { createReplayVideoController, type ReplayVideoController } from './video-controller';

/** The transports the runtime entry hands over for one bundle. */
export interface ReplayVideoTransports {
  readonly api: ReplayVideoApi;
  /** The Replay Media Service's origin and its seam (the export's audio and the video's delivery). */
  readonly media: { readonly baseUrl: string; readonly fetch: ReplayExportAudioFetch };
  readonly authorization: () => Record<string, string> | null;
}

/** While the server prepares the export's audio parts: asked once a second, for at most two minutes. */
export const REPLAY_VIDEO_AUDIO_WAIT_MS = 1000;
export const REPLAY_VIDEO_AUDIO_ASKS = 120;

/** Null without transports (no Replay Media origin): nothing is offered. */
export function createReplayVideoRuntime(transports: ReplayVideoTransports | null, liveCall: LiveCallSignal,
  newCommandId: () => string): ReplayVideoController | null {
  if (transports === null) return null;
  const native = loadReplayExportNative();
  // RB-2 / S4's own client on the same origin and seam: for a video made before the first Play only (PO option (a)).
  const transient = new TransientMediaApiClient({ baseUrl: transports.media.baseUrl, fetch: transports.media.fetch as unknown as TransientMediaFetch });
  return createReplayVideoController({
    api: transports.api,
    distribution: createReplayDistributionClient(transports.media),
    native,
    delivery: loadReplayDeliveryNative(),
    audio: (packageId, commandId, presentation) => createReplayExportAudio({
      baseUrl: transports.media.baseUrl, fetch: transports.media.fetch, authorization: transports.authorization,
      native: { fetchAudio: (url, headers, part) => (native === null ? Promise.reject(new Error('REPLAY_EXPORT_NATIVE')) : native.fetchAudio(url, headers, part)) },
      packageId, commandId, presentation,
      wait: () => new Promise((resolve) => setTimeout(resolve, REPLAY_VIDEO_AUDIO_WAIT_MS)), maxAsks: REPLAY_VIDEO_AUDIO_ASKS,
    }),
    renderer: (scene, images) => createReplayWorkerRenderer(scene, images),
    liveCall,
    authorization: transports.authorization,
    newCommandId,
    now: () => performance.now(),
    // Task 10 (QRE-02 correction, Workstream C): the app gets the thread back by time, not after every frame (a timer
    // fires only on a display frame, which capped the export at the display's refresh rate; `export-yield.ts`).
    yieldToApp: timeSlicedYield(() => performance.now(), () => new Promise((resolve) => setTimeout(resolve, 0))),
    historical: (replayId, versionId) => transient.availability(replayId, versionId),
    attention: (replayId, versionId) => transient.attention(replayId, versionId),
  });
}
