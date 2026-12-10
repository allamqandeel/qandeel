/**
 * REPLAY-COSMOS-01 — the deterministic ReplayCameraPlan: ONE guided camera, shared by the app and the video.
 *
 * The plan is DATA built once from the scoped timeline and the production stage of each disclosed moment: a list of
 * segments, each justified by ONE disclosure step and aimed only at marks that step (or an earlier one) had already
 * disclosed, and never starting before that step's disclosure time. `cameraAt(plan, t)` is pure: nothing reads a clock,
 * a touch, the export's speed or the reader's pinch, so a seek to t draws what playing to t draws, and the app and the
 * video cannot drift apart. Between segments the camera HOLDS. (The reader's own free camera in the app is presentation
 * state of `ReplayCosmosWorld`, drawn instead of the plan's camera; it never enters, moves or rewrites the plan.)
 *
 * Ported from the REPLAY-LOCAL-02 proof (camera-plan v1, the van Wijk–Nuij path, ρ = √2). The depth vocabulary is the
 * production COSMOS one (scale 8^rung over the Personal rungs).
 *
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7), v1.3:
 *  - the path, the framing and the shot table are the SHARED guided camera (`../cosmos/camera-motion`: `guidedPath`,
 *    `frameCamera` / `approachCamera`, `shotsForCue`), moved there from v1.2 unchanged, so Live, the Replay and its video
 *    speak one camera vocabulary. This plan derives each step's cues from consecutive HISTORICAL stages, in v1.2's order
 *    (the topic, rename or return shot; then the topics' relation changes; then the Reading's appearance), and lays the
 *    shots out exactly as v1.2 did; held to a frozen v1.2 oracle number for number
 *    (`__tests__/cosmos-camera-motion-replay.test.ts`);
 *  - FOLLOW to a related topic (the table's Task 7 rule): ONE relation newly established at a step between the topic the
 *    camera is aimed at and another drawn topic is framed (REVEAL_CONNECTION), then, after `FOLLOW_HOLD_MS`, approached
 *    on the OTHER topic at THREAD (FOLLOW_CONNECTION). Both are justified by that step and start no earlier than it;
 *  - ONE schedule on every surface: which segments exist and their t0 / t1 are timed on the reference view
 *    (`REPLAY_REFERENCE_VIEW`, the export's 360 × 640), and only the cameras are resolved for the view asked for. A
 *    duration follows the path length S, which depends on the view's width, so before v1.3 the app (its own frame) and
 *    the video (360 × 640) could move at different times for the same Replay. The export's own plan is unchanged.
 *
 * PROPOSED (VG-CP2A): every duration, the ease, the framing margins and the shot vocabulary. A Replay records no
 * inspection, so INSPECT_ANALYTICAL (in the proof) is not planned here.
 */
import type { NasijCamera } from '../cosmos/core/camera';
import { shotsForCue, type CameraCue, type CameraSituation } from '../cosmos/camera-motion/choreography';
import { guidedCameraAt, guidedDurationFor, guidedPath, type GuidedPath } from '../cosmos/camera-motion/path';
import { frameCamera, ORIGIN_CAMERA, type ShotKind } from '../cosmos/camera-motion/shots';
import { markOf, marksOf, type ReplayMomentStage } from './stages';
import { CLOSING_STEP_MS, closingSequenceMs, knowledgeAt, type ReplayCosmosTimeline } from './timeline';

export type { ShotKind };

export const CAMERA_PLAN_VERSION = 'REPLAY-COSMOS-01/camera-plan/v1.3 (COSMOS-CAMERA-MOTION-UNIFICATION-01, RECOVERY-01 Task 7: the shared guided camera, FOLLOW to a related topic, one schedule on the reference view; van Wijk–Nuij, rho √2; vocabulary PROPOSED, VG-CP2A; MAP-RECOVERY-01 M5 rename / return, FIX-4 topic relations)';

export interface ReplayView { readonly width: number; readonly height: number }

/**
 * Task 7: the ONE view a Replay's camera schedule is timed on — the exported video's world (`REPLAY_EXPORT_WORLD`,
 * 360 × 640; equality held by a test, not imported: the export depends on this module, never the reverse).
 */
export const REPLAY_REFERENCE_VIEW: ReplayView = Object.freeze({ width: 360, height: 640 });
/** The deepest rung a Replay's guided shot reaches: SESSION (v1.2's own). */
export const REPLAY_DEPTH_CEILING = 2;

export interface CameraSegment {
  readonly id: string;
  readonly kind: ShotKind;
  /** Scoped ms. */
  readonly t0: number;
  readonly t1: number;
  /** The historical justification: the step (moment ordinal), its disclosure time, and the disclosed marks it is about. */
  readonly source: { readonly ordinal: number; readonly atMs: number; readonly ids: readonly string[] };
  readonly from: NasijCamera;
  readonly to: NasijCamera;
  /** The van Wijk–Nuij path length S (screen-width units) of this segment in the plan's view. */
  readonly pathS: number;
}

export interface ReplayCameraPlan {
  readonly version: string;
  readonly view: ReplayView;
  readonly initial: NasijCamera;
  readonly segments: readonly CameraSegment[];
  readonly durationMs: number;
}

/** Each Thread mark's label on the stage's WORLD rung: the name the Replay disclosed for it at that moment. */
const namesOf = (stage: ReplayMomentStage): Map<string, string> =>
  new Map((stage.list.layers[0]?.labels ?? []).filter((l) => l.id.startsWith('THREAD:')).map((l) => [l.id, l.text] as const));

const threadPoints = (stage: ReplayMomentStage): { x: number; y: number }[] =>
  marksOf(stage.list).threads.map((id) => markOf(stage.list, 0, id)).filter((p): p is NonNullable<typeof p> => p !== null);

/** What the shot table may aim at on a historical stage: only its own drawn marks (an appearance by its exact hit id). */
const situationOf = (stage: ReplayMomentStage, view: ReplayView, topics: readonly string[], aimed: string | null): CameraSituation => ({
  view, topics, aimed, depthCeiling: REPLAY_DEPTH_CEILING,
  pointOf: (rung, id) => (id.includes('@') ? stage.list.layers[rung]?.hits.find((h) => h.id === id) ?? null : markOf(stage.list, rung, id)),
});

/**
 * Build the plan. `stages`: the production stage of each ordinal the timeline draws (its opening knowledge included).
 * Rules (PROPOSED vocabulary; the shots themselves are `shotsForCue`'s):
 *  - the scope opens framing the topics its opening knowledge holds, at FAR (or the world's origin when it holds none);
 *  - a step that establishes a topic: APPROACH_TOPIC to it at MID; the 3rd, 6th … topic: FRAME_ESTABLISHED_TOPICS;
 *  - a step that binds a Reading to its Thread (the Personal map's one relation): REVEAL_CONNECTION, FOLLOW_CONNECTION;
 *  - MAP-RECOVERY-01 (M5): a step that establishes no topic but RENAMES one (its name as the Replay disclosed it at that
 *    TC changed), or the conversation came back to one (its historical state at that TC says it was reopened):
 *    APPROACH_TOPIC to that topic, unless the camera is already aimed at it, or this step's Reading is revealed on it;
 *  - MAP-RECOVERY-01 FIX-4 (the Product Owner's D4, 2026-12-02): a step at which a relation between two drawn topics was
 *    understood, corrected (its kind changed) or withdrawn: REVEAL_CONNECTION framing every topic of those relations (the
 *    strand appears, changes or goes while both are on screen), after that step's own topic or rename shot; Task 7: ONE
 *    relation newly understood from the topic aimed at is then FOLLOWed to the related topic after the hold;
 *  - CLOSING_OVERVIEW at FAR once the last step's segments end, if the scope leaves room;
 *  - a segment never starts before its step's disclosure time, nor before the previous segment ends (plus its hold); a
 *    segment that would be cut below 400 ms by the scope's end is not planned (the camera holds instead of jerking).
 * Timing is the reference view's (`REPLAY_REFERENCE_VIEW`); the cameras are `view`'s.
 */
export function buildReplayCameraPlan(timeline: ReplayCosmosTimeline, stages: ReadonlyMap<number, ReplayMomentStage>, view: ReplayView): ReplayCameraPlan {
  // A timeline that carries the guided closing's times is planned with the guided closing's shots: both come from the one
  // layout below, timed on the reference view, so the times a disclosure is shown at and the shots that show it agree.
  if (timeline.closingTimesMs === undefined) return layout(timeline, stages, view, null).plan;
  const rested = layout(timeline, stages, view, CLOSING_DWELL_MS);
  return (rested.closingMs > CLOSING_GUIDED_MAX_MS ? layout(timeline, stages, view, 0) : rested).plan;
}

/** The guided closing: how long a closing change rests on the glass after its shots before the next one is shown. */
export const CLOSING_DWELL_MS = 1200;
/** The longest a guided closing may run; a longer one drops its rests, and beyond that the uniform sequence stands. */
export const CLOSING_GUIDED_MAX_MS = 90_000;

/** What a stage draws, as one comparable value: two closing disclosures that draw the same are one visible state. */
const drawnOf = (stage: ReplayMomentStage): string =>
  JSON.stringify([stage.list.layers.map((l) => [l.hits.map((h) => h.id), l.labels.map((x) => [x.id, x.text])]), stage.relations, stage.reopened]);

/**
 * The GUIDED closing (the Product Owner's finding of 2026-12-09): the knowledge that completed after the recording is
 * shown after the audio as the knowledge before it was — each closing disclosure that CHANGES what the stage draws is
 * shown once the camera is free, with the very shots the shot table gives that change (a topic approached, a relation
 * revealed and followed, a Reading's appearance), rests, and only then the next; a disclosure that changes nothing drawn
 * takes no time. The final map is framed last. Returns the timeline carrying those times (`closingTimesMs`), or the
 * timeline as it is when there is no sequence to guide (at most one closing disclosure) or the guided closing would run
 * longer than `CLOSING_GUIDED_MAX_MS` even without its rests (the uniform sequence then stands). Nothing is moved before
 * the presentation's end, nothing is invented: every time follows from the disclosed stages alone, on the reference view.
 */
export function guidedReplayClosing(timeline: ReplayCosmosTimeline, stages: ReadonlyMap<number, ReplayMomentStage>): ReplayCosmosTimeline {
  if (timeline.closing.length <= 1) return timeline;
  const bare: ReplayCosmosTimeline = { ...timeline, closingTimesMs: undefined };
  let laid = layout(bare, stages, REPLAY_REFERENCE_VIEW, CLOSING_DWELL_MS);
  if (laid.closingMs > CLOSING_GUIDED_MAX_MS) laid = layout(bare, stages, REPLAY_REFERENCE_VIEW, 0);
  if (laid.times === null || laid.closingMs > CLOSING_GUIDED_MAX_MS) return bare;
  return { ...timeline, closingTimesMs: laid.times };
}

/** The one layout: the plan, and (guided: `dwell` not null) the closing's times and how long the closing runs. */
function layout(timeline: ReplayCosmosTimeline, stages: ReadonlyMap<number, ReplayMomentStage>, view: ReplayView, dwell: number | null): { readonly plan: ReplayCameraPlan; readonly times: number[] | null; readonly closingMs: number } {
  const REF = REPLAY_REFERENCE_VIEW;
  const same = view.width === REF.width && view.height === REF.height;
  const opening = timeline.initialOrdinal === null ? null : stages.get(timeline.initialOrdinal) ?? null;
  const openingFrame = (v: ReplayView) => (opening === null ? ORIGIN_CAMERA : frameCamera(v, threadPoints(opening), 1));
  const initialRef = openingFrame(REF);
  const initial = same ? initialRef : openingFrame(view);
  const segments: CameraSegment[] = [];
  // Two chains of the same shots: the reference view's times every segment, `view`'s is what is drawn.
  let camRef = initialRef; let cam = initial; let freeAt = 0; let n = 0;
  /** The guided closing's phase: its segments run after the presentation's end and are not cut by it. */
  let past = false;
  const push = (kind: ShotKind, ordinal: number, atMs: number, ids: readonly string[], toRef: NasijCamera, to: NasijCamera, fixed?: number, holdBefore = 0): void => {
    const free = freeAt + holdBefore;
    const t0 = Math.max(atMs, free);
    const path = guidedPath(REF, camRef, toRef);
    const natural = t0 + (fixed ?? guidedDurationFor(path.S));
    const t1 = past ? natural : Math.min(timeline.durationMs, natural);
    if (t1 - t0 < 400) return;
    n += 1;
    segments.push({ id: `S${n}`, kind, t0, t1, source: { ordinal, atMs, ids: [...ids] }, from: cam, to, pathS: same ? path.S : guidedPath(view, cam, to).S });
    camRef = toRef; cam = to; freeAt = t1;
  };
  // The topic the camera's last close-up is aimed at (null: none, or every topic framed).
  let aimed: string | null = null;
  /** One cue's shots, asked of the table on both views (a shot's existence, kind and aim never depend on the view). */
  const play = (cue: CameraCue, stage: ReplayMomentStage, topics: readonly string[], ordinal: number, atMs: number, framed?: readonly string[]): void => {
    const ref = shotsForCue(cue, situationOf(stage, REF, topics, aimed));
    const own = same ? ref : shotsForCue(cue, situationOf(stage, view, topics, aimed));
    ref.forEach((shot, i) => {
      const drawn = own[i];
      if (drawn === undefined || drawn.kind !== shot.kind) throw new Error('buildReplayCameraPlan: a guided shot must not depend on the view');
      // v1.2: a framing of established topics is justified by every topic the step established.
      push(shot.kind, ordinal, atMs, shot.kind === 'FRAME_ESTABLISHED_TOPICS' && framed !== undefined ? framed : shot.ids, shot.to, drawn.to, shot.fixedMs, shot.holdBeforeMs);
      aimed = shot.aims;
    });
  };
  let before = opening === null ? { threads: [] as readonly string[], readings: [] as readonly string[] } : marksOf(opening.list);
  let last: ReplayMomentStage | null = opening;
  let namesBefore = opening === null ? new Map<string, string>() : namesOf(opening);
  let reopenedBefore: readonly string[] = opening === null ? [] : opening.reopened;
  const relationKey = (r: { a: string; b: string }) => `${r.a}|${r.b}`;
  const relationsOf = (stage: ReplayMomentStage | null) => new Map((stage?.relations ?? []).map((r) => [relationKey(r), r] as const));
  let relationsBefore = relationsOf(opening);
  /** One disclosure's shots: the cues its stage gives against the stage before it, in v1.2's order. */
  const disclose = (stage: ReplayMomentStage, step: { readonly ordinal: number; readonly atMs: number }): void => {
    const now = marksOf(stage.list);
    const topics = now.threads.filter((id) => !before.threads.includes(id));
    const readings = now.readings.filter((id) => !before.readings.includes(id));
    const appearance = readings.length === 0 ? null : stage.list.layers[2]?.hits.find((h) => h.id.split('@')[0] === readings[0]) ?? null;
    const hostId = appearance === null ? undefined : stage.hosts.get(appearance.id);
    const host = hostId === undefined ? null : markOf(stage.list, 2, hostId);
    if (topics.length > 0) play({ kind: 'TOPIC_ESTABLISHED', topic: topics[0], topicCount: now.threads.length }, stage, now.threads, step.ordinal, step.atMs, topics);
    else {
      const names = namesOf(stage);
      const renamed = now.threads.find((id) => namesBefore.has(id) && names.has(id) && names.get(id) !== namesBefore.get(id)) ?? null;
      const returned = stage.reopened.find((id) => !reopenedBefore.includes(id)) ?? null;
      const target = renamed ?? returned;
      // This step's connection is revealed on it anyway: the camera goes there without a detour (an aimed topic: the table).
      if (target !== null && !(host !== null && target === hostId)) play({ kind: renamed !== null ? 'TOPIC_RENAMED' : 'TOPIC_RETURNED', topic: target }, stage, now.threads, step.ordinal, step.atMs);
    }
    // FIX-4: a relation understood, corrected or withdrawn at this step, between topics drawn now (Task 7: `established`
    // when the pair was not related before this step).
    const relationsNow = relationsOf(stage);
    const changed = [...new Set([...relationsNow.keys(), ...relationsBefore.keys()])]
      .filter((key) => relationsNow.get(key)?.kind !== relationsBefore.get(key)?.kind)
      .map((key) => ({ r: relationsNow.get(key) ?? relationsBefore.get(key), established: !relationsBefore.has(key) }))
      .filter((c): c is { r: NonNullable<typeof c.r>; established: boolean } => c.r !== undefined && now.threads.includes(c.r.a) && now.threads.includes(c.r.b));
    if (changed.length > 0) play({ kind: 'RELATION_CHANGED', pairs: changed.map((c) => ({ a: c.r.a, b: c.r.b, established: c.established })) }, stage, now.threads, step.ordinal, step.atMs);
    if (appearance !== null && host !== null && hostId !== undefined) play({ kind: 'KNOWLEDGE_ADDED', topic: hostId, mark: appearance.id }, stage, now.threads, step.ordinal, step.atMs);
    before = now; last = stage; namesBefore = namesOf(stage); reopenedBefore = stage.reopened; relationsBefore = relationsNow;
  };
  for (const step of timeline.steps) {
    const stage = stages.get(step.ordinal);
    if (stage !== undefined) disclose(stage, step);
  }
  if (last !== null && timeline.steps.length > 0) {
    const room = timeline.durationMs - freeAt;
    if (room >= 4000) {
      const step = timeline.steps[timeline.steps.length - 1];
      const closingRef = frameCamera(REF, threadPoints(last), 1);
      push('CLOSING_OVERVIEW', step.ordinal, Math.max(step.atMs, timeline.durationMs - 4000), [], closingRef, same ? closingRef : frameCamera(view, threadPoints(last), 1));
    }
  }
  // The closing sequence (QRE-02 correction round 01): several disclosures are stepped through AFTER the audio has
  // ended, so the camera goes out to frame every topic of the final map from the presentation's end — the one segment
  // that runs past `durationMs`. One closing disclosure (or none) plans nothing here: the plan is exactly as before.
  let times: number[] | null = null; let closingMs = 0;
  if (timeline.closing.length > 1 && dwell !== null) {
    // The guided closing: each closing disclosure that changes what is drawn, at the camera's next free instant, with its
    // own shots; then the final map.
    past = true; times = [];
    let cursor = Math.max(timeline.durationMs, freeAt);
    let shownAt = timeline.durationMs;
    let drawn = last === null ? null : drawnOf(last as ReplayMomentStage);
    for (const ordinal of timeline.closing) {
      const stage = stages.get(ordinal);
      const now = stage === undefined ? drawn : drawnOf(stage);
      if (stage === undefined || now === drawn) { times.push(shownAt); if (stage !== undefined) last = stage; continue; }
      const at = times.length === 0 ? timeline.durationMs : cursor;
      const had = segments.length;
      disclose(stage, { ordinal, atMs: at });
      times.push(at); shownAt = at; drawn = now;
      cursor = segments.length > had ? freeAt + dwell : Math.max(cursor, at + CLOSING_STEP_MS);
    }
    const final = last as ReplayMomentStage | null;
    if (final !== null) {
      const toRef = frameCamera(REF, threadPoints(final), 1);
      push('CLOSING_OVERVIEW', final.ordinal, cursor, [], toRef, same ? toRef : frameCamera(view, threadPoints(final), 1));
    }
    closingMs = Math.max(cursor, freeAt) - timeline.durationMs;
  } else if (timeline.closing.length > 1) {
    const final = stages.get(timeline.closing[timeline.closing.length - 1]!);
    if (final !== undefined) {
      const toRef = frameCamera(REF, threadPoints(final), 1);
      const to = same ? toRef : frameCamera(view, threadPoints(final), 1);
      const path = guidedPath(REF, camRef, toRef);
      const t0 = Math.max(timeline.durationMs, freeAt);
      if (path.S > 0) {
        n += 1;
        segments.push({ id: `S${n}`, kind: 'CLOSING_OVERVIEW', t0, t1: t0 + guidedDurationFor(path.S), source: { ordinal: final.ordinal, atMs: timeline.durationMs, ids: [] }, from: cam, to, pathS: same ? path.S : guidedPath(view, cam, to).S });
      }
    }
  }
  return { plan: { version: CAMERA_PLAN_VERSION, view, initial, segments, durationMs: timeline.durationMs }, times, closingMs };
}

/** The reveal of the last closing disclosure (the frame's REVEAL_MS, pinned equal by the closing-sequence suite). */
export const CLOSING_SETTLE_MS = 600;

/**
 * How long the stage keeps moving after the presentation's end: the closing sequence, and the camera's way out to its
 * overview, whichever ends later (0: at most one closing disclosure — the closing display as it always was).
 */
export function replayClosingTailMs(timeline: ReplayCosmosTimeline, plan: ReplayCameraPlan): number {
  const last = plan.segments[plan.segments.length - 1];
  const sequence = closingSequenceMs(timeline);
  // The last closing disclosure is revealed in full (the frame's reveal time) before the stage rests.
  return Math.max(0, sequence > 0 ? sequence + CLOSING_SETTLE_MS : 0, last === undefined ? 0 : last.t1 - timeline.durationMs);
}

const paths = new WeakMap<CameraSegment, GuidedPath>();

/** The camera at scoped time t (ms), and the camera the current segment is aimed at (the label anchor). Pure. */
export function cameraAt(plan: ReplayCameraPlan, t: number): { readonly camera: NasijCamera; readonly anchor: NasijCamera; readonly segment: CameraSegment | null } {
  let last: CameraSegment | null = null;
  for (const s of plan.segments) {
    if (t < s.t0) break;
    if (t < s.t1) {
      let path = paths.get(s);
      if (path === undefined) { path = guidedPath(plan.view, s.from, s.to); paths.set(s, path); }
      return { camera: guidedCameraAt(path, plan.view.width, (t - s.t0) / (s.t1 - s.t0)), anchor: s.to, segment: s };
    }
    last = s;
  }
  const c = last === null ? plan.initial : last.to;
  return { camera: c, anchor: c, segment: null };
}

/** Every segment targets only marks visible at its start (the no-future rule for the camera); the ids it fails on. */
export function planFutureViolations(plan: ReplayCameraPlan, timeline: ReplayCosmosTimeline, stages: ReadonlyMap<number, ReplayMomentStage>): string[] {
  const out: string[] = [];
  for (const s of plan.segments) {
    const visible = knowledgeAt(timeline, s.t0);
    const stage = visible === null ? null : stages.get(visible) ?? null;
    const marks = stage === null ? { threads: [], readings: [] } : marksOf(stage.list);
    for (const id of s.source.ids) if (!marks.threads.includes(id) && !marks.readings.includes(id)) out.push(`${s.id}:${id}`);
    if (s.t0 < s.source.atMs) out.push(`${s.id}:starts-before-its-step`);
  }
  return out;
}
