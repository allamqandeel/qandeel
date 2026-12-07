/**
 * REPLAY-COSMOS-01 — the in-app drawing of a Replay's COSMOS stage at scoped presentation time t: `replayCosmosFrame`
 * in a `<Canvas>`, the same element tree the video export renders offscreen.
 *
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7): the reader may explore the moment's knowledge with a free
 * camera — one or two fingers pan, a pinch zooms about the fingers through the five depths (`free-camera.ts`). The
 * gesture only REPORTS a camera (`onCamera`: START, MOVE, END); the world holds it as presentation state and hands it
 * back as `view`, drawn by `replayCosmosViewFrame` (the same knowledge at t, the reader's camera and label anchor).
 * Nothing the reader does moves or rewrites the guided plan, the timeline or the knowledge, and none of it reaches the
 * export. Without `onCamera` no gesture is attached (the stage is exactly the guided drawing it was).
 */
import { Canvas } from '@shopify/react-native-skia';
import { useLayoutEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import type { NasijCamera } from '../cosmos/core/camera';
import { cameraAt } from './camera-plan';
import { replayCosmosFrame, replayCosmosViewFrame, type ReplayCameraView, type ReplayCosmosScene, type ReplayFrameImages } from './frame';
import { panCamera, pinchCamera, replayFreeView } from './free-camera';

export const REPLAY_COSMOS_TEST_ID = 'qandeel-replay-cosmos';
/** The free camera's gestures carry test identifiers so headless tests can drive them (no runtime effect). */
export const REPLAY_PAN_TEST_ID = 'qandeel-replay-pan';
export const REPLAY_PINCH_TEST_ID = 'qandeel-replay-pinch';

export type ReplayCameraPhase = 'START' | 'MOVE' | 'END';

const ORIGIN: NasijCamera = { cx: 0, cy: 0, scale: 1 };

/**
 * One camera through the pan and the pinch together (as the live canvas): START with the first finger's gesture, END
 * with the last. Held for the stage's life, so a gesture object made again (a new frame size) continues the same touch;
 * `sync` keeps it on the camera drawn now and the latest `onCamera` (after each commit, never during render).
 */
class FreeTouch {
  private drawn: NasijCamera = ORIGIN;
  private report: ((camera: NasijCamera, phase: ReplayCameraPhase) => void) | undefined;
  private live: NasijCamera | null = null;
  private active = 0;
  private pinching = false;
  private base = 1;
  private fx = 0;
  private fy = 0;

  sync(drawn: NasijCamera, report: ((camera: NasijCamera, phase: ReplayCameraPhase) => void) | undefined): void {
    this.drawn = drawn; this.report = report;
  }

  begin(): void {
    if (this.active === 0) { this.live = this.drawn; this.report?.(this.live, 'START'); }
    this.active += 1;
  }

  pan(dx: number, dy: number): void {
    // While two fingers pinch, the midpoint's travel is the pinch's own (below); counting it here too would move twice.
    if (this.live === null || this.pinching) return;
    this.move(panCamera(this.live, dx, dy));
  }

  pinchStart(focalX: number, focalY: number): void {
    this.begin();
    this.pinching = true; this.base = this.live?.scale ?? 1; this.fx = focalX; this.fy = focalY;
  }

  pinch(frame: ReturnType<typeof replayFreeView>, focalX: number, focalY: number, scale: number, pointers: number): void {
    // Android reports one more update through the first finger's lift whose focal is the finger still down: not a midpoint.
    if (this.live === null || pointers < 2 || !(scale > 0)) return;
    this.move(pinchCamera(this.live, frame, this.fx, this.fy, focalX, focalY, this.base * scale));
    this.fx = focalX; this.fy = focalY;
  }

  pinchEnd(): void { this.pinching = false; this.finish(); }

  finish(): void {
    this.active = Math.max(0, this.active - 1);
    if (this.active > 0 || this.live === null) return;
    this.report?.(this.live, 'END');
    this.live = null;
  }

  private move(next: NasijCamera): void { this.live = next; this.report?.(next, 'MOVE'); }
}

export function ReplayCosmosStage({ scene, images, t, width, height, accessibilityLabel, view = null, onCamera }: {
  readonly scene: ReplayCosmosScene; readonly images: ReplayFrameImages | null; readonly t: number;
  readonly width: number; readonly height: number; readonly accessibilityLabel?: string;
  /** Task 7: the camera the reader holds (null: the guided camera's). */
  readonly view?: ReplayCameraView | null;
  /** Task 7: where the reader's pan / pinch puts the camera (absent: no gesture). */
  readonly onCamera?: (camera: NasijCamera, phase: ReplayCameraPhase) => void;
}) {
  // The camera drawn now: where a gesture starts from.
  const shown = view === null ? cameraAt(scene.plan, t).camera : view.camera;
  const [touch] = useState(() => new FreeTouch());
  useLayoutEffect(() => { touch.sync(shown, onCamera); });
  const enabled = onCamera !== undefined;
  const gesture = useMemo(() => {
    if (!enabled) return null;
    const frame = replayFreeView(width, height);
    const pan = Gesture.Pan().withTestId(REPLAY_PAN_TEST_ID).runOnJS(true).minDistance(8).maxPointers(2).averageTouches(true)
      .onStart(() => touch.begin())
      .onChange((event) => touch.pan(event.changeX, event.changeY))
      .onEnd(() => touch.finish());
    const pinch = Gesture.Pinch().withTestId(REPLAY_PINCH_TEST_ID).runOnJS(true)
      .onStart((event) => touch.pinchStart(event.focalX, event.focalY))
      .onChange((event) => touch.pinch(frame, event.focalX, event.focalY, event.scale, event.numberOfPointers))
      .onEnd(() => touch.pinchEnd());
    return Gesture.Simultaneous(pan, pinch);
  }, [enabled, touch, width, height]);
  const canvas = (
    // The drawing itself is not announced: what it shows is said by the chrome's sentences (residue R-6).
    <View style={{ width, height }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Canvas style={{ width, height }} opaque>
        {view === null ? replayCosmosFrame(scene, images, t, width, height) : replayCosmosViewFrame(scene, images, t, width, height, view)}
      </Canvas>
    </View>
  );
  return (
    <View testID={REPLAY_COSMOS_TEST_ID} style={{ width, height }} accessible={accessibilityLabel !== undefined} accessibilityLabel={accessibilityLabel} pointerEvents={gesture === null ? 'none' : 'auto'}>
      {gesture === null ? canvas : <GestureDetector gesture={gesture}>{canvas}</GestureDetector>}
    </View>
  );
}
