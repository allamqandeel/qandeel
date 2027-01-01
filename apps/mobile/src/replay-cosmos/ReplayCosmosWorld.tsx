/**
 * REPLAY-COSMOS-01 — the world of an in-app Replay: the production COSMOS stage, guided by the Replay's ONE camera plan,
 * over the Replay's ONE historical timeline — the same scene, plan and timeline the video export draws.
 *
 *   `ReplayCosmosStage`  draws `replayCosmosFrame(scene, t)` in a `<Canvas>`: the same element tree the export renders
 *                        offscreen. The guided camera is the Replay's plan, and nothing the reader does moves or
 *                        rewrites it (the live COSMOS camera and its gestures are untouched). Since Task 7 the reader may
 *                        explore with a free camera (below), drawn instead of the plan's, in the app only.
 *   `ReplayCosmosWorld`  reads every moment's five depths through the composite controller and the S7-03 adapter
 *                        (`history.ts`), builds the timeline and the plan once they are all answered, and drives t:
 *
 *     with an audio plan  (PR #404 RB-1 S2) the version's audio clock is the ONE authority: the timeline is laid out by
 *                        `replayPresentationClock` from the map the clock holds, and t is the clock's PLACE, read on
 *                        every display frame (the playing file's own position, or the pause the clock times) — never a
 *                        wall clock and never the reading pace. Pause, resume, seek and a run boundary are the clock's;
 *                        the stage only follows. A text moment inside it keeps the player's reading pace (B2X), drawn
 *                        the same allowance behind the audio is;
 *     audio, no map yet   (or refused, RA-12) the stage stays at the start of the moment shown: no time is run, so no
 *                        analysis can be drawn ahead of speech that has not played;
 *     text only           (no audio clock: every V1 version, a V2 version of text alone) exactly the S7-03 / S7-04
 *                        behaviour: t runs through the moment's declared reading pace while the player plays (pause
 *                        holds t; a step or a Spine commit puts t at the start of the target's window). No audio claim.
 *
 * RB-2 / S4 (2026-11-24): WHAT is drawn on the audio clock is decided by `replayStageTimeline`. S4-CORRECTION-01 (the
 * Product Owner's decision of 2026-11-24 on PR #413): the CERTIFIED timeline when every moment of the version has a
 * certified instant bound to the map the clock holds; otherwise SOURCE_ORDER — the same clock and windows, each certified
 * instant kept, every other moment placed after its own speech in source order, labelled non-exact; the NEUTRAL stage
 * (U-N, no analysis) only when the source withholds the version itself (NOT_FOUND). A text-only version keeps its ordinal
 * pacing (D-RB2-12). How t moves is unchanged: the availability decides only when knowledge may appear, never where the
 * presentation is. The CLOSING display: once the audio clock reports the end of its last run while the last moment is
 * shown, the stage settles at the presentation's end after the audio allowance, and the closing knowledge (the last
 * speech's) appears there — never on a frame inside the Replay, never before the end is reported heard.
 *
 * S8B-07 CP2-A.1 (R-2, R-3): given the player's `pacedElapsed`, a paced range runs on the reading pace's elapsed part the
 * player itself times (a pause keeps it, a timeline seek inside the moment places it), never on a second wall clock of its
 * own; without it (a caller with no player), exactly as before.
 *
 * INTEL-LIVE-01 CP3 (D-CP3, 2026-11-26): Lane B beside Lane A — the calls' in-speech attention (`attention-lane.ts`),
 * from its own answer bound to the same map, on the same clock and scope, drawn over the Lane A stage at t through the
 * production chain. Nothing of it reaches the Lane A timeline, the camera plan or t; without a bound answer with events
 * the scene carries no Lane B and every frame is exactly Lane A's. Its prepared variants are few (`ATTENTION_STAGES_HELD`)
 * and each is released once it is no longer drawn.
 *
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7) — the FREE camera: the reader's pan and pinch (the stage's
 * gesture) put the camera where they want over the knowledge available at t, through the five depths. It is presentation
 * state held here: it never changes the knowledge (still `knowledgeAt(timeline, t)`), the timeline, t or the plan, and it
 * cannot reach the export (whose frame takes no camera of the reader's). While it is held the guided plan never moves the
 * camera; it is kept through pause, resume, seek and a change of moment (it lives as long as the world is drawn). The
 * labels are laid out at the reader's camera at rest: kept from a gesture's start through the gesture, laid out again at
 * its end, never per frame. "Guided view" (`GuidedCameraChip`, in the world's own top corner) carries the camera back
 * along the shared guided path to where the guided camera is NOW (it may be moving), in `REPLAY_REJOIN_MS`, on the
 * display's frames, then lets go. Reduced Motion: the rejoin is instant, and the IN-APP guided camera cuts to each
 * segment's target from its start instead of travelling (the export keeps its trajectory: a video is not the reader's
 * device setting).
 */
import { useImage } from '@shopify/react-native-skia';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';

import { GuidedCameraChip } from '../cosmos/camera-motion/GuidedCameraChip';
import { r3Wp2Copy } from '../cosmos/product/r3-wp2-copy';
import { PERSONAL_DEPTHS } from '../cosmos/core/adapters';
import type { NasijCamera } from '../cosmos/core/camera';
import { disposePrepared, prepareStage } from '../cosmos/skia/prepare';
import { presentationMapDigest } from '../original-audio/replay-availability';
import type { ReplayHistoryMoment, ReplayHistoryVersion } from '../runtime-entry';
import type { ReplayCompositeController } from '../replay-composite/composite-controller';
import { replayAttentionKey, replayAttentionLane, replayAttentionMarks, replayAttentionOf, type ReplayAttentionTimeline } from './attention-lane';
import { useReduceMotion } from '../motion/runtime/reduce-motion';
import { buildReplayCameraPlan, cameraAt, guidedReplayClosing, replayClosingTailMs } from './camera-plan';
import type { LabelTypography, ReplayCameraView, ReplayCosmosScene, ReplayFrameAttention, ReplayFrameImages, ReplayFrameStage } from './frame';
import { REPLAY_REJOIN_MS, rejoinCameraAt } from './free-camera';
import { replayWorldStages } from './history';
import { REPLAY_STAGE_AUDIO_LAG_MS, replayPresentationClock, replayStageTime, type ReplayPresentationClock, type ReplayStageClock, type ReplayStageTime } from './presentation-clock';
import { ReplayCosmosStage, type ReplayCameraPhase } from './ReplayCosmosStage';
import { useReplayLabelFaces } from './ReplayLabelCalibrator';
import { emptyReplayStage, replayAttentionStage, type ReplayMomentStage } from './stages';
import { replayStageTimeline } from './stage-timeline';
import { UNRECORDED_AVAILABILITY, type ReplayCosmosMomentInput, type ReplayScope } from './timeline';

/** The in-app frame rate the timeline's causal frames are counted at (the video's own; the app redraws per display frame). */
export const REPLAY_COSMOS_FPS = 30;
/** Task 7: the Replay's "Guided view" chip (the shared chip, its Replay test id). */
export const REPLAY_GUIDED_CAMERA_TEST_ID = 'andeel-replay-guided-camera';

const PLATES = {
  deep: require('../cosmos/assets/personal-deep.jpg') as number,
  gas: require('../cosmos/assets/personal-gas.jpg') as number,
  veil: require('../cosmos/assets/personal-veil.jpg') as number,
  atlas: require('../cosmos/assets/light-atlas.png') as number,
};

/** The production COSMOS images (the live canvas's own files). */
export function useReplayCosmosImages(): ReplayFrameImages | null {
  const deep = useImage(PLATES.deep);
  const gas = useImage(PLATES.gas);
  const veil = useImage(PLATES.veil);
  const atlas = useImage(PLATES.atlas);
  return deep === null || gas === null || veil === null || atlas === null ? null : { deep, gas, veil, atlas };
}

/** Prepared stages, owned here: every one made is released when it is no longer drawn. */
function usePrepared(stages: ReadonlyMap<number, ReplayMomentStage> | null): { readonly byOrdinal: ReadonlyMap<number, ReplayFrameStage>; readonly empty: ReplayFrameStage } | null {
  const prepared = useMemo(() => {
    if (stages === null) return null;
    const byOrdinal = new Map<number, ReplayFrameStage>();
    for (const [ordinal, stage] of stages) byOrdinal.set(ordinal, { stage, prepared: prepareStage(stage.list) });
    const empty = emptyReplayStage();
    return { byOrdinal, empty: { stage: empty, prepared: prepareStage(empty.list) } };
  }, [stages]);
  useEffect(() => () => {
    if (prepared === null) return;
    const all = [...prepared.byOrdinal.values(), prepared.empty];
    // Released a moment after the canvas stops drawing them (the tree that drew them has been replaced).
    setTimeout(() => { for (const p of all) disposePrepared(p.prepared); }, 250);
  }, [prepared]);
  return prepared;
}

export interface ReplayCosmosWorldProps {
  readonly controller: ReplayCompositeController;
  readonly version: ReplayHistoryVersion;
  readonly moments: readonly ReplayHistoryMoment[];
  readonly sessionId: string;
  /** The moment the player shows. */
  readonly ordinal: number;
  readonly playing: boolean;
  /** Each TEXT moment's presentation length: the player's own declared reading pace (an audio moment's is the map's). */
  readonly windowMs: (moment: ReplayHistoryMoment) => number;
  /** RB-1 S2: the version's audio clock, when the player has one for it; absent or null: the version is text only. */
  readonly stageClock?: ReplayStageClock | null;
  /** S8B-07 CP2-A.1: the player's reading-pace elapsed part of the paced moment shown (null: none yet). Absent: timed here. */
  readonly pacedElapsed?: (ordinal: number) => number | null;
  readonly scope: ReplayScope;
  readonly rtl: boolean;
  readonly typography: LabelTypography;
  readonly width: number;
  readonly height: number;
  /** Task 7: the world frame's safe insets, so "Guided view" sits inside them (absent: none). */
  readonly insets?: { readonly top: number; readonly left: number; readonly right: number };
  readonly accessibilityLabel?: string;
}

export function ReplayCosmosWorld(props: ReplayCosmosWorldProps) {
  const { controller, version, moments, sessionId, ordinal, playing, windowMs, scope, rtl, typography, width, height } = props;
  const stageClock = props.stageClock ?? null;
  const revision = useSyncExternalStore(controller.subscribe, controller.revision);
  const clockRevision = useSyncExternalStore(stageClock?.subscribe ?? noSubscription, stageClock?.revision ?? noRevision);
  // The map the audio clock holds (null before it arrives, or when refused): the presentation clock is laid out from it.
  const audioPlan = stageClock?.detail().plan ?? null;
  const presentation = useMemo(() => (audioPlan === null ? null : replayPresentationClock(audioPlan, moments, windowMs)), [audioPlan, moments, windowMs]);
  const viewable = version.viewing.state === 'VIEWABLE';

  // Every moment's five reads, asked once each (a held answer is never read again).
  useEffect(() => {
    if (!viewable) return;
    for (const moment of moments) for (const depth of PERSONAL_DEPTHS) controller.ensureAnalysis(moment.ordinal, depth);
  }, [controller, moments, viewable]);

  const stages = useMemo((): ReadonlyMap<number, ReplayMomentStage> | null => {
    if (!viewable) return null;
    // Not all answered: nothing is drawn (or built) yet. A refused moment has no stage (S7-03: said so, with no Map).
    return replayWorldStages(version, moments, sessionId, rtl, (o, d) => controller.analysis(o, d));
    // `revision` is the controller's own change signal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, version, moments, sessionId, rtl, viewable, revision]);

  // The timeline's moments: the presentation clock's when the audio plan is held, otherwise each moment's declared pace in
  // order (an audio moment, if any, still completes only at its window's END: never a disclosure ahead of its speech).
  const windows = useMemo((): readonly ReplayCosmosMomentInput[] => {
    if (presentation !== null) return presentation.inputs;
    const ends = moments.reduce<number[]>((acc, moment) => [...acc, (acc.at(-1) ?? 0) + Math.max(1, windowMs(moment))], []);
    return moments.map((moment, i) => {
      const windowStartMs = i === 0 ? 0 : ends[i - 1];
      return { ordinal: moment.ordinal, tc: moment.tc, windowStartMs, windowEndMs: ends[i], completeAtMs: moment.originalMedium === 'ORIGINAL_AUDIO' ? ends[i] : windowStartMs, availability: UNRECORDED_AVAILABILITY };
    });
  }, [presentation, moments, windowMs]);
  // RB-2 / S4, S4-CORRECTION-01: an audio clock draws CERTIFIED or SOURCE_ORDER knowledge (neutral only on NOT_FOUND); no
  // audio clock: ordinal pacing.
  const availability = stageClock === null ? null : stageClock.availability?.() ?? null;
  const timeline = useMemo(() => {
    const built = replayStageTimeline(windows, scope, stageClock === null ? { kind: 'TEXT_ONLY' } : { kind: 'AUDIO', presentation, availability }, REPLAY_COSMOS_FPS);
    return built === null ? null : built.timeline;
  }, [windows, scope, presentation, stageClock, availability]);
  // INTEL-LIVE-01 CP3: Lane B, from its own answer on the same clock and scope (null: none drawn).
  const attentionAnswer = replayAttentionOf(stageClock);
  const mapDigest = useMemo(() => (audioPlan === null ? null : presentationMapDigest(audioPlan.runs, audioPlan.boundaries)), [audioPlan]);
  const attentionTimeline = useMemo(() => replayAttentionLane({
    replayId: version.replayId, versionId: version.versionId, revision: version.revision, presentation, mapDigest, availability,
    attention: attentionAnswer, scope, fps: REPLAY_COSMOS_FPS,
  }), [version, presentation, mapDigest, availability, attentionAnswer, scope]);
  const attention = useAttentionStages(attentionTimeline, rtl);
  const prepared = usePrepared(stages);
  const images = useReplayCosmosImages();
  // S8B-07 CP2-A.2 K1V: the label faces prepared ahead (ReplayLabelWarmup), read once when the Replay opens and kept
  // for its life — the first frame never waits for them and the typeface never switches while shown.
  const faces = useReplayLabelFaces(typography === 'PLATFORM_CALIBRATED');
  const scene = useMemo((): ReplayCosmosScene | null => {
    if (timeline === null || stages === null || prepared === null) return null;
    // The guided closing (PO finding, 2026-12-09): the delayed knowledge is shown after the audio with its own shots.
    const guided = guidedReplayClosing(timeline, stages);
    // R3 WP6: where a part is left out, it is said as the presentation passes it (a Replay of the whole has none).
    const left = new Set(moments.filter((moment) => moment.omittedBefore > 0).map((moment) => moment.ordinal));
    const atMs = windows.filter((window) => left.has(window.ordinal)).map((window) => window.windowStartMs - timeline.startMs).filter((at) => at >= 0);
    return {
      timeline: guided, plan: buildReplayCameraPlan(guided, stages, { width, height }), stages: prepared.byOrdinal, empty: prepared.empty,
      rtl, fontScale: PixelRatio.getFontScale(), typography, fonts: null, faces, ...(attention === null ? {} : { attention }),
      ...(atMs.length === 0 ? {} : { cuts: { atMs, text: r3Wp2Copy(rtl ? 'ar' : 'en').notShownHere } }),
    };
  }, [timeline, stages, prepared, width, height, rtl, typography, faces, attention, moments, windows]);

  const startMs = timeline?.startMs ?? 0;
  const durationMs = timeline?.durationMs ?? 0;
  const followed = useAudioStageTime(presentation, stageClock, ordinal, playing);
  // S4-CORRECTION-01: the end report leads what is heard, as every place does; the stage reaches the presentation's end —
  // and the closing knowledge — only the audio allowance after it (a delay, never an advance; a seek or restart resets it).
  const settled = useSettledAfter(followed?.kind === 'END' ? clockRevision : null, REPLAY_STAGE_AUDIO_LAG_MS);
  // The reading pace runs only for a text-only version, or inside a text moment's own block; an audio version whose map
  // is not held stays where the moment shown starts.
  const shownWindow = windows.find((w) => w.ordinal === ordinal) ?? null;
  const pacedRange = followed?.kind === 'PACED' ? { from: followed.startMs, to: followed.endMs }
    : followed === null && stageClock === null && shownWindow !== null ? { from: shownWindow.windowStartMs, to: shownWindow.windowEndMs } : null;
  const own = usePacedTime(pacedRange, startMs, durationMs, playing && pacedRange !== null && props.pacedElapsed === undefined);
  const followedPace = usePlayerPacedTime(props.pacedElapsed, ordinal, pacedRange, startMs, durationMs, playing && pacedRange !== null);
  const paced = followedPace ?? own;
  const scoped = (full: number) => Math.min(durationMs, Math.max(0, full - startMs));
  // The closing sequence (QRE-02 correction round 01): once the end has settled, the stage runs on past the
  // presentation's end for the sequence's tail — each closing disclosure at its own time, never before the end — and
  // rests there. A seek or a restart leaves the end, and the run starts over.
  const closingTailMs = scene === null ? 0 : replayClosingTailMs(scene.timeline, scene.plan);
  // A text block inside an audio plan is drawn its stated allowance behind (a delay, never an advance); a text-only version
  // keeps its pace exactly.
  const behind = followed?.kind === 'PACED' ? followed.behindMs : 0;
  const reached = followed !== null && followed.kind !== 'PACED'
    ? scoped(followed.kind === 'END' && !settled ? followed.t - REPLAY_STAGE_AUDIO_LAG_MS : followed.t)
    : pacedRange !== null ? Math.max(0, paced - behind) : scoped(shownWindow?.windowStartMs ?? 0);
  // At the end: the audio clock's settled end report, or a reading pace that has reached the presentation's end.
  const atEnd = followed !== null && followed.kind !== 'PACED' ? followed.kind === 'END' && settled : durationMs > 0 && reached >= durationMs;
  const t = reached + useClosingRun(atEnd ? clockRevision : null, closingTailMs);
  // Task 7: the free camera (presentation state only).
  const free = useFreeCamera(scene, t, width, height);
  if (scene === null) return null;
  const insets = props.insets ?? NO_INSETS;
  return (
    <View style={{ width, height }}>
      <ReplayCosmosStage scene={scene} images={images} t={t} width={width} height={height} accessibilityLabel={props.accessibilityLabel} view={free.view} onCamera={free.onCamera} />
      {!free.held ? null : (
        <GuidedCameraChip language={rtl ? 'ar' : 'en'} onPress={free.rejoin} testID={REPLAY_GUIDED_CAMERA_TEST_ID}
          style={[styles.chip, { top: insets.top + CHIP_GAP }, rtl ? { left: insets.left + CHIP_GAP } : { right: insets.right + CHIP_GAP }]} />
      )}
    </View>
  );
}

const NO_INSETS = { top: 0, left: 0, right: 0 } as const;
const CHIP_GAP = 8;
const styles = StyleSheet.create({ chip: { position: 'absolute' } });

/**
 * Task 7: the reader's free camera and its way back. `view`: what the stage draws instead of the guided camera (null: the
 * guided camera itself); `held`: the reader holds the camera ("Guided view" is offered); `rejoin`: give it back.
 */
export function useFreeCamera(scene: ReplayCosmosScene | null, t: number, width: number, height: number): {
  readonly view: ReplayCameraView | null; readonly held: boolean; readonly onCamera: (camera: NasijCamera, phase: ReplayCameraPhase) => void; readonly rejoin: () => void;
} {
  const reduced = useReduceMotion();
  // The reader's camera, and the camera its labels are laid out at (its rest: the gesture's start, then its end).
  const [manual, setManual] = useState<ReplayCameraView | null>(null);
  // The rejoin in progress: from the reader's camera, since a wall-clock instant (the display's frames time it).
  const [rejoining, setRejoining] = useState<{ readonly from: NasijCamera; readonly since: number } | null>(null);
  const [now, setNow] = useState(0);
  const onCamera = useCallback((camera: NasijCamera, phase: ReplayCameraPhase) => {
    if (phase === 'START') setRejoining(null);
    setManual((held) => ({ camera, anchor: phase === 'MOVE' && held !== null ? held.anchor : camera }));
  }, []);
  const rejoin = useCallback(() => {
    if (manual === null) return;
    if (reduced) { setManual(null); return; }
    const since = Date.now();
    setNow(since);
    setRejoining({ from: manual.camera, since });
  }, [manual, reduced]);
  useEffect(() => {
    if (rejoining === null) return undefined;
    let frame = 0;
    const tick = () => {
      const at = Date.now();
      // Arrived: the guided camera is the reader's again (the display's frame, not a render, ends the rejoin).
      if (at - rejoining.since >= REPLAY_REJOIN_MS) { setRejoining(null); setManual(null); return; }
      setNow(at);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [rejoining]);
  const guided = scene === null ? null : cameraAt(scene.plan, t);
  const travelling = rejoining === null || guided === null ? null : rejoinCameraAt(rejoining.from, guided.camera, { width, height }, now - rejoining.since);
  // Arrived but not yet let go (until the next display frame): draw the guided camera, not the reader's.
  const arrived = rejoining !== null && travelling === null;
  let view: ReplayCameraView | null = null;
  if (travelling !== null && guided !== null) view = { camera: travelling, anchor: guided.anchor };
  else if (manual !== null && !arrived) view = manual;
  // Reduced Motion, in the app alone: the guided camera cuts to its segment's target instead of travelling.
  else if (reduced && guided !== null) view = { camera: guided.anchor, anchor: guided.anchor };
  return { view, held: manual !== null && rejoining === null, onCamera, rejoin };
}

/** INTEL-LIVE-01 CP3: how many prepared Lane B variants are held at once (the stage draws two at most: the reveal's pair). */
export const ATTENTION_STAGES_HELD = 8;

/**
 * INTEL-LIVE-01 CP3: Lane B's prepared variants — a Lane A stage with one attention state over it — made when first drawn
 * and held, the most recent `ATTENTION_STAGES_HELD`; a variant let go (or every one, when the lane changes or the world
 * leaves) is released a moment later, once the canvas no longer draws it. Null: no Lane B.
 */
function useAttentionStages(timeline: ReplayAttentionTimeline | null, rtl: boolean): ReplayFrameAttention | null {
  const held = useMemo(() => {
    if (timeline === null) return null;
    const variants = new Map<string, ReplayFrameStage>(); // oldest first
    const ids = new WeakMap<ReplayFrameStage, number>();
    let serial = 0;
    let retired = false;
    const release = (stages: readonly ReplayFrameStage[]) => {
      setTimeout(() => { for (const stage of stages) disposePrepared(stage.prepared); }, 250);
    };
    const idOf = (stage: ReplayFrameStage): number => {
      let id = ids.get(stage);
      if (id === undefined) { serial += 1; id = serial; ids.set(stage, id); }
      return id;
    };
    const lane: ReplayFrameAttention = {
      timeline,
      stageOf(base, state, about = null) {
        const key = `${idOf(base)}|${about?.id ?? ''}|${replayAttentionKey(state)}`;
        const found = variants.get(key);
        if (found !== undefined) {
          variants.delete(key);
          variants.set(key, found);
          return found;
        }
        const stage = replayAttentionStage(base.stage, replayAttentionMarks(state), rtl, about);
        const made: ReplayFrameStage = { stage, prepared: prepareStage(stage.list) };
        if (retired) {
          release([made]);
          return made;
        }
        variants.set(key, made);
        while (variants.size > ATTENTION_STAGES_HELD) {
          const [oldest, stale] = variants.entries().next().value as [string, ReplayFrameStage];
          variants.delete(oldest);
          release([stale]);
        }
        return made;
      },
    };
    return {
      lane,
      retire() {
        retired = true;
        release([...variants.values()]);
        variants.clear();
      },
    };
  }, [timeline, rtl]);
  useEffect(() => () => held?.retire(), [held]);
  return held?.lane ?? null;
}

const noSubscription = () => () => undefined;
const noRevision = () => 0;

/**
 * RB-1 S2: the stage time while the version's audio plan is held — the clock's place, read when drawing, once per display
 * frame while the player plays (a pause, a seek or a boundary is the clock's change, and its revision redraws). It reads
 * no wall clock and no reading pace: a display frame only asks the clock where it is. Null: no audio plan held.
 */
function useAudioStageTime(presentation: ReplayPresentationClock | null, stageClock: ReplayStageClock | null, ordinal: number, playing: boolean): ReplayStageTime | null {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!playing || presentation === null || stageClock === null) return undefined;
    let frame = 0;
    const onFrame = () => {
      redraw((n) => n + 1);
      frame = requestAnimationFrame(onFrame);
    };
    frame = requestAnimationFrame(onFrame);
    return () => cancelAnimationFrame(frame);
  }, [playing, presentation, stageClock]);
  if (presentation === null || stageClock === null) return null;
  const state = stageClock.getState();
  return replayStageTime(presentation, ordinal, { phase: state.phase, ordinal: state.ordinal, place: stageClock.place() });
}

/**
 * S4-CORRECTION-01: true once the same `key` (the clock's revision at its end report; null: no end reported) has held for
 * `ms` — the closing settle. Another key, or none, starts over without a state write. A wall-clock delay of the end report
 * only: it never advances the stage, and it times nothing of the presentation.
 */
function useSettledAfter(key: number | null, ms: number): boolean {
  const [settled, setSettled] = useState<number | null>(null);
  useEffect(() => {
    if (key === null) return undefined;
    const handle = setTimeout(() => setSettled(key), ms);
    return () => clearTimeout(handle);
  }, [key, ms]);
  return key !== null && settled === key;
}

/**
 * The closing sequence's own run: the wall-clock time since the end settled (`key`: the clock's revision there; null:
 * not at the end), up to `tailMs`, read on the display's frames. Another key, or none, starts over at 0. It runs only
 * AFTER the presentation's end: nothing of the presentation is timed by it.
 */
function useClosingRun(key: number | null, tailMs: number): number {
  const [run, setRun] = useState<{ readonly key: number; readonly ms: number } | null>(null);
  useEffect(() => {
    if (key === null || !(tailMs > 0)) return undefined;
    let frame = 0;
    const since = Date.now();
    const tick = () => {
      const ms = Math.min(tailMs, Date.now() - since);
      setRun({ key, ms });
      if (ms < tailMs) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key, tailMs]);
  return key !== null && run !== null && run.key === key ? Math.min(tailMs, run.ms) : 0;
}

/**
 * S8B-07 CP2-A.1: scoped presentation time through a paced range on the PLAYER's reading pace — its elapsed part, read on
 * each display frame while it plays (a pause or a seek is the player's change, and redraws). Null: no player reading given.
 */
function usePlayerPacedTime(read: ((ordinal: number) => number | null) | undefined, ordinal: number, range: { readonly from: number; readonly to: number } | null, startMs: number, durationMs: number, playing: boolean): number | null {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!playing || read === undefined) return undefined;
    let frame = 0;
    const onFrame = () => {
      redraw((n) => n + 1);
      frame = requestAnimationFrame(onFrame);
    };
    frame = requestAnimationFrame(onFrame);
    return () => cancelAnimationFrame(frame);
  }, [playing, read]);
  if (read === undefined || range === null) return null;
  const base = Math.max(0, range.from - startMs);
  const limit = Math.max(base, Math.min(durationMs, range.to - startMs));
  return Math.min(limit, base + Math.max(0, read(ordinal) ?? 0));
}

/** Scoped presentation time through a paced range (a text-only version's moment, or a text moment's block; see the header). */
function usePacedTime(range: { readonly from: number; readonly to: number } | null, startMs: number, durationMs: number, playing: boolean): number {
  const base = range === null ? 0 : Math.max(0, range.from - startMs);
  const limit = range === null ? 0 : Math.max(base, Math.min(durationMs, range.to - startMs));
  // The time run inside the moment shown, kept with the moment it belongs to: another moment starts from its start.
  const [run, setRun] = useState<{ readonly base: number; readonly ms: number }>({ base, ms: 0 });
  const elapsed = run.base === base ? run.ms : 0;
  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    const from = Date.now() - elapsed;
    const tick = () => {
      setRun({ base, ms: Date.now() - from });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // `elapsed` is read once, where play (re)starts; a pause holds it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, base]);
  return Math.min(limit, base + elapsed);
}
