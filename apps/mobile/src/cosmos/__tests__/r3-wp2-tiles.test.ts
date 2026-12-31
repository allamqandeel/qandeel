/**
 * @jest-environment node
 */
// R3 WP2 (AM-01 / AM-02): the parts a large live world is drawn as are, side by side, exactly the whole layer - every light at its own strength, every line,
// every name and every mark to tap - and a part is made again only when something in it, or near enough to change its light, changed.
import { buildBaseLayer, layerDigest, rungScale, strandCrowds, type Entity, type SceneInput, type StageLayer, type StageWords } from '../core/stage';
import { createTileStore, indexOfScene, meets, reachOfTiles, tileSide, tilesIn, type Area } from '../core/tiles';

/** The whole world drawn at once with the relation lines calmed as the parts of a large world calm them (`strand-calm.test.ts`). */
const calmed = (input: SceneInput, rung: number): StageLayer => {
  const at = new Map(input.entities.map((e) => [e.id, e] as const));
  return buildBaseLayer(input, rung, { focus: input.focusId === null ? null : at.get(input.focusId) ?? null, around: [], crowds: strandCrowds(input.ties ?? [], (id) => at.get(id)) });
};

const WHOLE: Area = { minX: -1e5, minY: -1e5, maxX: 1e5, maxY: 1e5 };
const rand = (seed: number) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

function world(topics: number, extra: Partial<SceneInput> = {}, seed = 7): SceneInput {
  const r = rand(seed); const entities: Entity[] = []; const span = Math.sqrt(topics) * 52;
  for (let i = 0; i < topics; i += 1) {
    // A third of the topics crowd in one place: the calm must count light across the squares' edges.
    const dense = i % 3 === 0; const x = dense ? (r() - 0.5) * span * 0.2 : (r() - 0.5) * span; const y = dense ? (r() - 0.5) * span * 0.2 : (r() - 0.5) * span;
    entities.push({ id: `THREAD:t${i}`, kind: 'THREAD', x, y, dye: (i % 8) as Entity['dye'], label: i % 5 === 0 ? null : `موضوع ${i}`, fromRung: 0 });
    for (let n = 0; n < (i === 4 ? 40 : i % 4); n += 1) entities.push({ id: `READING:r${i}-${n}@b${n}`, kind: 'READING', x, y, dye: (i % 8) as Entity['dye'], label: null, hostId: `THREAD:t${i}`, ordinal: n, solid: n % 3 !== 1, fromRung: 1 });
  }
  const ties = Array.from({ length: Math.floor(topics / 2) }, () => ({ a: `THREAD:t${Math.floor(r() * topics)}`, b: `THREAD:t${Math.floor(r() * topics)}` })).filter((t) => t.a !== t.b);
  return { world: 'PERSONAL', rungs: 5, entities, ties, focusId: null, rtl: true, ...extra };
}
const wordsOf = (input: SceneInput): StageWords => {
  const ids = input.entities.filter((e) => e.kind === 'READING').map((e) => e.id.slice(8).split('@')[0]);
  return {
    language: 'ar', sessionRung: 2, fromRung: 3, evidenceRung: 4, relations: ids.slice(1).filter((_, i) => i % 7 === 0).map((id, i) => ({ a: `READING:${id}`, b: `READING:${ids[(i * 13) % ids.length]}` })).filter((t) => t.a !== t.b),
    words: {
      readings: new Map(ids.map((id, i) => [id, { statement: `عبارة ${i}`, qualifier: i % 6 === 0 ? 'بقيد' : null }])), groundings: new Map(ids.filter((_, i) => i % 2 === 0).map((id) => [id, `كلام ${id}`])),
      unclear: new Map(ids.filter((_, i) => i % 5 === 0).map((id) => [id, 'لم يتضح'])), questions: new Map(ids.filter((_, i) => i % 4 === 0).map((id) => [id, 'سؤال'])),
      evidence: new Map(ids.map((id, i) => [id, Array.from({ length: i % 3 }, (_, n) => ({ role: n === 0 ? 'SUPPORTING' : 'CHALLENGING', text: `دليل ${n}` }))])),
    } as never,
  };
};
const round = (v: number) => Math.round(v * 1e7) / 1e7;
const lights = (layers: readonly StageLayer[]) => layers.flatMap((l) => Array.from({ length: l.sprites.length / 7 }, (_, i) => l.sprites.slice(i * 7, i * 7 + 7).map(round).join(','))).sort();
const lines = (layers: readonly StageLayer[]) => layers.flatMap((l) => l.lines.flatMap((set) => {
  const out: string[] = [];
  for (let i = 0; i < set.data.length; i += 1 + set.data[i] * 2) out.push(`${set.tint}:${set.alpha}:${set.width}:${set.data.slice(i, i + 1 + set.data[i] * 2).map(round).join(',')}`);
  return out;
})).sort();
const tiled = (input: SceneInput, rung: number, area: Area, store = createTileStore()) => {
  const index = indexOfScene(input);
  const strands = store.strands(index, rung, area);
  return store.layer(index, rung, [...(strands === null ? [] : [strands]), ...tilesIn(index, rung, area).map((key) => store.make(index, key))]);
};

describe('the parts of a large world', () => {
  const plain = world(260);
  const reading = plain.entities.find((e) => e.kind === 'READING' && e.ordinal === 1)!.id;
  it.each([
    ['as it rests', plain], ['a topic selected, marks tracked', { ...plain, focusId: 'THREAD:t9', track: new Set(['THREAD:t9', 'THREAD:t30', reading, `TIE:${plain.ties![0].a}|${plain.ties![0].b}`]) }],
    ['its words said', { ...plain, words: wordsOf(plain) }], ['a conclusion selected, its evidence shown', { ...plain, words: wordsOf(plain), focusId: reading }],
  ])('together are exactly the whole layer at every step: %s', (_name, input) => {
    for (let rung = 0; rung < 5; rung += 1) {
      const whole = calmed(input, rung); const parts = tiled(input, rung, WHOLE);
      expect(lights(parts.tiles!)).toEqual(lights([whole]));
      expect(lines(parts.tiles!)).toEqual(lines([whole]));
      expect(parts.hits).toEqual(whole.hits);
      expect(parts.labels).toEqual(whole.labels);
      expect((parts.spans ?? []).map((s) => s.id).sort()).toEqual((whole.spans ?? []).map((s) => s.id).sort());
    }
  });

  it('nothing that reaches the glass is left out of what is prepared for it', () => {
    const input = { ...plain, words: wordsOf(plain) }; const r = rand(3); const missing: string[] = [];
    const wholes = [0, 1, 2, 3, 4].map((rung) => calmed(input, rung));
    for (let n = 0; n < 40; n += 1) {
      const rung = n % 5; const k = 1 / rungScale(rung); const near = input.entities[Math.floor(r() * input.entities.length)];
      const area: Area = { minX: near.x - 206 * k, maxX: near.x + 206 * k, minY: near.y - 457 * k, maxY: near.y + 457 * k };
      const whole = wholes[rung]; const kept = new Set(lights(tiled(input, rung, area).tiles!));
      for (let i = 0; i < whole.sprites.length; i += 7) {
        const [x, y, d] = whole.sprites.slice(i, i + 3);
        if (!meets(area, { minX: x - d / 2, maxX: x + d / 2, minY: y - d / 2, maxY: y + d / 2 })) continue;
        const light = whole.sprites.slice(i, i + 7).map(round).join(','); if (!kept.has(light)) missing.push(light);
      }
    }
    expect(missing).toEqual([]);
  });

  it('a change makes again only the parts it touches; the same world makes nothing', () => {
    const store = createTileStore(); const before = tiled(plain, 0, WHOLE, store);
    const again = tiled({ ...plain, entities: [...plain.entities] }, 0, WHOLE, store);
    expect(again.tiles!.every((t) => before.tiles!.includes(t))).toBe(true);
    const at = plain.entities.findIndex((e) => e.id === 'THREAD:t1'); const moved = [...plain.entities]; moved[at] = { ...moved[at], label: 'اسم جديد' };
    const after = tiled({ ...plain, entities: moved }, 0, WHOLE, store);
    const made = after.tiles!.filter((t) => !before.tiles!.includes(t));
    expect(made.length).toBeGreaterThan(0);
    expect(made.length).toBeLessThanOrEqual(5); // its own square, and those its light reaches (its lines are one more part)
    expect(layerDigest(after)).not.toBe(layerDigest(before));
    // A topic gone (forgotten, withheld) is in no part, no name and no tap.
    const gone = tiled({ ...plain, entities: plain.entities.filter((e) => e.id !== 'THREAD:t1') }, 0, WHOLE, store);
    expect(gone.labels.some((l) => l.id === 'THREAD:t1') || gone.hits.some((h) => h.id === 'THREAD:t1')).toBe(false);
  });

  it('what is drawn stays small however large the world is, and every mark can still be tapped', () => {
    const big = world(5000, {}, 11); const index = indexOfScene(big);
    const area: Area = { minX: 600, maxX: 1012, minY: 300, maxY: 1215 };
    const near = tiled(big, 0, area); const whole = calmed(big, 0);
    const count = (l: readonly StageLayer[]) => l.reduce((n, t) => n + t.sprites.length / 7, 0);
    expect(count(near.tiles!)).toBeLessThan(count([whole]) / 4);
    expect(near.hits).toHaveLength(5000);
    expect(reachOfTiles(index, 0)).toBeLessThan(tileSide(0));
  });
});
