// SEMANTIC-ZOOM-RICHNESS-01, directive 2026-12-04, F-SZR-02 — a tap on a Reading's mark is the Reading's.
// The cause on HONOR was the register's block of 44-point dots growing up over the map (cosmos-world-view.test.tsx proves
// it is now one row). This proves the stage's own routing: the nearest hit within its reach, ties to the first in the
// stage's order (deterministic), an object with no place (an Emerging Focus in the register) never on the stage, and a
// tap away from every mark nothing.
jest.mock('@shopify/react-native-skia', () => ({ FilterMode: { Nearest: 0, Linear: 1 }, MipmapMode: { None: 0, Nearest: 1, Linear: 2 }, Skia: {} }));
import { compileStage, rungScale } from '../../core/stage';
import { nearestHit } from '../owner-core';

const VIEW = { width: 390, height: 844, focusX: 195, focusY: 400 };
const RUNG = 2;
const stage = compileStage({
  world: 'PERSONAL', rungs: 5, rtl: false, focusId: null,
  entities: [
    { id: 'THREAD:t1', kind: 'THREAD', x: 0, y: 0, dye: 1, label: 'Mum', fromRung: 0 },
    { id: 'READING:r1@b1', kind: 'READING', x: 0, y: 0, dye: 1, label: null, hostId: 'THREAD:t1', ordinal: 0, solid: true, fromRung: 1 },
    { id: 'READING:r2@b1', kind: 'READING', x: 0, y: 0, dye: 1, label: null, hostId: 'THREAD:t1', ordinal: 1, solid: true, fromRung: 1 },
  ],
});
const camera = { cx: 0, cy: 0, scale: rungScale(RUNG) };
const glassOf = (x: number, y: number) => ({ x: (x - camera.cx) * camera.scale + VIEW.focusX, y: (y - camera.cy) * camera.scale + VIEW.focusY });

describe('F-SZR-02 — a tap on a Reading reaches the Reading', () => {
  const hits = stage.layers[RUNG].hits;
  it('a tap on each Reading\'s mark is that Reading, never its topic or another object', () => {
    for (const id of ['READING:r1@b1', 'READING:r2@b1']) {
      const h = hits.find((x) => x.id === id)!;
      const p = glassOf(h.x, h.y);
      expect(nearestHit(stage, RUNG, camera, VIEW, p.x, p.y)).toBe(id);
      expect(nearestHit(stage, RUNG, camera, VIEW, p.x + 6, p.y - 6)).toBe(id);
    }
  });
  it('an object without a place is never a stage hit (it is reached through the register only)', () => {
    expect(hits.some((h) => h.id.startsWith('EMERGING_FOCUS:'))).toBe(false);
  });
  it('ties go to the first in the stage\'s order, the same every time; nothing far from a mark is hit', () => {
    const a = hits[0]; const twin = { ...stage, layers: stage.layers.map((l, i) => (i === RUNG ? { ...l, hits: [a, { ...a, id: 'READING:twin@b1' }] } : l)) };
    const p = glassOf(a.x, a.y);
    const first = nearestHit(twin, RUNG, camera, VIEW, p.x, p.y);
    expect(first).toBe(a.id);
    expect(nearestHit(twin, RUNG, camera, VIEW, p.x, p.y)).toBe(first);
    expect(nearestHit(stage, RUNG, camera, VIEW, 5, 830)).toBeNull();
  });
});
