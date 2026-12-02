/**
 * REPLAY-RECOVERY-01 (the HONOR proof of call 2, 2026-12-01) — overlapping speech on the Replay's ONE presentation clock:
 * a short USER turn committed while QANDEEL's reply was already speaking has a window that starts INSIDE the reply's, so
 * in the Replay's order (2 before 3) the windows do not start in order. The stage and the video were refused whole for
 * it ("out of order"). Now: accepted, every window kept, the guards unchanged (no analysis before speech, in order).
 * Synthetic history only (the CP1-B step-5 world with the nested window). No customer content, no recording.
 */
import type { PresentationSpan } from '../../original-audio/presentation-map';
import { planFor } from '../../original-audio/replay-audio-clock';
import { CROSS, MOMENTS, RUN1 } from '../../original-audio/__fixtures__/replay-audio-world';
import { readingPaceMs } from '../../replay-player';
import type { ReplayHistoryMoment } from '../../runtime-entry';
import { replayPresentationClock, replayTimelineTarget } from '../presentation-clock';
import { buildReplayCosmosTimeline, knowledgeAt, momentAt } from '../timeline';

const NESTED: readonly PresentationSpan[] = [
  { kind: 'WINDOW', fromMs: 0, toMs: 9_000, track: 'QANDEEL', momentOrdinal: 3 },
  { kind: 'WINDOW', fromMs: 4_000, toMs: 4_040, track: 'USER', momentOrdinal: 2 },
  { kind: 'MIX', fromMs: 4_000, toMs: 4_040 },
];
const paceOf = (m: ReplayHistoryMoment): number => readingPaceMs(m.text ?? '');
const plan = planFor(MOMENTS, [{ durationMs: 9_000, spans: NESTED }, { durationMs: 5_000, spans: RUN1 }], [CROSS]);

describe('REPLAY-RECOVERY-01 · overlapping speech on the one presentation clock', () => {
  it('the clock lays the run out once, from its file start, with both windows kept where the map puts them', () => {
    expect(plan).not.toBeNull();
    const clock = replayPresentationClock(plan!, MOMENTS, paceOf);
    expect(clock).not.toBeNull();
    const r0 = clock!.runStartMs(0);
    expect(clock!.windows.filter((w) => w.runIndex === 0).map((w) => [w.momentOrdinal, w.startMs - r0, w.endMs - r0])).toEqual([[3, 0, 9_000], [2, 4_000, 4_040]]);
    // A timeline seek at the run's start is the reply; inside the short turn, the short turn (D-05.5).
    expect(replayTimelineTarget(clock!, r0 + 1_000)).toEqual({ ordinal: 3, offsetMs: 1_000 });
    expect(replayTimelineTarget(clock!, r0 + 4_020)).toEqual({ ordinal: 2, offsetMs: 20 });
  });

  it('the stage and the video timeline accept it: every window kept, no analysis before speech, knowledge in order', () => {
    const clock = replayPresentationClock(plan!, MOMENTS, paceOf)!;
    const r0 = clock.runStartMs(0);
    const built = buildReplayCosmosTimeline(clock.inputs, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY', durationMs: clock.durationMs });
    if (!built.ok) throw new Error(built.reason);
    const tl = built.timeline;
    expect(tl.windows.map((w) => w.ordinal)).toEqual([1, 2, 3, 5, 6]);
    // Moment 2's knowledge once its 40 ms are heard; moment 3's (and 4's) only at the end of the reply, never before.
    const at = (ordinal: number) => tl.steps.find((s) => s.ordinal === ordinal)?.atMs;
    expect(at(2)).toBe(r0 + 4_040);
    expect(at(3)).toBe(r0 + 9_000);
    expect(at(4)).toBe(r0 + 9_000);
    expect(knowledgeAt(tl, r0 + 4_039)).toBe(1);
    expect(knowledgeAt(tl, r0 + 8_999)).toBe(2);
    // D-05.5 on the timeline: the latest-started window at or before t, whichever order the windows are read in.
    expect(momentAt(tl, r0 + 1_000)).toBe(3);
    expect(momentAt(tl, r0 + 4_020)).toBe(2);
  });
});
