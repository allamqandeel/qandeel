/**
 * S7-04 — the Personal Replay player for ONE runtime generation: which Replay is open, which version is shown, the
 * current moment (its ordinal), and whether it is playing.
 *
 * It owns presentation state and nothing that is truth elsewhere:
 *
 *   - the historical truth and the moment order are the Replay's: a version, its moments and each moment's analysis
 *     come only from the S7-03 composite controller over the three S7-01 reads, and the moments are navigated by their
 *     own `ordinal`. Nothing is re-derived, re-analysed or re-ordered here;
 *   - the graphics are Living Analysis's: this owner draws nothing and holds no camera, map or motion state;
 *   - the live conversation is the conversation's: nothing here reads or writes it, its composer, its store, its
 *     Session state or its Timeline. The overlay's visibility lives HERE, so a new generation's player starts closed.
 *
 * ## REPLAY-RECOVERY-01 (the Product Owner's D-01 / D-05 / D-07, 2026-12-01): opened, then watched
 *
 * A Replay the reader opens (`openOpened`, the S7-02 entry's one open act) is already finalized: the player reads it,
 * shows its version and starts playing as soon as its moments are here - no preview, no save, no second decision.
 *
 * SUPERSEDED here (the Product Owner's architectural clarification, 2026-12-01: one engine, no competing path, no fallback
 * to a mandatory draft): the S7-04 private lifecycle - preview, finalize and reopen pressed in the player, the newest
 * Replay found from the conversation's list, and their command state, refusals and notices - is RETIRED, here and in the
 * database (0209 section 7b). A Replay made before is opened by its id (`openSaved`) and shown exactly as the server
 * keeps it - its current version, played and navigated like any other; nothing here can make, change or finalize one.
 *
 * ## Playback: a declared reading pace, never the original timing
 *
 * Play steps through the version's moments in ordinal order at a presentation pace derived from the length of the
 * moment's text — not audio, not video and not the conversation's original timing. The step is armed only once the
 * current moment is settled (its text is here and its analysis read has answered), and is cancelled whenever it is not.
 * Playing stops at the last moment, on pause, on close, on retirement, and whenever the
 * version stops being viewable (REVOKED, NOT_VIEWABLE, FAILED, NOT_FOUND). No timer and no answer outlives the epoch it
 * belongs to: closing, reopening or retiring bumps it, and anything that lands later is dropped.
 *
 * ## S8B-07 CP1-B: a clock source, for the versions it times (Sheet B, B2A)
 *
 * Given a `momentClock` source, a version the source takes (a V2 version) has its own clock: a moment the clock owns is
 * presented by the clock, and the moment shown follows the clock's report; every other moment keeps the declared reading
 * pace, unchanged (B2X). Pause holds the clock and the reading timer together; a Spine commit or a step runs the target
 * from its start; closing, another version or retirement lets the clock go. A clock that has ENDED is never
 * replaced by the reading pace: nothing plays. Without a source, or for every V1 version, nothing here changes.
 *
 * ## S8B-07 CP2-A.1: one continuous presentation (R-2, R-3)
 *
 * `seekTo` is the unified timeline's seek: a moment and an offset inside it. A moment the clock owns is placed by the clock
 * (playing, it continues from there; paused, it is placed there and stays paused); a paced moment's reading pace runs from
 * that offset. The reading pace keeps its elapsed part: pausing inside a paced moment and playing again continues it, and
 * `pacedElapsed` reports it for the timeline and the stage, so neither times the moment again on its own.
 *
 * ## R3 WP6: started at a place
 *
 * A Replay opened from a topic, or from words a Reading rests on, carries the Session Position it starts from (`startAt`):
 * it opens at the first moment that stands at or after that position, and plays from there. The version is the whole
 * conversation, unchanged; only the moment shown first differs.
 */
import type { HistoricalSemanticDepth } from '@andeel/runtime';

import { createReplayCompositeController, type ReplayCompositeController, type ReplayHistoryReader } from '../replay-composite';
import type { ReplayOpenHandoff } from '../replay-entry';
import type { ReplayCurrentVersionView, ReplayLifecycleView, ReplayReadResult } from '../runtime-entry';
import type { ReplayMomentClock, ReplayMomentClockSource } from './moment-clock';

/** The read this owner needs (the S7-02 `ReplayApiClient` satisfies it). */
export interface ReplayPlayerReads {
  replay(replayId: string): Promise<ReplayReadResult>;
}

/** A presentation timer. Injectable so a test steps it; production uses the platform's. */
export interface ReplayPlayerScheduler {
  set(run: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export type ReplayPlayerOrigin = 'CONVERSATION' | 'ANALYSIS';

/**
 * READ_FAILED — the Replay could not be read: Try again reads it again;
 * NOT_FOUND   — not this reader's, or no longer there; nothing of it is shown.
 */
export type ReplayPlayerProblem = 'READ_FAILED' | 'NOT_FOUND';

export interface ReplayPlayerView {
  readonly origin: ReplayPlayerOrigin;
  /** The Replay opened; `null` only in the closed placeholder the surfaces are handed. */
  readonly replayId: string | null;
  readonly reading: boolean;
  /** The Replay's lifecycle as the server keeps it (a Replay made before 0209 may be any of the three). */
  readonly lifecycle: ReplayLifecycleView | null;
  /** The version shown: the Replay's current version. */
  readonly version: ReplayCurrentVersionView | null;
  readonly composite: ReplayCompositeController | null;
  /** The current moment, by its ordinal in the version (1 .. momentCount). */
  readonly ordinal: number;
  readonly playing: boolean;
  readonly problem: ReplayPlayerProblem | null;
}

export interface ReplayPlayerState {
  readonly open: ReplayPlayerView | null;
}

/** What the transport may offer for the moment shown, derived from the composite's own state. */
export interface ReplayPlayerTransportView {
  /** The moments may be navigated: the version is READY and VIEWABLE. */
  readonly available: boolean;
  readonly count: number;
  readonly index: number;
  readonly atFirst: boolean;
  readonly atLast: boolean;
}

export interface ReplayPlayerController {
  getState(): ReplayPlayerState;
  subscribe(listener: () => void): () => void;
  /** REPLAY-RECOVERY-01: the Replay the reader just opened, by the entry's one act: shown and played at once. */
  openOpened(handoff: ReplayOpenHandoff): void;
  /** A Replay of this conversation made before, by its id: shown as the server keeps it (never previewed or changed). */
  openSaved(handoff: ReplayHandoffIdentity): void;
  close(): void;
  /** Read again what could not be read. */
  retry(): void;
  play(): void;
  pause(): void;
  previous(): void;
  next(): void;
  /**
   * S8B-07 CP2-A.1 (R-3): the unified timeline's seek — one moment OF THIS VERSION and an offset inside its presentation
   * (its audio span and the recorded space after it, or its reading pace). Anything else is refused and changes nothing.
   */
  seekTo(ordinal: number, offsetMs: number): void;
  /** CP2-A.1: the reading pace's elapsed part of the paced moment shown, or null when the moment shown is not paced here. */
  pacedElapsed(): { readonly ordinal: number; readonly elapsedMs: number } | null;
  /**
   * The Replay Temporal Spine's commit: go to one moment OF THIS VERSION, by its ordinal. Anything else is refused and
   * changes nothing. Like a step, it only moves the ordinal; the composite commits that moment's TC through T-06.
   */
  seek(ordinal: number): void;
  transport(): ReplayPlayerTransportView;
  retire(): void;
}

/** What any opening names a Replay by. */
export interface ReplayHandoffIdentity {
  readonly sessionId: string;
  readonly replayId: string;
}

export interface ReplayPlayerControllerOptions {
  readonly sessionId: string;
  readonly reads: ReplayPlayerReads;
  readonly history: ReplayHistoryReader;
  readonly isCurrent: () => boolean;
  readonly scheduler?: ReplayPlayerScheduler;
  /** CP2-A.1: the time the reading pace's elapsed part is read on. Injectable so a test steps it; production uses Date.now. */
  readonly now?: () => number;
  /** S8B-07 CP1-B: the clock of the versions it times. Absent: every version is paced as in S7-04. */
  readonly momentClock?: ReplayMomentClockSource;
}

const DEPTHS: readonly HistoricalSemanticDepth[] = ['WORLD', 'THREAD', 'SESSION', 'ANALYTICAL_OBJECT', 'SOURCE_PROVENANCE'];

/**
 * The declared presentation pace: long enough to read the moment's text, never its original timing. A base, plus a
 * share per character, within fixed bounds.
 */
export const REPLAY_READING_PACE = Object.freeze({ baseMs: 2500, perCharacterMs: 45, minMs: 3500, maxMs: 12000 });

export function readingPaceMs(text: string): number {
  const { baseMs, perCharacterMs, minMs, maxMs } = REPLAY_READING_PACE;
  return Math.min(maxMs, Math.max(minMs, baseMs + Array.from(text).length * perCharacterMs));
}

/**
 * A moment's presentation length at the reading pace: what the player times a paced moment with, and the ONE length the
 * presentation clock lays a TEXT moment out with (S8B-07 CP2-A.1: the stage and the timeline use this same function).
 */
export function replayMomentPaceMs(moment: { readonly text: string | null }): number {
  return readingPaceMs(moment.text ?? '');
}

const platformScheduler: ReplayPlayerScheduler = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export function createReplayPlayerController(options: ReplayPlayerControllerOptions): ReplayPlayerController {
  const { sessionId, reads, history, isCurrent } = options;
  const scheduler = options.scheduler ?? platformScheduler;
  const now = options.now ?? (() => Date.now());

  let state: ReplayPlayerState = Object.freeze({ open: null });
  const listeners = new Set<() => void>();
  let retired = false;
  /** Bumped on every open, close and retirement: an answer or a timer from an earlier epoch is dropped. */
  let epoch = 0;
  let timer: { readonly handle: unknown; readonly ordinal: number } | null = null;
  let unsubscribeComposite: (() => void) | null = null;
  /** The last read that failed, so Try again repeats exactly it. */
  let failedRead: (() => void) | null = null;
  /** The version's clock, once its composite is READY and VIEWABLE and the source takes it. */
  let clock: { readonly versionId: string; readonly instance: ReplayMomentClock; readonly unsubscribe: () => void } | null = null;
  /** The moment last handed to the clock, and the one it was asked to present next (its pause before it may still run). */
  let asked: number | null = null;
  let awaiting: number | null = null;
  let lastClockState: unknown = null;
  /**
   * CP2-A.1: the reading pace's elapsed part of one paced moment — `offsetMs` held, plus the time since `since` while its
   * timer runs. It belongs to the moment shown, and goes when another moment is shown.
   */
  let paced: { readonly ordinal: number; readonly offsetMs: number; readonly since: number | null } | null = null;
  /** CP2-A.1 (R-3): the moment a step on the timeline placed the reader in; it goes when another moment is shown. */
  let placedIn: number | null = null;
  /** REPLAY-RECOVERY-01: the epoch whose opening plays as soon as its moments may be navigated (once). */
  let autoplay: number | null = null;
  /** R3 WP6: where the Replay just opened starts, as a Session Position; used once, with `autoplay`. */
  let startAt: number | null = null;

  const live = () => !retired && isCurrent();
  const view = () => state.open;

  function publish(open: ReplayPlayerView | null): void {
    if (paced !== null && (open === null || open.ordinal !== paced.ordinal)) paced = null;
    if (placedIn !== null && (open === null || open.ordinal !== placedIn)) placedIn = null;
    state = Object.freeze({ open: open === null ? null : Object.freeze(open) });
    for (const listener of Array.from(listeners)) listener();
    rearm();
  }
  function patch(next: Partial<ReplayPlayerView>): void {
    const current = view();
    if (current !== null) publish({ ...current, ...next });
  }

  // ------------------------------------------------------------------------------------------- the version
  function attach(composite: ReplayCompositeController | null): void {
    detachClock();
    unsubscribeComposite?.();
    unsubscribeComposite = composite === null ? null : composite.subscribe(onComposite);
    composite?.open();
  }
  function showVersion(version: ReplayCurrentVersionView, replayId: string): Partial<ReplayPlayerView> {
    const composite = createReplayCompositeController(history, replayId, version.versionId);
    attach(composite);
    return { version, composite, ordinal: 1, playing: false };
  }
  function dropVersion(): Partial<ReplayPlayerView> {
    attach(null);
    return { version: null, composite: null, ordinal: 1, playing: false };
  }

  /** The moments of the version shown, when they may be navigated (READY and VIEWABLE), in ordinal order. */
  function ordinals(): readonly number[] | null {
    const composite = view()?.composite ?? null;
    if (composite === null) return null;
    const read = composite.state();
    if (read.status !== 'READY' || read.version.viewing.state !== 'VIEWABLE') return null;
    return read.moments.map((moment) => moment.ordinal).sort((a, b) => a - b);
  }

  function onComposite(): void {
    if (!live()) return;
    const current = view();
    if (current === null) return;
    // Viewing withdrawn, or never granted: nothing plays, and the clock is let go.
    if (ordinals() === null) detachClock();
    // Opened by the reader: it plays once its moments are here (REPLAY-RECOVERY-01, watch directly).
    if (autoplay === epoch && ordinals() !== null && !current.playing) {
      autoplay = null;
      patch({ playing: true, ordinal: startOrdinal() ?? current.ordinal });
      return;
    }
    if (current.playing && ordinals() === null) {
      patch({ playing: false });
      return;
    }
    rearm();
  }

  /** The moment the opening asked to start from: the first at or after its position; past them all, the last. */
  function startOrdinal(): number | null {
    const at = startAt;
    startAt = null;
    const read = view()?.composite?.state();
    if (at === null || read === undefined || read.status !== 'READY') return null;
    const placed = read.moments.filter((moment) => moment.tc !== null).sort((a, b) => a.ordinal - b.ordinal);
    return (placed.find((moment) => moment.tc! >= at) ?? placed[placed.length - 1])?.ordinal ?? null;
  }

  // ---------------------------------------------------------------------------------------------- playback
  /** The current moment is here and its analysis read has answered: the reader can see what is shown. */
  function settledText(): string | null {
    const current = view();
    const composite = current?.composite ?? null;
    if (current === null || composite === null) return null;
    const read = composite.state();
    if (read.status !== 'READY' || read.version.viewing.state !== 'VIEWABLE') return null;
    const moment = read.moments.find((candidate) => candidate.ordinal === current.ordinal);
    if (moment === undefined || moment.text === null) return null;
    const answers = DEPTHS.map((depth) => composite.analysis(current.ordinal, depth));
    if (answers.every((answer) => answer === null) || answers.some((answer) => answer?.status === 'LOADING')) return null;
    return moment.text;
  }

  function disarm(): void {
    if (timer === null) return;
    scheduler.clear(timer.handle);
    // The reading pace stops where it is: its elapsed part is kept for the moment it belongs to.
    if (paced !== null && paced.ordinal === timer.ordinal && paced.since !== null) {
      paced = { ordinal: paced.ordinal, offsetMs: paced.offsetMs + Math.max(0, now() - paced.since), since: null };
    }
    timer = null;
  }

  // ------------------------------------------------------------------------------------------- the clock
  function detachClock(): void {
    if (clock === null) return;
    const gone = clock;
    clock = null;
    asked = null;
    awaiting = null;
    lastClockState = null;
    gone.unsubscribe();
    gone.instance.retire();
  }

  /** The clock of the version shown, made once it may be read (READY and VIEWABLE), when the source takes it. */
  function ensureClock(): ReplayMomentClock | null {
    const source = options.momentClock;
    const composite = view()?.composite ?? null;
    if (source === undefined || composite === null || !live()) return clock?.instance ?? null;
    const read = composite.state();
    if (read.status !== 'READY' || read.version.viewing.state !== 'VIEWABLE') return null;
    if (clock !== null && clock.versionId === read.version.versionId) return clock.instance;
    detachClock();
    const instance = source(read.version, read.moments);
    if (instance === null) return null;
    clock = { versionId: read.version.versionId, instance, unsubscribe: instance.subscribe(onClock) };
    return instance;
  }

  /** Paused part-way through this moment: the clock holds a place in it, or its reading pace has a part left. */
  function heldInside(ordinal: number): boolean {
    const instance = clock?.instance ?? null;
    if (instance !== null && instance.owns(ordinal)) {
      const now = instance.getState();
      return now.phase === 'HELD' && (now.ordinal ?? asked) === ordinal;
    }
    const text = settledText();
    return paced !== null && paced.ordinal === ordinal && paced.offsetMs > 0 && text !== null && paced.offsetMs < readingPaceMs(text);
  }

  function clockEnded(): boolean {
    return clock?.instance.getState().phase === 'ENDED';
  }

  function holdClock(): void {
    const instance = clock?.instance ?? null;
    if (instance === null) return;
    const { phase } = instance.getState();
    if (phase === 'RUNNING' || phase === 'PREPARING' || phase === 'DONE') instance.hold();
  }

  function stopPlaying(): void {
    if (view()?.playing) patch({ playing: false });
  }

  /** The clock's report: the moment it presents, the end of what it was asked to run, or that it stopped. */
  function onClock(): void {
    const current = view();
    const instance = clock?.instance ?? null;
    if (!live() || current === null || instance === null) return;
    const now = instance.getState();
    if (now === lastClockState) return;
    lastClockState = now;
    if (now.phase === 'RUNNING' && now.ordinal !== null) {
      awaiting = null;
      if (current.playing && now.ordinal !== current.ordinal) {
        asked = now.ordinal;
        patch({ ordinal: now.ordinal });
      }
      return;
    }
    if (now.phase === 'DONE') {
      if (!current.playing) return;
      const order = ordinals();
      const at = order === null ? -1 : order.indexOf(now.through ?? current.ordinal);
      const target = order === null || at < 0 ? undefined : order[at + 1];
      // Stop at the end: the last moment stays on screen.
      if (target === undefined) {
        stopPlaying();
        return;
      }
      advanceTo(target);
      return;
    }
    if (now.phase === 'ENDED' || now.phase === 'FAILED') {
      awaiting = null;
      stopPlaying();
      return;
    }
    // Held by something that outranks it (a live call, another playback): the player stops with it.
    if (now.phase === 'HELD' && current.playing && (awaiting !== null || instance.owns(current.ordinal))) stopPlaying();
  }

  /** The next moment in order while playing: the clock's, as the next in order (it keeps the pause before it), or paced. */
  function advanceTo(target: number): void {
    const instance = clock?.instance ?? null;
    if (instance === null || !instance.owns(target)) {
      patch({ ordinal: target });
      return;
    }
    awaiting = target;
    asked = target;
    if (!instance.run(target, 'ADVANCE')) {
      awaiting = null;
      stopPlaying();
    }
  }

  function rearm(): void {
    const current = view();
    const instance = ensureClock();
    if (!live() || current === null || !current.playing) {
      disarm();
      holdClock();
      return;
    }
    if (instance !== null && awaiting !== null) {
      disarm();
      if (instance.getState().phase === 'HELD' && !instance.resume()) stopPlaying();
      return;
    }
    if (instance !== null && instance.owns(current.ordinal)) {
      disarm();
      const now = instance.getState();
      if ((now.phase === 'RUNNING' || now.phase === 'PREPARING') && (now.ordinal ?? asked) === current.ordinal) return;
      const resume = now.phase === 'HELD' && (now.ordinal ?? asked) === current.ordinal;
      asked = current.ordinal;
      if (!(resume ? instance.resume() : instance.run(current.ordinal, 'START'))) stopPlaying();
      return;
    }
    // A paced moment (B2X): the clock stops presenting, and the reading pace times it. CP2-A.1 correction (F-1): what the
    // clock presents after it is made ready meanwhile.
    holdClock();
    instance?.warm?.(current.ordinal);
    const text = settledText();
    if (text === null) {
      disarm();
      return;
    }
    if (timer !== null && timer.ordinal === current.ordinal) return;
    disarm();
    const armedIn = epoch;
    const armedAt = current.ordinal;
    // The pace runs on from its elapsed part (a pause, or a timeline seek inside the moment), never again from its start.
    const lengthMs = readingPaceMs(text);
    const elapsed = paced !== null && paced.ordinal === armedAt ? Math.min(lengthMs, paced.offsetMs) : 0;
    paced = { ordinal: armedAt, offsetMs: elapsed, since: now() };
    timer = {
      ordinal: armedAt,
      handle: scheduler.set(() => {
        timer = null;
        const now = view();
        if (!live() || armedIn !== epoch || now === null || !now.playing || now.ordinal !== armedAt) return;
        // Read in full: the moment stays at its end until another is shown.
        paced = { ordinal: armedAt, offsetMs: lengthMs, since: null };
        const order = ordinals();
        const at = order === null ? -1 : order.indexOf(armedAt);
        if (order === null || at < 0) {
          patch({ playing: false });
          return;
        }
        // Stop at the end: the last moment stays on screen.
        if (at === order.length - 1) patch({ playing: false });
        else advanceTo(order[at + 1]!);
      }, Math.max(0, lengthMs - elapsed)),
    };
  }

  // ---------------------------------------------------------------------------------------------- reading
  /** Read the Replay, and let the server's answer decide what is shown. */
  function readReplay(replayId: string): void {
    const started = epoch;
    patch({ reading: true });
    void reads.replay(replayId).then((read) => {
      const current = view();
      if (!live() || started !== epoch || current === null || current.replayId !== replayId) return;
      if (read.kind === 'NOT_FOUND') {
        // Not this reader's, or gone: nothing of it stays on screen.
        failedRead = null;
        publish({ ...current, ...dropVersion(), reading: false, lifecycle: null, problem: 'NOT_FOUND' });
        return;
      }
      if (read.kind !== 'FOUND') {
        failedRead = () => readReplay(replayId);
        publish({ ...current, reading: false, problem: current.problem ?? 'READ_FAILED' });
        return;
      }
      failedRead = null;
      const { replay } = read;
      const shown = current.version;
      const version: Partial<ReplayPlayerView> = replay.currentVersion === null ? dropVersion()
        : shown === null || shown.versionId !== replay.currentVersion.versionId ? showVersion(replay.currentVersion, replayId)
          : { version: replay.currentVersion };
      publish({ ...current, reading: false, lifecycle: replay.lifecycle, ...version });
    });
  }

  // ------------------------------------------------------------------------------------------------ opening
  function opening(origin: ReplayPlayerOrigin, replayId: string | null): void {
    epoch += 1;
    startAt = null;
    disarm();
    paced = null;
    attach(null);
    failedRead = null;
    publish({ origin, replayId, reading: false, lifecycle: null, version: null, composite: null, ordinal: 1, playing: false, problem: null });
  }

  function step(delta: 1 | -1): void {
    const current = view();
    const order = ordinals();
    if (!live() || current === null || order === null) return;
    const at = order.indexOf(current.ordinal);
    const target = order[at + delta];
    if (at < 0 || target === undefined) return;
    awaiting = null;
    patch({ ordinal: target });
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    openOpened(handoff) {
      if (!live() || handoff.sessionId.toLowerCase() !== sessionId.toLowerCase()) return;
      const replayId = handoff.replayId.toLowerCase();
      opening(handoff.origin, replayId);
      autoplay = epoch;
      startAt = handoff.startAt ?? null;
      // Read, so what is shown is the server's own record of what was opened: its finalized version.
      readReplay(replayId);
    },
    openSaved(handoff) {
      if (!live() || handoff.sessionId.toLowerCase() !== sessionId.toLowerCase()) return;
      const replayId = handoff.replayId.toLowerCase();
      opening('CONVERSATION', replayId);
      readReplay(replayId);
    },
    close() {
      if (view() === null) return;
      autoplay = null;
      epoch += 1;
      disarm();
      attach(null);
      failedRead = null;
      publish(null);
    },
    retry() {
      const current = view();
      if (!live() || current === null) return;
      if (current.problem === 'READ_FAILED' && failedRead !== null) {
        const again = failedRead;
        failedRead = null;
        patch({ problem: null });
        again();
      }
    },
    play() {
      const current = view();
      const order = ordinals();
      if (!live() || current === null || order === null) return;
      // A clock that has ENDED is never replaced by the reading pace (no fallback): nothing plays.
      if (clockEnded()) return;
      // At the last moment, Play starts again from the first — unless there is a place inside it to go on from (CP2-A.1,
      // R-2 / R-3): a step on the timeline put the reader there, or it was paused part-way through.
      const atLast = order.indexOf(current.ordinal) === order.length - 1;
      const inside = placedIn === current.ordinal || heldInside(current.ordinal);
      placedIn = null;
      patch({ playing: true, ...(atLast && !inside ? { ordinal: order[0] } : {}) });
    },
    pause() {
      autoplay = null;
      if (live() && view()?.playing) patch({ playing: false });
    },
    previous() {
      step(-1);
    },
    next() {
      step(1);
    },
    seekTo(ordinal, offsetMs) {
      const current = view();
      const order = ordinals();
      if (!live() || current === null || order === null || !order.includes(ordinal) || !Number.isFinite(offsetMs)) return;
      const at = Math.max(0, offsetMs);
      const instance = ensureClock();
      awaiting = null;
      disarm();
      if (instance !== null && instance.owns(ordinal)) {
        paced = null;
        // A clock that cannot place inside a moment is sought by moment only, as the Spine does.
        if (instance.seekTo !== undefined) {
          asked = ordinal;
          instance.seekTo(ordinal, at);
        }
        placedIn = current.playing ? null : ordinal;
      } else {
        // A paced moment: its reading pace runs from that offset.
        paced = { ordinal, offsetMs: at, since: null };
        placedIn = current.playing ? null : ordinal;
      }
      // Published even inside the moment shown: what reads the timeline redraws at the new place.
      patch({ ordinal });
    },
    pacedElapsed() {
      const current = view();
      if (current === null || paced === null || paced.ordinal !== current.ordinal) return null;
      return { ordinal: paced.ordinal, elapsedMs: paced.offsetMs + (paced.since === null ? 0 : Math.max(0, now() - paced.since)) };
    },
    seek(ordinal) {
      const current = view();
      const order = ordinals();
      if (!live() || current === null || order === null || !order.includes(ordinal)) return;
      if (ordinal === current.ordinal) return;
      awaiting = null;
      patch({ ordinal });
    },
    transport() {
      const current = view();
      const order = ordinals();
      if (current === null || order === null) return { available: false, count: 0, index: 0, atFirst: true, atLast: true };
      const index = Math.max(0, order.indexOf(current.ordinal));
      return { available: true, count: order.length, index, atFirst: index === 0, atLast: index === order.length - 1 };
    },
    retire() {
      if (retired) return;
      retired = true;
      epoch += 1;
      disarm();
      attach(null);
      state = Object.freeze({ open: null });
      for (const listener of Array.from(listeners)) listener();
      listeners.clear();
    },
  };
}
