/**
 * S7-03 — the composite's reader of ONE Replay version: the version, its moments, and each moment's analysis at each
 * depth, through the three S7-01 reads and nothing else.
 *
 * It holds what it read for the life of the instance (one instance per version) and nothing longer: no persistence, no
 * shared cache, no store of the live conversation. A moment's analysis is read when the composite asks for it, at the
 * depth the Map's camera is on, so a pinch through the frozen rungs reads the next rung for the SAME moment.
 *
 * It keeps every "nothing to draw" answer apart, because they mean different things to a reader:
 *
 *   NOT_VIEWABLE             the version is not viewable now (its reason and both layers come with the version);
 *   NOT_CURRENTLY_AVAILABLE  this moment's sealed analysis is not available now (ANALYSIS_NOT_CURRENTLY_AVAILABLE);
 *   NOT_FOUND                not this reader's, or no longer there;
 *   NOT_ANALYZED             REPLAY-RECOVERY-01 (0209): no sealed analysis existed at or before this moment; nothing is
 *                            claimed for it, and its message is still shown;
 *   FAILED                   nothing usable arrived — a technical failure, retryable, and NEVER an empty history.
 *
 * Cross-read consistency: the version and its moments are two reads, so they are used together only when they agree. A
 * VIEWABLE version must arrive with every moment's original text; a NOT_VIEWABLE one with none. Anything else is FAILED
 * whole: no text, no reason, no layer and no analysis is shown from a mixed answer.
 *
 * Revocation while viewing: a moment analysis that answers NOT_VIEWABLE withdraws the viewing permission the version
 * gave. The controller then forgets the version, its texts and every analysis at once (REVOKED), and every answer still in
 * flight is from an earlier epoch and is dropped when it lands. Nothing is shown again — not the text, not the Map, and not
 * a reason or a layer from the earlier version read — until a fresh pair of reads (the reader's retry) proves consistent.
 */
import type { HistoricalSemanticDepth } from '@qandeel/runtime';

import type {
  ReplayAnalysisResult,
  ReplayHistoryMoment,
  ReplayHistoryVersion,
  ReplayMomentAnalysis,
  ReplayMomentsResult,
  ReplayVersionResult,
} from '../runtime-entry';
import { hasOwnReading, honoursRenderContract, isRenderableMedium } from './projection-adapter';

/** The three reads, as `ReplayHistoryApiClient` answers them. */
export interface ReplayHistoryReader {
  version(replayId: string, versionId: string): Promise<ReplayVersionResult>;
  moments(replayId: string, versionId: string): Promise<ReplayMomentsResult>;
  momentAnalysis(replayId: string, versionId: string, ordinal: number, depth: HistoricalSemanticDepth): Promise<ReplayAnalysisResult>;
}

export type ReplayCompositeState =
  | { readonly status: 'LOADING' }
  | { readonly status: 'FAILED' }
  | { readonly status: 'NOT_FOUND' }
  /** The version's render contract, or a moment's medium, is one this composite cannot honour: nothing is rendered. */
  | { readonly status: 'NOT_RENDERABLE' }
  /** A moment analysis answered NOT_VIEWABLE while the version was being viewed: everything read is forgotten. */
  | { readonly status: 'REVOKED' }
  | { readonly status: 'READY'; readonly version: ReplayHistoryVersion; readonly moments: readonly ReplayHistoryMoment[] };

export type ReplayAnalysisState =
  | { readonly status: 'LOADING' }
  | { readonly status: 'FAILED' }
  | { readonly status: 'NOT_FOUND' }
  | { readonly status: 'NOT_CURRENTLY_AVAILABLE' }
  | { readonly status: 'NOT_ANALYZED' }
  | { readonly status: 'AVAILABLE'; readonly analysis: Extract<ReplayMomentAnalysis, { outcome: 'AVAILABLE' }> };

export interface ReplayCompositeController {
  readonly subscribe: (listener: () => void) => () => void;
  /** Changes whenever anything this controller holds changes. */
  readonly revision: () => number;
  readonly state: () => ReplayCompositeState;
  readonly analysis: (ordinal: number, depth: HistoricalSemanticDepth) => ReplayAnalysisState | null;
  /** Reads the version and its moments once. */
  readonly open: () => void;
  /** Reads one moment's analysis at one depth once; a held answer is never read again. */
  readonly ensureAnalysis: (ordinal: number, depth: HistoricalSemanticDepth) => void;
  /** Forgets every FAILED answer and reads it again; after a FAILED or REVOKED version, reads the version and its moments again. */
  readonly retry: () => void;
}

const LOADING = Object.freeze({ status: 'LOADING' as const });
const keyOf = (ordinal: number, depth: HistoricalSemanticDepth) => `${ordinal} ${depth}`;

/**
 * The two reads describe one viewable-or-not version: the moment count and range, and the text moments' text exactly when
 * viewable. An original-audio moment never carries text (0183 R-1), viewable or not (S8B-07 CP1-B F-1, as the API reads it).
 */
function consistent(version: ReplayHistoryVersion, moments: readonly ReplayHistoryMoment[]): boolean {
  // REPLAY-RECOVERY-01 (0209): a moment's own Session Position, where it has one, is inside the version's range.
  const outside = (tc: number | null) => tc !== null && (version.firstTc === null || version.lastTc === null || tc < version.firstTc || tc > version.lastTc);
  if (moments.length !== version.momentCount || moments.some((moment) => outside(moment.tc))) return false;
  if (moments.some((moment) => moment.originalMedium === 'ORIGINAL_AUDIO' && moment.text !== null)) return false;
  const texts = moments.filter((moment) => moment.originalMedium !== 'ORIGINAL_AUDIO');
  return version.viewing.state === 'VIEWABLE' ? texts.every((moment) => moment.text !== null) : texts.every((moment) => moment.text === null);
}

export function createReplayCompositeController(reader: ReplayHistoryReader, replayId: string, versionId: string): ReplayCompositeController {
  let state: ReplayCompositeState = LOADING;
  let opened = false;
  let revision = 0;
  // Every read belongs to the epoch it started in; an answer from an earlier epoch is dropped when it lands.
  let epoch = 0;
  const analyses = new Map<string, ReplayAnalysisState>();
  const listeners = new Set<() => void>();
  const changed = () => {
    revision += 1;
    for (const listener of [...listeners]) listener();
  };

  const read = async () => {
    const started = epoch;
    let version: ReplayVersionResult;
    let moments: ReplayMomentsResult;
    try {
      [version, moments] = await Promise.all([reader.version(replayId, versionId), reader.moments(replayId, versionId)]);
    } catch {
      version = { kind: 'UNAVAILABLE' };
      moments = { kind: 'UNAVAILABLE' };
    }
    if (started !== epoch) return;
    if (version.kind === 'NOT_FOUND' || moments.kind === 'NOT_FOUND') state = { status: 'NOT_FOUND' };
    else if (version.kind !== 'FOUND' || moments.kind !== 'FOUND') state = { status: 'FAILED' };
    else if (!consistent(version.version, moments.moments)) {
      // The two reads do not describe one version, or disagree about whether it may be viewed: neither is used.
      state = { status: 'FAILED' };
    } else if (!honoursRenderContract(version.version) || !moments.moments.every((moment) => isRenderableMedium(moment, version.version))) state = { status: 'NOT_RENDERABLE' };
    else state = { status: 'READY', version: version.version, moments: moments.moments };
    changed();
  };

  /** Withdraws everything read under the earlier viewing permission. */
  const revoke = () => {
    epoch += 1;
    analyses.clear();
    state = { status: 'REVOKED' };
    changed();
  };
  const reread = () => {
    epoch += 1;
    analyses.clear();
    state = LOADING;
    changed();
    void read();
  };

  const readAnalysis = async (ordinal: number, depth: HistoricalSemanticDepth) => {
    const started = epoch;
    let answer: ReplayAnalysisResult;
    try {
      answer = await reader.momentAnalysis(replayId, versionId, ordinal, depth);
    } catch {
      answer = { kind: 'UNAVAILABLE' };
    }
    if (started !== epoch) return;
    let next: ReplayAnalysisState;
    if (answer.kind === 'NOT_FOUND') next = { status: 'NOT_FOUND' };
    else if (answer.kind !== 'ANSWERED') next = { status: 'FAILED' };
    else if (answer.analysis.outcome === 'NOT_VIEWABLE') {
      revoke();
      return;
    } else if (answer.analysis.outcome === 'ANALYSIS_NOT_CURRENTLY_AVAILABLE') next = { status: 'NOT_CURRENTLY_AVAILABLE' };
    else if (answer.analysis.outcome === 'NOT_ANALYZED') next = { status: 'NOT_ANALYZED' };
    else next = { status: 'AVAILABLE', analysis: answer.analysis };
    analyses.set(keyOf(ordinal, depth), next);
    changed();
  };

  return Object.freeze({
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    revision: () => revision,
    state: () => state,
    analysis: (ordinal: number, depth: HistoricalSemanticDepth) => analyses.get(keyOf(ordinal, depth)) ?? null,
    open() {
      if (opened) return;
      opened = true;
      void read();
    },
    ensureAnalysis(ordinal: number, depth: HistoricalSemanticDepth) {
      if (state.status !== 'READY' || state.version.viewing.state !== 'VIEWABLE') return;
      // No analysis is read for a moment whose own reading is not here (a text moment without its text).
      if (!state.moments.some((moment) => moment.ordinal === ordinal && hasOwnReading(moment))) return;
      const key = keyOf(ordinal, depth);
      if (analyses.has(key)) return;
      analyses.set(key, LOADING);
      changed();
      void readAnalysis(ordinal, depth);
    },
    retry() {
      if (state.status === 'FAILED' || state.status === 'REVOKED') {
        reread();
        return;
      }
      for (const [key, value] of analyses) {
        if (value.status !== 'FAILED') continue;
        analyses.delete(key);
        const [ordinal, depth] = key.split(' ');
        analyses.set(key, LOADING);
        void readAnalysis(Number(ordinal), depth as HistoricalSemanticDepth);
      }
      changed();
    },
  });
}
