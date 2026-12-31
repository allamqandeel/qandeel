/**
 * S7-04 — the Replay player as the production runtime composes it, over the REAL-PATH captured Replay wire
 * (`replay-player/__fixtures__/replay-player-wire.json`, served route by route with the composition's own random command
 * ids — the id discipline itself is proven exactly in the controller proofs).
 *
 * RE-ANCHORED by REPLAY-RECOVERY-01 (0209; the Product Owner's D-01 / D-05 / D-07 and the architectural clarification of
 * 2026-12-01: one engine, one path, no fallback to a mandatory draft). The journey is Replay → the whole conversation →
 * watch → return, in ONE act: the open command answers a FINALIZED version and the player plays it. The S7-04 journey
 * these tests used to walk (Select → Saved Draft → Preview → Finalize → Reopen) is retired in the database, the API and
 * the app; what it made is still READ by its id, exactly as the server keeps it (backward compatibility, below).
 *
 * The conversation on screen is a fixture conversation (its messages are fixture words); the Replay that is played is
 * the captured one. The gate is OPEN here only because the captured capability answer is served — a controlled
 * fixture, exactly like S7-02's; the shipped gate stays closed (its own test).
 */
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { exchange, historyBody } from '../../conversation/__fixtures__/conversation';
import { MAP_SURFACE_TEST_ID } from '../../map';
import { REPLAY_COSMOS_TEST_ID } from '../../replay-cosmos';
import { conversationCopy } from '../../conversation';
import { replayEntryCopy } from '../../replay-entry';
import { replayCompositeCopy } from '../../replay-composite';
import { REPLAY_PLAYER_TEST_ID } from '../../replay-player';
import { PLAYER_IDS, PLAYER_WIRE, playerServer, type PlayerServer } from '../../replay-player/__fixtures__/player-wire';
import { turnEvent } from '../../replay-entry/__fixtures__/replay';
import { RESPONSIVE_MAP_FRAME_TEST_ID, RESPONSIVE_SURFACE_TEST_ID } from '../../responsive';
import { TEST_CONFIG } from '../../runtime-entry/__fixtures__/runtime-entry';
import { RuntimePhaseSurface } from '../composition/ProductRoot';
import { harness, settle, snapshot, worldDisclosure, SESSION_A, SESSION_B, type IntegrationHarness } from '../__fixtures__/integration';
import { deviceProductLanguage } from '../locale/device-locale';

// Each journey drives the whole production composition through many reads and commands; under a full parallel run
// that takes longer than Jest's 5 s default.
jest.setTimeout(30000);

const METRICS: Metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } };
const HIDDEN = { includeHiddenElements: true } as const;
/** The harness speaks the device's language (Arabic or English): every expectation reads the shipped words for it. */
const LANGUAGE = deviceProductLanguage();
/** What the one open act opened: the whole captured conversation, finalized at once (its last moment's analysis HELD). */
const MOMENTS = (PLAYER_WIRE.scenes.opened.moments as { moments: { text: string }[] }).moments;
const MOMENT_TEXTS = MOMENTS.map((moment) => moment.text);
/** The retired S7-04 lifecycle routes: no request of the app ever names one again. */
const RETIRED_ROUTES = ['/replay/drafts', '/revisions', '/preview', '/finalize', '/reopen'] as const;
/** The retired player acts: none is drawn again. */
const RETIRED_ACTS = ['andeel-replay-player-preview', 'andeel-replay-player-finalize', 'andeel-replay-player-reopen', 'andeel-replay-player-draft', 'andeel-replay-save'] as const;

const HISTORY = [exchange('fixture: the first words'), exchange('fixture: the second words'), exchange('fixture: the third words')];
const EVENTS = (sessionId: string) => [
  turnEvent(HISTORY[0].userTurn.id, 1, 2, sessionId), turnEvent(HISTORY[0].reply!.id, 3, 3, sessionId),
  turnEvent(HISTORY[1].userTurn.id, 4, 4, sessionId), turnEvent(HISTORY[1].reply!.id, 5, 6, sessionId),
  turnEvent(HISTORY[2].userTurn.id, 7, 7, sessionId), turnEvent(HISTORY[2].reply!.id, 8, 8, sessionId),
];

async function world(options: { gate?: boolean } = {}): Promise<{ h: IntegrationHarness; server: PlayerServer; view: RenderResult }> {
  const h = await harness({ liveHead: 8 });
  const sessionId = h.ready().bundle.sessionId;
  const server = playerServer({ base: TEST_CONFIG.apiBaseUrl, composition: true });
  h.http.on('/turns', () => ({ status: 200, body: historyBody(HISTORY) }));
  h.http.on('/temporal/events', () => ({ status: 200, body: { sessionId, events: EVENTS(sessionId) } }));
  h.http.on('/replay', async (call) => {
    if (call.url.endsWith('/replay/capability') && options.gate === false) return { status: 200, body: { creationAvailable: false } };
    return served(server, call);
  });
  const view = await render(<SafeAreaProvider initialMetrics={METRICS}><RuntimePhaseSurface runtime={h.runtime} /></SafeAreaProvider>);
  await act(async () => {
    await settle();
  });
  return { h, server, view };
}

async function served(server: PlayerServer, call: { url: string; method: string; body: string | null }): Promise<{ status: number; body: unknown }> {
  const answer = await server.fetch(call.url, { method: call.method, ...(call.body === null ? {} : { body: call.body }) });
  return { status: answer.status, body: await answer.json() };
}

async function press(view: RenderResult, testID: string): Promise<void> {
  await fireEvent.press(view.getByTestId(testID));
  await act(async () => {
    await settle();
  });
}

/** There is no Yoga in the test renderer: lay every Living Analysis surface out in a real room. */
async function layOut(view: RenderResult): Promise<void> {
  for (const surface of view.queryAllByTestId(RESPONSIVE_SURFACE_TEST_ID, HIDDEN)) {
    await act(async () => {
      fireEvent(surface, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
    });
  }
  for (const frame of view.queryAllByTestId(RESPONSIVE_MAP_FRAME_TEST_ID, HIDDEN)) {
    await act(async () => {
      fireEvent(frame, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 420 } } });
    });
  }
  await act(async () => {
    await settle();
  });
}

const text = (view: RenderResult, id: string) => {
  const node = view.getByTestId(id);
  return (Array.isArray(node.props.children) ? node.props.children.join('') : node.props.children) as string;
};

/** Replay → the whole conversation, from the Conversation's entry, exactly as a reader does: one act, nothing saved. */
async function openWhole(view: RenderResult): Promise<void> {
  await press(view, 'andeel-replay-entry');
  await press(view, 'andeel-replay-choose-whole');
  await layOut(view);
}

function noRetiredRequest(h: IntegrationHarness) {
  for (const route of RETIRED_ROUTES) expect(h.http.matching(route)).toHaveLength(0);
}

function systemBack() {
  type Handler = Parameters<typeof BackHandler.addEventListener>[1];
  const handlers: { handler: Handler; removed: boolean }[] = [];
  const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    const entry = { handler, removed: false };
    handlers.push(entry);
    return { remove: () => { entry.removed = true; } };
  });
  return {
    press: async () => {
      await act(async () => {
        const live = handlers.filter((entry) => !entry.removed);
        live[live.length - 1].handler({ type: 'hardwareBackPress', timeStamp: 0 } as never);
        await settle();
      });
    },
    restore: () => spy.mockRestore(),
  };
}

describe('REPLAY-RECOVERY-01 — Replay → the whole conversation → watch → return, in the production composition', () => {
  it('ONE act opens the captured finalized version over the Conversation; it plays, and returns to the Conversation exactly as it was', async () => {
    const { h, server, view } = await world();
    const runtime = h.ready();
    await fireEvent.changeText(view.getByTestId('andeel-conversation-input'), 'fixture: words not sent yet');
    const conversationBefore = runtime.conversation.getState();
    const storeBefore = runtime.store.getState();
    const generation = runtime.generation;
    const authGeneration = runtime.bundle.authGeneration;
    // What the player did, as it did it: its pace runs on the composition's real clock, so a slow host may have read
    // further (or to the end) by the time the steps below look. What is asserted is what it DID, not where it is.
    const player = runtime.replayPlayer;
    const played: boolean[] = [];
    const unsubscribe = player.subscribe(() => {
      const open = player.getState().open;
      if (open !== null && open.replayId === PLAYER_IDS.opened) played.push(open.playing);
    });
    await openWhole(view);
    unsubscribe();

    // The one command: the whole conversation, named by the command and this Session only - no range, no identity.
    const opens = h.http.matching('/replay/open');
    expect(opens).toHaveLength(1);
    expect(opens[0].authorization).toBe('Bearer token-1');
    expect(JSON.parse(opens[0].body!)).toEqual({ commandId: expect.stringMatching(/^[0-9a-f-]{36}$/u), sessionId: runtime.bundle.sessionId });
    noRetiredRequest(h);
    // Opened at once: the server's record of it is read, then its finalized version through the production clients.
    expect(h.http.matching(`/replay/${PLAYER_IDS.opened}/versions/${PLAYER_IDS.openedVersion}`).length).toBeGreaterThan(0);
    expect(view.getByTestId(REPLAY_PLAYER_TEST_ID)).toBeTruthy();
    // It played at once (D-07: no second act): one of the opened moments is shown, in order.
    expect(played).toContain(true);
    expect(player.getState().open).toMatchObject({ replayId: PLAYER_IDS.opened });
    expect(MOMENT_TEXTS).toContain(text(view, 'andeel-replay-text'));
    for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired, HIDDEN)).toBeNull();
    // Nothing to say while it plays: no saved line, no draft line, no lifecycle sentence.
    expect(view.queryByTestId('andeel-replay-player-sentence')).toBeNull();
    expect(view.queryByTestId('andeel-replay-notice')).toBeNull();
    // REPLAY-COSMOS-01: the passage's world is the Replay COSMOS stage; the pre-COSMOS renderer is not mounted.
    expect(view.getByTestId(REPLAY_COSMOS_TEST_ID)).toBeTruthy();
    expect(view.queryByTestId(MAP_SURFACE_TEST_ID)).toBeNull();
    // The Conversation is still mounted beneath, out of reach; the switcher is not over the passage.
    expect(view.queryByTestId('andeel-conversation-input')).toBeNull();
    expect(view.getByTestId('andeel-conversation-input', HIDDEN).props.value).toBe('fixture: words not sent yet');
    expect(view.queryByTestId('andeel-global-switcher')).toBeNull();

    // Paused by its own control (unless it already read to the end) and taken back to the first moment, so every step
    // below is the reader's alone.
    if (player.getState().open?.playing === true) await press(view, 'andeel-replay-play');
    expect(player.getState().open?.playing).toBe(false);
    await act(async () => {
      player.seek(1);
      await settle();
    });
    expect(text(view, 'andeel-replay-text')).toBe(MOMENTS[0].text);
    // The Replay's ONE timeline (S8B-07 CP2-A.1); stepped until the next moment.
    for (let i = 0; i < 60 && text(view, 'andeel-replay-text') === MOMENTS[0].text; i += 1) {
      await fireEvent(view.getByTestId('andeel-replay-timeline-line'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
      await act(async () => {
        await settle();
      });
    }
    expect(text(view, 'andeel-replay-text')).toBe(MOMENTS[1].text);

    await press(view, 'andeel-replay-player-back');
    expect(view.queryByTestId(REPLAY_PLAYER_TEST_ID)).toBeNull();
    // Returned exactly where the reader was: the unsent words, the conversation, the live store, the same generation.
    expect(view.getByTestId('andeel-conversation-input').props.value).toBe('fixture: words not sent yet');
    expect(runtime.conversation.getState().exchanges).toBe(conversationBefore.exchanges);
    expect(runtime.store.getState()).toBe(storeBefore);
    expect(h.ready()).toBe(runtime);
    expect(h.ready().generation).toBe(generation);
    expect(h.ready().bundle.authGeneration).toBe(authGeneration);
    expect(h.http.creates()).toHaveLength(0);
    // Nothing was sent to the conversation: D-02 / D-03, no additional message is ever needed.
    expect(h.http.matching('/turns').filter((call) => call.method === 'POST')).toHaveLength(0);
    for (const call of h.http.matching('/replay')) expect(call.authorization).toBe('Bearer token-1');
    expect(h.http.matching('/replay').filter((call) => call.method === 'POST')).toHaveLength(1);
    expect(server.uncaptured).toEqual([]);
    view.unmount();
    h.dispose();
  });

  it('from the Analysis: the END-edge entry opens the whole conversation at once; Android Back returns to the same Analysis', async () => {
    const back = systemBack();
    const { h, server, view } = await world();
    const runtime = h.ready();
    await press(view, 'andeel-depth-to-analysis');
    await layOut(view);
    const storeBefore = runtime.store.getState();
    expect(view.getByTestId('andeel-replay-analysis-entry').props.accessibilityLabel).toBe(replayEntryCopy(LANGUAGE).replayName);
    await press(view, 'andeel-replay-analysis-entry');
    await layOut(view);
    expect(h.http.matching('/replay/open')).toHaveLength(1);
    expect(view.getByTestId(REPLAY_PLAYER_TEST_ID)).toBeTruthy();
    expect(MOMENT_TEXTS).toContain(text(view, 'andeel-replay-text'));
    expect(view.getByTestId('andeel-replay-player-back').props.accessibilityLabel).toBe(conversationCopy(LANGUAGE).doorName);
    for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired, HIDDEN)).toBeNull();
    // The Analysis beneath keeps its world and its camera; it is out of reach.
    expect(view.queryByTestId('andeel-depth-to-conversation')).toBeNull();
    expect(view.getByTestId('andeel-depth-to-conversation', HIDDEN)).toBeTruthy();

    await back.press();
    expect(view.queryByTestId(REPLAY_PLAYER_TEST_ID)).toBeNull();
    expect(view.getByTestId('andeel-depth-to-conversation')).toBeTruthy();
    expect(runtime.store.getState()).toBe(storeBefore);
    noRetiredRequest(h);
    expect(server.uncaptured).toEqual([]);
    back.restore();
    view.unmount();
    h.dispose();
  });

  // Backward compatibility (principle 4): the Replays the retired lifecycle made are kept and read by their id, through
  // the same player, exactly as the server keeps them - no competing legacy runtime, and no lifecycle act offered.
  it('backward compatibility: an earlier draft with no version is said plainly; the finalized one plays; nothing offers to preview, finalize or reopen', async () => {
    const { h, server, view } = await world();
    const player = h.ready().replayPlayer;
    const saved = { sessionId: h.ready().bundle.sessionId, replayId: PLAYER_IDS.replay };
    server.readIs('readDraft');
    await act(async () => {
      player.openSaved(saved);
      await settle();
    });
    await layOut(view);
    expect(view.getByTestId(REPLAY_PLAYER_TEST_ID)).toBeTruthy();
    expect(text(view, 'andeel-replay-player-sentence')).toBe(replayEntryCopy(LANGUAGE).notAvailable);
    expect(view.queryByTestId('andeel-replay-text')).toBeNull();
    for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired, HIDDEN)).toBeNull();
    await press(view, 'andeel-replay-player-back');

    server.readIs('readFinalized');
    await act(async () => {
      player.openSaved(saved);
      await settle();
    });
    await layOut(view);
    expect(text(view, 'andeel-replay-text')).toBe((PLAYER_WIRE.scenes.preview.moments as { moments: { text: string }[] }).moments[0].text);
    for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired, HIDDEN)).toBeNull();
    // Reading a Replay made before is a read: no command at all.
    expect(h.http.matching('/replay').filter((call) => call.method === 'POST')).toHaveLength(0);
    noRetiredRequest(h);
    expect(server.uncaptured).toEqual([]);
    view.unmount();
    h.dispose();
  });

  it('a sign-out while the passage is open retires it with the generation: nothing of it stays, and a late answer shows nothing', async () => {
    const held: (() => Promise<void>)[] = [];
    const { h, server, view } = await world();
    const player = h.ready().replayPlayer;
    h.http.on('/versions/', (call) => new Promise((resolve) => {
      held.push(async () => resolve(await served(server, call)));
    }));
    await press(view, 'andeel-replay-entry');
    await press(view, 'andeel-replay-choose-whole');
    expect(view.getByTestId(REPLAY_PLAYER_TEST_ID)).toBeTruthy();
    expect(held.length).toBeGreaterThan(0);
    await act(async () => {
      h.auth.emit(null, 'SIGNED_OUT');
      await settle();
    });
    expect(h.phase().kind).toBe('SIGNED_OUT');
    expect(view.queryByTestId(REPLAY_PLAYER_TEST_ID, HIDDEN)).toBeNull();
    expect(player.getState().open).toBeNull();
    const before = h.http.calls.length;
    await act(async () => {
      for (const release of held) await release();
      await settle();
    });
    expect(player.getState().open).toBeNull();
    expect(h.http.calls.length).toBe(before);
    for (const moment of MOMENTS) expect(view.queryAllByText(moment.text, { ...HIDDEN, exact: false })).toHaveLength(0);
    view.unmount();
    h.dispose();
  });

  it('the gate ships closed: no Replay entry and no Analysis entry, and no Replay command is ever issued', async () => {
    const { h, view } = await world({ gate: false });
    expect(view.queryByTestId('andeel-replay-entry')).toBeNull();
    await press(view, 'andeel-depth-to-analysis');
    await layOut(view);
    expect(view.queryByTestId('andeel-replay-analysis-entry')).toBeNull();
    expect(view.queryByTestId('andeel-replay-analysis-entry-slot', HIDDEN)).toBeNull();
    expect(h.http.matching('/replay/open')).toHaveLength(0);
    noRetiredRequest(h);
    expect(h.http.matching('/versions/')).toHaveLength(0);
    view.unmount();
    h.dispose();
  });
});

/**
 * S7-05 D5 (1) — an account switch after a sign-out. Account A opens a Replay of its conversation, then signs out;
 * account B signs in through the explicit path into its own Session. Nothing of A's Replay — its passage, its
 * conversation, its ids — reaches B's screen or B's requests, and B's own Replay entry names B's Session only. The
 * Replay A opened is the captured one; B's server answers B's own requests only.
 */
describe('S7-05 D5 — an account switch after a sign-out shows nothing of the previous account', () => {
  const USER_2 = { userId: 'user-2', accessToken: 'token-2' };
  const B = `Bearer ${USER_2.accessToken}`;

  it('A opens a Replay and signs out; B signs in: no passage, conversation or id of A appears, and no request of B names A', async () => {
    const { h, server, view } = await world();
    await openWhole(view);
    expect(MOMENT_TEXTS).toContain(text(view, 'andeel-replay-text'));
    expect(h.ready().bundle.sessionId).toBe(SESSION_A);

    // B's own world, routed by B's credential: a new Session with one committed exchange of its own (so B's Analysis
    // entry is live, not a held slot). B's own open is answered with a governed word by B's fixture server.
    const own = (call: { authorization: string | null }) => call.authorization === B;
    const unexpectedOfB: string[] = [];
    const HISTORY_B = [exchange('fixture: the second account’s words')];
    const EVENTS_B = [turnEvent(HISTORY_B[0].userTurn.id, 1, 1, SESSION_B), turnEvent(HISTORY_B[0].reply!.id, 2, 2, SESSION_B)];
    h.http.on('/conversation/sessions', (call) => ({
      status: 201,
      body: { id: own(call) ? SESSION_B : SESSION_A, user_id: own(call) ? USER_2.userId : 'user-1', status: 'ACTIVE', channel: 'TEXT', created_at: 'now', updated_at: 'now', last_activity_at: 'now', closed_at: null },
    }));
    h.http.on('/temporal', (call) => ({ status: 200, body: snapshot({ sessionId: own(call) ? SESSION_B : SESSION_A, liveHead: own(call) ? 2 : 8 }) }));
    h.http.on('/temporal/events', (call) => ({ status: 200, body: own(call) ? { sessionId: SESSION_B, events: EVENTS_B } : { sessionId: SESSION_A, events: EVENTS(SESSION_A) } }));
    h.http.on('/historical-projection', (call) => ({ status: 200, body: own(call) ? worldDisclosure(SESSION_B, 2, 2) : worldDisclosure(SESSION_A, 8, 8) }));
    h.http.on('/turns', (call) => ({ status: 200, body: historyBody(own(call) ? HISTORY_B : HISTORY) }));
    h.http.on('/replay', async (call) => {
      if (own(call)) {
        if (call.url.endsWith('/replay/capability')) return { status: 200, body: { creationAvailable: true } };
        if (call.url.endsWith('/replay/open') && call.method === 'POST') return { status: 200, body: { outcome: 'UNAVAILABLE' } };
        unexpectedOfB.push(`${call.method} ${call.url}`);
        return { status: 404, body: { code: 'NOT_FOUND' } };
      }
      return served(server, call);
    });

    await act(async () => {
      await h.runtime.auth.signOut();
      await settle();
    });
    expect(h.phase().kind).toBe('SIGNED_OUT');
    expect(view.queryByTestId(REPLAY_PLAYER_TEST_ID, HIDDEN)).toBeNull();
    const signedOutAt = h.http.calls.length;
    h.process.current = { owner: USER_2.userId, sessionId: SESSION_B, started: true };

    await act(async () => {
      h.auth.signInWith({ ok: true, value: USER_2 });
      await h.runtime.auth.signInWithPassword('validation identity', 'validation credential');
      await settle();
    });
    const second = h.ready();
    expect(second.bundle.sessionId).toBe(SESSION_B);
    expect(second.replayPlayer.getState().open).toBeNull();
    await layOut(view);

    // B's own conversation is on screen; nothing of A, mounted or hidden: no passage, no notice, none of A's words.
    expect(view.getAllByText(HISTORY_B[0].userTurn.content, { exact: false }).length).toBeGreaterThan(0);
    expect(view.queryByTestId(REPLAY_PLAYER_TEST_ID, HIDDEN)).toBeNull();
    expect(view.queryByTestId('andeel-replay-notice', HIDDEN)).toBeNull();
    for (const exchangeOfA of HISTORY) expect(view.queryAllByText(exchangeOfA.userTurn.content, { ...HIDDEN, exact: false })).toHaveLength(0);
    for (const moment of MOMENTS) expect(view.queryAllByText(moment.text, { ...HIDDEN, exact: false })).toHaveLength(0);

    // B's Analysis: its Replay entry (the gate answers B open) opens B's own conversation, never A's.
    await press(view, 'andeel-depth-to-analysis');
    await layOut(view);
    await press(view, 'andeel-replay-analysis-entry');
    await layOut(view);
    const opensOfB = h.http.calls.slice(signedOutAt).filter((call) => call.url.endsWith('/replay/open'));
    expect(opensOfB).toHaveLength(1);
    expect(JSON.parse(opensOfB[0].body!)).toEqual({ commandId: expect.stringMatching(/^[0-9a-f-]{36}$/u), sessionId: SESSION_B });
    expect(view.queryByTestId(REPLAY_PLAYER_TEST_ID, HIDDEN)).toBeNull();
    for (const moment of MOMENTS) expect(view.queryAllByText(moment.text, { ...HIDDEN, exact: false })).toHaveLength(0);

    // Every request after the sign-out is B's, and none names A's Session, A's Replay or A's version.
    const afterSwitch = h.http.calls.slice(signedOutAt);
    expect(afterSwitch.length).toBeGreaterThan(0);
    expect(afterSwitch.some((call) => call.url.endsWith('/replay/capability'))).toBe(true);
    for (const call of afterSwitch) {
      if (call.authorization !== null) expect(call.authorization).toBe(B);
      for (const ofA of [SESSION_A, PLAYER_IDS.opened, PLAYER_IDS.openedVersion, PLAYER_IDS.session]) {
        expect(call.url).not.toContain(ofA);
        expect(call.body ?? '').not.toContain(ofA);
      }
    }
    expect(unexpectedOfB).toEqual([]);
    noRetiredRequest(h);
    view.unmount();
    h.dispose();
  });
});

/**
 * S7-05 D5 (4) — NOT_VIEWABLE through the real path, in the production composition. The chain is real end to end: the
 * 0169 wrappers' rows on a real PostgreSQL database (verifier E07 proves the same withdrawal there), passed through the
 * REAL ReplayService (`apps/api/src/replay/replay-player-proof.spec.ts`), give the captured wire the production clients
 * read here. A Replay of the captured source part (1 .. 3), made before, plays; its original message then changes, and
 * the same Replay read again is NOT_VIEWABLE.
 *
 * RE-ANCHORED by REPLAY-RECOVERY-01: the second read used to follow a refused Finalize; that act is retired, so the
 * reader opens the same Replay again, which reads its version again.
 */
describe('S7-05 D5 — NOT_VIEWABLE through the real path, in the production composition', () => {
  it('the source changes after a Replay was made: read again, the passage shows the reason and both layers — no text, no Map, no analysis read', async () => {
    const { h, server, view } = await world();
    const COMPOSITE_WORDS = replayCompositeCopy(LANGUAGE);
    const SOURCE_MOMENTS = (PLAYER_WIRE.scenes.source.moments as { moments: { text: string }[] }).moments;
    const player = h.ready().replayPlayer;
    const saved = { sessionId: h.ready().bundle.sessionId, replayId: PLAYER_IDS.source };
    await act(async () => {
      player.openSaved(saved);
      await settle();
    });
    await layOut(view);
    expect(text(view, 'andeel-replay-text')).toBe(SOURCE_MOMENTS[0].text);
    expect(view.queryByTestId('andeel-replay-not-viewable')).toBeNull();
    await press(view, 'andeel-replay-player-back');

    server.withdrawSource();
    await act(async () => {
      player.openSaved(saved);
      await settle();
    });
    await layOut(view);
    const analysisReadsBefore = h.http.matching('/analysis').length;
    await layOut(view);

    // The version read again is the captured withdrawn one: its reason and both layers, and nothing of the messages.
    expect(view.getByTestId('andeel-replay-not-viewable')).toBeTruthy();
    expect(text(view, 'andeel-replay-not-viewable-reason')).toBe(COMPOSITE_WORDS.notViewable('SOURCE_NOT_CURRENTLY_AVAILABLE'));
    expect(text(view, 'andeel-replay-source-layer')).toBe(COMPOSITE_WORDS.sourceLayerUnavailable);
    expect(text(view, 'andeel-replay-analytical-layer')).toBe(COMPOSITE_WORDS.analyticalLayerSealed);
    expect(text(view, 'andeel-replay-no-analysis-without-text')).toBe(COMPOSITE_WORDS.noAnalysisWithoutText);
    expect(view.queryByTestId('andeel-replay-text')).toBeNull();
    for (const moment of SOURCE_MOMENTS) expect(view.queryAllByText(moment.text, { ...HIDDEN, exact: false })).toHaveLength(0);
    expect(view.queryByTestId(MAP_SURFACE_TEST_ID)).toBeNull();
    expect(view.queryByTestId(REPLAY_COSMOS_TEST_ID)).toBeNull();
    // Nothing is playable — no timeline is offered over a version that is not viewable — and no moment analysis is read.
    expect(view.queryByTestId('andeel-replay-timeline-line', HIDDEN)).toBeNull();
    expect(h.ready().replayPlayer.transport().available).toBe(false);
    await act(async () => {
      await settle();
    });
    expect(h.http.matching('/analysis').length).toBe(analysisReadsBefore);
    for (const call of h.http.matching(`/replay/${PLAYER_IDS.source}/versions/`)) expect(call.authorization).toBe('Bearer token-1');
    expect(h.http.matching('/replay').filter((call) => call.method === 'POST')).toHaveLength(0);
    expect(server.uncaptured).toEqual([]);
    view.unmount();
    h.dispose();
  });
});
