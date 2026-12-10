/**
 * QRE-02 Product Experience Correction Round 01 — the CLOSING SEQUENCE (the Product Owner's decision of 2026-12-09, which
 * changes the closing display alone): analysis that became available only at or after the presentation's end is stepped
 * through AFTER the audio, one disclosure at a time, instead of one jump to the last of them.
 *
 * Proven here on SYNTHETIC history: nothing of the closing is drawn before the end; no disclosure is moved earlier or
 * given an invented instant; every closing disclosure is shown, in source order; the app's time and the video's frames
 * agree; the camera goes out to the final map only after the end; one closing disclosure is exactly as it always was.
 */
import { buildReplayCameraPlan, cameraAt, CLOSING_SETTLE_MS, replayClosingTailMs } from '../camera-plan';
import { CLOSING_HOLD_MS, EXPORT_FPS, replayExportFrameCount, replayExportSceneFrameCount, replayExportSchedule } from '../export-schedule';
import { REVEAL_MS, replayFrameFacts } from '../frame';
import {
  buildReplayCosmosTimeline, causalFrame, closingAtMs, closingSequenceMs, closingStepMs, CLOSING_SEQUENCE_MAX_MS, CLOSING_STEP_MS, knowledgeAt, knowledgeOnFrame,
  type ReplayCosmosMomentInput, type ReplayCosmosTimeline,
} from '../timeline';
import { CROSS, MOMENTS, REPLAY, RUN0, RUN1, VERSION, pace } from '../../original-audio/__fixtures__/replay-audio-world';
import { planFor } from '../../original-audio/replay-audio-clock';
import { decodeReplayAvailability } from '../../original-audio/replay-availability';
import { readingPaceMs } from '../../replay-player';
import { replayPresentationClock, withReplayAvailability } from '../presentation-clock';
import { replayStageTimeline } from '../stage-timeline';
import { STAGES, VIEW, sceneOf } from '../__fixtures__/synthetic-history';

// Six moments of 4 s (24 s). `at`: each moment's certified availability on the presentation clock.
const moments = (at: (ordinal: number, start: number) => number): ReplayCosmosMomentInput[] =>
  [1, 2, 3, 4, 5, 6].map((ordinal) => ({
    ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: ordinal * 4000,
    availability: { kind: 'RECORDED', atMs: at(ordinal, (ordinal - 1) * 4000) },
  }));
const built = (input: ReplayCosmosMomentInput[], scope: Parameters<typeof buildReplayCosmosTimeline>[1] = { kind: 'FULL' }): ReplayCosmosTimeline => {
  const r = buildReplayCosmosTimeline(input, scope, { fps: 30, mode: 'CERTIFIED' });
  if (!r.ok) throw new Error(r.reason);
  return r.timeline;
};
const END = 24_000;
// The analysis ran behind the conversation: 1 and 2 were available in time; 3 – 6 only at the recording's end.
const LATE = built(moments((ordinal, start) => (ordinal <= 2 ? start + 4500 : END)));
// Only the last speech's knowledge completes at the end: the closing display as it always was.
const LONE = built(moments((ordinal, start) => (ordinal === 6 ? END : start + 4500)));

describe('the closing sequence: late analysis is stepped through after the audio, never before it', () => {
  it('keeps every late disclosure out of the recording, and lists all of them in source order', () => {
    expect(LATE.steps.map((s) => s.ordinal)).toEqual([1, 2]);
    expect(LATE.closing).toEqual([3, 4, 5, 6]);
    expect(LATE.afterEnd).toEqual([]);
    expect(closingStepMs(LATE)).toBe(CLOSING_STEP_MS);
    expect(closingSequenceMs(LATE)).toBe(3 * CLOSING_STEP_MS);
  });

  it('draws nothing of the closing before the end, then each disclosure at its own time, the last one resting', () => {
    for (let t = 0; t < END; t += 37) expect(LATE.closing).not.toContain(knowledgeAt(LATE, t));
    expect(knowledgeAt(LATE, END - 1)).toBe(2);
    LATE.closing.forEach((ordinal, j) => {
      expect(closingAtMs(LATE, j)).toBe(END + j * CLOSING_STEP_MS);
      expect(closingAtMs(LATE, j)).toBeGreaterThanOrEqual(END);
      expect(knowledgeAt(LATE, closingAtMs(LATE, j))).toBe(ordinal);
      if (j > 0) expect(knowledgeAt(LATE, closingAtMs(LATE, j) - 1)).toBe(LATE.closing[j - 1]);
    });
    expect(knowledgeAt(LATE, END + 60_000)).toBe(6);
  });

  it('is causal on frames exactly as in time: a closing disclosure first on the first frame at or after its time', () => {
    const last = causalFrame(closingAtMs(LATE, 3), 30) + 30;
    for (let frame = 0; frame <= last; frame += 1) expect(knowledgeOnFrame(LATE, frame)).toBe(knowledgeAt(LATE, (frame * 1000) / 30));
    LATE.closing.forEach((ordinal, j) => {
      const first = causalFrame(closingAtMs(LATE, j), 30);
      expect(knowledgeOnFrame(LATE, first)).toBe(ordinal);
      expect(knowledgeOnFrame(LATE, first - 1)).not.toBe(ordinal);
    });
  });

  it('shows every disclosure of a long list too: the interval shortens, the sequence never exceeds its maximum', () => {
    const many = { closing: Array.from({ length: 61 }, (_, i) => i + 1), durationMs: END };
    expect(closingSequenceMs(many)).toBeCloseTo(CLOSING_SEQUENCE_MAX_MS, 6);
    expect(closingStepMs(many)).toBeLessThan(CLOSING_STEP_MS);
    const tl = { ...LATE, closing: many.closing };
    const seen = new Set<number | null>();
    for (let t = END; t <= END + CLOSING_SEQUENCE_MAX_MS + 1; t += 1000 / 60) seen.add(knowledgeAt(tl, t));
    for (const ordinal of many.closing) expect(seen.has(ordinal)).toBe(true);
  });

  it('a scope that ends before the presentation\'s end draws no closing: the late disclosures stay after its end', () => {
    const cut = built(moments((ordinal, start) => (ordinal <= 2 ? start + 4500 : END)), { kind: 'RANGE', startMs: 0, endMs: 20_000 });
    expect(cut.closing).toEqual([]);
    expect(cut.afterEnd).toEqual([3, 4, 5, 6]);
    expect(knowledgeAt(cut, cut.durationMs + 10_000)).toBe(2);
    expect(replayClosingTailMs(cut, buildReplayCameraPlan(cut, STAGES, VIEW))).toBe(0);
  });

  it('one closing disclosure is exactly the closing display as it was: no sequence, no camera segment, no tail', () => {
    expect(LONE.closing).toEqual([6]);
    expect(closingSequenceMs(LONE)).toBe(0);
    expect(knowledgeAt(LONE, END - 1)).toBe(5);
    expect(knowledgeAt(LONE, END)).toBe(6);
    const plan = buildReplayCameraPlan(LONE, STAGES, VIEW);
    expect(plan).toEqual(buildReplayCameraPlan({ ...LONE, closing: [] }, STAGES, VIEW));
    expect(replayClosingTailMs(LONE, plan)).toBe(0);
    const facts = replayFrameFacts(sceneOf(LONE), END);
    expect([facts.knowledge, facts.previous, facts.mix]).toEqual([6, null, 1]);
    expect(replayExportSceneFrameCount(sceneOf(LONE))).toBe(replayExportFrameCount(END));
  });
});

describe('the closing sequence on the stage: reveal, camera and the exported video', () => {
  const scene = sceneOf(LATE);
  const tail = replayClosingTailMs(LATE, scene.plan);

  it('reveals each closing disclosure after the first over the one before it, at its own time', () => {
    const first = replayFrameFacts(scene, END);
    expect([first.knowledge, first.mix]).toEqual([3, 1]);
    const second = replayFrameFacts(scene, closingAtMs(LATE, 1));
    expect([second.knowledge, second.previous]).toEqual([4, 3]);
    expect(second.mix).toBeLessThan(1);
    const settled = replayFrameFacts(scene, closingAtMs(LATE, 1) + 700);
    expect([settled.knowledge, settled.previous, settled.mix]).toEqual([4, null, 1]);
  });

  it('moves the camera to the final map only after the end, and within the tail', () => {
    const inside = scene.plan.segments.filter((s) => s.t1 <= END);
    expect(inside).toEqual(buildReplayCameraPlan({ ...LATE, closing: [] }, STAGES, VIEW).segments);
    const after = scene.plan.segments.filter((s) => s.t1 > END);
    expect(after.length).toBeLessThanOrEqual(1);
    for (const s of after) { expect(s.t0).toBeGreaterThanOrEqual(END); expect(s.kind).toBe('CLOSING_OVERVIEW'); }
    expect(CLOSING_SETTLE_MS).toBe(REVEAL_MS);
    expect(tail).toBeGreaterThanOrEqual(closingSequenceMs(LATE) + REVEAL_MS);
    expect(cameraAt(scene.plan, END + tail).segment).toBeNull();
  });

  it('exports the content, then the whole sequence, then the two-second hold on the final map', () => {
    const frames = [...replayExportSchedule(scene)];
    const content = (END * EXPORT_FPS) / 1000;
    expect(frames).toHaveLength(replayExportSceneFrameCount(scene));
    expect(frames).toHaveLength(content + Math.ceil((tail * EXPORT_FPS) / 1000 - 1e-9) + (CLOSING_HOLD_MS * EXPORT_FPS) / 1000);
    for (const f of frames.slice(0, content)) { expect(f.closing).toBe(false); expect(LATE.closing).not.toContain(f.facts.knowledge); }
    const shown = frames.slice(content).map((f) => f.facts.knowledge);
    expect([...new Set(shown)]).toEqual([3, 4, 5, 6]);
    const hold = frames.slice(-(CLOSING_HOLD_MS * EXPORT_FPS) / 1000);
    expect(hold.every((f) => f.facts.knowledge === 6 && f.facts.mix === 1 && f.facts.segment === null)).toBe(true);
    for (const f of frames) expect(f.facts).toEqual(replayFrameFacts(scene, f.t));
  });
});

// ── the real shape of QRE-02: analysis that settled after the recording, through the phone's own availability binding ──

describe('analysis that settled after the recording: bound to the recordings\' end, never drawn inside them', () => {
  const PLAN = planFor(MOMENTS, [{ durationMs: 9_000, spans: RUN0 }, { durationMs: 5_000, spans: RUN1 }], [CROSS])!;
  const CLOCK = replayPresentationClock(PLAN, MOMENTS, (m) => readingPaceMs(m.text ?? ''))!;
  const R0 = pace('first');
  const DIGEST = `sha256:${'a'.repeat(64)}`;
  type P = { kind: 'IN_RECORDING'; runIndex: number; fileMs: number } | { kind: 'AFTER_END' };
  const answer = (placements: Record<number, P>) => decodeReplayAvailability({
    replayId: REPLAY, versionId: VERSION, revision: 1, sourceWindowBindingDigest: DIGEST, mapDigest: DIGEST, ledgerWatermark: { sp: 4, seq: 1 },
    moments: Object.entries(placements).map(([ordinal, placement]) => ({ ordinal: Number(ordinal), state: 'RECORDED', placement })),
  }, { replayId: REPLAY, versionId: VERSION, runs: PLAN.runs })!;
  const LATE_ANSWER = answer({ 1: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 200 }, 2: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 6_400 }, 3: { kind: 'AFTER_END' }, 4: { kind: 'AFTER_END' }, 5: { kind: 'AFTER_END' }, 6: { kind: 'AFTER_END' } });
  const stage = (a: ReturnType<typeof answer>) => replayStageTimeline(CLOCK.inputs, { kind: 'FULL' }, { kind: 'AUDIO', presentation: CLOCK, availability: { kind: 'BOUND', answer: a } }, 30)!;

  it('binds only the trailing late moments of a certifying recording, to the end of the presented recordings', () => {
    const inputs = withReplayAvailability(CLOCK, LATE_ANSWER);
    expect(inputs.map((i) => i.availability.kind)).toEqual(['RECORDED', 'RECORDED', 'AFTER_END', 'AFTER_END', 'AFTER_END', 'AFTER_END']);
    // 3 and 4 are of the recording that certified 1 and 2: bound. 5 is a text moment and 6 is of a recording that
    // certified nothing: no bound of their own (they follow the knowledge before them, as every moment does).
    expect(inputs.map((i) => (i.availability.kind === 'AFTER_END' ? i.availability.notBeforeMs ?? null : null))).toEqual([null, null, CLOCK.durationMs, CLOCK.durationMs, null, null]);
  });

  it('draws the certified knowledge at its instants and steps the late knowledge after the audio, labelled non-exact', () => {
    const s = stage(LATE_ANSWER);
    expect(s.kind).toBe('SOURCE_ORDER');
    expect(s.timeline.steps.map((x) => [x.ordinal, x.atMs, x.availability])).toEqual([[1, R0 + 200, 'RECORDED'], [2, R0 + 6_400, 'RECORDED']]);
    expect(s.timeline.closing).toEqual([3, 4, 5, 6]);
    expect(s.timeline.unrecorded).toEqual([3, 4, 5, 6]);
    // Before the correction the four were drawn together at their speech, inside the recording they were never in.
    for (let t = 0; t < s.timeline.durationMs; t += 50) expect([3, 4, 5, 6]).not.toContain(knowledgeAt(s.timeline, t));
    expect([0, 1, 2, 3].map((j) => knowledgeAt(s.timeline, closingAtMs(s.timeline, j)))).toEqual([3, 4, 5, 6]);
  });

  it('a call that certifies nothing (iOS) and an AFTER_END before a certified moment keep S4-CORRECTION-01\'s source order', () => {
    const ios = withReplayAvailability(CLOCK, answer({ 1: { kind: 'AFTER_END' }, 2: { kind: 'AFTER_END' }, 3: { kind: 'AFTER_END' }, 4: { kind: 'AFTER_END' }, 5: { kind: 'AFTER_END' }, 6: { kind: 'AFTER_END' } }));
    expect(ios.every((i) => i.availability.kind === 'AFTER_END' && i.availability.notBeforeMs === undefined)).toBe(true);
    const mixed = withReplayAvailability(CLOCK, answer({ 1: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 200 }, 2: { kind: 'AFTER_END' }, 3: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 8_000 }, 4: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 9_000 }, 5: { kind: 'IN_RECORDING', runIndex: 0, fileMs: 9_000 }, 6: { kind: 'IN_RECORDING', runIndex: 1, fileMs: 5_000 } }));
    expect(mixed[1]!.availability).toEqual({ kind: 'AFTER_END' });
  });
});
