// RECOVERY-01 Task 11 (Product Owner, 2026-12-14: the world's visual calm, Android and iOS, at any number of topics) — the
// contracts of `calmCrowdedLight` (stage.ts). Synthetic topics only: the ids say so.
//
//  - A topic with no neighbour is drawn exactly as alone: a sparse world is unchanged, at any count.
//  - In a crowd only diffuse light (fibres, puff, halo) is calmed, and only ever down: every sprite keeps its place, size,
//    kind, tint and turn; every core, spark and mote, every hairline, label, hit and span is unchanged; nothing is removed.
//  - The summed light of a crowd is bounded however many topics there are, and never falls as topics are added.
//  - The call's attention glow is never calmed. Public and Shared are not touched (their golden pins, attention-marks.test).
//  - The work grows linearly with the sprites.

import { compileStage, CROWD_CALM, crowdCalmOf, calmCrowdedLight, SPRITE, SPRITE_STRIDE, type Dye, type Entity, type SceneInput, type Stage } from '../core/stage';

const RUNGS = 5;
const DIFFUSE = new Set<number>([SPRITE.FIBRE_A, SPRITE.FIBRE_B, SPRITE.FIBRE_C, SPRITE.PUFF, SPRITE.HALO]);

/** `n` synthetic topics on a golden-angle disk of radius `r` (FAR points), each with `readings` Readings from THREAD. */
function topics(n: number, r: number, readings = 0): Entity[] {
  const out: Entity[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = i * 2.39996; const d = r * Math.sqrt((i + 0.5) / n);
    const id = `THREAD:synthetic-${i}`; const x = Math.cos(a) * d; const y = Math.sin(a) * d; const dye = (i % 8) as Dye;
    out.push({ id, kind: 'THREAD', x, y, dye, label: `Synthetic topic ${i + 1}`, fromRung: 0 });
    for (let o = 0; o < readings; o += 1) out.push({ id: `READING:synthetic-${i}-${o}@b${o}`, kind: 'READING', x, y, dye, label: null, hostId: id, ordinal: o, solid: o % 3 !== 2, fromRung: 1 });
  }
  return out;
}
const scene = (entities: Entity[], extra: Partial<SceneInput> = {}): SceneInput => ({ world: 'PERSONAL', rungs: RUNGS, entities, focusId: null, rtl: false, ...extra });
const quads = (sprites: readonly number[]) => { const out: number[][] = []; for (let i = 0; i < sprites.length; i += SPRITE_STRIDE) out.push(sprites.slice(i, i + SPRITE_STRIDE)); return out; };

/** The stage each topic would draw ALONE, its sprites concatenated in the compiled order (topics draw independently). */
function alone(entities: Entity[]): Stage['layers'][number]['sprites'][] {
  const threads = entities.filter((e) => e.kind === 'THREAD');
  return Array.from({ length: RUNGS }, (_u, rung) => threads.flatMap((t) => [...compileStage(scene(entities.filter((e) => e.id === t.id || e.hostId === t.id))).layers[rung]!.sprites]));
}

describe('RECOVERY-01 Task 11 — the Personal world calms crowded light', () => {
  it('the factor: 1 with no neighbour, falling with the crowd, and the summed light of n stacked topics bounded and never falling', () => {
    expect(crowdCalmOf(0)).toBe(1);
    let last = 1; let lastSum = 1;
    for (let n = 2; n <= 10_000; n += n < 50 ? 1 : 97) {
      const f = crowdCalmOf(n - 1); const sum = n * f;
      expect(f).toBeLessThan(last); last = f;
      expect(sum).toBeGreaterThanOrEqual(lastSum - 1e-12); lastSum = sum; // adding a topic never darkens the crowd
      expect(sum).toBeLessThanOrEqual(Math.sqrt(CROWD_CALM.knee) + 1e-9); // and never whitens it past the bound
    }
    expect(lastSum).toBeGreaterThan(Math.sqrt(CROWD_CALM.knee) * 0.99);
  });

  it('a sparse world - topics wider apart than a nebula - is drawn exactly as each topic alone, at 4, 22 and 500 topics', () => {
    for (const n of [4, 22, 500]) {
      const entities = topics(n, 900 * Math.sqrt(n), 3);
      const stage = compileStage(scene(entities));
      const ref = alone(entities);
      stage.layers.forEach((layer, rung) => expect([...layer.sprites]).toEqual(ref[rung]));
    }
  });

  it('a crowd: only diffuse light changes, only downward; places, sizes, kinds, tints, turns, cores, lines, labels and hits stay', () => {
    for (const [n, r] of [[22, 150], [100, 150], [500, 300]] as const) {
      const entities = topics(n, r, 4);
      const stage = compileStage(scene(entities));
      const ref = alone(entities);
      let calmed = 0;
      stage.layers.forEach((layer, rung) => {
        const got = quads(layer.sprites); const want = quads(ref[rung]!);
        expect(got.length).toBe(want.length);
        got.forEach((g, i) => {
          const w = want[i]!;
          expect([g[0], g[1], g[2], g[3], g[4], g[6]]).toEqual([w[0], w[1], w[2], w[3], w[4], w[6]]);
          if (DIFFUSE.has(g[3]!)) { expect(g[5]!).toBeLessThanOrEqual(w[5]!); if (g[5]! < w[5]!) calmed += 1; }
          else expect(g[5]).toBe(w[5]);
        });
        // Lines, labels and hits do not depend on the light at all.
        const solo = entities.filter((e) => e.kind === 'THREAD').map((t) => compileStage(scene(entities.filter((e) => e.id === t.id || e.hostId === t.id))).layers[rung]!);
        expect(layer.labels.map((l) => l.id).sort()).toEqual(solo.flatMap((s) => s.labels.map((l) => l.id)).sort());
        expect(layer.hits.length).toBe(solo.reduce((a, s) => a + s.hits.length, 0));
      });
      expect(calmed).toBeGreaterThan(0);
    }
  });

  it('every rung of the five is calmed by the same rule, and a tracked mark keeps its span (knowledge motion)', () => {
    const entities = topics(60, 150, 5);
    const threads = entities.filter((e) => e.kind === 'THREAD'); const reading = entities.find((e) => e.kind === 'READING')!;
    const track = new Set([threads[0]!.id, threads[1]!.id, reading.id]);
    const plain = compileStage(scene(entities));
    const tracked = compileStage(scene(entities, { track }));
    expect(plain.layers).toHaveLength(RUNGS);
    plain.layers.forEach((layer, rung) => {
      expect([...tracked.layers[rung]!.sprites]).toEqual([...layer.sprites]);
      for (const span of tracked.layers[rung]!.spans ?? []) expect(span.sprites[1]).toBeGreaterThanOrEqual(span.sprites[0]);
    });
    expect(tracked.layers[0]!.spans?.map((s) => s.id).sort()).toEqual([threads[0]!.id, threads[1]!.id].sort());
    expect(tracked.layers[1]!.spans?.map((s) => s.id).sort()).toEqual([...track].sort());
  });

  it('the call\'s attention glow keeps its full light in a crowd', () => {
    const entities = topics(80, 150);
    const target = entities[5]!.id;
    const stage = compileStage(scene(entities, { attention: [{ subjectKey: 'synthetic', label: 'Synthetic', entityId: target, confidence: 'HIGH' }] }));
    const last = quads(stage.layers[0]!.sprites).at(-1)!;
    expect(last[3]).toBe(SPRITE.PUFF);
    expect(last[5]).toBeCloseTo(0.28, 6);
  });

  it('Public and Shared are not calmed: a crowded entry draws exactly what it draws alone', () => {
    for (const [world, kind] of [['PUBLIC', 'EXPERIENCE'], ['SHARED', 'PLACE']] as const) {
      const entities = topics(60, 150).map((e, i) => ({ ...e, id: `synthetic-${i}`, kind, label: null }));
      const input = (list: Entity[]): SceneInput => ({ world, rungs: 3, entities: list, focusId: null, rtl: false });
      const crowded = compileStage(input(entities)).layers[0]!.sprites;
      const each = entities.flatMap((e) => [...compileStage(input([e])).layers[0]!.sprites]);
      expect([...crowded]).toEqual(each);
    }
  });

  it('the work grows linearly, runs once per compiled stage (never per frame), and costs a fraction of the compile', () => {
    const sprites = (n: number) => { const s: number[] = []; for (const e of topics(n, 30 * Math.sqrt(n))) s.push(e.x, e.y, 300, SPRITE.FIBRE_A, e.dye, 0.95, 0, e.x, e.y, 47, SPRITE.HALO, e.dye, 0.7, 0); return s; };
    const best = (run: () => void) => { let t = Infinity; for (let k = 0; k < 3; k += 1) { const t0 = performance.now(); run(); t = Math.min(t, performance.now() - t0); } return t; };
    const time = (n: number) => { const base = sprites(n); return best(() => calmCrowdedLight(base.slice())); };
    time(200);
    const small = time(500); const large = time(8_000);
    expect(large).toBeLessThan(Math.max(small, 1) * 16 * 4); // linear with room for noise; quadratic would be x256
    // On a whole Personal world of 500 topics with six Readings each (five rungs), the calm is a fraction of compiling it.
    const input = scene(topics(500, 600, 6));
    const compile = best(() => compileStage(input));
    const layers = compileStage(input).layers.map((l) => [...l.sprites]);
    const calm = best(() => { for (const l of layers) calmCrowdedLight(l.slice()); });
    expect(calm).toBeLessThan(compile * 0.5);
  });
});
