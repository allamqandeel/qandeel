/**
 * REPLAY-COSMOS-01 — from the Replay's governed reads to the COSMOS stage of every moment, through the S7-03 adapter.
 *
 * For each moment and each Personal depth the read is the composite controller's own (`analysis(ordinal, depth)`), the
 * historical disclosure is the S7-03 adapter's (`discloseReplayMoment`: render contract, medium, viewability, SP ≤ TC,
 * ordinal / TC and version range — every guard kept), and the scene is T-04's (`mapInspectionContext`). A moment whose
 * reads are not all answered is NOT ready; a refusal is reported, never drawn around. Thread names are the ones the
 * Replay disclosed for that moment (`disclosure.world.threads[].name.text`), exactly as the live Personal owner reads
 * its own. Since S8B-07 CP2-B REPLAY-DIST-01 M-3 (0208) the wire carries each name AS IT STOOD at the moment's TC
 * (REPLAY-COSMOS-01 blocker N-1 resolved); a topic with no known name is unnamed, and none is invented.
 *
 * REPLAY-RECOVERY-01 (0209): a moment's scene is at the TC of the analysis it shows (its own, or the sealed one it
 * holds). A moment with no analysis at or before it (ABSENT; the server answers NOT_ANALYZED) has the empty stage -
 * nothing disclosed, nothing invented - so the Replay and its video still play its message.
 */
import type { DisclosedThreadRelation } from '@qandeel/runtime';
import { PERSONAL_DEPTHS, personalStageWords, rungWordsOf } from '../cosmos/core/adapters';
import type { WordsDisclosure } from '../cosmos/core/reading-words';
import type { StageWords } from '../cosmos/core/stage';
import { analysisCopy } from '../analysis-language';
import { mapInspectionContext, type MapScene } from '../map';
import type { ReplayHistoryMoment, ReplayHistoryVersion } from '../runtime-entry';
import { sessionPosition } from '../state';
import type { ReplayAnalysisState } from '../replay-composite/composite-controller';
import { discloseReplayMoment } from '../replay-composite/projection-adapter';
import { emptyReplayStage, replayMomentStage, type ReplayMomentStage } from './stages';

export type ReplayMomentScenes =
  | { readonly status: 'READY'; readonly stage: ReplayMomentStage; readonly named: number; readonly unnamed: number }
  | { readonly status: 'PENDING' }
  | { readonly status: 'REFUSED'; readonly depth: string; readonly reason: string };

/**
 * True while `replayMomentScenes` would answer PENDING for this moment: the same reads, in the same order, and nothing
 * built.
 */
export function replayMomentPending(
  moment: ReplayHistoryMoment,
  analysisOf: (ordinal: number, depth: (typeof PERSONAL_DEPTHS)[number]) => ReplayAnalysisState | null,
): boolean {
  if (moment.analysisState === 'ABSENT' || moment.analysisTc === null) return false;
  for (const depth of PERSONAL_DEPTHS) {
    const analysis = analysisOf(moment.ordinal, depth);
    if (analysis === null || analysis.status === 'LOADING') return true;
    if (analysis.status !== 'AVAILABLE') return false;
  }
  return false;
}

/** The stage of one moment from its five reads, or why it is not one. */
export function replayMomentScenes(
  version: ReplayHistoryVersion, moment: ReplayHistoryMoment, sessionId: string, rtl: boolean,
  analysisOf: (ordinal: number, depth: (typeof PERSONAL_DEPTHS)[number]) => ReplayAnalysisState | null,
): ReplayMomentScenes {
  const nothing = (): ReplayMomentScenes => ({ status: 'READY', stage: { ...emptyReplayStage(), ordinal: moment.ordinal }, named: 0, unnamed: 0 });
  if (moment.analysisState === 'ABSENT' || moment.analysisTc === null) return nothing();
  const at = moment.analysisTc;
  const scenes: (MapScene | null)[] = [];
  const names = new Map<string, string>();
  let unnamed = 0;
  const reopened: string[] = [];
  let relations: readonly DisclosedThreadRelation[] = [];
  // SEMANTIC-ZOOM-RICHNESS-01 CP-1 (H-2): the words of each depth's read, taken from the read itself (its Materials
  // included, which the map's disclosure does not carry), under the reliance AT TC the read answered.
  const words: (StageWords | null)[] = [];
  const copy = analysisCopy(rtl ? 'ar' : 'en').readingWords;
  for (const depth of PERSONAL_DEPTHS) {
    const analysis = analysisOf(moment.ordinal, depth);
    if (analysis === null || analysis.status === 'LOADING') return { status: 'PENDING' };
    if (analysis.status === 'NOT_ANALYZED') return nothing();
    if (analysis.status !== 'AVAILABLE') return { status: 'REFUSED', depth, reason: analysis.status };
    const disclosed = discloseReplayMoment(version, moment, analysis.analysis);
    if (disclosed.status !== 'DISCLOSED') return { status: 'REFUSED', depth, reason: disclosed.status };
    const context = mapInspectionContext(disclosed.entry, { sessionId, tc: sessionPosition(at), depth });
    if (!context.ok) return { status: 'REFUSED', depth, reason: `SCENE_${context.derivation.status}` };
    scenes.push(context.context.scene);
    words.push(personalStageWords(analysis.analysis as unknown as WordsDisclosure, copy, rtl ? 'ar' : 'en'));
    if (depth === 'WORLD') {
      // MAP-RECOVERY-01 FIX-2 (0211): the topics' established relations as known at this TC (the Replay's own disclosure).
      relations = context.context.disclosure.world.relations;
      for (const thread of context.context.disclosure.world.threads) {
        // MAP-RECOVERY-01 (M5): a topic the conversation came back to, as its lifecycle stood at this TC (the camera plan).
        if (thread.state === 'ESTABLISHED_REOPENED') reopened.push(thread.id);
        if (thread.name.text === null) unnamed += 1;
        else names.set(thread.id, thread.name.text);
      }
    }
  }
  // Directive 2026-12-04 §10: the Session rung's blooms from the same moment's Analytical Object read, as the live map.
  return { status: 'READY', stage: replayMomentStage(moment.ordinal, scenes, names, rtl, reopened, relations, rungWordsOf(words)), named: names.size, unnamed };
}

/**
 * The Replay world's stages: every moment's, or none while any read is pending. A refused moment has no stage: the
 * composite draws no world while it is shown (S7-03: said so, with no Map), and a video of the version is refused whole.
 *
 * MAP-RECOVERY-01 (HONOR, a 295-moment Replay): the world asked this on each of the 1 475 answers while they arrived and
 * rebuilt every answered moment's stage each time, which held the phone's JS thread for minutes. Nothing is built now
 * while one read is pending; it is built once, when all are in.
 */
export function replayWorldStages(
  version: ReplayHistoryVersion, moments: readonly ReplayHistoryMoment[], sessionId: string, rtl: boolean,
  analysisOf: (ordinal: number, depth: (typeof PERSONAL_DEPTHS)[number]) => ReplayAnalysisState | null,
): ReadonlyMap<number, ReplayMomentStage> | null {
  if (moments.some((moment) => replayMomentPending(moment, analysisOf))) return null;
  const out = new Map<number, ReplayMomentStage>();
  for (const moment of moments) {
    const read = replayMomentScenes(version, moment, sessionId, rtl, analysisOf);
    if (read.status === 'PENDING') return null;
    if (read.status === 'READY') out.set(moment.ordinal, read.stage);
  }
  return out;
}
