/**
 * S8B-07 CP1-B (VA-8, Sheet B) — the clock of ONE V2 Replay version: the Replay player's clock-source port, implemented
 * over the one transient engine (`replay:<versionId>`), with the server's presentation map as its only description.
 *
 *   owns           the version's ORIGINAL_AUDIO moments; a TEXT moment is never the clock's (B2X)
 *   the moment     while a run plays, the latest-started window at or before the file position (D-05.5, C-B2): it never
 *                  changes inside a window or in a held space; a multi-unit voice turn is ONE window, presented as its
 *                  first unit's moment, and its later units are covered by it (C-B1)
 *   a Spine jump   the start of the target moment's window (B2T); inside the window only, the moment line seeks (B2S)
 *   the timeline   S8B-07 CP2-A.1 (R-3): any file place of a moment's run, from its window's start (`seekTo`) — playing or
 *                  held, the engine is placed there and the moment reported is the one presented at that place
 *   the next run   after a run's file ends, the next audio moment in order starts its run from the file's start, after the
 *                  boundary pause the phone times (§5.4: SAME_RECORDING real up to 3 s, else 1.5 s; CROSS_RECORDING 1.5 s,
 *                  no length), with the next run's player created paused at the pause's start
 *   ahead          S8B-07 CP2-A.1 correction round (F-1): while the player paces a text moment, the set is asked for and the
 *                  next audio moment's player is made ready, paused (`warm`), so its sound starts when its moment comes
 *   fail closed    a map that does not describe exactly this version's audio moments (a TEXT moment named, a moment named
 *                  twice, an audio moment no window covers, a run naming a moment of an earlier run) is refused whole:
 *                  RA-12, nothing plays
 *   overlap        REPLAY-RECOVERY-01 (the HONOR proof of call 2, 2026-12-01): inside a run the windows come in FILE order,
 *                  and where two voices overlap a later turn's window may start first (a short user turn committed while
 *                  the reply was already speaking). That is the recording as it happened: accepted, every moment kept,
 *                  and a run is entered at its opening moment in the Replay's order. Previous rule: every window's moment
 *                  above the one before it, which refused such a call's whole recording (RA-12, nothing heard)
 *
 * Nothing here is drawn, analysed or mapped: the moment it reports is all the player and the Living Analysis read.
 * Nothing is logged, and nothing is written anywhere: the position lives in memory.
 */
import type { ReplayMomentClock, ReplayMomentClockState } from '../replay-player';
import type { ReplayHistoryMoment, ReplayHistoryVersion } from '../runtime-entry';
import {
  boundaryPauseMs,
  momentAt,
  spanAt,
  type PresentationBoundary,
  type PresentationRun,
  type PresentationSpan,
} from './presentation-map';
import type { TransientPlayback, TransientPlaybackState, TransientRunShape } from './transient-playback';

type Window = Extract<PresentationSpan, { kind: 'WINDOW' }>;

/** The map read against the version: where each audio moment is, and which moments each run covers. */
export interface ReplayAudioPlan {
  readonly runs: readonly PresentationRun[];
  readonly boundaries: readonly PresentationBoundary[];
  /** Every audio moment's window (a later unit maps to its turn's window). */
  readonly windowOf: ReadonlyMap<number, { readonly runIndex: number; readonly window: Window }>;
  /** The last moment each run covers, later units included. */
  readonly throughOf: readonly number[];
}

const asRun = (shape: TransientRunShape): PresentationRun => ({ artifactId: null, durationMs: shape.durationMs, spans: shape.spans });

/**
 * REPLAY-RECOVERY-01: a run's opening moment in the Replay's order, the lowest moment its windows name. With overlapping
 * speech it need not hold the file's first window; without, it always does (the previous test: the file's first window).
 */
function openingMoment(run: PresentationRun | undefined): number | null {
  let lowest: number | null = null;
  for (const span of run?.spans ?? []) if (span.kind === 'WINDOW' && (lowest === null || span.momentOrdinal < lowest)) lowest = span.momentOrdinal;
  return lowest;
}

/** The map against the version's moments, or null when it does not describe exactly them (refused whole). */
export function planFor(moments: readonly ReplayHistoryMoment[], shapes: readonly TransientRunShape[], boundaries: readonly PresentationBoundary[]): ReplayAudioPlan | null {
  const runs = shapes.map(asRun);
  const medium = new Map(moments.map((moment) => [moment.ordinal, moment.originalMedium]));
  const windows: { runIndex: number; window: Window }[] = [];
  runs.forEach((run, runIndex) => {
    for (const span of run.spans) if (span.kind === 'WINDOW') windows.push({ runIndex, window: span });
  });
  const named = new Set<number>();
  // Only an audio moment of this version, once, and the runs in the Replay's order: every moment a run names comes after
  // every moment of the runs before it. Inside a run, the file's order (overlapping speech, REPLAY-RECOVERY-01).
  let before = 0;
  for (let runIndex = 0; runIndex < runs.length; runIndex += 1) {
    let highest = before;
    for (const { window } of windows.filter((entry) => entry.runIndex === runIndex)) {
      if (medium.get(window.momentOrdinal) !== 'ORIGINAL_AUDIO' || named.has(window.momentOrdinal) || window.momentOrdinal <= before) return null;
      named.add(window.momentOrdinal);
      highest = Math.max(highest, window.momentOrdinal);
    }
    before = highest;
  }
  const windowOf = new Map<number, { runIndex: number; window: Window }>();
  for (const entry of windows) windowOf.set(entry.window.momentOrdinal, entry);
  const throughOf = runs.map(() => 0);
  let covering: { runIndex: number; window: Window; role: ReplayHistoryMoment['sourceRole'] } | null = null;
  for (const moment of [...moments].sort((a, b) => a.ordinal - b.ordinal)) {
    if (moment.originalMedium !== 'ORIGINAL_AUDIO') {
      covering = null;
      continue;
    }
    const own = windowOf.get(moment.ordinal) ?? null;
    if (own !== null) covering = { ...own, role: moment.sourceRole };
    // An audio moment no window names is a later unit of the turn just before it (the same speaker), or the map is not
    // this version's.
    else if (covering === null || covering.role !== moment.sourceRole) return null;
    else windowOf.set(moment.ordinal, { runIndex: covering.runIndex, window: covering.window });
    throughOf[covering.runIndex] = Math.max(throughOf[covering.runIndex] ?? 0, moment.ordinal);
  }
  if (runs.some((_, index) => (throughOf[index] ?? 0) === 0)) return null;
  return { runs, boundaries, windowOf, throughOf };
}

/** What the views read of the clock now (the moment line, the frames, the notices). */
export interface ReplayAudioDetail {
  readonly engine: TransientPlaybackState;
  readonly plan: ReplayAudioPlan | null;
  /** The map could not be used: refused whole (RA-12). */
  readonly refused: boolean;
  /** The boundary pause being held now, before the next run (RA-04 / RA-05 under the ended moment). */
  readonly between: PresentationBoundary | null;
  /** The file position the views show for the moment presented (the run playing, or the place held). */
  readonly runIndex: number;
  readonly positionMs: number;
  /**
   * CP2-A.1 (R-3): the map the whole part's timeline is drawn on — the played set's map once it is held, before it the
   * version's map read alone (`prime`). Only the timeline reads it: the audio, the stage and both lanes read `plan`.
   */
  readonly timelinePlan: ReplayAudioPlan | null;
  /** CP2-A.1: a place chosen on the timeline while nothing ran there, which the next start of that moment begins at. */
  readonly pending: { readonly ordinal: number; readonly offsetMs: number } | null;
}

export type ReplayAudioAnnouncement =
  | { readonly kind: 'MIX' }
  | { readonly kind: 'GAP'; readonly gapKind: Extract<PresentationSpan, { kind: 'GAP' }>['gapKind']; readonly ms: number }
  | { readonly kind: 'HELD'; readonly elapsedMs: number }
  | { readonly kind: 'BOUNDARY'; readonly boundary: PresentationBoundary };

/**
 * PR #404 RB-1: where the clock's presentation is now — a run's file position, or the boundary pause the phone times
 * before a run (its elapsed part) — for the views that follow the audio (the Replay's COSMOS stage). Null while nothing is
 * placed (idle, released, refused, ended, failed).
 */
export type ReplayAudioPlace =
  | { readonly kind: 'RUN'; readonly runIndex: number; readonly positionMs: number }
  | { readonly kind: 'BOUNDARY'; readonly runIndex: number; readonly elapsedMs: number };

export interface ReplayAudioClock extends ReplayMomentClock {
  readonly versionId: string;
  readonly moments: readonly ReplayHistoryMoment[];
  detail(): ReplayAudioDetail;
  /** RB-1: the place now, read at the moment of asking (the playing file's own position, or the pause's own timer). */
  place(): ReplayAudioPlace | null;
  /** A change the views show (the position included): never the controller's concern. */
  revision(): number;
  /** B2S: a place inside the moment's own window, and nowhere else. */
  seekWithin(ordinal: number, offsetMs: number): void;
  /** CP2-A.1 (R-3): a place in the moment's run, `offsetMs` after its window's start (never past the run's file). */
  seekTo(ordinal: number, offsetMs: number): void;
  /**
   * CP2-A.1 (R-3): the version's map read alone, before any set is held, so the timeline is drawn before the first Play.
   * A map that does not describe exactly these moments is ignored (no line until the set's own map arrives).
   */
  prime(map: { readonly runs: readonly TransientRunShape[]; readonly boundaries: readonly PresentationBoundary[] }): void;
}

export interface ReplayAudioClockOptions {
  readonly version: ReplayHistoryVersion;
  readonly moments: readonly ReplayHistoryMoment[];
  readonly engine: (onRunEnd: (runIndex: number) => void) => TransientPlayback;
  /** Whether a playback may start now (the live call outranks it): the boundary's own start asks it first. */
  readonly allowed: () => boolean;
  readonly onAnnounce?: (announcement: ReplayAudioAnnouncement) => void;
  readonly onRetired?: () => void;
  readonly setTimer?: (callback: () => void, ms: number) => unknown;
  readonly clearTimer?: (handle: unknown) => void;
  readonly now?: () => number;
}

const IDLE: ReplayMomentClockState = Object.freeze({ phase: 'IDLE', ordinal: null, through: null });

export function createReplayAudioClock(options: ReplayAudioClockOptions): ReplayAudioClock {
  const { moments } = options;
  const setTimer = options.setTimer ?? ((callback, ms) => setTimeout(callback, ms));
  const clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const now = options.now ?? (() => Date.now());
  const audio = new Set(moments.filter((moment) => moment.originalMedium === 'ORIGINAL_AUDIO').map((moment) => moment.ordinal));

  let state: ReplayMomentClockState = IDLE;
  let revision = 0;
  let retired = false;
  let plan: ReplayAudioPlan | null = null;
  /** CP2-A.1: the version's map read alone, for the timeline only, until the set's own map is held. */
  let preview: ReplayAudioPlan | null = null;
  let refused = false;
  /** The run whose end is reported (DONE), until the next run is asked for. */
  let finished: number | null = null;
  /** The boundary pause before run `runIndex`, while it is held (its remaining length while paused). */
  let boundary: { readonly runIndex: number; readonly of: PresentationBoundary; leftMs: number; startedAt: number; handle: unknown } | null = null;
  /**
   * A place inside a moment chosen while nothing ran there (B2S): the next start of that moment begins there. `beyond`
   * (CP2-A.1, a timeline seek): the place may lie after the window, up to the run's file end.
   */
  let pendingOffset: { readonly ordinal: number; readonly offsetMs: number; readonly beyond?: boolean } | null = null;
  /** The spans already announced at this file place, so each is said once as it starts. */
  let announced = new Set<PresentationSpan>();
  /** CP2-A.1 correction (F-1): the moment from which the next audio is made ready while the player paces text; null: none. */
  let warmFrom: number | null = null;
  const listeners = new Set<() => void>();

  const engine = options.engine(onRunEnd);
  const unsubscribeEngine = engine.subscribe(() => {
    derive();
    warmUp();
  });

  function changed(next: ReplayMomentClockState | null): void {
    revision += 1;
    if (next !== null && (next.phase !== state.phase || next.ordinal !== state.ordinal || next.through !== state.through)) state = Object.freeze(next);
    for (const listener of Array.from(listeners)) listener();
  }

  function ensurePlan(): ReplayAudioPlan | null {
    const shapes = engine.getState().runs;
    if (plan !== null || refused || shapes === null) return plan;
    const read = planFor(moments, shapes, engine.getState().boundaries);
    if (read === null) {
      refused = true;
      engine.leave();
      return null;
    }
    plan = read;
    return plan;
  }

  /** The engine's state, read as the clock's (never while a boundary pause or a reported end is held). */
  function derive(): void {
    if (retired) return;
    const e = engine.getState();
    ensurePlan();
    if (refused) return changed({ phase: 'FAILED', ordinal: state.ordinal, through: null });
    if (e.phase === 'ENDED') return changed({ phase: 'ENDED', ordinal: state.ordinal, through: null });
    if (e.phase === 'FAILED') return changed({ phase: 'FAILED', ordinal: state.ordinal, through: null });
    if (boundary !== null) return changed(null);
    if (finished !== null) return changed({ phase: 'DONE', ordinal: state.ordinal, through: plan?.throughOf[finished] ?? state.ordinal });
    if (e.phase === 'IDLE') return changed({ phase: 'IDLE', ordinal: state.ordinal, through: null });
    if (e.phase === 'PREPARING') return changed({ phase: 'PREPARING', ordinal: state.ordinal, through: null });
    if (e.phase === 'PAUSED') return changed({ phase: 'HELD', ordinal: state.ordinal, through: null });
    if (e.phase === 'PLAYING' && plan !== null) {
      const run = plan.runs[e.runIndex];
      const ordinal = run === undefined ? null : momentAt(run, e.positionMs);
      if (run !== undefined) announce(run, e.positionMs);
      return changed({ phase: 'RUNNING', ordinal: ordinal ?? state.ordinal, through: null });
    }
    changed(null);
  }

  /**
   * F-1: ahead of the next audio moment (from `warmFrom`), with nothing of this set sounding: the set is asked for (no
   * phase, nothing said), then that moment's run is made ready, paused, at the place its start will play from — the start
   * of its run's file, as `run(…, 'ADVANCE')` starts it. Asked again on every change until it is ready; bounded: one set,
   * one paused player.
   */
  function warmUp(): void {
    if (warmFrom === null || retired || refused || boundary !== null || !options.allowed()) return;
    const e = engine.getState();
    if (e.phase !== 'IDLE' && e.phase !== 'PAUSED' && e.phase !== 'BETWEEN') return;
    const known = ensurePlan();
    if (refused) return;
    if (known === null) {
      engine.preload?.();
      return;
    }
    const from = warmFrom;
    const ahead = moments.map((moment) => moment.ordinal).filter((ordinal) => ordinal >= from && audio.has(ordinal)).sort((a, b) => a - b)[0];
    const located = ahead === undefined ? undefined : known.windowOf.get(ahead);
    if (located === undefined) return;
    engine.prepareAt?.(located.runIndex, 0);
  }

  function announce(run: PresentationRun, positionMs: number): void {
    const say = options.onAnnounce;
    if (say === undefined) return;
    for (const kind of ['MIX', 'GAP', 'HELD'] as const) {
      const span = spanAt(run, kind, positionMs);
      if (span === null || announced.has(span)) continue;
      announced.add(span);
      if (span.kind === 'MIX') say({ kind: 'MIX' });
      else if (span.kind === 'GAP' && span.gapKind !== 'NOT_SPEAKING') say({ kind: 'GAP', gapKind: span.gapKind, ms: span.toMs - span.fromMs });
      else if (span.kind === 'HELD' && span.shortened) say({ kind: 'HELD', elapsedMs: span.elapsedMs });
    }
  }

  function onRunEnd(runIndex: number): void {
    if (retired) return;
    finished = runIndex;
    derive();
  }

  function cancelBoundary(): void {
    if (boundary === null) return;
    clearTimer(boundary.handle);
    boundary = null;
  }

  function holdBoundary(runIndex: number, of: PresentationBoundary, leftMs: number): void {
    cancelBoundary();
    const entry = { runIndex, of, leftMs, startedAt: now(), handle: null as unknown };
    entry.handle = setTimer(() => {
      if (boundary !== entry || retired) return;
      boundary = null;
      announced = new Set();
      if (!engine.play(runIndex, 0)) changed({ phase: 'HELD', ordinal: state.ordinal, through: null });
      else derive();
    }, leftMs);
    boundary = entry;
  }

  /** Where a moment starts in the file: its window's start, or a place inside it chosen while it was not running. */
  function startOf(ordinal: number, located: { runIndex: number; window: Window }, using: ReplayAudioPlan | null = plan): { runIndex: number; positionMs: number } {
    const pending = pendingOffset !== null && pendingOffset.ordinal === ordinal ? pendingOffset : null;
    pendingOffset = null;
    return placeIn(located, pending, using);
  }

  function placeIn(located: { runIndex: number; window: Window }, pending: typeof pendingOffset, using: ReplayAudioPlan | null): { runIndex: number; positionMs: number } {
    const { window } = located;
    const limit = pending?.beyond === true ? (using?.runs[located.runIndex]?.durationMs ?? window.toMs) : window.toMs;
    return { runIndex: located.runIndex, positionMs: Math.min(limit - 1, window.fromMs + Math.max(0, pending?.offsetMs ?? 0)) };
  }

  const clock: ReplayAudioClock = {
    versionId: options.version.versionId,
    moments,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    owns: (ordinal) => audio.has(ordinal),
    run(ordinal, entry) {
      if (retired || !audio.has(ordinal) || state.phase === 'ENDED' || refused) return false;
      if (!options.allowed()) return false;
      cancelBoundary();
      finished = null;
      announced = new Set();
      warmFrom = null;
      const known = ensurePlan();
      if (refused) {
        derive();
        return false;
      }
      if (known === null) {
        // Nothing held yet: the set is asked for, and the map places the start when it arrives.
        const asked = ordinal;
        const ok = engine.play(0, 0, (shapes) => {
          const read = planFor(moments, shapes, engine.getState().boundaries);
          const located = read?.windowOf.get(asked);
          return read === null || located === undefined ? null : startOf(asked, located, read);
        });
        if (!ok) return false;
        changed({ phase: 'PREPARING', ordinal: null, through: null });
        return true;
      }
      const located = known.windowOf.get(ordinal);
      if (located === undefined) return false;
      // The run's opening moment in the Replay's order (REPLAY-RECOVERY-01; previous test: the file's first window).
      const first = located.window.momentOrdinal === openingMoment(known.runs[located.runIndex]);
      if (entry === 'ADVANCE' && located.runIndex > 0 && first) {
        // The pause before the next run, timed here; the next run's player is made paused at its start.
        const of = known.boundaries[located.runIndex - 1]!;
        engine.prepare(located.runIndex);
        holdBoundary(located.runIndex, of, boundaryPauseMs(of));
        options.onAnnounce?.({ kind: 'BOUNDARY', boundary: of });
        changed({ phase: 'RUNNING', ordinal: null, through: null });
        return true;
      }
      const at = entry === 'ADVANCE' && first ? { runIndex: located.runIndex, positionMs: 0 } : startOf(ordinal, located);
      if (!engine.play(at.runIndex, at.positionMs)) return false;
      changed({ phase: engine.getState().phase === 'PLAYING' ? 'RUNNING' : 'PREPARING', ordinal: ordinal === state.ordinal ? ordinal : null, through: null });
      derive();
      return true;
    },
    hold() {
      if (retired) return;
      if (boundary !== null) {
        clearTimer(boundary.handle);
        boundary.leftMs = Math.max(0, boundary.leftMs - (now() - boundary.startedAt));
        const kept = boundary;
        boundary = null;
        engine.pause();
        boundary = { ...kept, handle: null };
        changed({ phase: 'HELD', ordinal: state.ordinal, through: null });
        return;
      }
      engine.pause();
      derive();
    },
    resume() {
      if (retired || state.phase === 'ENDED' || refused || !options.allowed()) return false;
      if (boundary !== null && boundary.handle === null) {
        const kept = boundary;
        boundary = null;
        holdBoundary(kept.runIndex, kept.of, kept.leftMs);
        changed({ phase: 'RUNNING', ordinal: null, through: null });
        return true;
      }
      const e = engine.getState();
      if (!engine.play(e.runIndex, e.positionMs)) return false;
      derive();
      return true;
    },
    release() {
      if (retired) return;
      cancelBoundary();
      finished = null;
      pendingOffset = null;
      warmFrom = null;
      engine.leave();
      changed({ phase: 'IDLE', ordinal: null, through: null });
    },
    retire() {
      if (retired) return;
      cancelBoundary();
      retired = true;
      unsubscribeEngine();
      engine.leave();
      engine.retire();
      listeners.clear();
      options.onRetired?.();
    },
    detail() {
      const e = engine.getState();
      return {
        engine: e, plan, refused, between: boundary === null ? null : boundary.of, runIndex: e.runIndex, positionMs: e.positionMs,
        timelinePlan: refused ? null : plan ?? preview,
        pending: pendingOffset === null ? null : { ordinal: pendingOffset.ordinal, offsetMs: pendingOffset.offsetMs },
      };
    },
    place() {
      if (retired || refused || plan === null) return null;
      if (boundary !== null) {
        const total = boundaryPauseMs(boundary.of);
        const left = boundary.handle === null ? boundary.leftMs : Math.max(0, boundary.leftMs - (now() - boundary.startedAt));
        return { kind: 'BOUNDARY', runIndex: boundary.runIndex, elapsedMs: Math.min(total, Math.max(0, total - left)) };
      }
      const e = engine.getState();
      if (e.phase === 'IDLE' || e.phase === 'ENDED' || e.phase === 'FAILED') return null;
      // CP2-A.1 (R-3): preparing a start whose place was chosen before it (a step before the first Play): that place,
      // not the file's start, so neither the line nor the stage goes back to the recording's start while it prepares.
      const chosen = e.phase === 'PREPARING' && pendingOffset !== null ? plan.windowOf.get(pendingOffset.ordinal) : undefined;
      if (chosen !== undefined) return { kind: 'RUN', ...placeIn(chosen, pendingOffset, plan) };
      return { kind: 'RUN', runIndex: e.runIndex, positionMs: engine.positionNow?.() ?? e.positionMs };
    },
    revision: () => revision,
    seekWithin(ordinal, offsetMs) {
      if (retired || !audio.has(ordinal)) return;
      const located = plan?.windowOf.get(ordinal);
      const e = engine.getState();
      const presented = state.ordinal === null ? undefined : plan?.windowOf.get(state.ordinal)?.window;
      if (located === undefined || presented !== located.window || (e.phase !== 'PLAYING' && e.phase !== 'PAUSED' && e.phase !== 'PREPARING') || e.runIndex !== located.runIndex) {
        // Not running here: the next start of this moment begins at that place inside its window.
        pendingOffset = { ordinal, offsetMs };
        changed(null);
        return;
      }
      const { window } = located;
      engine.seek(located.runIndex, Math.min(window.toMs - 1, window.fromMs + Math.max(0, offsetMs)));
      derive();
    },
    warm(ordinal) {
      if (retired || refused || state.phase === 'ENDED') return;
      warmFrom = ordinal;
      warmUp();
    },
    prime(map) {
      if (retired || refused || plan !== null || preview !== null) return;
      const read = planFor(moments, map.runs, map.boundaries);
      if (read === null) return;
      preview = read;
      changed(null);
    },
    seekTo(ordinal, offsetMs) {
      if (retired || refused || !audio.has(ordinal) || state.phase === 'ENDED') return;
      // The place is this one: the text the step left no longer makes its next recording ready (F-1), which would
      // otherwise move the held engine to that recording's start (HONOR re-acceptance 2026-11-28).
      warmFrom = null;
      const located = plan?.windowOf.get(ordinal);
      const e = engine.getState();
      const placed = e.phase === 'PLAYING' || e.phase === 'PAUSED' || e.phase === 'PREPARING' || e.phase === 'BETWEEN';
      if (plan === null || located === undefined || !placed) {
        // Nothing to place yet: the next start of this moment begins there.
        pendingOffset = { ordinal, offsetMs, beyond: true };
        changed(null);
        return;
      }
      const run = plan.runs[located.runIndex]!;
      const positionMs = Math.min(run.durationMs - 1, located.window.fromMs + Math.max(0, offsetMs));
      // A pause before a run, a reported end or an earlier chosen place no longer applies: the place is this one.
      cancelBoundary();
      finished = null;
      pendingOffset = null;
      announced = new Set();
      engine.seek(located.runIndex, positionMs);
      // The moment presented at that place (the latest-started window at or before it, D-05.5), held or playing alike.
      const presented = momentAt(run, positionMs) ?? located.window.momentOrdinal;
      state = Object.freeze({ phase: state.phase, ordinal: presented, through: null });
      derive();
    },
  };
  return clock;
}
