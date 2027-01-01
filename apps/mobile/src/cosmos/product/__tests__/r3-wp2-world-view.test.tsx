/**
 * R3 WP2 (AM-04 / AM-06) — reaching a topic, in the stage view: the reading stop inside the first depth, a touch between two
 * topics, the search, and a far place flown to once its way is prepared. The canvas is a recording stand-in and the owner a
 * stand-in of the owner's own seam, as in `cosmos-world-view-guided.test.tsx`.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';

import { viewportEnvelope } from '../../../map/camera';
import type { NasijCamera } from '../../core/camera';
import { compileStage, type Entity } from '../../core/stage';
import { COSMOS_BACK_TEST_ID, COSMOS_FIND_TEST_ID, COSMOS_FINDER_TEST_ID, CosmosWorldView, type CosmosTapResult, type CosmosWorldOwner, type CosmosWorldSnapshot } from '..';
import { READING_STOP } from '../CosmosWorldView';

type Call = { kind: string; args: unknown[] };
interface CanvasStandIn { calls: Call[]; props: Record<string, unknown> | null }
jest.mock('../../skia/CosmosCanvas', () => {
  const actual = jest.requireActual('../../skia/CosmosCanvas');
  const React = jest.requireActual<typeof import('react')>('react');
  const standIn: CanvasStandIn = { calls: [], props: null };
  const CosmosCanvas = React.forwardRef((props: Record<string, unknown>, ref) => {
    standIn.props = props;
    const note = (kind: string) => (...args: unknown[]) => { standIn.calls.push({ kind, args }); return 2000; };
    React.useImperativeHandle(ref, () => ({ settleTo: note('settleTo'), jumpTo: note('jumpTo'), flyTo: note('flyTo') }));
    return null;
  });
  CosmosCanvas.displayName = 'CosmosCanvasStandIn';
  return { ...actual, CosmosCanvas, __standIn: standIn };
});
const canvas = jest.requireMock<{ __standIn: CanvasStandIn }>('../../skia/CosmosCanvas').__standIn;

const GLASS = viewportEnvelope(390, 844, { top: 104, bottom: 220 })!;
const PLACES = { 'THREAD:t1': [0, 0, 'العمل'], 'THREAD:t2': [34, 0, 'المال'], 'THREAD:lone': [300, 300, 'السفر'], 'THREAD:far': [9000, -4000, 'الدراسة'] } as const;
const topics = Object.entries(PLACES).map(([id, [x, y, name]]) => ({ id, x, y, name }));
const LIST = compileStage({ world: 'PERSONAL', rungs: 5, focusId: null, rtl: true, entities: topics.map((t): Entity => ({ id: t.id, kind: 'THREAD', x: t.x, y: t.y, dye: 2, label: t.name, fromRung: 0 })) });

function fakeOwner(options: { cover?: CosmosWorldOwner['cover']; tap?: CosmosTapResult } = {}) {
  const acts: Call[] = [];
  const listeners = new Set<() => void>();
  let snapshot: CosmosWorldSnapshot = {
    world: 'PERSONAL', status: 'READY', list: LIST, held: null, rungs: 5, rung: 0, camera: { cx: 0, cy: 0, scale: 1 }, focusId: null, inspectedId: null,
    shown: topics, worldIndex: null, entityCount: topics.length, unplaced: [], relations: [],
  };
  const set = (next: Partial<CosmosWorldSnapshot>) => { snapshot = { ...snapshot, ...next }; for (const l of Array.from(listeners)) l(); };
  const owner: CosmosWorldOwner = {
    getSnapshot: () => snapshot, subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; }, setGlass: () => undefined,
    pan: (to) => { acts.push({ kind: 'pan', args: [to] }); set({ camera: { ...snapshot.camera, cx: to.cx, cy: to.cy } }); return true; },
    step: (direction, ...rest) => {
      acts.push({ kind: 'step', args: [direction, ...rest] });
      const rung = snapshot.rung + (direction === 'IN' ? 1 : -1);
      if (rung < 0) return { applied: false, aboutFingers: false };
      set({ rung, camera: { ...snapshot.camera, scale: Math.pow(8, rung) } });
      return { applied: true, aboutFingers: true };
    },
    tap: () => options.tap ?? 'NONE',
    focus: (id) => { acts.push({ kind: 'focus', args: [id] }); set({ inspectedId: id }); },
    back: () => false,
    goTo: (x, y) => { acts.push({ kind: 'goTo', args: [x, y] }); set({ camera: { ...snapshot.camera, cx: x, cy: y } }); return true; },
    labelOf: (id) => id, topics: () => topics, dispose: () => undefined, ...(options.cover === undefined ? {} : { cover: options.cover }),
  };
  return { owner, acts, set, snapshot: () => snapshot };
}
let go: ((id: string) => void) | null = null;
const mount = async (owner: CosmosWorldOwner) => render(
  <CosmosWorldView owner={owner} world="PERSONAL" language="ar" glass={GLASS} worldLabel="Map" zoomInLabel="More" zoomOutLabel="Less" registerGo={(next) => { go = next; }} />,
);
const last = () => canvas.calls.at(-1)!;
const pinch = (direction: 'IN' | 'OUT' | null, scale: number, cx = 0, cy = 0) => act(async () => {
  (canvas.props!.onPinchEnd as (...a: unknown[]) => void)(direction, 195, (104 + 844 - 220) / 2, { cx, cy, scale }, null);
});
beforeEach(() => { canvas.calls.length = 0; canvas.props = null; go = null; });
afterEach(async () => { await cleanup(); jest.useRealTimers(); });

describe('the reading stop inside the first depth (D2)', () => {
  it('a small pinch where topics crowd rests nearer, at the same depth; the next goes to the second depth; Back leaves it', async () => {
    const { owner, acts, snapshot } = fakeOwner();
    const view = await mount(owner);
    await pinch('IN', 1.3);
    expect(acts.filter((a) => a.kind === 'step')).toEqual([]);
    expect(snapshot()).toMatchObject({ rung: 0, camera: { scale: 1 } }); // nothing canonical is nearer: no sixth depth
    expect((last().args[0] as NasijCamera).scale).toBe(READING_STOP);
    await act(async () => { fireEvent.press(view.getByTestId(COSMOS_BACK_TEST_ID)); });
    expect((last().args[0] as NasijCamera).scale).toBe(1);
    await pinch('IN', 1.3); await pinch('IN', READING_STOP * 1.3);
    expect(snapshot().rung).toBe(1);
    expect((last().args[0] as NasijCamera).scale).toBe(8);
  });
  it('a wide pinch, and a small one where topics stand apart, take the depth step they always took', async () => {
    for (const [scale, x, y] of [[2.4, 0, 0], [1.3, 300, 300]] as const) {
      const { owner, snapshot } = fakeOwner();
      await mount(owner); await pinch('IN', scale, x, y);
      expect(snapshot().rung).toBe(1);
      await cleanup();
    }
  });
  it('drawn before the second depth begins to show', () => { expect(Math.log(READING_STOP) / Math.log(8)).toBeLessThan(0.3); });
});

it('a touch between two topics opens neither: the map comes closer, then closer again', async () => {
  const { owner, acts, snapshot } = fakeOwner({ tap: 'BETWEEN' });
  await mount(owner);
  const tap = () => act(async () => { (canvas.props!.onTap as (...a: unknown[]) => void)(200, 360, { cx: 0, cy: 0, scale: 1 }); });
  await tap();
  expect((last().args[0] as NasijCamera).scale).toBe(READING_STOP);
  await tap();
  expect(snapshot().rung).toBe(1);
  expect(acts.some((a) => a.kind === 'focus')).toBe(false);
});

describe('going to a topic', () => {
  it('is found by its name, on the phone, and its real place is flown to and opened', async () => {
    const { owner, acts, snapshot } = fakeOwner();
    const view = await mount(owner);
    await act(async () => { fireEvent.press(view.getByTestId(COSMOS_FIND_TEST_ID)); });
    await act(async () => { fireEvent.changeText(view.getByTestId(`${COSMOS_FINDER_TEST_ID}:field`), 'الدراسه'); });
    expect(view.queryByTestId(`${COSMOS_FINDER_TEST_ID}:topic:THREAD:t1`)).toBeNull();
    await act(async () => { fireEvent.press(view.getByTestId(`${COSMOS_FINDER_TEST_ID}:topic:THREAD:far`)); });
    expect(acts.map((a) => a.kind)).toEqual(['goTo', 'focus']);
    expect(snapshot().inspectedId).toBe('THREAD:far');
    expect(last()).toMatchObject({ kind: 'flyTo', args: [{ cx: 9000, cy: -4000, scale: 1 }, expect.anything()] });
    expect(view.queryByTestId(COSMOS_FINDER_TEST_ID)).toBeNull();
  });
  it('waits until its way is prepared, and the person\'s touch meanwhile keeps the camera', async () => {
    let ready: (() => void) | undefined; let way: readonly NasijCamera[] = [];
    const { owner, acts } = fakeOwner({ cover: (cameras, done) => { if (done !== undefined) { ready = done; way = cameras; } return 'PREPARING'; } });
    await mount(owner);
    await act(async () => { go!('THREAD:far'); });
    expect(acts).toEqual([]);
    expect(way.at(0)).toMatchObject({ cx: 0, cy: 0 });
    expect(way.at(-1)!.cx).toBeCloseTo(9000, 3);
    await act(async () => { ready!(); });
    expect(last().kind).toBe('flyTo');
    acts.length = 0; canvas.calls.length = 0;
    await act(async () => { go!('THREAD:t1'); });
    await act(async () => { (canvas.props!.onPanEnd as (c: NasijCamera) => void)({ cx: 40, cy: 0, scale: 1 }); });
    await act(async () => { ready!(); });
    expect(acts.map((a) => a.kind)).toEqual(['pan']);
    expect(canvas.calls.some((c) => c.kind === 'flyTo')).toBe(false);
  });
  it('a far canonical move (a return) in a world drawn by its parts is flown, not swept; in a small one it settles as before', async () => {
    for (const [answer, kind] of [['READY', 'flyTo'], ['WHOLE', 'settleTo']] as const) {
      const { owner, set } = fakeOwner({ cover: () => answer });
      await mount(owner);
      await act(async () => { set({ camera: { cx: 9000, cy: -4000, scale: 1 } }); });
      expect(last().kind).toBe(kind);
      await cleanup();
    }
  });
});
