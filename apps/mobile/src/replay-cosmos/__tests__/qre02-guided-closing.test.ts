/**
 * QRE-02 Product Experience Correction Round 01 — the GUIDED closing (the Product Owner's finding of 2026-12-09: the
 * Replay must reproduce the knowledge experience; the delayed analysis must complement it, not be summed up in one far
 * overview of the final topics).
 *
 * Proven here on SYNTHETIC history: each closing disclosure that changes what is drawn is shown after the audio with the
 * shot table's own shots, in source order; a disclosure that changes nothing drawn takes no time; nothing inside the
 * recording changes (no backdating, no invented instant, the in-call plan identical); the final map is framed last; the
 * app's time and the video's frames agree; one closing disclosure stays exactly as it always was.
 */
import { buildReplayCameraPlan, cameraAt, CLOSING_GUIDED_MAX_MS, guidedReplayClosing, replayClosingTailMs } from '../camera-plan';
import { CLOSING_HOLD_MS, EXPORT_FPS, replayExportSceneFrameCount, replayExportSchedule } from '../export-schedule';
import { replayFrameFacts } from '../frame';
import { buildReplayCosmosTimeline, closingAtMs, closingIndexAt, closingSequenceMs, knowledgeAt, knowledgeOnFrame, type ReplayCosmosMomentInput, type ReplayCosmosTimeline } from '../timeline';
import { STAGES, VIEW, sceneOf } from '../__fixtures__/synthetic-history';

const END = 24_000;
const moments = (at: (ordinal: number, start: number) => number): ReplayCosmosMomentInput[] =>
  [1, 2, 3, 4, 5, 6].map((ordinal) => ({
    ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: ordinal * 4000,
    availability: { kind: 'RECORDED', atMs: at(ordinal, (ordinal - 1) * 4000) },
  }));
const built = (input: ReplayCosmosMomentInput[]): ReplayCosmosTimeline => {
  const r = buildReplayCosmosTimeline(input, { kind: 'FULL' }, { fps: 30, mode: 'CERTIFIED' });
  if (!r.ok) throw new Error(r.reason);
  return r.timeline;
};
// 1 and 2 were available in time; 3 (a second topic), 4 (a Reading), 5 (a third topic) and 6 (nothing new drawn) only
// at the recording's end.
const LATE = built(moments((ordinal, start) => (ordinal <= 2 ? start + 4500 : END)));
const LONE = built(moments((ordinal, start) => (ordinal === 6 ? END : start + 4500)));
const GUIDED = guidedReplayClosing(LATE, STAGES);
const scene = sceneOf(GUIDED);

describe('the guided closing: delayed knowledge is shown after the audio as the knowledge before it was', () => {
  it('times each closing disclosure after the end, in source order, and gives no time to one that draws nothing new', () => {
    const times = GUIDED.closingTimesMs!;
    expect(GUIDED.closing).toEqual([3, 4, 5, 6]);
    expect(times).toHaveLength(4);
    expect(times[0]).toBe(END);
    for (let j = 1; j < times.length; j += 1) expect(times[j]!).toBeGreaterThanOrEqual(times[j - 1]!);
    expect(times[1]!).toBeGreaterThan(times[0]!);
    expect(times[2]!).toBeGreaterThan(times[1]!);
    // Moment 6 draws what moment 5 draws: it is shown with it, and takes no time of its own.
    expect(times[3]).toBe(times[2]);
    expect(closingSequenceMs(GUIDED)).toBe(times[3]! - END);
    expect(closingSequenceMs(GUIDED)).toBeLessThanOrEqual(CLOSING_GUIDED_MAX_MS);
  });

  it('changes nothing inside the recording: the same disclosures, the same camera plan, nothing of the closing before the end', () => {
    expect(GUIDED.steps).toEqual(LATE.steps);
    for (let t = 0; t < END; t += 250) { expect(knowledgeAt(GUIDED, t)).toBe(knowledgeAt(LATE, t)); expect(GUIDED.closing).not.toContain(knowledgeAt(GUIDED, t)); expect(closingIndexAt(GUIDED, t)).toBe(-1); }
    const inside = scene.plan.segments.filter((s) => s.t1 <= END);
    expect(inside).toEqual(buildReplayCameraPlan({ ...LATE, closing: [] }, STAGES, VIEW).segments);
    for (const s of scene.plan.segments) if (s.t1 > END) expect(s.t0).toBeGreaterThanOrEqual(END);
  });

  it('shows each change with the shot table\'s own shots, sourced at its own disclosure, and frames the final map last', () => {
    const after = scene.plan.segments.filter((s) => s.t1 > END);
    expect(after.length).toBeGreaterThan(2);
    expect(after[after.length - 1]!.kind).toBe('CLOSING_OVERVIEW');
    const guided = after.slice(0, -1);
    expect(guided.every((s) => s.kind !== 'CLOSING_OVERVIEW')).toBe(true);
    // Every topic the closing establishes is approached or framed by a shot of its own disclosure.
    expect(new Set(guided.map((s) => s.source.ordinal))).toEqual(new Set([3, 4, 5]));
    for (const s of guided) {
      const j = GUIDED.closing.indexOf(s.source.ordinal);
      expect(s.source.atMs).toBe(closingAtMs(GUIDED, j));
      expect(s.t0).toBeGreaterThanOrEqual(closingAtMs(GUIDED, j));
      // The shot shows knowledge already on the glass: never a disclosure later than its own.
      expect(knowledgeAt(GUIDED, s.t0)).toBe(GUIDED.closing[closingIndexAt(GUIDED, s.t0)]);
      expect(GUIDED.closing.indexOf(knowledgeAt(GUIDED, s.t0)!)).toBeGreaterThanOrEqual(j);
    }
    for (let i = 1; i < after.length; i += 1) expect(after[i]!.t0).toBeGreaterThanOrEqual(after[i - 1]!.t1);
    // A disclosure is shown only once the shots of the one before it have finished.
    for (let j = 1; j < 3; j += 1) {
      const before = guided.filter((s) => s.source.ordinal === GUIDED.closing[j - 1]);
      for (const s of before) expect(closingAtMs(GUIDED, j)).toBeGreaterThanOrEqual(s.t1);
    }
    const tail = replayClosingTailMs(GUIDED, scene.plan);
    expect(cameraAt(scene.plan, END + tail).segment).toBeNull();
  });

  it('the app\'s time and the video\'s frames agree, and the video ends held on the final map', () => {
    const frames = [...replayExportSchedule(scene)];
    const content = (END * EXPORT_FPS) / 1000;
    expect(frames).toHaveLength(replayExportSceneFrameCount(scene));
    for (const f of frames.slice(0, content)) expect(GUIDED.closing).not.toContain(f.facts.knowledge);
    expect([...new Set(frames.slice(content).map((f) => f.facts.knowledge))]).toEqual([3, 4, 6]);
    for (const f of frames) { expect(f.facts).toEqual(replayFrameFacts(scene, f.t)); expect(f.facts.knowledge).toBe(knowledgeOnFrame(GUIDED, f.index < content ? f.index : Math.ceil((f.t * 30) / 1000 - 1e-9))); }
    const hold = frames.slice(-(CLOSING_HOLD_MS * EXPORT_FPS) / 1000);
    expect(hold.every((f) => f.facts.knowledge === 6 && f.facts.mix === 1 && f.facts.segment === null)).toBe(true);
  });

  it('one closing disclosure (or none) is exactly the closing display as it was', () => {
    expect(guidedReplayClosing(LONE, STAGES)).toBe(LONE);
    const none = { ...LATE, closing: [] };
    expect(guidedReplayClosing(none, STAGES)).toBe(none);
  });

  it('the plan is the same whatever the view: the times come from the reference view alone', () => {
    const tall = buildReplayCameraPlan(GUIDED, STAGES, { width: 412, height: 915 });
    expect(tall.segments.map((s) => [s.kind, s.t0, s.t1, s.source.ordinal])).toEqual(buildReplayCameraPlan(GUIDED, STAGES, { width: 360, height: 640 }).segments.map((s) => [s.kind, s.t0, s.t1, s.source.ordinal]));
  });
});
