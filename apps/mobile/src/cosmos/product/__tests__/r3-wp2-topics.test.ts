/**
 * @jest-environment node
 */
// R3 WP2 (AM-06): a topic is found by its name as it is read, every topic can be reached, and a touch between two is not guessed.
import { compileStage, type Entity } from '../../core/stage';
import { betweenHits, nearestHit } from '../owner-core';
import { foldName, topicIndexOf, type CosmosTopic } from '../topics';

const topic = (id: string, name: string | null): CosmosTopic => ({ id, name, x: 0, y: 0 });

describe('finding a topic', () => {
  const index = topicIndexOf([topic('a', 'أزمة العمل'), topic('b', 'العلاقة مع أحمد'), topic('c', null), topic('d', 'My Work'), topic('e', 'ضغط العمل الجديد')]);
  it('reads one name the same however it is written', () => {
    expect(foldName('أَزْمَة')).toBe(foldName('ازمه'));
    expect(foldName('مـــال')).toBe(foldName('مال'));
    expect(index.find('احمد').map((t) => t.id)).toEqual(['b']);
    expect(index.find('العلاقه').map((t) => t.id)).toEqual(['b']);
    expect(index.find('work').map((t) => t.id)).toEqual(['d']);
    expect(index.find('العمل ضغط').map((t) => t.id)).toEqual(['e']);
    expect(index.find('لا شيء')).toEqual([]);
  });
  it('an empty question reaches every topic, the unnamed ones last', () => {
    expect(index.find('  ')).toHaveLength(5);
    expect(index.find('').at(-1)!.id).toBe('c');
  });
  it('5,000 names are searched well within a keystroke', () => {
    const many = topicIndexOf(Array.from({ length: 5000 }, (_, i) => topic(`t${i}`, `موضوع رقم ${i} عن العمل`)));
    const at = performance.now();
    for (const asked of ['4', '49', '499', '4999']) expect(many.find(asked).length).toBeGreaterThan(0);
    expect((performance.now() - at) / 4).toBeLessThan(50);
  });
});

describe('a touch between two topics', () => {
  const view = { width: 412, height: 915, focusX: 206, focusY: 457 }; const camera = { cx: 0, cy: 0, scale: 1 };
  const at = (id: string, x: number): Entity => ({ id, kind: 'THREAD', x, y: 0, dye: 0, label: id, fromRung: 0 });
  const stage = compileStage({ world: 'PERSONAL', rungs: 5, entities: [at('THREAD:a', -16), at('THREAD:b', 16), at('THREAD:far', 150)], focusId: null, rtl: true });
  it('names neither in the middle, and the right one on each', () => {
    expect(betweenHits(stage, 0, camera, view, 206, 457)).toBe(true);
    expect(betweenHits(stage, 0, camera, view, 206 - 16, 457)).toBe(false);
    expect(nearestHit(stage, 0, camera, view, 206 - 16, 457)).toBe('THREAD:a');
    expect(betweenHits(stage, 0, camera, view, 206 + 150, 457)).toBe(false);
    expect(betweenHits(stage, 0, camera, view, 206, 700)).toBe(false);
  });
  it('a touch on a drawn name (aimed at its own centre) is that topic, however near the next one stands', () => {
    const near = compileStage({ world: 'PERSONAL', rungs: 5, entities: [at('THREAD:a', 0), at('THREAD:b', 4)], focusId: null, rtl: true });
    expect(betweenHits(near, 0, camera, view, 206, 457)).toBe(false);
    expect(nearestHit(near, 0, camera, view, 206, 457)).toBe('THREAD:a');
  });
  it('the reading stop parts them', () => { expect(betweenHits(stage, 0, { ...camera, scale: 1.85 }, view, 206 - 16 * 1.85, 457)).toBe(false); });
  it('at the last depth there is nowhere closer, so the nearest is opened', () => { expect(betweenHits(stage, 4, { cx: 0, cy: 0, scale: 1 }, view, 206, 457)).toBe(false); });
});
