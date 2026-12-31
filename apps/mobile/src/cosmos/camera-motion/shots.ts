/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 — the guided camera's shot vocabulary and framing, shared by every surface.
 *
 * Moved unchanged from the Replay camera plan (camera-plan v1.2: `frame`, `at`, the 56-point margin), so the Replay,
 * its video and the live guidance frame a topic, a group of topics or a relation the same way. The depth vocabulary is
 * the production COSMOS one (scale 8^rung over the five Personal depths WORLD → THREAD → SESSION → AO → SP).
 */
import { clampScale, type NasijCamera } from '../core/camera';
import { rungScale } from '../core/stage';
import type { GuidedView } from './path';

/** PROPOSED (VG-CP2A) vocabulary of REPLAY-COSMOS-01, now COSMOS's: what a guided move is for. */
export type ShotKind = 'APPROACH_TOPIC' | 'FRAME_ESTABLISHED_TOPICS' | 'REVEAL_CONNECTION' | 'FOLLOW_CONNECTION' | 'CLOSING_OVERVIEW'
  /** R3 WP2 (AM-04): the live camera arrives where the understanding is: the person's words, the conclusion, its sources. */
  | 'APPROACH_KNOWLEDGE';

export const GUIDED_RUNGS = 5;
export const SHOT_MARGIN = 56;
export const ORIGIN_CAMERA: NasijCamera = { cx: 0, cy: 0, scale: 1 };
/** How far above the centre an approached topic is drawn (points), so its name and what it holds read below it. */
export const APPROACH_LIFT = 26;

export interface GuidedPoint { readonly x: number; readonly y: number }

/** The camera that frames `points` with the shot margin, no closer than `maxScale` (the plan's `frame`). */
export function frameCamera(view: GuidedView, points: readonly GuidedPoint[], maxScale: number): NasijCamera {
  if (points.length === 0) return ORIGIN_CAMERA;
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of points) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
  const w = Math.max(1e-6, maxX - minX); const h = Math.max(1e-6, maxY - minY);
  const s = Math.min(maxScale, (view.width - 2 * SHOT_MARGIN) / w, (view.height - 2 * SHOT_MARGIN - 80) / h);
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 + 12 / s, scale: clampScale(s, GUIDED_RUNGS) };
}

/** R3 WP2 (AM-04): whether one glass can hold `points` at all: in a wide world two topics may lie too far apart for any framing. */
export function frameHolds(view: GuidedView, points: readonly GuidedPoint[]): boolean {
  const xs = points.map((p) => p.x); const ys = points.map((p) => p.y); const { scale } = frameCamera(view, points, 1);
  return (Math.max(...xs) - Math.min(...xs)) * scale <= view.width && (Math.max(...ys) - Math.min(...ys)) * scale <= view.height;
}

/** The camera at `rung`'s scale on `p`, the point drawn `yShift` points above the centre (the plan's `at`). */
export const approachCamera = (p: GuidedPoint, rung: number, yShift = 0): NasijCamera => ({ cx: p.x, cy: p.y + yShift / rungScale(rung), scale: rungScale(rung) });
