// COSMOS (experimental, isolated) — the renderer-independent stage.
//
// Authorised entities in, a compact deterministic STAGE out: per semantic rung, a list of sprite instances (prepared
// light assets placed, sized and tinted), a few batched hairlines, labels and hit targets. Nothing here imports React,
// React Native, Skia or a DOM. A host draws a rung with one atlas draw and a handful of strokes, whatever the count.
//
// SPACE: "FAR points" (canonical world units / 8192) from a scene origin; camera scale is 8^rung. Positions are the
// server's. This file never moves an entity and never draws a relation the authority did not state.
//
// TRUTH RULES carried by construction:
//  - Light is only ever emitted by a real entity. A luminous cloud at FAR is the sum of the real entries under it.
//  - Lines exist for exactly three facts: a Thread hosting a Reading, an explicit served relation of the focused
//    Experience, and the instrument rings of the ONE focused entity. Nearness never draws a line.
//  - AMENDED (MAP-RECOVERY-01 FIX-2, the Product Owner's D1, 2026-12-02): in the Personal world, a served ESTABLISHED
//    relation of two of the person's topics (0211: ANDEEL's latest understanding of the pair at that position, never a
//    withdrawn one) is drawn with the same strand, wherever both topics are drawn - with or without a focus. Nothing else
//    of the Personal world draws a line between topics.
//  - Motes around a focused entity are counted from a served detail (sources, content items); absent until served.
//  - AMENDED (INTEL-LIVE-01 CP2, D-5 = CP0 v1.1 §3.7): an attention mark is not an entity: it emits no body and no line, is
//    drawn only in the warm role tint or as a glow of a real body, and vanishes when withdrawn, settled or at call end.
//  - AMENDED (LIVE-KNOWLEDGE-MOTION-01): a stage asked to `track` marks records where each one's own drawing lands in its
//    layer (`spans`), so a host can resolve that mark alone. It draws nothing more and nothing less, and moves nothing.

import { faithfulText, type SceneWords, type WordsLanguage } from './reading-words';

export type WorldKind = 'PERSONAL' | 'SHARED' | 'PUBLIC';
export type Dye = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type MarkKind = 'THREAD' | 'READING' | 'PLACE' | 'EXPERIENCE';

export interface Entity {
  readonly id: string; readonly kind: MarkKind;
  readonly x: number; readonly y: number;
  readonly dye: Dye;
  readonly label: string | null;
  readonly hostId?: string; readonly ordinal?: number; readonly solid?: boolean;
  readonly fromRung: number;
  readonly region?: string;
}
export interface Tie { readonly a: string; readonly b: string }
export interface SceneInput {
  readonly world: WorldKind; readonly rungs: number;
  readonly entities: readonly Entity[]; readonly ties?: readonly Tie[];
  readonly focusId: string | null;
  readonly receded?: ReadonlySet<string>;
  readonly fringe?: number;
  /** A served count for the focused entity (its sources or content items); undefined until the authority serves it. */
  readonly focusMotes?: number;
  readonly rtl: boolean;
  /**
   * INTEL-LIVE-01 CP2: the running call's provisional attention (undefined: the stage is byte-identical to before). At most
   * ATTENTION_MARKS_PER_RUNG are drawn per rung (the newest): a drawing bound, never a loss of what the call holds.
   */
  readonly attention?: readonly AttentionMark[];
  /**
   * QRE-02 correction round 01 (PO decision 2026-12-09): from rung `fromRung` down, the embers (the marks that name no
   * body) are laid in their own field about this point (`attentionFieldOf`: a place of the VIEW, beneath its centre) instead
   * of about the centre of every body, which a close view does not show. The field belongs to no body: it is not an orbit
   * of the topic the view rests on. Presentation only, as an ember's place always was. Undefined: the rung's centre at
   * every rung (the stage is byte-identical to before).
   */
  readonly attentionAbout?: { readonly x: number; readonly y: number; readonly fromRung: number };
  /**
   * LIVE-KNOWLEDGE-MOTION-01: the marks (entity ids, or `TIE:${a}|${b}` for a relation strand) whose own drawing a host
   * must be able to move alone, recorded as `spans` on each layer. Undefined: no span is recorded and the stage is
   * byte-identical to before. It changes nothing that is drawn.
   */
  readonly track?: ReadonlySet<string>;
  /**
   * SEMANTIC-ZOOM-RICHNESS-01 CP-1: the words the authority disclosed beside the Personal marks (statements, evidence, the
   * person's grounding words), drawn from `fromRung` on. Undefined: the stage is byte-identical to before.
   */
  readonly words?: StageWords;
}

/** SEMANTIC-ZOOM-RICHNESS-01 CP-1: a scene's words, the rung a statement first speaks at, and the rung evidence speaks at. */
export interface StageWords {
  readonly words: SceneWords;
  readonly language: WordsLanguage;
  /** The Analytical Object rung: Readings speak from here on. */
  readonly fromRung: number;
  /**
   * The Session rung (directive 2026-12-04, §10; R1 §3.1): each Reading mark blooms into the person's own words that
   * grounded it and, beneath them, the Formal Question ANDEEL asked about it here. No statement is said at this rung.
   */
  readonly sessionRung: number;
  /** The Source Provenance rung: the selected Reading's evidence is drawn here, and the rest of the world recedes. */
  readonly evidenceRung: number;
  /** Reading pairs the authority related at this position (`READING:` ids), drawn as faint filaments. */
  readonly relations: readonly Tie[];
}
/** The longest an unselected statement may be drawn (two lines); a longer one is cut faithfully or not labelled. */
export const STATEMENT_MAX_CHARS = 68;

/**
 * LIVE-KNOWLEDGE-MOTION-01: where ONE tracked mark's own drawing sits in its layer. `sprites` is the instance range
 * [from, to); `lines` the [from, to) offsets of its polylines inside each hairline set (by that set's tint, alpha and
 * width). `x`, `y` is the mark's centre at this rung; a Reading also names its host's centre and the bow of its tether,
 * the line it may resolve along. Presentation only: it carries no meaning.
 */
export interface StageSpan {
  readonly id: string;
  readonly sprites: readonly [number, number];
  readonly lines: readonly { readonly tint: number; readonly alpha: number; readonly width: number; readonly from: number; readonly to: number }[];
  readonly x: number; readonly y: number;
  readonly host: { readonly x: number; readonly y: number; readonly bow: number } | null;
}

/** The id of a relation strand's span. */
export const tieSpanId = (a: string, b: string): string => `TIE:${a}|${b}`;

/**
 * A subject of the call's provisional attention. `entityId` names a real body (a Thread, or a Reading of it) when the
 * subject is one the person already has; drawn on a rung where that body is, it is a glow of it, else an ember.
 */
export interface AttentionMark {
  readonly subjectKey: string;
  readonly label: string;
  readonly entityId: string | null;
  readonly confidence: 'HIGH' | 'MEDIUM' | 'LOW';
}
export const ATTENTION_MARKS_PER_RUNG = 12;

/** Prepared light assets a host bakes once. FIBRE_A–C are three fibrous nebula bodies, tinted and turned per use. */
export const SPRITE = { PUFF: 0, HALO: 1, CORE: 2, SPARK: 3, MOTE: 4, FIBRE_A: 5, FIBRE_B: 6, FIBRE_C: 7 } as const;
/** Tints a host resolves from its palette. 0–7 are the eight dyes; the rest are roles. */
export const TINT = { WARM: 8, PALE: 9, GOLD: 10 } as const;

/** One sprite instance: x, y (FAR points), diameter (layer units), sprite id, tint id, alpha, rotation. 7 per instance. */
export type Sprites = number[];
export const SPRITE_STRIDE = 7;
export interface Hairlines { readonly tint: number; readonly alpha: number; /** Width in points at the layer's rung. */ readonly width: number; /** [n, x0, y0, …] polylines. */ readonly data: number[] }
/** `tint` -1 is the bright title colour; `major` is a hub's large title. */
export interface StageLabel {
  readonly id: string; readonly text: string; readonly x: number; readonly y: number; readonly emphasis: boolean; readonly major: boolean; readonly tint: number;
  /**
   * SEMANTIC-ZOOM-RICHNESS-01 CP-1 (absent: one line, as before): `lines` the most lines a word label may wrap to (0: as
   * many as it needs); `whole`, the selected statement - never shortened, clipped or shrunk, and never left out; `words`
   * marks a label of words (a statement, evidence, the person's words), drawn in the darker aura; `quote`, the person's
   * own words, in the quote colour; `above`, the label's box ends at `y` instead of starting there.
   */
  readonly lines?: number; readonly whole?: boolean; readonly words?: boolean; readonly quote?: boolean; readonly above?: boolean;
  /**
   * Knowledge Bloom (directive 2026-12-04): `after`, the id of the label this one is drawn directly beneath, in the same
   * block (a SESSION question under the person's words); `rank`, a presentation priority among labels of equal weight
   * (lower first; R1 §3.1: a Reading with a question first). Neither is a judgement of importance.
   */
  readonly after?: string; readonly rank?: number;
  /** Knowledge Bloom: the world point of the mark a label speaks for (a word label's mark; a Personal name's own mark), for its leader. */
  readonly ax?: number; readonly ay?: number;
}
export interface StageHit { readonly id: string; readonly x: number; readonly y: number; readonly r: number }
export interface StageLayer {
  readonly rung: number; readonly sprites: Sprites; readonly lines: readonly Hairlines[]; readonly labels: readonly StageLabel[]; readonly hits: readonly StageHit[];
  /** LIVE-KNOWLEDGE-MOTION-01: the tracked marks' spans (`SceneInput.track`); absent when nothing is tracked. */
  readonly spans?: readonly StageSpan[];
  /**
   * R3 WP2 (AM-01 / AM-02): a live world too large to be drawn whole is drawn as the parts of it near the camera
   * (`./tiles.ts`): each a layer of its own, together exactly what the whole layer would draw there. `sprites` and `lines`
   * are then empty, `labels` the parts' own, and `hits` still every mark of the world. Absent: the layer is whole, as it
   * always is in the Replay and its video.
   */
  readonly tiles?: readonly StageLayer[];
  /** R3 WP2: this part is the relation lines of a rung drawn as parts; the canvas draws them as one mesh. */
  readonly strands?: true;
}
export interface Stage {
  readonly world: WorldKind; readonly layers: readonly StageLayer[];
  readonly bounds: { minX: number; minY: number; maxX: number; maxY: number } | null;
  /** Shared only: the membership horizon, a circle that encloses every served place. Nothing is drawn outside it. */
  readonly horizon: { cx: number; cy: number; r: number } | null;
  readonly fringe: number; readonly digest: string;
}

/** A stable dye from an identity, for worlds where an entity carries no category. It means "this one", nothing else. */
export function dyeOfId(id: string): Dye { let h = 2166136261; for (let i = 0; i < id.length; i += 1) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 8) as Dye; }
const turnOf = (id: string): number => { let h = 7; for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 2654435761); return ((h >>> 0) / 4294967296) * Math.PI * 2; };

export const rungScale = (rung: number): number => Math.pow(8, rung);

/** Where a hosted mark sits about its host, in points at the layer's rung. Presentation only; it carries no meaning. */
export function orbitOf(ordinal: number, turn = 0): { radius: number; angle: number } {
  // Golden-angle placement with a varied reach: an organic constellation, never spokes or rings that could read as rank.
  return { radius: 62 + ((ordinal * 37) % 5) * 13 + Math.floor(ordinal / 6) * 26, angle: turn + ordinal * 2.399963 };
}

/**
 * QRE-02 correction round 01 (PO decision 2026-12-09) - the independent field of the unassociated attention marks in a
 * CLOSE view, one rule for Live, Replay and the exported video. At WORLD the embers stay about the centre of every topic
 * (all of them are on the glass there). From THREAD's scale down that centre is off the glass, and an orbit of the viewed
 * topic would read as that topic's own knowledge; so the embers are laid in a low, wide band `below` points beneath the
 * view's centre - outside a topic's own orbit of Readings (62..114 pt) - which follows the view, never a body. A mark with
 * an established topic stays a glow of that topic, as before. The camera is never moved for a mark.
 */
export const ATTENTION_FIELD = { fromRung: 1, below: 178, wide: 1.2, tall: 0.42 } as const;
export interface AttentionField { readonly id: string; readonly x: number; readonly y: number; readonly fromRung: number }
/** The field of a view resting at `camera`; null at WORLD's scale (the embers keep the rung's centre). */
export function attentionFieldOf(camera: { readonly cx: number; readonly cy: number; readonly scale: number }): AttentionField | null {
  if (!(camera.scale > 0) || Math.round(Math.log(camera.scale) / Math.log(8)) < ATTENTION_FIELD.fromRung) return null;
  const x = camera.cx; const y = camera.cy + ATTENTION_FIELD.below / camera.scale;
  // Sixteenths of a glass point: a resting view names one field, and a float's last bits never make a second one.
  const q = (v: number): number => Math.round(v * camera.scale * 16);
  return { id: `${q(x)},${q(y)},${Math.round(Math.log(camera.scale) * 64)}`, x, y, fromRung: ATTENTION_FIELD.fromRung };
}

/** A Thread's nebula at a rung, in points at rest: the size `buildLayer` draws it at. */
const threadNebula = (rung: number): number => (rung === 0 ? 300 : 420);
/** A nebula's second plate, as a share of its first. */
const NEBULA_SECOND = 0.8;
/** A lit Reading's fibre, in points at rest: the size `buildLayer` draws it at. */
const READING_FIBRE = 96;

/**
 * MAP-RECOVERY-01 (M1): how far a body's own drawn light reaches from its core at a rung, in points at rest — a Thread's
 * inner gas (its nebula's PUFF plate, `size * 0.55`), a lit Reading's fibre. It is what a pinch toward a body may land on;
 * a tap keeps the body's hit, and nothing here changes what is drawn.
 */
export function lightReachOf(kind: MarkKind, rung: number): number {
  if (kind === 'THREAD') return (threadNebula(rung) * 0.55) / 2;
  if (kind === 'READING') return READING_FIBRE / 2;
  return 0;
}

function arc(out: number[], cx: number, cy: number, r: number, from: number, to: number): void {
  const n = Math.max(8, Math.ceil(Math.abs(to - from) * 14));
  out.push(n + 1);
  for (let i = 0; i <= n; i += 1) { const a = from + ((to - from) * i) / n; out.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
}
/** A graceful curve between two points: a quadratic bowed to one side by `bow` of its length. */
function curve(out: number[], x0: number, y0: number, x1: number, y1: number, bow: number): void {
  const mx = (x0 + x1) / 2 - (y1 - y0) * bow; const my = (y0 + y1) / 2 + (x1 - x0) * bow; const n = 18; out.push(n + 1);
  for (let i = 0; i <= n; i += 1) { const t = i / n; const u = 1 - t; out.push(u * u * x0 + 2 * u * t * mx + t * t * x1, u * u * y0 + 2 * u * t * my + t * t * y1); }
}

function buildLayer(input: SceneInput, rung: number): StageLayer {
  return attendLayer(buildBaseLayer(input, rung), input, rung);
}

/**
 * R3 WP2: what a PART of a world must know of the rest of it (`./tiles.ts`): the focused entity wherever it is, and the
 * entities near enough for their light to be counted in the crowd's calm. `strands`: only the relation lines are drawn (their
 * ends are the entities given).
 */
export interface LayerPart { readonly focus: Entity | null; readonly around: readonly Entity[]; readonly strands?: boolean; readonly crowds?: ReadonlyMap<string, number> }

/**
 * R3 WP2 (AM-01: the dense places stay clear): how crowded with relation lines the places each line crosses are - how many
 * lines cross a square of `CROWD_CELL` whole-world points there, itself included, on average along it. Of the WHOLE world,
 * whatever part is drawn; once per list of relations.
 */
const CROWD_CELL = 64;
const crowdsKnown = new WeakMap<readonly Tie[], ReadonlyMap<string, number>>();
export function strandCrowds(ties: readonly Tie[], find: (id: string) => { readonly x: number; readonly y: number } | undefined): ReadonlyMap<string, number> {
  const known = crowdsKnown.get(ties);
  if (known !== undefined) return known;
  const ink = new Map<number, number>(); const crossed: { readonly id: string; readonly cells: readonly number[] }[] = [];
  for (const t of ties) {
    const a = find(t.a); const b = find(t.b);
    if (a === undefined || b === undefined) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y); const steps = Math.max(1, Math.ceil((length * 2) / CROWD_CELL)); const cells: number[] = [];
    for (let i = 0; i < steps; i += 1) {
      const at = (i + 0.5) / steps;
      const cell = Math.floor((a.x + (b.x - a.x) * at) / CROWD_CELL) * 2097152 + Math.floor((a.y + (b.y - a.y) * at) / CROWD_CELL);
      cells.push(cell); ink.set(cell, (ink.get(cell) ?? 0) + length / steps / CROWD_CELL);
    }
    crossed.push({ id: tieSpanId(t.a, t.b), cells });
  }
  const crowds = new Map(crossed.map(({ id, cells }) => [id, cells.reduce((sum, cell) => sum + ink.get(cell)!, 0) / cells.length] as const));
  crowdsKnown.set(ties, crowds);
  return crowds;
}
/**
 * The share of its light a relation line keeps in such a crowd: all of it up to `few` lines (an ordinary world is drawn exactly
 * as it was), then ever less, so that the crowd's light together does not grow and the topics are what is seen. None is left
 * out. In a few steps, so that lines of one look are still painted together. Only the live map of a large world, drawn in parts
 * (`./tiles.ts`), is calmed: a small world, every Replay and its video are drawn exactly as before (AM-05).
 */
const STRAND_CALM = { few: 6, steps: [1, 0.5, 0.25, 0.14, 0.08] } as const;
export function strandCalmOf(crowd: number): number {
  if (crowd <= STRAND_CALM.few) return 1;
  const wanted = (STRAND_CALM.few / crowd) ** 1.5;
  return STRAND_CALM.steps.reduce((best, step) => (Math.abs(step - wanted) < Math.abs(best - wanted) ? step : best));
}

/** A Personal mark's own place at a rung and what a tap on it covers: the drawing and the tap read this one place. */
export function personalHit(e: Entity, k: number): StageHit {
  if (e.kind !== 'READING') return { id: e.id, x: e.x, y: e.y, r: 26 };
  const o = orbitOf(e.ordinal ?? 0, turnOf(e.hostId ?? e.id));
  return { id: e.id, x: e.x + Math.cos(o.angle) * o.radius * k, y: e.y + Math.sin(o.angle) * o.radius * k, r: 22 };
}

/** R3 WP2: where the places of a field world are touched at a rung: exactly the hits `buildBaseLayer` gives them there. */
export function fieldHits(input: SceneInput, rung: number): StageHit[] {
  if (rung === 0) return [];
  const focus = rung === input.rungs - 1 && input.focusId !== null ? input.entities.find((e) => e.id === input.focusId) ?? null : null;
  return input.entities.filter((e) => e.fromRung <= rung).map((e) => {
    const lit = input.receded?.has(e.id) !== true && (focus === null || (e.region !== undefined && e.region === focus.region));
    return { id: e.id, x: e.x, y: e.y, r: e.id === input.focusId ? 44 : lit ? 24 : 22 };
  });
}

/** One rung as it is without the call's attention (R3 WP1: kept by its host while its own scene is unchanged). */
export function buildBaseLayer(input: SceneInput, rung: number, part?: LayerPart): StageLayer {
  const k = 1 / rungScale(rung);
  const sprites: Sprites = []; const labels: StageLabel[] = []; const hits: StageHit[] = [];
  const lineSets = new Map<string, Hairlines>();
  const line = (tint: number, alpha: number, width: number): number[] => {
    const key = `${tint}:${alpha}:${width}`; let set = lineSets.get(key);
    if (!set) { set = { tint, alpha, width, data: [] }; lineSets.set(key, set); }
    return set.data;
  };
  const put = (x: number, y: number, size: number, sprite: number, tint: number, alpha: number, rot = 0) => sprites.push(x, y, size * k, sprite, tint, alpha, rot);
  /** A luminous strand: a soft wide stroke under a fine bright one. */
  const strand = (tint: number, x0: number, y0: number, x1: number, y1: number, bow: number) => { curve(line(tint, 0.22, 5), x0, y0, x1, y1, bow); curve(line(tint, 0.95, 1.3), x0, y0, x1, y1, bow); };
  /** A relation line among many: its fine stroke at its share of light; the soft one only while it can still be seen. */
  const calmStrand = (tint: number, x0: number, y0: number, x1: number, y1: number, calm: number) => {
    if (calm > 0.25) curve(line(tint, 0.22 * calm, 5), x0, y0, x1, y1, 0.16);
    curve(line(tint, 0.95 * calm, 1.3), x0, y0, x1, y1, 0.16);
  };
  /** A fibrous nebula body: two turned plates of the same dye, so no two bodies look alike. */
  const nebula = (id: string, x: number, y: number, size: number, tint: number, alpha: number) => {
    const turn = turnOf(id); const v = Math.floor((turn / (Math.PI * 2)) * 3) % 3;
    put(x, y, size, SPRITE.FIBRE_A + v, tint, alpha, turn); put(x, y, size * NEBULA_SECOND, SPRITE.FIBRE_A + ((v + 1) % 3), tint, alpha * 0.8, -turn * 1.7);
    put(x, y, size * 0.55, SPRITE.PUFF, tint, alpha * 0.16);
  };
  const node = (x: number, y: number, size: number, tint: number) => { put(x, y, size * 3.6, SPRITE.HALO, tint, 0.7); put(x, y, size, SPRITE.CORE, tint, 1); };
  // LIVE-KNOWLEDGE-MOTION-01: a tracked mark's drawing is recorded where it lands (its sprites, its polylines per set).
  const spans: StageSpan[] = [];
  const own = (id: string, x: number, y: number, host: StageSpan['host'], draw: () => void) => {
    if (input.track === undefined || !input.track.has(id)) { draw(); return; }
    const from = sprites.length / SPRITE_STRIDE;
    const before = new Map([...lineSets].map(([key, set]) => [key, set.data.length] as const));
    draw();
    const lines: { tint: number; alpha: number; width: number; from: number; to: number }[] = [];
    for (const [key, set] of lineSets) { const start = before.get(key) ?? 0; if (set.data.length > start) lines.push({ tint: set.tint, alpha: set.alpha, width: set.width, from: start, to: set.data.length }); }
    spans.push({ id, sprites: [from, sprites.length / SPRITE_STRIDE], lines, x, y, host });
  };
  const last = input.rungs - 1; const field = input.world !== 'PERSONAL';
  const byId = new Map(input.entities.map((e) => [e.id, e] as const));
  const focus = part !== undefined ? part.focus : input.focusId === null ? null : byId.get(input.focusId) ?? null;
  const TAU = Math.PI * 2;

  /** The instrument: fine rings, a graduated scale and counted motes around the ONE focused entity. */
  const instrument = (x: number, y: number, base: number, motes: number | undefined) => {
    arc(line(TINT.GOLD, 0.7, 0.9), x, y, base * k, 0, TAU);
    arc(line(TINT.GOLD, 0.4, 0.7), x, y, base * 1.42 * k, -2.2, 1.1);
    arc(line(TINT.GOLD, 0.4, 0.7), x, y, base * 1.42 * k, 1.5, 3.7);
    const ticks = line(TINT.GOLD, 0.45, 0.7);
    for (let i = 0; i < 72; i += 1) {
      const a = (i / 72) * TAU; const r0 = base * 1.9; const r1 = r0 + (i % 6 === 0 ? 7 : 3.2);
      ticks.push(2, x + Math.cos(a) * r0 * k, y + Math.sin(a) * r0 * k, x + Math.cos(a) * r1 * k, y + Math.sin(a) * r1 * k);
    }
    for (let i = 0; i < (motes ?? 0); i += 1) {
      const a = -Math.PI / 2 + (i / Math.max(1, motes ?? 1)) * TAU; const r = base * 1.42;
      put(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, 9, SPRITE.MOTE, TINT.WARM, 0.95);
    }
  };

  // SEMANTIC-ZOOM-RICHNESS-01 CP-1: a Reading's words. Its statement (whole when selected; otherwise faithfully cut or not
  // labelled, the mark staying), its qualification inseparable from it, the person's grounding words and what is not yet
  // clear; at the Source Provenance rung, the selected Reading's evidence - supporting a filled mark on a solid root,
  // challenging an open ring on a dashed root, each with its role's word - while every other Reading's words recede.
  const sw = input.words;
  const firstAt = new Map<string, { x: number; y: number }>();
  const readingIdOf = (id: string): string => id.slice('READING:'.length).split('@')[0];
  const receding = sw !== undefined && rung >= sw.evidenceRung && focus !== null && focus.kind === 'READING';
  const speak = (e: Entity, x: number, y: number, angle: number, selected: boolean) => {
    if (sw === undefined) return;
    const id = readingIdOf(e.id);
    if (!firstAt.has(id)) firstAt.set(id, { x, y });
    const words = sw.words.readings.get(id);
    if (words === undefined || words.statement === null) return;
    if (receding && !selected) return;
    const open = focus === null && rung >= sw.evidenceRung;
    const below = Math.sin(angle) > 0;
    const lx = x + Math.cos(angle) * 10 * k;
    const lines: string[] = [];
    if (selected) lines.push(words.statement);
    else {
      const fit = faithfulText(words.statement, sw.language, STATEMENT_MAX_CHARS);
      if (fit.kind === 'NONE') { if (open) evidenceOf(id, x, y, angle, e.id); return; }
      lines.push(fit.text);
    }
    // The records-unavailable qualification travels in the same label: the statement is never drawn without it.
    if (words.qualifier !== null) lines.push(words.qualifier);
    labels.push({ id: `${e.id}#words`, text: lines.join('\n'), x: lx, y: y + (below ? 14 : -14) * k, emphasis: selected, major: false, tint: e.dye,
      lines: selected ? 0 : 2 + (words.qualifier === null ? 0 : 1), whole: selected, words: true, above: !below, ax: x, ay: y });
    if (!selected) { if (open) evidenceOf(id, x, y, angle, e.id); return; }
    const grounding = sw.words.groundings.get(id);
    const extra = [grounding, sw.words.unclear.get(id)].filter((t): t is string => t !== undefined);
    extra.forEach((t, i) => labels.push({ id: `${e.id}#extra${i}`, text: t, x: lx, y: y + (below ? -14 - i * 40 : 14 + i * 40) * k, emphasis: false, major: false,
      tint: TINT.PALE, lines: 3, words: true, quote: t === grounding, above: below, ax: x, ay: y }));
    if (rung < sw.evidenceRung) return;
    evidenceOf(id, x, y, angle, e.id);
  };
  // Directive 2026-12-04 §10 (R1 §3.1): at the Session rung, ONE bloom per Reading mark - the person's own words that grounded
  // it (quoted, in the quote colour, whole in at most two lines or not shown: a cut inside a quotation would misquote) and, directly beneath in the same block, the
  // Formal Question ANDEEL asked about it in this conversation («سأل قنديل: …», whole or not shown). A withheld Reading has
  // neither (sceneWordsOf). No statement, no number, no connective is added.
  const bloom = (e: Entity, x: number, y: number, angle: number) => {
    if (sw === undefined) return;
    const id = readingIdOf(e.id);
    const grounding = sw.words.groundings.get(id);
    const question = sw.words.questions.get(id);
    if (grounding === undefined && question === undefined) return;
    const below = Math.sin(angle) > 0;
    const lx = x + Math.cos(angle) * 10 * k;
    const ly = y + (below ? 14 : -14) * k;
    const rank = question === undefined ? 1 : 0;
    const lead = grounding === undefined ? undefined : `${e.id}#said`;
    if (grounding !== undefined) labels.push({ id: `${e.id}#said`, text: grounding, x: lx, y: ly, emphasis: false, major: false, tint: TINT.PALE, lines: 2, words: true, quote: true, above: !below, rank, ax: x, ay: y });
    if (question !== undefined) {
      labels.push({ id: `${e.id}#asked`, text: question, x: lx, y: ly, emphasis: false, major: false, tint: TINT.PALE, lines: 3, words: true, above: !below, rank, ax: x, ay: y,
        ...(lead === undefined ? {} : { after: lead }) });
    }
  };
  // The evidence of one Reading at the Source Provenance rung: the selected one's, or - where nothing is selected (a
  // Replay moment) - every Reading's, its marks always drawn and its words only where the label gate keeps them.
  const evidenceOf = (id: string, x: number, y: number, angle: number, markId: string) => {
    if (sw === undefined) return;
    const evidence = sw.words.evidence.get(id) ?? [];
    const n = evidence.length;
    const spread = Math.min(2.4, 0.5 * Math.max(0, n - 1));
    evidence.forEach((ev, i) => {
      const a = angle + (n === 1 ? 0 : -spread / 2 + (spread * i) / (n - 1));
      const reach = (i % 2 === 0 ? 120 : 175) * k;
      const mx = x + Math.cos(a) * reach; const my = y + Math.sin(a) * reach;
      const support = ev.role === 'SUPPORTING';
      if (support) {
        line(TINT.PALE, 0.7, 1).push(2, x, y, mx, my);
        put(mx, my, 26, SPRITE.HALO, TINT.PALE, 0.55); put(mx, my, 7, SPRITE.CORE, TINT.PALE, 1);
      } else {
        const dash = line(TINT.GOLD, 0.78, 1); const len = Math.hypot(mx - x, my - y); const step = 9 * k; const on = 5 * k;
        for (let d = 0; d + on <= len; d += step) {
          const t0 = d / len; const t1 = (d + on) / len;
          dash.push(2, x + (mx - x) * t0, y + (my - y) * t0, x + (mx - x) * t1, y + (my - y) * t1);
        }
        arc(line(TINT.GOLD, 1, 1.3), mx, my, 6 * k, 0, TAU);
      }
      const fit = faithfulText(ev.text, sw.language, STATEMENT_MAX_CHARS);
      if (fit.kind !== 'NONE') {
        labels.push({ id: `${markId}#ev${i}`, text: fit.text, x: mx, y: my + 10 * k, emphasis: false, major: false, tint: support ? TINT.PALE : TINT.GOLD, lines: 2, words: true, ax: mx, ay: my });
      }
    });
  };

  // An explicit, served relation of the focused Experience: the only strand a field world may draw.
  if (field && rung === last && input.ties && focus) for (const t of input.ties) { const a = byId.get(t.a); const c = byId.get(t.b); if (a && c) strand(a.dye, a.x, a.y, c.x, c.y, 0.16); }
  // MAP-RECOVERY-01 FIX-2: a served, established relation of two of the person's topics, wherever both are drawn.
  if (!field && input.ties) {
    const crowds = part?.crowds;
    for (const t of input.ties) {
      const a = byId.get(t.a); const c = byId.get(t.b);
      if (a && c && a.fromRung <= rung && c.fromRung <= rung) own(tieSpanId(t.a, t.b), (a.x + c.x) / 2, (a.y + c.y) / 2, null, () => {
        // The chosen topic's own relations, and one ANDEEL has just understood, are always at full light.
        const full = crowds === undefined || t.a === input.focusId || t.b === input.focusId || input.track?.has(tieSpanId(t.a, t.b)) === true;
        const calm = full ? 1 : strandCalmOf((crowds!.get(tieSpanId(t.a, t.b)) ?? 0) * k);
        if (calm === 1) strand(a.dye, a.x, a.y, c.x, c.y, 0.16); else calmStrand(a.dye, a.x, a.y, c.x, c.y, calm);
      });
    }
  }

  for (const e of input.entities) {
    if (e.fromRung > rung) continue;
    if (part?.strands === true) {
      // Where a Reading is first drawn is where its relation to another starts; nothing else of it is drawn here.
      if (e.kind === 'READING' && sw !== undefined && rung >= sw.fromRung && !firstAt.has(readingIdOf(e.id))) firstAt.set(readingIdOf(e.id), personalHit(e, k));
      continue;
    }
    const selected = focus?.id === e.id;
    if (e.kind === 'READING') {
      const host = e.hostId === undefined ? undefined : byId.get(e.hostId);
      const o = orbitOf(e.ordinal ?? 0, turnOf(e.hostId ?? e.id));
      const x = e.x + Math.cos(o.angle) * o.radius * k; const y = e.y + Math.sin(o.angle) * o.radius * k;
      const bow = (e.ordinal ?? 0) % 2 === 0 ? 0.2 : -0.2;
      own(e.id, x, y, { x: e.x, y: e.y, bow }, () => {
        // The one relation the Personal world may draw: this Thread hosts this Reading.
        strand(e.dye, e.x, e.y, x, y, bow);
        // Entity-type and state, by material alone: a current Reading is a lit body; one that is no longer current is an
        // open ring. Both facts are on the wire; nothing here is a score.
        if (e.solid === false) { put(x, y, 30, SPRITE.HALO, e.dye, 0.45); arc(line(e.dye, 1, 1.3), x, y, 5 * k, 0, TAU); }
        else { put(x, y, READING_FIBRE, SPRITE.FIBRE_A + ((e.ordinal ?? 0) % 3), e.dye, 0.55, (e.ordinal ?? 0) * 1.9); node(x, y, 10.5, e.dye); }
        if (selected) arc(line(TINT.GOLD, 0.9, 0.9), x, y, 12 * k, 0, TAU);
      });
      hits.push({ id: e.id, x, y, r: 22 });
      if (e.label !== null) labels.push({ id: e.id, text: e.label, x: x + Math.cos(o.angle) * 10 * k, y: y + (Math.sin(o.angle) > 0 ? 9 : -24) * k, emphasis: selected, major: false, tint: e.dye, ax: x, ay: y });
      if (sw !== undefined && rung >= sw.fromRung) speak(e, x, y, o.angle, selected);
      else if (sw !== undefined && rung === sw.sessionRung) bloom(e, x, y, o.angle);
      void host;
      continue;
    }
    if (e.kind === 'THREAD') {
      own(e.id, e.x, e.y, null, () => {
        nebula(e.id, e.x, e.y, threadNebula(rung), e.dye, rung === 0 ? 0.95 : 0.85);
        node(e.x, e.y, rung === 0 ? 13 : 15, e.dye);
        if (selected) instrument(e.x, e.y, 24, undefined);
      });
      hits.push({ id: e.id, x: e.x, y: e.y, r: 26 });
      // AMENDED (PO directive 'COSMOS E-2 Final Corrections', 2026-11-21, §2): a topic's name speaks Public's label language —
      // an ordinary label in its own body's hue, and the selected subject's bright title — instead of a hub title for every
      // topic. Sizes, colours and the contrast treatment are the canvas's, shared with Public; nothing else here changes.
      if (e.label !== null) labels.push({ id: e.id, text: e.label, x: e.x, y: e.y + 20 * k, emphasis: selected, major: selected, tint: selected ? -1 : e.dye, ax: e.x, ay: e.y });
      continue;
    }
    const receded = input.receded?.has(e.id) === true;
    if (field && rung === 0) {
      // FAR: mass. Each real entry lends a little fibre and light; together they are the region's nebula.
      if (!receded) { const turn = turnOf(e.id); put(e.x + Math.cos(turn) * 16 * k, e.y + Math.sin(turn) * 16 * k, 250, SPRITE.FIBRE_A + (Math.floor(turn * 3) % 3), e.dye, 0.34, turn); }
      put(e.x, e.y, receded ? 7 : 22, SPRITE.HALO, receded ? TINT.PALE : e.dye, receded ? 0.3 : 0.8);
      put(e.x, e.y, receded ? 5 : 7, SPRITE.CORE, receded ? TINT.PALE : e.dye, receded ? 0.4 : 1);
      continue;
    }
    const near = rung === last && focus !== null;
    const neighbour = near && !selected && e.region !== undefined && e.region === focus.region;
    if (receded || (near && !selected && !neighbour)) {
      put(e.x, e.y, 9, SPRITE.SPARK, TINT.PALE, 0.4);
      hits.push({ id: e.id, x: e.x, y: e.y, r: 22 });
      continue;
    }
    if (selected) {
      nebula(e.id, e.x, e.y, 620, e.dye, 0.95);
      put(e.x, e.y, 170, SPRITE.HALO, e.dye, 0.7);
      put(e.x, e.y, 34, SPRITE.CORE, e.dye, 1);
      instrument(e.x, e.y, 40, input.focusMotes);
      hits.push({ id: e.id, x: e.x, y: e.y, r: 44 });
      if (e.label !== null) labels.push({ id: e.id, text: e.label, x: e.x, y: e.y + 96 * k, emphasis: true, major: true, tint: -1 });
      continue;
    }
    // MID: each place is its own body. Kept compact, with a bright rim of halo, so neighbours stay separate lights
    // instead of pooling into one mass; the label takes the body's own hue so text and light read as one thing.
    nebula(e.id, e.x, e.y, 200, e.dye, 0.85);
    put(e.x, e.y, 70, SPRITE.HALO, e.dye, 0.45);
    node(e.x, e.y, 12, e.dye);
    hits.push({ id: e.id, x: e.x, y: e.y, r: 24 });
    if (e.label !== null) labels.push({ id: e.id, text: e.label, x: e.x, y: e.y + 16 * k, emphasis: false, major: false, tint: e.dye });
  }
  // SEMANTIC-ZOOM-RICHNESS-01 CP-1: a relation the authority stated between two Readings, as a faint filament between their
  // first drawn appearances. Nothing is related here that the server did not relate.
  if (sw !== undefined && rung >= sw.fromRung) {
    for (const t of sw.relations) {
      const a = firstAt.get(readingIdOf(t.a)); const c = firstAt.get(readingIdOf(t.b));
      if (a !== undefined && c !== undefined) curve(line(TINT.PALE, 0.28, 0.8), a.x, a.y, c.x, c.y, 0.22);
    }
  }
  // RECOVERY-01 Task 11: the Personal world's light is calmed where its nebulae crowd, BEFORE the call's attention is
  // added (a live attention glow keeps its full light).
  if (input.world === 'PERSONAL') calmCrowdedLight(sprites, part === undefined ? [] : fibresOf(part.around, rung));
  const layer: StageLayer = { rung, sprites, lines: [...lineSets.values()].filter((l) => l.data.length > 0), labels, hits };
  return input.track === undefined ? layer : { ...layer, spans };
}

/** The rung with the scene's attention laid over it: a new layer, or `base` itself when there is none. */
export function attendLayer(base: StageLayer, input: SceneInput, rung: number): StageLayer {
  if (input.attention === undefined || input.attention.length === 0) return base;
  const k = 1 / rungScale(rung);
  const labels = [...base.labels];
  const sprites: Sprites = base.tiles === undefined ? base.sprites.slice() : [];
  attend(input, rung, k, (x, y, size, sprite, tint, alpha) => sprites.push(x, y, size * k, sprite, tint, alpha, 0), labels);
  if (base.tiles !== undefined) return { ...base, tiles: [...base.tiles, { rung, sprites, lines: [], labels: [], hits: [] }], labels };
  return { ...base, sprites, labels };
}

/** Where a body's light is drawn at a rung, and its halo's size (the glow is 1.6× it); null when the rung does not draw it. */
function bodyOf(e: Entity, rung: number, k: number): { x: number; y: number; halo: number } | null {
  if (e.fromRung > rung) return null;
  if (e.kind === 'READING') {
    const o = orbitOf(e.ordinal ?? 0, turnOf(e.hostId ?? e.id));
    return { x: e.x + Math.cos(o.angle) * o.radius * k, y: e.y + Math.sin(o.angle) * o.radius * k, halo: e.solid === false ? 30 : 10.5 * 3.6 };
  }
  if (e.kind === 'THREAD') return { x: e.x, y: e.y, halo: (rung === 0 ? 13 : 15) * 3.6 };
  return { x: e.x, y: e.y, halo: 70 };
}

/**
 * INTEL-LIVE-01 CP2 (D-5): the attention marks of one rung, after everything else, in the same sprites and labels (no new
 * draw pass, no hit, no line). A glow is one PUFF in the body's own dye; an ember one warm SPARK with an ordinary label,
 * placed about the rung's centre by `orbitOf` — a position that is presentation only and carries no meaning.
 */
function attend(input: SceneInput, rung: number, k: number, put: (x: number, y: number, size: number, sprite: number, tint: number, alpha: number) => void, labels: StageLabel[]): void {
  const drawn = input.entities.filter((e) => e.fromRung <= rung);
  const about = input.attentionAbout !== undefined && rung >= input.attentionAbout.fromRung ? input.attentionAbout : null;
  const cx = about !== null ? about.x : drawn.length === 0 ? 0 : drawn.reduce((sum, e) => sum + e.x, 0) / drawn.length;
  const cy = about !== null ? about.y : drawn.length === 0 ? 0 : drawn.reduce((sum, e) => sum + e.y, 0) / drawn.length;
  const byId = new Map(drawn.map((e) => [e.id, e] as const));
  let embers = 0;
  for (const mark of input.attention!.slice(-ATTENTION_MARKS_PER_RUNG)) {
    const entity = mark.entityId === null ? undefined : byId.get(mark.entityId);
    const body = entity === undefined ? null : bodyOf(entity, rung, k);
    if (entity !== undefined && body !== null) {
      put(body.x, body.y, body.halo * 1.6, SPRITE.PUFF, entity.dye, 0.28);
      continue;
    }
    const o = orbitOf(embers, turnOf(mark.subjectKey));
    embers += 1;
    const wide = about !== null ? ATTENTION_FIELD.wide : 1; const tall = about !== null ? ATTENTION_FIELD.tall : 1;
    const x = cx + Math.cos(o.angle) * o.radius * wide * k; const y = cy + Math.sin(o.angle) * o.radius * tall * k;
    put(x, y, 14, SPRITE.SPARK, TINT.WARM, 0.6);
    labels.push({ id: `ATTENTION:${mark.subjectKey}`, text: mark.label, x, y: y + 10 * k, emphasis: false, major: false, tint: TINT.WARM });
  }
}

function digestOf(layers: readonly StageLayer[]): string {
  let h = 0x811c9dc5;
  const eat = (n: number) => { for (let s = 0; s < 24; s += 8) { h ^= (n >>> s) & 0xff; h = Math.imul(h, 0x01000193); } };
  for (const layer of layers) {
    const s = rungScale(layer.rung); eat(layer.rung);
    for (let i = 0; i < layer.sprites.length; i += SPRITE_STRIDE) { eat(Math.round(layer.sprites[i] * s * 64)); eat(Math.round(layer.sprites[i + 1] * s * 64)); eat(Math.round(layer.sprites[i + 2] * s * 64)); eat(layer.sprites[i + 3] * 16 + layer.sprites[i + 4]); eat(Math.round(layer.sprites[i + 5] * 255)); eat(Math.round(layer.sprites[i + 6] * 1024)); }
    for (const l of layer.lines) for (const v of l.data) eat(Math.round(v * s * 64));
    for (const l of layer.labels) for (let i = 0; i < l.text.length; i += 1) eat(l.text.charCodeAt(i));
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

const digests = new WeakMap<StageLayer, string>();
/** One layer's own digest (its hairlines' look included), computed once per layer. */
export function layerDigest(layer: StageLayer): string {
  let digest = digests.get(layer);
  if (digest === undefined && layer.tiles !== undefined) { digest = `[${layer.tiles.map(layerDigest).join(',')}]`; digests.set(layer, digest); }
  if (digest === undefined) { digest = `${digestOf([layer])}${layer.lines.map((l) => `.${l.tint}:${l.alpha}:${l.width}`).join('')}`; digests.set(layer, digest); }
  return digest;
}

export function boundsOf(entities: readonly Entity[]): Stage['bounds'] {
  let bounds: Stage['bounds'] = null;
  for (const e of entities) bounds = bounds === null ? { minX: e.x, minY: e.y, maxX: e.x, maxY: e.y } : { minX: Math.min(bounds.minX, e.x), minY: Math.min(bounds.minY, e.y), maxX: Math.max(bounds.maxX, e.x), maxY: Math.max(bounds.maxY, e.y) };
  return bounds;
}

/** Compile the stage. Pure and deterministic: no clock, no randomness, no host. */
/** Shared only: the circle that encloses every served place. */
export function horizonOf(bounds: Stage['bounds']): Stage['horizon'] {
  if (bounds === null) return null;
  return { cx: (bounds.minX + bounds.maxX) / 2, cy: (bounds.minY + bounds.maxY) / 2, r: Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2 + 58 };
}

export function compileStage(input: SceneInput): Stage {
  const layers: StageLayer[] = [];
  for (let rung = 0; rung < input.rungs; rung += 1) layers.push(buildLayer(input, rung));
  const bounds = boundsOf(input.entities);
  const horizon = input.world === 'SHARED' ? horizonOf(bounds) : null;
  return { world: input.world, layers, bounds, horizon, fringe: input.fringe ?? 0, digest: digestOf(layers) };
}

/**
 * RECOVERY-01 Task 11 (Product Owner, 2026-12-14: the world's visual calm, Android and iOS, at any number of topics). Light
 * is added (`plus`) and nothing bounded the sum: where many of the person's topics overlap, their nebulae added past white
 * and lost every hue (22 topics: a fifth of the cluster white; 500 packed: nine tenths). In the Personal world each diffuse
 * light - a nebula's fibres and puff, and a body's halo - now shines at `alpha / sqrt((1 + w) * (1 + w / knee))`, where
 * `w` is how many OTHER nebulae overlap its centre (each fibre counts 1 at its own centre, falling to 0 at `reach` of its
 * size; two fibres make one topic).
 *  - A light with no neighbour (w = 0) keeps exactly its alpha: a sparse world is drawn exactly as it was.
 *  - A crowd's summed light grows as sqrt(n) at first and is then BOUNDED (about sqrt(knee) of one topic's) however many
 *    topics there are, so the sky neither whitens nor darkens as the world grows. Measured headlessly from 4 to 500 topics,
 *    packed, even and clustered (Task 11 record).
 *  - Untouched: every core (a topic's own point stays white-hot), spark, mote, hairline, label, hit and span, and the call's
 *    attention (added after this).
 * Presentation only: nothing is removed, moved, ranked or capped. Live, Replay and the exported video all compile their
 * Personal stage here. The work is linear in the sprites (a grid one reach wide).
 */
export const CROWD_CALM = { reach: 0.5, knee: 4 } as const;
const isFibre = (sprite: number): boolean => sprite === SPRITE.FIBRE_A || sprite === SPRITE.FIBRE_B || sprite === SPRITE.FIBRE_C;
const isDiffuse = (sprite: number): boolean => isFibre(sprite) || sprite === SPRITE.PUFF || sprite === SPRITE.HALO;
/** R3 WP2: the fibres (x, y, size: 3 each) entities would lay at a rung, for the calm of a part that does not draw them. */
export function fibresOf(entities: readonly Entity[], rung: number): number[] {
  const k = 1 / rungScale(rung); const out: number[] = [];
  for (const e of entities) {
    if (e.fromRung > rung) continue;
    if (e.kind === 'THREAD') out.push(e.x, e.y, threadNebula(rung) * k, e.x, e.y, threadNebula(rung) * NEBULA_SECOND * k);
    else if (e.kind === 'READING' && e.solid !== false) { const at = personalHit(e, k); out.push(at.x, at.y, READING_FIBRE * k); }
  }
  return out;
}
/** The factor a diffuse light's alpha is multiplied by, among `w` overlapping topics. Exported for its tests. */
export const crowdCalmOf = (w: number): number => (w > 0 ? 1 / Math.sqrt((1 + w) * (1 + w / CROWD_CALM.knee)) : 1);
/** Calms one layer's diffuse light in place (`sprites` as `buildLayer` laid them). Exported for its tests. */
export function calmCrowdedLight(s: Sprites, around: readonly number[] = []): void {
  const fx: number[] = []; const fy: number[] = []; const fr: number[] = [];
  for (let i = 0; i < around.length; i += 3) { fx.push(around[i]); fy.push(around[i + 1]); fr.push(around[i + 2] * CROWD_CALM.reach); }
  for (let i = 0; i < s.length; i += SPRITE_STRIDE) if (isFibre(s[i + 3])) { fx.push(s[i]); fy.push(s[i + 1]); fr.push(s[i + 2] * CROWD_CALM.reach); }
  if (fx.length === 0) return;
  let cell = 0; for (const r of fr) if (r > cell) cell = r;
  if (!(cell > 0)) return;
  // Bucketed on a grid one (largest) reach wide: each light meets only its 3 x 3 cells.
  const grid = new Map<string, number[]>();
  for (let j = 0; j < fx.length; j += 1) {
    const key = `${Math.floor(fx[j] / cell)}|${Math.floor(fy[j] / cell)}`;
    const bucket = grid.get(key); if (bucket === undefined) grid.set(key, [j]); else bucket.push(j);
  }
  const alphas: number[] = [];
  for (let i = 0; i < s.length; i += SPRITE_STRIDE) {
    if (!isDiffuse(s[i + 3])) continue;
    const x = s[i]; const y = s[i + 1]; const cx = Math.floor(x / cell); const cy = Math.floor(y / cell);
    let w = 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const bucket = grid.get(`${cx + dx}|${cy + dy}`); if (bucket === undefined) continue;
      for (const j of bucket) {
        const d = Math.hypot(fx[j] - x, fy[j] - y);
        // A light never counts the fibres of its own body (drawn at its own centre).
        if (d > 1e-6) w += Math.max(0, 1 - d / fr[j]);
      }
    }
    alphas.push(i + 5, s[i + 5] * crowdCalmOf(w / 2));
  }
  // Written after every weight is read: the weights depend on positions only, never on another light's alpha.
  for (let n = 0; n < alphas.length; n += 2) s[alphas[n]] = alphas[n + 1];
}

/** Draw operations of one resting frame, excluding the prepared atmosphere: one atlas draw plus the hairline sets. */
export function drawOpsAtRest(stage: Stage, rung: number): number {
  const layer = stage.layers[rung]; return layer ? (layer.sprites.length > 0 ? 1 : 0) + layer.lines.length + (stage.horizon ? 1 : 0) : 0;
}
