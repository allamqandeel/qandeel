/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7, Work Package B) — the live guided camera in the stage view.
 *
 * The owner is a recording stand-in with the owner's exact seam (as in `cosmos-world-view.test.tsx`), and the canvas is a
 * stand-in that records what the view asks of it (settle, jump, fly) and exposes the gesture callbacks the real canvas
 * would call. Proven: without `guided` nothing changes; with it, a delivery of committed knowledge leads to the owner's
 * own canonical act and then ONE fly to the camera the owner holds (no plain settle cutting it short); the person keeps
 * the camera (a gesture's first touch, a drag's end or any control takes it, and a later delivery waits for the chip,
 * which is shown only while a move waits);
 * the chip plays the waiting move and hides; an open PEEK is reading; only the Session-bound analysis is guided.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';

import { viewportEnvelope } from '../../../map/camera';
import { GUIDED_CAMERA_CHIP_TEST_ID } from '../../camera-motion/GuidedCameraChip';
import type { NasijCamera } from '../../core/camera';
import { compileStage, type Entity } from '../../core/stage';
import { COSMOS_BACK_TEST_ID, COSMOS_OVERVIEW_TEST_ID, CosmosWorldView, type CosmosWorldOwner, type CosmosWorldSnapshot } from '..';
import type { KnowledgeMotionItem } from '../knowledge-motion';

type Call = { kind: string; args: unknown[] };
interface CanvasStandIn { calls: Call[]; props: Record<string, unknown> | null }

jest.mock('../../skia/CosmosCanvas', () => {
  const actual = jest.requireActual('../../skia/CosmosCanvas');
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const standIn: CanvasStandIn = { calls: [], props: null };
  const CosmosCanvas = React.forwardRef((props: Record<string, unknown>, ref) => {
    standIn.props = props;
    React.useImperativeHandle(ref, () => ({
      settleTo: (...args: unknown[]) => { standIn.calls.push({ kind: 'settleTo', args }); },
      jumpTo: (...args: unknown[]) => { standIn.calls.push({ kind: 'jumpTo', args }); },
      flyTo: (...args: unknown[]) => { standIn.calls.push({ kind: 'flyTo', args }); return 2000; },
    }));
    return React.createElement(View, { testID: 'canvas-stand-in' });
  });
  CosmosCanvas.displayName = 'CosmosCanvasStandIn';
  return { ...actual, CosmosCanvas, __standIn: standIn };
});
const canvas = jest.requireMock<{ __standIn: CanvasStandIn }>('../../skia/CosmosCanvas').__standIn;

const GLASS = viewportEnvelope(390, 844, { top: 104, bottom: 220 })!;
const topic = (id: string, x: number, y: number): Entity => ({ id, kind: 'THREAD', x, y, dye: 2, label: id, fromRung: 0 });
/** t1 at the centre, t2 and t4 near it (in view at WORLD); t3 far to the right (off the glass at WORLD). Four: no framing (every third). */
const TOPICS = { 'THREAD:t1': [0, 0], 'THREAD:t2': [60, 40], 'THREAD:t3': [900, 0], 'THREAD:t4': [-40, 70] } as const;
const LIST = compileStage({ world: 'PERSONAL', rungs: 5, focusId: null, rtl: false, entities: Object.entries(TOPICS).map(([id, [x, y]]) => topic(id, x, y)) });

type Act = { kind: string; args: unknown[] };
function fakeOwner(initial: Partial<CosmosWorldSnapshot> = {}) {
  const acts: Act[] = [];
  const listeners = new Set<() => void>();
  let snapshot: CosmosWorldSnapshot = {
    world: 'PERSONAL', status: 'READY', list: LIST, held: [true, true, true, true, true], rungs: 5,
    rung: 0, camera: { cx: 0, cy: 0, scale: 1 }, focusId: null, inspectedId: null, shown: [], worldIndex: null, entityCount: 4, unplaced: [], relations: [], motion: [], ...initial,
  };
  const set = (next: Partial<CosmosWorldSnapshot>) => { snapshot = { ...snapshot, ...next }; for (const l of Array.from(listeners)) l(); };
  const record = (kind: string, ...args: unknown[]) => { acts.push({ kind, args }); };
  const owner: CosmosWorldOwner = {
    getSnapshot: () => snapshot,
    subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    setGlass: () => undefined,
    pan: (released) => { record('pan', released); return true; },
    // The stand-in authority: a step IN named at a topic centres it (the Personal owner's §18 target centring).
    step: (direction, focal, released, aim, named) => {
      record('step', direction, focal, released, aim, named);
      const rung = snapshot.rung + (direction === 'IN' ? 1 : -1);
      if (rung < 0 || rung >= snapshot.rungs) return { applied: false, aboutFingers: false };
      const at = named == null ? null : TOPICS[named as keyof typeof TOPICS];
      set({ rung, camera: at === undefined || at === null ? { ...snapshot.camera, scale: Math.pow(8, rung) } : { cx: at[0], cy: at[1], scale: Math.pow(8, rung) } });
      return { applied: true, aboutFingers: focal !== null };
    },
    tap: (x, y, released) => { record('tap', x, y, released); return 'NONE'; },
    focus: (id) => { record('focus', id); set({ inspectedId: id }); },
    back: () => { record('back'); if (snapshot.rung === 0) return false; set({ rung: snapshot.rung - 1, camera: { ...snapshot.camera, scale: Math.pow(8, snapshot.rung - 1) } }); return true; },
    goTo: (x, y) => { record('goTo', x, y); set({ camera: { ...snapshot.camera, cx: x, cy: y } }); return true; },
    labelOf: (id) => `label:${id}`,
    dispose: () => undefined,
  };
  return { owner, acts, set, snapshot: () => snapshot };
}

let seq = 5000;
const established = (id: string): KnowledgeMotionItem => ({ seq: (seq += 1), id, treatment: 'RESOLVE' });
const mount = async (owner: CosmosWorldOwner, extra: { guided?: boolean; reading?: boolean } = {}) => render(
  <CosmosWorldView owner={owner} world="PERSONAL" language="en" glass={GLASS} worldLabel="Map" zoomInLabel="More" zoomOutLabel="Less" {...extra} />,
);
const flies = () => canvas.calls.filter((c) => c.kind === 'flyTo');
const settlesTo = (camera: NasijCamera) => canvas.calls.filter((c) => c.kind === 'settleTo' && JSON.stringify(c.args[0]) === JSON.stringify(camera));
const cameraActs = (acts: Act[]) => acts.filter((a) => a.kind === 'step' || a.kind === 'goTo' || a.kind === 'pan' || a.kind === 'back');
let view: RenderResult | null = null;
beforeEach(() => { canvas.calls.length = 0; canvas.props = null; });
afterEach(async () => { await cleanup(); view = null; });

describe('CosmosWorldView — the live guided camera (COSMOS-CAMERA-MOTION-UNIFICATION-01)', () => {
  it('without `guided` nothing changes: committed knowledge moves no camera, no chip, no gesture hook', async () => {
    const { owner, acts, set } = fakeOwner();
    view = await mount(owner);
    await act(async () => { set({ motion: [established('THREAD:t3')] }); });
    expect(cameraActs(acts)).toEqual([]);
    expect(flies()).toEqual([]);
    expect(view.queryByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeNull();
    expect(canvas.props?.onGestureStart).toBeUndefined();
    await act(async () => { (canvas.props!.onPanEnd as (c: NasijCamera) => void)({ cx: 5, cy: 0, scale: 1 }); });
    expect(view.queryByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeNull();
  });

  it('a new topic: the owner takes ONE canonical step toward it, and the stage flies to the camera the owner then holds (no settle cuts it short)', async () => {
    const { owner, acts, set, snapshot } = fakeOwner();
    view = await mount(owner, { guided: true });
    await act(async () => { set({ motion: [established('THREAD:t3')] }); });
    const steps = cameraActs(acts);
    expect(steps.map((a) => [a.kind, a.args[0], a.args[4]])).toEqual([['step', 'IN', 'THREAD:t3']]);
    // The focal is the topic as drawn now under the canonical camera; the released camera is the canonical one.
    expect(steps[0].args[2]).toEqual({ cx: 0, cy: 0, scale: 1 });
    expect(snapshot().camera).toEqual({ cx: 900, cy: 0, scale: 8 });
    expect(flies()).toHaveLength(1);
    expect(flies()[0].args[0]).toEqual({ cx: 900, cy: 0, scale: 8 });
    expect(settlesTo({ cx: 900, cy: 0, scale: 8 })).toEqual([]);
    expect(view.queryByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeNull();
  });

  it('knowledge already present when the stage first stood READY is never played', async () => {
    const { owner, acts } = fakeOwner({ motion: [established('THREAD:t3')] });
    view = await mount(owner, { guided: true });
    expect(cameraActs(acts)).toEqual([]);
    expect(flies()).toEqual([]);
  });

  it('a gesture\'s first touch takes the camera (the screen is unchanged by it); a later delivery moves nothing and the chip offers it; the chip plays it and hides', async () => {
    const { owner, acts, set } = fakeOwner();
    view = await mount(owner, { guided: true });
    await act(async () => { (canvas.props!.onGestureStart as () => void)(); });
    expect(view.queryByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeNull();
    await act(async () => { set({ motion: [established('THREAD:t3')] }); });
    expect(cameraActs(acts)).toEqual([]);
    expect(flies()).toEqual([]);
    const chip = view.getByTestId(GUIDED_CAMERA_CHIP_TEST_ID);
    expect(chip.props.accessibilityLabel).toBe('Guided view');
    await act(async () => { fireEvent.press(chip); });
    expect(cameraActs(acts).map((a) => [a.kind, a.args[0], a.args[4]])).toEqual([['step', 'IN', 'THREAD:t3']]);
    expect(flies()).toHaveLength(1);
    expect(view.queryByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeNull();
  });

  it('Back, a drag\'s end and Overview each take the camera before they act; the chip sits in the top row between Back and Overview', async () => {
    const { owner, acts, set } = fakeOwner({ rung: 1, camera: { cx: 0, cy: 0, scale: 8 } });
    view = await mount(owner, { guided: true });
    await act(async () => { fireEvent.press(view!.getByTestId(COSMOS_BACK_TEST_ID)); });
    expect(acts.map((a) => a.kind)).toContain('back');
    acts.length = 0;
    await act(async () => { set({ motion: [established('THREAD:t3')] }); });
    expect(cameraActs(acts)).toEqual([]);
    const row = view.getByTestId(COSMOS_OVERVIEW_TEST_ID).parent!;
    const ids = (row.children as { props: { testID?: string } }[]).map((c) => c.props.testID).filter((id) => id !== undefined);
    expect(ids.indexOf(GUIDED_CAMERA_CHIP_TEST_ID)).toBeGreaterThan(-1);
    expect(ids.indexOf(GUIDED_CAMERA_CHIP_TEST_ID)).toBeLessThan(ids.indexOf(COSMOS_OVERVIEW_TEST_ID));
    expect(ids.indexOf(GUIDED_CAMERA_CHIP_TEST_ID)).toBeGreaterThan(ids.indexOf(COSMOS_BACK_TEST_ID));
    for (const take of [
      async () => { (canvas.props!.onPanEnd as (c: NasijCamera) => void)({ cx: 5, cy: 0, scale: 1 }); },
      async () => { fireEvent.press(view!.getByTestId(COSMOS_OVERVIEW_TEST_ID)); },
    ]) {
      await cleanup();
      const other = fakeOwner();
      view = await mount(other.owner, { guided: true });
      await act(take);
      other.acts.length = 0;
      await act(async () => { other.set({ motion: [established('THREAD:t3')] }); });
      expect(cameraActs(other.acts)).toEqual([]);
      expect(view.getByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeTruthy();
    }
  });

  it('while the person reads (an open PEEK) a move waits for the chip; a tap is not taking the camera', async () => {
    const { owner, acts, set } = fakeOwner();
    view = await mount(owner, { guided: true, reading: true });
    await act(async () => { set({ motion: [established('THREAD:t3')] }); });
    expect(cameraActs(acts)).toEqual([]);
    expect(view.getByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeTruthy();
    await cleanup();
    const reader = fakeOwner();
    view = await mount(reader.owner, { guided: true });
    await act(async () => { (canvas.props!.onTap as (x: number, y: number, c: NasijCamera) => void)(195, 400, { cx: 0, cy: 0, scale: 1 }); });
    reader.acts.length = 0;
    await act(async () => { reader.set({ motion: [established('THREAD:t3')] }); });
    expect(cameraActs(reader.acts).map((a) => a.kind)).toEqual(['step']);
    expect(view.queryByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeNull();
  });

  it('a canonical move from a route the view does not relay (the accessible Map, the PEEK Go to this place) is the person\'s too', async () => {
    const { owner, acts, set } = fakeOwner();
    view = await mount(owner, { guided: true });
    await act(async () => { set({ camera: { cx: 12, cy: 0, scale: 1 } }); });
    expect(view.queryByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeNull();
    await act(async () => { set({ motion: [established('THREAD:t3')] }); });
    expect(cameraActs(acts)).toEqual([]);
    expect(flies()).toEqual([]);
    expect(view.getByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeTruthy();
  });

  it('only the Session-bound Personal analysis is guided: CURRENT, Shared and Public never pass `guided`', () => {
    const src = join(__dirname, '..', '..', '..');
    const lam = readFileSync(join(src, 'integration', 'composition', 'LivingAnalysisMap.tsx'), 'utf8');
    const views = (code: string) => code.match(/<CosmosWorldView\b[^>]*>/gu) ?? [];
    const current = lam.slice(lam.indexOf('function CurrentStage('));
    const session = lam.slice(lam.indexOf('function PersonalStage('), lam.indexOf('function CurrentStage('));
    expect(views(session).filter((tag) => /\bguided\b/u.test(tag))).toHaveLength(1);
    expect(views(current).length).toBeGreaterThan(0);
    for (const tag of views(current)) expect(tag).not.toMatch(/\bguided\b/u);
    for (const file of [join(src, 'shared-world', 'field', 'SharedLivingAnalysis.tsx'), join(src, 'public-world', 'field', 'PublicLivingAnalysis.tsx')]) {
      for (const tag of views(readFileSync(file, 'utf8'))) expect(tag).not.toMatch(/\bguided\b/u);
    }
  });
});

describe('CosmosWorldView — the calm gap (one timer, owned by the view)', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('a delivery during the calm gap waits for the view\'s one timer, the newest replacing the older; nothing moves before it', async () => {
    const { owner, acts, set } = fakeOwner();
    view = await mount(owner, { guided: true });
    await act(async () => { set({ motion: [established('THREAD:t3')] }); });
    expect(flies()).toHaveLength(1);
    acts.length = 0;
    // The fly takes 2000 ms (the stand-in's answer); two more topics arrive during it.
    await act(async () => { set({ rung: 1, camera: { cx: 900, cy: 0, scale: 8 }, motion: [...(owner.getSnapshot().motion ?? []), established('THREAD:t2')] }); });
    await act(async () => { set({ motion: [...(owner.getSnapshot().motion ?? []), established('THREAD:t1')] }); });
    expect(cameraActs(acts)).toEqual([]);
    await act(async () => { jest.advanceTimersByTime(2000 + 2500 - 50); });
    expect(cameraActs(acts)).toEqual([]);
    await act(async () => { jest.advanceTimersByTime(100); });
    // One move, to the newest: at THREAD on t3, t1 is approached by a pan at the same depth.
    expect(cameraActs(acts).map((a) => [a.kind, ...a.args])).toEqual([['goTo', 0, expect.any(Number)]]);
    expect(flies()).toHaveLength(2);
  });

  it('the timer is cleared when the view leaves: nothing plays after unmount', async () => {
    const { owner, acts, set } = fakeOwner();
    view = await mount(owner, { guided: true });
    await act(async () => { set({ motion: [established('THREAD:t3')] }); });
    await act(async () => { set({ rung: 1, camera: { cx: 900, cy: 0, scale: 8 }, motion: [...(owner.getSnapshot().motion ?? []), established('THREAD:t1')] }); });
    acts.length = 0;
    await cleanup();
    view = null;
    jest.advanceTimersByTime(10_000);
    expect(cameraActs(acts)).toEqual([]);
  });
});

describe('R3 WP2 (AM-04) — the conversation returns to a known topic', () => {
  it('the topic it turned to is gone to, with no new knowledge; the topic it was already at when the stage opened is not', async () => {
    const { owner, acts, set, snapshot } = fakeOwner({ attended: 'THREAD:t1' });
    view = await mount(owner, { guided: true });
    expect(cameraActs(acts)).toEqual([]);
    await act(async () => { set({ attended: 'THREAD:t3' }); });
    expect(snapshot()).toMatchObject({ rung: 1, camera: { cx: 900, cy: 0, scale: 8 } });
    expect(flies()).toHaveLength(1);
    await act(async () => { set({ attended: 'THREAD:t3' }); });
    expect(flies()).toHaveLength(1);
  });

  it('a topic not drawn yet is waited for, and gone to when it is', async () => {
    const { owner, acts, set } = fakeOwner({ list: compileStage({ world: 'PERSONAL', rungs: 5, focusId: null, rtl: false, entities: [topic('THREAD:t1', 0, 0)] }) });
    view = await mount(owner, { guided: true });
    await act(async () => { set({ attended: 'THREAD:t3' }); });
    expect(cameraActs(acts)).toEqual([]);
    await act(async () => { set({ list: LIST }); });
    expect(flies()).toHaveLength(1);
  });

  it('the person holds the camera: it is not taken back; the chip offers the way, and only the chip goes', async () => {
    const { owner, acts, set } = fakeOwner();
    view = await mount(owner, { guided: true });
    await act(async () => { (canvas.props!.onGestureStart as () => void)(); });
    await act(async () => { set({ attended: 'THREAD:t3' }); });
    expect(cameraActs(acts)).toEqual([]);
    await act(async () => { fireEvent.press(view!.getByTestId(GUIDED_CAMERA_CHIP_TEST_ID)); });
    expect(flies()).toHaveLength(1);
  });
});

describe('R3 WP2 (AM-02) — where the map opens', () => {
  it('at the topic spoken of last, when it lies off the glass: placed there, not flown, and still guided', async () => {
    const { owner, acts, set, snapshot } = fakeOwner({ opensAt: 'THREAD:t3' });
    view = await mount(owner, { guided: true });
    expect(snapshot().camera).toEqual({ cx: 900, cy: 0, scale: 1 });
    expect(canvas.calls.filter((c) => c.kind === 'jumpTo').map((c) => c.args[0])).toEqual([{ cx: 900, cy: 0, scale: 1 }]);
    expect(flies()).toEqual([]);
    expect(cameraActs(acts)).toHaveLength(1);
    // It is not the person's own move: guidance still answers the next knowledge.
    await act(async () => { set({ motion: [established('THREAD:t1')] }); });
    expect(flies()).toHaveLength(1);
  });

  it('nowhere else: a topic already on the glass, one not drawn, or a camera already held moves nothing', async () => {
    for (const initial of [{ opensAt: 'THREAD:t2' }, { opensAt: 'THREAD:gone' }, { opensAt: null }, { opensAt: 'THREAD:t3', camera: { cx: 40, cy: 0, scale: 1 } }]) {
      const { owner, acts } = fakeOwner(initial);
      view = await mount(owner, { guided: true });
      expect(cameraActs(acts)).toEqual([]);
      await cleanup();
    }
  });
});
