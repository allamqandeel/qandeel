/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 — label legibility during a guided move, ONE rule for every surface.
 *
 * A label layer is laid out for one scale and drawn at `sc` times it while the camera moves. Inside the comfortable band
 * (1 / LABEL_LEGIBLE_BAND ... LABEL_LEGIBLE_BAND) it is drawn as it is; beyond it, it fades smoothly (smoothstep in
 * |ln sc|) and rests from LABEL_REST_RATIO on (either way). PROPOSED (Task 7): 1.5 and 3 - a name drawn half again its
 * size still reads whole; at three times its size it runs off the frame. At rest (sc = 1) it is exactly 1.
 * The Replay frame and its video apply it to every label layer; the live canvas applies it while a guided fly travels.
 */
export const LABEL_LEGIBLE_BAND = 1.5;
export const LABEL_REST_RATIO = 3;

export function labelLegibility(sc: number): number {
  'worklet';
  const d = Math.abs(Math.log(sc)); const lo = Math.log(LABEL_LEGIBLE_BAND); const hi = Math.log(LABEL_REST_RATIO);
  if (d <= lo) return 1;
  if (d >= hi) return 0;
  const x = (d - lo) / (hi - lo);
  return 1 - x * x * (3 - 2 * x);
}
