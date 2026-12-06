/**
 * @jest-environment node
 */
// COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7) — the Replay camera plan v1.3 on the shared guided camera, held
// to a frozen v1.2 oracle; one schedule for the app and the export; FOLLOW to a related topic only from the relation's own
// step; the reader's free camera unable to reach the export; the SP evidence selection and the mid-zoom label rest.
// Synthetic histories only (no customer content).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { DisclosedThreadRelation } from '@qandeel/runtime';

import { FOLLOW_HOLD_MS } from '../../cosmos/camera-motion/choreography';
import { rungScale, type StageLabel, type StageWords } from '../../cosmos/core/stage';
import { REPLAY_EXPORT_WORLD } from '../../replay-export/worker-renderer';
import { CAMERA_PLAN_VERSION, REPLAY_REFERENCE_VIEW, buildReplayCameraPlan, cameraAt, planFutureViolations, type ReplayCameraPlan, type ReplayView } from '../camera-plan';
import { evidenceNearestFocus, labelLegibility, replayFrameFacts, replayFramePlan, type ReplayCosmosScene } from '../frame';
import { REPLAY_REJOIN_MS, panCamera, pinchCamera, rejoinCameraAt, replayFreeView } from '../free-camera';
import { emptyReplayStage, markOf, type ReplayMomentStage } from '../stages';
import { buildReplayCosmosTimeline, knowledgeAt, type ReplayCosmosMomentInput, type ReplayCosmosTimeline, type ReplayScope } from '../timeline';
import { buildReplayCameraPlanV12, cameraAtV12, type ReplayCameraPlan as PlanV12 } from '../__fixtures__/camera-plan-v12-oracle';
import { CROSS_STAGES, LOSS_MARK, RELATIONSHIP_MARK, RELATION_ORDINAL, crossAtMs, crossTimeline } from '../__fixtures__/cross-topic-history';
import { KNOWLEDGE, STAGES, stageOf, type Knowledge } from '../__fixtures__/synthetic-history';

const REF = REPLAY_REFERENCE_VIEW;
const APP: ReplayView = { width: 390, height: 700 };

const timelineOf = (n: number, windowMs: number, at: (o: number, start: number) => number | null, scope: ReplayScope = { kind: 'FULL' }, durationMs?: number): ReplayCosmosTimeline => {
  const inputs: ReplayCosmosMomentInput[] = Array.from({ length: n }, (_, i) => i + 1).map((ordinal) => {
    const start = (ordinal - 1) * windowMs; const a = at(ordinal, start);
    return { ordinal, tc: ordinal, windowStartMs: start, windowEndMs: ordinal * windowMs, completeAtMs: start, availability: a === null ? { kind: 'UNRECORDED' } : { kind: 'RECORDED', atMs: a } };
  });
  const r = buildReplayCosmosTimeline(inputs, scope, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY', ...(durationMs === undefined ? {} : { durationMs }) });
  if (!r.ok) throw new Error(r.reason);
  return r.timeline;
};

// ── fixtures with NO single relation newly established from the topic aimed at ─────────────────────────────────────
const T = { a1: { id: 'a1', x: -0.6, y: -0.4 }, b2: { id: 'b2', x: 0.7, y: 0.2 }, c3: { id: 'c3', x: -0.1, y: 0.8 } };
const R1 = { id: 'r1', threadId: 'a1', bindingId: 'g1', boundSp: 4 };
const R2 = { id: 'r2', threadId: 'b2', bindingId: 'g2', boundSp: 6 };
const rel = (a: string, b: string, kind = 'RELATED'): DisclosedThreadRelation => ({ a, b, kind } as DisclosedThreadRelation);
/** Renames, a return, a correction, two relations at once, a withdrawal, a relation understood while aimed elsewhere. */
function richStages(): Map<number, ReplayMomentStage> {
  const k = (threads: (typeof T)[keyof typeof T][], readings: (typeof R1)[] = []): Knowledge => ({ threads, readings });
  const names = (a = 'Work') => ({ a1: a, b2: 'Family', c3: 'Travel' });
  const plan: [Knowledge, Record<string, string>, DisclosedThreadRelation[], string[]][] = [
    [k([T.a1]), names(), [], []],
    [k([T.a1, T.b2]), names(), [], []],
    [k([T.a1, T.b2], [R1]), names(), [], []], // the camera ends aimed at a1 (its Reading)
    [k([T.a1, T.b2], [R1]), names('My job'), [], []], // a rename of a1 (aimed: held)
    [k([T.a1, T.b2], [R1]), names('My job'), [], ['b2']], // a return to b2
    [k([T.a1, T.b2, T.c3], [R1]), names('My job'), [rel('a1', 'c3'), rel('b2', 'c3')], ['b2']], // c3 + two relations at once
    [k([T.a1, T.b2, T.c3], [R1]), names('My job'), [rel('a1', 'c3', 'PART_OF'), rel('b2', 'c3')], ['b2']], // corrected
    [k([T.a1, T.b2, T.c3], [R1, R2]), names('My job'), [rel('b2', 'c3')], ['b2']], // withdrawn a1–c3, a Reading on b2
    [k([T.a1, T.b2, T.c3], [R1, R2]), names('My job'), [rel('b2', 'c3'), rel('a1', 'b2')], ['b2']], // a1–b2 while aimed at b2... see below
  ];
  return new Map(plan.map(([kn, nm, rels, reopened], i) => [i + 1, stageOf(i + 1, kn, nm, rels, reopened)] as const));
}

const SYNTHETIC_TIMELINES: [string, ReplayCosmosTimeline][] = [
  ['full, 1.5 s lag', timelineOf(6, 4000, (_, s) => s + 1500)],
  ['full, tight lag', timelineOf(6, 2500, (_, s) => s + 300)],
  ['the C1 golden timeline', timelineOf(6, 4000, () => null, { kind: 'FULL' }, 26_000)],
  ['a range', timelineOf(6, 4000, (_, s) => s + 1500, { kind: 'RANGE', startMs: 13_250, endMs: 21_100 })],
];

const json = (x: unknown) => JSON.stringify(x);
const samples = (durationMs: number) => { const out: number[] = []; for (let t = 0; t <= durationMs + 500; t += 1000 / 30) out.push(t); return out; };
const planOnly = (p: ReplayCameraPlan | PlanV12) => ({ view: p.view, initial: p.initial, segments: p.segments, durationMs: p.durationMs });
const schedule = (p: ReplayCameraPlan) => p.segments.map((s) => ({ id: s.id, kind: s.kind, t0: s.t0, t1: s.t1, source: s.source }));

describe('v1.3 against the frozen v1.2 oracle', () => {
  it('names Task 7 in its version', () => {
    expect(CAMERA_PLAN_VERSION).toMatch(/^REPLAY-COSMOS-01\/camera-plan\/v1\.3 \(COSMOS-CAMERA-MOTION-UNIFICATION-01, RECOVERY-01 Task 7/u);
  });

  it('on the reference view: the same plan and the same camera at every frame, bit for bit, for every fixture without a FOLLOW', () => {
    const cases: [string, ReplayCosmosTimeline, ReadonlyMap<number, ReplayMomentStage>][] = [
      ...SYNTHETIC_TIMELINES.map(([name, tl]) => [name, tl, STAGES] as [string, ReplayCosmosTimeline, ReadonlyMap<number, ReplayMomentStage>]),
      ['renames, a return, relation changes (none followed)', timelineOf(8, 5000, (_, s) => s + 1200), new Map([...richStages()].filter(([o]) => o <= 8))],
    ];
    for (const [name, tl, stages] of cases) {
      const v13 = buildReplayCameraPlan(tl, stages, REF); const v12 = buildReplayCameraPlanV12(tl, stages, REF);
      expect({ name, plan: json(planOnly(v13)) }).toEqual({ name, plan: json(planOnly(v12)) });
      expect(v13.segments.some((s) => s.kind === 'FOLLOW_CONNECTION' && s.source.ids[0].startsWith('THREAD:'))).toBe(false);
      for (const t of samples(tl.durationMs)) {
        const a = cameraAt(v13, t); const b = cameraAtV12(v12, t);
        if (json(a.camera) !== json(b.camera) || json(a.anchor) !== json(b.anchor) || a.segment?.id !== b.segment?.id) throw new Error(`${name}: t=${t} ${json(a)} != ${json(b)}`);
      }
    }
  });

  it('on another view: the cameras are v1.2\'s for that view, and the times are the reference view\'s (Task 7 timing parity)', () => {
    for (const [name, tl] of SYNTHETIC_TIMELINES) {
      const v13 = buildReplayCameraPlan(tl, STAGES, APP);
      const ownV12 = buildReplayCameraPlanV12(tl, STAGES, APP); const refV12 = buildReplayCameraPlanV12(tl, STAGES, REF);
      expect({ name, schedule: schedule(v13) }).toEqual({ name, schedule: refV12.segments.map((s) => ({ id: s.id, kind: s.kind, t0: s.t0, t1: s.t1, source: s.source })) });
      // Wherever v1.2 planned the same shots for the app's view, each camera (and the opening framing) is its own.
      if (ownV12.segments.map((s) => s.kind).join() === v13.segments.map((s) => s.kind).join()) {
        expect(json(v13.segments.map((s) => [s.from, s.to]))).toBe(json(ownV12.segments.map((s) => [s.from, s.to])));
      }
      expect(json(v13.initial)).toBe(json(ownV12.initial));
    }
  });

  it('the only difference on a relation fixture is the FOLLOW segment (and the later segments it delays)', () => {
    const tl = crossTimeline({ kind: 'FULL' });
    const v13 = buildReplayCameraPlan(tl, CROSS_STAGES, REF); const v12 = buildReplayCameraPlanV12(tl, CROSS_STAGES, REF);
    const follow = v13.segments.findIndex((s) => s.kind === 'FOLLOW_CONNECTION' && s.source.ids[0] === LOSS_MARK);
    expect(follow).toBeGreaterThan(0);
    // Every segment before it is v1.2's, exactly.
    expect(json(v13.segments.slice(0, follow))).toBe(json(v12.segments.slice(0, follow)));
    // Without it, the same shots, justifications and targets, in the same order.
    const rest = [...v13.segments.slice(0, follow), ...v13.segments.slice(follow + 1)];
    expect(rest.map((s) => ({ kind: s.kind, source: s.source, to: s.to }))).toEqual(v12.segments.map((s) => ({ kind: s.kind, source: s.source, to: s.to })));
  });
});

describe('one schedule for the app and the export (Task 7 timing parity)', () => {
  it('the reference view is the export\'s world', () => {
    expect({ width: REF.width, height: REF.height }).toEqual({ width: REPLAY_EXPORT_WORLD.width, height: REPLAY_EXPORT_WORLD.height });
  });

  it('before v1.3 the app and the video could move at different times; now the schedules are identical', () => {
    const times = (p: PlanV12) => json(p.segments.map((s) => [s.t0, s.t1]));
    const differs = [...SYNTHETIC_TIMELINES.map(([, t]) => [t, STAGES] as const), [crossTimeline({ kind: 'FULL' }), CROSS_STAGES] as const]
      .flatMap(([t, st]) => [APP, { width: 320, height: 568 }, { width: 430, height: 932 }, { width: 800, height: 1280 }].map((v) => times(buildReplayCameraPlanV12(t, st, v)) !== times(buildReplayCameraPlanV12(t, st, REF))));
    expect(differs.some(Boolean)).toBe(true);
    for (const [, tl2, stages] of [...SYNTHETIC_TIMELINES.map(([n, t]) => [n, t, STAGES] as const), ['cross', crossTimeline(), CROSS_STAGES] as const, ['cross full', crossTimeline({ kind: 'FULL' }), CROSS_STAGES] as const]) {
      for (const view of [APP, { width: 320, height: 568 }, { width: 430, height: 932 }, { width: 800, height: 1280 }]) {
        expect(schedule(buildReplayCameraPlan(tl2, stages, view))).toEqual(schedule(buildReplayCameraPlan(tl2, stages, REF)));
      }
    }
  });

  it('at matched times the app and the export show the same knowledge, reveal, segment and camera intent', () => {
    const tl = crossTimeline({ kind: 'FULL' });
    const sceneAt = (view: ReplayView): ReplayCosmosScene => ({
      timeline: tl, plan: buildReplayCameraPlan(tl, CROSS_STAGES, view), stages: new Map([...CROSS_STAGES].map(([o, stage]) => [o, { stage, prepared: null as never }])),
      empty: { stage: emptyReplayStage(), prepared: null as never }, rtl: false, fontScale: 1, typography: 'SYSTEM_LIVE_WEIGHTS', fonts: null,
    });
    const app = sceneAt(APP); const video = sceneAt({ width: REPLAY_EXPORT_WORLD.width, height: REPLAY_EXPORT_WORLD.height });
    const relation = crossAtMs(RELATION_ORDINAL);
    const mids = app.plan.segments.map((s) => (s.t0 + s.t1) / 2);
    for (const t of [0, 1000, relation - 1, relation, relation + 200, relation + 3000, relation + 6000, ...mids, tl.durationMs]) {
      const a = replayFrameFacts(app, t); const v = replayFrameFacts(video, t);
      expect({ t, knowledge: a.knowledge, previous: a.previous, mix: a.mix, segment: a.segment }).toEqual({ t, knowledge: v.knowledge, previous: v.previous, mix: v.mix, segment: v.segment });
      const sa = cameraAt(app.plan, t).segment; const sv = cameraAt(video.plan, t).segment;
      expect({ t, kind: sa?.kind, ids: sa?.source.ids }).toEqual({ t, kind: sv?.kind, ids: sv?.source.ids });
    }
  });
});

describe('FOLLOW to a related topic: the cross-topic acceptance example, with no historical leakage', () => {
  const tl = crossTimeline();
  const plan = buildReplayCameraPlan(tl, CROSS_STAGES, REF);
  const relationAt = tl.steps.find((s) => s.ordinal === RELATION_ORDINAL)!.atMs;

  it('opens on the earlier conversation\'s topic; before the relation step no strand, and no shot is about the old topic', () => {
    expect(tl.initialOrdinal).toBe(1);
    for (const [ordinal, stage] of CROSS_STAGES) expect({ ordinal, relations: stage.relations.length }).toEqual({ ordinal, relations: ordinal >= RELATION_ORDINAL ? 1 : 0 });
    for (let t = 0; t < relationAt; t += 50) expect(knowledgeAt(tl, t)! < RELATION_ORDINAL).toBe(true);
    for (const s of plan.segments.filter((x) => x.t0 < relationAt)) expect(s.source.ids).not.toContain(LOSS_MARK);
    expect(plan.segments.filter((s) => s.t0 < relationAt).map((s) => `${s.kind}:${s.source.ids.join(',')}`)).toEqual([`APPROACH_TOPIC:${RELATIONSHIP_MARK}`]);
  });

  it('at the relation step: REVEAL framing both, then after the hold FOLLOW to the old topic at THREAD', () => {
    const at = plan.segments.filter((s) => s.source.ordinal === RELATION_ORDINAL);
    expect(at.map((s) => s.kind)).toEqual(['REVEAL_CONNECTION', 'FOLLOW_CONNECTION']);
    const [reveal, follow] = at;
    expect([...reveal.source.ids].sort()).toEqual([LOSS_MARK, RELATIONSHIP_MARK].sort());
    expect(reveal.t0).toBeGreaterThanOrEqual(relationAt);
    expect(follow.source.ids).toEqual([LOSS_MARK]);
    expect(follow.t0).toBe(reveal.t1 + FOLLOW_HOLD_MS);
    expect(follow.to.scale).toBe(rungScale(1));
    const loss = markOf(CROSS_STAGES.get(RELATION_ORDINAL)!.list, 1, LOSS_MARK)!;
    expect(follow.to.cx).toBe(loss.x);
    // Both ends are on screen in the reveal's framing.
    const r = reveal.to; const stage = CROSS_STAGES.get(RELATION_ORDINAL)!.list;
    for (const id of [LOSS_MARK, RELATIONSHIP_MARK]) {
      const p = markOf(stage, 0, id)!;
      const x = (p.x - r.cx) * r.scale + REF.width / 2; const y = (p.y - r.cy) * r.scale + REF.height / 2;
      expect(x > 0 && x < REF.width && y > 0 && y < REF.height).toBe(true);
    }
  });

  it('no future, on every fixture and view: no segment aims at a mark not yet disclosed or starts before its step', () => {
    for (const view of [REF, APP]) {
      for (const [, t2] of SYNTHETIC_TIMELINES) expect(planFutureViolations(buildReplayCameraPlan(t2, STAGES, view), t2, STAGES)).toEqual([]);
      for (const t2 of [crossTimeline(), crossTimeline({ kind: 'FULL' })]) expect(planFutureViolations(buildReplayCameraPlan(t2, CROSS_STAGES, view), t2, CROSS_STAGES)).toEqual([]);
      const rich = richStages(); const t3 = timelineOf(9, 5000, (_, s) => s + 1200, { kind: 'FULL' }, 60_000);
      expect(planFutureViolations(buildReplayCameraPlan(t3, rich, view), t3, rich)).toEqual([]);
    }
    // A planted early FOLLOW is caught.
    const early = { ...plan, segments: plan.segments.map((s) => (s.kind === 'FOLLOW_CONNECTION' ? { ...s, t0: relationAt - 1 } : s)) };
    expect(planFutureViolations(early, tl, CROSS_STAGES).length).toBeGreaterThan(0);
  });

  it('FULL scope: the old topic appears with the first disclosure (approached then, as v1.2 does); the FOLLOW still waits for the relation', () => {
    const full = crossTimeline({ kind: 'FULL' });
    const p = buildReplayCameraPlan(full, CROSS_STAGES, REF);
    expect(p.segments.map((s) => `${s.kind}#${s.source.ordinal}`)).toEqual(expect.arrayContaining(['APPROACH_TOPIC#1', 'APPROACH_TOPIC#2', 'REVEAL_CONNECTION#4', 'FOLLOW_CONNECTION#4']));
    const f = p.segments.find((s) => s.kind === 'FOLLOW_CONNECTION')!;
    expect(f.t0).toBeGreaterThanOrEqual(crossAtMs(RELATION_ORDINAL));
  });

  it('no FOLLOW when the relation is not from the topic aimed at, is a correction, or is one of several', () => {
    const rich = richStages(); const t3 = timelineOf(9, 5000, (_, s) => s + 1200, { kind: 'FULL' }, 60_000);
    const p = buildReplayCameraPlan(t3, rich, REF);
    const follows = p.segments.filter((s) => s.kind === 'FOLLOW_CONNECTION' && s.source.ids[0].startsWith('THREAD:'));
    // Only the last step's a1–b2, understood while the camera is aimed at b2 (its Reading at 8), is followed: to a1.
    expect(follows.map((s) => `${s.source.ordinal}:${s.source.ids.join()}`)).toEqual(['9:THREAD:a1']);
  });

  it('seek determinism: the facts at t do not depend on the times visited before', () => {
    const mk = (): ReplayCosmosScene => ({
      timeline: tl, plan: buildReplayCameraPlan(tl, CROSS_STAGES, APP), stages: new Map([...CROSS_STAGES].map(([o, stage]) => [o, { stage, prepared: null as never }])),
      empty: { stage: emptyReplayStage(), prepared: null as never }, rtl: false, fontScale: 1, typography: 'SYSTEM_LIVE_WEIGHTS', fonts: null,
    });
    const direct = mk(); const wandering = mk();
    const times = [relationAt + 2500, 500, tl.durationMs - 10, relationAt - 1, relationAt + 1800 + FOLLOW_HOLD_MS];
    for (const t of times) {
      for (const other of [tl.durationMs, 0, t + 777, t - 333]) replayFrameFacts(wandering, Math.max(0, other));
      expect(json(replayFrameFacts(wandering, t))).toBe(json(replayFrameFacts(direct, t)));
    }
  });
});

describe('the reader\'s free camera cannot reach the export', () => {
  const SRC = join(__dirname, '..', '..');
  const filesIn = (dir: string) => readdirSync(join(SRC, dir)).filter((f) => /\.tsx?$/u.test(f)).map((f) => join(SRC, dir, f));
  it('no export source names the view frame or its camera; the export\'s plan and facts take no view', () => {
    for (const file of [...filesIn('replay-export'), ...filesIn('replay-video'), join(SRC, 'replay-cosmos', 'export-schedule.ts')]) {
      expect({ file, hit: /replayCosmosViewFrame|ReplayCameraView|framePlanAt|useFreeCamera|onCamera/u.test(readFileSync(file, 'utf8')) }).toEqual({ file, hit: false });
    }
    const frame = readFileSync(join(SRC, 'replay-cosmos', 'frame.tsx'), 'utf8');
    expect(frame).toMatch(/export function replayFramePlan\(scene: ReplayCosmosScene, images: ReplayFrameImages, t: number, width: number, height: number, labels = true, driftMs = t, cache: ReplayParagraphCache = paragraphs\): ReplayFramePlan \{\n {2}return framePlanAt\(scene, images, t, width, height, labels, driftMs, cache, null\);/u);
    expect(frame).toMatch(/export function replayFrameFacts\(scene: ReplayCosmosScene, t: number\): ReplayFrameFacts \{/u);
    expect(replayFramePlan.length).toBeLessThanOrEqual(5);
    expect(replayFrameFacts.length).toBe(2);
  });
});

describe('the free camera\'s arithmetic', () => {
  const view = replayFreeView(390, 700);
  it('a pan moves the world with the fingers; a pinch keeps the world point under the fingers and is clamped to the five depths', () => {
    const c = { cx: 10, cy: -5, scale: 8 };
    expect(panCamera(c, 16, -8)).toEqual({ cx: 8, cy: -4, scale: 8 });
    const at = (cam: typeof c, sx: number, sy: number) => ({ x: (sx - view.focusX) / cam.scale + cam.cx, y: (sy - view.focusY) / cam.scale + cam.cy });
    const under = at(c, 100, 200);
    const zoomed = pinchCamera(c, view, 100, 200, 130, 180, 64);
    const after = at(zoomed, 130, 180);
    expect(after.x).toBeCloseTo(under.x, 9); expect(after.y).toBeCloseTo(under.y, 9);
    expect(zoomed.scale).toBe(64);
    expect(pinchCamera(c, view, 0, 0, 0, 0, 1e9).scale).toBeCloseTo(Math.pow(8, 4.35), 6); // SP and its rubber band
    expect(pinchCamera(c, view, 0, 0, 0, 0, 1e-9).scale).toBeCloseTo(Math.pow(8, -0.35), 9);
  });
  it('the rejoin travels the guided path from the reader\'s camera to the guided one in REPLAY_REJOIN_MS, then lets go', () => {
    const from = { cx: 0.4, cy: 0.1, scale: 512 }; const to = { cx: -0.2, cy: 0.3, scale: 8 };
    const start = rejoinCameraAt(from, to, view, 0)!;
    expect(start.cx).toBeCloseTo(from.cx, 9); expect(start.cy).toBeCloseTo(from.cy, 9); expect(start.scale).toBeCloseTo(from.scale, 6);
    const mid = rejoinCameraAt(from, to, view, REPLAY_REJOIN_MS / 2)!;
    expect(mid.scale).toBeLessThan(512); expect(mid.scale).toBeGreaterThan(0);
    expect(rejoinCameraAt(from, to, view, REPLAY_REJOIN_MS)).toBeNull();
    expect(REPLAY_REJOIN_MS).toBe(700);
  });
});

describe('mid-zoom label rest and the SP evidence selection (the frame plan, app and export alike)', () => {
  it('labelLegibility: exactly 1 at rest and within x1.5, smoothly to 0 at x3, symmetric in log scale', () => {
    expect(labelLegibility(1)).toBe(1);
    expect(labelLegibility(1.5)).toBe(1); expect(labelLegibility(1 / 1.5)).toBe(1);
    expect(labelLegibility(3)).toBe(0); expect(labelLegibility(1 / 3)).toBe(0); expect(labelLegibility(8)).toBe(0);
    let last = 1;
    for (let sc = 1.5; sc <= 3; sc += 0.05) { const v = labelLegibility(sc); expect(v).toBeLessThanOrEqual(last + 1e-12); last = v; }
    expect(labelLegibility(2.2)).toBeCloseTo(labelLegibility(1 / 2.2), 12);
  });

  const words = (readings: readonly string[]): StageWords => ({
    words: {
      readings: new Map(readings.map((r) => [r, { state: 'SHOWN', statement: `Statement ${r}`, qualifier: null }] as const)),
      evidence: new Map(readings.map((r) => [r, [{ materialId: 'm1', role: 'SUPPORTING', text: 'Supports it · the same material' }, { materialId: `m-${r}`, role: 'CONTRADICTING', text: `Challenges it · ${r}` }]] as const)),
      groundings: new Map(), unclear: new Map(), questions: new Map(),
    },
    language: 'en', fromRung: 3, sessionRung: 2, evidenceRung: 4, relations: [],
  });
  const k: Knowledge = { ...KNOWLEDGE[4], readings: [{ id: 'r1', threadId: 'a1', bindingId: 'g1', boundSp: 4 }, { id: 'r2', threadId: 'b2', bindingId: 'g2', boundSp: 4 }] };
  const stage = stageOf(4, k, {}, [], [], [null, null, null, words(['r1', 'r2']), words(['r1', 'r2'])]);
  const sp = stage.list.layers[4];
  const evidenceOwners = (labels: readonly StageLabel[]) => [...new Set(labels.filter((l) => /#ev\d+$/u.test(l.id)).map((l) => l.id.replace(/#ev\d+$/u, '')))];

  it('at SP the production stage says every Reading\'s evidence; the label pass keeps only the Reading nearest the focus', () => {
    expect(evidenceOwners(sp.labels).length).toBe(2);
    const [first, second] = evidenceOwners(sp.labels).sort();
    for (const owner of [first, second]) {
      const hit = sp.hits.find((h) => h.id === owner)!;
      const kept = evidenceNearestFocus(sp.labels, sp.hits, { cx: hit.x + 1e-4, cy: hit.y, scale: rungScale(4) });
      expect(evidenceOwners(kept)).toEqual([owner]);
      // Everything that is not evidence is kept as it is.
      expect(kept.filter((l) => !/#ev\d+$/u.test(l.id))).toEqual(sp.labels.filter((l) => !/#ev\d+$/u.test(l.id)));
    }
    // A layer saying one Reading's evidence, or none, is returned untouched.
    expect(evidenceNearestFocus(stage.list.layers[0].labels, stage.list.layers[0].hits, { cx: 0, cy: 0, scale: 1 })).toBe(stage.list.layers[0].labels);
  });

  it('a tie goes to the lower id (deterministic)', () => {
    const labels = ['READING:b@2#ev0', 'READING:a@1#ev0', 'READING:a@1#words'].map((id) => ({ id, text: id, x: 0, y: 0, emphasis: false, major: false, tint: 0 }));
    const hits = [{ id: 'READING:a@1', x: -1, y: 0, r: 1 }, { id: 'READING:b@2', x: 1, y: 0, r: 1 }];
    expect(evidenceNearestFocus(labels, hits, { cx: 0, cy: 0, scale: 1 }).map((l) => l.id)).toEqual(['READING:a@1#ev0', 'READING:a@1#words']);
  });
});
