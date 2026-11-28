/**
 * S8B-07 CP2-A.2 CP-β.2 — the Replay video export's native half, as the JS export engine sees it
 * (`modules/qandeel-replay-export`, Android). `null` off Android, under Jest, and on any build where it is not linked:
 * then no export is offered at all (iOS's writer is CP-β.4's).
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
  readonly error: string | null;
  readonly bytes: number;
}

export interface ReplayExportNative {
  capability(width: number, height: number, durationMs: number): ReplayExportCapability;
  /** Empties the app-private, not-backed-up export folder; returns how many files went. */
  sweep(): number;
  /** The export folder: the only place the export's own inputs (the server's audio file) may be written. */
  folder(): string;
  /** PowerManager's thermal status now (0 NONE … 6 SHUTDOWN). */
  thermal(): number;
  begin(id: string, width: number, height: number, fps: number, bitrateCeiling: number, iframeSec: number, audioPath: string | null): { readonly encoder: string };
  /** One frame: the renderer's GPU texture, at a strictly increasing presentation time (µs). */
  frame(texture: number, ptsUs: number): void;
  finish(): ReplayExportFinish;
  /** The verified file becomes the export's unsaved MP4; returns its path. */
  commit(): string;
  /** Cancels (or discards a finished, uncommitted export) and deletes every file of it. */
  discard(): number;
}

export function loadReplayExportNative(): ReplayExportNative | null {
  return Platform.OS === 'android' ? requireOptionalNativeModule<ReplayExportNative>('QandeelReplayExport') : null;
}
