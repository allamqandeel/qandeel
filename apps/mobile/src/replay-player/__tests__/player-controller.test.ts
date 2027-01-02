/**
 * S7-04 — the player controller over the REAL-PATH Replay wire, through the production clients and the S7-03 composite
 * controller. Every request a test makes is one the captured journey made; anything else is answered 404 and recorded as
 * uncaptured, and every test ends with none.
 *
 * RE-ANCHORED by REPLAY-RECOVERY-01 (0209 section 7b; the Product Owner's architectural clarification, 2026-12-01: one
 * engine, no competing path, no fallback to a mandatory draft). The player is reached by ONE act - the entry's open, which
 * hands it a finalized version - and it is watched at once. The S7-04 private lifecycle (preview, finalize, reopen, the
 * newest Replay found from the list, their command state and notices) is RETIRED; its earlier tests asserted a path that
 * no longer exists. What it made stays readable: a Replay made before is opened by its id and shown exactly as the
 * server keeps it, and nothing here can make, change or finalize one.
 */
import type { HistoricalSemanticDepth } from '@andeel/runtime';

import { createReplayPlayerController, readingPaceMs, REPLAY_READING_PACE, type ReplayPlayerController, type ReplayPlayerScheduler } from '..';
import {
  PLAYER_IDS, PLAYER_WIRE, openedHandoff, playerClients, playerServer, savedReplay,
  type CapturedReplayRead, type PlayerServer, type PlayerServerOptions,
} from '../__fixtures__/player-wire';

const settle = async () => {
  for (let i = 0; i < 12; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

/** An answer held until the test lets it through. */
function gate() {
  let letThrough: () => void = () => undefined;
  const passed = new Promise<void>((resolve) => {
    letThrough = resolve;
  });
  return { passed, release: () => letThrough() };
}

function manualScheduler() {
  const pending = new Map<number, { readonly run: () => void; readonly ms: number }>();
  let next = 0;
  const scheduler: ReplayPlayerScheduler = {
    set(run, ms) {
      next += 1;
      pending.set(next, { run, ms });
      return next;
    },
    clear(handle) {
      pending.delete(handle as number);
    },
  };
  return {
    scheduler,
    pending,
    /** Runs the one armed step and says how long it was armed for. */
    fire(): number {
      const entries = [...pending];
      expect(entries).toHaveLength(1);
      const [handle, step] = entries[0];
      pending.delete(handle);
      step.run();
      return step.ms;
    },
  };
}

interface Built {
  readonly player: ReplayPlayerController;
  readonly server: PlayerServer;
  readonly clock: ReturnType<typeof manualScheduler>;
  current: boolean;
}

function build(options: PlayerServerOptions = {}): Built {
  const server = playerServer(options);
  const clock = manualScheduler();
  const built: Built = {
    server,
    clock,
    current: true,
    player: undefined as never,
  };
  (built as { player: ReplayPlayerController }).player = createReplayPlayerController({
    sessionId: PLAYER_IDS.session, ...playerClients(server), isCurrent: () => built.current, scheduler: clock.scheduler,
  });
  return built;
}

const open = (player: ReplayPlayerController) => player.getState().open!;
/** What the composite does when it is drawn: read the shown moment's analysis at the camera's depth. */
async function drawn(player: ReplayPlayerController, depth: HistoricalSemanticDepth = 'WORLD') {
  const view = open(player);
  view.composite!.ensureAnalysis(view.ordinal, depth);
  await settle();
}
const texts = (player: ReplayPlayerController) => {
  const read = open(player).composite!.state();
  return read.status === 'READY' ? read.moments.map((moment) => moment.text) : null;
};
const posts = (server: PlayerServer) => server.requests.filter((request) => request.method !== 'GET');

/** The Replay the entry's one open act opened, handed to the player. */
async function opened(options: PlayerServerOptions = {}): Promise<Built> {
  const built = build(options);
  built.player.openOpened(openedHandoff());
  await settle();
  return built;
}

/** A Replay made before, opened by its id; the retired lifecycle's own Replay is read in the captured state named. */
async function saved(replay: 'replay' | 'openHead' | 'source' | 'moved' = 'replay', read: CapturedReplayRead = 'readFinalized', options: PlayerServerOptions = {}): Promise<Built> {
  const built = build(options);
  built.server.readIs(read);
  built.player.openSaved(savedReplay(replay));
  await settle();
  return built;
}

describe('REPLAY-RECOVERY-01 — opened, then watched', () => {
  it('reads the Replay the entry opened, shows its finalized version and plays it at once: no preview, no save, no command', async () => {
    const { player, server } = await opened();
    expect(server.requests[0]).toEqual({ method: 'GET', path: `/replay/${PLAYER_IDS.opened}` });
    const view = open(player);
    expect(view).toMatchObject({ origin: 'CONVERSATION', replayId: PLAYER_IDS.opened, lifecycle: 'FINALIZED', problem: null, playing: true });
    expect(view.version).toEqual({ versionId: PLAYER_IDS.openedVersion, revision: 1, finalized: true });
    const read = view.composite!.state();
    expect(read.status).toBe('READY');
    if (read.status !== 'READY') return;
    // Counts come from the source: exactly the moments the server says it opened, in their order.
    expect(read.moments).toHaveLength(openedHandoff().momentCount);
    expect(read.moments.map((moment) => moment.text)).toEqual((PLAYER_WIRE.scenes.opened.moments as { moments: { text: string }[] }).moments.map((moment) => moment.text));
    expect(posts(server)).toEqual([]);
    expect(server.uncaptured).toEqual([]);
  });

  it('every message is there, the open Live Head included: a moment the analysis has not sealed HOLDS the last sealed one, and is never cut', async () => {
    const { player } = await opened();
    const read = open(player).composite!.state();
    if (read.status !== 'READY') throw new Error('the opened version is read');
    const states = read.moments.map((moment) => moment.analysisState);
    expect(states).toContain('OWN');
    expect(states).toContain('HELD');
    // Nothing is refused for it: the transport walks every moment.
    expect(player.transport()).toMatchObject({ available: true, count: read.moments.length });
  });

  it('from the Analysis: the same act, and the passage returns to the Analysis', async () => {
    const built = build();
    built.player.openOpened(openedHandoff('ANALYSIS'));
    await settle();
    expect(open(built.player)).toMatchObject({ origin: 'ANALYSIS', replayId: PLAYER_IDS.opened, lifecycle: 'FINALIZED', playing: true });
  });

  it('plays from the first moment once it is settled, at its reading pace; pause stops it, and nothing starts it again by itself', async () => {
    const { player, clock } = await opened();
    expect(open(player).ordinal).toBe(1);
    expect(clock.pending.size).toBe(0);
    await drawn(player);
    expect(clock.fire()).toBe(readingPaceMs(texts(player)![0] ?? ''));
    expect(open(player).ordinal).toBe(2);
    player.pause();
    await drawn(player);
    await settle();
    expect(open(player).playing).toBe(false);
    expect(clock.pending.size).toBe(0);
  });

  // R3 WP6: opened from a topic or its evidence.
  it('starts at the first moment at or after the place it was opened from, and plays on; past them all, at the last; the next opening starts at its beginning', async () => {
    const built = build();
    built.player.openOpened(openedHandoff('ANALYSIS'));
    await settle();
    const read = open(built.player).composite!.state();
    if (read.status !== 'READY') throw new Error('ready');
    const third = read.moments[2]!;
    expect(third.tc).not.toBeNull();
    built.player.close();
    built.player.openOpened({ ...openedHandoff('ANALYSIS'), startAt: third.tc! });
    await settle();
    const first = read.moments.find((m) => m.tc !== null && m.tc >= third.tc!)!;
    expect(open(built.player)).toMatchObject({ ordinal: first.ordinal, playing: true });
    await drawn(built.player);
    built.clock.fire();
    expect(open(built.player).ordinal).toBe(first.ordinal + 1);
    built.player.openOpened({ ...openedHandoff('ANALYSIS'), startAt: 999_999 });
    await settle();
    expect(open(built.player).ordinal).toBe(read.moments.filter((m) => m.tc !== null).at(-1)!.ordinal);
    built.player.openOpened(openedHandoff());
    await settle();
    expect(open(built.player).ordinal).toBe(1);
  });

  it('a handoff from another Session is not opened', async () => {
    const built = build();
    built.player.openOpened({ ...openedHandoff(), sessionId: '00000000-0000-4000-8000-000000000000' });
    built.player.openSaved({ ...savedReplay('replay'), sessionId: '00000000-0000-4000-8000-000000000000' });
    await settle();
    expect(built.player.getState().open).toBeNull();
    expect(built.server.requests).toEqual([]);
  });
});

describe('REPLAY-RECOVERY-01 — a Replay made before is shown exactly as the server keeps it (backward compatibility)', () => {
  it('finalized: its private version, viewable and navigable; it does not play by itself', async () => {
    const { player, server } = await saved('replay', 'readFinalized');
    expect(open(player)).toMatchObject({ lifecycle: 'FINALIZED', version: { versionId: PLAYER_IDS.v1, finalized: true }, playing: false, problem: null });
    expect(player.transport()).toMatchObject({ available: true, count: 6 });
    expect(posts(server)).toEqual([]);
    expect(server.uncaptured).toEqual([]);
  });

  it('previewed and never finalized: its version is shown and played as it is - no Finalize is offered, and none is sent', async () => {
    const { player, server } = await saved('replay', 'readPreview');
    expect(open(player)).toMatchObject({ lifecycle: 'PREVIEW_READY', version: { versionId: PLAYER_IDS.v1, finalized: false }, problem: null });
    player.play();
    await drawn(player);
    expect(open(player).playing).toBe(true);
    expect(posts(server)).toEqual([]);
  });

  it('reopened after finalizing: the finalized version is still the one shown; a later version is shown as the current one', async () => {
    const reopened = await saved('replay', 'readAfterReopen');
    expect(open(reopened.player)).toMatchObject({ lifecycle: 'DRAFT', version: { versionId: PLAYER_IDS.v1, finalized: true } });
    expect(reopened.player.transport().available).toBe(true);
    const second = await saved('replay', 'readSecond');
    expect(open(second.player)).toMatchObject({ lifecycle: 'PREVIEW_READY', version: { versionId: PLAYER_IDS.v2, revision: 2, finalized: false } });
    expect(texts(second.player)).toHaveLength(6);
  });

  it('a draft that never had a version: kept and read, nothing to watch, and nothing is made of it', async () => {
    const { player, server } = await saved('replay', 'readDraft');
    expect(open(player)).toMatchObject({ lifecycle: 'DRAFT', version: null, composite: null, problem: null, playing: false });
    expect(player.transport().available).toBe(false);
    player.play();
    player.retry();
    await settle();
    expect(open(player).playing).toBe(false);
    expect(server.requests).toEqual([{ method: 'GET', path: `/replay/${PLAYER_IDS.replay}` }]);
  });

  it('over the open Live Head: shown, never refused as a moment not sealed', async () => {
    const { player, server } = await saved('openHead');
    expect(open(player)).toMatchObject({ lifecycle: 'PREVIEW_READY', problem: null });
    expect(open(player).version).toMatchObject({ versionId: PLAYER_IDS.openHeadVersion, finalized: false });
    const read = open(player).composite!.state();
    expect(read.status === 'READY' && read.moments.map((moment) => moment.analysisState)).toContain('HELD');
    expect(player.transport().available).toBe(true);
    expect(server.uncaptured).toEqual([]);
  });
});

describe('REPLAY-RECOVERY-01 — the retired lifecycle has no way back in', () => {
  it('the player offers no preview, finalize, reopen, newest-Replay opening or notice; its view holds no command', async () => {
    const { player } = await opened();
    for (const retired of ['preview', 'finalize', 'reopen', 'openLatest', 'dismissNotice']) expect(player).not.toHaveProperty(retired);
    const view = open(player) as unknown as Record<string, unknown>;
    for (const retired of ['command', 'notice', 'draftRevision']) expect(view).not.toHaveProperty(retired);
  });
});

describe('S7-04 — moments: manual navigation and the declared pace', () => {
  it('previous and next walk the version in ordinal order, and stop at both ends', async () => {
    const { player, server } = await saved();
    expect(player.transport()).toEqual({ available: true, count: 6, index: 0, atFirst: true, atLast: false });
    player.previous();
    expect(open(player).ordinal).toBe(1);
    for (let i = 0; i < 7; i += 1) player.next();
    expect(open(player).ordinal).toBe(6);
    expect(player.transport()).toMatchObject({ index: 5, atLast: true });
    player.previous();
    expect(open(player).ordinal).toBe(5);
    // Navigation reads nothing: the composite reads one moment's analysis when it draws it, never ahead.
    expect(server.requests.filter((r) => r.path.includes('/analysis'))).toEqual([]);
  });

  it('seek (the timeline\'s commit) goes to a moment of THIS version only; anything else changes nothing', async () => {
    const { player } = await saved();
    player.seek(4);
    expect(open(player).ordinal).toBe(4);
    for (const refused of [0, 7, 2.5, Number.NaN, -1]) {
      player.seek(refused);
      expect(open(player).ordinal).toBe(4);
    }
    player.seek(6);
    expect(player.transport()).toMatchObject({ index: 5, atLast: true });
    player.seek(1);
    expect(player.transport()).toMatchObject({ index: 0, atFirst: true });
  });

  it('play arms one step only once the moment is settled, at its reading pace, and stops at the end', async () => {
    const { player, clock } = await saved();
    player.play();
    expect(open(player).playing).toBe(true);
    // Not settled: the moment's analysis has not answered yet.
    expect(clock.pending.size).toBe(0);
    await drawn(player);
    const first = texts(player)![0]!;
    expect(clock.fire()).toBe(readingPaceMs(first));
    expect(open(player).ordinal).toBe(2);
    for (let ordinal = 2; ordinal <= 5; ordinal += 1) {
      await drawn(player);
      clock.fire();
    }
    expect(open(player)).toMatchObject({ ordinal: 6, playing: true });
    await drawn(player);
    clock.fire();
    // The last moment stays on screen; nothing is armed.
    expect(open(player)).toMatchObject({ ordinal: 6, playing: false });
    expect(clock.pending.size).toBe(0);
    // Play at the last moment starts again from the first.
    player.play();
    expect(open(player)).toMatchObject({ ordinal: 1, playing: true });
  });

  it('the pace is declared and bounded — never the original timing', () => {
    expect(readingPaceMs('')).toBe(REPLAY_READING_PACE.minMs);
    expect(readingPaceMs('x'.repeat(10_000))).toBe(REPLAY_READING_PACE.maxMs);
    // Counted in characters, so an Arabic message is not paced by its UTF-16 length.
    expect(readingPaceMs('أنا')).toBe(readingPaceMs('abc'));
  });

  it('pause and manual navigation cancel the armed step', async () => {
    const { player, clock } = await saved();
    player.play();
    await drawn(player);
    expect(clock.pending.size).toBe(1);
    player.pause();
    expect(clock.pending.size).toBe(0);
    player.play();
    await drawn(player);
    player.next();
    // The next moment is not settled until it is drawn.
    expect(clock.pending.size).toBe(0);
    await drawn(player);
    expect(clock.pending.size).toBe(1);
  });

  it('closing stops everything: no timer, and nothing that lands later is shown', async () => {
    const held = gate();
    let asked = false;
    const { player, clock, server } = await saved('replay', 'readFinalized', {
      intercept: (request) => {
        if (!(request.path.endsWith('/analysis?depth=WORLD') && request.path.includes('/moments/2/'))) return undefined;
        asked = true;
        return held.passed.then(() => ({ status: 200, body: PLAYER_WIRE.scenes.preview.analysis['2'].WORLD }));
      },
    });
    player.play();
    await drawn(player);
    clock.fire();
    open(player).composite!.ensureAnalysis(2, 'WORLD');
    await settle();
    expect(asked).toBe(true);
    player.close();
    expect(player.getState().open).toBeNull();
    expect(clock.pending.size).toBe(0);
    const before = server.requests.length;
    held.release();
    await settle();
    expect(player.getState().open).toBeNull();
    expect(clock.pending.size).toBe(0);
    expect(server.requests.length).toBe(before);
  });
});

describe('S7-04 — a read that fails is said as what it is', () => {
  it('an unreadable Replay read is READ_FAILED; Try again reads exactly it again', async () => {
    let drops = 1;
    const built = build({ intercept: (request) => (request.path === `/replay/${PLAYER_IDS.opened}` && drops-- > 0 ? 'NETWORK' : undefined) });
    built.player.openOpened(openedHandoff());
    await settle();
    expect(open(built.player)).toMatchObject({ problem: 'READ_FAILED', version: null, playing: false });
    built.player.retry();
    await settle();
    expect(built.server.requests.filter((r) => r.path === `/replay/${PLAYER_IDS.opened}`)).toHaveLength(2);
    // Read at last: shown, and - the reader having opened it - played.
    expect(open(built.player)).toMatchObject({ problem: null, lifecycle: 'FINALIZED', version: { versionId: PLAYER_IDS.openedVersion }, playing: true });
    expect(posts(built.server)).toEqual([]);
  });

  it('NOT_FOUND: not this reader\'s, or gone - nothing of it is shown, and there is nothing to try again', async () => {
    const built = build({ intercept: (request) => (request.path === `/replay/${PLAYER_IDS.opened}` ? { status: 200, body: { outcome: 'UNAVAILABLE' } } : undefined) });
    built.player.openOpened(openedHandoff());
    await settle();
    expect(open(built.player)).toMatchObject({ problem: 'NOT_FOUND', version: null, composite: null, lifecycle: null, playing: false });
    built.player.retry();
    await settle();
    expect(built.server.requests).toHaveLength(1);
  });
});

describe('S7-04 — revocation, identity and generation', () => {
  it('a viewing permission withdrawn while playing stops the player and shows nothing of the earlier reads', async () => {
    const built = await saved('source');
    built.player.play();
    await drawn(built.player);
    built.clock.fire();
    // The message changes before the next moment's analysis is read: that read answers NOT_VIEWABLE.
    built.server.withdrawSource();
    await drawn(built.player);
    expect(open(built.player).composite!.state().status).toBe('REVOKED');
    expect(open(built.player).playing).toBe(false);
    expect(built.clock.pending.size).toBe(0);
    expect(built.player.transport().available).toBe(false);
  });

  it('an identity or Session change mid-request drops every late answer, and retirement leaves nothing', async () => {
    const held = gate();
    const built = build({
      intercept: (request) => (request.path === `/replay/${PLAYER_IDS.opened}` ? held.passed.then(() => ({ status: 200, body: PLAYER_WIRE.steps.readOpened.body })) : undefined),
    });
    built.player.openOpened(openedHandoff());
    await settle();
    const listener = jest.fn();
    built.player.subscribe(listener);
    built.current = false;
    held.release();
    await settle();
    expect(open(built.player)).toMatchObject({ version: null, composite: null, reading: true, playing: false });
    expect(listener).not.toHaveBeenCalled();
    built.player.retire();
    expect(built.player.getState().open).toBeNull();
    built.player.openOpened(openedHandoff());
    built.player.openSaved(savedReplay('replay'));
    expect(built.player.getState().open).toBeNull();
    expect(built.clock.pending.size).toBe(0);
  });
});
