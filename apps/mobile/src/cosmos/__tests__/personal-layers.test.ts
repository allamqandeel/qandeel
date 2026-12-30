/**
 * R3 WP1 (QAN-BL-VOICE-24, the map's part): a Personal rung is prepared once, and only when what it draws changed — and it
 * draws exactly what the five whole compilations drew. The reference is `compileStage`, unchanged.
 */
import { createPersonalLayers, personalDrawList } from '../core/adapters';
import * as stage from '../core/stage';
import { compileStage, type AttentionMark, type Entity, type SceneInput, type StageLayer } from '../core/stage';

function scene(seed: number, topics: number, over: Partial<SceneInput> = {}): SceneInput {
  let state = seed;
  const rnd = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const entities: Entity[] = [];
  for (let i = 0; i < topics; i += 1) {
    const x = (rnd() - 0.5) * 900; const y = (rnd() - 0.5) * 900; const dye = Math.floor(rnd() * 8) as Entity['dye'];
    entities.push({ id: `THREAD:t${i}`, kind: 'THREAD', x, y, dye, label: i % 3 === 0 ? null : `موضوع ${i}`, fromRung: 0 });
    for (let j = 0; j < i % 4; j += 1) entities.push({ id: `READING:r${i}-${j}@b${j}`, kind: 'READING', x, y, dye, label: null, hostId: `THREAD:t${i}`, ordinal: j, solid: j !== 1, fromRung: 3 });
  }
  return { world: 'PERSONAL', rungs: 5, entities, ties: [{ a: 'THREAD:t0', b: 'THREAD:t1' }], focusId: null, fringe: 2, rtl: true, ...over };
}
const mark = (subjectKey: string, entityId: string | null): AttentionMark => ({ subjectKey, label: subjectKey, entityId, confidence: 'HIGH' });
const rungs = (input: SceneInput) => [input, input, null, input, input];

describe('a Personal rung draws what the whole compilation drew', () => {
  const cases: Record<string, SceneInput> = {
    plain: scene(3, 40), one: scene(5, 1), empty: scene(7, 0), focused: scene(11, 24, { focusId: 'THREAD:t4' }),
    'a selected Reading': scene(11, 24, { focusId: 'READING:r3-1@b1' }),
    attention: scene(13, 30, { attention: [mark('a', 'THREAD:t2'), mark('b', null), mark('c', 'READING:r3-0@b0')] }),
    'attention in a close view': scene(13, 30, { attention: [mark('b', null)], attentionAbout: { x: 4, y: 5, fromRung: 1 } }),
    tracked: scene(17, 30, { track: new Set(['THREAD:t2', 'TIE:THREAD:t0|THREAD:t1', 'READING:r3-0@b0']) }),
  };
  it.each(Object.keys(cases))('%s', (name) => {
    const input = cases[name]!;
    const { list, held } = personalDrawList(rungs(input));
    const whole = compileStage(input);
    expect(held).toEqual([true, true, false, true, true]);
    list.layers.forEach((layer, rung) => expect(layer).toEqual(rung === 2 ? { rung, sprites: [], lines: [], labels: [], hits: [] } : whole.layers[rung]));
    expect({ bounds: list.bounds, fringe: list.fringe }).toEqual({ bounds: whole.bounds, fringe: whole.fringe });
  });
});

describe('a kept rung', () => {
  const contexts = [0, 1, 2, 3, 4].map((rung) => ({ rung }));
  let built: jest.SpyInstance;
  beforeEach(() => { built = jest.spyOn(stage, 'buildBaseLayer'); });
  afterEach(() => { built.mockRestore(); });
  const draw = (layers: ReturnType<typeof createPersonalLayers>, input: SceneInput, from: readonly unknown[] = contexts) =>
    personalDrawList([input, input, input, input, input], layers((rung) => [from[rung], null])).list;
  const same = (list: { layers: readonly StageLayer[] }, input: SceneInput) => expect(list.layers).toEqual(compileStage(input).layers);

  it('is not built again for the same source; attention is laid over it, and withdrawn from it, without rebuilding', () => {
    const layers = createPersonalLayers();
    const plain = scene(3, 30);
    const first = draw(layers, plain);
    expect(built).toHaveBeenCalledTimes(5);
    const called = { ...plain, attention: [mark('a', 'THREAD:t2'), mark('b', null)] };
    const during = draw(layers, called);
    const after = draw(layers, { ...plain });
    expect(built).toHaveBeenCalledTimes(5);
    after.layers.forEach((layer, rung) => expect(layer).toBe(first.layers[rung]));
    expect(after.digest).toBe(first.digest);
    expect(during.digest).not.toBe(first.digest);
    same(during, called);
    same(after, plain);
  });

  it('is built again alone when one read changes', () => {
    const layers = createPersonalLayers();
    const input = scene(3, 30);
    draw(layers, input);
    built.mockClear();
    draw(layers, input, contexts.map((c, rung) => (rung === 3 ? { rung } : c)));
    expect(built.mock.calls.map(([, rung]) => rung)).toEqual([3]);
  });

  it('drops the spans of a motion that ended without rebuilding, and rebuilds for a mark it never recorded', () => {
    const layers = createPersonalLayers();
    const input = scene(17, 30);
    draw(layers, { ...input, track: new Set(['THREAD:t2', 'THREAD:t3']) });
    built.mockClear();
    const fewer = { ...input, track: new Set(['THREAD:t3']) };
    same(draw(layers, fewer), fewer);
    same(draw(layers, input), input);
    expect(built).not.toHaveBeenCalled();
    const newer = { ...input, track: new Set(['THREAD:t5']) };
    same(draw(layers, newer), newer);
    expect(built).toHaveBeenCalled();
  });
});
