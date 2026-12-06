/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7) — the ONE guided camera path of COSMOS, shared by Live, the
 * in-app Replay and the exported video.
 *
 * The van Wijk–Nuij path ("Smooth and efficient zooming and panning", 2003; ρ = √2), moved here unchanged from the
 * Replay camera plan (REPLAY-COSMOS-01 camera-plan v1.2) so that every surface travels the same curve: the Replay plan
 * and the video evaluate it at presentation time, the live canvas evaluates it on the UI thread at its own frame clock.
 * The arithmetic is the plan's own, in the same order, so a Replay frame and an export frame are unchanged by the move.
 *
 * A path is plain DATA (`GuidedPath`): numbers only, so a Reanimated worklet can carry it and evaluate it per frame
 * (`guidedCameraAt` is a worklet). Nothing here reads a clock, a touch or a knowledge event.
 */
import type { NasijCamera } from '../core/camera';

export interface GuidedView { readonly width: number; readonly height: number }

export const GUIDED_RHO = Math.SQRT2;

/** A van Wijk–Nuij path between two cameras for one view width: everything evaluating it needs, as numbers. */
export interface GuidedPath {
  readonly fromCx: number; readonly fromCy: number; readonly fromScale: number;
  readonly toCx: number; readonly toCy: number; readonly toScale: number;
  /** Visible width (world units) at the start. */
  readonly w0: number;
  /** World distance between the centres. */
  readonly u1: number;
  /** 1 for a pure zoom (no pan): `k` is its direction; 0 otherwise. */
  readonly zoomOnly: number;
  readonly k: number;
  readonly R0: number;
  /** The path length S (screen-width units): what a duration is proportional to. */
  readonly S: number;
}

export function guidedPath(view: GuidedView, a: NasijCamera, b: NasijCamera): GuidedPath {
  const w0 = view.width / a.scale; const w1 = view.width / b.scale; const u1 = Math.hypot(b.cx - a.cx, b.cy - a.cy);
  const r2 = GUIDED_RHO * GUIDED_RHO; const r4 = r2 * r2;
  const base = { fromCx: a.cx, fromCy: a.cy, fromScale: a.scale, toCx: b.cx, toCy: b.cy, toScale: b.scale, w0, u1 };
  if (u1 < 1e-9 * Math.max(w0, w1)) {
    const k = w1 > w0 ? 1 : -1; const S = Math.abs(Math.log(w1 / w0)) / GUIDED_RHO;
    return { ...base, zoomOnly: 1, k, R0: 0, S };
  }
  const bb = (wi: number, sign: number) => (w1 * w1 - w0 * w0 + sign * r4 * u1 * u1) / (2 * wi * r2 * u1);
  const r = (x: number) => Math.log(-x + Math.sqrt(x * x + 1));
  const R0 = r(bb(w0, 1)); const R1 = r(bb(w1, -1)); const S = (R1 - R0) / GUIDED_RHO;
  return { ...base, zoomOnly: 0, k: 0, R0, S };
}

/** The path at arc length s: the distance travelled `u` and the visible width `w`. */
export function guidedPointAt(path: GuidedPath, s: number): { u: number; w: number } {
  'worklet';
  if (path.zoomOnly === 1) return { u: 0, w: path.w0 * Math.exp(path.k * GUIDED_RHO * s) };
  const r2 = GUIDED_RHO * GUIDED_RHO;
  return {
    u: (path.w0 / r2) * (Math.cosh(path.R0) * Math.tanh(GUIDED_RHO * s + path.R0) - Math.sinh(path.R0)),
    w: (path.w0 * Math.cosh(path.R0)) / Math.cosh(GUIDED_RHO * s + path.R0),
  };
}

export function easeInOutCubic(x: number): number {
  'worklet';
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * The camera at `progress` (0 … 1 of the segment's time, before the ease) along `path`, for a view `viewWidth` wide.
 * The Replay plan's own evaluation (camera-plan v1.2 `cameraAt`), unchanged.
 */
export function guidedCameraAt(path: GuidedPath, viewWidth: number, progress: number): NasijCamera {
  'worklet';
  const e = easeInOutCubic(Math.min(1, Math.max(0, progress)));
  const at = guidedPointAt(path, path.S * e);
  const f = path.u1 > 0 ? at.u / path.u1 : 0;
  return { cx: path.fromCx + (path.toCx - path.fromCx) * f, cy: path.fromCy + (path.toCy - path.fromCy) * f, scale: viewWidth / at.w };
}

/** Duration proportional to the path length (PROPOSED 1 s per unit S), 1.8 s … 6 s: the Replay plan's own rule. */
export const guidedDurationFor = (S: number): number => Math.round(Math.min(6000, Math.max(1800, 1000 * S)));
