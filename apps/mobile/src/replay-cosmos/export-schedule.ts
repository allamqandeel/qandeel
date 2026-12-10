/**
 * S8B-07 CP2-A.2 CP-β — the exported video's frame schedule (the PO's CP-α decisions, 2026-11-28, record §22.8), pure:
 * which presentation time each video frame shows, whether it is drawn or the previous texture is submitted again, and
 * the atmosphere's drift clock it is drawn at. It draws nothing and reads no clock: the export engine walks it.
 *
 *  - Content: one frame every 1 / fps from 0 to the presentation's end (`durationMs`), frame k at k · 1000 / fps.
 *  - Closing: the final valid historical map is HELD for `CLOSING_HOLD_MS` after the end — frames at
 *    durationMs + j · 1000 / fps, so the closing knowledge (drawn at t ≥ durationMs, never before) is what is held. No
 *    card, logo, music or new element: the same frame function at those times.
 *  - Closing sequence (QRE-02 correction round 01, the PO's decision of 2026-12-09): where several disclosures close the
 *    Replay, the frames after the end first step through them (`replayClosingTailMs`: each at its own time, and the
 *    camera's way out), and the hold follows the last of them. With at most one closing disclosure the tail is 0 and
 *    the schedule is exactly the two-second hold.
 *  - B′0: a frame whose complete state (`replayFrameFacts` without t: camera, anchor, segment, knowledge, reveal mix,
 *    attention) equals the previous frame's is NOT drawn again; the previous texture is resubmitted. Any change of the
 *    camera, the knowledge, the labels or the scene state draws the frame at full quality.
 *  - Drift: the atmosphere's drift clock advances one frame (1 / fps) only on a drawn frame, so a genuine hold is
 *    frozen and the drift resumes without a jump; it never runs ahead of presentation time.
 *
 * The in-app Replay is not scheduled here: it keeps presentation time as its drift clock and its own closing policy.
 */
import { replayClosingTailMs } from './camera-plan';
import { replayFrameFacts, type ReplayCosmosScene, type ReplayFrameFacts } from './frame';

export const EXPORT_FPS = 30;
/** The PO's closing decision: the final valid map held two seconds after the content ends. */
export const CLOSING_HOLD_MS = 2000;

export interface ReplayExportFrame {
  /** The video frame's index; its presentation timestamp is index · 1e6 / fps µs. */
  readonly index: number;
  /** The presentation time the frame shows. */
  readonly t: number;
  /** The atmosphere's drift clock it is drawn at (ms); equal to the previous frame's when `reuse`. */
  readonly driftMs: number;
  /** true: the frame's state equals the previous frame's, so the previous texture is submitted again (B′0). */
  readonly reuse: boolean;
  /** true from the first frame at or after the presentation's end (the closing hold). */
  readonly closing: boolean;
  readonly facts: ReplayFrameFacts;
}

/** The video frame count: the content frames, the closing sequence's tail (0: none) and the closing hold. */
export function replayExportFrameCount(durationMs: number, fps = EXPORT_FPS, closingTailMs = 0): number {
  return Math.round((durationMs * fps) / 1000) + Math.ceil((closingTailMs * fps) / 1000 - 1e-9) + Math.round((CLOSING_HOLD_MS * fps) / 1000);
}

/** The scene's own video frame count (its closing sequence included). */
export function replayExportSceneFrameCount(scene: ReplayCosmosScene, fps = EXPORT_FPS): number {
  return replayExportFrameCount(scene.timeline.durationMs, fps, replayClosingTailMs(scene.timeline, scene.plan));
}

/** The presentation time of video frame `index`. */
export function replayExportTime(durationMs: number, index: number, fps = EXPORT_FPS): number {
  const content = Math.round((durationMs * fps) / 1000);
  return index < content ? (index * 1000) / fps : durationMs + ((index - content) * 1000) / fps;
}

/** A frame's state for B′0: every fact but t (so two instants that draw the same frame compare equal). */
export function replayFrameStateKey(facts: ReplayFrameFacts): string {
  return JSON.stringify({ ...facts, t: 0 });
}

/** The schedule, frame by frame (lazily: a five-minute video is 9 000 frames, never all held at once). */
export function* replayExportSchedule(scene: ReplayCosmosScene, fps = EXPORT_FPS): Generator<ReplayExportFrame> {
  const durationMs = scene.timeline.durationMs;
  const count = replayExportSceneFrameCount(scene, fps);
  let previous: string | null = null;
  let drawn = 0;
  for (let index = 0; index < count; index += 1) {
    const t = replayExportTime(durationMs, index, fps);
    const facts = replayFrameFacts(scene, t);
    const key = replayFrameStateKey(facts);
    const reuse = previous !== null && key === previous;
    if (!reuse && previous !== null) drawn += 1;
    previous = key;
    yield { index, t, driftMs: (drawn * 1000) / fps, reuse, closing: t >= durationMs, facts };
  }
}
