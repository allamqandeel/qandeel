/**
 * INTEL-LIVE-01 CP3 (D-CP3, PO 2026-11-26) — Lane B of the Replay end to end, on synthetic data only: the bound attention
 * answer on the presentation clock (anchor and floor as the server placed them, hold offsets, the closing display), the
 * live owner's own fold of the marks, the stage drawn through the production chain, and the frame. Proven here:
 *   C1  a Replay without Lane B draws exactly what it drew before CP3 (a pinned golden of frames and facts, computed on the
 *       pre-CP3 code and on this code: equal), and an answer with no event adds no lane;
 *   C2 / C9  placement at the server-produced floor (hold offset kept), never at the anchor alone;
 *   C4  the live order: the same events fed to the live layer give the same marks at each step;
 *   C5  a refused or ineligible lane is no lane: Lane A's frames are untouched;
 *   C6  the export's facts: `attentionOnFrame` equals the in-app state at equal frames.
 */
import { createHash } from 'node:crypto';
import { Canvas } from '@shopify/react-native-skia';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ProvisionalAttention } from '../../call/provisional-attention';
import { ATTENTION_FIELD, attentionFieldOf, type AttentionMark } from '../../cosmos/core/stage';
import { attentionMarksOf } from '../../cosmos/product/owners/personal';
import { prepareStage } from '../../cosmos/skia/prepare';
import { CROSS, MOMENTS, REPLAY, RUN0, RUN1, VERSION, moment, pace } from '../../original-audio/__fixtures__/replay-audio-world';
import { planFor } from '../../original-audio/replay-audio-clock';
import { decodeReplayAttention } from '../../original-audio/replay-attention';
import type { ReplayAttentionSourceState } from '../../original-audio/replay-attention-source';
import { presentationMapDigest } from '../../original-audio/replay-availability';
import { readingPaceMs } from '../../replay-player';
import type { ReplayHistoryMoment } from '../../runtime-entry';
import { replayAttentionLane, replayAttentionMarks, replayAttentionTrack, type ReplayAttentionTimeline } from '../attention-lane';
import { buildReplayCameraPlan } from '../camera-plan';
import { attentionAt, attentionOnFrame, buildReplayEventTimeline } from '../event-track';
import { replayExportSchedule } from '../export-schedule';
import { replayAttentionAbout, replayCosmosFrame, replayFrameFacts, type ReplayCosmosScene, type ReplayFrameAttention, type ReplayFrameStage } from '../frame';
import { replayPresentationClock, type ReplayPresentationClock } from '../presentation-clock';
import { replayStageTimeline } from '../stage-timeline';
import { emptyReplayStage, replayAttentionStage, type ReplayMomentStage } from '../stages';
import { buildReplayCosmosTimeline, causalFrame, type ReplayCosmosTimeline } from '../timeline';
import { STAGES, VIEW, sceneOf, stageOf } from '../__fixtures__/synthetic-history';

const FPS = 30;
const paceOf = (m: ReplayHistoryMoment): number => readingPaceMs(m.text ?? '');
const PLAN = planFor(MOMENTS, [{ durationMs: 9_000, spans: RUN0 }, { durationMs: 5_000, spans: RUN1 }], [CROSS])!;
const CLOCK = replayPresentationClock(PLAN, MOMENTS, paceOf)!;
const MAP_DIGEST = presentationMapDigest(PLAN.runs, PLAN.boundaries)!;
const R0 = pace('first');
const R1 = R0 + 9_000 + pace('fifth') + 1_500;
const SOURCE_WINDOWS = `sha256:${'c'.repeat(64)}`;

type Wire = Record<string, unknown>;
const produced = (runIndex: number, fileMs: number) => ({ kind: 'IN_RECORDING', runIndex, fileMs, basis: 'PRODUCED_POSITION' });
const subject = (track: string, subjectKey: string, label: string, kind: string, confidence: string, threadRef: string | null = null) => ({ track, subjectKey, label, kind, confidence, threadRef });
const EVENTS: Wire[] = [
  { call: 1, seq: 1, op: 'SET', ...subject('USER', 'manager', 'manager', 'PERSON', 'HIGH'), anchor: { runIndex: 0, fileMs: 1_200 }, floor: produced(0, 1_900) },
  { call: 1, seq: 2, op: 'SET', ...subject('QANDEEL', 'plan', 'the plan', 'PLAN', 'MEDIUM'), anchor: { runIndex: 0, fileMs: 4_500 }, floor: produced(0, 5_200) },
  { call: 1, seq: 3, op: 'WITHDRAW', ...subject('USER', 'manager', 'manager', 'PERSON', 'HIGH'), anchor: { runIndex: 0, fileMs: 5_000 }, floor: produced(0, 5_600) },
  { call: 1, seq: 4, op: 'EXPIRED', ...subject('QANDEEL', 'plan', 'the plan', 'PLAN', 'MEDIUM'), anchor: null, floor: { kind: 'AFTER_END', basis: 'SETTLED_THROUGH' } },
  { call: 2, seq: 1, op: 'SET', ...subject('USER', 'trip', 'trip', 'EXPERIENCE', 'LOW', 'e0000000-0000-4000-8000-000000000005'), anchor: { runIndex: 1, fileMs: 1_000 }, floor: produced(1, 1_800) },
];
const bound = (events: Wire[] = EVENTS, over: Wire = {}, plan = PLAN): ReplayAttentionSourceState => {
  const answer = decodeReplayAttention({ replayId: REPLAY, versionId: VERSION, revision: 1, sourceWindowBindingDigest: SOURCE_WINDOWS, mapDigest: events.length === 0 ? null : presentationMapDigest(plan.runs, plan.boundaries), events, ...over }, { replayId: REPLAY, versionId: VERSION, runs: plan.runs });
  if (answer === null) throw new Error('synthetic answer refused');
  return { kind: 'BOUND', answer, mapDigest: presentationMapDigest(plan.runs, plan.boundaries)! };
};
const laneOf = (attention: ReplayAttentionSourceState | null, over: Partial<Parameters<typeof replayAttentionLane>[0]> = {}, presentation: ReplayPresentationClock = CLOCK, mapDigest = MAP_DIGEST) => replayAttentionLane({
  replayId: REPLAY, versionId: VERSION, revision: 1, presentation, mapDigest, availability: null, attention, scope: { kind: 'FULL' }, fps: FPS, ...over,
});
const LANE = laneOf(bound())!;
const keys = (tl: ReplayAttentionTimeline, t: number) => [...attentionAt(tl, t).keys()];

describe('CP3 · the answer on the presentation clock (C2, C9)', () => {
  it('each event at its run\'s start plus the server\'s file position; settlements in source order; AFTER_END closing', () => {
    expect(LANE.steps.map((s) => [s.eventId, s.op, s.atMs, s.exact])).toEqual([
      ['1:1', 'SET', R0 + 1_900, false], ['1:2', 'SET', R0 + 5_200, false], ['1:3', 'WITHDRAW', R0 + 5_600, false], ['2:1', 'SET', R1 + 1_800, false],
    ]);
    expect(LANE.closing.map((s) => [s.eventId, s.op, s.atMs])).toEqual([['1:4', 'EXPIRED', CLOCK.durationMs]]);
    expect(LANE.outside).toEqual([]);
    // Never at the anchor alone: the words of 1:1 are at R0 + 1200, the mark at its produced position.
    expect(keys(LANE, R0 + 1_200)).toEqual([]);
    expect(keys(LANE, R0 + 1_900)).toEqual(['1:USER:manager']);
    expect(keys(LANE, R0 + 5_200)).toEqual(['1:USER:manager', '1:QANDEEL:plan']);
    expect(keys(LANE, R0 + 5_600)).toEqual(['1:QANDEEL:plan']);
    // RE-ANCHORED (CP3 R1, D-CP3-F2): these two lines pinned the defect — call 1's unsettled plan drawn inside call 2
    // (['1:QANDEEL:plan', '2:USER:trip']) and call 2's open trip in the closing display (['2:USER:trip']). Live drops a
    // call's layer at its end: call 1's leaves at its recording's presented end, call 2's at the presentation's.
    expect(keys(LANE, R1 + 1_800)).toEqual(['2:USER:trip']);
    expect(keys(LANE, CLOCK.durationMs)).toEqual([]);
  });

  it('C9 · a position the server produced inside a long pause is drawn at that pause\'s presented elapsed offset', () => {
    const moments = [moment(1, 'ORIGINAL_AUDIO', null), moment(2, 'ORIGINAL_AUDIO', null)];
    // A 14 s pause presented as 1.5 s (HELD [3000, 4500)); the API placed a floor 800 ms into it (fileMsAtHeldOffset).
    const plan = planFor(moments, [{ durationMs: 8_000, spans: [
      { kind: 'WINDOW', fromMs: 0, toMs: 3_000, track: 'USER', momentOrdinal: 1 },
      { kind: 'HELD', fromMs: 3_000, toMs: 4_500, elapsedMs: 14_000, shortened: true },
      { kind: 'WINDOW', fromMs: 4_500, toMs: 8_000, track: 'USER', momentOrdinal: 2 },
    ] }], [])!;
    const clock = replayPresentationClock(plan, moments, paceOf)!;
    const held = [{ call: 1, seq: 1, op: 'SET', ...subject('USER', 'pause', 'pause', 'TOPIC', 'LOW'), anchor: { runIndex: 0, fileMs: 2_000 }, floor: produced(0, 3_800) }];
    const lane = laneOf(bound(held, {}, plan), {}, clock, presentationMapDigest(plan.runs, plan.boundaries)!)!;
    expect(lane.steps.map((s) => s.atMs)).toEqual([3_800]);
    expect(keys(lane, 3_799)).toEqual([]);
    expect(keys(lane, 3_800)).toEqual(['1:USER:pause']);
  });
});

describe('CP3 · no lane unless bound, eligible and non-empty (C1, C5)', () => {
  it('pending, refused, unavailable, NOT_FOUND, another map, no map, Lane A\'s NOT_FOUND, another revision, or no event: null', () => {
    expect(laneOf(null)).toBeNull();
    for (const state of [{ kind: 'PENDING' }, { kind: 'REFUSED', reason: 'MALFORMED' }, { kind: 'UNAVAILABLE' }, { kind: 'NOT_FOUND' }] as const) expect(laneOf(state)).toBeNull();
    expect(laneOf({ ...bound(), mapDigest: `sha256:${'d'.repeat(64)}` } as ReplayAttentionSourceState)).toBeNull();
    expect(laneOf(bound(), { presentation: null })).toBeNull();
    expect(laneOf(bound(), { mapDigest: null })).toBeNull();
    expect(laneOf(bound(), { availability: { kind: 'NOT_FOUND' } })).toBeNull();
    expect(laneOf(bound(), { revision: 2 })).toBeNull();
    expect(laneOf(bound([]))).toBeNull();
    // Lane A's other states never withhold Lane B (only NOT_FOUND is an eligibility answer).
    expect(laneOf(bound(), { availability: { kind: 'UNAVAILABLE' } })).not.toBeNull();
  });
});

describe('CP3 · the live order (C4): the same events give the live layer\'s marks at each step', () => {
  it('call 1 through the live reducer and through Lane B: equal marks after every event', () => {
    const live = new ProvisionalAttention(() => 0);
    const call1 = EVENTS.filter((e) => e.call === 1);
    const steps = [...LANE.steps, ...LANE.closing].filter((s) => s.eventId.startsWith('1:'));
    expect(steps.map((s) => s.eventId)).toEqual(call1.map((e) => `1:${e.seq}`));
    for (const [i, e] of call1.entries()) {
      live.event({ type: 'ATTENTION', seq: e.seq as number, op: e.op as never, track: e.track as never, subjectKey: e.subjectKey as string, label: e.label as string, kind: e.kind as never, confidence: e.confidence as never, threadRef: e.threadRef as string | null, producedClockMs: null });
      // The live layer is one call's: Replay's call-1 subjects at the same step (call 2 is another live layer).
      const replay = replayAttentionMarks(new Map([...attentionAt(LANE, steps[i]!.atMs)].filter(([key]) => key.startsWith('1:'))));
      expect(replay).toEqual(attentionMarksOf(live.current) ?? []);
    }
  });

  it('a mark names a body the person has (a glow) by its thread, else none (an ember); one subject of one track drawn once', () => {
    // RE-ANCHORED (CP3 R1, D-CP3-F2): call 1's plan is no longer among call 2's marks.
    expect(replayAttentionMarks(attentionAt(LANE, R0 + 5_600))).toEqual([{ subjectKey: 'QANDEEL:plan', label: 'the plan', entityId: null, confidence: 'MEDIUM' }]);
    expect(replayAttentionMarks(attentionAt(LANE, R1 + 1_800))).toEqual([
      { subjectKey: 'USER:trip', label: 'trip', entityId: 'THREAD:e0000000-0000-4000-8000-000000000005', confidence: 'LOW' },
    ]);
    // The same subject in two calls: each call draws its own, never both (the live map shows one call's layer).
    const twice = laneOf(bound([EVENTS[0]!, { ...EVENTS[0]!, call: 2, label: 'manager 2', anchor: { runIndex: 1, fileMs: 500 }, floor: produced(1, 900) }]))!;
    expect(replayAttentionMarks(attentionAt(twice, R0 + 8_000))).toEqual([{ subjectKey: 'USER:manager', label: 'manager', entityId: null, confidence: 'HIGH' }]);
    expect(replayAttentionMarks(attentionAt(twice, R1 + 900))).toEqual([{ subjectKey: 'USER:manager', label: 'manager 2', entityId: null, confidence: 'HIGH' }]);
  });
});

describe('CP3 R1 · each call\'s layer ends at its own presented call boundary (D-CP3-F2)', () => {
  // Call 1 is run 0 (its recording ends at R0 + 9000: the TEXT moment and the CROSS_RECORDING pause follow); call 2 is
  // run 1, the presentation's last recording.
  const runEnd = (runIndex: number) => CLOCK.blocks.find((b) => b.kind === 'RUN' && b.runIndex === runIndex)!.endMs;
  const END1 = runEnd(0);
  const END2 = runEnd(1);

  it('the boundaries are the recordings\' presented ends, before the pause and the next call', () => {
    expect(END1).toBe(R0 + 9_000);
    expect(END1).toBeLessThan(R1);
    expect(END2).toBe(R1 + 5_000);
    expect(LANE.steps.every((s) => s.layerEndMs === (s.eventId.startsWith('1:') ? END1 : END2))).toBe(true);
  });

  it('consecutive calls: call 1\'s open marks are drawn to its end and never in call 2 — in time and on frames', () => {
    expect(keys(LANE, END1 - 1)).toEqual(['1:QANDEEL:plan']);
    expect(keys(LANE, END1)).toEqual([]);
    for (const t of [END1 + 1, R1 - 1, R1, R1 + 1_799]) expect(keys(LANE, t)).toEqual([]);
    expect(keys(LANE, R1 + 1_800)).toEqual(['2:USER:trip']);
    const f = causalFrame(END1, FPS);
    expect([...attentionOnFrame(LANE, f - 1).keys()]).toEqual(['1:QANDEEL:plan']);
    expect([...attentionOnFrame(LANE, f).keys()]).toEqual([]);
  });

  it('the final call\'s closing display draws no provisional mark (its open SET and every AFTER_END step alike)', () => {
    expect(keys(LANE, END2 - 1)).toEqual(['2:USER:trip']);
    for (const t of [END2, CLOCK.durationMs, CLOCK.durationMs + 10_000]) expect(keys(LANE, t)).toEqual([]);
    expect([...attentionOnFrame(LANE, causalFrame(CLOCK.durationMs, FPS)).keys()]).toEqual([]);
    // A SET the server could place in no presented run of its call (AFTER_END) is never drawn — not even at the closing.
    const late = laneOf(bound([{ call: 2, seq: 1, op: 'SET', ...subject('USER', 'tail', 'tail', 'TOPIC', 'LOW'), anchor: { runIndex: 1, fileMs: 1_000 }, floor: { kind: 'AFTER_END', basis: 'PRODUCED_POSITION' } }]))!;
    expect(late.closing.map((s) => s.eventId)).toEqual(['2:1']);
    for (const t of [R1 + 1_000, END2 - 1, CLOCK.durationMs]) expect(keys(late, t)).toEqual([]);
  });

  it('a late settlement: the mark leaves at its call\'s boundary, not later; an in-call settlement keeps its own floor', () => {
    // 1:4 EXPIRED settles the plan only after the presentation (AFTER_END): the plan leaves at END1, not at the closing.
    expect(LANE.closing.map((s) => s.eventId)).toEqual(['1:4']);
    expect(keys(LANE, END1)).toEqual([]);
    // A settlement placed inside its call still removes its subject at its own settled-through floor.
    const settled = laneOf(bound([EVENTS[1]!, { ...EVENTS[3]!, floor: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 7_000, basis: 'SETTLED_THROUGH' } }]))!;
    expect(keys(settled, R0 + 6_999)).toEqual(['1:QANDEEL:plan']);
    expect(keys(settled, R0 + 7_000)).toEqual([]);
  });

  it('a layer end that is not a time on the clock is refused whole (MALFORMED_EVENT), never repaired', () => {
    const state = bound() as Extract<ReplayAttentionSourceState, { kind: 'BOUND' }>;
    const track = replayAttentionTrack(state.answer, CLOCK, MAP_DIGEST);
    const expected = { replayId: REPLAY, versionId: VERSION, revision: 1, mapDigest: MAP_DIGEST };
    for (const layerEndMs of [-1, Number.NaN, Infinity]) {
      const bad = { ...track, events: track.events.map((e, i) => (i === 0 ? { ...e, layerEndMs } : e)) };
      expect(buildReplayEventTimeline(bad, expected, CLOCK.windows, { kind: 'FULL' }, { fps: FPS, durationMs: CLOCK.durationMs })).toEqual({ ok: false, reason: 'MALFORMED_EVENT' });
    }
  });

  it('placement, order, corrections and track identity are unchanged: only the boundary was added', () => {
    expect(LANE.steps.map((s) => [s.eventId, s.op, s.atMs, s.exact])).toEqual([
      ['1:1', 'SET', R0 + 1_900, false], ['1:2', 'SET', R0 + 5_200, false], ['1:3', 'WITHDRAW', R0 + 5_600, false], ['2:1', 'SET', R1 + 1_800, false],
    ]);
    expect(keys(LANE, R0 + 5_200)).toEqual(['1:USER:manager', '1:QANDEEL:plan']);
    expect(keys(LANE, R0 + 5_600)).toEqual(['1:QANDEEL:plan']);
  });

  it('play, seek, restart and RANGE: the state at t is the same however t was reached, and a RANGE opens without an ended call', () => {
    const visits = [R1 + 2_000, R0 + 5_300, END1, 0, CLOCK.durationMs, END1 - 1, R1 + 2_000];
    const first = visits.map((t) => [...attentionAt(LANE, t).keys()].join());
    const restarted = laneOf(bound())!;
    expect(visits.map((t) => [...attentionAt(restarted, t).keys()].join())).toEqual(first);
    expect(first[0]).toBe(first[6]);
    // A RANGE from inside call 1 opens on its marks and drops them at the boundary; one from call 2 never holds call 1's.
    const inside = laneOf(bound(), { scope: { kind: 'RANGE', startMs: R0 + 6_000, endMs: R1 + 3_000 } })!;
    expect([...inside.opening.keys()]).toEqual(['1:QANDEEL:plan']);
    expect(keys(inside, END1 - (R0 + 6_000) - 1)).toEqual(['1:QANDEEL:plan']);
    expect(keys(inside, END1 - (R0 + 6_000))).toEqual([]);
    expect(keys(inside, R1 + 1_800 - (R0 + 6_000))).toEqual(['2:USER:trip']);
    const after = laneOf(bound(), { scope: { kind: 'RANGE', startMs: R1, endMs: R1 + 3_000 } })!;
    expect(keys(after, 0)).toEqual([]);
    expect(keys(after, 1_800)).toEqual(['2:USER:trip']);
  });
});

describe('CP3 · the stage: the production chain, Lane A\'s stage untouched', () => {
  const marks: AttentionMark[] = [
    { subjectKey: 'USER:manager', label: 'manager', entityId: null, confidence: 'HIGH' },
    { subjectKey: 'USER:work', label: 'work', entityId: 'THREAD:a1', confidence: 'LOW' },
  ];
  const labelsOf = (stage: ReplayMomentStage) => stage.list.layers.flatMap((l) => l.labels.map((x) => x.id));
  it('an ember for an unknown subject, a glow (no label) for a body the stage draws; the base stage is unchanged', () => {
    const base = STAGES.get(1)!;
    const digest = base.list.digest;
    const marked = replayAttentionStage(base, marks, false);
    expect(base.list.digest).toBe(digest);
    expect(marked.list.digest).not.toBe(digest);
    expect(labelsOf(marked).filter((id) => id.startsWith('ATTENTION:'))).toEqual(marked.held.filter(Boolean).map(() => 'ATTENTION:USER:manager'));
    expect(marked.held).toEqual(base.held);
    expect(labelsOf(base).some((id) => id.startsWith('ATTENTION:'))).toBe(false);
  });

  it('before the first disclosure, the marks are drawn on an empty field at every depth — embers only', () => {
    const empty = emptyReplayStage();
    const marked = replayAttentionStage(empty, marks, false);
    expect(empty.held.every((h) => !h)).toBe(true);
    expect(marked.held.every(Boolean)).toBe(true);
    expect(marked.list.layers.every((l) => l.hits.length === 0 && l.lines.length === 0)).toBe(true);
    // THREAD:a1 is not drawn on the empty field: no body to glow, so it is an ember too (as live, for a body not drawn).
    expect(labelsOf(marked)).toEqual(marked.list.layers.flatMap(() => ['ATTENTION:USER:manager', 'ATTENTION:USER:work']));
  });
});

// ── the frame ──────────────────────────────────────────────────────────────────────────────────────────────────────

const IMAGE = { width: () => 1024, height: () => 1024 } as never;
const IMAGES = { deep: IMAGE, gas: IMAGE, veil: IMAGE, atlas: IMAGE };
const round = (_k: string, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e6) / 1e6 : v);
const prepared = (scene: ReplayCosmosScene): ReplayCosmosScene => ({
  ...scene,
  stages: new Map([...scene.stages].map(([o, s]) => [o, { stage: s.stage, prepared: prepareStage(s.stage.list) }])),
  empty: { stage: scene.empty.stage, prepared: prepareStage(scene.empty.stage.list) },
});
function tree(scene: ReplayCosmosScene, t: number): string {
  let root: ReactTestRenderer | undefined;
  act(() => { root = create(<Canvas>{replayCosmosFrame(scene, IMAGES, t, VIEW.width, VIEW.height)}</Canvas>); });
  const json = JSON.stringify(root!.toJSON(), round);
  act(() => root!.unmount());
  return json;
}
/** The test's own Lane B variants (the world's are held and released; here every variant is kept). */
function attentionOf(timeline: ReplayAttentionTimeline): ReplayFrameAttention {
  const made = new Map<string, ReplayFrameStage>();
  return {
    timeline,
    stageOf(base, state, about = null) {
      const key = `${base.stage.ordinal}|${about?.id ?? ''}|${[...state.keys()].map((k) => `${k}=${state.get(k)!.eventId}`).join(',')}`;
      let variant = made.get(key);
      if (variant === undefined) {
        const stage = replayAttentionStage(base.stage, replayAttentionMarks(state), false, about);
        variant = { stage, prepared: prepareStage(stage.list) };
        made.set(key, variant);
      }
      return variant;
    },
  };
}

describe('CP3 · C1: a Replay without Lane B draws exactly what it drew before CP3', () => {
  // The pre-CP3 golden: frames and facts every 250 ms of the synthetic Replay (numbers rounded to 1e-6), computed on the
  // pre-CP3 replay-cosmos (HEAD 3c4298c5) and on this code — equal — then pinned.
  // DECLARED RE-ANCHOR (SEMANTIC-ZOOM-RICHNESS-01, Knowledge Bloom, directive 2026-12-04): a Replay frame's labels are now
  // laid out by the Personal world's Knowledge Bloom placement. With only that option reverted in frame.tsx this test
  // still yields the previous pin (3a4dc8b2…ab75a); the facts are unchanged. C1's own claim - Lane B absent changes nothing
  // - is unaffected: the new pin is again computed with no Lane B.
  // DECLARED RE-ANCHOR (SEMANTIC-ZOOM-RICHNESS-01, continuation round 2026-12-04 §2): a name knows its mark and a label may
  // slide inward over it. With only those reverted (stage.ts, CosmosCanvas.tsx) this test yields the previous pin
  // (7f0fab5e…1a7f). C1's claim is unaffected: the new pin is again computed with no Lane B.
  // DECLARED RE-ANCHOR (SEMANTIC-ZOOM-RICHNESS-01, Knowledge Bloom clarification 2026-12-04): words prefer a quieter place
  // and carry a soft veil (a name, only over a luminous mark or as the focused title); a leader is drawn as two strokes,
  // from a little clear of its mark. On the code without it (1e1a8667) this test yields the
  // previous pin (2a57ef2e…bf93). C1's claim is unaffected: the new pin is again computed with no Lane B.
  // DECLARED RE-ANCHOR (COSMOS-CAMERA-MOTION-UNIFICATION-01, RECOVERY-01 Task 7, mid-zoom label framing): a label layer
  // drawn far from its own scale now rests (`labelLegibility` in frame.tsx: 1 within x1.5 of its scale, 0 from x3), so the
  // magnified WORLD names of a WORLD <-> THREAD move are no longer cut at the frame's edges. With only that factor reverted
  // in place (the v1.3 camera plan and the SP evidence selection kept) this test yields the previous pin (9e665185…b129);
  // the facts are unchanged (the synthetic plan is v1.2's, number for number). C1's claim is unaffected: no Lane B.
  // DECLARED RE-ANCHOR (RECOVERY-01 Task 11, Product Owner 2026-12-14: the world's visual calm): the Personal world's diffuse
  // lights are calmed where nebulae overlap (`calmCrowdedLight` in stage.ts, the ONE stage Live, Replay and the video draw).
  // With only that call reverted in place this test yields the previous pin (7e1093ca…f9c1); the facts are unchanged.
  // C1's claim is unaffected: the new pin is again computed with no Lane B.
  const GOLDEN = '7d1b28671a3958f32791156fa6bf24c8edf6d67a14e7feebabfd142de1bbef35';
  const goldenScene = (): ReplayCosmosScene => {
    const inputs = [1, 2, 3, 4, 5, 6].map((ordinal) => ({ ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: ordinal * 4000, availability: { kind: 'UNRECORDED' as const } }));
    const r = buildReplayCosmosTimeline(inputs, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY', durationMs: 26_000 });
    if (!r.ok) throw new Error(r.reason);
    return prepared(sceneOf(r.timeline));
  };
  const digest = (scene: ReplayCosmosScene) => {
    const h = createHash('sha256');
    for (let t = 0; t <= 26_000; t += 250) {
      h.update(JSON.stringify(replayFrameFacts(scene, t), round));
      h.update(tree(scene, t));
    }
    return h.digest('hex');
  };

  it('the golden frames and facts are unchanged, and the facts name no Lane B', () => {
    const scene = goldenScene();
    expect(digest(scene)).toBe(GOLDEN);
    expect('attention' in replayFrameFacts(scene, 10_000)).toBe(false);
  });

  it('a lane whose state is empty at t draws the identical frame (only the facts name the empty state)', () => {
    const scene = goldenScene();
    const late = laneOf(bound([{ ...EVENTS[4]!, call: 1 }]))!;
    const withLane = { ...scene, attention: attentionOf(late) };
    for (const t of [0, 4_000, 9_250, R1 + 1_799]) {
      expect(keys(late, t)).toEqual([]);
      expect(tree(withLane, t)).toBe(tree(scene, t));
      const { attention, ...rest } = replayFrameFacts(withLane, t);
      expect(attention).toEqual([]);
      expect(rest).toEqual(replayFrameFacts(scene, t));
    }
  });
});

describe('CP3 · the frame draws Lane B over Lane A, and the export\'s facts agree with the app (C6)', () => {
  const laneA = (): ReplayCosmosTimeline => replayStageTimeline(CLOCK.inputs, { kind: 'FULL' }, { kind: 'AUDIO', presentation: CLOCK, availability: null }, FPS)!.timeline;
  const scene = (): ReplayCosmosScene => {
    const timeline = laneA();
    const stages = new Map([...STAGES].map(([o, stage]) => [o, { stage, prepared: prepareStage(stage.list) }]));
    const empty = emptyReplayStage();
    return {
      timeline, plan: buildReplayCameraPlan(timeline, STAGES, VIEW), stages, empty: { stage: empty, prepared: prepareStage(empty.list) },
      rtl: false, fontScale: 1, typography: 'SYSTEM_LIVE_WEIGHTS', fonts: null, attention: attentionOf(LANE),
    };
  };

  it('the ember\'s label is drawn from its produced position on, over the stage Lane A draws then (before any disclosure too)', () => {
    const s = scene();
    const { attention: _lane, ...bare } = s;
    expect(tree(s, R0 + 1_899)).toBe(tree(bare, R0 + 1_899));
    expect(tree(s, R0 + 1_899)).not.toMatch(/"text":"manager"/u);
    expect(tree(s, R0 + 1_900)).toMatch(/"text":"manager"/u);
    expect(replayFrameFacts(s, R0 + 1_900).knowledge).toBe(replayFrameFacts(bare, R0 + 1_900).knowledge);
    expect(tree(s, R0 + 5_600)).not.toMatch(/"text":"manager"/u); // withdrawn
    expect(tree(s, R0 + 5_600)).toMatch(/"text":"the plan"/u);
  });

  it('C6 · at every frame, attentionOnFrame equals the state the app draws at that frame\'s time', () => {
    const s = scene();
    const frames = causalFrame(CLOCK.durationMs, FPS) + 1;
    for (let f = 0; f <= frames; f += 1) {
      expect(replayFrameFacts(s, Math.min((f * 1000) / FPS, CLOCK.durationMs)).attention).toEqual([...attentionOnFrame(LANE, f).keys()]);
    }
  });

  it('QRE-02 correction: the schedule of the video draws every change of the lane (a new subject, and new words on the same subject), never reusing the frame before it', () => {
    // «manager» is set again inside the same call with new words: the subject list is unchanged, what is drawn is not.
    const again = [EVENTS[0]!, { ...EVENTS[0]!, seq: 2, label: 'the new manager', anchor: { runIndex: 0, fileMs: 3_000 }, floor: produced(0, 3_600) }];
    const lane = laneOf(bound(again))!;
    const s = { ...scene(), attention: attentionOf(lane) };
    const frames = [...replayExportSchedule(s)];
    for (const step of lane.steps) {
      const first = frames.find((f) => f.t >= step.atMs)!;
      expect(first.reuse).toBe(false);
      expect(first.facts.attention).toEqual([...attentionAt(lane, first.t).keys()]);
    }
    const before = replayFrameFacts(s, R0 + 3_599); const after = replayFrameFacts(s, R0 + 3_600);
    expect(after.attention).toEqual(before.attention);
    expect(after.attentionKey).not.toBe(before.attentionKey);
    expect(tree(s, R0 + 3_600)).toMatch(/"text":"the new manager"/u);
  });

  it('QRE-02 correction: in a close view the unassociated attention keeps its own field of the view, outside the topic’s orbit; WORLD is unchanged', () => {
    // Two topics far apart (as a real conversation's are): the embers' own centre lies between them, off a close view's glass.
    const far = stageOf(1, { threads: [{ id: 'a1', x: -260, y: -340 }, { id: 'b2', x: 240, y: 420 }], readings: [] }, { a1: 'work', b2: 'family' });
    const marks = replayAttentionMarks(attentionAt(LANE, R0 + 2_000));
    expect(marks.map((m) => m.entityId)).toEqual([null]);
    const a1 = far.list.layers[1]!.hits.find((h) => h.id === 'THREAD:a1')!;
    const close = { cx: a1.x, cy: a1.y + 26 / 8, scale: 8 };
    const embers = (stage: ReplayMomentStage, rung: number) => stage.list.layers[rung]!.labels.filter((l) => l.id.startsWith('ATTENTION:'));
    const onGlass = (stage: ReplayMomentStage, rung: number, camera: { cx: number; cy: number; scale: number }) => embers(stage, rung)
      .every((l) => Math.abs((l.x - camera.cx) * camera.scale) < VIEW.width / 2 && Math.abs((l.y - camera.cy) * camera.scale) < VIEW.height / 2);
    // The defect: placed about the centre of both topics, the ember is off the glass of the close view.
    const plain = replayAttentionStage(far, marks, false);
    expect(onGlass(plain, 1, close)).toBe(false);
    // The field is a place of the VIEW (beneath its centre), whatever the view rests on - a topic or none.
    const about = replayAttentionAbout(close)!;
    expect(about).toEqual(attentionFieldOf(close));
    expect([about.x, about.y, about.fromRung]).toEqual([close.cx, close.cy + ATTENTION_FIELD.below / 8, 1]);
    expect(replayAttentionAbout({ cx: 0, cy: 0, scale: 8 })).not.toBeNull();
    const aimed = replayAttentionStage(far, marks, false, about);
    expect(onGlass(aimed, 1, close)).toBe(true);
    // It is not the viewed topic's: every ember lies beyond the orbit a topic's own Readings keep (62..114 pt at the rung).
    for (const l of embers(aimed, 1)) expect(Math.hypot(l.x - a1.x, l.y - a1.y) * 8).toBeGreaterThan(114);
    for (const rung of [2, 3, 4]) expect(embers(aimed, rung).length).toBe(1);
    // WORLD is unchanged, and nothing of Lane A moves: the same bodies, lines and names at every rung.
    expect(aimed.list.layers[0]).toEqual(plain.list.layers[0]);
    for (const rung of [0, 1, 2, 3, 4]) {
      expect(aimed.list.layers[rung]!.hits).toEqual(far.list.layers[rung]!.hits);
      expect(aimed.list.layers[rung]!.labels.filter((l) => !l.id.startsWith('ATTENTION:'))).toEqual(far.list.layers[rung]!.labels);
    }
    // A mark with an established topic stays that topic's glow: no ember, in the field or anywhere.
    const bound = replayAttentionStage(far, [{ ...marks[0]!, entityId: 'THREAD:a1' }], false, about);
    expect(embers(bound, 1)).toEqual([]);
    // A WORLD view names no field: the stage is exactly as it was.
    expect(replayAttentionAbout({ cx: 0, cy: 0, scale: 1.4 })).toBeNull();
    expect(replayAttentionStage(far, marks, false, null).list.digest).toBe(plain.list.digest);
  });

  it('C3 · seek back and forth, restart: the frame and its facts at t are the same however t was reached', () => {
    const s = scene();
    const visits = [R0 + 5_300, 0, CLOCK.durationMs, R0 + 1_950, R1 + 2_000, R0 + 5_300];
    const first = visits.map((t) => JSON.stringify(replayFrameFacts(s, t), round) + tree(s, t));
    const again = scene();
    expect(visits.map((t) => JSON.stringify(replayFrameFacts(again, t), round) + tree(again, t))).toEqual(first);
  });
});
