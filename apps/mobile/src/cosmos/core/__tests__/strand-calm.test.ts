/**
 * @jest-environment node
 */
// R3 WP2 (AM-01): many relation lines never cover the topics, none is left out, and an ordinary world is drawn as it was.
import { buildBaseLayer, strandCalmOf, strandCrowds, tieSpanId, type Entity, type SceneInput, type Tie } from '../stage';
import { createTileStore, indexOfScene } from '../tiles';

const topic = (id: string, x: number, y: number): Entity => ({ id, kind: 'THREAD', x, y, dye: 1, label: id, fromRung: 0 });
/** `n` lines side by side between two columns, `gap` points apart. */
const world = (n: number, gap: number, focusId: string | null = null): SceneInput => {
  const entities: Entity[] = []; const ties: Tie[] = [];
  for (let i = 0; i < n; i += 1) { entities.push(topic(`a${i}`, 0, i * gap), topic(`b${i}`, 640, i * gap)); ties.push({ a: `a${i}`, b: `b${i}` }); }
  return { world: 'PERSONAL', rungs: 5, entities, ties, focusId, rtl: true };
};
const ALL = { minX: -9e3, minY: -9e3, maxX: 9e3, maxY: 9e3 };
const fine = (s: SceneInput, rung = 0) => createTileStore().strands(indexOfScene(s), rung, ALL).flatMap((part) => part.lines).filter((l) => l.width === 1.3);
const curves = (lines: readonly { readonly data: readonly number[] }[]) => lines.reduce((sum, l) => sum + l.data.length / 39, 0);

it('few lines keep all their light; more of them share it, and every one is drawn', () => {
  expect([0, 1, 6].map(strandCalmOf)).toEqual([1, 1, 1]);
  expect(strandCalmOf(40) * 40).toBeLessThan(8);
  const few = fine(world(6, 80)); const many = fine(world(192, 2));
  expect(few.map((l) => l.alpha)).toEqual([0.95]);
  expect(Math.max(...many.map((l) => l.alpha))).toBeLessThan(0.5);
  expect([curves(few), curves(many)]).toEqual([6, 192]);
});

it('a world drawn whole - a small one, every Replay and its video - is not calmed', () => {
  expect(buildBaseLayer(world(192, 2), 0).lines.map((l) => l.alpha)).toEqual([0.22, 0.95]);
});

it('closer in, where they part, they shine again; the chosen topic\'s own always do', () => {
  const near = fine(world(192, 2), 1);
  expect(near.map((l) => l.alpha)).toContain(0.95);
  const chosen = fine(world(192, 2, 'a100'));
  expect(chosen.find((l) => l.alpha === 0.95)!.data).toHaveLength(39);
});

it('the crowd is the whole world\'s, whatever part is drawn; a line that passes a part by is not drawn in it', () => {
  const s = world(192, 2); const index = indexOfScene(s);
  const crowds = strandCrowds(s.ties!, (id) => index.byId.get(id));
  expect(crowds.get(tieSpanId('a100', 'b100'))).toBeGreaterThan(20);
  const store = createTileStore();
  const part = store.strands(index, 0, { minX: 300, minY: 0, maxX: 310, maxY: 4 });
  expect(part).toHaveLength(1);
  expect(part[0].lines.every((l) => l.alpha < 0.5)).toBe(true);
  // The groups near a place are kept as they are when the camera goes on: nothing of them is made again.
  expect(store.strands(index, 0, { minX: 300, minY: 40, maxX: 330, maxY: 60 })[0]).toBe(part[0]);
  // a long slope whose box covers the area, but which never comes near it
  const slope = indexOfScene({ ...s, entities: [topic('p', 0, 0), topic('q', 4000, 4000)], ties: [{ a: 'p', b: 'q' }] });
  expect(createTileStore().strands(slope, 0, { minX: 3000, minY: 100, maxX: 3100, maxY: 200 })).toEqual([]);
});
