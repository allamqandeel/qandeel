/**
 * RECOVERY-01 Task 10 (QRE-02 Correction Round 01, Workstream C) — how often the export lets the app run.
 *
 * The export loop used to hand the JS thread back to the app after EVERY frame with a zero-delay timer. On React Native a
 * timer only fires on a display frame, so each exported frame — even a repeated one that costs nothing to produce — waited
 * for the next display refresh: the export could never be faster than one frame per refresh (60 fps on a 60 Hz panel), and
 * with the Replay playing on screen it fell to one frame per two refreshes. QRE-02 measured exactly those two plateaus on
 * the HONOR: 26.8 fps while the player was open, 57.4 fps once it was closed, for the same export.
 *
 * The app still gets the thread back, but by TIME, not by frame: the loop runs on for a short slice and only then waits
 * for the app. Nothing about a frame changes (what is drawn, its timestamp, the count of frames, what is repeated); the
 * cancel, live-call and thermal signals are checked every frame as before and are delivered at each real yield.
 */
export const REPLAY_EXPORT_YIELD_SLICE_MS = 32;

export function timeSlicedYield(
  now: () => number,
  defer: () => Promise<void>,
  sliceMs: number = REPLAY_EXPORT_YIELD_SLICE_MS,
): () => Promise<void> {
  let lastYieldAt: number | null = null;
  const resolved = Promise.resolve();
  return () => {
    const t = now();
    // The first frame starts the slice; a clock that ran backwards yields at once.
    if (lastYieldAt === null) lastYieldAt = t;
    if (t >= lastYieldAt && t - lastYieldAt < sliceMs) return resolved;
    return defer().then(() => { lastYieldAt = now(); });
  };
}
