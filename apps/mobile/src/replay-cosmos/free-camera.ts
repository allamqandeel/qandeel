/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7) — the in-app Replay's FREE camera: how the reader's pan and
 * pinch move the camera over the knowledge of the selected historical moment, and how pressing "Guided view" carries it
 * back to the guided camera. Pure camera arithmetic (no clock, no touch, no knowledge): `ReplayCosmosStage` feeds it the
 * gesture, `ReplayCosmosWorld` holds the result as presentation state.
 *
 * What the free camera can never do: change what is known at t, the timeline, or the plan (it is drawn INSTEAD of the
 * plan's camera, never written into it), nor reach the export (the export's frame takes no camera of the reader's). It
 * reveals nothing new: every depth drawn is the stage the Replay disclosed for the moment shown.
 *
 * The depths are the production COSMOS five (WORLD → THREAD → SESSION → AO → SP; scale 8^rung), the pinch clamped by the
 * live canvas's own rubber band (`clampScale(s, 5)`), the world point under the fingers kept under them (`zoomAbout`).
 */
import { clampScale, zoomAbout, type NasijCamera, type NasijView } from '../cosmos/core/camera';
import { guidedCameraAt, guidedPath } from '../cosmos/camera-motion/path';

/** The Personal depths the free camera may travel through. */
export const REPLAY_FREE_RUNGS = 5;
/** PROPOSED (Task 7): how long "Guided view" takes to carry the reader's camera back to the guided one. */
export const REPLAY_REJOIN_MS = 700;

/** The Replay frame's view: the camera's (cx, cy) is drawn at the frame's centre. */
export const replayFreeView = (width: number, height: number): NasijView => ({ width, height, focusX: width / 2, focusY: height / 2 });

/** The camera after the fingers moved (dx, dy) points: the world follows them. */
export const panCamera = (camera: NasijCamera, dx: number, dy: number): NasijCamera => ({ cx: camera.cx - dx / camera.scale, cy: camera.cy - dy / camera.scale, scale: camera.scale });

/**
 * The camera after a pinch step: the world point that was under the fingers' midpoint (fromX, fromY) is under the new
 * midpoint (toX, toY), at `scale` (clamped to the five depths' rubber band).
 */
export function pinchCamera(camera: NasijCamera, view: NasijView, fromX: number, fromY: number, toX: number, toY: number, scale: number): NasijCamera {
  return panCamera(zoomAbout(camera, view, fromX, fromY, clampScale(scale, REPLAY_FREE_RUNGS)), toX - fromX, toY - fromY);
}

/**
 * The rejoin at `elapsedMs` after "Guided view": along the shared guided path from the reader's camera (`from`) to the
 * guided camera now (`to`, which may itself be moving while the Replay plays). Null once it has arrived.
 */
export function rejoinCameraAt(from: NasijCamera, to: NasijCamera, view: { readonly width: number; readonly height: number }, elapsedMs: number): NasijCamera | null {
  if (elapsedMs >= REPLAY_REJOIN_MS) return null;
  return guidedCameraAt(guidedPath(view, from, to), view.width, elapsedMs / REPLAY_REJOIN_MS);
}
