/**
 * R3 WP2 (AM-01 / AM-02 / AM-04) - which parts of a large Personal world are prepared for drawing, and when.
 *
 * The glass is ready first, at once: what the person is looking at is never waited for. What lies around it (a glass and a
 * quarter each way, moved to the side the camera is going to), the step above and what the next step in will show of this same
 * glass are prepared next, a few at a time between the phone's other work. A camera about to travel says where (`cover`), and
 * those places are prepared before it leaves. While a finger is still moving the world, `look` moves the window with it. What
 * has been left behind is simply no longer prepared; it stays in the world, to see and to tap.
 * A small world is not divided at all: it is drawn whole, as it always was.
 */
import type { NasijCamera } from '../core/camera';
import { rungScale, type SceneInput, type StageLayer } from '../core/stage';
import { createTileStore, indexOfScene, meets, tilesIn, tileSide, reachOfTiles, grown, type Area, type SceneIndex, type TileKey } from '../core/tiles';

/** Above this many topics and conclusions a rung is drawn as parts. */
export const WHOLE_UP_TO = 120;
/** The window about the camera, and how far the camera may go from its middle before it is moved: in glasses, each way. */
const WINDOW = 1.25;
const SLACK = 0.4;
const LEAD = 0.3;
/** One slice of preparing ahead, in ms; the rest of the phone's work goes between two slices. */
const SLICE_MS = 8;
/** The longest that parts made ahead wait to be added together. */
const TOGETHER_MS = 400;

export interface WindowGlass { readonly width: number; readonly height: number; readonly focusX: number; readonly focusY: number }
export interface WorldWindowPorts {
  /** More of the world is ready to be drawn. */
  readonly onGrown: () => void;
  readonly now?: () => number;
  readonly later?: (run: () => void) => () => void;
}
export type Cover = 'WHOLE' | 'READY' | 'PREPARING';
export interface WorldWindow {
  /** Grows with every change of what is prepared: part of what a drawing is made from. */
  revision(): number;
  setGlass(glass: WindowGlass): void;
  /** The camera is (or a finger holds it) here. True when the window moved. */
  look(camera: NasijCamera): boolean;
  /**
   * Prepare these views too, before anything else, and keep them until the next `cover`. PREPARING: `ready` is told once, when
   * they are drawn; READY: they are already; WHOLE: the world is not divided, there is nothing to prepare.
   */
  cover(cameras: readonly NasijCamera[], ready?: () => void): Cover;
  /** The layer a rung draws now, or null: small enough to be drawn whole. */
  layer(scene: SceneInput, rung: number): StageLayer | null;
  /** True once everything the window asks for is prepared. */
  settled(): boolean;
  dispose(): void;
}

export function createWorldWindow({ onGrown, now = () => performance.now(), later = (run) => { const t = setTimeout(run, 0); return () => clearTimeout(t); } }: WorldWindowPorts): WorldWindow {
  const store = createTileStore();
  const indexes = new WeakMap<readonly unknown[], SceneIndex>();
  let glass: WindowGlass = { width: 412, height: 915, focusX: 206, focusY: 457 };
  let camera: NasijCamera | null = null;
  let covered: readonly NasijCamera[] = [];
  let whenCovered: (() => void) | null = null;
  let revision = 0;
  /** Where each rung's window stands: its middle, a little ahead of the camera. */
  const middles = new Map<number, { x: number; y: number; from: NasijCamera }>();
  const scenes = new Map<number, SceneIndex>();
  let cancel: (() => void) | null = null;
  let disposed = false;

  /** What the glass shows with the camera there, grown by a share of itself. */
  const seen = (at: NasijCamera, share = 0): Area => {
    const w = glass.width / at.scale; const h = glass.height / at.scale;
    const left = at.cx - glass.focusX / at.scale; const top = at.cy - glass.focusY / at.scale;
    return { minX: left - w * share, minY: top - h * share, maxX: left + w * (1 + share), maxY: top + h * (1 + share) };
  };
  const depthOf = (at: NasijCamera): number => Math.max(0, Math.log(at.scale) / Math.log(8));
  /** The rungs a camera at that scale draws (two, between steps). */
  const draws = (at: NasijCamera, rung: number): boolean => Math.abs(depthOf(at) - rung) < 0.999;

  /** What must be there at once: what is on the glass. */
  const urgent = (rung: number): Area[] => (camera !== null && draws(camera, rung) ? [seen(camera)] : []);
  /** The views asked for by name: a camera is about to go there. */
  const promised = (rung: number): Area[] => covered.filter((c) => draws(c, rung)).map((c) => seen(c, 0.15));
  /** What is prepared ahead: the window about the camera, and the step in that this very glass can open into. */
  const ahead = (rung: number): Area[] => {
    if (camera === null) return [];
    const middle = middles.get(rung) ?? { x: camera.cx, y: camera.cy };
    const out: Area[] = [];
    if (rung <= depthOf(camera) + 1.001) out.push(seen({ cx: middle.x, cy: middle.y, scale: Math.max(camera.scale, rungScale(rung)) }, WINDOW - 0.5));
    if (rung > depthOf(camera) && rung <= depthOf(camera) + 1.001) out.push(seen(camera));
    // The rubber band shows more than a glass of its rung.
    if (draws(camera, rung) && camera.scale < rungScale(rung)) out.push(seen(camera, 0.25));
    return out;
  };
  const indexOf = (scene: SceneInput): SceneIndex => {
    const held = indexes.get(scene.entities);
    if (held !== undefined && held.input === scene) return held;
    // The same marks under another selection or another word: only what it says changed, not where anything is.
    const index = held === undefined ? indexOfScene(scene) : { ...held, input: scene };
    indexes.set(scene.entities, index);
    return index;
  };
  const keysOf = (index: SceneIndex, rung: number, areas: readonly Area[]): TileKey[] => {
    const seenKeys = new Set<string>();
    return areas.flatMap((area) => tilesIn(index, rung, area)).filter((key) => { const name = `${key.x}|${key.y}`; if (seenKeys.has(name)) return false; seenKeys.add(name); return true; });
  };
  const areaOf = (key: TileKey): Area => { const side = tileSide(key.rung); return { minX: key.x * side, minY: key.y * side, maxX: (key.x + 1) * side, maxY: (key.y + 1) * side }; };
  /** The rungs in the order they matter: the one on the glass, the next one in, then outward. */
  const byNeed = (): number[] => { const d = camera === null ? 0 : Math.round(depthOf(camera)); return [...scenes.keys()].sort((a, b) => Math.abs(a - d - 0.1) - Math.abs(b - d - 0.1)); };
  const missing = function* (): Generator<{ index: SceneIndex; key: TileKey }> {
    for (const rung of byNeed()) {
      const index = scenes.get(rung)!;
      for (const key of keysOf(index, rung, promised(rung))) if (store.held(index, key) === null) yield { index, key };
    }
    const told = whenCovered; whenCovered = null;
    if (told !== null) arrived.push(told);
    for (const rung of byNeed()) {
      const index = scenes.get(rung)!;
      for (const key of keysOf(index, rung, ahead(rung))) if (store.held(index, key) === null) yield { index, key };
    }
  };
  const arrived: (() => void)[] = [];
  let unsaid = false; let lastGrown = 0;
  const step = () => {
    cancel = null;
    if (disposed) return;
    const until = now() + SLICE_MS; let made = 0; let more = false;
    for (const { index, key } of missing()) {
      if (made > 0 && now() >= until) { more = true; break; }
      store.make(index, key); made += 1;
    }
    // Each addition draws the world again, so what is made ahead of the glass is added together: when all of it is there, when
    // the way of a flight is covered, or after a while.
    unsaid ||= made > 0;
    if (unsaid && (!more || arrived.length > 0 || now() - lastGrown >= TOGETHER_MS)) { unsaid = false; lastGrown = now(); revision += 1; onGrown(); }
    // Told after the drawing holds it, never before.
    for (const told of arrived.splice(0)) told();
    if (more) schedule();
  };
  const schedule = () => { if (cancel === null && !disposed) cancel = later(step); };

  return {
    revision: () => revision,
    setGlass(next) { if (next.width === glass.width && next.height === glass.height && next.focusX === glass.focusX && next.focusY === glass.focusY) return; glass = next; revision += 1; schedule(); },
    look(at) {
      const first = camera === null; const before = camera;
      camera = at;
      let moved = first || before === null || before.scale !== at.scale;
      for (let rung = 0; rung < 5; rung += 1) {
        const held = middles.get(rung); const scale = Math.max(at.scale, rungScale(rung));
        const w = glass.width / scale; const h = glass.height / scale;
        if (held !== undefined && Math.abs(at.cx - held.x) <= w * SLACK && Math.abs(at.cy - held.y) <= h * SLACK) continue;
        // Ahead of the movement, unless the camera has come from far away: then around where it is.
        const dx = held === undefined ? 0 : at.cx - held.from.cx; const dy = held === undefined ? 0 : at.cy - held.from.cy;
        const near = Math.abs(dx) <= w * 2 && Math.abs(dy) <= h * 2;
        const lead = (d: number, size: number) => (near ? Math.max(-size * LEAD, Math.min(size * LEAD, d)) : 0);
        middles.set(rung, { x: at.cx + lead(dx, w), y: at.cy + lead(dy, h), from: at });
        moved = true;
      }
      // A camera that has arrived where it said it was going no longer needs the way there.
      if (moved && !first) revision += 1;
      if (moved) schedule();
      return moved;
    },
    cover(cameras, ready) {
      whenCovered = null;
      const changed = cameras.length > 0 || covered.length > 0;
      covered = cameras;
      if (scenes.size === 0) return 'WHOLE';
      if (!changed) return 'READY';
      revision += 1;
      if (cameras.length > 0) onGrown();
      if ([...scenes].every(([rung, index]) => keysOf(index, rung, promised(rung)).every((key) => store.held(index, key) !== null))) return 'READY';
      whenCovered = ready ?? null;
      schedule();
      return 'PREPARING';
    },
    layer(scene, rung) {
      if (scene.entities.length <= WHOLE_UP_TO) { scenes.delete(rung); return null; }
      const index = indexOf(scene);
      scenes.set(rung, index);
      const now = urgent(rung); const next = [...promised(rung), ...ahead(rung)];
      const parts: StageLayer[] = [];
      let waiting = false;
      for (const key of keysOf(index, rung, [...now, ...next])) {
        const at = grown(areaOf(key), reachOfTiles(index, rung));
        const part = store.held(index, key) ?? (now.some((area) => meets(area, at)) ? store.make(index, key) : null);
        if (part === null) waiting = true; else parts.push(part);
      }
      if (waiting) schedule();
      const areas = [...now, ...next];
      if (areas.length > 0) {
        parts.push(...store.strands(index, rung, areas.reduce((a, b) => ({ minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) }))));
      }
      return store.layer(index, rung, parts);
    },
    settled: () => { const held = whenCovered; whenCovered = null; const next = missing().next(); whenCovered = held; return next.done === true; },
    dispose() { disposed = true; cancel?.(); cancel = null; },
  };
}
