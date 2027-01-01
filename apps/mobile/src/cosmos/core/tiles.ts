/**
 * R3 WP2 (AM-01 / AM-02) - a Personal or Shared world of any size, drawn as the parts of it near the camera.
 *
 * The engine is `./stage.ts`, unchanged: a tile is the layer it builds for the entities standing in one square of the world,
 * told of the focused entity and of the lights around the square (the crowd's calm counts them), so tiles laid side by side
 * draw what the whole layer draws there. Relation lines may cross the whole world: those that pass near the camera are one
 * part of their own. Every mark's place, tap and relation is the whole world's; only what is far from the camera is not
 * prepared for drawing. A tile is kept while what it was made from is the same, and made again only when it is not.
 * Pure: no clock, no host.
 */
import { buildBaseLayer, fieldHits, layerDigest, orbitOf, personalHit, rungScale, strandCalmOf, strandCrowds, tieSpanId, type Entity, type SceneInput, type StageHit, type StageLabel, type StageLayer, type Tie } from './stage';

export interface Area { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }
export const meets = (a: Area, b: Area): boolean => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
export const grown = (a: Area, by: number): Area => ({ minX: a.minX - by, minY: a.minY - by, maxX: a.maxX + by, maxY: a.maxY + by });

/** A tile's side, in points at its rung: many small bodies at the whole-world view, a few wide ones closer in. */
const SIDE = { far: 384, near: 2048 } as const;
/** The index's own squares, in whole-world points (a tile of the second rung is four of them across). */
const CELL = 64;
/** The farthest a topic's own light is drawn from it (half its nebula), which is also its widest fibre's reach, in points at rest. */
const BODY = { far: 150, near: 210 } as const;
/** The same, for the chosen place of a field world. */
const PLACE_NEAR = 320;
/** How far from a Reading its evidence is drawn (its farthest mark and that mark's light), in points at rest. */
const EVIDENCE = 200;
const KEPT_TILES = 480;

export const tileSide = (rung: number): number => (rung === 0 ? SIDE.far : SIDE.near) / rungScale(rung);

interface Curve { readonly tie: Tie; readonly area: Area; readonly a: { readonly x: number; readonly y: number }; readonly b: { readonly x: number; readonly y: number }; readonly slack: number; /** The square of the world its middle is in: lines of one square are prepared together. */ readonly group: string }
/** The side (whole-world points) of the squares the lines are grouped by. */
const GROUP = 512;
/** Whether a line may cross an area: the box of its ends says it may, and the area is not all on one side of it. */
function crosses(c: Curve, area: Area): boolean {
  if (!meets(c.area, area)) return false;
  const dx = c.b.x - c.a.x; const dy = c.b.y - c.a.y; const length = Math.hypot(dx, dy);
  if (length === 0) return true;
  const nx = -dy / length; const ny = dx / length; const from = c.a.x * nx + c.a.y * ny;
  const reach = length * 0.12 + c.slack;
  const cx = (area.minX + area.maxX) / 2; const cy = (area.minY + area.maxY) / 2;
  const half = (Math.abs(nx) * (area.maxX - area.minX) + Math.abs(ny) * (area.maxY - area.minY)) / 2;
  return Math.abs(cx * nx + cy * ny - from) <= reach + half;
}
/** What a scene's tiles are cut from: its entities by square, its lines with the area each may cross. */
export interface SceneIndex {
  readonly input: SceneInput;
  readonly cells: ReadonlyMap<string, readonly Entity[]>;
  /** The farthest a Reading stands from its topic, in points at rest. */
  readonly orbit: number;
  readonly byId: ReadonlyMap<string, Entity>;
  readonly order: ReadonlyMap<string, number>;
}

const at = (x: number, y: number): string => `${x}|${y}`;

export function indexOfScene(input: SceneInput): SceneIndex {
  const cells = new Map<string, Entity[]>(); const byId = new Map<string, Entity>(); const order = new Map<string, number>();
  let ordinal = -1;
  input.entities.forEach((e, i) => {
    const key = at(Math.floor(e.x / CELL), Math.floor(e.y / CELL));
    const cell = cells.get(key); if (cell === undefined) cells.set(key, [e]); else cell.push(e);
    byId.set(e.id, e); order.set(e.id, i);
    if (e.kind === 'READING' && (e.ordinal ?? 0) > ordinal) ordinal = e.ordinal ?? 0;
  });
  // The orbit grows with the ordinal but for its varied reach: the widest of the last few is the widest of all.
  let orbit = 0; for (let o = Math.max(0, ordinal - 5); o <= ordinal; o += 1) orbit = Math.max(orbit, orbitOf(o).radius);
  return { input, cells, orbit, byId, order };
}

/** How far from its own square a tile may draw at a rung, in whole-world points. */
export const reachOfTiles = (index: SceneIndex, rung: number): number => {
  const words = index.input.words !== undefined && rung >= index.input.words.evidenceRung ? EVIDENCE : 48;
  if (index.input.world !== 'PERSONAL') return rung === 0 ? BODY.far : PLACE_NEAR / rungScale(rung);
  return rung === 0 ? BODY.far : Math.max(BODY.near, index.orbit + words) / rungScale(rung);
};

/** The entities standing in an area (its lower edges in, its upper edges out), in the scene's order within a square. */
function standing(index: SceneIndex, area: Area, skip: Area | null): Entity[] {
  const out: Entity[] = [];
  const inside = (e: Entity, a: Area) => e.x >= a.minX && e.x < a.maxX && e.y >= a.minY && e.y < a.maxY;
  for (let y = Math.floor(area.minY / CELL); y <= Math.floor(area.maxY / CELL); y += 1) for (let x = Math.floor(area.minX / CELL); x <= Math.floor(area.maxX / CELL); x += 1) {
    for (const e of index.cells.get(at(x, y)) ?? []) if (inside(e, area) && (skip === null || !inside(e, skip))) out.push(e);
  }
  return out;
}

export interface TileKey { readonly rung: number; readonly x: number; readonly y: number }
/** The squares of a rung that may draw something in an area, nearest its centre first; empty squares are left out. */
export function tilesIn(index: SceneIndex, rung: number, area: Area): TileKey[] {
  const side = tileSide(rung); const wide = grown(area, reachOfTiles(index, rung));
  const cx = (area.minX + area.maxX) / 2; const cy = (area.minY + area.maxY) / 2;
  const found = new Map<string, TileKey>();
  const add = (x: number, y: number) => { const key = at(x, y); if (!found.has(key)) found.set(key, { rung, x, y }); };
  const x0 = Math.floor(wide.minX / CELL); const x1 = Math.floor(wide.maxX / CELL); const y0 = Math.floor(wide.minY / CELL); const y1 = Math.floor(wide.maxY / CELL);
  const visit = (cell: readonly Entity[]) => { for (const e of cell) if (e.fromRung <= rung && e.x >= wide.minX && e.x <= wide.maxX && e.y >= wide.minY && e.y <= wide.maxY) add(Math.floor(e.x / side), Math.floor(e.y / side)); };
  // Whichever is shorter: the squares of the area, or the squares that hold anything.
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > index.cells.size) index.cells.forEach(visit);
  else for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { const cell = index.cells.get(at(x, y)); if (cell !== undefined) visit(cell); }
  const far = (t: TileKey) => Math.hypot((t.x + 0.5) * side - cx, (t.y + 0.5) * side - cy);
  return [...found.values()].sort((a, b) => far(a) - far(b) || a.y - b.y || a.x - b.x);
}

interface Made { readonly own: readonly Entity[]; readonly around: readonly Entity[]; readonly said: string; readonly layer: StageLayer; used: number }
const same = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/** What the tile says beside its entities: the focus, the marks tracked in it, and the words of its Readings. */
function saidOf(index: SceneIndex, rung: number, own: readonly Entity[], focus: Entity | null): string {
  const { track, words } = index.input;
  const parts: unknown[] = [focus !== null && own.includes(focus) ? focus.id : ''];
  // At a field's closest view what is chosen decides which places stay lit, and the chosen one counts its sources.
  if (index.input.world !== 'PERSONAL' && rung === index.input.rungs - 1) parts.push(focus === null, focus?.region ?? '', parts[0] === '' ? 0 : index.input.focusMotes ?? 0);
  if (track !== undefined) parts.push(own.filter((e) => track.has(e.id)).map((e) => e.id));
  if (words !== undefined && rung >= words.sessionRung) {
    parts.push(words.language, focus === null, focus?.kind ?? '');
    for (const e of own) {
      if (e.kind !== 'READING') continue;
      const id = e.id.slice('READING:'.length).split('@')[0]; const w = words.words;
      parts.push(w.readings.get(id) ?? null, w.groundings.get(id) ?? null, w.unclear.get(id) ?? null, w.questions.get(id) ?? null, rung >= words.evidenceRung ? w.evidence.get(id) ?? null : null);
    }
  }
  return JSON.stringify(parts);
}

export interface TileStore {
  /** The tile, if what it was made from is unchanged; null when it has to be made. */
  held(index: SceneIndex, key: TileKey): StageLayer | null;
  make(index: SceneIndex, key: TileKey): StageLayer;
  /**
   * The relation lines that may cross an area. Of the whole view, by the group each always belongs to: one part a group, kept
   * while it is as it was. Closer in few lines pass, and exactly those are one part.
   */
  strands(index: SceneIndex, rung: number, area: Area): readonly StageLayer[];
  /** The layer a rung draws: these parts, their labels in the scene's order, and every mark of the world to tap. */
  layer(index: SceneIndex, rung: number, parts: readonly StageLayer[]): StageLayer;
}

export function createTileStore(): TileStore {
  const tiles = new Map<string, Made>();
  /** By the marks they join (one index's, whatever is selected or said) and the very lists of relations. */
  const curves = new WeakMap<object, { readonly from: readonly unknown[]; readonly ties: readonly Curve[]; readonly relations: readonly Curve[] }>();
  let crowded: { readonly from: readonly unknown[]; readonly crowds: ReadonlyMap<string, number> } | null = null;
  const strandsHeld = new Map<number, Map<string, { readonly ends: readonly unknown[]; readonly layer: StageLayer }>>();
  const layers = new Map<number, { readonly index: SceneIndex; readonly parts: readonly StageLayer[]; readonly layer: StageLayer }>();
  const hits = new WeakMap<SceneIndex, StageHit[][]>();
  let clock = 0;
  const focusOf = (index: SceneIndex): Entity | null => (index.input.focusId === null ? null : index.byId.get(index.input.focusId) ?? null);
  const madeFrom = (index: SceneIndex, key: TileKey) => {
    const side = tileSide(key.rung);
    const square: Area = { minX: key.x * side, minY: key.y * side, maxX: (key.x + 1) * side, maxY: (key.y + 1) * side };
    const calm = key.rung === 0 ? BODY.far : (BODY.near + 2 * index.orbit) / rungScale(key.rung);
    const draws = (e: Entity) => e.fromRung <= key.rung;
    const own = standing(index, square, null).filter(draws);
    return { own, around: standing(index, grown(square, calm), square).filter(draws), said: saidOf(index, key.rung, own, focusOf(index)) };
  };
  const nameOf = (key: TileKey) => `${key.rung}|${key.x}|${key.y}`;
  const heldFor = (key: TileKey, from: { own: readonly Entity[]; around: readonly Entity[]; said: string }): Made | null => {
    const made = tiles.get(nameOf(key));
    return made !== undefined && made.said === from.said && same(made.own, from.own) && same(made.around, from.around) ? made : null;
  };
  /** The crowds of the world's lines, counted again only when a line or the place of one of its ends is new. */
  const crowdsOf = (index: SceneIndex): ReadonlyMap<string, number> => {
    const from = (index.input.ties ?? []).flatMap((t) => [index.byId.get(t.a), index.byId.get(t.b)]);
    if (crowded === null || !same(crowded.from, from)) crowded = { from, crowds: strandCrowds(index.input.ties ?? [], (id) => index.byId.get(id)) };
    return crowded.crowds;
  };
  const curvesOf = (index: SceneIndex) => {
    const from = [index.input.ties, index.input.words?.relations];
    let held = curves.get(index.byId);
    if (held === undefined || !same(held.from, from)) {
      // A strand bows aside by at most half its bow's share of its length; its area is its ends' grown by that.
      const curve = (tie: Tie, a: { x: number; y: number }, b: { x: number; y: number }, slack: number): Curve =>
        ({ tie, a, b, slack, group: `${Math.floor((a.x + b.x) / 2 / GROUP)}|${Math.floor((a.y + b.y) / 2 / GROUP)}`, area: grown({ minX: Math.min(a.x, b.x), minY: Math.min(a.y, b.y), maxX: Math.max(a.x, b.x), maxY: Math.max(a.y, b.y) }, Math.hypot(b.x - a.x, b.y - a.y) * 0.12 + slack) });
      const first = new Map<string, Entity>();
      const { words, ties } = index.input;
      if ((words?.relations.length ?? 0) > 0) for (const e of index.input.entities) if (e.kind === 'READING') { const id = e.id.split('@')[0]; if (!first.has(id)) first.set(id, e); }
      const of = (list: readonly Tie[] | undefined, find: (id: string) => Entity | undefined, slack: number) =>
        (list ?? []).flatMap((tie) => { const a = find(tie.a); const b = find(tie.b); return a === undefined || b === undefined ? [] : [curve({ a: a.id, b: b.id }, a, b, slack)]; });
      held = { from, ties: of(ties, (id) => index.byId.get(id), 1), relations: of(words?.relations, (id) => first.get(id), index.orbit + 1) };
      curves.set(index.byId, held);
    }
    return held;
  };
  return {
    held(index, key) {
      const made = heldFor(key, madeFrom(index, key));
      if (made === null) return null;
      made.used = clock += 1;
      return made.layer;
    },
    make(index, key) {
      const from = madeFrom(index, key);
      const held = heldFor(key, from);
      if (held !== null) return held.layer;
      const { input } = index;
      const own = [...from.own].sort((a, b) => index.order.get(a.id)! - index.order.get(b.id)!);
      const layer = buildBaseLayer({ ...input, entities: own, ties: undefined, ...(input.words === undefined ? {} : { words: { ...input.words, relations: [] } }) }, key.rung, { focus: focusOf(index), around: from.around });
      tiles.set(nameOf(key), { ...from, layer, used: clock += 1 });
      if (tiles.size > KEPT_TILES) for (const [name] of [...tiles].sort((a, b) => a[1].used - b[1].used).slice(0, KEPT_TILES / 4)) tiles.delete(name);
      return layer;
    },
    strands(index, rung, area) {
      const { ties, relations } = curvesOf(index); const { words, track } = index.input;
      const spoken = words !== undefined && rung >= words.fromRung ? relations : [];
      const crossing = (list: readonly Curve[]) => list.filter((c) => crosses(c, area));
      const groupOf = (c: Curve) => (rung === 0 ? c.group : '');
      const wanted = new Set([...crossing(ties), ...crossing(spoken)].map(groupOf));
      const crowds = crowdsOf(index); const k = 1 / rungScale(rung);
      const { focusId } = index.input;
      const groups = new Map([...wanted].sort().map((name) => [name, { near: [] as Tie[], said: [] as Tie[] }] as const));
      for (const c of rung === 0 ? ties : crossing(ties)) groups.get(groupOf(c))?.near.push(c.tie);
      for (const c of rung === 0 ? spoken : crossing(spoken)) groups.get(groupOf(c))?.said.push(c.tie);
      const kept = strandsHeld.get(rung); const now = new Map<string, { readonly ends: readonly unknown[]; readonly layer: StageLayer }>();
      strandsHeld.set(rung, now);
      for (const [name, { near, said }] of groups) {
        const ends = [...near, ...said].flatMap((t) => [index.byId.get(t.a)!, index.byId.get(t.b)!]);
        const from = [near.length, ...near.map((t) => strandCalmOf((crowds.get(tieSpanId(t.a, t.b)) ?? 0) * k)), near.some((t) => t.a === focusId || t.b === focusId) ? focusId : null, ...ends, ...(track === undefined ? [] : near.map((t) => `TIE:${t.a}|${t.b}`).filter((id) => track.has(id)))];
        const held = kept?.get(name);
        if (held !== undefined && same(held.ends, from)) { now.set(name, held); continue; }
        const layer: StageLayer = { ...buildBaseLayer({ ...index.input, entities: [...new Set(ends)], ties: near, ...(words === undefined ? {} : { words: { ...words, relations: said } }) }, rung, {
          focus: null, around: [], strands: true, crowds,
        }), strands: true };
        now.set(name, { ends: from, layer });
      }
      return [...now.values()].map((made) => made.layer);
    },
    layer(index, rung, parts) {
      const held = layers.get(rung);
      if (held !== undefined && held.index === index && same(held.parts, parts)) return held.layer;
      let all = hits.get(index); if (all === undefined) { all = []; hits.set(index, all); }
      const k = 1 / rungScale(rung);
      const marks = all[rung] ?? (all[rung] = index.input.world === 'PERSONAL' ? index.input.entities.filter((e) => e.fromRung <= rung).map((e) => personalHit(e, k)) : fieldHits(index.input, rung));
      const place = (l: StageLabel) => index.order.get(l.id.split('#')[0]) ?? 0;
      const labels = parts.flatMap((p) => p.labels).map((label, i) => ({ label, i, at: place(label) })).sort((a, b) => a.at - b.at || a.i - b.i).map((l) => l.label);
      const spans = index.input.track === undefined ? undefined : parts.flatMap((p) => p.spans ?? []);
      const layer: StageLayer = { rung, sprites: [], lines: [], labels, hits: marks, tiles: parts.filter((p) => p.sprites.length > 0 || p.lines.length > 0), ...(spans === undefined ? {} : { spans }) };
      layerDigest(layer);
      layers.set(rung, { index, parts, layer });
      return layer;
    },
  };
}
