// COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7, Work Package B) — the live canvas's guided fly. Headless: the
// two runtimes are one and an animation lands at once (jest.setup), so the per-frame path evaluation is not exercised
// here (the UI-thread reaction is a no-op in Jest); what is asserted is where the fly starts and lands, how it is
// registered with the host (aimed once, settled once), and that the person always wins: a gesture's first touch stops it,
// a settle replaces it, Reduce Motion makes it a jump. A test that needs a fly IN FLIGHT holds the timing's completion.

import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { createRef } from 'react';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { guidedDurationFor, guidedPath } from '../camera-motion/path';
import type { NasijCamera } from '../core/camera';
import { compileStage } from '../core/stage';
import { CosmosCanvas, GUIDED_FLY_MAX_MS, type CosmosCanvasHandle } from '../skia/CosmosCanvas';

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

type Timing = (to: number, config?: unknown, done?: (finished?: boolean) => void) => number;
const reanimated = jest.requireMock<{ withTiming: Timing; useSharedValue: <T>(initial: T) => { get(): T; set(next: T): void; modify?: (fn: (value: T) => T) => void } }>('react-native-reanimated');
const landsAtOnce = reanimated.withTiming;
/** Completions held back: the animation is "in flight" until the test lets them run. */
let held: ((finished?: boolean) => void)[] = [];
const holdCompletions = () => { reanimated.withTiming = (to, _config, done) => { if (done !== undefined) held.push(done); return to; }; };
beforeAll(() => {
  const boxed = reanimated.useSharedValue;
  reanimated.useSharedValue = <T,>(initial: T) => { const box = boxed(initial); box.modify ??= (fn) => box.set(fn(box.get())); return box; };
});

const W = 390; const H = 844; const FOCUS_Y = H / 2;
const HOME: NasijCamera = { cx: 0, cy: 0, scale: 1 };
const TARGET: NasijCamera = { cx: 120, cy: -40, scale: 8 };
const STAGE = compileStage({ world: 'PERSONAL', rungs: 5, entities: [], focusId: null, rtl: false });
const close = (a: NasijCamera, b: NasijCamera) => Math.abs(a.cx - b.cx) < 1e-6 && Math.abs(a.cy - b.cy) < 1e-6 && Math.abs(a.scale - b.scale) < 1e-9;

let view: RenderResult | null = null;
let settled: NasijCamera[] = [];
let pans: NasijCamera[] = [];
let gestures = 0;
const handle = createRef<CosmosCanvasHandle>();

const mount = async () => {
  settled = []; pans = []; gestures = 0; held = [];
  view = await render(
    <CosmosCanvas
      ref={handle} world="PERSONAL" stage={STAGE} held={null} rung={0} rtl={false} initialCamera={HOME} mode="FULL" drift={false}
      onPanEnd={(camera) => { pans.push(camera); }} onGestureStart={() => { gestures += 1; }}
      onPinchEnd={() => undefined} onTap={() => undefined} onSettled={(camera) => { settled.push(camera); }}
      accessibilityLabel="The world · test" zoomInLabel="in" zoomOutLabel="out" onZoomIn={() => undefined} onZoomOut={() => undefined}
      labelOf={() => ''} onActivate={() => undefined}
    />,
  );
  await act(async () => { fireEvent(view!.getByLabelText('The world · test'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: W, height: H } } }); });
  settled = [];
};
/** A drag of (dx, dy); its end reports the presentation camera (a zero drag reports where the camera is). */
const drag = async (dx = 0, dy = 0) => {
  await act(async () => {
    fireGestureHandler(getByGestureTestId('cosmos-pan'), [
      { state: State.BEGAN, translationX: 0, translationY: 0, changeX: 0, changeY: 0 },
      { state: State.ACTIVE, translationX: 0, translationY: 0, changeX: 0, changeY: 0 },
      { state: State.ACTIVE, translationX: dx, translationY: dy, changeX: dx, changeY: dy },
      { state: State.END, translationX: dx, translationY: dy, changeX: 0, changeY: 0 },
    ]);
  });
  return pans[pans.length - 1];
};
afterEach(async () => { reanimated.withTiming = landsAtOnce; await cleanup(); view = null; });

describe('the guided fly (Live)', () => {
  it('travels from where the camera is to the target, in the path\'s own time (1.8 s … 3 s), and settles there once', async () => {
    await mount();
    let ms = 0;
    await act(async () => { ms = handle.current!.flyTo(TARGET, FOCUS_Y); });
    expect(ms).toBe(Math.min(GUIDED_FLY_MAX_MS, guidedDurationFor(guidedPath({ width: W, height: H }, HOME, TARGET).S)));
    expect(ms).toBeGreaterThanOrEqual(1800);
    expect(ms).toBeLessThanOrEqual(GUIDED_FLY_MAX_MS);
    expect(settled).toHaveLength(1);
    expect(close(settled[0], TARGET)).toBe(true);
    expect(close(await drag(), TARGET)).toBe(true);
  });

  it('a fixed duration is honoured; already there, it is instant', async () => {
    await mount();
    let ms = 0;
    await act(async () => { ms = handle.current!.flyTo(TARGET, FOCUS_Y, { durationMs: 2400 }); });
    expect(ms).toBe(2400);
    await act(async () => { ms = handle.current!.flyTo(TARGET, FOCUS_Y); });
    expect(ms).toBe(0);
    expect(settled.map((c) => close(c, TARGET))).toEqual([true, true]);
  });

  it('Reduce Motion: the fly is a jump (instant, exactly the target)', async () => {
    (globalThis as { __QANDEEL_TEST_REDUCED_MOTION__?: boolean }).__QANDEEL_TEST_REDUCED_MOTION__ = true;
    try {
      await mount();
      let ms = -1;
      await act(async () => { ms = handle.current!.flyTo(TARGET, FOCUS_Y); });
      expect(ms).toBe(0);
      expect(close(settled[0], TARGET)).toBe(true);
      expect(close(await drag(), TARGET)).toBe(true);
    } finally {
      (globalThis as { __QANDEEL_TEST_REDUCED_MOTION__?: boolean }).__QANDEEL_TEST_REDUCED_MOTION__ = false;
    }
  });

  it('a gesture\'s first touch stops a fly in flight where it is: the host is told, the fly never lands, the drag is the person\'s', async () => {
    await mount();
    holdCompletions();
    await act(async () => { handle.current!.flyTo(TARGET, FOCUS_Y); });
    expect(settled).toHaveLength(0);
    const released = await drag(30, 0);
    expect(gestures).toBe(1);
    // Where the fly stood (its start: no frame advanced it here), moved by the drag only.
    expect(close(released, { cx: HOME.cx - 30, cy: HOME.cy, scale: HOME.scale })).toBe(true);
    // The held completion arrives late: it lands nothing and reports nothing.
    await act(async () => { for (const done of held.splice(0)) done(true); });
    expect(settled).toHaveLength(0);
    expect(close(await drag(), released)).toBe(true);
  });

  it('a settle replaces a fly in flight: only the settle lands', async () => {
    await mount();
    holdCompletions();
    await act(async () => { handle.current!.flyTo(TARGET, FOCUS_Y); });
    const other: NasijCamera = { cx: -50, cy: 20, scale: 1 };
    await act(async () => { handle.current!.settleTo(other, FOCUS_Y); });
    await act(async () => { for (const done of held.splice(0)) done(true); });
    expect(settled).toHaveLength(1);
    expect(close(settled[0], other)).toBe(true);
    reanimated.withTiming = landsAtOnce;
    expect(close(await drag(), other)).toBe(true);
  });

  it('a settle to the same target while the fly is in flight lets the fly finish (the host\'s own rule)', async () => {
    await mount();
    holdCompletions();
    await act(async () => { handle.current!.flyTo(TARGET, FOCUS_Y); });
    await act(async () => { handle.current!.settleTo(TARGET, FOCUS_Y); });
    await act(async () => { for (const done of held.splice(0)) done(true); });
    expect(settled).toHaveLength(1);
    expect(close(settled[0], TARGET)).toBe(true);
  });
});
