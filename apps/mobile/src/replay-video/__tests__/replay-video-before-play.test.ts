/**
 * S8B-07 CP2-B — «إنشاء فيديو» before the first Play (the Product Owner's option (a), "HONOR REVIEW & REMAINING FIXES",
 * 2026-11-30), on the CP1-B mixed world (the real audio clock and playback owner over the fake media server):
 *
 *   - the map the timeline holds before Play (`timelinePlan`, the version's map read alone) lays out EXACTLY the
 *     presentation the played set's own map lays out after Play: the same clock, the same digest;
 *   - played from the middle, the played set's map is still the WHOLE Replay, never the part left;
 *   - the video's own availability read binds the SAME answer the stage binds once played, and asks no set, plays no
 *     sound and moves no place.
 */
import { replayPresentationClock } from '../../replay-cosmos/presentation-clock';
import { replayMomentPaceMs } from '../../replay-player';
import { presentationMapDigest } from '../../original-audio/replay-availability';
import { CROSS, MOMENTS, REPLAY, RUN0, RUN1, VERSION, run, until, version, world } from '../../original-audio/__fixtures__/replay-audio-world';
import { REPLAY_RENDER_CONTRACT_V2 } from '../../replay-composite/projection-adapter';
import { planFor, type ReplayAudioPlan } from '../../original-audio/replay-audio-clock';
import type { TransientAvailabilityResult } from '../../original-audio/transient-media-api';
import { attentionFor, historicalFor, videoPlan } from '../ReplayVideo';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

const presented = (plan: ReplayAudioPlan) => replayPresentationClock(plan, MOMENTS, replayMomentPaceMs)!;
/**
 * A presentation as the video uses it: its data whole, and its functions read across the whole length every 50 ms (each
 * instant's place, that place's time back, and every run's start).
 */
const used = (plan: ReplayAudioPlan) => {
  const clock = presented(plan);
  const places = Array.from({ length: Math.floor(clock.durationMs / 50) + 1 }, (_, i) => {
    const place = clock.placeAt(i * 50);
    return { place, back: place === null ? null : clock.at(place) };
  });
  return { data: JSON.parse(JSON.stringify(clock)) as unknown, places, runs: plan.runs.map((_, i) => clock.runStartMs(i)) };
};
const digest = (plan: ReplayAudioPlan) => presentationMapDigest(plan.runs, plan.boundaries);
/** The fixture world's map digest (its two runs and the cross-recording pause), as rb2-s4 derives it. */
const MAP = presentationMapDigest(planFor(MOMENTS, [{ durationMs: 9_000, spans: RUN0 }, { durationMs: 5_000, spans: RUN1 }], [CROSS])!.runs, [CROSS])!;
type Detail = { readonly plan: ReplayAudioPlan | null; readonly timelinePlan: ReplayAudioPlan | null };

/** A well-formed RB-2 / S3 answer for the fixture version, bound to the map whose digest is given (as rb2-s4's). */
const answer = (mapDigest: string): TransientAvailabilityResult => ({
  kind: 'ANSWER',
  body: {
    replayId: REPLAY, versionId: VERSION, revision: 1, sourceWindowBindingDigest: `sha256:${'c'.repeat(64)}`, mapDigest,
    ledgerWatermark: { sp: 7, seq: 2 },
    moments: [
      { ordinal: 1, state: 'RECORDED', placement: { kind: 'AFTER_END' } },
      { ordinal: 2, state: 'RECORDED', placement: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 6_400 } },
      { ordinal: 3, state: 'RECORDED', placement: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 9_000 } },
      { ordinal: 4, state: 'RECORDED', placement: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 9_000 } },
      { ordinal: 5, state: 'RECORDED', placement: { kind: 'AFTER_END' } },
      { ordinal: 6, state: 'RECORDED', placement: { kind: 'IN_RECORDING', runIndex: 1, fileMs: 5_000 } },
    ],
  },
} as unknown as TransientAvailabilityResult);

describe('CP2-B — the video before the first Play is laid out on the map the played set holds', () => {
  it('«إنشاء فيديو» takes the version map before Play and the played set’s map after it', async () => {
    const w = world();
    await w.open();
    await run(0);
    const stage = w.audio.stageClockOf(VERSION)!;
    const early = videoPlan(stage);
    expect(early.played).toBe(false);
    expect(early.plan).toBe((stage.detail() as Detail).timelinePlan);
    expect(early.plan).not.toBeNull();
    w.player.play();
    await until(() => stage.detail().plan !== null);
    expect(videoPlan(stage)).toEqual({ plan: stage.detail().plan, played: true });
    expect(videoPlan(null)).toEqual({ plan: null, played: false });
  });

  it('before Play, the version map alone; after Play, the played set’s map: the same presentation and the same digest', async () => {
    const w = world();
    await w.open();
    await run(0);
    const before = w.clock()!.detail() as Detail;
    expect(before.plan).toBeNull();
    expect(before.timelinePlan).not.toBeNull();
    const whole = used(before.timelinePlan!);
    w.player.play();
    await until(() => w.clock()!.detail().plan !== null);
    const after = w.clock()!.detail() as Detail;
    expect(used(after.plan!)).toEqual(whole);
    expect(digest(after.plan!)).toBe(digest(before.timelinePlan!));
    // Once played, the timeline's map IS the played set's: the video reads the same either way.
    expect(after.timelinePlan).toBe(after.plan);
  });

  it('played from the middle, the played set’s map is the WHOLE Replay, not the part left', async () => {
    const w = world();
    await w.open();
    await run(0);
    const whole = used((w.clock()!.detail() as Detail).timelinePlan!);
    w.player.seekTo(6, 3_000);
    await run(0);
    w.player.play();
    await until(() => w.clock()!.detail().plan !== null);
    const played = w.clock()!.detail().plan!;
    expect(used(played)).toEqual(whole);
    expect(presented(played).durationMs).toBe(presented((w.clock()!.detail() as Detail).timelinePlan!).durationMs);
    expect(presented(played).blocks[0]!.startMs).toBe(0);
    expect(w.server.sets).toHaveLength(1);
  });

  it('its availability read binds the answer the stage binds after Play — and asks no set, plays nothing, moves nothing', async () => {
    const w = world({ availability: async () => answer(MAP) });
    await w.open();
    await run(0);
    const stage = w.audio.stageClockOf(VERSION)!;
    const plan = (stage.detail() as Detail).timelinePlan!;
    expect(digest(plan)).toBe(MAP);
    const place = { ordinal: w.ordinal(), phase: w.clock()!.getState().phase, at: w.clock()!.place() };
    let asked = 0;
    const read = historicalFor({ historical: () => { asked += 1; return Promise.resolve(answer(MAP)); } },
      version(REPLAY_RENDER_CONTRACT_V2, MOMENTS), MOMENTS, plan);
    await run(0);
    const video = await read;
    expect(video.kind).toBe('BOUND');
    expect(asked).toBe(1);
    // Nothing of the playback moved: no set, no sound, the same moment, phase and place; the stage asked nothing yet.
    expect(w.server.calls).toHaveLength(0);
    expect(w.heard()).toEqual([]);
    expect({ ordinal: w.ordinal(), phase: w.clock()!.getState().phase, at: w.clock()!.place() }).toEqual(place);
    expect(w.playing()).toBe(false);
    expect(stage.availability!().kind).toBe('PENDING');
    // Played, the stage binds its own answer: the same one.
    w.player.play();
    await until(() => stage.availability!().kind !== 'PENDING');
    expect(stage.availability!()).toEqual(video);
  });

  it('with no availability read (none offered), or an answer for another map, the video is laid out neutral, as the stage would be', async () => {
    const w = world();
    await w.open();
    await run(0);
    const plan = (w.clock()!.detail() as Detail).timelinePlan!;
    const none = historicalFor({ historical: () => null }, version(REPLAY_RENDER_CONTRACT_V2, MOMENTS), MOMENTS, plan);
    await run(0);
    expect((await none).kind).toBe('UNAVAILABLE');
    const other = historicalFor({ historical: () => Promise.resolve(answer(`sha256:${'d'.repeat(64)}`)) }, version(REPLAY_RENDER_CONTRACT_V2, MOMENTS), MOMENTS, plan);
    await run(0);
    expect((await other).kind).toBe('REFUSED');
  });
});


// QRE-02 correction round 01 (the Product Owner's finding of 2026-12-09): the video draws the in-speech attention lane the
// Replay draws. Made before the first Play, it reads the same answer once and binds it as the stage's own source does.
describe('a video made before the first Play reads the answer of the attention lane once, bound to the map it is laid out on', () => {
  const SOURCE = `sha256:${'c'.repeat(64)}`;
  const attention = (mapDigest: string, source = SOURCE): TransientAvailabilityResult => ({
    kind: 'ANSWER',
    body: {
      replayId: REPLAY, versionId: VERSION, revision: 1, sourceWindowBindingDigest: source, mapDigest,
      events: [{ call: 1, seq: 1, op: 'SET', track: 'USER', subjectKey: 'manager', label: 'manager', kind: 'PERSON', confidence: 'HIGH', threadRef: null,
        anchor: { runIndex: 0, fileMs: 1_200 }, floor: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 1_900, basis: 'PRODUCED_POSITION' } }],
    },
  } as unknown as TransientAvailabilityResult);

  it('binds the answer (one GET), beside the source windows the availability named; another map or other windows draw no lane', async () => {
    const w = world();
    await w.open();
    await run(0);
    const plan = (w.clock()!.detail() as Detail).timelinePlan!;
    let asked = 0;
    const read = attentionFor({ attention: () => { asked += 1; return Promise.resolve(attention(MAP)); } }, version(REPLAY_RENDER_CONTRACT_V2, MOMENTS), plan, SOURCE);
    await run(0);
    const bound = await read;
    expect(bound.kind).toBe('BOUND');
    expect(asked).toBe(1);
    expect(w.server.calls).toHaveLength(0);
    expect(w.playing()).toBe(false);
    const none = attentionFor({ attention: () => null }, version(REPLAY_RENDER_CONTRACT_V2, MOMENTS), plan, null);
    await run(0);
    expect((await none).kind).toBe('UNAVAILABLE');
    const otherMap = attentionFor({ attention: () => Promise.resolve(attention(`sha256:${'d'.repeat(64)}`)) }, version(REPLAY_RENDER_CONTRACT_V2, MOMENTS), plan, SOURCE);
    await run(0);
    expect((await otherMap).kind).toBe('REFUSED');
    const otherWindows = attentionFor({ attention: () => Promise.resolve(attention(MAP, `sha256:${'e'.repeat(64)}`)) }, version(REPLAY_RENDER_CONTRACT_V2, MOMENTS), plan, SOURCE);
    await run(0);
    expect((await otherWindows).kind).toBe('REFUSED');
  });
});
