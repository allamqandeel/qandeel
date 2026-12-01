/**
 * S7-04 — the player's passage over the REAL-PATH wire, through the production clients, the S7-03 composite and the
 * production Living Analysis surface: what the reader sees, hears and can press.
 *
 * S8B-07 CP2-A.1 correction round ("REPLAY UI FINAL CORRECTION", Product Owner, 2026-11-28): the Replay has ONE timeline
 * (the Temporal Spine, the pace paragraph and the position line are no longer drawn; the pace is the timeline's hint and
 * the position its value), and the top band is one row. RE-ANCHORED here, with the same approved words.
 *
 * RE-ANCHORED by REPLAY-RECOVERY-01 (0209 section 7b; the Product Owner's architectural clarification, 2026-12-01: one
 * engine, no competing path, no fallback to a mandatory draft). The passage is reached by the entry's one open act and
 * plays at once; the band carries no Preview, no Save a private copy, no Edit and no lifecycle notice - those S7-04 acts
 * are retired, and their earlier tests asserted a path that no longer exists. A Replay made before is shown exactly as the
 * server keeps it. The approved words of the retired acts stay in the closed Copy Gate as history (brief section 17).
 */
import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { AppearanceProvider, createAppearanceAuthority, createEphemeralAppearancePreferenceStore } from '../../appearance';
import { MAP_SURFACE_TEST_ID } from '../../map';
import { REPLAY_COSMOS_TEST_ID } from '../../replay-cosmos';
import { REPLAY_COMPOSITE_TEST_ID } from '../../replay-composite';
import { replayEntryCopy } from '../../replay-entry';
import { resize } from '../../responsive/__fixtures__/composition';
import { REPLAY_PLAYER_COPY_GATE, REPLAY_PLAYER_COPY_ROWS, REPLAY_PLAYER_TEST_ID, ReplayPlayer, createReplayPlayerController, type ReplayPlayerController, type ReplayPlayerScheduler, type ReplayPlayerVideo } from '..';
import { replayDistributionCopy } from '../../replay-distribution/copy';
import { REPLAY_VIDEO_CREATE_TEST_ID, createReplayVideoController, useReplayVideoEntry, type ReplayVideoAvailability, type ReplayVideoPorts } from '../../replay-video';
import {
  PLAYER_IDS, PLAYER_WIRE, openedHandoff, playerClients, playerServer, savedReplay, type CapturedReplayRead, type PlayerServerOptions,
} from '../__fixtures__/player-wire';

jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));

// The player renders the whole S7-03 composite and the Living Analysis surface; a full parallel run is slower than 5 s.
jest.setTimeout(60000);

const INSETS = { top: 24, right: 0, bottom: 16, left: 0 };
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/iu;
const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve)); });
const MOMENTS = (PLAYER_WIRE.scenes.preview.moments as { moments: { ordinal: number; text: string }[] }).moments;
const OPENED_MOMENTS = (PLAYER_WIRE.scenes.opened.moments as { moments: { ordinal: number; text: string }[] }).moments;

const appearance = () => createAppearanceAuthority({
  store: createEphemeralAppearancePreferenceStore({ reader: 'DARK' }),
  system: { current: () => 'DARK', subscribe: () => () => undefined },
  native: { apply: () => undefined },
});

function readerFacing(root: unknown, out: string[] = []): string[] {
  if (typeof root === 'string') { out.push(root); return out; }
  if (root === null || typeof root !== 'object') return out;
  if (Array.isArray(root)) { for (const child of root) readerFacing(child, out); return out; }
  const node = root as { props?: Record<string, unknown>; children?: unknown };
  const props = node.props ?? {};
  for (const key of ['accessibilityLabel', 'accessibilityHint', 'accessibilityValue']) if (typeof props[key] === 'string') out.push(props[key] as string);
  readerFacing(node.children, out);
  return out;
}

function manual() {
  const pending = new Map<number, () => void>();
  let n = 0;
  const scheduler: ReplayPlayerScheduler = { set: (run) => { n += 1; pending.set(n, run); return n; }, clear: (h) => { pending.delete(h as number); } };
  return { scheduler, pending, fire: () => { const [[h, run]] = [...pending]; pending.delete(h); run(); } };
}

interface Mount {
  /** OPENED: the entry's one open act handed the player its Replay. Otherwise a Replay made before, read in that state. */
  readonly replay?: 'OPENED' | CapturedReplayRead;
  readonly options?: PlayerServerOptions;
  readonly video?: ReplayPlayerVideo;
}

async function mount(language: 'ar' | 'en', { replay = 'readFinalized', options = {}, video }: Mount = {}) {
  const server = playerServer(options);
  const clock = manual();
  const player: ReplayPlayerController = createReplayPlayerController({
    sessionId: PLAYER_IDS.session, ...playerClients(server), isCurrent: () => true, scheduler: clock.scheduler,
  });
  const view: RenderResult = await render(<AppearanceProvider authority={appearance()}><ReplayPlayer controller={player} language={language} insets={INSETS} {...(video === undefined ? {} : { video })} /></AppearanceProvider>);
  expect(view.queryByTestId(REPLAY_PLAYER_TEST_ID)).toBeNull();
  if (replay === 'OPENED') {
    await act(async () => player.openOpened(openedHandoff()));
  } else {
    server.readIs(replay);
    await act(async () => player.openSaved(savedReplay('replay')));
  }
  await flush();
  await resize(view, 390, 844, { mapHeight: 420 });
  await flush();
  return { view, player, server, clock };
}

const text = (view: RenderResult, id: string) => {
  const node = view.getByTestId(id, { includeHiddenElements: true });
  return (Array.isArray(node.props.children) ? node.props.children.join('') : node.props.children) as string;
};
const press = async (view: RenderResult, id: string) => {
  await fireEvent.press(view.getByTestId(id));
  await flush();
};
/** To a moment (the timeline's seek lands on a moment through the same controller). */
const go = async (player: ReplayPlayerController, ordinal: number) => {
  await act(async () => { player.seek(ordinal); });
  await flush();
};
const TIMELINE = 'qandeel-replay-timeline-line';
const RETIRED_ACTS = ['qandeel-replay-player-preview', 'qandeel-replay-player-finalize', 'qandeel-replay-player-reopen', 'qandeel-replay-player-draft'];
const flat = (style: unknown) => [style].flat(Infinity).reduce((all: Record<string, unknown>, s: unknown) => ({ ...all, ...(s as object) }), {});

afterEach(async () => {
  await cleanup();
  delete (globalThis as { __QANDEEL_TEST_REDUCED_MOTION__?: boolean }).__QANDEEL_TEST_REDUCED_MOTION__;
});

describe('REPLAY-RECOVERY-01 — opened, then watched', () => {
  it('the Replay the reader opened plays at once, from its first message, with no Preview, Save or Edit anywhere', async () => {
    // While it plays the world redraws on every display frame; the frames are held here, never fired (CP2-A.2 CP-γ).
    const raf = jest.spyOn(global, 'requestAnimationFrame').mockImplementation(() => 0);
    try {
      const { view, server } = await mount('ar', { replay: 'OPENED' });
      expect(view.getByTestId(REPLAY_PLAYER_TEST_ID)).toBeTruthy();
      expect(text(view, 'qandeel-replay-text')).toBe(OPENED_MOMENTS[0].text);
      expect(view.getByTestId('qandeel-replay-play').props.accessibilityLabel).toBe('إيقاف مؤقت');
      for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired)).toBeNull();
      // The band says nothing of a lifecycle: it names the Replay.
      expect(view.queryByTestId('qandeel-replay-player-sentence')).toBeNull();
      expect(text(view, 'qandeel-replay-player-title')).toBe('إعادة عرض المحادثة');
      expect(server.requests.filter((request) => request.method !== 'GET')).toEqual([]);
      expect(server.uncaptured).toEqual([]);
    } finally {
      raf.mockRestore();
    }
  });
});

describe('S7-04 — the passage', () => {
  it('is modal, on the ONE Living Analysis surface, with the historical message and its Map at that moment', async () => {
    const { view } = await mount('ar');
    const passage = view.getByTestId(REPLAY_PLAYER_TEST_ID);
    expect(passage.props.accessibilityViewIsModal).toBe(true);
    expect(view.getByTestId(REPLAY_COMPOSITE_TEST_ID)).toBeTruthy();
    expect(text(view, 'qandeel-replay-text')).toBe(MOMENTS[0].text);
    // REPLAY-COSMOS-01 RE-ANCHOR: the moment's world is the Replay's COSMOS stage (it was T-04's MapSurface).
    expect(view.queryByTestId(REPLAY_COSMOS_TEST_ID)).not.toBeNull();
    expect(view.queryByTestId(MAP_SURFACE_TEST_ID)).toBeNull();
    // The top band, one row: the way back (frozen W1A-01 label) and the approved title (said as the header). No lifecycle
    // act (REPLAY-RECOVERY-01).
    expect(view.getByTestId('qandeel-replay-player-back').props.accessibilityLabel).toBe('المحادثة');
    expect(text(view, 'qandeel-replay-player-title')).toBe('إعادة عرض المحادثة');
    expect(view.getByTestId('qandeel-replay-player-title').props.accessibilityRole).toBe('header');
    for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired)).toBeNull();
    // P2's play and the ONE timeline: named by the approved Replay name, its value the time and the approved position,
    // its hint the declared pace. No Spine, no pace paragraph, no position line (CP2-A.1 correction round).
    expect(view.getByTestId('qandeel-replay-play').props.accessibilityLabel).toBe('تشغيل');
    const line = view.getByTestId(TIMELINE);
    expect(line.props.accessibilityRole).toBe('adjustable');
    expect(line.props.accessibilityLabel).toBe('إعادة عرض المحادثة');
    expect(line.props.accessibilityHint).toBe('تُعرض الرسائل نصًّا بإيقاع مناسب للقراءة، لا بتوقيتها الأصلي.');
    expect(line.props.accessibilityValue).toMatchObject({ min: 0, now: 0 });
    expect(line.props.accessibilityValue.text).toMatch(/^0:00 \/ \d+:\d\d، في إعادة العرض: 1 من 6\.$/u);
    expect(view.queryByTestId('qandeel-replay-spine')).toBeNull();
    expect(view.queryByTestId('qandeel-replay-pacing')).toBeNull();
    expect(view.queryByTestId('qandeel-replay-position')).toBeNull();
    expect(view.queryAllByTestId(TIMELINE)).toHaveLength(1);
    // The moment starts are the line's notches: one for each later moment.
    expect(view.queryAllByTestId(/^qandeel-replay-timeline-mark-/u, { includeHiddenElements: true })).toHaveLength(5);
  });

  it('the timeline moves the composite to the moment at that time, forward and back, and stops at both ends; its place is said', async () => {
    const { view, player } = await mount('ar');
    const line = () => view.getByTestId(TIMELINE);
    const max = line().props.accessibilityValue.max as number;
    await act(async () => { fireEvent(line(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } }); });
    await flush();
    expect(text(view, 'qandeel-replay-text')).toBe(MOMENTS[0].text);
    expect(line().props.accessibilityValue.now).toBe(0);
    // Step forward until the second moment is reached: the reading follows the line's time, and the value says where.
    for (let i = 0; i < 60 && player.getState().open?.ordinal === 1; i += 1) {
      await act(async () => { fireEvent(line(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } }); });
      await flush();
    }
    expect(text(view, 'qandeel-replay-text')).toBe(MOMENTS[1].text);
    expect(line().props.accessibilityValue.text).toContain('في إعادة العرض: 2 من 6.');
    // And back.
    await act(async () => { fireEvent(line(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } }); });
    await flush();
    expect(text(view, 'qandeel-replay-text')).toBe(MOMENTS[0].text);
    for (let i = 0; i < 80 && line().props.accessibilityValue.now < max; i += 1) {
      await act(async () => { fireEvent(line(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } }); });
      await flush();
    }
    expect(text(view, 'qandeel-replay-text')).toBe(MOMENTS[5].text);
    expect(line().props.accessibilityValue.now).toBe(max);
    expect(view.getByTestId('qandeel-replay-play').props.accessibilityLabel).toBe('التشغيل من البداية');
  });

  it('play steps at the declared pace and says Pause while it plays; no sound or video exists anywhere', async () => {
    // S8B-07 CP2-A.2 CP-γ (CI, 2026-11-29): while it plays, the world redraws on every display frame. On a loaded runner
    // a redraw outlasts the frame, so act() never drained and the test timed out at 60 s (main's own code hangs the same
    // way under the same load). The pace is the manual scheduler's; the display frames are held here, never fired.
    const raf = jest.spyOn(global, 'requestAnimationFrame').mockImplementation(() => 0);
    try {
      const { view, clock } = await mount('ar');
      await press(view, 'qandeel-replay-play');
      expect(view.getByTestId('qandeel-replay-play').props.accessibilityLabel).toBe('إيقاف مؤقت');
      expect(clock.pending.size).toBe(1);
      await act(async () => clock.fire());
      await flush();
      expect(text(view, 'qandeel-replay-text')).toBe(MOMENTS[1].text);
      await press(view, 'qandeel-replay-play');
      expect(clock.pending.size).toBe(0);
      expect(view.getByTestId('qandeel-replay-play').props.accessibilityLabel).toBe('تشغيل');
      const said = readerFacing(view.toJSON()).join(' ');
      for (const word of ['صوت', 'فيديو', 'استماع', 'audio', 'Audio', 'video', 'Video']) expect(said).not.toContain(word);
    } finally {
      raf.mockRestore();
    }
  });

  it('a Replay made before is shown as the server keeps it, with no act to make, change or share it', async () => {
    for (const replay of ['readFinalized', 'readPreview', 'readAfterReopen'] as const) {
      const { view, server } = await mount('ar', { replay });
      expect(text(view, 'qandeel-replay-text')).toBe(MOMENTS[0].text);
      for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired)).toBeNull();
      const said = readerFacing(view.toJSON());
      for (const words of said) expect(words).not.toMatch(/مشاركة|نشر|تصدير|إرسال|Share|Publish|Export|Send/u);
      expect(server.requests.filter((request) => request.method !== 'GET')).toEqual([]);
      await cleanup();
    }
  });

  it('a draft that never had a version says it is not available - never a saved draft waiting for a decision', async () => {
    const { view } = await mount('ar', { replay: 'readDraft' });
    expect(text(view, 'qandeel-replay-player-sentence')).toBe(replayEntryCopy('ar').notAvailable);
    for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired)).toBeNull();
    expect(view.queryByTestId('qandeel-replay-play')).toBeNull();
  });

  it('a Replay that could not be read says so and offers Try again, which reads exactly it again', async () => {
    let drops = 1;
    const { view, server } = await mount('ar', { options: { intercept: (request) => (request.path === `/replay/${PLAYER_IDS.replay}` && drops-- > 0 ? 'NETWORK' : undefined) } });
    expect(text(view, 'qandeel-replay-player-sentence')).toBe(replayEntryCopy('ar').failed);
    await press(view, 'qandeel-replay-player-retry');
    expect(server.requests.filter((request) => request.path === `/replay/${PLAYER_IDS.replay}`)).toHaveLength(2);
    expect(view.queryByTestId('qandeel-replay-player-sentence')).toBeNull();
    expect(text(view, 'qandeel-replay-text')).toBe(MOMENTS[0].text);
  });

  it('Back (the control or Android Back) closes the passage, and nothing of it stays', async () => {
    type Handler = Parameters<typeof BackHandler.addEventListener>[1];
    const handlers: Handler[] = [];
    const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      handlers.push(handler);
      return { remove: () => { handlers.splice(handlers.indexOf(handler), 1); } };
    });
    const { view, player } = await mount('ar');
    expect(handlers).toHaveLength(1);
    await act(async () => { expect(handlers[handlers.length - 1]({ type: 'hardwareBackPress', timeStamp: 0 } as never)).toBe(true); });
    await flush();
    expect(view.queryByTestId(REPLAY_PLAYER_TEST_ID)).toBeNull();
    expect(handlers).toHaveLength(0);
    await act(async () => player.openSaved(savedReplay('replay')));
    await flush();
    await press(view, 'qandeel-replay-player-back');
    expect(view.queryByTestId(REPLAY_PLAYER_TEST_ID)).toBeNull();
    spy.mockRestore();
  });
});

describe('S7-04 — Arabic RTL, English, accessibility and Reduced Motion', () => {
  it('the reading direction lays out the transport and the band; the reader side is set physically for Android', async () => {
    // The transport's row and the band's status are physical rows (Android does not mirror inside an LTR root): play at
    // the reader's start, the time at the far end; the elapsed part grows from the reader's start. The band's status row
    // is drawn when the band has something to say (here: a read that failed, and Try again).
    const row = (view: RenderResult) => flat((view.getByTestId('qandeel-replay-transport').children[0] as unknown as { props: { style: unknown } }).props.style);
    const ar = await mount('ar');
    expect(row(ar.view).flexDirection).toBe('row-reverse');
    expect(flat(ar.view.getByTestId('qandeel-replay-timeline-elapsed', { includeHiddenElements: true }).props.style).right).toBe(8);
    await cleanup();
    const en = await mount('en');
    expect(row(en.view).flexDirection).toBe('row');
    expect(flat(en.view.getByTestId('qandeel-replay-timeline-elapsed', { includeHiddenElements: true }).props.style).left).toBe(8);
    expect(en.view.getByTestId('qandeel-replay-player-back').props.accessibilityLabel).toBe('Conversation');
    expect(en.view.getByTestId('qandeel-replay-play').props.accessibilityLabel).toBe('Play');
    expect(en.view.getByTestId(TIMELINE).props.accessibilityLabel).toBe('Conversation replay');
    expect(en.view.getByTestId(TIMELINE).props.accessibilityHint).toBe('Messages are shown as text at a reading pace, not at their original timing.');
    // The historical Arabic message keeps its own start in an English reader.
    expect(en.view.getByTestId('qandeel-replay-text').props.style.textAlign).toBe('right');
    await cleanup();
    for (const [language, direction] of [['ar', 'row-reverse'], ['en', 'row']] as const) {
      let drops = 1;
      const failed = await mount(language, { options: { intercept: (request) => (request.path === `/replay/${PLAYER_IDS.replay}` && drops-- > 0 ? 'NETWORK' : undefined) } });
      expect(flat(failed.view.getByTestId('qandeel-replay-player-status').props.style)).toMatchObject({ direction: 'ltr', flexDirection: direction, justifyContent: 'flex-end' });
      await cleanup();
    }
  });

  it('Reduced Motion shows the same moment and the same controls; the player adds no motion to reduce', async () => {
    const normal = await mount('ar');
    const before = readerFacing(normal.view.toJSON());
    await cleanup();
    (globalThis as { __QANDEEL_TEST_REDUCED_MOTION__?: boolean }).__QANDEEL_TEST_REDUCED_MOTION__ = true;
    const reduced = await mount('ar');
    expect(readerFacing(reduced.view.toJSON())).toEqual(before);
  });

  it('every control is at least the 44 pt target, and has its own accessible name', async () => {
    const { view } = await mount('ar');
    for (const id of ['qandeel-replay-player-back', 'qandeel-replay-play']) {
      const node = view.getByTestId(id);
      expect(node.props.accessibilityRole).toBe('button');
      expect(typeof node.props.accessibilityLabel).toBe('string');
      const style = [node.props.style].flat(Infinity).reduce((all: Record<string, unknown>, s: unknown) => ({ ...all, ...(s as object) }), {});
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
      expect(style.minWidth).toBeGreaterThanOrEqual(44);
    }
  });
});

describe('S7-05 — one name for the Replay (D2)', () => {
  it.each([['ar', 'إعادة عرض المحادثة'], ['en', 'Conversation replay']] as const)('%s: the player is titled with the same approved name the entry controls are labelled with', async (language, name) => {
    const { view } = await mount(language);
    expect(replayEntryCopy(language).replayName).toBe(name);
    const title = view.getByTestId('qandeel-replay-player-title');
    expect(title.props.children).toBe(name);
    expect(title.props.accessibilityRole).toBe('header');
  });
});

describe('S7-04 — F-2: no Session context, id or Reading scope reaches the reader', () => {
  it('S7-05: the wire carries no Session at all (a Reading scope is its class); nothing the reader sees or hears contains one, or any id', async () => {
    // The answers the player is served: every Reading scope is the class `CONVERSATION_SESSION`, and the conversation's
    // Session appears in no answer (only in what the client itself sends: the list path and the open act's body).
    const answers = JSON.stringify([Object.values(PLAYER_WIRE.steps).map((step) => step.body), PLAYER_WIRE.scenes]);
    expect(answers).not.toContain(PLAYER_IDS.session);
    expect(answers).not.toContain('CONVERSATION_SESSION:');
    expect(new Set(answers.match(/"scope":"[^"]*"/gu))).toEqual(new Set(['"scope":"CONVERSATION_SESSION"']));
    const { view, player } = await mount('ar');
    for (let i = 0; i < 6; i += 1) {
      for (const words of readerFacing(view.toJSON())) {
        expect(words).not.toMatch(UUID);
        expect(words).not.toContain('CONVERSATION_SESSION');
        expect(words).not.toContain(PLAYER_IDS.session);
      }
      if (i < 5) await go(player, i + 2);
    }
  });
});

/** The Product Owner's decision of 2026-10-20, word for word: [Arabic, English] per key. */
const APPROVED_COPY: Readonly<Record<string, readonly [string, string]>> = {
  play: ['تشغيل', 'Play'],
  pause: ['إيقاف مؤقت', 'Pause'],
  restart: ['التشغيل من البداية', 'Play from the start'],
  moments: ['لحظات إعادة العرض', 'Replay moments'],
  pacing: ['تُعرض الرسائل نصًّا بإيقاع مناسب للقراءة، لا بتوقيتها الأصلي.', 'Messages are shown as text at a reading pace, not at their original timing.'],
  preview: ['معاينة', 'Preview'],
  finalize: ['حفظ نسخة خاصة', 'Save a private copy'],
  finalized: ['نسخة خاصة محفوظة', 'Private copy saved'],
  finalizedNotice: ['حُفظت نسخة خاصة من إعادة العرض، ولا تُشارك مع أحد.', "A private copy of the Replay was saved. It isn't shared with anyone."],
  reopen: ['تعديل إعادة العرض', 'Edit the Replay'],
  reopenedNotice: ['أصبحت إعادة العرض مسودة يمكن تعديلها.', 'The Replay is a draft again and can be edited.'],
  analysisChanged: ['تغيّر التحليل منذ المعاينة، فلا يمكن حفظ هذه النسخة.', "The analysis changed since the preview, so this version can't be saved."],
  commandUnconfirmed: ['تعذّر التأكد من إتمام ذلك.', "We couldn't confirm whether the action was completed."],
};

describe('S7-04 — the Product Copy Gate is CLOSED (Product Owner, 2026-10-20)', () => {
  it('all 13 rows are APPROVED in Arabic AND English, each exactly as the Product Owner wrote it', () => {
    expect(REPLAY_PLAYER_COPY_GATE.status).toContain('CLOSED');
    expect(REPLAY_PLAYER_COPY_GATE.decidedOn).toBe('2026-10-20');
    expect(Object.keys(REPLAY_PLAYER_COPY_ROWS)).toEqual(Object.keys(APPROVED_COPY));
    for (const [key, row] of Object.entries(REPLAY_PLAYER_COPY_ROWS)) {
      expect([row.ar, row.en]).toEqual(APPROVED_COPY[key]);
      expect(row.status).toBe('APPROVED');
      expect(row.enStatus).toBe('APPROVED');
    }
    expect(REPLAY_PLAYER_COPY_GATE.arabicApproved).toEqual(Object.keys(APPROVED_COPY));
    expect(REPLAY_PLAYER_COPY_GATE.englishApproved).toEqual(Object.keys(APPROVED_COPY));
  });
});

// S8B-07 CP2-B G-1 (the PO's order to wire «إنشاء فيديو» end to end, 2026-11-30): the one product entry that starts an
// export, in the player's own bar, offered only on the server's hint for the version shown (FINALIZED, or since
// REPLAY-RECOVERY-01's final decision 3 a version left at PREVIEW_READY before 0209). The real hook and the
// real video controller, over the same player wire; the export itself is the export-engine suite's.
describe('S8B-07 CP2-B G-1 — «إنشاء فيديو» in the player bar', () => {
  function videoEntry(hint: ReplayVideoAvailability | null) {
    const asked: string[] = [];
    const ports: ReplayVideoPorts = {
      api: {
        availability: async (replayId, versionId) => { asked.push(`hint ${replayId === PLAYER_IDS.replay || replayId === PLAYER_IDS.opened} ${versionId}`); return hint; },
        prepare: async (_c, _r, _v, destination) => { asked.push(`prepare ${destination}`); return { kind: 'REFUSED', word: 'NOT_AVAILABLE_NOW' }; },
        publish: async () => ({ kind: 'UNKNOWN' }), unpublish: async () => ({ kind: 'UNKNOWN' }),
      },
      distribution: {} as ReplayVideoPorts['distribution'], native: {} as ReplayVideoPorts['native'], delivery: {} as ReplayVideoPorts['delivery'],
      audio: () => { throw new Error('no export here'); }, renderer: () => { throw new Error('no export here'); },
      liveCall: { isLive: () => false, subscribe: () => () => undefined }, authorization: () => null,
      newCommandId: () => 'c', now: () => 0, yieldToApp: async () => undefined,
    };
    const controller = createReplayVideoController(ports);
    const video: ReplayPlayerVideo = { useEntry: (view, stageClock, language) => useReplayVideoEntry(controller, view, stageClock, language) };
    return { video, asked };
  }

  it('a draft with no version offers nothing and asks nothing; a finalized version is asked once, offered on the server hint, and the press asks DOWNLOAD alone', async () => {
    const none = videoEntry({ create: true, share: false, publish: 'NOT_AVAILABLE' });
    const draft = await mount('ar', { replay: 'readDraft', video: none.video });
    expect(none.asked).toEqual([]);
    expect(draft.view.queryByTestId(REPLAY_VIDEO_CREATE_TEST_ID)).toBeNull();
    await cleanup();
    const offered = videoEntry({ create: true, share: false, publish: 'NOT_AVAILABLE' });
    const { view, server } = await mount('ar', { video: offered.video });
    await flush();
    expect(server.uncaptured).toEqual([]);
    expect(offered.asked).toHaveLength(1);
    expect(offered.asked[0]).toBe(`hint true ${PLAYER_IDS.v1}`);
    expect(view.getByTestId(REPLAY_VIDEO_CREATE_TEST_ID)).toBeTruthy();
    expect(view.getByTestId(REPLAY_VIDEO_CREATE_TEST_ID).props.accessibilityLabel).toBe('إنشاء فيديو');
    // The press asks for the DOWNLOAD package alone; a refusal says the closed gate's own word, and nothing is exported.
    await press(view, REPLAY_VIDEO_CREATE_TEST_ID);
    expect(offered.asked.slice(1)).toEqual(['prepare DOWNLOAD']);
    expect(text(view, 'qandeel-replay-video-notice')).toBe(replayDistributionCopy('ar').unavailable);
  });

  it('the Replay the reader just opened offers «إنشاء فيديو» at once - no save before it (D-05)', async () => {
    const raf = jest.spyOn(global, 'requestAnimationFrame').mockImplementation(() => 0);
    try {
      const offered = videoEntry({ create: true, share: false, publish: 'NOT_AVAILABLE' });
      const { view } = await mount('ar', { replay: 'OPENED', video: offered.video });
      await flush();
      expect(offered.asked).toEqual([`hint true ${PLAYER_IDS.openedVersion}`]);
      expect(view.getByTestId(REPLAY_VIDEO_CREATE_TEST_ID)).toBeTruthy();
      for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired)).toBeNull();
    } finally {
      raf.mockRestore();
    }
  });

  it.each(['ar', 'en'] as const)('%s: the band\'s sentence follows its acts (under them when the row wraps, at the far side), and the way back is level with the acts (PO UI fixes, 2026-11-30)', async (language) => {
    let drops = 1;
    const { view } = await mount(language, { options: { intercept: (request) => (request.path === `/replay/${PLAYER_IDS.replay}` && drops-- > 0 ? 'NETWORK' : undefined) } });
    const seen: string[] = [];
    const walk = (node: unknown): void => {
      if (node === null || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      const { props, children } = node as { props?: { testID?: string }; children?: unknown };
      const id = props?.testID;
      if (id !== undefined && ['qandeel-replay-player-retry', 'qandeel-replay-player-sentence'].includes(id) && !seen.includes(id)) seen.push(id);
      walk(children);
    };
    walk(view.toJSON());
    expect(seen).toEqual(['qandeel-replay-player-retry', 'qandeel-replay-player-sentence']);
    expect(flat(view.getByTestId('qandeel-replay-player-sentence').props.style).textAlign).toBe(language === 'ar' ? 'left' : 'right');
    const row = view.getByTestId('qandeel-replay-player-bar').children[0] as unknown as { props: { style: unknown } };
    expect(flat(row.props.style).alignItems).toBe('flex-start');
  });

  it('REPLAY-RECOVERY-01 (final decision 3): a Replay left at preview before 0209 is offered a video on the server hint, with no other act', async () => {
    const offered = videoEntry({ create: true, share: false, publish: 'NOT_AVAILABLE' });
    const { view, server } = await mount('ar', { replay: 'readPreview', video: offered.video });
    await flush();
    expect(server.uncaptured).toEqual([]);
    expect(offered.asked).toEqual([`hint true ${PLAYER_IDS.v1}`]);
    expect(view.getByTestId(REPLAY_VIDEO_CREATE_TEST_ID)).toBeTruthy();
    for (const retired of RETIRED_ACTS) expect(view.queryByTestId(retired)).toBeNull();
    // The press asks the one prepare act (which finalizes it on the server); nothing else is asked.
    await press(view, REPLAY_VIDEO_CREATE_TEST_ID);
    expect(offered.asked.slice(1)).toEqual(['prepare DOWNLOAD']);
  });

  it('a closed gate (the server says no video now) offers nothing for the finalized version', async () => {
    const closed = videoEntry({ create: false, share: false, publish: 'NOT_AVAILABLE' });
    const second = await mount('ar', { video: closed.video });
    await flush();
    expect(closed.asked).toHaveLength(1);
    expect(second.view.queryByTestId(REPLAY_VIDEO_CREATE_TEST_ID)).toBeNull();
  });
});
