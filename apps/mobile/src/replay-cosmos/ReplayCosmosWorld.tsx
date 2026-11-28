/**
 * REPLAY-COSMOS-01 — the world of an in-app Replay: the production COSMOS stage, guided by the Replay's ONE camera plan,
 * over the Replay's ONE historical timeline — the same scene, plan and timeline the video export draws.
 *
 *   `ReplayCosmosStage`  draws `replayCosmosFrame(scene, t)` in a `<Canvas>`: the same element tree the export renders
 *                        offscreen. No gesture is attached: the guided camera is the Replay's, and nothing the reader
 *                        does in the app moves or rewrites it (the live COSMOS camera and its gestures are untouched).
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
 */
import { useImage } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { PixelRatio } from 'react-native';

import { PERSONAL_DEPTHS } from '../cosmos/core/adapters';
import { disposePrepared, prepareStage } from '../cosmos/skia/prepare';
import { presentationMapDigest } from '../original-audio/replay-availability';
import type { ReplayHistoryMoment, ReplayHistoryVersion } from '../runtime-entry';
import type { ReplayCompositeController } from '../replay-composite/composite-controller';
import { replayAttentionKey, replayAttentionLane, replayAttentionMarks, replayAttentionOf, type ReplayAttentionTimeline } from './attention-lane';
import { buildReplayCameraPlan } from './camera-plan';
import type { LabelTypography, ReplayCosmosScene, ReplayFrameAttention, ReplayFrameImages, ReplayFrameStage } from './frame';
import { replayMomentScenes } from './history';
import { REPLAY_STAGE_AUDIO_LAG_MS, replayPresentationClock, replayStageTime, type ReplayPresentationClock, type ReplayStageClock, type ReplayStageTime } from './presentation-clock';
import { ReplayCosmosStage } from './ReplayCosmosStage';
import { useReplayLabelFaces } from './ReplayLabelCalibrator';
import { emptyReplayStage, replayAttentionStage, type ReplayMomentStage } from './stages';
import { replayStageTimeline } from './stage-timeline';
import { UNRECORDED_AVAILABILITY, type ReplayCosmosMomentInput, type ReplayScope } from './timeline';

/** The in-app frame rate the timeline's causal frames are counted at (the video's own; the app redraws per display frame). */
export const REPLAY_COSMOS_FPS = 30;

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
    const out = new Map<number, ReplayMomentStage>();
    for (const moment of moments) {
      const read = replayMomentScenes(version, moment, sessionId, rtl, (o, d) => controller.analysis(o, d));
      // Not all answered: nothing is drawn yet. A refused moment has no stage: the composite draws no world while it is
      // shown (S7-03: said so, with no Map), and a video of the version is refused whole (it would draw around it).
      if (read.status === 'PENDING') return null;
      if (read.status === 'READY') out.set(moment.ordinal, read.stage);
    }
    return out;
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
    return {
      timeline, plan: buildReplayCameraPlan(timeline, stages, { width, height }), stages: prepared.byOrdinal, empty: prepared.empty,
      rtl, fontScale: PixelRatio.getFontScale(), typography, fonts: null, faces, ...(attention === null ? {} : { attention }),
    };
  }, [timeline, stages, prepared, width, height, rtl, typography, faces, attention]);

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
  // A text block inside an audio plan is drawn its stated allowance behind (a delay, never an advance); a text-only version
  // keeps its pace exactly.
  const behind = followed?.kind === 'PACED' ? followed.behindMs : 0;
  const t = followed !== null && followed.kind !== 'PACED'
    ? scoped(followed.kind === 'END' && !settled ? followed.t - REPLAY_STAGE_AUDIO_LAG_MS : followed.t)
    : pacedRange !== null ? Math.max(0, paced - behind) : scoped(shownWindow?.windowStartMs ?? 0);
  if (scene === null) return null;
  return <ReplayCosmosStage scene={scene} images={images} t={t} width={width} height={height} accessibilityLabel={props.accessibilityLabel} />;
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
      stageOf(base, state) {
        const key = `${idOf(base)}|${replayAttentionKey(state)}`;
        const found = variants.get(key);
        if (found !== undefined) {
          variants.delete(key);
          variants.set(key, found);
          return found;
        }
        const stage = replayAttentionStage(base.stage, replayAttentionMarks(state), rtl);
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
