/**
 * S8B-07 CP2-A.2 CP-β.2 (D-1, the PO's Q-5 of 2026-11-29) — the export's frame executor: the Replay's frame PLAN
 * (`replayFramePlan`, the one description of a frame the app's element tree is drawn from) turned into the very draw
 * calls the production parts' elements make, on the export's own worklet runtime — off the UI and JS threads.
 *
 * It decides nothing about what a frame shows: every number is the plan's, every part is the scene's prepared one, and
 * each draw is the one React Native Skia's recorder makes for that element (`../cosmos/skia/parts`, frame.tsx):
 *  - PlateFill: drawPaint with the plate's image shader (repeat, PLATE_SAMPLING, the plan's translate + scale), the
 *    plate's blend and alpha;
 *  - RungDraws: under the plan's ONE camera matrix, the rung's opacity inherited as paint alpha — the atlas (MODULATE
 *    colours, PLUS blend, ATLAS_SAMPLING), each hairline set (round stroke, PLUS, its colour then its alpha), the horizon
 *    (gold hairlines at 0.5 / 0.2 / 0.42);
 *  - Lens: the radial ellipse under translate + scale, and the four edge bands;
 *  - labels: per rung a layer (only below 0.999, at the 8-bit alpha the app's layer paint carries) with the LabelLayer
 *    transform, each paragraph painted where the plan places it (at 1 / unit in K1V's device pixels). A paragraph is
 *    never laid out again here: the export's own paragraph cache laid it out once, at the width the app's element does.
 * The drawn frame is held to raw-frame parity with the element tree (the desktop pixel test; the device proof).
 *
 * The plan crosses threads as a WIRE frame: numbers, and ids for the scene's prepared parts, each part sent once.
 */
import { BlendMode, BlurStyle, PaintStyle, StrokeCap, StrokeJoin, TileMode, type SkCanvas, type SkImage, type SkMatrix, type SkPaint, type SkParagraph, type SkRect, type SkShader } from '@shopify/react-native-skia';

import { TINT } from '../cosmos/core/stage';
import { ATLAS_SAMPLING, PLATE_SAMPLING, rgbOf, type PreparedRung } from '../cosmos/skia/prepare';
import { REPLAY_LEADER_ALPHA, REPLAY_PLATE_DRAWS, REPLAY_UNDERLAY, type ReplayFramePlan, type ReplayFrameImages } from '../replay-cosmos';

/** The Skia API the executor draws with: the app's on the device, CanvasKit's in the desktop parity test. */
type SkiaApi = typeof import('@shopify/react-native-skia').Skia;

export type ReplayWirePlate = readonly [x: number, y: number, k: number];
export interface ReplayWireLabelLayer {
  /** The LabelLayer transform: translate (a, b), scale sc, translate (−w/2, −h/2). */
  readonly a: number;
  readonly b: number;
  readonly sc: number;
  /** The layer's 8-bit alpha (q / 255), or null: no layer (opacity ≥ 0.999). */
  readonly layer: number | null;
  /** [paragraph id, left, top]. */
  readonly items: readonly (readonly [number, number, number])[];
  /** Knowledge Bloom clarification: [left, top, right, bottom, colour], each word label's soft veil, drawn first. */
  readonly veils: readonly (readonly [number, number, number, number, string])[];
  /** Knowledge Bloom: [x0, y0, x1, y1, colour], each label's leader (under-stroke, then core), drawn before the words. */
  readonly leaders: readonly (readonly [number, number, number, number, string])[];
}
export interface ReplayWireAdds {
  readonly rungs: readonly (readonly [number, PreparedRung])[];
  readonly paragraphs: readonly (readonly [number, SkParagraph])[];
}
export interface ReplayWireFrame {
  readonly width: number;
  readonly height: number;
  readonly deep: ReplayWirePlate;
  readonly gas: ReplayWirePlate;
  readonly veil: ReplayWirePlate;
  readonly matrix: readonly number[];
  readonly hair: number;
  /** [rung id, opacity], in draw order. */
  readonly rungs: readonly (readonly [number, number])[];
  readonly labels: readonly ReplayWireLabelLayer[];
  readonly unit: number;
  /** The prepared parts this frame is the first to use (null: none). */
  readonly adds: ReplayWireAdds | null;
}

/** The app's label layer paint: its alpha quantised to 8 bits (frame.tsx `layerPaint`), or none at 0.999 and above. */
export const replayLayerAlpha = (opacity: number): number | null => (opacity < 0.999 ? Math.round(opacity * 255) / 255 : null);

/** JS thread: plans → wire frames, naming each prepared part once (a part is sent with the first frame that uses it). */
export function createReplayWireEncoder(): { wire(plan: ReplayFramePlan): ReplayWireFrame } {
  const ids = new WeakMap<object, number>();
  let next = 0;
  return {
    wire(plan) {
      const rungs: [number, PreparedRung][] = [];
      const paragraphs: [number, SkParagraph][] = [];
      const idOf = <T extends object>(x: T, adds: [number, T][]): number => {
        let id = ids.get(x);
        if (id === undefined) { next += 1; id = next; ids.set(x, id); adds.push([id, x]); }
        return id;
      };
      const plate = (p: ReplayFramePlan['deep']): ReplayWirePlate => [p.x, p.y, p.k];
      const frame: Omit<ReplayWireFrame, 'adds'> = {
        width: plan.width, height: plan.height,
        deep: plate(plan.deep), gas: plate(plan.gas), veil: plate(plan.veil),
        matrix: [...plan.matrix], hair: plan.hair,
        rungs: plan.rungs.map((r) => [idOf(r.layer, rungs), r.opacity] as const),
        labels: plan.labels.map((l) => ({
          a: plan.width / 2 + l.tx, b: plan.height / 2 + l.ty, sc: l.sc, layer: replayLayerAlpha(l.opacity),
          items: l.labels.map((x) => [idOf(x.paragraph, paragraphs), x.left, x.top] as const),
          veils: l.veils.map((x) => [x.l, x.t, x.r, x.b, x.color] as const),
          leaders: l.leaders.map((x) => [x.x0, x.y0, x.x1, x.y1, x.color] as const),
        })),
        unit: plan.unit,
      };
      return { ...frame, adds: rungs.length === 0 && paragraphs.length === 0 ? null : { rungs, paragraphs } };
    },
  };
}

const GOLD = rgbOf(TINT.GOLD);
const CLEAR = 'rgba(5, 6, 15, 0)';

export interface ReplayExecutorStore {
  readonly images: ReplayFrameImages;
  readonly rungs: Map<number, PreparedRung>;
  readonly paragraphs: Map<number, SkParagraph>;
  readonly lens: Map<string, readonly { readonly paint: SkPaint; readonly rect: SkRect; readonly radial: boolean }[]>;
}

export function createReplayExecutorStore(images: ReplayFrameImages): ReplayExecutorStore {
  'worklet';
  return { images, rungs: new Map(), paragraphs: new Map(), lens: new Map() };
}

export function absorbReplayWireAdds(store: ReplayExecutorStore, adds: ReplayWireAdds | null): void {
  'worklet';
  if (adds === null) return;
  for (const [id, rung] of adds.rungs) store.rungs.set(id, rung);
  for (const [id, paragraph] of adds.paragraphs) store.paragraphs.set(id, paragraph);
}

/** parts.tsx `Lens`, prepared once per world size. */
function lensOf(Skia: SkiaApi, store: ReplayExecutorStore, width: number, height: number) {
  'worklet';
  const key = `${width}x${height}`;
  const known = store.lens.get(key);
  if (known !== undefined) return known;
  const rx = width * 0.78; const ry = height * 0.6; const cx = width * 0.5; const cy = height * 0.47;
  const c = (s: string) => Skia.Color(s);
  const draws: { paint: SkPaint; rect: SkRect; radial: boolean }[] = [];
  const add = (shader: SkShader, rect: SkRect, radial: boolean) => { const paint = Skia.Paint(); paint.setAntiAlias(true); paint.setShader(shader); draws.push({ paint, rect, radial }); };
  add(Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, 1, [c(CLEAR), c(CLEAR), c('rgba(5, 6, 15, 0.4)'), c('rgba(5, 6, 15, 0.86)')], [0, 0.4, 0.72, 1], TileMode.Clamp),
    Skia.XYWHRect(-cx / rx, -cy / ry, width / rx, height / ry), true);
  add(Skia.Shader.MakeLinearGradient({ x: 0, y: 0 }, { x: width * 0.15, y: 0 }, [c('rgba(5, 6, 15, 0.82)'), c(CLEAR)], null, TileMode.Clamp), Skia.XYWHRect(0, 0, width * 0.15, height), false);
  add(Skia.Shader.MakeLinearGradient({ x: width * 0.85, y: 0 }, { x: width, y: 0 }, [c(CLEAR), c('rgba(5, 6, 15, 0.82)')], null, TileMode.Clamp), Skia.XYWHRect(width * 0.85, 0, width * 0.15, height), false);
  add(Skia.Shader.MakeLinearGradient({ x: 0, y: 0 }, { x: 0, y: height * 0.17 }, [c('rgba(5, 6, 15, 0.66)'), c(CLEAR)], null, TileMode.Clamp), Skia.XYWHRect(0, 0, width, height * 0.17), false);
  add(Skia.Shader.MakeLinearGradient({ x: 0, y: height * 0.76 }, { x: 0, y: height }, [c(CLEAR), c('rgba(5, 6, 15, 0.62)')], null, TileMode.Clamp), Skia.XYWHRect(0, height * 0.76, width, height * 0.24), false);
  store.lens.set(key, draws);
  return draws;
}

function drawPlate(Skia: SkiaApi, canvas: SkCanvas, image: SkImage, p: ReplayWirePlate, additive: boolean, alpha: number): void {
  'worklet';
  const lm: SkMatrix = Skia.Matrix(); lm.translate(p[0], p[1]); lm.scale(p[2], p[2]);
  const shader = image.makeShaderOptions(TileMode.Repeat, TileMode.Repeat, PLATE_SAMPLING.filter, PLATE_SAMPLING.mipmap, lm);
  const paint = Skia.Paint(); paint.setAntiAlias(true);
  paint.setShader(shader); paint.setBlendMode(additive ? BlendMode.Plus : BlendMode.SrcOver); paint.setAlphaf(alpha);
  canvas.drawPaint(paint);
  paint.dispose(); shader.dispose(); lm.dispose();
}

function drawRung(Skia: SkiaApi, canvas: SkCanvas, atlas: SkImage, layer: PreparedRung, opacity: number, hair: number): void {
  'worklet';
  const full = layer.full;
  if (full.transforms.length > 0) {
    const paint = Skia.Paint(); paint.setAntiAlias(true); paint.setBlendMode(BlendMode.Plus); paint.setAlphaf(opacity);
    canvas.drawAtlas(atlas, full.sprites, full.transforms, paint, BlendMode.Modulate, full.colors, ATLAS_SAMPLING);
    paint.dispose();
  }
  const stroke = (color: string, alpha: number, width: number, round: boolean): SkPaint => {
    const paint = Skia.Paint(); paint.setAntiAlias(true); paint.setStyle(PaintStyle.Stroke);
    if (round) { paint.setStrokeCap(StrokeCap.Round); paint.setStrokeJoin(StrokeJoin.Round); }
    paint.setStrokeWidth(width); paint.setColor(Skia.Color(color)); paint.setBlendMode(BlendMode.Plus);
    paint.setAlphaf(paint.getAlphaf() * Math.max(0, Math.min(1, opacity * alpha)));
    return paint;
  };
  for (const set of layer.lines) { const paint = stroke(set.color, set.alpha, set.width, true); canvas.drawPath(set.path, paint); paint.dispose(); }
  const h = layer.horizon;
  if (h !== null) {
    const ring = stroke(GOLD, 0.5, hair, false); canvas.drawPath(h.ring, ring); ring.dispose();
    const outer = stroke(GOLD, 0.2, hair, false); canvas.drawPath(h.outer, outer); outer.dispose();
    const ticks = stroke(GOLD, 0.42, hair, false); canvas.drawPath(h.ticks, ticks); ticks.dispose();
  }
}

/** One wire frame, in points, onto `canvas` at `scale` pixels per point (the video: 2). */
export function drawReplayWireFrame(Skia: SkiaApi, canvas: SkCanvas, store: ReplayExecutorStore, frame: ReplayWireFrame, scale: number): void {
  'worklet';
  absorbReplayWireAdds(store, frame.adds);
  const { images } = store;
  const d = REPLAY_PLATE_DRAWS;
  canvas.clear(Float32Array.of(0, 0, 0, 0));
  canvas.save();
  canvas.scale(scale, scale);
  drawPlate(Skia, canvas, images.deep, frame.deep, d.deep.additive, d.deep.alpha);
  drawPlate(Skia, canvas, images.gas, frame.gas, d.gas.additive, d.gas.alpha);
  canvas.save();
  const camera = Skia.Matrix(frame.matrix as number[]);
  canvas.concat(camera);
  for (const [id, opacity] of frame.rungs) {
    const layer = store.rungs.get(id);
    if (layer === undefined) throw new Error('a rung was never sent');
    if (opacity > 0) drawRung(Skia, canvas, images.atlas, layer, Math.min(1, opacity), frame.hair);
  }
  canvas.restore();
  camera.dispose();
  drawPlate(Skia, canvas, images.veil, frame.veil, d.veil.additive, d.veil.alpha);
  const rx = frame.width * 0.78; const ry = frame.height * 0.6; const cx = frame.width * 0.5; const cy = frame.height * 0.47;
  for (const l of lensOf(Skia, store, frame.width, frame.height)) {
    if (l.radial) {
      const m = Skia.Matrix(); m.translate(cx, cy); m.scale(rx, ry);
      canvas.save(); canvas.concat(m); canvas.drawRect(l.rect, l.paint); canvas.restore(); m.dispose();
    } else canvas.drawRect(l.rect, l.paint);
  }
  for (const layer of frame.labels) {
    const m = Skia.Matrix(); m.translate(layer.a, 0); m.translate(0, layer.b); m.scale(layer.sc, layer.sc); m.translate(-frame.width / 2, 0); m.translate(0, -frame.height / 2);
    if (layer.layer === null) canvas.save();
    else { const paint = Skia.Paint(); paint.setAlphaf(layer.layer); canvas.saveLayer(paint); paint.dispose(); }
    canvas.concat(m);
    const u = REPLAY_UNDERLAY;
    for (const [l, t, r, b, color] of layer.veils) {
      // The R1 soft haze: a rounded rect under a normal blur that follows the layer's scale (the element tree's BlurMask).
      const paint = Skia.Paint(); paint.setColor(Skia.Color(color)); paint.setAntiAlias(true);
      paint.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, u.veilSigma, true));
      canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(l, t, r - l, b - t), u.veilRadius, u.veilRadius), paint); paint.dispose();
    }
    for (const [x0, y0, x1, y1, color] of layer.leaders) {
      const under = Skia.Paint(); under.setColor(Skia.Color(u.under)); under.setStrokeWidth(u.underWidth); under.setStrokeCap(StrokeCap.Round); under.setAntiAlias(true);
      canvas.drawLine(x0, y0, x1, y1, under); under.dispose();
      const core = Skia.Paint(); core.setColor(Skia.Color(color)); core.setAlphaf(REPLAY_LEADER_ALPHA); core.setStrokeWidth(u.coreWidth); core.setStrokeCap(StrokeCap.Round); core.setAntiAlias(true);
      canvas.drawLine(x0, y0, x1, y1, core); core.dispose();
    }
    for (const [id, left, top] of layer.items) {
      const paragraph = store.paragraphs.get(id);
      if (paragraph === undefined) throw new Error('a paragraph was never sent');
      if (frame.unit === 1) paragraph.paint(canvas, left, top);
      else {
        const u = Skia.Matrix(); u.translate(left, 0); u.translate(0, top); u.scale(1 / frame.unit, 1 / frame.unit);
        canvas.save(); canvas.concat(u); paragraph.paint(canvas, 0, 0); canvas.restore(); u.dispose();
      }
    }
    canvas.restore();
    m.dispose();
  }
  canvas.restore();
}
