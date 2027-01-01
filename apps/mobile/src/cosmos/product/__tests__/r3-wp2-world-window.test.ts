/**
 * @jest-environment node
 */
// R3 WP2 (AM-02 / AM-04): the drawing of a large world is ready on the glass at once, ahead of the camera a little later, and along a journey before it is
// taken; nothing is lost by moving, and a small world is not divided.
import type { NasijCamera } from '../../core/camera';
import { rungScale, type Entity, type SceneInput, type StageLayer } from '../../core/stage';
import { createWorldWindow, WHOLE_UP_TO } from '../world-window';

const GLASS = { width: 412, height: 915, focusX: 206, focusY: 457 };
function scene(topics: number): SceneInput {
  const side = Math.ceil(Math.sqrt(topics));
  const entities: Entity[] = Array.from({ length: topics }, (_, i) => ({ id: `THREAD:t${i}`, kind: 'THREAD' as const, x: ((i % side) - side / 2) * 52, y: (Math.floor(i / side) - side / 2) * 52, dye: (i % 8) as Entity['dye'], label: `t${i}`, fromRung: 0 }));
  return { world: 'PERSONAL', rungs: 5, entities, focusId: null, rtl: true };
}
/** A window whose waiting work is run by hand, a slice at a time. */
function windowOf() {
  let waiting: (() => void) | null = null; let grown = 0; let clock = 0;
  const world = createWorldWindow({ onGrown: () => { grown += 1; }, now: () => (clock += 3), later: (run) => { waiting = run; return () => { waiting = null; }; } });
  world.setGlass(GLASS);
  const slice = () => { const run = waiting; waiting = null; run?.(); return run !== null; };
  return { world, slice, all: () => { let n = 0; while (slice()) { n += 1; if (n > 5000) throw new Error('never settles'); } return n; }, grown: () => grown };
}
/** The topics whose own core is prepared at that rung. */
const ready = (layer: StageLayer): Set<string> => new Set((layer.tiles ?? []).flatMap((t) => t.hits.map((h) => h.id)));
const onGlass = (s: SceneInput, c: NasijCamera): string[] => s.entities.filter((e) => Math.abs(e.x - c.cx) * c.scale <= 206 && Math.abs(e.y - c.cy) * c.scale <= 457).map((e) => e.id);

describe('the window on a large world', () => {
  const big = scene(5000);
  it('a small world is drawn whole; a large one never waits for what is on the glass', () => {
    const { world, slice } = windowOf();
    world.look({ cx: 0, cy: 0, scale: 1 });
    expect(world.layer(scene(WHOLE_UP_TO), 0)).toBeNull();
    const first = world.layer(big, 0)!;
    for (const id of onGlass(big, { cx: 0, cy: 0, scale: 1 })) expect(ready(first).has(id)).toBe(true);
    expect(ready(first).size).toBeLessThan(1200);
    expect(first.hits).toHaveLength(5000);
    expect(slice()).toBe(true);
  });

  it('a finger that keeps dragging finds each next glass prepared before it comes to it', () => {
    const { world, all } = windowOf(); const at = { cx: -1200, cy: -1200, scale: 1 };
    world.look(at); for (let r = 0; r < 5; r += 1) world.layer(big, r); all();
    for (let n = 0; n < 40; n += 1) {
      at.cx += 120; at.cy += n % 3 === 0 ? 90 : 0; // about a third of a glass, as the canvas tells it
      const before = ready(world.layer(big, 0)!); // what is prepared BEFORE this movement is told
      for (const id of onGlass(big, at)) expect(before.has(id)).toBe(true);
      world.look({ ...at }); world.layer(big, 0); all();
    }
  });

  it('the next step in, anywhere on the glass, and every step out are prepared while the camera rests', () => {
    const { world, all } = windowOf(); const at = { cx: 300, cy: 200, scale: 8 };
    world.look(at); for (let r = 0; r < 5; r += 1) world.layer(big, r); all();
    expect(world.settled()).toBe(true);
    for (const id of onGlass(big, at)) for (const rung of [1, 2]) expect(ready(world.layer(big, rung)!).has(id)).toBe(true);
    for (const id of onGlass(big, { ...at, scale: 1 })) expect(ready(world.layer(big, 0)!).has(id)).toBe(true);
  });

  it('a journey is told it may leave only when all it will pass, and where it arrives, is prepared', () => {
    const { world, all } = windowOf(); world.look({ cx: -1500, cy: -1500, scale: 1 });
    for (let r = 0; r < 5; r += 1) world.layer(big, r); all();
    const way = [{ cx: -1500, cy: -1500, scale: 1 }, { cx: 0, cy: 0, scale: 0.15 }, { cx: 1500, cy: 1500, scale: 1 }, { cx: 1500, cy: 1500, scale: rungScale(2) }];
    let left = false;
    expect(world.cover(way, () => { left = true; for (const c of way) { const r = Math.max(0, Math.round(Math.log(c.scale) / Math.log(8))); const has = ready(world.layer(big, r)!); for (const id of onGlass(big, c)) expect(has.has(id)).toBe(true); } })).toBe('PREPARING');
    expect(left).toBe(false); all(); expect(left).toBe(true);
    expect(world.cover(way)).toBe('READY');
    world.cover([]); world.layer(big, 0); all();
    expect(ready(world.layer(big, 0)!).size).toBeLessThan(2200); // the way is let go once it is behind
    expect(windowOf().world.cover(way, () => { throw new Error('nothing to wait for'); })).toBe('WHOLE');
  });

  it('a slice does a few parts and gives the phone back; when it has all it stops', () => {
    const { world, all, grown } = windowOf(); world.look({ cx: 0, cy: 0, scale: 1 });
    for (let r = 0; r < 5; r += 1) world.layer(big, r);
    expect(all()).toBeGreaterThan(3);
    const before = grown(); all(); world.look({ cx: 0, cy: 0, scale: 1 }); all();
    expect(grown()).toBe(before);
  });
});
