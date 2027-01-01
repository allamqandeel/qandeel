/**
 * COSMOS-INT-01 Slice B — the production owner seam: the thin translation between the COSMOS stage and ONE world's
 * PRODUCTION authority.
 *
 * An owner decides NOTHING. It translates what the fingers did into the authority's own act (one pan, one semantic
 * step, one field tap, one focus, one inspection), then reads the authority's state back: the canonical camera becomes
 * the COSMOS target camera, the served entries become the draw list. Whether an act applied, which place is nearest,
 * what a rung discloses and what "empty" means are all the production controller's answers (Product Owner
 * authorisation, 2026-11-15: the real controllers, authorization, privacy and temporal state are the source of truth;
 * nothing here replaces server-authoritative state).
 *
 * The glass is the host's: the envelope the ONE Living Analysis surface measured for its STAGE presentation (its top
 * band and its support band are the glass's insets), steadied by CA-O1 in the host. The authority projects through it
 * and the stage draws the camera's centre at its safe-area centre, so paint, hit testing and the authority agree.
 *
 * No React and no Skia here. The pure pieces (`cosmosCameraOf`, `gestureFixedPoint`, `nearestHit`) are the ones the
 * device proof was accepted with (`__validation__/owners.ts` keeps the proof's own fixture seam, unchanged).
 * `soleHit` and `aimFixedPoint` serve the Personal target centring (PO, 2026-11-16; contract §18).
 */

import { envelopeCenter, type ScreenPoint, type ViewportEnvelope } from '../../map/camera';
import type { CanonicalWorldAddress, MapScale } from '../../map/world';
import { FAR_UNITS_PER_POINT, toFarX, toFarY } from '../core/adapters';
import { project, unproject, type NasijCamera, type NasijView } from '../core/camera';
import { compileStage, rungScale, type Stage, type WorldKind } from '../core/stage';
import type { KnowledgeMotionItem } from './knowledge-motion';
import type { CosmosTopic } from './topics';

/** The scene origin: every FAR-point coordinate is the exact-integer difference from the canonical origin. */
export const ORIGIN = { x: 0n, y: 0n };
export const HOME: NasijCamera = { cx: 0, cy: 0, scale: 1 };

export interface CosmosPoint { readonly id: string; readonly x: number; readonly y: number }

/** A Personal object the production derivation disclosed with NO place (G-6): shown in the register, never placed. */
export interface CosmosUnplaced { readonly id: string; readonly family: 'THREAD' | 'READING' | 'EMERGING_FOCUS' }
/** One explicit, served relation of the focused entity (S5-03C), with its approved accessible name: the strand the stage draws at NEAR. */
export interface CosmosRelation {
  readonly id: string; readonly label: string;
  /** R3 WP2 (Personal): the other topic itself: its mark, to go to, and its served name (null: unnamed). */
  readonly to?: { readonly id: string; readonly name: string | null };
}

export interface CosmosWorldSnapshot {
  readonly world: WorldKind;
  readonly status: 'LOADING' | 'READY' | 'UNAVAILABLE';
  readonly list: Stage;
  readonly held: readonly boolean[] | null;
  readonly rungs: number;
  /** The canonical rung and camera, as the authority holds them. */
  readonly rung: number;
  readonly camera: NasijCamera;
  /** The focused (field) or inspected (Personal, placed) entity's stage id, or null. */
  readonly focusId: string | null;
  /** Personal: the inspected object's scene key (`${family}:${id}`), placed or not; the fields leave it undefined. */
  readonly inspectedId?: string | null;
  readonly shown: readonly CosmosPoint[];
  /** What a WHOLE-WORLD read established, or null. Never updated by a viewport read (Problem 7). */
  readonly worldIndex: readonly CosmosPoint[] | null;
  readonly entityCount: number;
  readonly unplaced: readonly CosmosUnplaced[];
  /** The focused entity's explicit relations as the authority serves them at NEAR (S5-03C); empty elsewhere and for the Personal world. */
  readonly relations: readonly CosmosRelation[];
  /**
   * LIVE-KNOWLEDGE-MOTION-01: the marks whose knowledge ANDEEL has just committed (Personal, live only), newest last; the
   * stage resolves each one once, locally. Absent or empty: nothing moves. It never changes what is drawn at rest.
   */
  readonly motion?: readonly KnowledgeMotionItem[];
  /** R3 WP2 (AM-04; Personal, live only): the topic the conversation is at, as the server's Live Focus names it; null: none. */
  readonly attended?: string | null;
  /** R3 WP2 (AM-02; Personal, live only): the topic this world opens at, the one spoken of last; null: its own origin. */
  readonly opensAt?: string | null;
}

/** `BETWEEN` (R3 WP2, Personal): the touch lies between bodies too near one another to tell which was meant; nothing was opened. */
export type CosmosTapResult = 'FOCUS' | 'FIELD' | 'NONE' | 'BETWEEN';
export interface CosmosStepResult { readonly applied: boolean; /** The step was taken about the fingers: the settle may keep its anchor. */ readonly aboutFingers: boolean }

export interface CosmosWorldOwner {
  getSnapshot(): CosmosWorldSnapshot;
  subscribe(listener: () => void): () => void;
  /** The glass the host measured: the authority projects through it from now on. */
  setGlass(glass: ViewportEnvelope): void;
  /** One completed drag that left the presentation camera at `released`. */
  pan(released: NasijCamera): boolean;
  /**
   * One semantic step; `focal` and `released` describe a pinch (or a double tap), and are null on the accessible route.
   * `aim` is the usable centre of the glass, between the stage's top controls and the host's rail, handed with a pinch
   * only. Only the Personal owners read it (PO, 2026-11-16: target centring after a semantic zoom, Personal world only).
   * `named` is the body whose drawn topic name the pinch rested on (the canvas's `labelBodyAt`), else null (MAP-RECOVERY-01).
   */
  step(direction: 'IN' | 'OUT', focal: ScreenPoint | null, released: NasijCamera | null, aim?: ScreenPoint | null, named?: string | null): CosmosStepResult;
  tap(x: number, y: number, released: NasijCamera): CosmosTapResult;
  focus(id: string): void;
  /** Local Back: true when it did something. */
  back(): boolean;
  /** Move the camera to a FAR-point position at the current rung (the "go to the nearest" act): one pan. */
  goTo(x: number, y: number): boolean;
  labelOf(id: string): string;
  /** R3 WP2: the stage's own camera moved (a finger still holds it, or an overview): prepare what lies around it now. */
  look?(camera: NasijCamera): void;
  /** R3 WP2: the stage's camera is about to go through these views (`./world-window`). */
  cover?(cameras: readonly NasijCamera[], ready?: () => void): 'WHOLE' | 'READY' | 'PREPARING';
  /** R3 WP2 (Personal): every topic of the world, to be found by name; the same list until the world changes. */
  topics?(): readonly CosmosTopic[];
  dispose(): void;
}

/** The stage's view of the glass: the camera's centre is drawn at the safe-area centre the authority projects through. */
export function viewOf(glass: ViewportEnvelope): NasijView {
  const centre = envelopeCenter(glass);
  return { width: glass.width, height: glass.height, focusX: centre.x, focusY: centre.y };
}

/** A canonical camera as the COSMOS target camera: the anchor in FAR points, the scale as points per FAR point. */
export function cosmosCameraOf(camera: { readonly anchor: CanonicalWorldAddress; readonly scale: MapScale }): NasijCamera {
  return {
    // `+ 0` turns the -0 a flipped zero ordinate gives into 0.
    cx: toFarX(ORIGIN, camera.anchor) + 0, cy: toFarY(ORIGIN, camera.anchor) + 0,
    // A MapScale is world units per point; the cloth's scale is points per FAR point (8192 units).
    scale: (FAR_UNITS_PER_POINT * Number(camera.scale.denominator)) / Number(camera.scale.numerator),
  };
}

/**
 * The screen point a canonical step must be taken about so that it lands where the fingers left the cloth.
 *
 * The production step keeps the world point under ITS focal point fixed, starting from the canonical camera. The
 * presentation camera at release may differ from the canonical one (the fingers also dragged), so the point to hand
 * over is the fixed point of the whole gesture: the one screen point whose world position is the same before (in the
 * canonical camera) and after (in the camera the fingers ask for). For a pure pinch it is the fingers themselves.
 */
export function gestureFixedPoint(canonical: NasijCamera, released: NasijCamera, view: NasijView, focal: ScreenPoint, from: number, to: number): ScreenPoint {
  const w = unproject(released, view, focal.x, focal.y);
  const wanted = { cx: w.x - (focal.x - view.focusX) / to, cy: w.y - (focal.y - view.focusY) / to };
  const g = 1 / from - 1 / to;
  const fixed = { x: view.focusX + (wanted.cx - canonical.cx) / g, y: view.focusY + (wanted.cy - canonical.cy) / g };
  const inside = Number.isFinite(fixed.x) && Number.isFinite(fixed.y) && fixed.x >= 0 && fixed.x <= view.width && fixed.y >= 0 && fixed.y <= view.height;
  return inside ? fixed : focal;
}

/**
 * The screen point a canonical step must be taken about so that the world point `target` (FAR points) is drawn at `aim`
 * once the step has landed at scale `to`: `gestureFixedPoint`'s algebra, with the wanted camera the one that draws
 * `target` at `aim`. Null when the answer is not a finite point. It may lie outside the glass; the production focal
 * anchor needs a finite point only.
 */
export function aimFixedPoint(canonical: NasijCamera, view: NasijView, target: { x: number; y: number }, aim: ScreenPoint, from: number, to: number): ScreenPoint | null {
  const wanted = { cx: target.x - (aim.x - view.focusX) / to, cy: target.y - (aim.y - view.focusY) / to };
  const g = 1 / from - 1 / to;
  const fixed = { x: view.focusX + (wanted.cx - canonical.cx) / g, y: view.focusY + (wanted.cy - canonical.cy) / g };
  return Number.isFinite(fixed.x) && Number.isFinite(fixed.y) ? fixed : null;
}

/**
 * The ONE disclosed mark under a screen point: the hit of the draw list's `rung` layer that covers it (the same
 * authorised hit geometry a tap reads), or null when none does or more than one does — an ambiguous point names no
 * target.
 */
export function soleHit(list: Stage, rung: number, camera: NasijCamera, view: NasijView, x: number, y: number): string | null {
  const w = unproject(camera, view, x, y);
  let hit: string | null = null;
  for (const h of list.layers[rung]?.hits ?? []) {
    if (Math.hypot(h.x - w.x, h.y - w.y) * camera.scale > h.r) continue;
    if (hit !== null && hit !== h.id) return null;
    hit = h.id;
  }
  return hit;
}

/**
 * MAP-RECOVERY-01 (M1, QRE-01 P13 C-4a): the ONE body a pinch was aimed at, or null. A pinch lands where a person sees a
 * body, not only on its 26-pt core, so, in order:
 *  1. the cores: any hit that covers the point decides, exactly as `soleHit` (one names it, two name nothing);
 *  2. the name: a pinch that rests on a drawn topic name (`named`, the canvas's `labelBodyAt`) is aimed at that name's
 *     body — the same re-aim a tap on a name already makes;
 *  3. the light: the body whose own drawn light (`reachOf`, points at rest) covers the point and is strongest there (the
 *     smallest distance in units of its own reach); an exact tie names nothing.
 * Beyond every body's light the point names nothing and the step stays about the fingers. Only the stage's authorised
 * hits are read; nothing is invented.
 */
export function pinchTarget(list: Stage, rung: number, camera: NasijCamera, view: NasijView, x: number, y: number, named: string | null, reachOf: (id: string) => number): string | null {
  const hits = list.layers[rung]?.hits ?? [];
  const w = unproject(camera, view, x, y);
  const distance = (h: { x: number; y: number }) => Math.hypot(h.x - w.x, h.y - w.y) * camera.scale;
  if (hits.some((h) => distance(h) <= h.r)) return soleHit(list, rung, camera, view, x, y);
  if (named !== null && hits.some((h) => h.id === named)) return named;
  let best: string | null = null;
  let strongest = Infinity;
  for (const h of hits) {
    const reach = Math.max(h.r, reachOf(h.id));
    const d = distance(h);
    if (d > reach) continue;
    const share = d / reach;
    if (share < strongest) { strongest = share; best = h.id; } else if (share === strongest && h.id !== best) best = null;
  }
  return best;
}

export const EMPTY_LIST = (world: WorldKind, rungs: number, rtl: boolean): Stage => compileStage({ world, rungs, entities: [], focusId: null, rtl });

export function nearestHit(list: Stage, rung: number, camera: NasijCamera, view: NasijView, x: number, y: number): string | null {
  const w = unproject(camera, view, x, y);
  let hit: string | null = null;
  let best = Infinity;
  for (const h of list.layers[rung]?.hits ?? []) {
    const d = Math.hypot(h.x - w.x, h.y - w.y) * camera.scale;
    if (d <= h.r && d < best) { best = d; hit = h.id; }
  }
  return hit;
}

/**
 * R3 WP2 (AM-06; the contract's Q3): whether a touch lies BETWEEN two bodies: both reach it, and neither is nearer than the
 * other by more than a finger can tell. Nothing is then opened by a guess; the map comes closer until they part. A touch
 * squarely on a body's own centre - where a touch on its drawn name is aimed - is that body's, however near the next one is.
 */
const TOLD_APART = 10; const SQUARELY = 1.5;
export function betweenHits(list: Stage, rung: number, camera: NasijCamera, view: NasijView, x: number, y: number): boolean {
  if (rung + 1 >= list.layers.length) return false;
  const w = unproject(camera, view, x, y);
  let first = Infinity; let second = Infinity;
  for (const h of list.layers[rung]?.hits ?? []) {
    const d = Math.hypot(h.x - w.x, h.y - w.y) * camera.scale;
    if (d > h.r) continue;
    if (d < first) { second = first; first = d; } else if (d < second) second = d;
  }
  return first > SQUARELY && second - first < TOLD_APART;
}

export function emitter() {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    emit() { for (const listener of Array.from(listeners)) listener(); },
    clear() { listeners.clear(); },
  };
}

export function memo<K extends readonly unknown[], V>(compute: () => V): (key: K) => V {
  let last: { key: K; value: V } | null = null;
  return (key) => {
    if (last !== null && last.key.length === key.length && last.key.every((part, i) => part === key[i])) return last.value;
    last = { key, value: compute() };
    return last.value;
  };
}

// ── the two field worlds ──────────────────────────────────────────────────────────────────────────────────────────

export interface FieldEntry { readonly id: string; readonly address: CanonicalWorldAddress }
export interface FieldRead {
  readonly status: 'IDLE' | 'LOADING' | 'READY' | 'UNAVAILABLE';
  readonly entries: readonly FieldEntry[];
  readonly camera: { readonly anchor: CanonicalWorldAddress; readonly scale: MapScale; readonly depth: 'FAR' | 'MID' | 'NEAR' } | null;
  readonly focusId: string | null;
}
type FieldOutcome = { readonly outcome: string };

/** What a field controller offers, in the words the two production controllers share. */
export interface FieldAuthority {
  readonly world: WorldKind;
  read(): FieldRead;
  subscribe(listener: () => void): () => void;
  setEnvelope(envelope: ViewportEnvelope): void;
  pan(tx: number, ty: number): FieldOutcome;
  step(direction: 'IN' | 'OUT', focal: ScreenPoint | null): FieldOutcome;
  tapField(x: number, y: number): void;
  focus(id: string): void;
  back(): boolean;
  /** R3 WP2 (AM-02; CURRENT Personal only): the topic a world with nothing to restore opens at. */
  readonly opensAt?: () => string | null;
  compile(): Stage;
  labelOf(id: string): string;
  /** The focused entity's served explicit relations at NEAR, with their accessible names; none when the authority has none. */
  relations?(): readonly CosmosRelation[];
}

const FIELD_DEPTHS = ['FAR', 'MID', 'NEAR'] as const;

/**
 * One field owner over a PRODUCTION field controller the host created, entered and will retire: the owner neither
 * enters nor retires it. The controller's own lifecycle (Public `enter`, Shared `open`) is the host's, exactly as it
 * was with the old renderer.
 */
export interface FieldOwnerOptions {
  /**
   * MAP-RECOVERY-01 (M1, QRE-01 P13 C-5): the CURRENT Personal World centres a pinch's target exactly as the Session-bound
   * Personal owner does (§18): a pinch IN toward one body (`pinchTarget`) is stepped about the point that brings it to the
   * usable centre, and the last step in focuses that body rather than the one nearest the fingers. The reach of a body's
   * light, by mark id. Shared and Public never pass it: their step is unchanged.
   */
  readonly centring?: { readonly reachOf: (id: string, rung: number) => number };
}

export function createFieldOwner(authority: FieldAuthority, rtl: boolean, options: FieldOwnerOptions = {}): CosmosWorldOwner {
  const changes = emitter();
  let glass: ViewportEnvelope | null = null;
  let worldIndex: CosmosPoint[] | null = null;
  let wasReady = false;
  let lastCamera: NasijCamera = HOME;
  let snapshot: CosmosWorldSnapshot | null = null;
  const pointOf = (entry: FieldEntry): CosmosPoint => ({ id: entry.id, x: toFarX(ORIGIN, entry.address), y: toFarY(ORIGIN, entry.address) });

  // Problem 7: the whole-world evidence is captured ONCE per entry, at the moment the entry's own whole-world read
  // answers (the only publish that turns the field READY), before any viewport read can replace the entries.
  const noteIndex = (read: FieldRead) => {
    if (read.status === 'READY' && !wasReady) { worldIndex = read.entries.map(pointOf); wasReady = true; }
    if (read.status !== 'READY') wasReady = false;
  };
  const unsubscribe = authority.subscribe(() => {
    noteIndex(authority.read());
    snapshot = null;
    changes.emit();
  });
  const viewNow = (): NasijView | null => (glass === null ? null : viewOf(glass));

  const build = (): CosmosWorldSnapshot => {
    const read = authority.read();
    noteIndex(read);
    if (read.camera !== null) lastCamera = cosmosCameraOf(read.camera);
    const ready = read.status === 'READY';
    const list = ready ? authority.compile() : EMPTY_LIST(authority.world, 3, rtl);
    return {
      world: authority.world,
      status: ready ? 'READY' : read.status === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'LOADING',
      list, held: null, rungs: 3,
      rung: read.camera === null ? 0 : FIELD_DEPTHS.indexOf(read.camera.depth),
      camera: read.camera === null ? HOME : lastCamera,
      focusId: read.focusId,
      shown: ready ? read.entries.map(pointOf) : [],
      worldIndex: ready ? worldIndex : null,
      entityCount: ready ? read.entries.length : 0,
      unplaced: [],
      relations: ready ? (authority.relations?.() ?? []) : [],
      ...(ready && authority.opensAt !== undefined ? { opensAt: authority.opensAt() } : {}),
    };
  };
  const current = () => { snapshot ??= build(); return snapshot; };

  return {
    getSnapshot: current,
    subscribe: changes.subscribe,
    setGlass(next) {
      glass = next;
      authority.setEnvelope(next);
    },
    pan(released) {
      const s = current();
      const scale = rungScale(s.rung);
      const tx = (s.camera.cx - released.cx) * scale;
      const ty = (s.camera.cy - released.cy) * scale;
      if (Math.abs(tx) < 0.5 && Math.abs(ty) < 0.5) return false;
      return authority.pan(tx, ty).outcome === 'APPLIED';
    },
    step(direction, focal, released, aim, named) {
      const s = current();
      const view = viewNow();
      const next = s.rung + (direction === 'IN' ? 1 : -1);
      let point: ScreenPoint | null = null;
      let aboutFingers = false;
      if (focal !== null && released !== null && view !== null && next >= 0 && next < 3) {
        // MAP-RECOVERY-01: only a centring owner (the CURRENT Personal World) names a pinch's target; it is read once.
        const centring = options.centring;
        const target = centring === undefined || direction !== 'IN' || aim == null || s.status !== 'READY' ? null
          : pinchTarget(s.list, s.rung, released, view, focal.x, focal.y, named ?? null, (id) => centring.reachOf(id, s.rung));
        const there = target === null ? undefined : s.list.layers[next]?.hits.find((h) => h.id === target);
        if (direction === 'IN' && s.rung === 1) {
          // NEAR is focus: the controller picks the place nearest this point, so hand it the screen point (in the
          // canonical camera) of the world point the fingers were actually on — or, when they were aimed at one body,
          // of that body itself.
          const w = there ?? unproject(released, view, focal.x, focal.y);
          point = project(s.camera, view, w.x, w.y);
        } else {
          point = gestureFixedPoint(s.camera, released, view, focal, rungScale(s.rung), rungScale(next));
          if (there !== undefined && aim != null) point = aimFixedPoint(s.camera, view, there, aim, rungScale(s.rung), rungScale(next)) ?? point;
          aboutFingers = true;
        }
      }
      const applied = authority.step(direction, point).outcome === 'APPLIED';
      return { applied, aboutFingers: applied && aboutFingers };
    },
    tap(x, y, released) {
      const s = current();
      const view = viewNow();
      if (view === null || s.status !== 'READY') return 'NONE';
      if (options.centring !== undefined && betweenHits(s.list, s.rung, released, view, x, y)) return 'BETWEEN';
      const hit = nearestHit(s.list, s.rung, released, view, x, y);
      if (hit !== null) { authority.focus(hit); return 'FOCUS'; }
      if (s.rung !== 0) return 'NONE';
      // A FAR tap discloses that place at MID, by the controller's own rule. It is handed the screen point (in the
      // canonical camera) of the world point that was tapped.
      const w = unproject(released, view, x, y);
      const p = project(s.camera, view, w.x, w.y);
      authority.tapField(p.x, p.y);
      return 'FIELD';
    },
    focus(id) { authority.focus(id); },
    back() {
      let did = authority.back();
      if (!did && current().rung > 0) did = authority.step('OUT', null).outcome === 'APPLIED';
      return did;
    },
    goTo(x, y) {
      const s = current();
      const scale = rungScale(s.rung);
      return authority.pan((s.camera.cx - x) * scale, (s.camera.cy - y) * scale).outcome === 'APPLIED';
    },
    labelOf: (id) => authority.labelOf(id),
    dispose() {
      unsubscribe();
      changes.clear();
    },
  };
}
