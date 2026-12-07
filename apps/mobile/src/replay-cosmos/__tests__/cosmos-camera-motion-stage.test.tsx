// COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7) — the Replay stage's free-camera gesture, driven headlessly:
// a pan moves the camera with the fingers from the camera drawn at its start, a pinch zooms about the fingers, and the
// stage only REPORTS cameras (START / MOVE / END); with no `onCamera` it attaches no gesture at all.
import { cleanup, render } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import type { NasijCamera } from '../../cosmos/core/camera';
import { cameraAt } from '../camera-plan';
import { REPLAY_COSMOS_TEST_ID, REPLAY_PAN_TEST_ID, REPLAY_PINCH_TEST_ID, ReplayCosmosStage, type ReplayCameraPhase } from '../ReplayCosmosStage';
import { buildReplayCosmosTimeline } from '../timeline';
import { sceneOf } from '../__fixtures__/synthetic-history';

const W = 360; const H = 640;
const timeline = (() => {
  const inputs = [1, 2, 3, 4, 5, 6].map((ordinal) => ({ ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: (ordinal - 1) * 4000, availability: { kind: 'RECORDED' as const, atMs: (ordinal - 1) * 4000 + 1500 } }));
  const r = buildReplayCosmosTimeline(inputs, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
  if (!r.ok) throw new Error(r.reason);
  return r.timeline;
})();
const scene = sceneOf(timeline);

afterEach(async () => { await cleanup(); });

describe('the Replay stage\'s free-camera gesture', () => {
  it('a pan reports START from the drawn camera, MOVEs with the fingers, and END', async () => {
    const calls: [NasijCamera, ReplayCameraPhase][] = [];
    const t = 6000;
    await render(<ReplayCosmosStage scene={scene} images={null} t={t} width={W} height={H} onCamera={(c, p) => calls.push([c, p])} />);
    fireGestureHandler(getByGestureTestId(REPLAY_PAN_TEST_ID), [
      { state: State.BEGAN, translationX: 0, translationY: 0 },
      { state: State.ACTIVE, translationX: 0, translationY: 0 },
      { state: State.ACTIVE, translationX: 40, translationY: -20 },
      { state: State.END, translationX: 40, translationY: -20 },
    ]);
    const from = cameraAt(scene.plan, t).camera;
    expect(calls[0]).toEqual([from, 'START']);
    expect(calls.at(-1)![1]).toBe('END');
    const end = calls.at(-1)![0];
    expect(end.scale).toBe(from.scale);
    expect(end.cx).toBeCloseTo(from.cx - 40 / from.scale, 9);
    expect(end.cy).toBeCloseTo(from.cy + 20 / from.scale, 9);
  });

  it('a pinch zooms about the fingers from the reader\'s camera', async () => {
    const calls: [NasijCamera, ReplayCameraPhase][] = [];
    const held = { cx: 0.1, cy: -0.1, scale: 8 };
    await render(<ReplayCosmosStage scene={scene} images={null} t={0} width={W} height={H} view={{ camera: held, anchor: held }} onCamera={(c, p) => calls.push([c, p])} />);
    fireGestureHandler(getByGestureTestId(REPLAY_PINCH_TEST_ID), [
      { state: State.BEGAN, scale: 1, focalX: 100, focalY: 200, numberOfPointers: 2 },
      { state: State.ACTIVE, scale: 1, focalX: 100, focalY: 200, numberOfPointers: 2 },
      { state: State.ACTIVE, scale: 8, focalX: 100, focalY: 200, numberOfPointers: 2 },
      { state: State.END, scale: 8, focalX: 100, focalY: 200, numberOfPointers: 2 },
    ]);
    expect(calls[0]).toEqual([held, 'START']);
    const end = calls.at(-1)![0];
    expect(end.scale).toBeCloseTo(64, 9); // THREAD → SESSION
    // The world point under the fingers stayed under them.
    const under = (c: NasijCamera) => ({ x: (100 - W / 2) / c.scale + c.cx, y: (200 - H / 2) / c.scale + c.cy });
    expect(under(end).x).toBeCloseTo(under(held).x, 9);
    expect(under(end).y).toBeCloseTo(under(held).y, 9);
  });

  it('without onCamera the stage takes no touch (the guided drawing as before)', async () => {
    const view = await render(<ReplayCosmosStage scene={scene} images={null} t={0} width={W} height={H} />);
    expect(view.getByTestId(REPLAY_COSMOS_TEST_ID).props.pointerEvents).toBe('none');
  });
});
