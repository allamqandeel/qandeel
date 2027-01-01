/**
 * COSMOS-INT-01 Slice B — the COSMOS stage as a world of the ONE Living Analysis surface.
 *
 * One full-surface cosmic stage (`CosmosCanvas`, the look and motion the Product Owner accepted on the HONOR) and, over
 * it, the stage's own light chrome: the depth rail (right; left in RTL), the Back pill and the presentation-only
 * Overview below the host's top band, the nearest-place note when a known world has nothing in this region, and the
 * Personal register of objects the derivation disclosed with no place (G-6). Everything else the reader is told — the
 * panel, the search, the T-08 orientation, Return, the Timeline, "nothing here yet", "could not be shown" — is the
 * host's and the chrome band's, exactly as before: this view adds no sentence the production chrome already says.
 *
 * The authority is the owner's (`./owner-core`): this view only relays what the fingers did and eases the stage to the
 * camera the authority answered with. It writes no canonical camera, no store, no controller.
 *
 * Overview (Product Owner authorisation, 2026-11-15: "top Overview" is preserved) is PRESENTATION ONLY: it eases the
 * presentation camera out until every entity the client holds is in view; it dispatches NOTHING; entity taps are
 * disabled while it is on; any tap, gesture end or Back returns to the canonical camera.
 *
 * Motion is COSMOS's (D-5): the settle, the pinch about the fingers and the drift. T-10's arrival choreography is not
 * played here; the composite binding is still consumed by the Personal owner so no cause is ever borrowed.
 *
 * Slice C (Contract v1.3 §15): the host brings the rest of the accepted chrome through three seams — `rail` (what lies
 * along the bottom edge: the Personal timeline rail), `acts` (the compact contextual controls, in a row under the top
 * row) and `home` (the canonical act behind the Back chip at the first rung, away from the centre: the Personal
 * world's T-07 Return to World; without it the chip pans to the centre, as the fields do). The view decides nothing more.
 *
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7): `guided` (the Session-bound Personal analysis only; off by
 * default, and off nothing changes) lets the knowledge ANDEEL has just committed guide the camera, calmly, through the
 * owner's OWN canonical acts: the live director (`../camera-motion/live-director`) picks at most one move per delivery,
 * the owner's step / pan decides where the camera rests, and the stage then flies there along the guided path. The
 * person keeps the camera at every moment: every act of theirs (a drag or pinch from its first touch, a double tap, a
 * step, Back, a depth bead, Overview, "nearest") takes it BEFORE it acts, and guidance then never moves it again until
 * they press the one "Guided view" chip; a move that arrives meanwhile, or while they read (an open PEEK, or SESSION and
 * deeper), or under Reduce Motion, waits for that chip, which is shown only then (taking the camera changes nothing on
 * the screen by itself). A tap that inspects is reading, not taking the camera. Everything
 * is decided on the JS thread when a snapshot arrives (pure, no await, no network); the fly runs on the UI thread.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { analysisCopy } from '../../analysis-language';
import { envelopeCenter, type ScreenPoint, type ViewportEnvelope } from '../../map/camera';
import type { ChromeLanguage } from '../../orientation-chrome';
import { GuidedCameraChip } from '../camera-motion/GuidedCameraChip';
import type { GuidedShot } from '../camera-motion/choreography';
import { canonicalRungOf, comfortablyInView, createLiveCameraDirector, screenPointOf, type LiveDirectorContext } from '../camera-motion/live-director';
import { guidedCameraAt, guidedPath } from '../camera-motion/path';
import { absenceOf, type NasijAbsence } from '../core/absence';
import { unproject, zoomAbout, type NasijCamera } from '../core/camera';
import type { StageHit, WorldKind } from '../core/stage';
import { CosmosCanvas, type CosmosCanvasHandle, type GlassBox } from '../skia/CosmosCanvas';
import { cosmosProductCopy } from './copy';
import { viewOf, type CosmosWorldOwner } from './owner-core';
import { r3Wp2Copy } from './r3-wp2-copy';
import { TopicFinder } from './TopicFinder';

export const COSMOS_WORLD_VIEW_TEST_ID = 'andeel-cosmos-world';
export const COSMOS_BACK_TEST_ID = 'andeel-cosmos-back';
export const COSMOS_OVERVIEW_TEST_ID = 'andeel-cosmos-overview';
/** R3 WP2: the search of the world's topics by name (Personal). */
export const COSMOS_FIND_TEST_ID = 'andeel-cosmos-find';
export const COSMOS_RAIL_TEST_ID = 'andeel-cosmos-rail';
export const COSMOS_REGISTER_TEST_ID = 'andeel-cosmos-register';
/** F-SZR-02: the register's one sideways-scrolling row. */
export const COSMOS_REGISTER_ROW_TEST_ID = 'andeel-cosmos-register:row';
/** §16 A-2: the slot under the Overview chip that holds the host's Return to World while Overview is on. */
export const COSMOS_OVERVIEW_COMPANION_TEST_ID = 'andeel-cosmos-overview-companion';
export const COSMOS_NEAREST_TEST_ID = 'andeel-cosmos-nearest';
export { COSMOS_MARK_TEST_ID_INFIX, COSMOS_STEP_TEST_ID_SUFFIX } from '../skia/CosmosCanvas';
/** One served relation's accessible name (S5-03C): `${testID}${COSMOS_RELATION_TEST_ID_INFIX}${relationId}`. */
export const COSMOS_RELATION_TEST_ID_INFIX = ':relation:';

/** Slice C: the register stands above the rail's rows (the line, the 44-point segments row, the 44-point words row). */
const RAIL_CLEARANCE = 128;
/** A measured view as a whole-point glass box (Knowledge Bloom's reserved chrome). */
const boxOf = (event: LayoutChangeEvent): GlassBox => {
  const { x, y, width, height } = event.nativeEvent.layout;
  return [Math.floor(x), Math.floor(y), Math.ceil(x + width), Math.ceil(y + height)];
};
/** R3 WP2: the longest a move waits for its way to be prepared, and how many views of the way are prepared. */
const JOURNEY_WAIT_MS = 1200;
/** R3 WP2: a move farther than this many glasses, in a world drawn by its parts, is flown (its way prepared), not swept. */
const FAR_GLASSES = 1.5;
/**
 * R3 WP2 (D2, the Product Owner; the contract's §3-B.2): the reading stop INSIDE the first depth. Where topics stand close, a
 * small pinch rests here, near enough for their names to part, and the next one goes on to the second depth. It is a
 * presentation camera only (as Overview is): no sixth depth, no canonical scale and no topic moved. It stands before the
 * second depth's layer begins to show (`layerAlphaAt`: from 8^0.3 on), so what is drawn is the first depth, alone.
 */
export const READING_STOP = 1.85;
const SMALL_PINCH = 1.7;
/** Topics nearer than this at rest are read more easily from the stop; looked for within this far of the fingers. */
const CROWDED = 48; const AROUND_FINGERS = 130;
const WAY_VIEWS = 14;
/** Whether two bodies stand too close, about a world point of the first depth, for their names to be read apart. */
function crowdedAt(hits: readonly StageHit[], at: { readonly x: number; readonly y: number }): boolean {
  const near = hits.filter((h) => Math.abs(h.x - at.x) < AROUND_FINGERS && Math.abs(h.y - at.y) < AROUND_FINGERS);
  return near.some((a, i) => near.some((b, j) => j > i && Math.hypot(a.x - b.x, a.y - b.y) < CROWDED));
}
/** The views a guided flight passes through, its two ends included. */
const wayOf = (view: { readonly width: number; readonly height: number }, from: NasijCamera, to: NasijCamera): NasijCamera[] => {
  const path = guidedPath({ width: view.width, height: view.height }, from, to);
  return Array.from({ length: WAY_VIEWS + 1 }, (_, i) => guidedCameraAt(path, view.width, i / WAY_VIEWS));
};
const sameBox = (a: GlassBox | null, b: GlassBox): boolean => a !== null && a.every((v, i) => v === b[i]);
/**
 * Knowledge Bloom (directive 2026-12-04, F-SZR-03): the glass the chrome occupies, which the Personal world's labels are
 * never laid across - the top controls, the depth rail's dots (a 44-point column at its right edge), the current depth's
 * title (the one bead that carries words: its row of the rail) and the register. Shared and Public: none (the frozen
 * placement). Exported for its tests.
 */
export function labelReservedOf(world: WorldKind, width: number, controlsEnd: number | null, rail: GlassBox | null, rung: number, register: GlassBox | null): readonly GlassBox[] | undefined {
  if (world !== 'PERSONAL') return undefined;
  const out: GlassBox[] = [];
  if (controlsEnd !== null) out.push([0, 0, width, controlsEnd]);
  if (rail !== null) {
    const [l, t, r, b] = rail;
    out.push([r - 44, t, r, b]);
    out.push([l, t + rung * 44, r, t + (rung + 1) * 44]);
  }
  if (register !== null) out.push(register);
  return out;
}

/** D-9: a second tap within this window on nothing is one canonical zoom-IN step at the tapped point. */
const DOUBLE_TAP_MS = 320;
/**
 * The usable centre of the glass (PO, 2026-11-16; contract §18): across, the glass's own centre; down, midway between
 * the bottom of the stage's top controls and the top of the host's rail as they are laid out now. A row not laid out
 * yet (or not drawn) gives way to the glass's own band.
 */
export function usableCentre(glass: ViewportEnvelope, controlsBottom: number | null, railTop: number | null): ScreenPoint {
  const top = controlsBottom ?? glass.insetTop;
  const bottom = railTop ?? glass.height - glass.insetBottom;
  return { x: envelopeCenter(glass).x, y: bottom > top ? (top + bottom) / 2 : envelopeCenter(glass).y };
}

/** The rail's place at rest (36 % down the glass, as accepted). */
const RAIL_TOP_SHARE = 0.36;
/** The room under Overview's companion (§16 A-2: 48 points below the chip's row) and the gap kept above the rail. */
const COMPANION_ROOM = 48;
const RAIL_GAP = 8;
/**
 * Slice E D-3 (PO D-c / D-d, 2026-11-18): the depth rail's top. It keeps its accepted place unless the top controls (and
 * Overview's companion, where the host offers one) reach it: then it stands just below them, on the same right edge.
 * Before the controls are laid out, the accepted place.
 */
export function railTopOf(glassHeight: number, controlsEnd: number | null, companion: boolean): number {
  const accepted = glassHeight * RAIL_TOP_SHARE;
  if (controlsEnd === null) return accepted;
  return Math.max(accepted, controlsEnd + (companion ? COMPANION_ROOM : 0) + RAIL_GAP);
}

const now = (): number => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

// The stage's own glass palette, as accepted on the device.
const C = { void: '#05060f', ink: '#E9EAF4', quiet: '#9A9DB4', gold: '#ECCC8A', goldDim: 'rgba(236, 204, 138, 0.38)', glass: 'rgba(11, 13, 26, 0.62)', hair: 'rgba(233, 234, 244, 0.16)' } as const;

export interface CosmosWorldViewProps {
  readonly owner: CosmosWorldOwner;
  readonly world: WorldKind;
  readonly language: ChromeLanguage;
  /** The glass the host measured and steadied (CA-O1): its bands are the insets; the stage fills it. */
  readonly glass: ViewportEnvelope;
  /** The slow drift of the atmosphere at rest; off while a live call shares the Analysis surface. */
  readonly drift?: boolean;
  /** The stage's accessible label: the world's approved field / map label. */
  readonly worldLabel: string;
  readonly zoomInLabel: string;
  readonly zoomOutLabel: string;
  /** False when a production accessibility layer (the Personal Map's) stands in for the stage's own marks and actions. */
  readonly accessibleMarks?: boolean;
  /** What the host lays over the stage (its accessibility layer, its composition mark). */
  readonly children?: ReactNode;
  /** Slice C: what the host lays along the bottom edge, in the glass (the Personal timeline rail). */
  readonly rail?: ReactNode;
  /** Slice C (§16 A-2): the host's canonical Return to World, drawn under the Overview chip while Overview is on (null when not offered). */
  readonly overviewAct?: ReactNode;
  /** Slice C: the canonical act behind the Back chip at the first rung, away from the centre (Personal: T-07 Return to World). */
  readonly home?: () => void;
  /**
   * COSMOS-CAMERA-MOTION-UNIFICATION-01: the live guided camera (see the header). Default false: nothing changes. Only the
   * Session-bound Personal analysis sets it; CURRENT, Shared and Public never do.
   */
  readonly guided?: boolean;
  /** With `guided`: the person is reading (the host's open PEEK). Absent: an inspected object is reading. */
  readonly reading?: boolean;
  /** R3 WP2: the host's way to a topic of this world by its mark (a related topic in its sheet), given while the view stands. */
  readonly registerGo?: (go: ((id: string) => void) | null) => void;
  readonly testID?: string;
}

export function CosmosWorldView({ owner, world, language, glass, drift = true, worldLabel, zoomInLabel, zoomOutLabel, accessibleMarks = true, children, rail = null, overviewAct = null, home, guided = false, reading, registerGo, testID = COSMOS_WORLD_VIEW_TEST_ID }: CosmosWorldViewProps) {
  const snapshot = useSyncExternalStore(owner.subscribe, owner.getSnapshot);
  const copy = useMemo(() => cosmosProductCopy(language), [language]);
  const rtl = language === 'ar';
  const canvas = useRef<CosmosCanvasHandle>(null);
  const glassRef = useRef(glass);
  // The authority projects through the glass the host measured, before anything is drawn against it.
  useLayoutEffect(() => { glassRef.current = glass; owner.setGlass(glass); }, [owner, glass]);
  const view = useMemo(() => viewOf(glass), [glass]);
  const focusY = view.focusY;

  // ── Overview: PRESENTATION ONLY (see the header). Nothing below this line writes a canonical camera. ─────────────
  const [overviewOn, setOverviewOn] = useState(false);
  const overviewRef = useRef(false);
  const overview = overviewOn;

  // COSMOS-CAMERA-MOTION-UNIFICATION-01 (only with `guided`; see the header and the guided block below).
  // One director per owner (a new owner is a new world: no move, no mode carried into it), and the view's ONE timer.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the owner on purpose: a new world starts a new director.
  const director = useMemo(() => createLiveCameraDirector({ now }), [owner]);
  // Keyed by its director: a new owner brings a new director with nothing waiting, so no chip is carried over.
  const [chipState, setChipState] = useState<{ readonly of: unknown; readonly shown: boolean }>({ of: null, shown: false });
  const setChipShown = useCallback((shown: boolean) => setChipState({ of: director, shown }), [director]);
  const chipShown = chipState.of === director && chipState.shown;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const guide = useRef<{ sync: () => void }>({ sync: () => undefined });
  /** R3 WP2: the move being prepared, if any: a newer one, or the person, replaces it. */
  const journey = useRef<{ n: number; waiting: boolean }>({ n: 0, waiting: false });
  /**
   * R3 WP2 (AM-04): go once what will be seen on the way, and there, is prepared. A world drawn whole has nothing to prepare, and
   * goes at once; a large one waits at most `JOURNEY_WAIT_MS` (the place itself is always prepared by the time it is shown).
   */
  const whenPrepared = useCallback((cameras: readonly NasijCamera[], go: () => void) => {
    const n = journey.current.n + 1;
    journey.current = { n, waiting: true };
    const once = () => { if (journey.current.n !== n || !journey.current.waiting) return; journey.current = { n, waiting: false }; go(); };
    if ((owner.cover?.(cameras, once) ?? 'WHOLE') !== 'PREPARING') once();
    else setTimeout(once, JOURNEY_WAIT_MS);
  }, [owner]);
  /** The camera the stage was last sent to (or left at by the fingers), and the far one it is about to leave for. */
  const sentTo = useRef<NasijCamera | null>(null);
  const leavingFor = useRef<NasijCamera | null>(null);
  // The reading stop inside the first depth (`READING_STOP`).
  const [stopped, setStopped] = useState<CosmosWorldOwner | null>(null);
  const stop = useRef(false);
  const setStop = useCallback((on: boolean) => { stop.current = on; setStopped(on ? owner : null); }, [owner]);
  const presented = useCallback((camera: NasijCamera): NasijCamera => (stop.current && camera.scale === 1 ? { ...camera, scale: READING_STOP } : camera), []);
  /**
   * Ease the stage to a camera. R3 WP2 (AM-04): in a world drawn by its parts, a place several glasses away is flown to once
   * its way is prepared: a settle would sweep across what is not drawn yet. Everywhere else, the settle, as before.
   */
  const easeTo = useCallback((camera: NasijCamera, focusY: number, aboutFingers: boolean) => {
    const to = presented(camera); const from = sentTo.current;
    const waiting = leavingFor.current;
    if (waiting !== null && waiting.cx === to.cx && waiting.cy === to.cy && waiting.scale === to.scale) return;
    leavingFor.current = null;
    const far = !aboutFingers && from !== null && Math.hypot(to.cx - from.cx, to.cy - from.cy) * Math.min(to.scale, from.scale) > FAR_GLASSES * glassRef.current.width;
    if (far && (owner.cover?.([to]) ?? 'WHOLE') !== 'WHOLE') {
      leavingFor.current = to;
      whenPrepared(wayOf(viewOf(glassRef.current), from, to), () => { leavingFor.current = null; sentTo.current = to; canvas.current?.flyTo(to, viewOf(glassRef.current).focusY); });
      return;
    }
    sentTo.current = to;
    canvas.current?.settleTo(to, focusY, { keepAnchor: aboutFingers });
  }, [owner, presented, whenPrepared]);
  /** The person takes the camera (before their act): guidance yields until the chip. */
  const takeCamera = useCallback(() => {
    journey.current = { n: journey.current.n + 1, waiting: false };
    leavingFor.current = null;
    if (!guided) return;
    director.onManual();
    guide.current.sync();
  }, [director, guided]);

  // A world's first READY stage: the camera is placed, not animated.
  const placed = useRef<CosmosWorldOwner | null>(null);
  /** R3 WP2 (AM-02): the owner whose world was opened at the topic spoken of last (once, and never over a camera already held). */
  const opened = useRef<CosmosWorldOwner | null>(null);
  useEffect(() => {
    if (snapshot.status !== 'READY' || placed.current === owner) return;
    if (opened.current !== owner) {
      opened.current = owner;
      const at = snapshot.camera; const v = viewOf(glassRef.current);
      const last = at.cx === 0 && at.cy === 0 && at.scale === 1 ? snapshot.list.layers[0]?.hits.find((hit) => hit.id === snapshot.opensAt) : undefined;
      // A topic already on the glass needs no move. The camera's own change places the stage, below.
      if (last !== undefined && (Math.abs(last.x) > v.width * 0.4 || Math.abs(last.y) > v.height * 0.25) && owner.goTo(last.x, last.y)) return;
    }
    placed.current = owner;
    sentTo.current = snapshot.camera; leavingFor.current = null; stop.current = false;
    canvas.current?.jumpTo(snapshot.camera, focusY);
  }, [snapshot, owner, focusY]);

  // The canonical camera moved (an act just answered, a restore, a glass change): ease the stage to it.
  const keepAnchor = useRef(false);
  /** COSMOS-CAMERA-MOTION-UNIFICATION-01: the canonical camera a guided move is already flying the stage to. */
  const flown = useRef<NasijCamera | null>(null);
  /** The canonical camera this view last saw for its owner: a change that guidance did not make is the person's act. */
  const canonicalSeen = useRef<{ owner: CosmosWorldOwner; camera: NasijCamera } | null>(null);
  const { cx, cy, scale } = snapshot.camera;
  useEffect(() => {
    if (placed.current !== owner) return;
    const flying = flown.current;
    flown.current = null;
    const ours = flying !== null && flying.cx === cx && flying.cy === cy && flying.scale === scale;
    // COSMOS-CAMERA-MOTION-UNIFICATION-01: any canonical move guidance did not make — an act from a route this view does
    // not relay (the accessible Map's actions, the PEEK's "Go to this place", T-07's Return) — is the person's: guidance
    // yields to it exactly as to a gesture. The first sight of an owner's camera is not a move.
    const seen = canonicalSeen.current;
    canonicalSeen.current = { owner, camera: { cx, cy, scale } };
    if (!ours && seen !== null && seen.owner === owner && (seen.camera.cx !== cx || seen.camera.cy !== cy || seen.camera.scale !== scale)) takeCamera();
    if (overviewRef.current) return;
    // A guided move's own change: the stage is already flying there; a plain settle would cut the flight short.
    if (ours) { keepAnchor.current = false; return; }
    if (scale !== 1 && stop.current) setStop(false);
    easeTo({ cx, cy, scale }, focusY, keepAnchor.current);
    keepAnchor.current = false;
  }, [cx, cy, scale, focusY, owner, takeCamera, easeTo, setStop]);

  /** After an act: settle at once to whatever the authority now holds (also when the act moved nothing). */
  const settleNow = useCallback((aboutFingers = false) => {
    const at = owner.getSnapshot();
    owner.look?.(at.camera);
    keepAnchor.current = aboutFingers;
    if (at.rung !== 0 && stop.current) setStop(false);
    easeTo(at.camera, viewOf(glassRef.current).focusY, aboutFingers);
  }, [owner, easeTo, setStop]);

  const leaveOverview = useCallback(() => {
    if (!overviewRef.current) return false;
    overviewRef.current = false;
    setOverviewOn(false);
    settleNow();
    return true;
  }, [settleNow]);
  const enterOverview = useCallback(() => {
    takeCamera();
    const at = owner.getSnapshot();
    const v = viewOf(glassRef.current);
    const bounds = at.list.bounds;
    if (bounds === null || at.status !== 'READY') return;
    const margin = 110; // points kept free around the entities, for their light and their titles
    const fit = Math.min((v.width - margin) / Math.max(1, bounds.maxX - bounds.minX), (v.height - margin * 2.4) / Math.max(1, bounds.maxY - bounds.minY));
    const framed: NasijCamera = { cx: (bounds.minX + bounds.maxX) / 2, cy: (bounds.minY + bounds.maxY) / 2, scale: Math.max(0.02, Math.min(at.camera.scale, fit)) };
    overviewRef.current = true;
    setOverviewOn(true);
    if (stop.current) setStop(false);
    whenPrepared([framed], () => { if (overviewRef.current) { sentTo.current = framed; canvas.current?.settleTo(framed, v.focusY); } });
  }, [owner, setStop, takeCamera, whenPrepared]);
  /** The stage has come to rest: the way there is no longer kept. */
  const onSettled = useCallback(() => { if (!overviewRef.current && !journey.current.waiting) owner.cover?.([]); }, [owner]);
  const onLook = useCallback((camera: NasijCamera) => owner.look?.(camera), [owner]);
  // A new owner starts from its own camera: no overview is carried into it.
  useEffect(() => () => { overviewRef.current = false; }, [owner]);

  const onPanEnd = useCallback((released: NasijCamera) => {
    takeCamera();
    sentTo.current = released;
    if (leaveOverview()) return;
    owner.pan(released);
    settleNow();
  }, [leaveOverview, owner, settleNow, takeCamera]);
  // A pinch ends ABOUT THE FINGERS (Product Owner finding, 2026-11-15): the pan part of the gesture is committed first,
  // at the current rung's scale with the fingers' point still under the fingers, then the step is asked for with the
  // fingers as its focal; the settle keeps the anchor in every case. Nothing canonical is decided here.
  // Where the chrome is laid out, read by a pinch's end only (refs: a layout writes no state and renders nothing).
  const controlsBottom = useRef<number | null>(null);
  const railTop = useRef<number | null>(null);
  // Slice E D-3 (PO D-c / D-d, 2026-11-18): the depth rail stands below the top controls (and Overview's companion), never
  // under them or under the host's band. Whole points only, so sub-point noise is never a relayout.
  const [controlsEnd, setControlsEnd] = useState<number | null>(null);
  const onControlsLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    controlsBottom.current = y + height;
    const end = Math.ceil(y + height);
    setControlsEnd((current) => (current === end ? current : end));
  }, []);
  // COSMOS E-2 final corrections (§6): the rail's top is also the floor the stage lays no label across (state, not only a
  // ref, so the labels are laid out again when it is measured).
  const [labelFloor, setLabelFloor] = useState<number | null>(null);
  const onRailLayout = useCallback((event: LayoutChangeEvent) => { railTop.current = event.nativeEvent.layout.y; setLabelFloor(event.nativeEvent.layout.y); }, []);
  useEffect(() => { if (rail === null) railTop.current = null; }, [rail]);
  // Knowledge Bloom (directive 2026-12-04, F-SZR-03): the glass the chrome occupies, measured, so the Personal world's labels
  // are never laid across the current depth's title, the depth rail or the register. Whole points only.
  const [depthRailBox, setDepthRailBox] = useState<GlassBox | null>(null);
  const [registerBox, setRegisterBox] = useState<GlassBox | null>(null);
  const onDepthRailLayout = useCallback((event: LayoutChangeEvent) => { const next = boxOf(event); setDepthRailBox((current) => (sameBox(current, next) ? current : next)); }, []);
  const onRegisterLayout = useCallback((event: LayoutChangeEvent) => { const next = boxOf(event); setRegisterBox((current) => (sameBox(current, next) ? current : next)); }, []);
  const onPinchEnd = useCallback((direction: 'IN' | 'OUT' | null, fx: number, fy: number, released: NasijCamera, named: string | null = null) => {
    takeCamera();
    sentTo.current = released;
    if (leaveOverview()) return;
    const at = owner.getSnapshot();
    if (world === 'PERSONAL' && at.rung === 0) {
      if (stop.current) { if (direction !== null) setStop(false); }
      else if (direction === 'IN' && released.scale < SMALL_PINCH && crowdedAt(at.list.layers[0]?.hits ?? [], unproject(released, viewOf(glassRef.current), fx, fy))) {
        setStop(true);
        owner.pan(zoomAbout(released, viewOf(glassRef.current), fx, fy, READING_STOP));
        settleNow(true);
        return;
      }
      if (stop.current) { owner.pan(zoomAbout(released, viewOf(glassRef.current), fx, fy, READING_STOP)); settleNow(true); return; }
    }
    const atRung = zoomAbout(released, viewOf(glassRef.current), fx, fy, at.camera.scale);
    owner.pan(atRung);
    if (direction === null) { settleNow(true); return; }
    // The usable centre goes with a pinch only; the owner decides whether a target is named (Personal: §18).
    const aim = usableCentre(glassRef.current, controlsBottom.current, railTop.current);
    const result = owner.step(direction, { x: fx, y: fy }, atRung, aim, named);
    settleNow(result.applied ? result.aboutFingers : true);
  }, [leaveOverview, owner, setStop, settleNow, takeCamera, world]);
  const lastTap = useRef(0);
  const onTap = useCallback((x: number, y: number, released: NasijCamera) => {
    if (leaveOverview()) return; // entity taps are disabled in the overview: the tap only returns
    const result = owner.tap(x, y, released);
    if (result === 'BETWEEN') {
      // R3 WP2 (the contract's Q3): the map comes closer about the touch until the topics part; nothing is opened by a guess.
      lastTap.current = 0;
      takeCamera();
      if (owner.getSnapshot().rung === 0 && !stop.current) { setStop(true); owner.pan(zoomAbout(released, viewOf(glassRef.current), x, y, READING_STOP)); settleNow(true); return; }
      setStop(false);
      settleNow(owner.step('IN', { x, y }, released).aboutFingers);
      return;
    }
    if (result === 'NONE') {
      const at = now();
      if (at - lastTap.current < DOUBLE_TAP_MS) { lastTap.current = 0; takeCamera(); const stepped = owner.step('IN', { x, y }, released); settleNow(stepped.aboutFingers); return; }
      lastTap.current = at;
    } else lastTap.current = 0;
    settleNow();
  }, [leaveOverview, owner, setStop, settleNow, takeCamera]);

  const stepBy = useCallback((direction: 'IN' | 'OUT') => { takeCamera(); leaveOverview(); if (stop.current) setStop(false); owner.step(direction, null, null); settleNow(); }, [leaveOverview, owner, setStop, settleNow, takeCamera]);
  const zoomIn = useCallback(() => stepBy('IN'), [stepBy]);
  const zoomOut = useCallback(() => stepBy('OUT'), [stepBy]);
  const activate = useCallback((id: string) => { if (leaveOverview()) return; owner.focus(id); settleNow(); }, [leaveOverview, owner, settleNow]);
  const labelOf = useCallback((id: string) => owner.labelOf(id), [owner]);
  // At the first rung, away from the centre, the chip is the host's canonical act when it has one (Slice C, D-3: the
  // Personal RETURN_WORLD, recorded and observed like every T-07 act); otherwise the pan to the centre.
  const back = useCallback(() => {
    takeCamera();
    if (leaveOverview()) return;
    if (stop.current) { setStop(false); settleNow(); return; }
    const at = owner.getSnapshot();
    if (!owner.back() && at.rung === 0) {
      if (home !== undefined) home();
      else owner.goTo(0, 0);
    }
    settleNow();
  }, [leaveOverview, owner, setStop, settleNow, home, takeCamera]);
  const toRung = useCallback((rung: number) => {
    takeCamera();
    leaveOverview();
    let at = owner.getSnapshot().rung;
    while (at > rung) {
      const applied = owner.step('OUT', null, null).applied;
      const next = owner.getSnapshot().rung;
      if (!applied || next === at) break;
      at = next;
    }
    settleNow();
  }, [leaveOverview, owner, settleNow, takeCamera]);
  /**
   * R3 WP2 (AM-04 / AM-06): go to a topic by its mark, from the search or from its related topics: its real place, flown to once
   * the way is prepared, and the topic opened there exactly as a tap on it opens it. The person's own act.
   */
  const goToTopic = useCallback((id: string) => {
    const topic = owner.topics?.().find((candidate) => candidate.id === id);
    if (topic === undefined) return;
    takeCamera();
    leaveOverview();
    if (stop.current) setStop(false);
    const from = sentTo.current ?? owner.getSnapshot().camera;
    const v = viewOf(glassRef.current);
    whenPrepared(wayOf(v, from, { cx: topic.x, cy: topic.y, scale: owner.getSnapshot().camera.scale }), () => {
      const before = owner.getSnapshot().camera;
      owner.goTo(topic.x, topic.y);
      owner.focus(id);
      const landed = owner.getSnapshot().camera;
      flown.current = landed.cx === before.cx && landed.cy === before.cy && landed.scale === before.scale ? null : landed;
      // The person's own move, seen as such: the effect that eases to canonical moves leaves this one to the flight.
      sentTo.current = landed;
      canvas.current?.flyTo(landed, viewOf(glassRef.current).focusY);
    });
  }, [leaveOverview, owner, setStop, takeCamera, whenPrepared]);
  useEffect(() => { registerGo?.(goToTopic); return () => registerGo?.(null); }, [registerGo, goToTopic]);
  const [finding, setFinding] = useState(false);
  const canFind = owner.topics !== undefined && snapshot.status === 'READY' && snapshot.entityCount > 0;
  const toNearest = useCallback((x: number, y: number) => { takeCamera(); leaveOverview(); owner.goTo(x, y); settleNow(); }, [leaveOverview, owner, settleNow, takeCamera]);

  // ── COSMOS-CAMERA-MOTION-UNIFICATION-01: the live guided camera (only with `guided`; see the header) ────────────────
  /** One guided move: the owner's own canonical acts decide where the camera rests; the stage then flies there. */
  const playShot = useCallback((shot: GuidedShot) => {
    if (stop.current) setStop(false);
    const v = viewOf(glassRef.current);
    const target = canonicalRungOf(shot);
    const subject = shot.subject ?? shot.aims ?? shot.ids[0] ?? null;
    let at = owner.getSnapshot();
    const startRung = at.rung;
    const startCamera = at.camera;
    // Deeper: one step IN at a time, toward the subject as drawn now (the owner's own target centring, PO 2026-11-16 §18).
    while (at.rung < target) {
      const p = (subject === null ? null : screenPointOf(at.list, at.rung, subject, at.camera, v)) ?? (shot.aims === null ? null : screenPointOf(at.list, at.rung, shot.aims, at.camera, v));
      const aim = usableCentre(glassRef.current, controlsBottom.current, railTop.current);
      const stepped = owner.step('IN', p ?? aim, at.camera, aim, subject);
      const next = owner.getSnapshot();
      if (!stepped.applied || next.rung === at.rung) break;
      at = next;
    }
    // Shallower: one step OUT at a time.
    while (at.rung > target) {
      const stepped = owner.step('OUT', null, null);
      const next = owner.getSnapshot();
      if (!stepped.applied || next.rung === at.rung) break;
      at = next;
    }
    // At the shot's depth: a framing, or a move at the same depth, is a pan to the shot's centre; a step that did not bring
    // the subject comfortably into view (a deeper rung not held, say) is followed by that pan too.
    if (at.rung === target) {
      const band = { top: controlsBottom.current ?? glassRef.current.insetTop, bottom: railTop.current ?? glassRef.current.height - glassRef.current.insetBottom };
      const shown = subject !== null && shot.rung !== null && comfortablyInView({ stage: at.list, rung: at.rung, camera: at.camera, view: v, band, reading: false, reducedMotion: false }, subject);
      const far = Math.hypot(at.camera.cx - shot.to.cx, at.camera.cy - shot.to.cy) * at.camera.scale >= 0.5;
      if (far && (startRung === target || shot.rung === null || !shown)) owner.goTo(shot.to.cx, shot.to.cy);
    }
    const landed = owner.getSnapshot().camera;
    // Only a camera the acts changed reaches the effect above (which must then not settle over the flight).
    flown.current = landed.cx === startCamera.cx && landed.cy === startCamera.cy && landed.scale === startCamera.scale ? null : landed;
    sentTo.current = landed;
    const ms = canvas.current?.flyTo(landed, v.focusY, shot.fixedMs === undefined ? undefined : { durationMs: shot.fixedMs }) ?? 0;
    // Arrived: the canonical camera rests at the shot's depth (a framing has none); a refused step leaves nothing aimed.
    const arrived = shot.rung === null || owner.getSnapshot().rung === target;
    return { ms, arrived };
  }, [owner, setStop]);
  /** A guided move, once its way is prepared; then the director's next instant is waited for. */
  const play = useCallback((shot: GuidedShot | null) => {
    if (shot === null) { guide.current.sync(); return; }
    const v = viewOf(glassRef.current);
    whenPrepared(wayOf(v, owner.getSnapshot().camera, shot.to), () => {
      const run = playShot(shot);
      director.played(shot, run.ms, run.arrived);
      guide.current.sync();
    });
  }, [director, owner, playShot, whenPrepared]);
  const reducedMotion = useReducedMotion();
  const readingRef = useRef(false);
  const reducedRef = useRef(false);
  useLayoutEffect(() => { reducedRef.current = reducedMotion; }, [reducedMotion]);
  useLayoutEffect(() => { readingRef.current = reading ?? (snapshot.inspectedId ?? null) !== null; }, [reading, snapshot.inspectedId]);
  const contextNow = useCallback((): LiveDirectorContext => {
    const at = owner.getSnapshot();
    const g = glassRef.current;
    return {
      stage: at.list, rung: at.rung, camera: at.camera, view: viewOf(g),
      band: { top: controlsBottom.current ?? g.insetTop, bottom: railTop.current ?? g.height - g.insetBottom },
      reading: readingRef.current, reducedMotion: reducedRef.current,
    };
  }, [owner]);
  useLayoutEffect(() => {
    const sync = () => {
      if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; }
      setChipShown(guided && director.chipVisible);
      const due = director.dueAt;
      if (!guided || due === null) return;
      timer.current = setTimeout(() => { timer.current = null; play(director.due(contextNow())); }, Math.max(0, due - now()));
    };
    guide.current = { sync };
    return () => { if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; } };
  }, [director, guided, play, contextNow, setChipShown]);
  const onChip = useCallback(() => {
    leaveOverview();
    const shot = director.resume(contextNow());
    play(shot);
  }, [director, contextNow, leaveOverview, play]);
  // Each snapshot's NEW knowledge (never what was there when this view, or this owner, first stood READY: the stage
  // already draws that complete), once the stage is placed.
  const seen = useRef<{ owner: CosmosWorldOwner; seq: number; attended: string | null } | null>(null);
  const motion = snapshot.motion;
  const attended = snapshot.attended ?? null;
  const ready = snapshot.status === 'READY';
  useEffect(() => {
    if (!guided || !ready || placed.current !== owner) return;
    const items = motion ?? [];
    const newest = items.reduce((m, item) => Math.max(m, item.seq), 0);
    const known = seen.current;
    if (known === null || known.owner !== owner) { seen.current = { owner, seq: newest, attended }; return; }
    const fresh = items.filter((item) => item.seq > known.seq);
    // R3 WP2 (AM-04): the conversation turned to another topic. One not drawn yet is waited for (its read is on its way).
    const context = contextNow();
    const turned = attended !== known.attended;
    const waits = turned && attended !== null && context.stage.layers[1]?.hits.some((h) => h.id === attended) !== true;
    const returned = turned && !waits ? attended : null;
    seen.current = { owner, seq: Math.max(known.seq, newest), attended: waits ? known.attended : attended };
    if (fresh.length === 0 && returned === null) return;
    const shot = director.deliver(fresh, context, returned);
    play(shot);
    // `cx`, `cy`: a world opened at its last topic is placed one camera later, and what it holds then is its baseline.
  }, [guided, ready, motion, attended, snapshot.list, cx, cy, owner, director, contextNow, play]);

  const unplacedCount = snapshot.unplaced.length;
  const labelReserved = useMemo(
    () => labelReservedOf(world, glass.width, controlsEnd, depthRailBox, snapshot.rung, unplacedCount > 0 ? registerBox : null),
    [world, controlsEnd, depthRailBox, registerBox, unplacedCount, glass.width, snapshot.rung],
  );

  const atStop = stopped === owner && snapshot.rung === 0;
  const absence: NasijAbsence = absenceOf({ status: snapshot.status, shown: snapshot.shown, worldIndex: snapshot.worldIndex }, atStop ? { ...snapshot.camera, scale: READING_STOP } : snapshot.camera, view);
  const names = copy.rungs[snapshot.world];
  // The pill names where it returns to: the shallower rung, or the world's centre at the first rung. It stands down at
  // home, and in the overview (where the selected Overview chip, any tap or any gesture is the way back).
  const atHome = overview || (!atStop && snapshot.rung === 0 && snapshot.camera.cx === 0 && snapshot.camera.cy === 0);
  // U-9: the Back chip stands at the left in both languages, so its arrow points the one way it leads.
  const backText = snapshot.rung > 0 ? `← ${copy.chip(names[snapshot.rung - 1])}` : copy.wholeWorld;
  const bearing = absence.kind === 'REGION_EMPTY' ? absence.bearing : null;

  // Nothing here is mirrored by language (Product Owner, 2026-11-15, §16 U-9): Back left, Overview right (its
  // companion under it), the depth rail right, the register left, in Arabic exactly as in English. The root pins the
  // layout direction so a host under native RTL mirroring (the Shared / Public fields; the Conversation surface already
  // pins `ltr`) renders the same accepted layout in every world. (HONOR proof, 2026-11-15: without this the Shared /
  // Public rail label sat outboard and was clipped at the edge.) Arabic words keep their own reading direction.
  return (
    <View style={styles.root} testID={testID}>
      <CosmosCanvas
        ref={canvas}
        world={world}
        stage={snapshot.list}
        held={snapshot.held}
        rung={snapshot.rung}
        rtl={rtl}
        initialCamera={snapshot.camera}
        mode="FULL"
        drift={drift}
        onPanEnd={onPanEnd}
        onGestureStart={guided ? takeCamera : undefined}
        onPinchEnd={onPinchEnd}
        onLook={owner.look === undefined ? undefined : onLook}
        onSettled={onSettled}
        onTap={onTap}
        accessibilityLabel={`${worldLabel} · ${names[snapshot.rung] ?? ''}`}
        zoomInLabel={zoomInLabel}
        zoomOutLabel={zoomOutLabel}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        labelOf={labelOf}
        onActivate={activate}
        accessibleMarks={accessibleMarks}
        labelFloor={rail === null ? null : labelFloor}
        labelReserved={labelReserved}
        motion={snapshot.motion}
        testID={testID}
      />
      {children}

      {/* S5-03C: the focused entity's served relations keep their accessible names (the strand itself is drawn in the stage). */}
      {snapshot.relations.map((relation) => (
        <View key={relation.id} testID={`${testID}${COSMOS_RELATION_TEST_ID_INFIX}${relation.id}`} accessible accessibilityLabel={relation.label} pointerEvents="none" style={styles.relation} />
      ))}

      {/* Below the host's top band: Back (the shallower rung, or the world's centre) at the left and Overview at the right, in both languages (U-1, U-9). */}
      <View pointerEvents="box-none" onLayout={onControlsLayout} style={[styles.top, { top: glass.insetTop + 6, left: glass.insetLeft + 12, right: glass.insetRight + 12 }]}>
        {/* Slice E D-3, E-1 option (a) (PO, 2026-11-18): at home Back is hidden and disabled, so it takes no touch and is not
            announced, on both platforms (iOS already skipped an invisible view; Android did not). Away from home it is
            unchanged. It may shrink, its words wrapping, so Overview always keeps its own width on the screen. */}
        <Pressable testID={COSMOS_BACK_TEST_ID} accessibilityRole="button" accessibilityLabel={backText} disabled={atHome} onPress={back}
          pointerEvents={atHome ? 'none' : 'auto'} accessibilityElementsHidden={atHome} importantForAccessibility={atHome ? 'no-hide-descendants' : 'auto'}
          style={[styles.press, styles.backPress, atHome && styles.hidden]}>
          <View style={styles.chip}><Text style={styles.pillText}>{backText}</Text></View>
        </Pressable>
        <View style={styles.spacer} />
        {/* COSMOS-CAMERA-MOTION-UNIFICATION-01: the one way back to the guided camera, shown only while a move waits for the person. */}
        {guided && chipShown ? <GuidedCameraChip language={language} onPress={onChip} style={styles.overviewPress} /> : null}
        {canFind ? (
          <Pressable testID={COSMOS_FIND_TEST_ID} accessibilityRole="button" accessibilityLabel={r3Wp2Copy(language).searchTopics} onPress={() => setFinding(true)} style={[styles.press, styles.overviewPress]}>
            <View style={[styles.chip, styles.findChip]}><View style={styles.lens} /><View style={styles.lensHandle} /></View>
          </Pressable>
        ) : null}
        <Pressable testID={COSMOS_OVERVIEW_TEST_ID} accessibilityRole="button" accessibilityLabel={copy.overview} accessibilityState={{ selected: overview }}
          onPress={() => { if (!leaveOverview()) enterOverview(); }} style={[styles.press, styles.overviewPress]}>
          <View style={[styles.chip, overview && styles.chipOn]}><Text style={[styles.pillText, overview && styles.goldText]}>{copy.overview}</Text></View>
        </Pressable>
      </View>

      {/* §16 A-2: Overview's companion — the host's canonical Return to World — under the Overview chip, only while Overview is on. */}
      {overview && overviewAct !== null ? (
        <View testID={COSMOS_OVERVIEW_COMPANION_TEST_ID} pointerEvents="box-none" style={[styles.companion, { top: glass.insetTop + 6 + 48, right: glass.insetRight + 12 }]}>
          {overviewAct}
        </View>
      ) : null}

      {/* The depth rail: the current depth is the lit point; a shallower depth can be returned to. Product Owner override
          (2026-11-15): the rail stays on the RIGHT in both languages — its side is never mirrored in RTL; its design,
          labels, size and interactions are the accepted ones. The label sits inboard of its dot, as on the right rail. */}
      <View testID={COSMOS_RAIL_TEST_ID} pointerEvents="box-none" onLayout={onDepthRailLayout} style={[styles.rail, { top: railTopOf(glass.height, controlsEnd, overviewAct !== null), right: glass.insetRight + 2 }]}>
        {/* Slice E D-3 (SE-FU-2): the line is drawn, never touched. */}
        <View pointerEvents="none" style={[styles.railLine, { right: 21.5 }]} />
        {names.map((name, i) => {
          const on = i === snapshot.rung;
          const past = i < snapshot.rung;
          return (
            // Slice E D-1 (iOS; PO 2026-11-18, consistent across the three worlds): the current depth's bead takes no touch
            // as a whole, not only its word (§18). UIKit gives a touch to the topmost view under the finger, and only that
            // view's recognizers and its ancestors' see it. The canvas detector is the bead's sibling, so a bead's own box,
            // which spans the word, would keep from the stage a touch it never acts on. Diag run 44255421709 proved this
            // for beads 3 and 2. The bead is disabled at the current depth, so it loses no act; a shallower bead keeps its
            // touch. Its accessibility and its appearance are unchanged. Slice E D-3 (SE-FU-2; diag run 44364253792): a deeper
            // bead, disabled too, took a drag meant for the stage in every World; it now takes no touch either.
            <Pressable key={name} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: on, disabled: !past }} disabled={!past}
              onPress={() => toRung(i)} style={styles.bead} pointerEvents={past ? undefined : 'none'}>
              {/* §18 (PO, 2026-11-16; extended to Shared and Public by the PO, 2026-11-18): the current depth's word takes
                  no touch, so a finger of a pinch that lands on it still reaches the stage (a centred target sits in its
                  band; the bead is disabled at the current depth, so no touch on the word ever did anything). */}
              {on ? (
                <View collapsable={false} pointerEvents="none" style={styles.beadWord}>
                  <Text style={[styles.beadText, rtl && styles.beadTextArabic]}>{name}</Text>
                </View>
              ) : null}
              <View style={styles.beadSlot}>
                <View style={on ? styles.beadOn : [styles.beadDot, past && styles.beadPast]} />
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* A known world with nothing in this region: the one absence the production chrome does not say. It speaks of the
          CANONICAL camera's region, so it stands down while Overview (presentation only) frames the whole world: there the
          reader sees every entry, and the card's sentence would contradict the picture (COSMOS E-2 HONOR acceptance, PO
          decision 2026-11-20). Leaving Overview returns to that region, and the card with it. */}
      {absence.kind !== 'REGION_EMPTY' || overview ? null : (
        <View pointerEvents="box-none" style={styles.absenceWrap}>
          {/* Slice E D-3 (SE-FU-2; diag run 44364253792): the card and its words take no touch, so a drag that starts on
              them still moves the stage; "Go to the nearest" keeps its own. Its live region and words are unchanged. */}
          <View accessibilityLiveRegion="polite" testID={COSMOS_NEAREST_TEST_ID} pointerEvents="box-none" style={styles.absence}>
            <View pointerEvents="none"><Text style={styles.absenceText}>{copy.regionEmpty}</Text></View>
            {bearing === null ? null : (
              <Pressable accessibilityRole="button" accessibilityLabel={copy.nearest} onPress={() => toNearest(snapshot.camera.cx + bearing.dx, snapshot.camera.cy + bearing.dy)} style={styles.absenceAct}>
                <Text style={[styles.goldText, { transform: [{ rotate: `${Math.atan2(bearing.dy, bearing.dx)}rad` }] }]}>➤</Text>
                <Text style={styles.goldText}>{copy.nearest}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* G-6: the Personal objects disclosed with no place, at the start of the bottom edge, inspectable; no name is invented.
          Directive 2026-12-04 (F-SZR-02): ONE row that scrolls sideways, never a block that grows up over the map (on HONOR the
          wrapped register covered the lower half of the stage, and a tap meant for a Reading reached an Emerging Focus). Its
          dots, their 44-point targets and their accessibility are unchanged; however many there are, it is one row high. */}
      {snapshot.unplaced.length === 0 ? null : (
        <View testID={COSMOS_REGISTER_TEST_ID} pointerEvents="box-none" onLayout={onRegisterLayout}
          style={[styles.register, { bottom: glass.insetBottom + 10 + (rail === null ? 0 : RAIL_CLEARANCE), left: glass.insetLeft + 10 }]}>
          <ScrollView testID={COSMOS_REGISTER_ROW_TEST_ID} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.registerRow}>
          {snapshot.unplaced.map((item) => {
            const on = item.id === snapshot.inspectedId;
            return (
              <Pressable key={item.id} testID={`${COSMOS_REGISTER_TEST_ID}:${item.id}`} accessibilityRole="button" accessibilityLabel={owner.labelOf(item.id)}
                accessibilityState={{ selected: on }} onPress={() => activate(item.id)} style={styles.beadSlot}>
                <View style={on ? styles.beadOn : styles.beadDot} />
              </Pressable>
            );
          })}
          </ScrollView>
        </View>
      )}

      {/* Slice C: the host's rail along the bottom edge, in the glass, at the proof's own place (`bottom = inset + 12`, 18-point gutters). */}
      {rail === null ? null : (
        <View pointerEvents="box-none" onLayout={onRailLayout} style={[styles.railWrap, { bottom: glass.insetBottom + 12, left: glass.insetLeft + 18, right: glass.insetRight + 18 }]}>
          {rail}
        </View>
      )}

      {finding && canFind ? (
        <TopicFinder topics={owner.topics?.() ?? []} language={language} glass={glass} unnamed={analysisCopy(language).topicUnnamed}
          onClose={() => setFinding(false)} onGo={(id) => { setFinding(false); goToTopic(id); }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.void, direction: 'ltr' },
  top: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6 },
  companion: { position: 'absolute', alignItems: 'flex-end' },
  railWrap: { position: 'absolute' },
  spacer: { flex: 1 },
  hidden: { opacity: 0 },
  // T12-A95: every press target is at least 44 points; the accepted 40-point pill sits inside it.
  press: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  backPress: { flexShrink: 1 },
  overviewPress: { flexShrink: 0 },
  pillText: { fontSize: 13, color: C.ink },
  // ONE chip for Back and Overview (Product Owner, 2026-11-16: consistent proportions, spacing and touch targets in the one row).
  chip: { minHeight: 40, minWidth: 44, paddingHorizontal: 14, borderRadius: 20, backgroundColor: C.glass, borderWidth: StyleSheet.hairlineWidth, borderColor: C.hair, alignItems: 'center', justifyContent: 'center' },
  chipOn: { borderColor: C.gold },
  goldText: { fontSize: 13, color: C.gold },
  // R3 WP2: the search chip's glass, drawn (no icon font): the lens and its handle.
  findChip: { paddingHorizontal: 0 },
  lens: { width: 13, height: 13, borderRadius: 7, borderWidth: 1.6, borderColor: C.ink, marginRight: 4, marginBottom: 4 },
  lensHandle: { position: 'absolute', width: 7, height: 1.6, borderRadius: 1, backgroundColor: C.ink, transform: [{ translateX: 4 }, { translateY: 4 }, { rotate: '45deg' }] },
  rail: { position: 'absolute' },
  railLine: { position: 'absolute', top: 22, bottom: 22, width: 1, backgroundColor: C.goldDim },
  // Slice E D-1 (iOS): a bead is as wide as what it draws, at the rail's right edge (`alignSelf`), not stretched to the
  // widest bead. The pixels do not move: the content was already right-aligned. Stretched, every bead was a
  // rail-wide box (Personal on an iPhone 17: 179 x 44 each, 179 x 220 together) standing over the stage. On iOS, UIKit
  // gives a touch to that topmost box, and the canvas detector (its sibling) never sees it. Diag run 44255421709: a node
  // tap at 323,475 and a pan from 281,437 reached beads 3 and 2 and not the canvas.
  bead: { minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, alignSelf: 'flex-end' },
  beadSlot: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  beadDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.void, borderWidth: 1, borderColor: C.goldDim },
  beadPast: { backgroundColor: C.goldDim },
  beadOn: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.gold, borderWidth: 4, borderColor: 'rgba(236, 204, 138, 0.3)' },
  // RECOVERY-01 Task 11 (PO, 2026-12-14): the current depth's word sits over the world's light; a soft dark backing (the
  // chips' glass, in the void's hue) keeps it legible over a bright nebula as over dark sky. Presentation only.
  beadWord: { backgroundColor: 'rgba(5, 6, 15, 0.62)', borderRadius: 9, paddingHorizontal: 7, paddingVertical: 3 },
  beadText: { fontSize: 10, letterSpacing: 1.8, color: C.gold, textShadowColor: C.void, textShadowRadius: 8, textTransform: 'uppercase' },
  beadTextArabic: { fontSize: 13, letterSpacing: 0, textTransform: 'none' },
  relation: { position: 'absolute', top: 0, left: 0, width: 1, height: 1, opacity: 0 },
  absenceWrap: { position: 'absolute', left: 0, right: 0, top: '38%', alignItems: 'center' },
  absence: { maxWidth: '76%', alignItems: 'center', backgroundColor: C.glass, borderWidth: StyleSheet.hairlineWidth, borderColor: C.hair, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 12 },
  absenceText: { fontSize: 16, lineHeight: 24, color: C.ink, textAlign: 'center' },
  absenceAct: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10 },
  register: { position: 'absolute', maxWidth: '60%', height: 44 },
  registerRow: { flexDirection: 'row' },
});
