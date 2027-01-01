// COSMOS (experimental, isolated) — a Stage prepared for Skia, once.
//
// Everything a frame needs is built here ONCE per stage and only transformed afterwards: per rung, the atlas instances
// (source rect, RSXform and tint colour per sprite) and one SkPath per hairline set; for Shared, the horizon's paths.
// Nothing here runs per frame, and nothing here is cached at module level: the caller owns what `prepareStage` returns
// and gives it back to `disposePrepared`.
//
// THE ATLAS. `light-atlas.png` is WHITE with the light's intensity in alpha. A sprite is drawn as
//   texel (white, premultiplied by its alpha)  MODULATE  instance colour (tint, instance alpha)
// which is the tint at (texture alpha × instance alpha), and the whole atlas is then composited with PLUS (additive).
// MODULATE is symmetric, so the result does not depend on which of the two Skia treats as source.
//
// The browser gate whitens the hot centre of CORE and SPARK in its per-tint bake. The device has one white atlas, so a
// second, smaller WHITE instance is laid over each CORE and SPARK instead (45 % of its size, alpha 0.9).
//
// LIVE-KNOWLEDGE-MOTION-01: a mark the stage tracked (`StageLayer.spans`) and the host names as a MOVER is prepared on
// its own — its instances in an atlas of their own, its polylines in paths of their own — and left out of the rung's
// shared ones, so the host can resolve it alone. Every light and line is still prepared exactly once: drawn together
// at rest (additive blending), the rung looks exactly as it does without the split.

import { FilterMode, MipmapMode, Skia, type SkColor, type SkImage, type SkPath, type SkPathBuilder, type SkPicture, type SkRSXform, type SkRect } from '@shopify/react-native-skia';

import { ATLAS_RECTS } from '../assets/atlas';
import { TINTS } from '../core/atmosphere';
import { hazeOf, type Haze } from './haze';
import { strandMesh, strandPictures, type StrandMesh } from './strands';
import { SPRITE, SPRITE_STRIDE, TINT, layerDigest, rungScale, type Stage, type StageLayer, type StageSpan } from '../core/stage';

export interface PreparedAtlas { readonly sprites: SkRect[]; readonly transforms: SkRSXform[]; readonly colors: SkColor[] }
export interface PreparedLines { readonly key: string; readonly path: SkPath; readonly color: string; readonly alpha: number; /** World units: points at the rung / 8^rung. */ readonly width: number }
export interface PreparedHorizon { readonly ring: SkPath; readonly outer: SkPath; readonly ticks: SkPath }
/** LIVE-KNOWLEDGE-MOTION-01: a mark to prepare on its own, newest first; `below` limits it to the rungs shallower than it. */
export interface StageMover { readonly key: string; readonly id: string; readonly below?: number }
/** One mover as one rung draws it: its own instances and polylines, its centre and (a Reading) its host's. */
export interface PreparedMover {
  readonly key: string;
  readonly id: string;
  /** Every instance the mark owns at this rung (FULL), and all but its nebula bodies (NO_BODIES). */
  readonly full: PreparedAtlas;
  readonly lights: PreparedAtlas;
  readonly lines: readonly PreparedLines[];
  readonly x: number; readonly y: number;
  readonly host: StageSpan['host'];
}
export interface PreparedRung {
  readonly rung: number;
  /** Every instance of the rung: ONE atlas draw (the default, FULL). */
  readonly full: PreparedAtlas;
  /** Everything but the nebula bodies (the three FIBRE plates and PUFF): what the NO_BODIES measurement mode draws. */
  readonly lights: PreparedAtlas;
  readonly lines: readonly PreparedLines[];
  /** Shared only: the membership horizon as this rung draws it (its tick lengths are points AT this rung). */
  readonly horizon: PreparedHorizon | null;
  /** LIVE-KNOWLEDGE-MOTION-01: the marks prepared on their own at this rung (none unless the host names movers). */
  readonly movers: readonly PreparedMover[];
  readonly instanceCount: number;
  /** What this rung was prepared from: the same key prepares the same rung. */
  readonly key: string;
  /** Every Skia object this rung's preparation made, for `disposeRung`. */
  readonly owned: readonly { dispose?: () => void }[];
  /** R3 WP2: a rung drawn as parts (`StageLayer.tiles`): each prepared, kept and released on its own; the rest here is empty. */
  readonly parts?: readonly PreparedRung[];
  /** R3 WP2: the relation lines of a rung drawn as parts, as one mesh, by step of light (`./strands.ts`). */
  readonly strands?: readonly SkPicture[];
  /** R3 WP2: a part that is a group of relation lines: its mesh. */
  readonly mesh?: StrandMesh;
  /** R3 WP2: a crowded region's diffuse light as one image (`./haze.ts`); its discs are then in neither atlas draw. */
  readonly haze?: Haze;
}
export interface PreparedStage {
  readonly digest: string;
  readonly rungs: readonly PreparedRung[];
  readonly instanceCount: number;
}

/** From how many discs on a region's light is one image (fewer cost less drawn). */
const HAZE_FROM = 24;
const WHITE_HOT = { size: 0.45, alpha: 0.9 } as const;
const isBody = (sprite: number): boolean => sprite === SPRITE.PUFF || sprite === SPRITE.FIBRE_A || sprite === SPRITE.FIBRE_B || sprite === SPRITE.FIBRE_C;

export const rgbOf = (tint: number): string => { const c = TINTS[tint] ?? TINTS[TINT.PALE]; return `rgb(${c[0]}, ${c[1]}, ${c[2]})`; };
/** The label colour of a tinted entity: its tint lightened by 42 % toward white (the gate's `cssLight`). */
export const lightRgbOf = (tint: number): string => { const c = TINTS[tint] ?? TINTS[TINT.PALE]; return `rgb(${c.map((v) => Math.round(v + (255 - v) * 0.42)).join(', ')})`; };

/** An SkColor ([r, g, b, a] in 0–1, unpremultiplied) without a native call. */
const colorOf = (rgb: readonly [number, number, number] | null, alpha: number): SkColor =>
  Float32Array.of(rgb === null ? 1 : rgb[0] / 255, rgb === null ? 1 : rgb[1] / 255, rgb === null ? 1 : rgb[2] / 255, Math.min(1, Math.max(0, alpha)));

/** The Shared horizon's screen-space measures (the gate's): a second ring 7 pt out, 180 ticks of three lengths. */
const HORIZON = { outer: 7, ticks: 180, long: 14, mid: 10, short: 7.5, segments: 720 } as const;

/** Build a path through the (non-deprecated) builder, and give the builder back. */
function pathOf(draw: (builder: SkPathBuilder) => void): SkPath {
  const builder = Skia.PathBuilder.Make();
  draw(builder);
  const path = builder.build();
  builder.dispose?.();
  return path;
}

function circle(cx: number, cy: number, r: number): SkPath {
  // A fine polygon, not a conic: at NEAR the horizon is tens of thousands of points across, and a polyline's cost is flat.
  return pathOf((b) => {
    for (let i = 0; i < HORIZON.segments; i += 1) {
      const a = (i / HORIZON.segments) * Math.PI * 2;
      if (i === 0) b.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); else b.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    b.close();
  });
}

function horizonAt(horizon: NonNullable<Stage['horizon']>, rung: number): PreparedHorizon {
  const k = 1 / rungScale(rung);
  const ticks = pathOf((b) => {
    for (let i = 0; i < HORIZON.ticks; i += 1) {
      const a = (i / HORIZON.ticks) * Math.PI * 2;
      const r1 = horizon.r + (i % 15 === 0 ? HORIZON.long : i % 5 === 0 ? HORIZON.mid : HORIZON.short) * k;
      b.moveTo(horizon.cx + Math.cos(a) * horizon.r, horizon.cy + Math.sin(a) * horizon.r);
      b.lineTo(horizon.cx + Math.cos(a) * r1, horizon.cy + Math.sin(a) * r1);
    }
  });
  return { ring: circle(horizon.cx, horizon.cy, horizon.r), outer: circle(horizon.cx, horizon.cy, horizon.r + HORIZON.outer * k), ticks };
}

const joined = (bodies: PreparedAtlas, lights: PreparedAtlas): PreparedAtlas => ({
  sprites: [...bodies.sprites, ...lights.sprites], transforms: [...bodies.transforms, ...lights.transforms], colors: [...bodies.colors, ...lights.colors],
});

/**
 * Prepares every rung, or (R3 WP1) only those that differ from `previous`'s: a rung with the same drawing (its layer's
 * digest), the same horizon and the same movers is carried over as it is, natives included.
 */
export function prepareStage(stage: Stage, movers: readonly StageMover[] = [], previous: PreparedStage | null = null, atlas: SkImage | null = null): PreparedStage {
  const horizonKey = stage.horizon === null ? '' : `${stage.horizon.cx},${stage.horizon.cy},${stage.horizon.r}`;
  const held = new Map((previous?.rungs ?? []).flatMap((rung) => [rung, ...(rung.parts ?? [])]).map((rung) => [rung.key, rung] as const));
  const one = (layer: StageLayer, region = false): PreparedRung => {
    const hazy = region && layer.rung === 0 && atlas !== null;
    // The movers this layer can draw on their own; a mover it does not hold changes nothing of it (R3 WP2).
    const spans = new Map((layer.spans ?? []).map((span) => [span.id, span] as const));
    const here = movers.filter((m) => spans.has(m.id) && (m.below === undefined || layer.rung < m.below));
    const key = `${layer.rung}#${layerDigest(layer)}#${horizonKey}#${here.map((m) => `${m.key}:${m.id}`).join('|')}${hazy ? '#haze' : ''}`;
    const same = held.get(key);
    if (same !== undefined) return same;
    const owned: { dispose?: () => void }[] = [];
    const keep = <T extends { dispose?: () => void }>(made: T): T => { owned.push(made); return made; };
    // One source rect per sprite id, shared by every instance of it.
    const rects = ATLAS_RECTS.map((r) => keep(Skia.XYWHRect(r[0], r[1], r[2], r[3])));
    let instanceCount = 0;
    const bodies: PreparedAtlas = { sprites: [], transforms: [], colors: [] };
    const lights: PreparedAtlas = { sprites: [], transforms: [], colors: [] };
    const discs: number[] = [];
    const put = (into: PreparedAtlas, sprite: number, x: number, y: number, diameter: number, rotation: number, color: SkColor) => {
      const rect = ATLAS_RECTS[sprite];
      // RSXform: p' = [scos -ssin; ssin scos]·p + t, with p in the sprite's own pixels from its top-left corner. The
      // sprite's centre must land on (x, y), at `diameter` across.
      const scale = diameter / rect[2];
      const scos = Math.cos(rotation) * scale;
      const ssin = Math.sin(rotation) * scale;
      const hw = rect[2] / 2; const hh = rect[3] / 2;
      into.sprites.push(rects[sprite]);
      into.transforms.push(keep(Skia.RSXform(scos, ssin, x - scos * hw + ssin * hh, y - ssin * hw - scos * hh)));
      into.colors.push(color);
      instanceCount += 1;
    };

    // LIVE-KNOWLEDGE-MOTION-01: the movers this rung draws on their own (newest first; one per mark; a host-only mover
    // stops at its `below`), with the instances and polylines their spans own.
    const chosen: { readonly mover: StageMover; readonly span: StageSpan; readonly bodies: PreparedAtlas; readonly lights: PreparedAtlas }[] = [];
    for (const mover of here) {
      const span = spans.get(mover.id);
      if (span === undefined || chosen.some((c) => c.mover.id === mover.id)) continue;
      chosen.push({ mover, span, bodies: { sprites: [], transforms: [], colors: [] }, lights: { sprites: [], transforms: [], colors: [] } });
    }
    const sp = layer.sprites;
    const ownerOf = new Int32Array(Math.floor(sp.length / SPRITE_STRIDE)).fill(-1);
    chosen.forEach((c, m) => { for (let i = c.span.sprites[0]; i < c.span.sprites[1]; i += 1) ownerOf[i] = m; });

    for (let i = 0; i + SPRITE_STRIDE <= sp.length; i += SPRITE_STRIDE) {
      const x = sp[i]; const y = sp[i + 1]; const d = sp[i + 2]; const sprite = sp[i + 3]; const tint = sp[i + 4]; const alpha = sp[i + 5]; const rotation = sp[i + 6];
      if (ATLAS_RECTS[sprite] === undefined || !(d > 0)) continue;
      const m = ownerOf[i / SPRITE_STRIDE];
      const group = m >= 0 ? chosen[m] : { bodies, lights };
      if (m < 0 && isBody(sprite)) discs.push(x, y, d);
      put(isBody(sprite) ? group.bodies : group.lights, sprite, x, y, d, rotation, colorOf(TINTS[tint] ?? TINTS[TINT.PALE], alpha));
      if (sprite === SPRITE.CORE || sprite === SPRITE.SPARK) put(group.lights, sprite, x, y, d * WHITE_HOT.size, rotation, colorOf(null, alpha * WHITE_HOT.alpha));
    }

    const polylines = (b: SkPathBuilder, data: readonly number[], from: number, to: number, skip: (at: number) => boolean) => {
      for (let i = from; i < to;) {
        const n = data[i];
        if (!(n >= 1)) break;
        if (!skip(i)) {
          b.moveTo(data[i + 1], data[i + 2]);
          for (let j = 1; j < n; j += 1) b.lineTo(data[i + 1 + j * 2], data[i + 2 + j * 2]);
        }
        i += 1 + n * 2;
      }
    };
    const moverLines: PreparedLines[][] = chosen.map(() => []);
    const cutsOf = new Map<number, readonly { readonly from: number; readonly to: number }[]>();
    const lines = layer.lines.flatMap((set, index): PreparedLines[] => {
      const data = set.data;
      const width = set.width / rungScale(layer.rung);
      const cuts = chosen.flatMap((c, m) => c.span.lines.filter((l) => l.tint === set.tint && l.alpha === set.alpha && l.width === set.width).map((l) => ({ m, from: l.from, to: l.to })));
      for (const cut of cuts) {
        const path = keep(pathOf((b) => polylines(b, data, cut.from, cut.to, () => false)));
        moverLines[cut.m].push({ key: `${layer.rung}:${index}:m${cut.m}:${set.tint}:${set.alpha}:${set.width}`, path, color: rgbOf(set.tint), alpha: set.alpha, width });
      }
      if (layer.strands === true) { cutsOf.set(index, cuts); return []; }
      const path = keep(pathOf((b) => polylines(b, data, 0, data.length, (at) => cuts.some((cut) => at >= cut.from && at < cut.to))));
      return [{ key: `${layer.rung}:${index}:${set.tint}:${set.alpha}:${set.width}`, path, color: rgbOf(set.tint), alpha: set.alpha, width }];
    });
    const mesh = layer.strands === true
      ? strandMesh(layer.lines, rungScale(layer.rung), (set, at) => cutsOf.get(set)?.some((cut) => at >= cut.from && at < cut.to) === true, keep) : null;
    const haze = hazy && discs.length / 3 >= HAZE_FROM ? hazeOf(bodies, discs, atlas) : null;
    if (haze !== null) keep(haze.image);
    let horizon: PreparedHorizon | null = null;
    if (stage.horizon !== null) {
      horizon = horizonAt(stage.horizon, layer.rung);
      keep(horizon.ring); keep(horizon.outer); keep(horizon.ticks);
    }
    return {
      rung: layer.rung, key, owned, instanceCount,
      // Bodies first, lights after: with an additive blend the order changes nothing, and the split costs no second
      // set of native objects (the arrays share the same rects and transforms).
      full: haze === null ? joined(bodies, lights) : lights, ...(haze === null ? {} : { haze }),
      lights, lines, horizon, ...(mesh === null ? {} : { mesh }),
      movers: chosen.map((c, m) => ({ key: c.mover.key, id: c.mover.id, full: joined(c.bodies, c.lights), lights: c.lights, lines: moverLines[m], x: c.span.x, y: c.span.y, host: c.span.host })),
    };
  };
  const rungs = stage.layers.map((layer): PreparedRung => {
    if (layer.tiles === undefined) return one(layer);
    const parts = layer.tiles.map((tile) => one(tile, true));
    const key = `[${parts.map((part) => part.key).join(',')}]`;
    const same = held.get(key);
    if (same !== undefined) return same;
    const groups = parts.flatMap((part) => (part.mesh === undefined ? [] : [part.mesh]));
    // The same groups as before keep their pictures, whatever else of the rung changed.
    const before = previous?.rungs.find((rung) => rung.rung === layer.rung && rung.strands !== undefined);
    const meshes = before?.parts?.flatMap((part) => (part.mesh === undefined ? [] : [part.mesh])) ?? [];
    const strands = groups.length === 0 ? undefined : meshes.length === groups.length && meshes.every((mesh, i) => mesh === groups[i]) ? before!.strands : strandPictures(groups);
    const none: PreparedAtlas = { sprites: [], transforms: [], colors: [] };
    return { rung: layer.rung, key, owned: [], instanceCount: parts.reduce((sum, part) => sum + part.instanceCount, 0), full: none, lights: none, lines: [], horizon: null, movers: parts.flatMap((part) => part.movers), parts, ...(strands === undefined ? {} : { strands }) };
  });
  return { digest: stage.digest, rungs, instanceCount: rungs.reduce((sum, rung) => sum + rung.instanceCount, 0) };
}

/** The rungs that own natives: a rung drawn as parts owns none itself. */
export const ownedRungsOf = (rungs: readonly PreparedRung[]): readonly PreparedRung[] => rungs.flatMap((rung) => rung.parts ?? [rung]);

export function disposePrepared(prepared: PreparedStage): void {
  for (const rung of ownedRungsOf(prepared.rungs)) disposeRung(rung);
}
export function disposeRung(rung: PreparedRung): void {
  for (const made of rung.owned) { try { made.dispose?.(); } catch { /* already released with its runtime */ } }
}

export const ATLAS_SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.Linear } as const;
// The plates are only ever magnified on a phone (a 1024-pixel tile spans about 900 points or more), so they need no
// mip levels; the atlas is minified (a 128-pixel core is drawn a few points wide) and is sampled through its mips.
export const PLATE_SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.None } as const;
