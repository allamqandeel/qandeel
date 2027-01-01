// COSMOS (experimental, isolated) — the Skia host of the cosmic stage. WRITTEN WITHOUT A DEVICE; never run on one here.
//
// THE POINT OF THE GATE. One `<Canvas>`. The camera lives only in Reanimated shared values on the UI thread: a fixed
// world anchor (wx, wy), where that anchor is on the glass (sx, sy), ls = ln(scale), and fy, the height at which the
// camera's centre is drawn. A pan moves (sx, sy); a pinch re-anchors to the world point under the fingers and changes
// ls; a settle animates (sx, sy, ls, fy) with one timing curve. No React render and no JS-thread work happens per frame
// during a gesture or a settle: the matrix, each rung's opacity, the three plate transforms and the labels' transform
// are all derived on the UI thread from those values.
//
// Per frame, in order: (1) the DEEP plate, one full-screen tiled fill; (2) the GAS plate, additive; (3) under ONE camera
// matrix, per visible rung, ONE atlas draw for all of its sprites (additive), then one stroked path per hairline set
// and, in Shared, the horizon; (4) the VEIL plate in FRONT of the world, additive; (5) the static lens. Everything the
// atlas and the paths need is prepared once per stage (`./prepare`) and only transformed afterwards. There is no
// saveLayer, no image filter, no blur and no per-entity React node in the canvas.
//
// This host decides nothing. When the fingers lift it reports what they did; the parent asks the production authority
// for ONE canonical act and answers with `settleTo(canonicalCamera, focusY)`.
//
// MEASUREMENT (the gate's instrument, built in). A UI-thread frame callback records, while a gesture or its settle is
// in progress, (a) the interval between consecutive frame callbacks and (b) the time from a gesture event to the next
// frame callback, both on the UI runtime's `performance.now()` clock. These are UI-THREAD FRAME-CALLBACK INTERVALS, not
// display-presented frame times, and (b) is NOT touch-to-photon latency: both of those need external capture
// (`experiments/cosmos-proof/measure-honor.sh`, a high-speed camera).
//
// LIVE-KNOWLEDGE-MOTION-01 (provisional). `motion` names the marks whose knowledge was just committed, each once, with
// its own sequence number. Those marks are prepared on their own (`./prepare`) and resolve locally on the UI thread:
// opacity, a scale about their own centre and, for a Reading, its way out along its tether, on a clock the existing
// frame callback advances only while an item is playing. When the clock reaches the end of what was registered, the
// marks are handed back to their rung's shared drawing (one more preparation): a hairline drawn in a path of its own
// ADDS where it crosses a hairline of the same set, which one shared path unites, so a mark is split only while it
// plays and the rung at rest is exactly the one drawn without motion. The camera's values are never read or written by
// it; an item already present when the canvas mounts is drawn complete, so a return to the screen replays nothing.
//
// COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7). `flyTo` is the guided camera's travel: the presentation
// camera goes from where it is to the target along the ONE guided path of COSMOS (`../camera-motion/path`, the van
// Wijk–Nuij curve the Replay and its video also travel), evaluated on the UI thread per frame from one linear progress
// value (the path carries its own ease). It is registered with the host exactly like a settle: aimed (and the labels laid
// out, once) at the destination, `onSettled` when it lands. The person always wins: a gesture's first touch stops it
// where it is, exactly as it stops a settle; a settle (any act of the person's) replaces it; Reduce Motion makes it a
// jump. The knowledge motion above is untouched: the fly moves only the camera's values, the motion clock never.

import { BlurMask, Canvas, Fill, Group, Line, RoundedRect, useImage, type SkImage, type SkPicture, type Transforms3d } from '@shopify/react-native-skia';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { AccessibilityInfo, PixelRatio, Pressable, StyleSheet, Text, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing, cancelAnimation, useAnimatedReaction, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { labelLegibility } from '../camera-motion/legibility';
import { easeInOutCubic, guidedCameraAt, guidedDurationFor, guidedPath, type GuidedPath } from '../camera-motion/path';
import type { NasijCamera } from '../core/camera';
import { rungScale, type Stage, type StageHit, type StageLabel, type WorldKind } from '../core/stage';
import { Lens, MoverDraws, PlateFill, RungDraws, VOID, type OverdrawMode } from './parts';
import { useMirrors, useQuietDerived, useQuietShared } from './quiet-shared';
import { strandLightOf } from './strands';
import { disposeRung, lightRgbOf, ownedRungsOf, prepareStage, type PreparedMover, type PreparedRung, type PreparedStage, type StageMover } from './prepare';
import {
  KNOWLEDGE_SLOTS, SETTLE_BEZIER, SETTLE_MS, alongTether, clampLs, depthOfLs, knowledgeDurationMs, knowledgeGrowLift, knowledgeLook, knowledgeProgressAt, layerAlphaAt, percentileOf,
  plateMotions, plateOffsetOf, stepForLs, uiNow, unheldMaskOf, type PlateMotion,
} from './worklets';

export type { OverdrawMode } from './parts';
export const OVERDRAW_MODES: readonly OverdrawMode[] = ['FULL', 'NO_BODIES', 'PLATES_ONLY'];
/** COSMOS-INT-01: the accessible gesture surface (the stage's semantic step) — the suffix the old world view used. */
export const COSMOS_STEP_TEST_ID_SUFFIX = ':semantic-step';
/** COSMOS-INT-01: one accessible mark (screen reader on): `${testID}${COSMOS_MARK_TEST_ID_INFIX}${entityId}`. */
export const COSMOS_MARK_TEST_ID_INFIX = ':mark:';
export type MotionKind = 'PAN' | 'ZOOM';
/**
 * LIVE-KNOWLEDGE-MOTION-01: one mark to resolve, once (the Personal owner's `KnowledgeMotionItem`). `below`: only on
 * the rungs shallower than it (a host's cue for knowledge it holds deeper).
 */
export interface CanvasMotionItem { readonly seq: number; readonly id: string; readonly treatment: 'RESOLVE' | 'REVISE' | 'GROW'; readonly below?: number }

/** One gesture and its settle, as the UI thread saw it. See the header: these are frame-callback intervals. */
export interface ProbeResult {
  readonly kind: MotionKind;
  readonly mode: OverdrawMode;
  readonly drift: boolean;
  /** UI-thread frame-callback intervals recorded (at most the ring's size; the latest are kept). */
  readonly frames: number;
  readonly avgFps: number; readonly p50: number; readonly p95: number; readonly max: number;
  /** Intervals longer than 50 ms ("stalls") and longer than 100 ms ("freezes"). */
  readonly stalls: number; readonly freezes: number;
  /** Gesture event → next UI frame callback, in ms (same clock on both ends). */
  readonly inputs: number; readonly inputP50: number; readonly inputP95: number;
}

export interface CosmosSettleOptions {
  /**
   * Keep the current anchor (the world point a pinch left under the fingers) instead of re-anchoring to the target's
   * centre. Right for a canonical step ABOUT those fingers: the anchor then does not move on the glass at all.
   */
  readonly keepAnchor?: boolean;
}

/** COSMOS-CAMERA-MOTION-UNIFICATION-01: a guided fly's options. */
export interface CosmosFlyOptions {
  /** A fixed duration (ms) instead of the path's own (`guidedDurationFor`, at most `GUIDED_FLY_MAX_MS`). */
  readonly durationMs?: number;
}
/** COSMOS-CAMERA-MOTION-UNIFICATION-01 (Live): the longest a guided fly takes when no duration is given. */
export const GUIDED_FLY_MAX_MS = 3000;

export interface CosmosCanvasHandle {
  /** Ease the presentation camera to `target`; `focusY` is where the camera's centre is drawn. */
  settleTo(target: NasijCamera, focusY: number, options?: CosmosSettleOptions): void;
  /** The same, without motion (a new world, a first layout). */
  jumpTo(target: NasijCamera, focusY: number): void;
  /**
   * COSMOS-CAMERA-MOTION-UNIFICATION-01: travel the presentation camera to `target` along the guided path (see the
   * header). Returns how long it will take (ms; 0 when it is instant: Reduce Motion, no glass yet, or already there).
   */
  flyTo(target: NasijCamera, focusY: number, options?: CosmosFlyOptions): number;
}

export interface CosmosCanvasProps {
  readonly world: WorldKind;
  readonly stage: Stage;
  /** Which rungs the host holds data for (Personal), or null when every rung is held. */
  readonly held: readonly boolean[] | null;
  /** The canonical rung: whose marks the accessibility layer offers. */
  readonly rung: number;
  readonly rtl: boolean;
  readonly initialCamera: NasijCamera;
  readonly mode: OverdrawMode;
  /** The slow drift of the atmosphere at rest. Off under Reduce Motion whatever this says. */
  readonly drift: boolean;
  /** Measurement only: draw into a SurfaceView (its own compositor layer) instead of the default TextureView. */
  readonly opaqueSurface?: boolean;
  /** One completed drag. */
  readonly onPanEnd: (camera: NasijCamera) => void;
  /**
   * COSMOS-CAMERA-MOTION-UNIFICATION-01: the fingers have just taken the world (a drag or a pinch began; a tap is not a
   * gesture here). The host's guided camera yields from this moment, before the gesture ends.
   */
  readonly onGestureStart?: () => void;
  /** R3 WP2: the fingers have moved the world this far (never per frame; only while a gesture lasts). */
  readonly onLook?: (camera: Camera3) => void;
  /**
   * One completed pinch: the step its ratio asks for (or none), the point the fingers held, and the camera at release.
   * MAP-RECOVERY-01: in the Personal world, `named` is the topic whose DRAWN name the fingers held (the same `labelBodyAt`
   * a tap on a name reads), else null; the owner decides what it means.
   */
  readonly onPinchEnd: (direction: 'IN' | 'OUT' | null, focalX: number, focalY: number, camera: NasijCamera, named?: string | null) => void;
  readonly onTap: (x: number, y: number, camera: NasijCamera) => void;
  /** The settle finished (or was instant): the presentation camera IS the target now. */
  readonly onSettled?: (camera: NasijCamera) => void;
  readonly onViewSize?: (width: number, height: number) => void;
  /** After each gesture and its settle. */
  readonly onProbe?: (result: ProbeResult) => void;
  /** Once per mount: the first UI frame after a NON-EMPTY stage and its images were committed to the canvas. */
  readonly onFirstStageFrame?: () => void;
  // Accessibility.
  readonly accessibilityLabel: string;
  readonly zoomInLabel: string;
  readonly zoomOutLabel: string;
  readonly onZoomIn: () => void;
  readonly onZoomOut: () => void;
  readonly labelOf: (id: string) => string;
  readonly onActivate: (id: string) => void;
  /**
   * COSMOS-INT-01: false when the host lays a production accessibility layer over the stage (the Personal Map's, with
   * its inspect / switch-context / direct-jump and viewport actions); the stage then offers no mark and no action of
   * its own, so one object is never two nodes. Default true: the stage's own marks, as proven.
   */
  readonly accessibleMarks?: boolean;
  /** COSMOS-INT-01: the host's test id; the accessible gesture surface is `${testID}:semantic-step`, a mark `${testID}:mark:${id}`. */
  readonly testID?: string;
  /** COSMOS E-2 final corrections (PO, 2026-11-21, §6): the glass y of the host's bottom rail's top; no label reaches it. */
  readonly labelFloor?: number | null;
  /**
   * Knowledge Bloom (directive 2026-12-04): the glass the host's chrome occupies (the current depth's title, the depth
   * rail, the top controls, the register). Given, the labels are laid out by the Knowledge Bloom placement and kept off it;
   * absent (Shared, Public), the frozen placement, unchanged.
   */
  readonly labelReserved?: readonly GlassBox[];
  /** LIVE-KNOWLEDGE-MOTION-01: the marks whose committed knowledge resolves (Personal only; oldest first). */
  readonly motion?: readonly CanvasMotionItem[];
}

const FRAME_RING = 600;
const INPUT_RING = 256;
const LABEL_WIDTH = 240;
const LABEL_MAX_CHARS = 34;
const MAX_LABELS_PER_RUNG = 60;
/**
 * R3 WP2: the names laid at once in a large world. The glass holds some thirty at the most and has them first; the rest are
 * its nearest neighbours, for a pan. Each name laid costs the screen's own thread time when a movement ends.
 */
const MANY_NAMES = 40;
/**
 * COSMOS E-2 corrections, Slice D-1 (PO directive 2026-11-20 §7): how far an ordinary label may be moved inward from
 * its body so that it is drawn whole near a side of the glass. Beyond this it is left out (whole or not at all), never
 * displaced: a name must stay on its body through a pan, so it is never pushed into another region.
 */
const LABEL_EDGE_SHIFT_MAX = 16;
/** The shortest name an edge fit may draw (its own first characters and an ellipsis); shorter room leaves it out. */
const LABEL_FIT_MIN_CHARS = 10;
const MAX_ACCESSIBLE_MARKS = 60;
const NO_MOTION: readonly CanvasMotionItem[] = [];
const NO_ARRIVALS: ReadonlyMap<string, string> = new Map();
const SHADOW = 'rgba(2, 3, 10, 0.95)';

type Camera3 = { readonly cx: number; readonly cy: number; readonly scale: number };
interface CameraValues {
  readonly wx: SharedValue<number>; readonly wy: SharedValue<number>;
  readonly sx: SharedValue<number>; readonly sy: SharedValue<number>;
  readonly ls: SharedValue<number>;
}
interface RungValues { readonly rungs: SharedValue<number>; readonly unheld: SharedValue<number> }

// ── the prepared atmosphere: nine small images baked at build time, loaded by the canvas that draws them ──────────────
const PLATES: Readonly<Record<WorldKind, { readonly deep: number; readonly gas: number; readonly veil: number }>> = {
  PERSONAL: { deep: require('../assets/personal-deep.jpg'), gas: require('../assets/personal-gas.jpg'), veil: require('../assets/personal-veil.jpg') },
  SHARED: { deep: require('../assets/shared-deep.jpg'), gas: require('../assets/shared-gas.jpg'), veil: require('../assets/shared-veil.jpg') },
  PUBLIC: { deep: require('../assets/public-deep.jpg'), gas: require('../assets/public-gas.jpg'), veil: require('../assets/public-veil.jpg') },
};
const LIGHT_ATLAS: number = require('../assets/light-atlas.png');

// ── canvas parts ──────────────────────────────────────────────────────────────────────────────────────────────────

/** One atmosphere plate: its transform is derived on the UI thread from the camera, the focus and the clock. */
function Plate({ image, motion, additive, alpha, wx, wy, sx, sy, ls, fy, vw, clock }: {
  readonly image: SkImage; readonly motion: PlateMotion; readonly additive: boolean; readonly alpha: number;
  readonly fy: SharedValue<number>; readonly vw: SharedValue<number>; readonly clock: SharedValue<number>;
} & CameraValues) {
  const pixels = image.width();
  const { zExp, pan, driftX, driftY } = motion;
  const transform = useQuietDerived<Transforms3d>(() => {
    'worklet';
    const s = Math.exp(ls.get());
    // The camera's centre: the world point drawn at the view focus (vw / 2, fy).
    const cx = wx.get() + (vw.get() / 2 - sx.get()) / s;
    const cy = wy.get() + (fy.get() - sy.get()) / s;
    const at = plateOffsetOf(cx, cy, ls.get(), vw.get() / 2, fy.get(), clock.get(), zExp, pan, driftX, driftY, pixels);
    return [{ translateX: at.x }, { translateY: at.y }, { scale: at.k }];
  });
  return <PlateFill image={image} transform={transform} additive={additive} alpha={alpha} />;
}

/** LIVE-KNOWLEDGE-MOTION-01: the playback state on the UI thread, and how each mover key is to be played. */
interface MotionValues {
  readonly clock: SharedValue<number>; readonly seqs: SharedValue<number[]>; readonly ats: SharedValue<number[]>;
  readonly plan: ReadonlyMap<string, { readonly seq: number; readonly treatment: CanvasMotionItem['treatment'] }>;
  readonly reduced: boolean;
}

/**
 * SEMANTIC-ZOOM-RICHNESS-01 Z-10 pass (continuation round §6): a rung's clip, wide open while it is seen and EMPTY while its
 * opacity is exactly 0 (at most two rungs are ever seen). An empty clip lets Skia reject the rung's atlas, hairlines and
 * movers before any GPU work: at a deep rung the coarse rungs' haze and glow sprites are thousands of times the glass and
 * were filled at alpha 0 on every frame. Plain rects in world units; nothing that is seen changes.
 */
export const RUNG_OPEN = { x: -1e7, y: -1e7, width: 2e7, height: 2e7 };
export const RUNG_SHUT = { x: 0, y: 0, width: 0, height: 0 };
export function rungClipOf(opacity: number): typeof RUNG_OPEN {
  'worklet';
  return opacity > 0 ? RUNG_OPEN : RUNG_SHUT;
}

/** One rung under one opacity derived on the UI thread. */
const RungLayer = memo(function RungLayer({ layer, atlas, mode, ls, rungs, unheld, motion }: {
  readonly layer: PreparedRung; readonly atlas: SkImage | null; readonly mode: OverdrawMode; readonly motion: MotionValues;
} & Pick<CameraValues, 'ls'> & RungValues) {
  const rung = layer.rung;
  const opacity = useQuietDerived(() => { 'worklet'; return layerAlphaAt(depthOfLs(ls.get()), rungs.get(), unheld.get(), rung); });
  const clip = useQuietDerived(() => { 'worklet'; return rungClipOf(opacity.get()); });
  // The horizon is a hairline at every depth: one point wide whatever the scale.
  const hair = useQuietDerived(() => { 'worklet'; return 1 / Math.exp(ls.get()); });
  const lit = layer.strands;
  const strands = useQuietDerived(() => { 'worklet'; return lit === undefined ? null : lit[strandLightOf(opacity.get())]; });
  return (
    <Group clip={clip}>
      <RungDraws layer={layer} atlas={atlas} mode={mode} opacity={opacity} hair={hair} strands={lit === undefined ? undefined : strands as SharedValue<SkPicture>}>
        {layer.movers.map((mover) => {
          const play = motion.plan.get(mover.key);
          return play === undefined ? null : (
            <Mover key={mover.key} mover={mover} atlas={atlas} mode={mode} seq={play.seq} treatment={play.treatment}
              reduced={motion.reduced} clock={motion.clock} seqs={motion.seqs} ats={motion.ats} />
          );
        })}
      </RungDraws>
    </Group>
  );
});

/** LIVE-KNOWLEDGE-MOTION-01 (F4): starts a delivery's clock from a passive effect of the Canvas's own root. Draws nothing. */
function MotionStart({ start }: { readonly start: () => void }): null {
  useEffect(start, [start]);
  return null;
}

/** LIVE-KNOWLEDGE-MOTION-01: one mark resolving, its look derived on the UI thread from the motion clock alone. */
function Mover({ mover, atlas, mode, seq, treatment, reduced, clock, seqs, ats }: {
  readonly mover: PreparedMover; readonly atlas: SkImage | null; readonly mode: OverdrawMode;
  readonly seq: number; readonly treatment: CanvasMotionItem['treatment']; readonly reduced: boolean;
  readonly clock: SharedValue<number>; readonly seqs: SharedValue<number[]>; readonly ats: SharedValue<number[]>;
}) {
  const resolve = treatment === 'RESOLVE';
  const grow = treatment === 'GROW';
  const ms = knowledgeDurationMs(resolve, reduced);
  const { x, y, host } = mover;
  // D-MOTION-01: a growing topic keeps its rest look (opacity 1, identity) and only adds its own light.
  const look = useQuietDerived(() => { 'worklet'; return grow ? { opacity: 1, scale: 1, along: 1 } : knowledgeLook(resolve, knowledgeProgressAt(clock.get(), seqs.get(), ats.get(), seq, ms), reduced); });
  const lift = useQuietDerived(() => { 'worklet'; return grow ? knowledgeGrowLift(knowledgeProgressAt(clock.get(), seqs.get(), ats.get(), seq, ms)) : 0; });
  const opacity = useQuietDerived(() => { 'worklet'; return look.get().opacity; });
  const matrix = useQuietDerived(() => {
    'worklet';
    const { scale: k, along } = look.get();
    let tx = 0; let ty = 0;
    if (host !== null && along < 1) { const at = alongTether(host.x, host.y, x, y, host.bow, along); tx = at.x - x; ty = at.y - y; }
    return [k, 0, tx + x * (1 - k), 0, k, ty + y * (1 - k), 0, 0, 1];
  });
  return <MoverDraws mover={mover} atlas={atlas} mode={mode} opacity={opacity} matrix={matrix} lift={grow ? lift : undefined} />;
}

// ── labels (React Native text, moved on the UI thread) ────────────────────────────────────────────────────────────

/** `box`: the glass rectangle the overlap gate kept for this label ([left, top, right, bottom], at the layout's camera). */
export interface PlacedLabel {
  readonly id: string; readonly text: string; readonly left: number; readonly top: number; readonly size: number; readonly major: boolean; readonly color: string; readonly box: readonly [number, number, number, number];
  /** SEMANTIC-ZOOM-RICHNESS-01 CP-1 (absent: one line, the frozen label): the lines a word label is drawn in, and its look. */
  readonly lines?: number; readonly words?: boolean; readonly quote?: boolean;
  /**
   * Knowledge Bloom (directive 2026-12-04; absent outside it): `slot`, the candidate place it was laid at (0 its own, 1
   * across its mark, 2 / 3 beside it), kept on the next layout of the same rung; `anchor`, its mark's glass point, present
   * only where the label stands off its mark and a faint leader joins them.
   */
  readonly slot?: number; readonly anchor?: readonly [number, number];
  /**
   * Knowledge Bloom clarification (PO, 2026-12-04): the R1 dust veil behind a label - its alpha, chosen by what lies
   * beneath (a luminous mark, or quiet sky) and by focus; drawn as `veilRectOf` with `BLOOM_VEIL`'s blur. Every word label
   * has one; a name only over a luminous mark (its own core included) or when it is the focused title. Absent: no veil.
   */
  readonly veil?: number;
}
/**
 * The R1 dust veil (SZR-01 R1 §4, approved; Knowledge Bloom clarification 2026-12-04): a feathered dark rounded area behind
 * substantive words, no edge and no card. `quiet`: over quiet sky; `bright`: over a luminous mark (the R1 value); `selected`:
 * the selected statement. Drawn identically live (CosmosCanvas `VeilCanvas`), in the Replay frame and in the export.
 */
export const BLOOM_VEIL = { color: [3 / 255, 4 / 255, 12 / 255] as const, sigma: 12, radius: 16, quiet: 0.34, bright: 0.5, selected: 0.6 } as const;
/**
 * The veil's rectangle for a placed label: its box grown by half the blur's sigma, so the haze under the glyphs keeps most
 * of its alpha (HONOR, cont v5: at 2 pt the blur left about 55 - 70 % of it there); wider still for the selected
 * statement (breathing room).
 */
export function veilRectOf(label: PlacedLabel): readonly [number, number, number, number] {
  const g = label.veil === BLOOM_VEIL.selected ? 10 : 6;
  return [label.box[0] - g, label.box[1] - g, label.box[2] + g, label.box[3] + g];
}
/**
 * The leader (Knowledge Bloom clarification): a soft dark underlay beneath a thin luminous core in the label's colour, so
 * it reads over dark sky and over a bright core alike. Drawn identically live, in the Replay frame and in the export.
 */
export const BLOOM_LEADER = { under: 'rgba(2, 3, 10, 0.5)', underWidth: 3.2, core: 0.72, coreWidth: 1.2, clear: 7 } as const;
/** How far beyond a mark's tap reach its light is treated as luminous when words choose a quieter place. */
const BRIGHT_REACH = 1.6;
/** A drawn leader shorter than this, once clear of its mark, is not drawn (a stub would read as a mark). */
const LEADER_MIN = 4;
/** SEMANTIC-ZOOM-RICHNESS-01 CP-1: the person's own words are drawn in this warm colour; nothing else is. */
export const QUOTE_COLOR = 'rgb(250, 237, 204)';
/** The line height of a word label, as a multiple of its size. */
export const WORD_LINE_HEIGHT = 1.32;
/** The lines a word label needs at `size`: its explicit breaks and its estimated wraps (an estimate, never measured off the UI). */
export function wordLinesOf(text: string, size: number, fontScale: number): number {
  const perLine = Math.max(1, Math.floor((LABEL_WIDTH - 8) / (size * fontScale * 0.58)));
  return text.split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / perLine)), 0);
}
/** A glass rectangle: left, top, right, bottom. */
export type GlassBox = readonly [number, number, number, number];
/**
 * Knowledge Bloom (the Product Owner's directive 2026-12-04, §5 - §7), the placement of the Personal world and its Replay.
 * `reserved`: the glass the host's own chrome occupies (the current depth's title, the depth rail, the top controls, the
 * register); no label is laid across it. `focus`: the glass point of the person's visual focus (absent: the glass centre
 * at the focal row), which decides which of two colliding ordinary labels is said - a presentation signal, never a
 * judgement of importance. `previous`: the slot each label held when the same rung was last laid out; a label still valid
 * keeps that place and is laid first among its equals (absent in a Replay, whose frames are a function of their inputs).
 */
export interface BloomPlacement {
  /** R3 WP2: the live map's: among more names than are laid at once, those on the glass come first. Absent (the Replay and its video): as before. */
  readonly glassFirst?: boolean;
  /** R3 WP2: how many names are laid at most (absent: `MAX_LABELS_PER_RUNG`). */
  readonly most?: number;
  readonly reserved: readonly GlassBox[];
  readonly focus?: { readonly x: number; readonly y: number };
  readonly previous?: ReadonlyMap<string, number>;
  /**
   * Knowledge Bloom clarification: the rung's luminous marks (the stage layer's own hits, world points, reach in points).
   * Words prefer a place clear of them and carry a stronger veil where none is; absent: every place counts as quiet.
   */
  readonly bright?: readonly StageHit[];
}
/** COSMOS E-2 final corrections (PO, 2026-11-21): `floor`, the glass y no label may reach (a host rail's top); `fit`, shorten an edge name instead of leaving it out (Personal). `bloom`: Knowledge Bloom (absent: the frozen placement, unchanged). */
export interface LabelPlacementOptions { readonly floor?: number; readonly fit?: boolean; readonly bloom?: BloomPlacement }
export interface LabelLayout {
  /** R3 WP2: a rung of a large world (drawn as parts): many names, close together. */
  readonly many?: boolean; readonly rung: number; /** The scale this rung's labels were laid out at. */ readonly scale: number; readonly labels: readonly PlacedLabel[] }

const ARABIC = /[\u0600-\u06FF]/u;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * The labels of one rung around the anchor camera (the camera the current settle is aimed at), as they sit on the glass
 * when that rung rests at `scale`.
 * The gate's rules: a hub's title first, then the selection; a label is drawn whole or not at all (one whose entity is
 * within 24 pt of an edge is left out); overlaps are rejected greedily. Labels up to 1.5 screens away are kept, so a
 * pan brings them in; one that would be cut by the edge at rest is not.
 *
 * Slice D-1 (2026-11-20): an ordinary label is moved inward by at most `LABEL_EDGE_SHIFT_MAX` to be drawn whole;
 * one that would need more is left out rather than drawn away from its body (the hub's title keeps the full inward
 * move: it is the selected subject, and it is drawn whole wherever its body is in view). Exported for its tests only.
 */
export function placeLabels(labels: readonly StageLabel[], rung: number, scale: number, camera: Camera3, width: number, height: number, focusY: number, fontScale: number, rtl: boolean, options: LabelPlacementOptions = {}): PlacedLabel[] {
  if (options.bloom !== undefined) return placeBloom(labels, rung, scale, camera, width, height, focusY, fontScale, options, options.bloom);
  const k = scale / rungScale(rung);
  const out: PlacedLabel[] = [];
  const taken: [number, number, number, number][] = [];
  const railLeft = rtl ? 50 : 10; const railRight = rtl ? 10 : 50;
  // SEMANTIC-ZOOM-RICHNESS-01 CP-1: the selected statement first (it is never left out); then the frozen weights, the frozen
  // labels keeping their frozen order (the stage's) ahead of word labels of the same weight; word labels among themselves by
  // id, so their order is a function of the labels alone and an unrelated update never reorders which words are kept.
  const weight = (l: StageLabel) => Number(l.emphasis) + Number(l.major) * 2 + Number(l.whole === true) * 4;
  const order = new Map(labels.map((l, i) => [l, i]));
  const byWords = (a: StageLabel, b: StageLabel) => Number(a.words === true) - Number(b.words === true)
    || (a.words === true ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : order.get(a)! - order.get(b)!);
  for (const label of [...labels].sort((a, b) => weight(b) - weight(a) || byWords(a, b))) {
    if (label.words === true) {
      const placed = placeWords(label, scale, camera, width, height, focusY, fontScale, rtl, k, options, taken);
      if (placed !== null) { taken.push([...placed.box]); out.push(placed); }
      continue;
    }
    if (out.length >= MAX_LABELS_PER_RUNG) break;
    let px = (label.x - camera.cx) * scale + width / 2;
    let py = (label.y - camera.cy) * scale + focusY;
    if (px < -1.5 * width || px > 2.5 * width || py < -1.5 * height || py > 2.5 * height) continue;
    const size = label.major ? clamp(23 * Math.pow(k, 0.6), 15, 30) : clamp(12.5 * Math.pow(k, 0.6), 10.5, 17);
    let text = label.text.length > LABEL_MAX_CHARS ? `${label.text.slice(0, LABEL_MAX_CHARS - 1)}…` : label.text;
    // No text measurement off the UI: an estimate of the drawn width, generous enough to keep neighbours apart.
    const widthOf = (t: string) => Math.min(LABEL_WIDTH, t.length * size * fontScale * 0.58 + 8);
    let w = widthOf(text);
    const inView = px >= 0 && px <= width && py >= 0 && py <= height;
    if (inView) {
      if (px < 24 || px > width - 24 || py < 96) continue;
      // AMENDED (PO directive "COSMOS E-2 Final Corrections", 2026-11-21, §6): no label is laid out over the host's bottom
      // rail (the Personal timeline and its chips). `floor` is that rail's measured top; a world without a rail has none.
      const lowest = Math.min(height - 40, options.floor === undefined ? Infinity : options.floor - size * fontScale - 5);
      if (py > lowest) {
        // AMENDED (PO directive "COMPLETE ALL CORRECTIONS BEFORE FINAL CI", 2026-11-21, narrow-screen selected title; `fit`
        // is the Personal world only): the SELECTED topic stays identifiable by its title. Where its title would reach the
        // floor (on a 360 dp phone a body low beside the depth rail), it is lifted by exactly the shortfall — the smallest
        // inward move — and by no more than two of its own heights, so it stays on its body; a body lower than that keeps
        // the frozen rule. Every other label, and Shared and Public, are unchanged: left out at the floor.
        const lift = py - lowest;
        if (!(label.major && options.fit === true) || lift > 2 * (size * fontScale + 5)) continue;
        py = lowest;
      }
      let whole = clamp(px, Math.min(w / 2 + railLeft, width / 2), Math.max(width - w / 2 - railRight, width / 2));
      if (!label.major && Math.abs(whole - px) > LABEL_EDGE_SHIFT_MAX) {
        // AMENDED (same directive, §3; `fit` is passed for the Personal world only): a topic name near an edge is shortened
        // to the room it has within the bounded shift — still on its body, still its own words — instead of being left
        // out. Too little room for a readable name (LABEL_FIT_MIN_CHARS) still leaves it out, exactly as before.
        if (options.fit !== true) continue;
        const room = px < width / 2 ? 2 * (px + LABEL_EDGE_SHIFT_MAX - railLeft) : 2 * (width - railRight - px + LABEL_EDGE_SHIFT_MAX);
        const chars = Math.floor((room - 8) / (size * fontScale * 0.58));
        if (chars < LABEL_FIT_MIN_CHARS || chars >= text.length) continue;
        text = `${label.text.slice(0, chars - 1).trimEnd()}…`;
        w = widthOf(text);
        whole = clamp(px, Math.min(w / 2 + railLeft, width / 2), Math.max(width - w / 2 - railRight, width / 2));
        if (Math.abs(whole - px) > LABEL_EDGE_SHIFT_MAX) continue;
      }
      px = whole;
    }
    const box: [number, number, number, number] = [px - w / 2 - 5, py - 2, px + w / 2 + 5, py + size * fontScale + 5];
    if (!inView && box[0] < width && box[2] > 0 && box[1] < height && box[3] > 0) continue;
    if (!label.emphasis && !label.major && taken.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
    taken.push(box);
    out.push({ id: label.id, text, left: px - LABEL_WIDTH / 2, top: py, size, major: label.major, color: label.tint < 0 ? '#FFFFFF' : lightRgbOf(label.tint), box });
  }
  return out;
}

/**
 * SEMANTIC-ZOOM-RICHNESS-01 CP-1: one word label (a statement, evidence, the person's words). It wraps to its lines and is
 * never cut by the glass: an ordinary one that does not fit whole, or overlaps a kept label, is left out (its mark and hit
 * stay); the selected statement (`whole`) is moved inward as far as it must be and is always kept - never shortened,
 * clipped or shrunk, at any text scale.
 */
function placeWords(label: StageLabel, scale: number, camera: Camera3, width: number, height: number, focusY: number, fontScale: number, rtl: boolean, k: number,
  options: LabelPlacementOptions, taken: readonly (readonly [number, number, number, number])[]): PlacedLabel | null {
  const size = clamp(12.5 * Math.pow(k, 0.6), 11, 16);
  const needed = wordLinesOf(label.text, size, fontScale);
  const lines = label.whole === true || label.lines === 0 ? needed : Math.min(needed, label.lines ?? 1);
  if (label.whole !== true && needed > lines) return null;
  const tall = lines * size * fontScale * WORD_LINE_HEIGHT;
  const longest = Math.max(...label.text.split('\n').map((part) => part.length));
  const w = Math.min(LABEL_WIDTH, longest * size * fontScale * 0.58 + 8);
  let px = (label.x - camera.cx) * scale + width / 2;
  let py = (label.y - camera.cy) * scale + focusY - (label.above === true ? tall : 0);
  if (px < -1.5 * width || px > 2.5 * width || py < -1.5 * height || py > 2.5 * height) return null;
  const inView = px >= 0 && px <= width && py + tall >= 0 && py <= height;
  const railLeft = rtl ? 50 : 10; const railRight = rtl ? 10 : 50;
  const floor = Math.min(height - 40, options.floor === undefined ? Infinity : options.floor - 5);
  if (inView) {
    const whole = clamp(px, Math.min(w / 2 + railLeft, width / 2), Math.max(width - w / 2 - railRight, width / 2));
    const top = clamp(py, 96, Math.max(96, floor - tall));
    if (label.whole !== true && (Math.abs(whole - px) > LABEL_EDGE_SHIFT_MAX || Math.abs(top - py) > LABEL_EDGE_SHIFT_MAX)) return null;
    px = whole; py = top;
  }
  const box: [number, number, number, number] = [px - w / 2 - 5, py - 2, px + w / 2 + 5, py + tall + 5];
  if (!inView && box[0] < width && box[2] > 0 && box[1] < height && box[3] > 0) return null;
  if (label.whole !== true && taken.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) return null;
  return {
    id: label.id, text: label.text, left: px - LABEL_WIDTH / 2, top: py, size, major: false, box, lines, words: true, quote: label.quote === true,
    color: label.quote === true ? QUOTE_COLOR : label.tint < 0 ? '#FFFFFF' : lightRgbOf(label.tint),
  };
}

const overlaps = (a: GlassBox, b: GlassBox): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** One label measured for the glass: its size, text, lines, height (with its aura's margin) and estimated width. */
interface Measured { readonly size: number; readonly text: string; readonly lines: number; readonly tall: number; readonly w: number }

function measureLabel(label: StageLabel, k: number, fontScale: number): Measured | null {
  const words = label.words === true;
  const size = words ? clamp(12.5 * Math.pow(k, 0.6), label.whole === true ? 13 : 11, 16) : label.major ? clamp(23 * Math.pow(k, 0.6), 15, 30) : clamp(12.5 * Math.pow(k, 0.6), 10.5, 17);
  if (!words) {
    const text = label.text.length > LABEL_MAX_CHARS ? `${label.text.slice(0, LABEL_MAX_CHARS - 1)}…` : label.text;
    return { size, text, lines: 1, tall: size * fontScale + 5, w: Math.min(LABEL_WIDTH, text.length * size * fontScale * 0.58 + 8) };
  }
  const needed = wordLinesOf(label.text, size, fontScale);
  const lines = label.whole === true || label.lines === 0 ? needed : Math.min(needed, label.lines ?? 1);
  if (label.whole !== true && needed > lines) return null;
  const longest = Math.max(...label.text.split('\n').map((part) => part.length));
  return { size, text: label.text, lines, tall: lines * size * fontScale * WORD_LINE_HEIGHT + 5, w: Math.min(LABEL_WIDTH, longest * size * fontScale * 0.58 + 8) };
}

/**
 * Knowledge Bloom (directive 2026-12-04, §5 - §7). The frozen gate's rules stay - a label is drawn whole or not at all,
 * never cut by the glass, kept off the host's rail, a name within 24 pt of an edge left out, at most MAX_LABELS_PER_RUNG
 * names - and it adds:
 *  - ORDER: the frozen weights (the selected statement, then the selected subject's title, then the rest); among equals,
 *    words before ordinary names (at the rungs that carry words, a Reading's understanding is said before a topic's
 *    name), then a label laid last time (stability), then the stage's presentation rank, then nearness to the visual
 *    focus, then id - a function of the inputs alone;
 *  - CANDIDATES: a label may stand at its own place, across its mark, or beside it (right, then left), each adjacent to its
 *    mark; then (continuation round, 2026-12-04, §2) its own row or the row across, slid inward as far as the glass needs
 *    while it still stands over or under its own mark; last, a name shortened at its own place (the frozen `fit`). The
 *    place it held last time is tried first. A Personal name knows its mark (`ax`, `ay`), so "beside" is beside the mark;
 *  - OCCUPANCY: no label is laid across the reserved chrome or a kept label; the selected statement, title and name, which
 *    are never left out, take the first candidate clear of both, else the nearest clear row, else their own place;
 *  - BLOCKS: a label with `after` is laid directly beneath the label it follows, the two placed as one block (when the
 *    block does not fit, the lead alone; the follower is never laid without its lead);
 *  - LEADERS: a label laid away from its own place keeps its mark's glass point (`anchor`) for a faint leader;
 *  - QUIET (Knowledge Bloom clarification, 2026-12-04): words prefer the first candidate clear of every other luminous
 *    mark (`bright`) over an earlier one across a bright core, and keep the place they held last time whatever lies
 *    beneath it (no flicker under a small move); each word label carries its veil's strength (`veil`): the selected
 *    statement's strongest (and its words at least 13 pt), over a luminous mark stronger than over quiet sky; a name has
 *    one only over a luminous mark (its own core included) or as the focused title. Names keep their places.
 * Nothing moves a mark or a hit: only words choose where they stand, and a label left out is disclosed by focus or zoom.
 */
function placeBloom(labels: readonly StageLabel[], rung: number, scale: number, camera: Camera3, width: number, height: number, focusY: number, fontScale: number,
  options: LabelPlacementOptions, bloom: BloomPlacement): PlacedLabel[] {
  const k = scale / rungScale(rung);
  const out: PlacedLabel[] = [];
  const taken: GlassBox[] = [];
  // The depth rail stands at the RIGHT in both languages (PO, 2026-11-15); its column is also reserved by the host.
  const railLeft = 10; const railRight = 50;
  const floor = Math.min(height - 40, options.floor === undefined ? Infinity : options.floor - 5);
  const fx = bloom.focus?.x ?? width / 2; const fy = bloom.focus?.y ?? focusY;
  const gx = (x: number) => (x - camera.cx) * scale + width / 2;
  const gy = (y: number) => (y - camera.cy) * scale + focusY;
  const weight = (l: StageLabel) => Number(l.emphasis) + Number(l.major) * 2 + Number(l.whole === true) * 4;
  const previous = bloom.previous;
  const ids = new Set(labels.map((l) => l.id));
  const followers = new Map<string, StageLabel>();
  for (const l of labels) if (l.after !== undefined && ids.has(l.after) && !followers.has(l.after)) followers.set(l.after, l);
  // The sort keys, computed once per label (a dense world sorts thousands); a label far beyond a pan's reach is not sorted.
  const keyed = labels.filter((l) => (l.after === undefined || followers.get(l.after) !== l)
    && Math.abs(gx(l.x) - width / 2) <= 2 * width && Math.abs(gy(l.y) - height / 2) <= 2 * height)
    .map((l) => ({ l, w: weight(l), names: l.words === true ? 0 : 1, fresh: previous?.has(l.id) === true ? 0 : 1, rank: l.rank ?? 0, d: Math.hypot(gx(l.x) - fx, gy(l.y) - fy) }));
  keyed.sort((a, b) => b.w - a.w || a.names - b.names || a.fresh - b.fresh || a.rank - b.rank || a.d - b.d || (a.l.id < b.l.id ? -1 : a.l.id > b.l.id ? 1 : 0));
  // R3 WP2 (AM-06): with more names than are laid at once, those on the glass come first, then the nearest to it (kept for a
  // pan); names beyond the glass never use up the room of the ones a person sees. With fewer, the order is as it was.
  const beyond = (l: StageLabel) => { const x = gx(l.x); const y = gy(l.y); return Math.hypot(x - clamp(x, 0, width), y - clamp(y, 0, height)); };
  if (bloom.glassFirst === true && keyed.reduce((n, k) => n + k.names, 0) > MAX_LABELS_PER_RUNG) {
    const away = new Map(keyed.map((k) => [k.l, beyond(k.l)] as const));
    keyed.sort((a, b) => b.w - a.w || a.names - b.names || away.get(a.l)! - away.get(b.l)!);
  }
  const order = keyed.map((k) => k.l);
  const clearOfChrome = (box: GlassBox) => !bloom.reserved.some((q) => overlaps(box, q));
  const clearOfLabels = (box: GlassBox) => !taken.some((q) => overlaps(box, q));
  const offGlass = (box: GlassBox) => box[2] <= 0 || box[0] >= width || box[3] <= 0 || box[1] >= height;
  // The room a row leaves a label's centre band: the glass less the rail, narrowed by any reserved box beside the mark in
  // that row (a box's aura of 5 pt and a hair kept clear). A box across the mark is not slid around.
  const roomOf = (top: number, bottom: number, markX: number): readonly [number, number] => {
    let lo = railLeft; let hi = width - railRight;
    for (const q of bloom.reserved) {
      if (q[1] >= bottom || q[3] <= top - 2) continue;
      if (q[0] >= markX) hi = Math.min(hi, q[0] - 5.5);
      else if (q[2] <= markX) lo = Math.max(lo, q[2] + 5.5);
    }
    return [lo, hi];
  };
  // Knowledge Bloom clarification: the rung's luminous marks on the glass (each a disc a little beyond its tap reach).
  const discs = (bloom.bright ?? []).map((h) => ({ id: h.id, x: gx(h.x), y: gy(h.y), r: h.r * BRIGHT_REACH, reach: h.r }))
    .filter((d) => d.x + d.r > 0 && d.x - d.r < width && d.y + d.r > 0 && d.y - d.r < height);
  // A box is quiet when no luminous mark but its own lies beneath it.
  const quietFor = (own: string) => (box: GlassBox) => !discs.some((d) => d.id !== own
    && Math.hypot(d.x - clamp(d.x, box[0], box[2]), d.y - clamp(d.y, box[1], box[3])) < d.r);
  // A name is lit when a luminous mark lies beneath it - its own core too, at its plain reach (a name stands just under it).
  const litFor = (own: string) => (box: GlassBox) => discs.some((d) => Math.hypot(d.x - clamp(d.x, box[0], box[2]), d.y - clamp(d.y, box[1], box[3])) < (d.id === own ? d.reach : d.r));
  let names = 0;
  for (const label of order) {
    const words = label.words === true;
    if (!words && names >= (bloom.most ?? MAX_LABELS_PER_RUNG)) continue;
    const m = measureLabel(label, k, fontScale);
    if (m === null) continue;
    const follower = followers.get(label.id);
    const fm = follower === undefined ? null : measureLabel(follower, k, fontScale);
    const whole = label.whole === true;
    // Continuation round §2: the selected (or focused) subject always says who it is - its title, its statement, its name.
    const kept = whole || label.major || label.emphasis;
    // Lay the block (the label and its follower beneath it), or the label alone.
    const attempt = (withFollower: boolean): PlacedLabel[] | null => {
      const f = withFollower ? fm : null;
      const w = Math.max(m.w, f?.w ?? 0);
      const tall = m.tall + (f === null ? 0 : f.tall + 2);
      const px = gx(label.x);
      const py = gy(label.y) - (words && label.above === true ? tall - 5 : 0);
      if (px < -1.5 * width || px > 2.5 * width || py < -1.5 * height || py > 2.5 * height) return null;
      const boxAt = (cx: number, top: number, bw = w): GlassBox => [cx - bw / 2 - 5, top - 2, cx + bw / 2 + 5, top + tall];
      const ax = label.ax === undefined ? null : gx(label.ax); const ay = label.ay === undefined ? null : gy(label.ay);
      const quiet = quietFor(label.id.split('#')[0]!);
      const lit = litFor(label.id.split('#')[0]!);
      const emit = (cx: number, top: number, slot: number, moved: boolean, text = m.text, lw = m.w): PlacedLabel[] => {
        const color = label.quote === true ? QUOTE_COLOR : label.tint < 0 ? '#FFFFFF' : lightRgbOf(label.tint);
        const anchor = moved && ax !== null && ay !== null ? { anchor: [ax, ay] as const } : {};
        const box: GlassBox = [cx - lw / 2 - 5, top - 2, cx + lw / 2 + 5, top + m.tall];
        const underBox: GlassBox | null = f === null || follower === undefined ? null : [cx - f.w / 2 - 5, top + m.tall, cx + f.w / 2 + 5, top + m.tall + 2 + f.tall];
        // The veil: the selected statement's strongest; otherwise by what lies beneath the block (luminous or quiet sky).
        const calm = quiet(underBox === null ? box : [Math.min(box[0], underBox[0]), box[1], Math.max(box[2], underBox[2]), underBox[3]]);
        // A name: none in quiet sky; over a luminous mark the R1 value; the focused title, at least the quiet one.
        const veil = !words ? (lit(box) ? BLOOM_VEIL.bright : kept ? BLOOM_VEIL.quiet : undefined)
          : whole ? BLOOM_VEIL.selected : calm ? BLOOM_VEIL.quiet : BLOOM_VEIL.bright;
        const lead: PlacedLabel = {
          id: label.id, text, left: cx - LABEL_WIDTH / 2, top, size: m.size, major: label.major, color, slot, ...anchor, box,
          ...(veil === undefined ? {} : { veil }),
          ...(words ? { lines: m.lines, words: true, quote: label.quote === true } : {}),
        };
        if (f === null || follower === undefined) return [lead];
        const under = top + m.tall + 2;
        return [lead, {
          id: follower.id, text: f.text, left: cx - LABEL_WIDTH / 2, top: under, size: f.size, major: false, slot, lines: f.lines, words: true,
          quote: follower.quote === true, color: follower.quote === true ? QUOTE_COLOR : follower.tint < 0 ? '#FFFFFF' : lightRgbOf(follower.tint),
          box: [cx - f.w / 2 - 5, under - 2, cx + f.w / 2 + 5, under + f.tall], veil: calm ? BLOOM_VEIL.quiet : BLOOM_VEIL.bright,
        }];
      };
      const own = boxAt(px, py);
      const inView = px >= 0 && px <= width && py + tall >= 0 && py <= height;
      if (!inView) {
        // Kept for a pan, exactly as the frozen gate: wholly off the glass at rest, or not at all.
        return offGlass(own) && clearOfLabels(own) ? emit(px, py, 0, false) : null;
      }
      if (!words && !kept && (px < 24 || px > width - 24)) return null;
      // The candidate places, each adjacent to the mark: its own; across the mark; beside it, right then left; then
      // (continuation round §2) its own row and the row across, slid inward as far as the glass needs while the words
      // still stand over or under their own mark, with a faint leader; last, a name at its own place shortened (the frozen
      // `fit`). A name now knows its mark (`ax`, `ay`); one that does not is placed as before.
      const markX = ax ?? px;
      const markY = ay ?? (words ? (label.above === true ? py + tall : py) : py);
      const gap = ay !== null ? Math.abs(gy(label.y) - ay) : 6;
      const under = words ? label.above !== true : ay === null || gy(label.y) >= ay;
      const across = ay === null && !words ? py - tall - gap : under ? markY - gap - tall + 5 : markY + gap;
      const tries: readonly (readonly [number, number])[] = [
        [px, py], [px, across], [markX + w / 2 + 16, markY - tall / 2], [markX - w / 2 - 16, markY - tall / 2], [px, py], [px, across], [px, py],
      ];
      const INWARD = [4, 5]; const SHORTENED = 6;
      const first = previous?.get(label.id);
      const order = [0, 1, 2, 3, ...INWARD, SHORTENED];
      const slots = first === undefined || first < 1 || first >= tries.length ? order : [first, ...order.filter((n) => n !== first)];
      const lowest = Math.max(96, floor - tall + 5);
      const fit = (slot: number): { cx: number; top: number; text: string; w: number } | null => {
        let [cx, top] = tries[slot];
        const lifted = clamp(top, 96, lowest);
        const liftMax = whole ? Infinity : label.major ? 2 * tall : LABEL_EDGE_SHIFT_MAX;
        if (Math.abs(lifted - top) > liftMax) return null;
        top = lifted;
        // Continuation round §3: the slide also clears the host's chrome beside the mark in this row (the rail's column, the
        // depth title), aura included - the glass's nominal rail alone left a box a fraction of a point across it.
        const [lo, hi] = roomOf(top, top + tall, markX);
        const inward = lo === railLeft && hi === width - railRight
          ? clamp(cx, Math.min(w / 2 + railLeft, width / 2), Math.max(width - w / 2 - railRight, width / 2))
          : lo + w / 2 <= hi - w / 2 ? clamp(cx, lo + w / 2, hi - w / 2) : (lo + hi) / 2;
        if (INWARD.includes(slot)) {
          // Slid inward as far as the glass demands (tried after the places that need no slide, or first when it held last
          // time, so a small pan does not flip it), and never off its own mark.
          if (markX < inward - w / 2 || markX > inward + w / 2) return null;
          return { cx: inward, top, text: m.text, w };
        }
        if (Math.abs(inward - cx) > LABEL_EDGE_SHIFT_MAX && !kept) {
          // The frozen `fit`: an edge name, at its own place only, shortened to the room it has - still its own words.
          if (slot !== SHORTENED || options.fit !== true || words) return null;
          const room = cx < width / 2 ? 2 * (cx + LABEL_EDGE_SHIFT_MAX - railLeft) : 2 * (width - railRight - cx + LABEL_EDGE_SHIFT_MAX);
          const chars = Math.floor((room - 8) / (m.size * fontScale * 0.58));
          if (chars < LABEL_FIT_MIN_CHARS || chars >= label.text.length) return null;
          const text = `${label.text.slice(0, chars - 1).trimEnd()}…`;
          const short = Math.min(LABEL_WIDTH, text.length * m.size * fontScale * 0.58 + 8);
          const again = clamp(cx, Math.min(short / 2 + railLeft, width / 2), Math.max(width - short / 2 - railRight, width / 2));
          if (Math.abs(again - cx) > LABEL_EDGE_SHIFT_MAX) return null;
          return { cx: again, top, text, w: short };
        }
        return slot === SHORTENED ? null : { cx: inward, top, text: m.text, w };
      };
      // Knowledge Bloom clarification: words prefer a place clear of the luminous marks (a quieter part of the sky) over
      // an earlier place across one; the place they held last time is kept whatever lies beneath, so a small move of the
      // camera never makes them jump. Names keep the first clear place, as before.
      let loud: { at: NonNullable<ReturnType<typeof fit>>; slot: number } | null = null;
      const land = (at: NonNullable<ReturnType<typeof fit>>, slot: number) => {
        const moved = (slot !== 0 && slot !== SHORTENED) || Math.abs(at.top - py) > LABEL_EDGE_SHIFT_MAX;
        return emit(at.cx, at.top, slot, moved, at.text, at.text === m.text ? m.w : at.w);
      };
      for (const slot of slots) {
        const at = fit(slot);
        if (at === null) continue;
        const box = boxAt(at.cx, at.top, at.w);
        if (clearOfChrome(box) && clearOfLabels(box)) {
          if (!words || slot === first || quiet(box)) return land(at, slot);
          loud ??= { at, slot };
        }
      }
      if (loud !== null) return land(loud.at, loud.slot);
      if (!kept) return null;
      // The selected statement or title is never left out: the nearest row clear of the chrome and the labels, else of
      // the chrome, else its own place.
      const cx = clamp(px, Math.min(w / 2 + railLeft, width / 2), Math.max(width - w / 2 - railRight, width / 2));
      const base = clamp(py, 96, lowest);
      for (const clear of [(b: GlassBox) => clearOfChrome(b) && clearOfLabels(b), clearOfChrome]) {
        if (clear(boxAt(cx, base))) return emit(cx, base, 0, Math.abs(base - py) > LABEL_EDGE_SHIFT_MAX);
        for (let d = 8; d <= height; d += 8) {
          if (base - d >= 96 && clear(boxAt(cx, base - d))) return emit(cx, base - d, 0, true);
          if (base + d <= lowest && clear(boxAt(cx, base + d))) return emit(cx, base + d, 0, true);
        }
      }
      return emit(cx, base, 0, false);
    };
    const placed = (fm !== null ? attempt(true) : null) ?? attempt(false);
    if (placed === null) continue;
    for (const p of placed) { taken.push(p.box); out.push(p); }
    if (!words) names += 1;
  }
  return out;
}

/** A veil's colour at its alpha. */
export const bloomVeilColorOf = (alpha: number) => `rgba(${BLOOM_VEIL.color.map((c) => Math.round(c * 255)).join(', ')}, ${alpha})`;
/** Knowledge Bloom clarification: a word label's soft veil, in the layer's points, with its alpha and its colour at that alpha. */
export interface BloomVeil { readonly id: string; readonly l: number; readonly t: number; readonly r: number; readonly b: number; readonly alpha: number; readonly color: string }
/** Knowledge Bloom: a label's leader, from its mark to its words, in the layer's points, in the label's colour. */
export interface BloomLeader { readonly id: string; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly color: string }
/**
 * What lies beneath a rung's words - their veils, then their leaders - computed once per layout. The ONE description the
 * live LabelLayer, the Replay frame and the export's executor all draw (`BLOOM_VEIL`, `BLOOM_LEADER`).
 */
export function bloomUnderlayOf(labels: readonly PlacedLabel[]): { readonly veils: readonly BloomVeil[]; readonly leaders: readonly BloomLeader[] } {
  const veils: BloomVeil[] = []; const leaders: BloomLeader[] = [];
  for (const label of labels) {
    if (label.veil !== undefined) { const [l, t, r, b] = veilRectOf(label); veils.push({ id: label.id, l, t, r, b, alpha: label.veil, color: bloomVeilColorOf(label.veil) }); }
    const lead = leaderOf(label);
    if (lead === null) continue;
    // Drawn from a little clear of the mark, so neither stroke ever dims the mark it names.
    const [x0, y0, x1, y1] = lead; const length = Math.hypot(x1 - x0, y1 - y0);
    if (length - BLOOM_LEADER.clear < LEADER_MIN) continue;
    const t = BLOOM_LEADER.clear / length;
    leaders.push({ id: label.id, x0: x0 + (x1 - x0) * t, y0: y0 + (y1 - y0) * t, x1, y1, color: label.color });
  }
  return { veils, leaders };
}
/**
 * The underlay's Skia elements, in the layer's points: each veil a rounded rect under a normal blur of `BLOOM_VEIL.sigma`
 * (the R1 soft haze; its edges blend into the sky), then each leader as two strokes - a dark under-stroke that keeps it
 * seen over a bright core, then a core in the label's colour that keeps it seen over dark sky.
 */
export function bloomUnderlayElements(veils: readonly BloomVeil[], leaders: readonly BloomLeader[]): ReactElement[] {
  return [
    ...veils.map((v) => (
      <RoundedRect key={`${v.id}#veil`} x={v.l} y={v.t} width={v.r - v.l} height={v.b - v.t} r={BLOOM_VEIL.radius} color={v.color}>
        <BlurMask blur={BLOOM_VEIL.sigma} style="normal" />
      </RoundedRect>
    )),
    ...leaders.flatMap((l) => [
      <Line key={`${l.id}#under`} p1={{ x: l.x0, y: l.y0 }} p2={{ x: l.x1, y: l.y1 }} color={BLOOM_LEADER.under} strokeWidth={BLOOM_LEADER.underWidth} strokeCap="round" />,
      <Line key={`${l.id}#leader`} p1={{ x: l.x0, y: l.y0 }} p2={{ x: l.x1, y: l.y1 }} color={l.color} opacity={BLOOM_LEADER.core} strokeWidth={BLOOM_LEADER.coreWidth} strokeCap="round" />,
    ]),
  ];
}
/** How far the underlay reaches beyond its rects: the blur's three sigmas. */
const UNDERLAY_REACH = 3 * BLOOM_VEIL.sigma;
/** R3 WP2: how far beyond the glass the underlay of many names reaches, as a share of it. */
const UNDERLAY_BEYOND = { x: 0.15, y: 0.08 } as const;

/** Knowledge Bloom: the faint leader of a label laid away from its mark - from the mark to the nearest point of its words. */
export function leaderOf(label: PlacedLabel): readonly [number, number, number, number] | null {
  if (label.anchor === undefined) return null;
  const [x, y] = label.anchor; const [l, t, r, b] = label.box;
  const nx = clamp(x, l, r); const ny = clamp(y, t, b);
  return Math.hypot(nx - x, ny - y) < 6 ? null : [x, y, nx, ny];
}

/**
 * One rung's labels: ONE animated view. Its children sit where they are at rest; the view is moved and scaled about its
 * centre on the UI thread so that every label follows its world point exactly.
 */
/**
 * COSMOS E-2 final corrections (§4): the topic whose DRAWN name holds the world point (tx, ty), or null. R3 WP2 (AM-06, the
 * Product Owner, 2026-12-31; declared): what is touched is the name that is SEEN there. Before it, a name lying within the
 * reach of another body gave the touch to that other body, and the wrong topic opened. The layout's boxes are glass
 * rectangles at its own camera (`origin`, its scale, `focusY`); they are taken back to the world to meet the tap.
 * Exported for its tests only.
 */
export function labelBodyAt(layout: LabelLayout, origin: Camera3, focusY: number, width: number, hits: readonly StageHit[], tx: number, ty: number): string | null {
  const gx = (tx - origin.cx) * layout.scale + width / 2;
  const gy = (ty - origin.cy) * layout.scale + focusY;
  for (const label of layout.labels) {
    const [l, t, r, b] = label.box;
    if (gx >= l && gx <= r && gy >= t && gy <= b && hits.some((h) => h.id === label.id)) return label.id;
  }
  return null;
}

/** LIVE-KNOWLEDGE-MOTION-01: the name of a forming topic arrives with its mark, in opacity only. */
function ArrivingName({ seq, reduced, clock, seqs, ats, children }: {
  readonly seq: number; readonly reduced: boolean; readonly children: ReactNode;
  readonly clock: SharedValue<number>; readonly seqs: SharedValue<number[]>; readonly ats: SharedValue<number[]>;
}) {
  const ms = knowledgeDurationMs(true, reduced);
  const style = useAnimatedStyle(() => ({ opacity: knowledgeLook(true, knowledgeProgressAt(clock.get(), seqs.get(), ats.get(), seq, ms), reduced).opacity }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const LabelLayer = memo(function LabelLayer({ layout, origin, focusY, width, height, wx, wy, sx, sy, ls, rungs, unheld, motion, arriving, flying }: {
  readonly layout: LabelLayout; readonly origin: Camera3; readonly focusY: number; readonly width: number; readonly height: number;
  readonly motion: MotionValues;
  /** Task 7: non-zero while a guided fly travels: the layer then follows the shared legibility rule, as the Replay does. */
  readonly flying: SharedValue<number>;
  /** The mover keys of the topics forming at this rung, by their mark's id. */
  readonly arriving: ReadonlyMap<string, string>;
} & CameraValues & RungValues) {
  const { rung, scale: laid } = layout;
  const ox = origin.cx; const oy = origin.cy;
  const style = useAnimatedStyle(() => {
    const s = Math.exp(ls.get());
    const sc = s / laid;
    return {
      opacity: layerAlphaAt(depthOfLs(ls.get()), rungs.get(), unheld.get(), rung) * (flying.get() !== 0 ? labelLegibility(sc) : 1),
      transform: [
        { translateX: sx.get() + (ox - wx.get()) * s - width / 2 },
        { translateY: sy.get() + (oy - wy.get()) * s + (height / 2 - focusY) * sc - height / 2 },
        { scale: sc },
      ],
    };
  });
  // Knowledge Bloom clarification: the rung's veils and leaders, drawn once per layout on one static canvas the size of
  // their bounds, beneath the words; it moves with the words on the UI thread and is never redrawn per frame.
  const underlay = useMemo(() => {
    const { veils, leaders } = bloomUnderlayOf(layout.labels);
    if (veils.length + leaders.length === 0) return null;
    // R3 WP2 (AM-08): where names are many they reach three glasses each way, and a surface that large, of a new size for every
    // layout, held the glass for over a tenth of a second (HONOR, 1,000 topics). It is then one size, a little beyond the glass.
    if (layout.many === true) {
      const left = -Math.ceil(width * UNDERLAY_BEYOND.x); const top = -Math.ceil(height * UNDERLAY_BEYOND.y);
      return { left, top, width: Math.ceil(width) - 2 * left, height: Math.ceil(height) - 2 * top, elements: bloomUnderlayElements(veils, leaders) };
    }
    const xs = [...veils.flatMap((v) => [v.l, v.r]), ...leaders.flatMap((l) => [l.x0, l.x1])];
    const ys = [...veils.flatMap((v) => [v.t, v.b]), ...leaders.flatMap((l) => [l.y0, l.y1])];
    const left = Math.floor(Math.max(-width, Math.min(...xs) - UNDERLAY_REACH)); const right = Math.ceil(Math.min(2 * width, Math.max(...xs) + UNDERLAY_REACH));
    const top = Math.floor(Math.max(-height, Math.min(...ys) - UNDERLAY_REACH)); const bottom = Math.ceil(Math.min(2 * height, Math.max(...ys) + UNDERLAY_REACH));
    if (right <= left || bottom <= top) return null;
    return { left, top, width: right - left, height: bottom - top, elements: bloomUnderlayElements(veils, leaders) };
  }, [layout.labels, layout.many, width, height]);
  return (
    <Animated.View pointerEvents="none" style={[styles.labelLayer, { width, height }, style]}>
      {underlay === null ? null : (
        <Canvas pointerEvents="none" style={{ position: 'absolute', left: underlay.left, top: underlay.top, width: underlay.width, height: underlay.height }}>
          <Group transform={[{ translateX: -underlay.left }, { translateY: -underlay.top }]}>{underlay.elements}</Group>
        </Canvas>
      )}
      {layout.labels.map((label) => {
        const text = (
          <Text
            allowFontScaling
            numberOfLines={label.lines ?? 1}
            accessible={false}
            importantForAccessibility="no"
            style={[styles.label, {
              color: label.color, fontSize: label.size, fontWeight: label.major ? '700' : '500', opacity: label.major ? 1 : 0.95,
              // SEMANTIC-ZOOM-RICHNESS-01 CP-1 (R1): words carry their own wider dark aura instead of a plate.
              textShadowRadius: label.words === true ? 11 : label.major ? 12 : 7, writingDirection: ARABIC.test(label.text) ? 'rtl' : 'ltr',
              ...(label.words === true ? { lineHeight: label.size * WORD_LINE_HEIGHT } : {}),
            }]}
          >
            {label.text}
          </Text>
        );
        const key = arriving.get(label.id);
        const play = key === undefined ? undefined : motion.plan.get(key);
        return (
          <View key={label.id} style={[styles.labelBox, { left: label.left, top: label.top }]}>
            {play === undefined ? text : (
              <ArrivingName seq={play.seq} reduced={motion.reduced} clock={motion.clock} seqs={motion.seqs} ats={motion.ats}>{text}</ArrivingName>
            )}
          </View>
        );
      })}
    </Animated.View>
  );
});

// ── ownership: every Skia object made here is released here ───────────────────────────────────────────────────────

/**
 * Owns the prepared rungs for as long as they are current. A rung is released a moment AFTER it stops being current, so the
 * canvas has committed the tree that no longer draws it; one that is current again inside that moment (carried into the next
 * preparation, or an effect replayed by React) is simply kept. On unmount everything pending is released by its timer.
 */
function useOwnedRungs(drawn: readonly PreparedRung[]): void {
  const rungs = useMemo(() => ownedRungsOf(drawn), [drawn]);
  const pending = useRef(new Map<PreparedRung, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const waiting = pending.current;
    for (const rung of rungs) {
      const timer = waiting.get(rung);
      if (timer !== undefined) { clearTimeout(timer); waiting.delete(rung); }
    }
    return () => {
      for (const rung of rungs) waiting.set(rung, setTimeout(() => { waiting.delete(rung); disposeRung(rung); }, 1200));
    };
  }, [rungs]);
}

/** The host's call-time state: the latest props and the settle's target and sequence. */
interface TapRoute { readonly layout: LabelLayout | undefined; readonly origin: Camera3; readonly focusY: number; readonly width: number }

function createHost(initial: CosmosCanvasProps) {
  let props = initial;
  let target: { camera: Camera3; focusY: number | null } = { camera: initial.initialCamera, focusY: null };
  let settling = false;
  let seq = 0;
  let firstFrame = false;
  let route: TapRoute | null = null;
  let slots = new Map<number, ReadonlyMap<string, number>>();
  let prepared: PreparedStage | null = null;
  const laid = new Map<number, { readonly key: readonly unknown[]; readonly layout: LabelLayout }>();
  return {
    /** Knowledge Bloom: each rung's slots as last laid out, so the next layout keeps a still-valid label in its place. */
    remember(layouts: readonly LabelLayout[]) { slots = new Map(layouts.map((l) => [l.rung, new Map(l.labels.map((p) => [p.id, p.slot ?? 0]))])); },
    slotsOf: (rung: number): ReadonlyMap<string, number> | undefined => slots.get(rung),
    /** R3 WP1: a rung whose layer draws the same keeps its prepared natives; only the changed ones are made again. */
    prepare(stage: Stage, movers: readonly StageMover[], atlas: SkImage | null) { prepared = prepareStage(stage, movers, prepared, atlas); return prepared; },
    /** R3 WP1: a rung whose labels, camera and glass are the ones it was last laid out with keeps that layout. */
    layout(rung: number, key: readonly unknown[], lay: () => LabelLayout): LabelLayout {
      const held = laid.get(rung);
      if (held !== undefined && held.key.length === key.length && held.key.every((part, i) => part === key[i])) return held.layout;
      const layout = lay();
      laid.set(rung, { key, layout });
      return layout;
    },
    bind(next: CosmosCanvasProps) { props = next; },
    props: () => props,
    /** COSMOS E-2 final corrections (§4): the labels as last laid out at rest, for re-aiming a tap on a drawn name. */
    routeTo(next: TapRoute | null) { route = next; },
    route: () => route,
    target: () => target,
    settling: () => settling,
    /** A new target: returns the sequence number its completion must present. */
    aim(camera: Camera3, focusY: number, animated: boolean) { seq += 1; settling = animated; target = { camera, focusY }; return seq; },
    /** A gesture took the world: any completion still in flight is stale. */
    interrupt() { seq += 1; settling = false; },
    /** True when `n` is the current settle, which is then over. */
    finish(n: number) { if (n !== seq) return false; settling = false; return true; },
    /** True the first time only. */
    claimFirstFrame() { if (firstFrame) return false; firstFrame = true; return true; },
  };
}

/** Write one slot of a ring that lives on the UI thread. */
function ringWrite(ring: SharedValue<number[]>, at: number, value: number): void {
  'worklet';
  ring.modify((values) => {
    'worklet';
    values[at] = value;
    return values;
  });
}

// ── the host ──────────────────────────────────────────────────────────────────────────────────────────────────────

export const CosmosCanvas = forwardRef<CosmosCanvasHandle, CosmosCanvasProps>(function CosmosCanvas(props, ref) {
  const { world, stage, held, rung, rtl, initialCamera, mode, drift } = props;
  const reduceMotion = useReducedMotion();

  // The camera, on the UI thread.
  const wxQ = useQuietShared(initialCamera.cx); const wx = wxQ.shared;
  const wyQ = useQuietShared(initialCamera.cy); const wy = wyQ.shared;
  const sxQ = useQuietShared(0); const sx = sxQ.shared;
  const syQ = useQuietShared(0); const sy = syQ.shared;
  const lsQ = useQuietShared(Math.log(initialCamera.scale)); const ls = lsQ.shared;
  /** Where the camera's centre is drawn (it travels in the same animation as the camera). */
  const fyQ = useQuietShared(0); const fy = fyQ.shared;
  /** Where it is drawn once settled: what "the camera" means when the fingers lift. */
  const fyTarget = useSharedValue(0);
  const vwQ = useQuietShared(0); const vw = vwQ.shared;
  const vhQ = useQuietShared(0); const vh = vhQ.shared;
  const rungsQ = useQuietShared(stage.layers.length); const rungs = rungsQ.shared;
  const unheldQ = useQuietShared(unheldMaskOf(held)); const unheld = unheldQ.shared;
  /** 0 → 1 over each settle; its completion is the settle's. */
  const settleT = useSharedValue(1);
  // Gesture bookkeeping, on the UI thread.
  const active = useSharedValue(0);
  const pinched = useSharedValue(0);
  /** 1 while two fingers are pinching (the pinch gesture is live); `pinched` stays 1 until the whole gesture ends. */
  const pinching = useSharedValue(0);
  const focalLastX = useSharedValue(0);
  const focalLastY = useSharedValue(0);
  const lsAtGestureStart = useSharedValue(0);
  const lsAtPinchStart = useSharedValue(0);
  // The atmosphere's clock (seconds), advanced per frame while the drift is on.
  const clockQ = useQuietShared(0); const clock = clockQ.shared;
  const driftOn = useSharedValue(0);
  // The probe, on the UI thread.
  const probing = useSharedValue(0);
  const probeSkip = useSharedValue(0);
  const probeKind = useSharedValue(0); // 0 undecided, 1 PAN, 2 ZOOM
  const frames = useSharedValue<number[]>(new Array<number>(FRAME_RING).fill(0));
  const frameCount = useSharedValue(0);
  const inputs = useSharedValue<number[]>(new Array<number>(INPUT_RING).fill(0));
  const inputCount = useSharedValue(0);
  const pendingInput = useSharedValue(0);
  const firstArm = useSharedValue(0);
  // LIVE-KNOWLEDGE-MOTION-01: the motion clock (ms), advanced only while an item plays, and the playback slots.
  const motionClockQ = useQuietShared(0); const motionClock = motionClockQ.shared;
  const motionUntil = useSharedValue(0);
  /** The newest item registered: when the clock reaches `motionUntil`, every item up to it has finished. */
  const motionLast = useSharedValue(0);
  const motionSeqsQ = useQuietShared<number[]>(new Array<number>(KNOWLEDGE_SLOTS).fill(-1)); const motionSeqs = motionSeqsQ.shared;
  const motionAtsQ = useQuietShared<number[]>(new Array<number>(KNOWLEDGE_SLOTS).fill(0)); const motionAts = motionAtsQ.shared;
  // COSMOS-CAMERA-MOTION-UNIFICATION-01: the guided fly — its linear progress (0 → 1), the fly in flight (its host
  // sequence number; 0: none), its path and where the camera's centre is drawn at its two ends.
  const flyT = useSharedValue(1);
  const flyingQ = useQuietShared(0); const flying = flyingQ.shared;
  const flyPath = useSharedValue<GuidedPath | null>(null);
  const flyFyFrom = useSharedValue(0);
  const flyFyTo = useSharedValue(0);
  const camera: CameraValues = useMemo(() => ({ wx, wy, sx, sy, ls }), [wx, wy, sx, sy, ls]);

  // R3 WP1: this thread reads these without waiting for the UI thread (`quiet-shared.ts`).
  useMirrors([wxQ, wyQ, sxQ, syQ, lsQ, fyQ, vwQ, vhQ, rungsQ, unheldQ, clockQ, motionClockQ, flyingQ]);
  useEffect(() => { rungs.set(stage.layers.length); unheld.set(unheldMaskOf(held)); }, [stage.layers.length, held, rungs, unheld]);
  useEffect(() => { driftOn.set(drift && !reduceMotion ? 1 : 0); }, [drift, reduceMotion, driftOn]);

  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  /**
   * The anchor the labels and the accessible marks are laid out around: the camera the current settle is AIMED at (and
   * the glass's focus line there). Slice D-1 (2026-11-20): it is set when a settle or a jump is aimed, not when the
   * settle completes, so a label never waits for an uninterrupted 320 ms rest to be laid out where its body now is;
   * the UI-thread transform keeps every laid-out label on its world point in between, exactly as before.
   */
  const [settled, setSettled] = useState<{ camera: Camera3; focusY: number }>({ camera: initialCamera, focusY: 0 });
  const anchorTo = useCallback((camera: Camera3, focusY: number) => {
    setSettled((previous) => (previous.focusY === focusY && previous.camera.cx === camera.cx && previous.camera.cy === camera.cy && previous.camera.scale === camera.scale ? previous : { camera, focusY }));
  }, []);
  // What the callbacks reach at call time (never during render): the latest props and the settle's bookkeeping.
  const [host] = useState(() => createHost(props));
  useLayoutEffect(() => { host.bind(props); }, [host, props]);

  // ── images: owned by their hooks ────────────────────────────────────────────────────────────────────────────────
  const deep = useImage(PLATES[world].deep);
  const gas = useImage(PLATES[world].gas);
  const veil = useImage(PLATES[world].veil);
  const atlas = useImage(LIGHT_ATLAS);
  const motions = useMemo(() => plateMotions(stage.layers.length), [stage.layers.length]);

  // ── the frame callback: the drift's clock and the probe. It never touches React. ────────────────────────────────
  const emitFirstFrame = useCallback(() => { if (host.claimFirstFrame()) host.props().onFirstStageFrame?.(); }, [host]);
  /** LIVE-KNOWLEDGE-MOTION-01: every item up to `seq` has finished playing; its marks go back to their rung's drawing. */
  const [handedBack, setHandedBack] = useState(0);
  const emitMotionEnded = useCallback((seq: number) => setHandedBack((previous) => Math.max(previous, seq)), []);
  useFrameCallback((info) => {
    'worklet';
    const dt = info.timeSincePreviousFrame;
    if (dt === null || dt === undefined) return;
    if (driftOn.get() === 1) clock.set(clock.get() + Math.min(0.05, dt / 1000));
    if (motionClock.get() < motionUntil.get()) {
      motionClock.set(Math.min(motionUntil.get(), motionClock.get() + dt));
      if (motionClock.get() >= motionUntil.get()) scheduleOnRN(emitMotionEnded, motionLast.get());
    }
    if (pendingInput.get() > 0) {
      // Both stamps are `performance.now()` on this runtime: the gesture callback's, and now.
      const waited = uiNow() - pendingInput.get();
      pendingInput.set(0);
      if (probing.get() === 1 && waited >= 0) {
        ringWrite(inputs, inputCount.get() % INPUT_RING, waited);
        inputCount.set(inputCount.get() + 1);
      }
    }
    if (probing.get() === 1) {
      // The first interval after the probe starts began before the gesture did.
      if (probeSkip.get() === 1) probeSkip.set(0);
      else { ringWrite(frames, frameCount.get() % FRAME_RING, dt); frameCount.set(frameCount.get() + 1); }
    }
    if (firstArm.get() > 0) {
      firstArm.set(firstArm.get() - 1);
      if (firstArm.get() === 0) scheduleOnRN(emitFirstFrame);
    }
  }, true);

  // ── UI thread → JS, once per gesture ────────────────────────────────────────────────────────────────────────────
  const interrupt = useCallback(() => host.interrupt(), [host]);
  /** A gesture took the world: what was in flight is stale, and the host is told (its guided camera yields). */
  const beginGesture = useCallback(() => { host.interrupt(); host.props().onGestureStart?.(); }, [host]);
  const emitPanEnd = useCallback((cx: number, cy: number, scale: number) => host.props().onPanEnd({ cx, cy, scale }), [host]);
  // MAP-RECOVERY-01 (QRE-01 P13 C-4a): the world point the fingers held (tx, ty) is read against the drawn names exactly
  // as a tap is, so a pinch on a topic's name is a pinch toward that topic. Nothing else of the pinch changes.
  const emitPinchEnd = useCallback((step: number, fx: number, fyAt: number, cx: number, cy: number, scale: number, tx: number, ty: number) => {
    const props = host.props();
    const route = host.route();
    const hits = props.stage.layers[props.rung]?.hits ?? [];
    const named = props.world === 'PERSONAL' && route !== null && route.layout !== undefined
      ? labelBodyAt(route.layout, route.origin, route.focusY, route.width, hits, tx, ty) : null;
    props.onPinchEnd(step > 0 ? 'IN' : step < 0 ? 'OUT' : null, fx, fyAt, { cx, cy, scale }, named);
  }, [host]);
  // COSMOS E-2 final corrections (PO directive 2026-11-21, §4): in the Personal world a tap that meets no body but lands
  // inside a drawn topic name is the same tap on that name's own body — the owner's ONE hit test then inspects it, exactly
  // as a tap on the body does. No second selection path: the tap is only re-aimed. Shared and Public are unchanged.
  const emitTap = useCallback((x: number, y: number, cx: number, cy: number, scale: number, tx: number, ty: number) => {
    const props = host.props();
    const route = host.route();
    const hits = props.stage.layers[props.rung]?.hits ?? [];
    const id = props.world === 'PERSONAL' && route !== null && route.layout !== undefined
      ? labelBodyAt(route.layout, route.origin, route.focusY, route.width, hits, tx, ty) : null;
    const body = id === null ? undefined : hits.find((h) => h.id === id);
    if (body === undefined) { props.onTap(x, y, { cx, cy, scale }); return; }
    props.onTap(x + (body.x - tx) * scale, y + (body.y - ty) * scale, { cx, cy, scale });
  }, [host]);
  const emitProbe = useCallback((kind: number, count: number, mean: number, p50: number, p95: number, max: number, stalls: number, freezes: number, inputN: number, inputP50: number, inputP95: number) => {
    const now = host.props();
    now.onProbe?.({
      kind: kind === 2 ? 'ZOOM' : 'PAN', mode: now.mode, drift: now.drift, frames: count, avgFps: mean > 0 ? 1000 / mean : 0, p50, p95, max, stalls, freezes,
      inputs: inputN, inputP50, inputP95,
    });
  }, [host]);
  const emitSettled = useCallback((seq: number) => {
    if (!host.finish(seq)) return;
    const at = host.target();
    // The anchor was taken when this settle was aimed; completion only reports it (Slice D-1).
    host.props().onSettled?.(at.camera);
  }, [host]);

  // ── settle and jump ─────────────────────────────────────────────────────────────────────────────────────────────
  const jump = useCallback((to: Camera3, focusY: number) => {
    const seq = host.aim(to, focusY, false);
    anchorTo(to, focusY);
    scheduleOnUI((cx: number, cy: number, scale: number, fyTo: number, n: number) => {
      'worklet';
      cancelAnimation(sx); cancelAnimation(sy); cancelAnimation(ls); cancelAnimation(fy); cancelAnimation(settleT);
      flying.set(0); cancelAnimation(flyT);
      wx.set(cx); wy.set(cy); sx.set(vw.get() / 2); sy.set(fyTo); ls.set(Math.log(scale));
      fy.set(fyTo); fyTarget.set(fyTo); settleT.set(1);
      probing.set(0); probeKind.set(0);
      scheduleOnRN(emitSettled, n);
    }, to.cx, to.cy, to.scale, focusY, seq);
  }, [anchorTo, emitSettled, flyT, flying, fy, fyTarget, host, ls, probeKind, probing, settleT, sx, sy, vw, wx, wy]);

  const settle = useCallback((to: Camera3, focusY: number, options?: CosmosSettleOptions) => {
    const now = host.target();
    // The same target while its settle is still running: let the one animation finish rather than restart its curve.
    if (host.settling() && now.focusY === focusY && now.camera.cx === to.cx && now.camera.cy === to.cy && now.camera.scale === to.scale) return;
    const seq = host.aim(to, focusY, true);
    anchorTo(to, focusY);
    const duration = reduceMotion ? 0 : SETTLE_MS;
    scheduleOnUI((cx: number, cy: number, scale: number, fyTo: number, n: number, ms: number, keepAnchor: boolean) => {
      'worklet';
      const lsTo = Math.log(scale);
      if (active.get() > 0) {
        // The fingers are already down again: the world stays under them, and their own release will settle it.
        fyTarget.set(fyTo);
        scheduleOnRN(interrupt);
        return;
      }
      // COSMOS-CAMERA-MOTION-UNIFICATION-01: a settle replaces a guided fly in flight; it starts where the fly had got to.
      flying.set(0); cancelAnimation(flyT);
      if (!keepAnchor) {
        // Re-anchor to the destination: it then travels in a straight line to the focus point while the scale eases.
        const s = Math.exp(ls.get());
        const nsx = sx.get() + (cx - wx.get()) * s;
        const nsy = sy.get() + (cy - wy.get()) * s;
        wx.set(cx); wy.set(cy); sx.set(nsx); sy.set(nsy);
      }
      const tsx = vw.get() / 2 + (wx.get() - cx) * scale;
      const tsy = fyTo + (wy.get() - cy) * scale;
      fyTarget.set(fyTo);
      const still = Math.abs(tsx - sx.get()) < 0.5 && Math.abs(tsy - sy.get()) < 0.5 && Math.abs(lsTo - ls.get()) < 1e-4 && Math.abs(fyTo - fy.get()) < 0.5;
      const finish = () => {
        'worklet';
        if (probing.get() === 1) {
          const count = Math.min(frameCount.get(), FRAME_RING);
          const sorted = frames.get().slice(0, count).sort((a, b) => a - b);
          let sum = 0; let stalls = 0; let freezes = 0;
          for (let i = 0; i < count; i += 1) { sum += sorted[i]; if (sorted[i] > 50) stalls += 1; if (sorted[i] > 100) freezes += 1; }
          const inputN = Math.min(inputCount.get(), INPUT_RING);
          const waits = inputs.get().slice(0, inputN).sort((a, b) => a - b);
          const kind = probeKind.get() === 0 ? 1 : probeKind.get();
          probing.set(0); probeKind.set(0);
          scheduleOnRN(emitProbe, kind, count, count > 0 ? sum / count : 0, percentileOf(sorted, count, 0.5), percentileOf(sorted, count, 0.95),
            count > 0 ? sorted[count - 1] : 0, stalls, freezes, inputN, percentileOf(waits, inputN, 0.5), percentileOf(waits, inputN, 0.95));
        }
        scheduleOnRN(emitSettled, n);
      };
      if (probing.get() === 0 && still) {
        // Nothing moves and nothing was being measured: place the camera exactly and report no motion.
        sx.set(tsx); sy.set(tsy); ls.set(lsTo); fy.set(fyTo); settleT.set(1);
        scheduleOnRN(emitSettled, n);
        return;
      }
      if (probing.get() === 0) { frameCount.set(0); inputCount.set(0); probeSkip.set(1); probing.set(1); }
      // A pinch is a ZOOM whatever follows; otherwise the motion is a ZOOM when the scale changes and a PAN when not.
      if (probeKind.get() !== 2) probeKind.set(Math.abs(lsTo - ls.get()) > 0.01 ? 2 : 1);
      if (ms <= 0) {
        cancelAnimation(sx); cancelAnimation(sy); cancelAnimation(ls); cancelAnimation(fy); cancelAnimation(settleT);
        sx.set(tsx); sy.set(tsy); ls.set(lsTo); fy.set(fyTo); settleT.set(1);
        finish();
        return;
      }
      const curve = { duration: ms, easing: Easing.bezier(SETTLE_BEZIER[0], SETTLE_BEZIER[1], SETTLE_BEZIER[2], SETTLE_BEZIER[3]) };
      sx.set(withTiming(tsx, curve));
      sy.set(withTiming(tsy, curve));
      ls.set(withTiming(lsTo, curve));
      fy.set(withTiming(fyTo, curve));
      settleT.set(0);
      settleT.set(withTiming(1, curve, (finished) => {
        'worklet';
        if (finished === true) finish();
      }));
    }, to.cx, to.cy, to.scale, focusY, seq, duration, options?.keepAnchor === true);
  }, [active, anchorTo, emitProbe, emitSettled, flyT, flying, frameCount, frames, fy, fyTarget, host, inputCount, inputs, interrupt, ls, probeKind, probeSkip, probing, reduceMotion, settleT, sx, sy, vw, wx, wy]);

  // ── the guided fly (COSMOS-CAMERA-MOTION-UNIFICATION-01; see the header) ────────────────────────────────────────────
  /** The camera at progress `p` of the fly in flight, written as a settle's values are: the centre drawn at (vw / 2, fy). */
  const flyFrame = useCallback((path: GuidedPath, p: number) => {
    'worklet';
    const at = guidedCameraAt(path, vw.get(), p);
    const drawnAt = flyFyFrom.get() + (flyFyTo.get() - flyFyFrom.get()) * easeInOutCubic(Math.min(1, Math.max(0, p)));
    wx.set(at.cx); wy.set(at.cy); sx.set(vw.get() / 2); sy.set(drawnAt); ls.set(Math.log(at.scale)); fy.set(drawnAt);
  }, [flyFyFrom, flyFyTo, fy, ls, sx, sy, vw, wx, wy]);
  // Per frame, on the UI thread, while a fly is in flight: one evaluation of the path. No React, no JS-thread work.
  useAnimatedReaction(() => flyT.get(), (p) => {
    const path = flyPath.get();
    if (flying.get() !== 0 && path !== null) flyFrame(path, p);
  }, [flyFrame]);

  const fly = useCallback((to: Camera3, focusY: number, options?: CosmosFlyOptions): number => {
    const width = vw.get();
    if (reduceMotion || width <= 0) { jump(to, focusY); return 0; }
    // Where the presentation camera is now (at rest, or wherever a settle had got to), read once.
    const s = Math.exp(ls.get());
    const drawnAt = fy.get();
    const from: Camera3 = { cx: wx.get() + (width / 2 - sx.get()) / s, cy: wy.get() + (drawnAt - sy.get()) / s, scale: s };
    const still = Math.abs(from.cx - to.cx) * to.scale < 0.5 && Math.abs(from.cy - to.cy) * to.scale < 0.5 && Math.abs(Math.log(to.scale / s)) < 1e-4 && Math.abs(drawnAt - focusY) < 0.5;
    if (still) { jump(to, focusY); return 0; }
    const path = guidedPath({ width, height: vh.get() }, from, to);
    const duration = options?.durationMs ?? Math.min(GUIDED_FLY_MAX_MS, guidedDurationFor(path.S));
    const seq = host.aim(to, focusY, true);
    anchorTo(to, focusY);
    scheduleOnUI((p: GuidedPath, fyFrom: number, fyTo: number, n: number, ms: number) => {
      'worklet';
      if (active.get() > 0) {
        // The fingers are down: the world stays under them (the person's gesture wins), as for a settle.
        fyTarget.set(fyTo);
        scheduleOnRN(interrupt);
        return;
      }
      cancelAnimation(sx); cancelAnimation(sy); cancelAnimation(ls); cancelAnimation(fy); cancelAnimation(settleT); cancelAnimation(flyT);
      settleT.set(1);
      probing.set(0); probeKind.set(0);
      flyPath.set(p); flyFyFrom.set(fyFrom); flyFyTo.set(fyTo); fyTarget.set(fyTo);
      flying.set(n);
      flyFrame(p, 0);
      flyT.set(0);
      flyT.set(withTiming(1, { duration: ms, easing: Easing.linear }, (finished) => {
        'worklet';
        // Landed, and still this fly (a gesture, a settle, a jump or a newer fly replaces it): exactly the target.
        if (finished !== true || flying.get() !== n) return;
        flying.set(0);
        flyFrame(p, 1);
        scheduleOnRN(emitSettled, n);
      }));
    }, path, drawnAt, focusY, seq, duration);
    return duration;
  }, [active, anchorTo, emitSettled, flyFrame, flyFyFrom, flyFyTo, flyPath, flyT, flying, fy, fyTarget, host, interrupt, jump, ls, probeKind, probing, reduceMotion, settleT, sx, sy, vh, vw, wx, wy]);

  useImperativeHandle(ref, () => ({ settleTo: settle, jumpTo: jump, flyTo: fly }), [settle, jump, fly]);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    vw.set(width); vh.set(height);
    setSize((previous) => (previous !== null && previous.width === width && previous.height === height ? previous : { width, height }));
    // A new glass: the camera is where it was, redrawn around the new centre. Presentation only; nothing canonical moves.
    const at = host.target();
    jump(at.camera, at.focusY ?? height / 2);
    host.props().onViewSize?.(width, height);
  }, [host, jump, vh, vw]);

  // R3 WP2: while the fingers move the world, the host is told where it has got to each time a third of a glass has gone by,
  // so what lies ahead is prepared before it is reached. Nothing is told where the host does not ask.
  const looking = useSharedValue(0); const toldX = useSharedValue(0); const toldY = useSharedValue(0); const toldLs = useSharedValue(0);
  const asksLook = props.onLook !== undefined;
  useEffect(() => { looking.set(asksLook ? 1 : 0); }, [asksLook, looking]);
  const emitLook = useCallback((cx: number, cy: number, scale: number) => host.props().onLook?.({ cx, cy, scale }), [host]);
  const tell = useCallback((from: boolean) => {
    'worklet';
    if (looking.get() === 0) return;
    const s = Math.exp(ls.get());
    const cx = wx.get() + (vw.get() / 2 - sx.get()) / s; const cy = wy.get() + (fyTarget.get() - sy.get()) / s;
    if (!from && Math.abs(cx - toldX.get()) * s < vw.get() * 0.3 && Math.abs(cy - toldY.get()) * s < vh.get() * 0.3 && Math.abs(ls.get() - toldLs.get()) < 0.7) return;
    toldX.set(cx); toldY.set(cy); toldLs.set(ls.get());
    if (!from) scheduleOnRN(emitLook, cx, cy, s);
  }, [emitLook, fyTarget, looking, ls, sx, sy, toldLs, toldX, toldY, vh, vw, wx, wy]);

  // ── gestures: worklets that only move the shared values ─────────────────────────────────────────────────────────
  const gesture = useMemo(() => {
    const begin = () => {
      'worklet';
      if (active.get() === 0) {
        // A settle in flight stops where it is. `fy` stays where it had got to (the plates must not jump); what the
        // fingers report when they lift is measured against `fyTarget`, where the camera's centre WILL be drawn.
        cancelAnimation(sx); cancelAnimation(sy); cancelAnimation(ls); cancelAnimation(fy); cancelAnimation(settleT);
        // COSMOS-CAMERA-MOTION-UNIFICATION-01: a guided fly in flight stops where it is, exactly as a settle does.
        flying.set(0); cancelAnimation(flyT);
        pinched.set(0);
        lsAtGestureStart.set(ls.get());
        // A new measurement begins with the gesture.
        frameCount.set(0); inputCount.set(0); probeSkip.set(1); probeKind.set(0); probing.set(1);
        scheduleOnRN(beginGesture);
        tell(true);
      }
      active.set(active.get() + 1);
      if (pendingInput.get() === 0) pendingInput.set(uiNow());
    };
    const finish = () => {
      'worklet';
      active.set(Math.max(0, active.get() - 1));
      if (active.get() > 0) return;
      const s = Math.exp(ls.get());
      const cx = wx.get() + (vw.get() / 2 - sx.get()) / s;
      const cy = wy.get() + (fyTarget.get() - sy.get()) / s;
      if (pinched.get() === 1) {
        probeKind.set(2);
        scheduleOnRN(emitPinchEnd, stepForLs(ls.get() - lsAtGestureStart.get()), sx.get(), sy.get(), cx, cy, s, wx.get(), wy.get());
      } else scheduleOnRN(emitPanEnd, cx, cy, s);
    };
    // The three gestures carry test identifiers so the headless pinch-focus tests can drive them (no runtime effect).
    const pan = Gesture.Pan().withTestId('cosmos-pan').minDistance(8).maxPointers(2).averageTouches(true)
      .onStart(() => { 'worklet'; begin(); })
      .onChange((event) => {
        'worklet';
        if (pendingInput.get() === 0) pendingInput.set(uiNow());
        // While two fingers pinch, the midpoint's travel comes from the pinch's own focal (below), event for event and
        // from the first one; counting the pan's average here as well would move the world twice.
        if (pinching.get() === 1) return;
        sx.set(sx.get() + event.changeX); sy.set(sy.get() + event.changeY);
        tell(false);
      })
      .onEnd(() => { 'worklet'; finish(); });
    const pinch = Gesture.Pinch().withTestId('cosmos-pinch')
      .onStart((event) => {
        'worklet';
        begin();
        // Re-anchor to the world point under the fingers: from here the scale changes about exactly that point.
        const s = Math.exp(ls.get());
        wx.set(wx.get() + (event.focalX - sx.get()) / s);
        wy.set(wy.get() + (event.focalY - sy.get()) / s);
        sx.set(event.focalX); sy.set(event.focalY);
        focalLastX.set(event.focalX); focalLastY.set(event.focalY);
        pinched.set(1); pinching.set(1);
        lsAtPinchStart.set(ls.get());
      })
      .onChange((event) => {
        'worklet';
        if (pendingInput.get() === 0) pendingInput.set(uiNow());
        // On Android the pinch handler stays active through the FIRST finger's lift and reports one more update whose
        // focal is the one finger still down (RNGH PinchGestureHandler: focal = detector focus after POINTER_UP; it ends
        // only on ACTION_UP). That is not a midpoint; following it would pan the world by half the fingers' distance
        // at release (HONOR proof, 2026-11-15: a 420 px jump). Only a two-finger focal moves the anchor.
        if (event.numberOfPointers < 2) return;
        // The anchor follows the midpoint: the world point that was under the fingers stays under them as they move,
        // and the scale changes about where they are now (PO finding, 2026-11-15: an off-centre pinch drifted).
        sx.set(sx.get() + (event.focalX - focalLastX.get())); sy.set(sy.get() + (event.focalY - focalLastY.get()));
        focalLastX.set(event.focalX); focalLastY.set(event.focalY);
        if (event.scale > 0) ls.set(clampLs(lsAtPinchStart.get() + Math.log(event.scale), rungs.get()));
        tell(false);
      })
      .onEnd(() => { 'worklet'; pinching.set(0); finish(); });
    const tap = Gesture.Tap().withTestId('cosmos-tap').maxDistance(8).maxDuration(400)
      .onEnd((event, success) => {
        'worklet';
        if (!success) return;
        const s = Math.exp(ls.get());
        scheduleOnRN(emitTap, event.x, event.y, wx.get() + (vw.get() / 2 - sx.get()) / s, wy.get() + (fyTarget.get() - sy.get()) / s, s,
          wx.get() + (event.x - sx.get()) / s, wy.get() + (event.y - sy.get()) / s);
      });
    // The first to activate wins: a drag or a pinch cancels the tap, and a completed tap never becomes a drag.
    return Gesture.Race(Gesture.Simultaneous(pan, pinch), tap);
  }, [active, beginGesture, emitPanEnd, emitPinchEnd, emitTap, flyT, flying, focalLastX, focalLastY, frameCount, fy, fyTarget, inputCount, ls, lsAtGestureStart, lsAtPinchStart, pendingInput, pinched, pinching, probeKind, probeSkip, probing, rungs, settleT, sx, sy, vw, wx, wy, tell]);

  // ── owned Skia resources ────────────────────────────────────────────────────────────────────────────────────────
  // Slice D-1 (2026-11-20): a stage object that compiles to the SAME content (its digest, over sprites, hairlines and
  // label texts) keeps its prepared Skia natives; a Public read that serves the same field again (a focus, a foreground
  // return) no longer rebuilds the atlas instances and re-commits the tree during its settle.
  // The memo is keyed on the digest on purpose: two stage objects with one digest draw the same instances.
  // LIVE-KNOWLEDGE-MOTION-01: the marks still playing (newest first) are prepared on their own; an item already present
  // at mount is complete, and an item whose playback ended is handed back to its rung (see the header).
  const retained = world === 'PERSONAL' ? props.motion ?? NO_MOTION : NO_MOTION;
  const [presentAtMount] = useState(() => new Set(retained.map((item) => item.seq)));
  const retainedKey = retained.map((item) => item.seq).join(',');
  // Only what has not yet finished is drawn on its own (see the header).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => retained.filter((item) => !presentAtMount.has(item.seq) && item.seq > handedBack), [retainedKey, handedBack, presentAtMount]);
  const motionKey = items.map((item) => item.seq).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const movers = useMemo((): StageMover[] => [...items].reverse().map((item) => ({ key: String(item.seq), id: item.id, ...(item.below === undefined ? {} : { below: item.below }) })), [motionKey]);
  const motion = useMemo((): MotionValues => ({
    clock: motionClock, seqs: motionSeqs, ats: motionAts, reduced: reduceMotion,
    plan: new Map(movers.map((mover) => {
      const item = items.find((i) => String(i.seq) === mover.key) as CanvasMotionItem;
      return [mover.key, { seq: item.seq, treatment: item.treatment }] as const;
    })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [movers, reduceMotion, motionAts, motionClock, motionSeqs]);
  /** Per rung: the forming topics whose names arrive with them (label id → mover key; the newest wins). */
  const arriving = useMemo(() => stage.layers.map((layer) => new Map(
    items.filter((item) => item.treatment === 'RESOLVE' && (item.below === undefined || layer.rung < item.below)).map((item) => [item.id, String(item.seq)] as const),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  )), [motionKey, stage.layers.length]);
  const registered = useRef(new Set<number>());
  // F4, the REVISE onset (HONOR UI-thread traces, 2026-12-03): a mover's look is a derived value whose UI-thread mapper
  // Reanimated starts from the mover's own PASSIVE effect, and the movers live in the Skia 's own React root,
  // which commits after this one. So the clock is started from , a passive effect INSIDE that root and
  // after the rungs in its tree: it is queued to the UI thread after the movers' mappers of the same commit. Started
  // from this component's layout effect, then from its passive effect, the clock ran 230 – 395 ms before a mover's look
  // was first evaluated, and the first half of every pass was never drawn.
  const motionSeqsM = motionSeqsQ.mirror; const motionAtsM = motionAtsQ.mirror;
  const startMotion = useCallback(() => {
    const playing = new Set(items.map((item) => item.seq));
    registered.current = new Set([...registered.current].filter((seq) => playing.has(seq)));
    const fresh = items.filter((item) => !registered.current.has(item.seq));
    if (fresh.length === 0) return;
    for (const item of fresh) registered.current.add(item.seq);
    // All of one delivery begin together, on the frame they are committed: there is no stagger.
    scheduleOnUI((seqs: number[], durations: number[]) => {
      'worklet';
      const now = motionClock.get();
      let until = Math.max(now, motionUntil.get());
      for (let j = 0; j < seqs.length; j += 1) until = Math.max(until, now + durations[j]);
      motionSeqs.modify((values) => { 'worklet'; for (let j = 0; j < seqs.length; j += 1) values[seqs[j] % KNOWLEDGE_SLOTS] = seqs[j]; return values; });
      motionAts.modify((values) => { 'worklet'; for (let j = 0; j < seqs.length; j += 1) values[seqs[j] % KNOWLEDGE_SLOTS] = now; return values; });
      motionSeqsM.setBlocking(motionSeqs.get().slice()); motionAtsM.setBlocking(motionAts.get().slice());
      motionUntil.set(until);
      for (let j = 0; j < seqs.length; j += 1) motionLast.set(Math.max(motionLast.get(), seqs[j]));
    }, fresh.map((item) => item.seq), fresh.map((item) => knowledgeDurationMs(item.treatment === 'RESOLVE', reduceMotion)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motionKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prepared: PreparedStage = useMemo(() => host.prepare(stage, movers, atlas), [stage.digest, stage.layers.length, movers, atlas]);
  useOwnedRungs(prepared.rungs);

  // The first frame after a non-empty stage and its images reached the canvas (a proxy for "first drawn": the canvas
  // paints the committed tree on a UI frame, and two frame callbacks are let pass).
  const stageReady = prepared.instanceCount > 0 && deep !== null && atlas !== null && size !== null;
  useEffect(() => {
    if (!stageReady) return;
    scheduleOnUI(() => { 'worklet'; firstArm.set(2); });
  }, [stageReady, firstArm]);

  // ── derived drawing values (UI thread) ──────────────────────────────────────────────────────────────────────────
  const matrix = useQuietDerived(() => {
    'worklet';
    const s = Math.exp(ls.get());
    return [s, 0, sx.get() - wx.get() * s, 0, s, sy.get() - wy.get() * s, 0, 0, 1];
  });

  // ── labels and the accessible marks: recomputed when a settle is aimed (and when the stage changes), never per frame ──
  const fontScale = PixelRatio.getFontScale();
  const labelFloor = props.labelFloor ?? undefined;
  const labelReserved = props.labelReserved;
  const placement = useMemo((): LabelPlacementOptions => ({ floor: labelFloor, fit: world === 'PERSONAL' }), [labelFloor, world]);
  const labelLayouts = useMemo((): LabelLayout[] => {
    if (size === null || mode === 'PLATES_ONLY') return [];
    const resting = clamp(Math.round(Math.log(settled.camera.scale) / Math.log(8)), 0, stage.layers.length - 1);
    return stage.layers.filter((layer) => layer.labels.length > 0).map((layer) => {
      // The rung at rest is laid out at the settled camera's own scale (which differs from the rung's only in the
      // presentation-only overview); the others at their own rung's scale, where they are seen in a cross-fade.
      const scale = layer.rung === resting ? settled.camera.scale : rungScale(layer.rung);
      return host.layout(layer.rung, [layer, scale, settled, size, fontScale, rtl, placement, labelReserved], () => {
      const options = labelReserved === undefined ? placement
        : { ...placement, bloom: { glassFirst: true, ...(layer.tiles === undefined ? {} : { most: MANY_NAMES }), reserved: labelReserved, focus: { x: size.width / 2, y: settled.focusY }, previous: host.slotsOf(layer.rung), bright: layer.hits } };
      return { rung: layer.rung, scale, many: layer.tiles !== undefined, labels: placeLabels(layer.labels, layer.rung, scale, settled.camera, size.width, size.height, settled.focusY, fontScale, rtl, options) };
      });
    }).filter((layout) => layout.labels.length > 0);
  }, [stage, settled, size, fontScale, rtl, mode, placement, labelReserved, host]);
  useLayoutEffect(() => { host.remember(labelLayouts); }, [host, labelLayouts]);
  useLayoutEffect(() => {
    host.routeTo(size === null ? null : { layout: labelLayouts.find((layout) => layout.rung === rung), origin: settled.camera, focusY: settled.focusY, width: size.width });
  }, [host, labelLayouts, rung, settled, size]);

  // The accessible marks would take touches from the gesture surface, so they exist only while a screen reader is on.
  const [screenReader, setScreenReader] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => { if (live) setScreenReader(on); }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => { live = false; subscription.remove(); };
  }, []);
  const standIn = props.accessibleMarks === false;
  const marks = useMemo(() => {
    if (!screenReader || size === null || standIn) return [];
    const hits = stage.layers[rung]?.hits ?? [];
    const out: { id: string; left: number; top: number; side: number }[] = [];
    for (const hit of hits) {
      if (out.length >= MAX_ACCESSIBLE_MARKS) break;
      const x = (hit.x - settled.camera.cx) * settled.camera.scale + size.width / 2;
      const y = (hit.y - settled.camera.cy) * settled.camera.scale + settled.focusY;
      if (x < 0 || x > size.width || y < 0 || y > size.height) continue;
      const side = Math.max(44, hit.r * 2);
      out.push({ id: hit.id, left: x - side / 2, top: y - side / 2, side });
    }
    return out;
  }, [screenReader, stage, rung, settled, size, standIn]);

  /**
   * What the canvas draws. Skia records the whole drawing again whenever these elements are given anew, so they are kept
   * while nothing of the drawing changed (R3 WP1): a settle being aimed, a label or a chrome change draws nothing new here.
   */
  const width = size?.width ?? null; const height = size?.height ?? null;
  const drawing = useMemo(() => (
    <>
    {/* (1) DEEP, opaque; until it has decoded, the void. */}
    {deep === null ? <Fill color={VOID} /> : <Plate image={deep} motion={motions.deep} additive={false} alpha={1} {...camera} fy={fy} vw={vw} clock={clock} />}
    {/* (2) GAS, additive. */}
    {gas === null ? null : <Plate image={gas} motion={motions.gas} additive alpha={0.9} {...camera} fy={fy} vw={vw} clock={clock} />}
    {/* (3) The world, under ONE camera matrix. */}
    {mode === 'PLATES_ONLY' ? null : (
      <Group matrix={matrix}>
        {prepared.rungs.map((layer) => (
          <RungLayer key={layer.rung} layer={layer} atlas={atlas} mode={mode} ls={ls} rungs={rungs} unheld={unheld} motion={motion} />
        ))}
      </Group>
    )}
    {/* LIVE-KNOWLEDGE-MOTION-01 (F4): after the rungs, in the Canvas's own root; it draws nothing. */}
    <MotionStart start={startMotion} />
    {/* (4) The VEIL passes in FRONT of the world: the sense of being inside the medium. */}
    {veil === null ? null : <Plate image={veil} motion={motions.veil} additive alpha={1} {...camera} fy={fy} vw={vw} clock={clock} />}
    {/* (5) The lens. */}
    {width === null || height === null ? null : <Lens width={width} height={height} />}
    </>
  ), [deep, gas, veil, atlas, motions, camera, fy, vw, clock, mode, prepared, matrix, ls, rungs, unheld, motion, startMotion, width, height]);

  const onAccessibilityAction = useCallback((event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'zoom-in') host.props().onZoomIn();
    else if (event.nativeEvent.actionName === 'zoom-out') host.props().onZoomOut();
  }, [host]);
  const actions = useMemo(() => [{ name: 'zoom-in', label: props.zoomInLabel }, { name: 'zoom-out', label: props.zoomOutLabel }], [props.zoomInLabel, props.zoomOutLabel]);

  return (
    <View style={styles.root}>
      <GestureDetector gesture={gesture}>
        <View
          style={styles.root}
          collapsable={false}
          onLayout={onLayout}
          testID={props.testID === undefined ? undefined : `${props.testID}${COSMOS_STEP_TEST_ID_SUFFIX}`}
          accessible={!standIn}
          accessibilityLabel={props.accessibilityLabel}
          accessibilityActions={standIn ? undefined : actions}
          onAccessibilityAction={standIn ? undefined : onAccessibilityAction}
        >
          <Canvas style={StyleSheet.absoluteFill} opaque={props.opaqueSurface === true}>{drawing}</Canvas>
          {size === null ? null : labelLayouts.map((layout) => (
            <LabelLayer key={layout.rung} layout={layout} origin={settled.camera} focusY={settled.focusY} width={size.width} height={size.height}
              {...camera} rungs={rungs} unheld={unheld} motion={motion} arriving={arriving[layout.rung] ?? NO_ARRIVALS} flying={flying} />
          ))}
        </View>
      </GestureDetector>
      {marks.length === 0 ? null : (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {marks.map((mark) => (
            <Pressable
              key={mark.id}
              testID={props.testID === undefined ? undefined : `${props.testID}${COSMOS_MARK_TEST_ID_INFIX}${mark.id}`}
              accessibilityRole="button"
              accessibilityLabel={props.labelOf(mark.id)}
              onPress={() => props.onActivate(mark.id)}
              style={[styles.mark, { left: mark.left, top: mark.top, width: mark.side, height: mark.side }]}
            />
          ))}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: VOID },
  labelLayer: { position: 'absolute', left: 0, top: 0 },
  labelBox: { position: 'absolute', width: LABEL_WIDTH, alignItems: 'center' },
  /**
   * Knowledge Bloom: a fine line from a mark to its words where they stand off it; quiet, never a second look. Continuation
   * round §2: one point at 0.45 - the hairline at 0.32 was not seen over the nebula on HONOR.
   */
  label: { textAlign: 'center', textShadowColor: SHADOW, textShadowOffset: { width: 0, height: 0 }, includeFontPadding: false },
  mark: { position: 'absolute' },
});
