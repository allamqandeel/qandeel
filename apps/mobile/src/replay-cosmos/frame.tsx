/**
 * REPLAY-COSMOS-01 — ONE frame of a Replay's COSMOS stage, at scoped presentation time t: the SAME element tree in the
 * app's `<Canvas>` and in the video's offscreen render, so the two cannot differ in what they draw.
 *
 *   frame(t) = production parts (`../cosmos/skia/parts`) in CosmosCanvas's own five draws — DEEP, GAS × 0.9, every
 *              rung under ONE camera matrix with the production layer opacities, the VEIL in front, the Lens — over the
 *              production prepared stage of the knowledge visible at t (`knowledgeAt`), at the camera the plan gives
 *              for t (`cameraAt`), then the labels the production `placeLabels` lays out for that stage at the plan's
 *              anchor camera, moved exactly as the live LabelLayer moves them.
 *
 * Nothing here is a second engine: no plate, sprite, line or lens is drawn by code of its own; only the camera VALUES
 * come from the Replay plan instead of a gesture. The one addition is the label drawing: Skia paragraphs (so the video
 * carries the same labels the app shows), with the live label's size, colour, weight, opacity, shadow and direction.
 * The typeface is a PO decision (`LabelTypography`); the default keeps the live weights (700 major / 500 ordinary).
 *
 * S8B-07 CP2-A.2 (the PO's CP-α decisions, 2026-11-28, record §22.8): every Replay label is drawn READ-01 F2 — its colour
 * lifted 60 % toward white keeping its hue, under a thin dark halo beneath the live glow — in the app and in the video
 * alike; live COSMOS is not changed. `PLATFORM_CALIBRATED` draws the labels in K1V's faces (`label-typography.ts`) and
 * falls back to the live weights when the scene carries none. Only the export passes a drift clock of its own
 * (`driftMs`): the atmosphere is frozen in a genuinely unchanged hold (`export-schedule.ts`).
 *
 * INTEL-LIVE-01 CP3 (Lane B): a scene MAY carry the calls' attention (`attention`). Then the stage drawn at t is the
 * same Lane A stage with the attention state at t (`attentionAt`) folded over it — the scene's own prepared variant —
 * and the facts name that state. Without it (every Replay whose calls attended to nothing, or whose answer is not bound)
 * the frame and its facts are exactly Lane A's.
 *
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7):
 *  - the in-app frame alone may be drawn at the reader's own camera (`replayCosmosViewFrame`, a `ReplayCameraView`): the
 *    knowledge is still `knowledgeAt(timeline, t)`, only the camera and the labels' anchor are the reader's. The export
 *    reaches this module through `replayFramePlan` and `replayFrameFacts`, which take no view: a reader's exploration has
 *    no way into a video;
 *  - a label layer drawn far from its own scale rests (`labelLegibility`): during a fast WORLD <-> THREAD move the names
 *    laid out for one depth were drawn magnified (sc = s / layout.scale) and cut at the frame's edges (SEMANTIC-ZOOM-
 *    RICHNESS-01 record §11.7 / §11.8). Labels at rest (sc = 1) are unchanged; the app and the export agree (one plan);
 *  - at SP a Replay frame no longer says every Reading's evidence at once: the label pass keeps the evidence words of the
 *    ONE Reading nearest the visual focus at its anchor (`evidenceNearestFocus`), chosen once per anchor in the cached
 *    pass, never per frame - as Live says only the inspected Reading's.
 */
import { Fill, Group, Paragraph, Skia, TextAlign, TextDirection, type SkImage, type SkPaint, type SkParagraph, type SkTextStyle, type SkTypefaceFontProvider } from '@shopify/react-native-skia';
import type { ReactElement } from 'react';

import { LABEL_LEGIBLE_BAND, LABEL_REST_RATIO, labelLegibility } from '../cosmos/camera-motion/legibility';
import type { NasijCamera } from '../cosmos/core/camera';
import { attentionFieldOf, rungScale, type AttentionField } from '../cosmos/core/stage';
import { Lens, PlateFill, RungDraws, VOID } from '../cosmos/skia/parts';
import { BLOOM_LEADER, BLOOM_VEIL, bloomUnderlayElements, bloomUnderlayOf, placeLabels, WORD_LINE_HEIGHT, type BloomVeil, type PlacedLabel } from '../cosmos/skia/CosmosCanvas';
import type { StageHit, StageLabel } from '../cosmos/core/stage';
import type { PreparedRung, PreparedStage } from '../cosmos/skia/prepare';
import { depthOfLs, layerAlphaAt, plateMotions, plateOffsetOf, unheldMaskOf } from '../cosmos/skia/worklets';
import type { ReplayAttentionPayload, ReplayAttentionTimeline } from './attention-lane';
import { cameraAt, type ReplayCameraPlan } from './camera-plan';
import { attentionAt, type ReplayAttentionState } from './event-track';
import { replayLabelFontSize, replayLabelScriptRuns, type ReplayLabelFaces } from './label-typography';
import type { ReplayMomentStage } from './stages';
import { closingAtMs, closingIndexAt, knowledgeAt, type ReplayCosmosTimeline } from './timeline';

const RUNGS = 5;
const LABEL_WIDTH = 240; // CosmosCanvas LABEL_WIDTH
const SHADOW = 'rgba(2, 3, 10, 0.95)'; // CosmosCanvas SHADOW
const ARABIC = /[؀-ۿ]/u;
/** PROPOSED (VG-CP2A): a disclosure fades in over 0.6 s from its own disclosure time, starting visible (never at 0). */
export const REVEAL_MS = 600;
const REVEAL_FLOOR = 0.1;
/** READ-01 F2 (APPROVED 2026-11-28): the share of the way to white the text is lifted (its hue kept), and the halo. */
export const READ_LIFT = 0.6;
export const READ_HALO_BLUR = 2.5;

/**
 * The label typeface — a PO decision (guardrail 1, 2026-11-22), so both are drawable for the side-by-side:
 *  - SYSTEM_LIVE_WEIGHTS: the platform's default family at the live weights 700 / 500 (the live label's own style);
 *  - ESTEDAD_REGULAR_MEDIUM: the bundled ANDEEL Estedad v8.5 statics, Medium 500 for the major label and Regular 400
 *    for the ordinary one — the distinction kept with the two files already shipped (a SemiBold 600 static would be a
 *    NEW asset, identified in the report and not added).
 *  - PLATFORM_CALIBRATED (S8B-07 CP2-A.2, K1V, APPROVED 2026-11-28): the platform's label faces at the calibrated weight
 *    of the live 700 / 500 (`scene.faces`); without faces, exactly SYSTEM_LIVE_WEIGHTS.
 */
export type LabelTypography = 'SYSTEM_LIVE_WEIGHTS' | 'ESTEDAD_REGULAR_MEDIUM' | 'PLATFORM_CALIBRATED';
export const ESTEDAD_FAMILY_REGULAR = 'AndeelEstedad-Regular';
export const ESTEDAD_FAMILY_MEDIUM = 'AndeelEstedad-Medium';

export interface ReplayFrameImages { readonly deep: SkImage; readonly gas: SkImage; readonly veil: SkImage; readonly atlas: SkImage }
export interface ReplayFrameStage { readonly stage: ReplayMomentStage; readonly prepared: PreparedStage }

/** INTEL-LIVE-01 CP3: Lane B of a scene — its timeline, and the prepared variant of a Lane A stage with a state's marks. */
export interface ReplayFrameAttention {
  readonly timeline: ReplayAttentionTimeline;
  /** `base` with `state`'s marks drawn over it; never called for an empty state (the base is drawn as it is). */
  /**
   * QRE-02 correction round 01: `about` is the field of a close view (`replayAttentionAbout`; null: WORLD) - the variant
   * then lays its embers in that field from THREAD down, so a close view shows the call's attention.
   */
  stageOf(base: ReplayFrameStage, state: ReplayAttentionState<ReplayAttentionPayload>, about?: ReplayAttentionAbout | null): ReplayFrameStage;
}
/** The field of a close view (`attentionFieldOf`): one rule for Live, Replay and the video. */
export type ReplayAttentionAbout = AttentionField;

/**
 * QRE-02 correction round 01: the independent field of the view resting at `anchor` (null at WORLD). A function of the
 * anchor alone, so the app and the export agree.
 */
export const replayAttentionAbout = (anchor: NasijCamera): ReplayAttentionAbout | null => attentionFieldOf(anchor);

export interface ReplayCosmosScene {
  readonly timeline: ReplayCosmosTimeline;
  readonly plan: ReplayCameraPlan;
  /** The prepared stage of every ordinal the timeline draws, and of nothing (`empty`). */
  readonly stages: ReadonlyMap<number, ReplayFrameStage>;
  readonly empty: ReplayFrameStage;
  readonly rtl: boolean;
  readonly fontScale: number;
  readonly typography: LabelTypography;
  /** Required for ESTEDAD_REGULAR_MEDIUM; ignored otherwise. */
  readonly fonts: SkTypefaceFontProvider | null;
  /** PLATFORM_CALIBRATED's faces (absent or null: the live weights); ignored otherwise. */
  readonly faces?: ReplayLabelFaces | null;
  /** INTEL-LIVE-01 CP3: Lane B (absent: none — the frame is exactly Lane A's). */
  readonly attention?: ReplayFrameAttention;
  /** R3 WP6: where a part of the conversation is left out, and the words that say so (absent: nothing is left out). */
  readonly cuts?: ReplayFrameCuts;
}

/** The cuts of a Replay of parts: each at the start of the first moment after what is left out, in presentation time. */
export interface ReplayFrameCuts { readonly atMs: readonly number[]; readonly text: string }
/** PROPOSED (R3 WP6): how long a cut is said, and its fade at either end. */
export const REPLAY_CUT_MS = 1800;
const CUT_FADE_MS = 300;

/** How strongly a cut is said at t (0: none), in tenths, so the export's unchanged-frame test sees each change. */
export function replayCutAlpha(cuts: ReplayFrameCuts, t: number): number {
  let alpha = 0;
  for (const at of cuts.atMs) {
    const since = t - at;
    // It is whole from its first instant: a reader who steps to that moment, paused, is told.
    if (since >= 0 && since < REPLAY_CUT_MS) alpha = Math.max(alpha, Math.min(1, (REPLAY_CUT_MS - since) / CUT_FADE_MS));
  }
  return Math.ceil(alpha * 10) / 10;
}

export interface ReplayFrameFacts {
  readonly t: number;
  readonly camera: NasijCamera;
  readonly anchor: NasijCamera;
  readonly segment: string | null;
  readonly knowledge: number | null;
  readonly previous: number | null;
  readonly mix: number;
  /** INTEL-LIVE-01 CP3: the Lane B subjects drawn at t, oldest first (only when the scene carries Lane B). */
  readonly attention?: readonly string[];
  /**
   * Which event each drawn subject holds (`subject=event;…`): a later SET on the same subject changes what is drawn (its
   * words) without changing the subject list, so the export's unchanged-frame test reads this too.
   */
  readonly attentionKey?: string;
  /** R3 WP6: a cut being said (only while one is). */
  readonly cut?: number;
}

/** What frame t shows, as facts (for tests and the proof's sidecar). */
export function replayFrameFacts(scene: ReplayCosmosScene, t: number): ReplayFrameFacts {
  const { camera, anchor, segment } = cameraAt(scene.plan, t);
  const knowledge = knowledgeAt(scene.timeline, t);
  let previous: number | null = scene.timeline.initialOrdinal;
  let at = -Infinity;
  for (const step of scene.timeline.steps) {
    if (step.atMs > t) break;
    if (step.ordinal === knowledge) { at = step.atMs; break; }
    previous = step.ordinal;
  }
  // The closing sequence: a closing disclosure after the first is revealed over the one before it, at its own time
  // (the first, and a lone closing disclosure, appear as the closing display always did).
  const closing = closingIndexAt(scene.timeline, t);
  if (closing >= 1) { at = closingAtMs(scene.timeline, closing); previous = scene.timeline.closing[closing - 1]!; }
  const mix = at === -Infinity ? 1 : Math.min(1, REVEAL_FLOOR + (1 - REVEAL_FLOOR) * ((t - at) / REVEAL_MS));
  const cut = scene.cuts === undefined ? 0 : replayCutAlpha(scene.cuts, t);
  const facts = { t, camera, anchor, segment: segment?.id ?? null, knowledge, previous: mix < 1 ? previous : null, mix, ...(cut === 0 ? {} : { cut }) };
  if (scene.attention === undefined) return facts;
  const state = attentionAt(scene.attention.timeline, t);
  let attentionKey = '';
  for (const [subject, entry] of state) attentionKey += `${subject}=${entry.eventId};`;
  return { ...facts, attention: [...state.keys()], ...(attentionKey === '' ? {} : { attentionKey }) };
}

// ── labels ────────────────────────────────────────────────────────────────────────────────────────────────────────

interface LabelPass { readonly anchor: NasijCamera; readonly layouts: readonly { readonly rung: number; readonly scale: number; readonly labels: readonly PlacedLabel[] }[] }

/**
 * The live `labelLayouts` memo for one stage at one anchor camera (no host rail in a Replay world). Knowledge Bloom
 * (directive 2026-12-04): the Personal world's placement, with no chrome reserved over the frame, the visual focus at the
 * frame's centre, and no remembered slots - a frame is a function of its inputs, so the app and the export agree.
 */
function labelPassOf(stage: ReplayMomentStage, anchor: NasijCamera, width: number, height: number, fontScale: number, rtl: boolean): LabelPass {
  const list = stage.list;
  const resting = Math.min(list.layers.length - 1, Math.max(0, Math.round(Math.log(anchor.scale) / Math.log(8))));
  const layouts = list.layers.filter((l) => l.labels.length > 0).map((layer) => {
    const scale = layer.rung === resting ? anchor.scale : rungScale(layer.rung);
    const labels = evidenceNearestFocus(layer.labels, layer.hits, anchor);
    return { rung: layer.rung, scale, labels: placeLabels(labels, layer.rung, scale, anchor, width, height, height / 2, fontScale, rtl, { fit: true, bloom: { reserved: [], focus: { x: width / 2, y: height / 2 }, bright: layer.hits } }) };
  }).filter((l) => l.labels.length > 0);
  return { anchor, layouts };
}

const EVIDENCE_LABEL = /#ev\d+$/u;
/**
 * Task 7: a Replay records no inspection, so at the Source Provenance rung the production stage says the evidence of EVERY
 * Reading (`stage.ts` `evidenceOf`, focus null): the same Material repeated under each Reading that relies on it, and
 * roots crossing other words. Live says only the inspected Reading's. Here the Reading said is the one whose mark is
 * nearest the visual focus (Knowledge Bloom's `focus`: the frame's centre, i.e. the anchor's (cx, cy)); a tie goes to the
 * lower id. Only words are chosen: every mark and root of the stage is still drawn (the prepared rung, unchanged). Labels
 * carrying no more than one Reading's evidence are returned as they are.
 */
export function evidenceNearestFocus(labels: readonly StageLabel[], hits: readonly StageHit[], anchor: NasijCamera): readonly StageLabel[] {
  const owners = [...new Set(labels.filter((l) => EVIDENCE_LABEL.test(l.id)).map((l) => l.id.replace(EVIDENCE_LABEL, '')))].sort();
  if (owners.length <= 1) return labels;
  let chosen: string | null = null; let nearest = Infinity;
  for (const id of owners) {
    const hit = hits.find((h) => h.id === id);
    if (hit === undefined) continue;
    const d = Math.hypot(hit.x - anchor.cx, hit.y - anchor.cy);
    if (d < nearest) { nearest = d; chosen = id; }
  }
  return labels.filter((l) => !EVIDENCE_LABEL.test(l.id) || l.id.replace(EVIDENCE_LABEL, '') === chosen);
}

const passes = new WeakMap<ReplayMomentStage, Map<string, LabelPass>>();
function cachedPass(stage: ReplayMomentStage, anchor: NasijCamera, width: number, height: number, fontScale: number, rtl: boolean): LabelPass {
  let byAnchor = passes.get(stage);
  if (byAnchor === undefined) { byAnchor = new Map(); passes.set(stage, byAnchor); }
  const key = `${anchor.cx}|${anchor.cy}|${anchor.scale}|${width}|${height}|${fontScale}|${rtl}`;
  let pass = byAnchor.get(key);
  if (pass === undefined) { pass = labelPassOf(stage, anchor, width, height, fontScale, rtl); byAnchor.set(key, pass); }
  return pass;
}

const paragraphs: ReplayParagraphCache = new Map();
const providers = new WeakMap<object, number>();
let providerSerial = 0;
const serialOf = (x: object | null): number => {
  if (x === null) return 0;
  let id = providers.get(x) ?? 0;
  if (id === 0) { providerSerial += 1; id = providerSerial; providers.set(x, id); }
  return id;
};
/** The K1V faces a scene's labels are drawn in, or null (the live weights). */
const facesOf = (scene: ReplayCosmosScene): ReplayLabelFaces | null => (scene.typography === 'PLATFORM_CALIBRATED' ? scene.faces ?? null : null);

/** READ-01 F2's colour: each channel lifted `k` of the way to white, alpha kept (so the hue is kept). */
export function liftTowardWhite(color: string, k: number): Float32Array {
  const c = Skia.Color(color);
  return Float32Array.of(c[0] + (1 - c[0]) * k, c[1] + (1 - c[1]) * k, c[2] + (1 - c[2]) * k, c[3]);
}

function paragraphOf(label: PlacedLabel, scene: ReplayCosmosScene, cache: ReplayParagraphCache): SkParagraph {
  const fonts = scene.typography === 'ESTEDAD_REGULAR_MEDIUM' ? scene.fonts : null;
  const faces = facesOf(scene);
  const key = `${scene.typography}|${serialOf(fonts)}|${serialOf(faces)}|${label.text}|${label.size}|${label.color}|${label.major}|${scene.fontScale}|${label.lines ?? 1}|${label.words === true}`;
  let p = cache.get(key);
  if (p === undefined) {
    const rtl = ARABIC.test(label.text);
    // SEMANTIC-ZOOM-RICHNESS-01 CP-1: a word label wraps to its placed lines (the live LabelLayer's numberOfLines).
    const style = { textAlign: TextAlign.Center, textDirection: rtl ? TextDirection.RTL : TextDirection.LTR, maxLines: label.lines ?? 1, ellipsis: '…' };
    const provider = faces?.provider ?? fonts;
    const builder = provider === null ? Skia.ParagraphBuilder.Make(style) : Skia.ParagraphBuilder.Make(style, provider);
    const alpha = label.major ? 1 : 0.95;
    const color = liftTowardWhite(label.color, READ_LIFT); color[3] *= alpha;
    const shadow = Skia.Color(SHADOW); shadow[3] *= alpha;
    const u = faces?.unit ?? 1;
    // SEMANTIC-ZOOM-RICHNESS-01 CP-1 (R1): words carry their own wider dark aura (the live LabelLayer's textShadowRadius).
    const glow = { color: shadow, blurRadius: (label.words === true ? 11 : label.major ? 12 : 7) * u, offset: { x: 0, y: 0 } };
    const halo = { color: shadow, blurRadius: READ_HALO_BLUR * u, offset: { x: 0, y: 0 } };
    const shadows = [halo, halo, glow];
    if (faces === null) {
      const face = fonts === null
        ? { fontStyle: { weight: label.major ? 700 : 500 } }
        : { fontFamilies: [label.major ? ESTEDAD_FAMILY_MEDIUM : ESTEDAD_FAMILY_REGULAR] };
      builder.pushStyle({ ...face, color, fontSize: label.size * scene.fontScale, shadows, ...(label.words === true ? { heightMultiplier: WORD_LINE_HEIGHT } : {}) });
      builder.addText(label.text);
    } else {
      // K1V: one run per script, each at its calibrated `wght` (RN Skia's fontVariations, option (a)), sized by the
      // platform's own text-size rule and laid out in device pixels (drawn at 1 / unit by `labelElements`).
      const weight = label.major ? faces.major : faces.ordinary;
      const base: SkTextStyle = { fontFamilies: [...faces.families], fontStyle: { weight: label.major ? 700 : 500 }, color, shadows, ...(label.words === true ? { heightMultiplier: WORD_LINE_HEIGHT } : {}),
        fontSize: replayLabelFontSize(label.size, scene.fontScale, faces.platform, faces.density) * u };
      for (const run of replayLabelScriptRuns(label.text)) {
        builder.pushStyle({ ...base, fontVariations: [{ axis: 'wght', value: run.arabic ? weight.arabic : weight.latin }, ...(run.arabic ? faces.arabicAxes : faces.latinAxes)] });
        builder.addText(run.text);
        builder.pop();
      }
    }
    p = builder.build();
    p.layout(LABEL_WIDTH * u);
    cache.set(key, p);
  }
  return p;
}

const layerPaints = new Map<number, SkPaint>();
function layerPaint(alpha: number): SkPaint {
  const q = Math.round(alpha * 255);
  let paint = layerPaints.get(q);
  if (paint === undefined) { paint = Skia.Paint(); paint.setAlphaf(q / 255); layerPaints.set(q, paint); }
  return paint;
}

// ── the frame plan ────────────────────────────────────────────────────────────────────────────────────────────────

/** One atmosphere plate's shader placement (the production `plateOffsetOf` at the frame's camera and drift clock). */
export interface ReplayPlatePlan { readonly x: number; readonly y: number; readonly k: number }
/** CosmosCanvas's own three plate draws: DEEP opaque, GAS added at 0.9, the VEIL added in front. */
export const REPLAY_PLATE_DRAWS = { deep: { additive: false, alpha: 1 }, gas: { additive: true, alpha: 0.9 }, veil: { additive: true, alpha: 1 } } as const;
export interface ReplayRungPlan { readonly key: string; readonly layer: PreparedRung; readonly opacity: number }
export interface ReplayLabelPlan { readonly id: string; readonly paragraph: SkParagraph; readonly left: number; readonly top: number }
/** Knowledge Bloom: a label's faint leader, from its mark to its words (the live LabelLayer's), in the layer's points. */
export interface ReplayLeaderPlan { readonly id: string; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly color: string }
/** The live leader's core: a stroke at this alpha in the label's own colour, over its dark under-stroke (`BLOOM_LEADER`). */
export const REPLAY_LEADER_ALPHA = BLOOM_LEADER.core;
/** Knowledge Bloom clarification: a word label's soft veil (the live LabelLayer's), in the layer's points. */
export type ReplayVeilPlan = BloomVeil;
/** The underlay's look, as plain numbers and colours for the export's executor (the same `BLOOM_VEIL` and `BLOOM_LEADER`). */
export const REPLAY_UNDERLAY = {
  veilSigma: BLOOM_VEIL.sigma, veilRadius: BLOOM_VEIL.radius, under: BLOOM_LEADER.under, underWidth: BLOOM_LEADER.underWidth, coreWidth: BLOOM_LEADER.coreWidth,
} as const;
/** One rung's labels: the live LabelLayer's transform about the view's centre, under one layer opacity. */
export interface ReplayLabelLayerPlan { readonly key: string; readonly tx: number; readonly ty: number; readonly sc: number; readonly opacity: number; readonly labels: readonly ReplayLabelPlan[]; readonly veils: readonly ReplayVeilPlan[]; readonly leaders: readonly ReplayLeaderPlan[] }

/**
 * Everything frame t draws, as numbers and the scene's prepared parts, in draw order — the ONE description of the
 * frame. `replayCosmosFrame` turns it into the production parts' element tree (the app); the export's executor
 * (`../replay-export`) turns the same plan into the same draws off the UI and JS threads, and is held to raw-frame
 * parity with the element tree. Nothing here draws.
 */
export interface ReplayFramePlan {
  readonly facts: ReplayFrameFacts;
  readonly width: number;
  readonly height: number;
  readonly deep: ReplayPlatePlan;
  readonly gas: ReplayPlatePlan;
  readonly veil: ReplayPlatePlan;
  /** The one camera matrix every rung is drawn under. */
  readonly matrix: readonly number[];
  /** One point in world units (1 / scale): the horizon's hairline. */
  readonly hair: number;
  /** The previous stage's rungs (while a reveal mixes), then the current stage's. */
  readonly rungs: readonly ReplayRungPlan[];
  /** The previous stage's labels, then the current stage's (none when drawn without labels). */
  readonly labels: readonly ReplayLabelLayerPlan[];
  /** K1V's device-pixel unit: a paragraph is laid out at `LABEL_WIDTH · unit` and drawn at 1 / unit (1: the points). */
  readonly unit: number;
}

/** A frame's paragraphs, by their typography and text. The export keeps its own, so no thread shares the app's. */
export type ReplayParagraphCache = Map<string, SkParagraph>;
export const createReplayParagraphCache = (): ReplayParagraphCache => new Map();
export function disposeReplayParagraphCache(cache: ReplayParagraphCache): void {
  for (const p of cache.values()) p.dispose();
  cache.clear();
}
export const REPLAY_LABEL_WIDTH = LABEL_WIDTH;

/** Task 7: the ONE label-legibility rule of COSMOS (`../cosmos/camera-motion/legibility`), re-exported. */
export { LABEL_LEGIBLE_BAND, LABEL_REST_RATIO, labelLegibility };

function labelPlansOf(key: string, scene: ReplayCosmosScene, stage: ReplayMomentStage, camera: NasijCamera, anchor: NasijCamera, width: number, height: number, alpha: number, cache: ReplayParagraphCache): ReplayLabelLayerPlan[] {
  if (alpha <= 0) return [];
  const pass = cachedPass(stage, anchor, width, height, scene.fontScale, scene.rtl);
  const s = camera.scale; const depth = depthOfLs(Math.log(s)); const unheld = unheldMaskOf(stage.held);
  const focusX = width / 2; const focusY = height / 2;
  const out: ReplayLabelLayerPlan[] = [];
  for (const layout of pass.layouts) {
    // The live LabelLayer's transform, about the view's centre.
    const sc = s / layout.scale;
    // Task 7: a layer far from its own scale rests (mid-zoom framing).
    const opacity = layerAlphaAt(depth, RUNGS, unheld, layout.rung) * alpha * labelLegibility(sc);
    if (opacity <= 0.001) continue;
    const tx = focusX + (pass.anchor.cx - camera.cx) * s - width / 2;
    const ty = focusY + (pass.anchor.cy - camera.cy) * s + (height / 2 - focusY) * sc - height / 2;
    out.push({ key: `${key}:${layout.rung}`, tx, ty, sc, opacity, labels: layout.labels.map((label) => ({ id: label.id, paragraph: paragraphOf(label, scene, cache), left: label.left, top: label.top })),
      ...bloomUnderlayOf(layout.labels) });
  }
  return out;
}

/** R3 WP6: the words of a cut, still, at the top of the frame: about the conversation, never a place in the map. */
function cutPlansOf(scene: ReplayCosmosScene, facts: ReplayFrameFacts, width: number, height: number, cache: ReplayParagraphCache): ReplayLabelLayerPlan[] {
  if (scene.cuts === undefined || facts.cut === undefined) return [];
  const label: PlacedLabel = { id: 'cut', text: scene.cuts.text, left: (width - LABEL_WIDTH) / 2, top: height * 0.14, size: 15, major: true, color: '#F4EFE6', box: [0, 0, 0, 0] };
  return [{ key: 'cut', tx: 0, ty: 0, sc: 1, opacity: facts.cut, labels: [{ id: label.id, paragraph: paragraphOf(label, scene, cache), left: label.left, top: label.top }], veils: [], leaders: [] }];
}

function rungPlansOf(key: string, frame: ReplayFrameStage, depth: number, alpha: number): ReplayRungPlan[] {
  const unheld = unheldMaskOf(frame.stage.held);
  return frame.prepared.rungs.map((layer) => ({ key: `${key}:${layer.rung}`, layer, opacity: layerAlphaAt(depth, RUNGS, unheld, layer.rung) * alpha }));
}

/**
 * The plan of frame t, in points, for a `width` × `height` world. `labels: false` plans the world alone. `driftMs` is
 * the atmosphere's drift clock: presentation time itself in the app; in the export, the frozen-hold clock of
 * `export-schedule.ts`, which never runs ahead of presentation time. `cache` holds the paragraphs (the app's own by
 * default; the export passes its own).
 */
export function replayFramePlan(scene: ReplayCosmosScene, images: ReplayFrameImages, t: number, width: number, height: number, labels = true, driftMs = t, cache: ReplayParagraphCache = paragraphs): ReplayFramePlan {
  return framePlanAt(scene, images, t, width, height, labels, driftMs, cache, null);
}

/**
 * Task 7: the camera the in-app reader holds - drawn at `camera`, labels laid out at `anchor` (the reader's camera at
 * rest: kept through a gesture, laid out again when it ends, so placement never runs per frame). Presentation state only.
 */
export interface ReplayCameraView { readonly camera: NasijCamera; readonly anchor: NasijCamera }

function framePlanAt(scene: ReplayCosmosScene, images: ReplayFrameImages, t: number, width: number, height: number, labels: boolean, driftMs: number, cache: ReplayParagraphCache, view: ReplayCameraView | null): ReplayFramePlan {
  const guided = replayFrameFacts(scene, t);
  // The reader's camera replaces the plan's only in how the same knowledge at t is looked at.
  const facts = view === null ? guided : { ...guided, camera: view.camera, anchor: view.anchor };
  const { camera, anchor } = facts;
  const base = facts.knowledge === null ? scene.empty : scene.stages.get(facts.knowledge) ?? scene.empty;
  const before = facts.previous === null ? (facts.mix < 1 ? scene.empty : null) : scene.stages.get(facts.previous) ?? scene.empty;
  // Lane B: the same stages with the attention at t over them (both, so a Lane A reveal never blinks the marks).
  const lane = scene.attention;
  const state = lane === undefined ? null : attentionAt(lane.timeline, t);
  const marked = (stage: ReplayFrameStage): ReplayFrameStage => (lane === undefined || state === null || state.size === 0 ? stage
    : lane.stageOf(stage, state, replayAttentionAbout(anchor)));
  const cur = marked(base);
  const prev = before === null ? null : marked(before);
  const motions = plateMotions(RUNGS);
  const clock = driftMs / 1000; // the atmosphere's drift clock, in seconds — presentation time, never the wall clock
  const ls = Math.log(camera.scale);
  const depth = depthOfLs(ls);
  const focusX = width / 2; const focusY = height / 2;
  const plate = (image: SkImage, m: (typeof motions)['deep']): ReplayPlatePlan => {
    const o = plateOffsetOf(camera.cx, camera.cy, ls, focusX, focusY, clock, m.zExp, m.pan, m.driftX, m.driftY, image.width());
    return { x: o.x, y: o.y, k: o.k };
  };
  const s = camera.scale;
  return {
    facts, width, height,
    deep: plate(images.deep, motions.deep), gas: plate(images.gas, motions.gas), veil: plate(images.veil, motions.veil),
    matrix: [s, 0, focusX - camera.cx * s, 0, s, focusY - camera.cy * s, 0, 0, 1],
    hair: 1 / s,
    rungs: [...(prev === null ? [] : rungPlansOf('prev', prev, depth, 1 - facts.mix)), ...rungPlansOf('cur', cur, depth, facts.mix)],
    labels: !labels ? [] : [
      ...(prev === null ? [] : labelPlansOf('prev', scene, prev.stage, camera, anchor, width, height, 1 - facts.mix, cache)),
      ...labelPlansOf('cur', scene, cur.stage, camera, anchor, width, height, facts.mix, cache),
      ...cutPlansOf(scene, facts, width, height, cache),
    ],
    unit: facesOf(scene)?.unit ?? 1,
  };
}

// ── the frame ─────────────────────────────────────────────────────────────────────────────────────────────────────

const plateTransform = (p: ReplayPlatePlan) => [{ translateX: p.x }, { translateY: p.y }, { scale: p.k }];

function labelElements(plan: ReplayFramePlan): ReactElement[] {
  const unit = plan.unit;
  return plan.labels.map((layer) => (
    <Group key={layer.key} transform={[{ translateX: plan.width / 2 + layer.tx }, { translateY: plan.height / 2 + layer.ty }, { scale: layer.sc }, { translateX: -plan.width / 2 }, { translateY: -plan.height / 2 }]}
      layer={layer.opacity < 0.999 ? layerPaint(layer.opacity) : undefined}>
      {bloomUnderlayElements(layer.veils, layer.leaders)}
      {layer.labels.map((label) => (unit === 1
        ? <Paragraph key={label.id} paragraph={label.paragraph} x={label.left} y={label.top} width={LABEL_WIDTH} />
        : (
          <Group key={label.id} transform={[{ translateX: label.left }, { translateY: label.top }, { scale: 1 / unit }]}>
            <Paragraph paragraph={label.paragraph} x={0} y={0} width={LABEL_WIDTH * unit} />
          </Group>
        )))}
    </Group>
  ));
}

/**
 * The element tree of frame t, in points, for a `width` × `height` world: its plan (`replayFramePlan`) drawn by the
 * production parts. `labels: false` draws the world alone (the proof's label-free comparisons). The same call renders
 * in the app's `<Canvas>` and in the proofs' offscreen roots. `driftMs`: see the plan.
 */
export function replayCosmosFrame(scene: ReplayCosmosScene, images: ReplayFrameImages | null, t: number, width: number, height: number, labels = true, driftMs = t): ReactElement {
  if (images === null) return <Fill color={VOID} />;
  const plan = replayFramePlan(scene, images, t, width, height, labels, driftMs);
  return frameElements(plan, images, width, height, labels);
}

/**
 * Task 7: the in-app frame at the reader's own camera (`view`) - the same knowledge at t, the same element tree, only the
 * camera and the label anchor the reader's. The app's alone: the export draws no element tree, and its plan
 * (`replayFramePlan`) takes no view.
 */
export function replayCosmosViewFrame(scene: ReplayCosmosScene, images: ReplayFrameImages | null, t: number, width: number, height: number, view: ReplayCameraView): ReactElement {
  if (images === null) return <Fill color={VOID} />;
  return frameElements(framePlanAt(scene, images, t, width, height, true, t, paragraphs, view), images, width, height, true);
}

function frameElements(plan: ReplayFramePlan, images: ReplayFrameImages, width: number, height: number, labels: boolean): ReactElement {
  const d = REPLAY_PLATE_DRAWS;
  return (
    <Group>
      <PlateFill image={images.deep} transform={plateTransform(plan.deep)} additive={d.deep.additive} alpha={d.deep.alpha} />
      <PlateFill image={images.gas} transform={plateTransform(plan.gas)} additive={d.gas.additive} alpha={d.gas.alpha} />
      <Group matrix={[...plan.matrix]}>
        {plan.rungs.map((r) => <RungDraws key={r.key} layer={r.layer} atlas={images.atlas} mode="FULL" opacity={r.opacity} hair={plan.hair} />)}
      </Group>
      <PlateFill image={images.veil} transform={plateTransform(plan.veil)} additive={d.veil.additive} alpha={d.veil.alpha} />
      <Lens width={width} height={height} />
      {!labels ? null : <Group>{labelElements(plan)}</Group>}
    </Group>
  );
}
