/**
 * LIVE-KNOWLEDGE-MOTION-01 — the canvas plays an item once, and never one it was mounted with.
 *
 * The Skia elements are plain views here (as in `label-anchor.test.tsx`), so what is checked is WHICH draws the canvas
 * mounts: a mark is drawn on its own (one more atlas draw per rung it is on) only while it is to be played. An item
 * already present at mount — a return to the Map, a remount — is not; Shared and Public never are.
 */
import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';

import { compileStage, type SceneInput } from '../core/stage';
import { CosmosCanvas, type CanvasMotionItem } from '../skia/CosmosCanvas';

jest.mock('@shopify/react-native-skia', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const element = (name: string) => {
    const Component = ({ children }: { children?: unknown }) => React.createElement(View, { skiaElement: name } as object, (children ?? null) as never);
    Component.displayName = name;
    return Component;
  };
  const disposable = () => ({ dispose: () => undefined });
  const builder = () => { const b: Record<string, unknown> = { build: disposable, dispose: () => undefined }; for (const m of ['moveTo', 'lineTo', 'close']) b[m] = () => b; return b; };
  const image = { width: () => 1024, height: () => 1024, dispose: () => undefined };
  return {
    Canvas: element('Canvas'), Fill: element('Fill'), Group: element('Group'), Path: element('Path'), Rect: element('Rect'), RadialGradient: element('RadialGradient'),
    LinearGradient: element('LinearGradient'), ImageShader: element('ImageShader'), Atlas: element('Atlas'),
    FilterMode: { Nearest: 0, Linear: 1 }, MipmapMode: { None: 0, Nearest: 1, Linear: 2 },
    useImage: () => image,
    Skia: { XYWHRect: disposable, RSXform: disposable, PathBuilder: { Make: builder } },
  };
});
beforeAll(() => {
  const reanimated = jest.requireMock<{ useSharedValue: <T>(initial: T) => { get(): T; set(next: T): void; modify?: (fn: (value: T) => T) => void } }>('react-native-reanimated');
  const boxed = reanimated.useSharedValue;
  reanimated.useSharedValue = <T,>(initial: T) => { const box = boxed(initial); box.modify ??= (fn) => box.set(fn(box.get())); return box; };
});
afterEach(cleanup);

const TOPIC = 'THREAD:t1';
const READING = 'READING:r1@b1';
const scene: SceneInput = {
  world: 'PERSONAL', rungs: 5, focusId: null, fringe: 0, rtl: false, track: new Set([TOPIC, READING]),
  entities: [
    { id: TOPIC, kind: 'THREAD', x: 0, y: 0, dye: 2, label: 'work', fromRung: 0 },
    // A second topic, so that no rung's shared drawing is emptied by a mark drawn on its own.
    { id: 'THREAD:t2', kind: 'THREAD', x: 30, y: 22, dye: 5, label: 'sleep', fromRung: 0 },
    { id: READING, kind: 'READING', x: 0, y: 0, dye: 2, label: null, hostId: TOPIC, ordinal: 0, solid: true, fromRung: 1 },
  ],
};
const STAGE = compileStage(scene);
const HOME = { cx: 0, cy: 0, scale: 1 };

function canvas(world: 'PERSONAL' | 'PUBLIC', motion: readonly CanvasMotionItem[], stage = STAGE) {
  return (
    <CosmosCanvas
      world={world} stage={stage} held={null} rung={0} rtl={false} initialCamera={HOME} mode="FULL" drift={false}
      onPanEnd={() => undefined} onPinchEnd={() => undefined} onTap={() => undefined}
      accessibilityLabel="world" zoomInLabel="in" zoomOutLabel="out" onZoomIn={() => undefined} onZoomOut={() => undefined}
      labelOf={() => ''} onActivate={() => undefined} motion={motion}
    />
  );
}
const atlases = (view: RenderResult) => (JSON.stringify(view.toJSON()).match(/"skiaElement":"Atlas"/gu) ?? []).length;
async function mount(world: 'PERSONAL' | 'PUBLIC', motion: readonly CanvasMotionItem[]) {
  const view = await render(canvas(world, motion));
  await act(async () => { fireEvent(view.getByLabelText('world'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } }); });
  return view;
}

describe('LIVE-KNOWLEDGE-MOTION-01 — the canvas', () => {
  it('an item present at mount is complete: nothing is drawn on its own (a return to the Map replays nothing)', async () => {
    // One atlas draw per rung, exactly as without motion.
    const view = await mount('PERSONAL', [{ seq: 1, id: TOPIC, treatment: 'RESOLVE' }]);
    expect(atlases(view)).toBe(STAGE.layers.length);
  });

  it('a new item is drawn on its own on each rung it is on; a host-only item stops above its `below`', async () => {
    const view = await mount('PERSONAL', []);
    const plain = atlases(view);
    await act(async () => { view.rerender(canvas('PERSONAL', [{ seq: 1, id: READING, treatment: 'RESOLVE' }])); });
    // The Reading is drawn from the THREAD rung on: four rungs.
    expect(atlases(view)).toBe(plain + 4);
    await act(async () => { view.rerender(canvas('PERSONAL', [{ seq: 1, id: READING, treatment: 'RESOLVE' }, { seq: 2, id: TOPIC, treatment: 'REVISE', below: 1 }])); });
    // The topic's host indication is on the WORLD rung only.
    expect(atlases(view)).toBe(plain + 5);
  });

  it('D-MOTION-01: a growing host draws its own light once more, on the WORLD rung only; a correcting host does not', async () => {
    const view = await mount('PERSONAL', []);
    const plain = atlases(view);
    await act(async () => { view.rerender(canvas('PERSONAL', [{ seq: 1, id: TOPIC, treatment: 'GROW', below: 1 }])); });
    // On its own on the WORLD rung (one atlas draw), and its own light once more over it (one more): nowhere else.
    expect(atlases(view)).toBe(plain + 2);
    await act(async () => { view.rerender(canvas('PERSONAL', [{ seq: 1, id: TOPIC, treatment: 'GROW', below: 1 }, { seq: 2, id: TOPIC, treatment: 'REVISE', below: 1 }])); });
    // The newest item of a mark is the one drawn: the correction, with no added light.
    expect(atlases(view)).toBe(plain + 1);
  });

  it('Shared and Public are never given motion, whatever they are passed', async () => {
    const view = await mount('PUBLIC', []);
    const plain = atlases(view);
    await act(async () => { view.rerender(canvas('PUBLIC', [{ seq: 1, id: TOPIC, treatment: 'RESOLVE' }])); });
    expect(atlases(view)).toBe(plain);
  });

  it('K-1.2 authorization lost while an item plays: the mark leaves the stage, and nothing of it is drawn on its own', async () => {
    const view = await mount('PERSONAL', []);
    await act(async () => { view.rerender(canvas('PERSONAL', [{ seq: 1, id: READING, treatment: 'RESOLVE' }])); });
    expect(atlases(view)).toBe(STAGE.layers.length + 4);
    // The next stage no longer discloses the Reading (a refusal, a revoked authorization): its item is still retained,
    // but it has no span to draw, so the rung is drawn exactly as without motion.
    const without = compileStage({ ...scene, entities: scene.entities.filter((e) => e.id !== READING) });
    await act(async () => { view.rerender(canvas('PERSONAL', [{ seq: 1, id: READING, treatment: 'RESOLVE' }], without)); });
    expect(atlases(view)).toBe(without.layers.length);
  });

  it('§7.2 a number the canvas already holds is never played, whatever mark it names: the owners\' ONE sequence is what keeps new knowledge new', async () => {
    const view = await mount('PERSONAL', [{ seq: 1, id: TOPIC, treatment: 'RESOLVE' }]);
    const plain = atlases(view);
    // A per-owner count restarting at 1 under the same canvas would be taken for played…
    await act(async () => { view.rerender(canvas('PERSONAL', [{ seq: 1, id: READING, treatment: 'RESOLVE' }])); });
    expect(atlases(view)).toBe(plain);
    // …while the next number of the one sequence is played.
    await act(async () => { view.rerender(canvas('PERSONAL', [{ seq: 2, id: READING, treatment: 'RESOLVE' }])); });
    expect(atlases(view)).toBe(plain + 4);
  });

  it('F4 the onset: the clock of a new item starts only after the looks of its marks run on the UI thread (none of the pass is skipped)', async () => {
    // As in Reanimated 4, a derived value's UI-thread mapper is started from the component's own PASSIVE effect; the
    // canvas's own mock computes values in place, so the start is logged here beside it. The clock start is the one
    // UI call that carries the items' numbers.
    const React = jest.requireActual<typeof import('react')>('react');
    const reanimated = jest.requireMock<{ useDerivedValue: (fn: () => unknown) => unknown }>('react-native-reanimated');
    const worklets = jest.requireMock<{ scheduleOnUI: (fn: (...a: unknown[]) => void, ...a: unknown[]) => void }>('react-native-worklets');
    const derived = reanimated.useDerivedValue;
    const toUI = worklets.scheduleOnUI;
    const log: string[] = [];
    // Started once, when the value's component mounts (its inputs here are stable shared values).
    function useLoggedDerivedValue(fn: () => unknown): unknown { React.useEffect(() => { log.push('mapper'); }, []); return derived(fn); }
    reanimated.useDerivedValue = useLoggedDerivedValue;
    worklets.scheduleOnUI = (fn, ...a) => { if (Array.isArray(a[0]) && (a[0] as unknown[]).includes(7)) log.push('clock'); toUI(fn, ...a); };
    try {
      const view = await mount('PERSONAL', []);
      log.length = 0;
      await act(async () => { view.rerender(canvas('PERSONAL', [{ seq: 7, id: TOPIC, treatment: 'REVISE' }])); });
      expect(log.filter((e) => e === 'clock')).toHaveLength(1);
      // The marks' looks were started first, and nothing of this commit starts after the clock.
      expect(log.indexOf('clock')).toBeGreaterThan(0);
      expect(log.lastIndexOf('mapper')).toBeLessThan(log.indexOf('clock'));
    } finally {
      reanimated.useDerivedValue = derived;
      worklets.scheduleOnUI = toUI;
    }
  });
});
