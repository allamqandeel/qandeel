/**
 * S8B-07 CP2-A.2 CP-β.2 — the Replay video export's native half, as the JS export engine sees it
 * (`modules/qandeel-replay-export`: Android's MediaCodec writer; CP-β.4, iOS's VideoToolbox / AVAssetWriter writer).
 * `null` on any other platform, under Jest, and on any build where it is not linked: then no export is offered at all.
 *
 * THE PLATFORM BOUNDARY. Everything platform-specific lives behind this interface: the encoder and its own render
 * thread and GPU context, the app-private not-backed-up folder, the audio fetch, the heat listener and the watchdog.
 * The engine, the frame executor and the worker renderer are shared and contain no platform branch. A platform's
 * module takes each frame as RGBA_8888, premultiplied, 720 × 1280 rows of 2880 bytes (the shared renderer's readback),
 * and converts it to its encoder's own input itself; iOS's writer implements this same interface (CP-β.4), with the same
 * reasons, the same heat scale and the same rules for the audio parts.
 */
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export interface ReplayExportCapability {
  readonly capable: boolean;
  /** Every reason the phone cannot export now (D-7): encoder, memory, heat, storage. */
  readonly reasons: readonly string[];
  readonly encoder: string | null;
}

/** What the encode did: counts and timings only, never anything of the Replay's content. */
export interface ReplayExportFinish {
  readonly ok: boolean;
  readonly encoder: string;
  readonly framesIn: number;
  readonly framesOut: number;
  readonly videoBytes: number;
  readonly audioUnits: number;
  readonly primingDropped: number;
  readonly encoderDelay: number;
  readonly audioRate: number;
  /** CP-β.3: how many parts of the server's audio were muxed, and the encoders' trailing flush units dropped at their ends. */
  readonly audioParts: number;
  readonly tailDropped: number;
  readonly error: string | null;
  /** The committed-to-be file's size (the faststarted MP4). */
  readonly bytes: number;
  /** The encode's own `.partial` before faststart. */
  readonly partialBytes: number;
  /** The most the export held on storage at once: the `.partial` and its faststarted copy, both present while copied. */
  readonly peakBytes: number;
  /**
   * CP2-B (P-3): QANDEEL_REPLAY_EXPORT_SANITIZATION_V1, applied natively in place to the faststarted file before it can be
   * committed (a refusal keeps no file: `ok` false, `error` "sanitize <WORD>"): its time, the boxes it turned into `free`,
   * and the movie header's size. Never anything of the Replay's content.
   */
  readonly sanitizeMs?: number;
  readonly sanitizedBoxes?: number;
  readonly moovBytes?: number;
}

/** Why the native watchdog stopped an export: heat at SEVERE, no progress (a stalled draw or encode), or the encoder. */
export type ReplayExportStopReason = 'THERMAL' | 'STALL' | 'ENCODER';

export interface ReplayExportNative {
  capability(width: number, height: number, durationMs: number): ReplayExportCapability;
  /** Empties the app-private, not-backed-up export folder; returns how many files went. */
  sweep(): number;
  /** The export folder: the only place the export's own inputs (the server's audio files) may be written. */
  folder(): string;
  /** The heat now, on Android's PowerManager scale (0 NONE … 6 SHUTDOWN); iOS maps its thermal state onto it (CP-β.4). */
  thermal(): number;
  /**
   * Fetches one part of the server's video-grade audio (CP-β.3: 0206 cuts it into parts of at most 20 minutes; `part` is
   * its index) into the export folder (natively: the JS side cannot write there) and resolves with its path. https only
   * (or the device's own loopback); `discard` cancels it and leaves no file.
   */
  fetchAudio(url: string, headers: Readonly<Record<string, string>>, part: number): Promise<string>;
  /**
   * Starts the encode. The audio is the server's parts in order (none: a silent video), each at its start on the video's
   * timeline (µs, the first at 0); every one is copied, never re-encoded, and deleted once muxed.
   */
  begin(id: string, width: number, height: number, fps: number, bitrateCeiling: number, iframeSec: number, audioPaths: readonly string[], audioStartsUs: readonly number[]): { readonly encoder: string };
  /** Resolves when the encoder's bounded frame queue has a free slot (rejects once the export is stopped). */
  ready(): Promise<void>;
  /** One drawn frame: its RGBA pixels (copied at once), at a strictly increasing presentation time (µs). */
  frameRgba(pixels: Uint8Array, ptsUs: number): void;
  /** B′0: the last frame's pixels again, exactly, at a later presentation time (µs). */
  repeat(ptsUs: number): void;
  /** Ends the encode off the JS thread; the file is kept only when every frame put in came out. */
  finish(): Promise<ReplayExportFinish>;
  /** The verified file becomes the export's unsaved MP4; returns its path. */
  commit(): string;
  /** Cancels (or discards a finished, uncommitted export) and the audio fetch, and deletes every file of them. */
  discard(): number;
  /** The native watchdog's stop (heat or a stall), even while a draw or an encode never returns. */
  addListener(event: 'onStop', listener: (event: { readonly reason: ReplayExportStopReason }) => void): { remove(): void };
}

/** CP2-B (contract v0.2 FINAL §3, §4, §10): what a delivery of the working copy did, as the platform states it. */
export type ReplaySaveOutcome = 'SAVED' | 'DENIED' | 'CANCELLED' | 'UNAVAILABLE' | 'NOT_DELIVERABLE' | 'FAILED';
/** Android: HANDED (the chooser has the file: nothing was sent); iOS: COMPLETED / CANCELLED from the activity sheet. */
export type ReplayShareOutcome = 'HANDED' | 'COMPLETED' | 'CANCELLED' | 'NOT_DELIVERABLE' | 'FAILED';

/**
 * CP2-B — the finished video's deliveries, natively, from the ONE sanitized working copy (the committed MP4 and its
 * `.sanitized` marker in the export folder; anything else is NOT_DELIVERABLE). Never re-rendered for a destination.
 */
export interface ReplayDeliveryNative {
  /** The working copy's size and SHA-256 (read natively, off the JS thread); null when it is not deliverable. */
  workingCopy(path: string): Promise<{ readonly bytes: number; readonly sha256: string } | null>;
  /** DOWNLOAD: Android MediaStore `Movies/QANDEEL` (API 29+, no permission); iOS Photos with add-only access. */
  saveToLibrary(path: string): Promise<ReplaySaveOutcome>;
  share(path: string): Promise<ReplayShareOutcome>;
  /** PUBLISH: the working copy as the reservation's one PUT; `status` 0 when cancelled or unreachable. */
  upload(url: string, headers: Readonly<Record<string, string>>, path: string): Promise<{ readonly status: number; readonly body: string }>;
  /** Cancels a running save (its pending row deleted) or upload (its connection closed), at once. */
  cancelDelivery(): void;
  /** Revokes the share's grants and deletes the working copy and its marker. */
  discardWorkingCopy(path: string): boolean;
  /** The upload's progress (bytes of the working copy sent so far, and its length). */
  addListener(event: 'onUploadProgress', listener: (event: { readonly sent: number; readonly total: number }) => void): { remove(): void };
}

export function loadReplayDeliveryNative(): ReplayDeliveryNative | null {
  return Platform.OS === 'android' || Platform.OS === 'ios' ? requireOptionalNativeModule<ReplayDeliveryNative>('QandeelReplayExport') : null;
}

export function loadReplayExportNative(): ReplayExportNative | null {
  return Platform.OS === 'android' || Platform.OS === 'ios' ? requireOptionalNativeModule<ReplayExportNative>('QandeelReplayExport') : null;
}
