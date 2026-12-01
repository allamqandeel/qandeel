/**
 * REPLAY-RECOVERY-01 (RR-8, a video for every Replay; found on HONOR with the latest message of
 * QANDEEL-REAL-EXPERIENCE-01 on the isolated copy): a Replay of written messages alone has no audio clock, so the video
 * had no plan and «إنشاء فيديو» answered "not available" although the server offered it. Its video is now laid out on its
 * written paces alone, exactly as the player plays it, and the export audio it asks for is those paces; a Replay with a
 * spoken moment still waits for its clock's map.
 */
import { replayPresentationClock } from '../../replay-cosmos/presentation-clock';
import { replayMomentPaceMs } from '../../replay-player';
import { exportAudioPresentation } from '../../replay-export';
import type { ReplayHistoryMoment } from '../../runtime-entry';
import { videoPlan, writtenOnlyPlan } from '../ReplayVideo';

const moment = (ordinal: number, sourceRole: 'USER' | 'ASSISTANT', originalMedium: 'ORIGINAL_TEXT' | 'ORIGINAL_AUDIO', text: string | null): ReplayHistoryMoment => ({
  ordinal, tc: null, analysisState: 'HELD', analysisTc: 3, sourceRole, originalMedium, omittedBefore: 0, text, voiceUnavailable: false,
});

describe('REPLAY-RECOVERY-01 — a Replay of written messages alone is made into a video', () => {
  it('one written message: a plan with no run, laid out on its pace alone, and the export asks for exactly that pace', () => {
    const latest = [moment(1, 'ASSISTANT', 'ORIGINAL_TEXT', 'the latest message')];
    const plan = writtenOnlyPlan(latest);
    expect(plan).not.toBeNull();
    expect(plan!.runs).toEqual([]);
    expect(plan!.boundaries).toEqual([]);
    const clock = replayPresentationClock(plan!, latest, replayMomentPaceMs);
    expect(clock).not.toBeNull();
    const pace = replayMomentPaceMs(latest[0]!);
    expect(clock!.blocks).toEqual([{ kind: 'TEXT', ordinal: 1, startMs: 0, endMs: pace }]);
    expect(exportAudioPresentation(clock!)).toEqual({ textPaceMs: [pace], durationMs: pace });
  });

  it('several written messages: every one in order, nothing added or dropped, the length the sum of their paces', () => {
    const typed = [moment(1, 'USER', 'ORIGINAL_TEXT', 'a question'), moment(2, 'ASSISTANT', 'ORIGINAL_TEXT', 'an answer, a little longer')];
    const clock = replayPresentationClock(writtenOnlyPlan(typed)!, typed, replayMomentPaceMs)!;
    const paces = typed.map((m) => replayMomentPaceMs(m));
    expect(clock.blocks.map((b) => (b.kind === 'TEXT' ? b.ordinal : null))).toEqual([1, 2]);
    expect(exportAudioPresentation(clock)).toEqual({ textPaceMs: paces, durationMs: paces[0]! + paces[1]! });
  });

  it('a spoken moment anywhere: no written-only plan, so the video still waits for the clock\'s own map', () => {
    expect(writtenOnlyPlan([moment(1, 'USER', 'ORIGINAL_TEXT', 'typed'), moment(2, 'ASSISTANT', 'ORIGINAL_AUDIO', null)])).toBeNull();
    expect(writtenOnlyPlan([])).toBeNull();
    // With no stage clock at all, the clock's plan is still none: the written-only plan is the caller's, for written moments only.
    expect(videoPlan(null)).toEqual({ plan: null, played: false });
  });
});
