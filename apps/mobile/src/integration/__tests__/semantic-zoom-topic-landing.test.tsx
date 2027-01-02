/**
 * SEMANTIC-ZOOM-RICHNESS-01 CP-2 — CURRENT access (the Product Owner's CP-1 / CP-2 execution authorization, 2026-12-03;
 * P0 §8.2–§8.4, D-5 / D-5a APPROVED, R1 §6.3).
 *
 *   E-A: a topic opens its conversation INSIDE the analysis, at the topic's authoritative position, the topic inspected and
 *        framed (T-04's own direct jump), here or through the ONE switch seam (the landing rides it, held app-level).
 *   Back: in an analysis entered from the CURRENT world, Back restores that CURRENT context (position, zoom, the focused
 *        topic, if still served) once, after the PEEK's own dismissal; with nothing to restore it is as before.
 *   E-B: the topic's conversations, newest first, a page of 50 with «more» and no cap; choosing one is E-A at its latest
 *        position there; one with no analysis opens as any conversation does.
 */
import { act, cleanup, fireEvent, render, within, type RenderResult } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { analysisCopy } from '../../analysis-language';
import { conversationCatalogCopy, type ConversationSwitchOutcome, type ConversationSwitchTarget } from '../../conversation';
import { inspectObject, mapInspectionContext, mapProjectionRequest } from '../../map';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import { resize } from '../../responsive/__fixtures__/composition';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { effectiveTC } from '../../state';
import {
  LivingAnalysisMap, PERSONAL_CURRENT_PEEK_TEST_ID, PERSONAL_PEEK_TEST_ID, PERSONAL_WORLD_MODE_CURRENT_TEST_ID, PERSONAL_WORLD_MODE_SESSION_TEST_ID,
} from '../composition/LivingAnalysisMap';
import { RuntimePhaseSurface } from '../composition/ProductRoot';
import { productLocale } from '../locale/product-locale';
import { createAnalysisLandingInbox } from '../runtime/analysis-landing';
import { harness, settle, SESSION_A, SESSION_B, snapshot, type IntegrationHarness } from '../__fixtures__/integration';

jest.setTimeout(40000);

const hidden = { includeHiddenElements: true } as const;
const LIVE_HEAD = 6;
const STEP = 1_000_000;
const THREADS = [
  { id: 'thread-a', x: '0', y: '0', establishedSp: 2, name: 'مديري', nameSource: 'GROUNDING_WORDING' as const, origin: { sessionId: SESSION_A, sp: 2 } },
  { id: 'thread-c', x: String(STEP), y: '0', establishedSp: 5, name: null },
];
const CURRENT = [
  { id: 'thread-a', home: { x: '0', y: '0' }, name: { text: 'مديري', source: 'GROUNDING_WORDING' }, origin: { sessionId: SESSION_A, sp: 2 } },
  { id: 'thread-b', home: { x: String(STEP / 2), y: '0' }, name: { text: 'My plan', source: 'USER_ALIAS' }, origin: { sessionId: SESSION_B, sp: 3 } },
];
const projection: Responder = (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  const tc = Number(params.get('tc') ?? LIVE_HEAD);
  return {
    status: 200,
    body: disclosureFixture({ depth, sessionId: SESSION_A, tc, liveHead: LIVE_HEAD, threads: THREADS.filter((t) => t.establishedSp <= tc), inspection: inspectionFromQuery((name) => params.get(name)) }),
  };
};

/** The CURRENT owner the composition builds, reached for its own focus act and its held context. */
let currentOwner: { focus(id: string): void; held(): { camera: unknown; focusThreadId: string | null } } | null = null;
jest.mock('../../cosmos/product', () => {
  const actual = jest.requireActual('../../cosmos/product');
  return {
    ...actual,
    createCurrentPersonalCosmosOwner: (options: Parameters<typeof actual.createCurrentPersonalCosmosOwner>[0]) => {
      const owner = actual.createCurrentPersonalCosmosOwner(options);
      currentOwner = { focus: (id: string) => owner.focus(actual.currentThreadMarkId(id)), held: () => owner.held() };
      return owner;
    },
  };
});

type Open = Extract<ConversationSwitchTarget, { kind: 'OPEN' }>;
const harnesses: IntegrationHarness[] = [];
afterEach(async () => {
  cleanup();
  for (const h of harnesses.splice(0)) h.dispose();
  currentOwner = null;
  await settle();
});
const flush = () => act(async () => { for (let n = 0; n < 4; n += 1) await settle(); });
const words = (node: { props: { children?: unknown } }) => (Array.isArray(node.props.children) ? node.props.children.join('') : node.props.children) as string;
const selected = (view: RenderResult, testID: string) => view.getByTestId(testID, hidden).props.accessibilityState?.selected === true;
const press = async (view: RenderResult, testID: string) => { await act(async () => { fireEvent.press(view.getByTestId(testID, hidden)); }); await flush(); };

interface Mounted { readonly h: IntegrationHarness; readonly view: RenderResult; readonly register: jest.Mock; readonly open: jest.Mock<Promise<ConversationSwitchOutcome>, [Open]> }
async function mount(options: { readonly language?: 'en' | 'ar'; readonly before?: (h: IntegrationHarness) => void; readonly outcome?: ConversationSwitchOutcome } = {}): Promise<Mounted> {
  const language = options.language ?? 'en';
  const h = await harness({ liveHead: LIVE_HEAD, projection });
  harnesses.push(h);
  h.http.on('/conversation/personal-world', () => ({ status: 200, body: { asOf: '2026-12-03T10:00:00.000Z', threads: CURRENT, relations: [] } }));
  options.before?.(h);
  const register = jest.fn();
  const open: jest.Mock<Promise<ConversationSwitchOutcome>, [Open]> = jest.fn(async (_target: Open) => options.outcome ?? 'SWITCHED');
  const view = await render(
    <LivingAnalysisMap runtime={h.ready()} locale={productLocale(language, language === 'ar' ? 'RTL' : 'LTR')} insets={{ top: 44, bottom: 34, left: 0, right: 0 }}
      fontScale={1} envelope={{ width: 390, height: 844 }} registerSheetBack={register} onOpenConversation={open} />,
  );
  await flush();
  await resize(view, 390, 844, { insetTop: 44, insetBottom: 34 });
  await flush();
  return { h, view, register, open };
}
const back = (m: Mounted) => m.register.mock.calls[m.register.mock.calls.length - 1][0] as (() => boolean) | null;
async function pressBack(m: Mounted): Promise<boolean> {
  let spent = false;
  await act(async () => { spent = back(m)?.() ?? false; });
  await flush();
  return spent;
}
const inspected = (h: IntegrationHarness) => h.ready().store.getState().inspection?.canonicalIdentity.value;
async function toCurrentFocused(view: RenderResult, id: string) {
  await press(view, PERSONAL_WORLD_MODE_CURRENT_TEST_ID);
  await act(async () => { currentOwner!.focus(id); await settle(); });
  await flush();
}

describe('E-A — the landing inbox', () => {
  it('holds one landing for one Session: peeked in place, taken once, never handed to another Session, dropped on demand', () => {
    const inbox = createAnalysisLandingInbox();
    expect(inbox.peek(SESSION_B)).toBeNull();
    inbox.put({ sessionId: SESSION_B, sp: 3, threadId: 'thread-b', back: null });
    expect(inbox.peek(SESSION_A)).toBeNull();
    expect(inbox.take(SESSION_A)).toBeNull();
    expect(inbox.peek(SESSION_B)).toMatchObject({ sp: 3, threadId: 'thread-b' });
    expect(inbox.take(SESSION_B)).toMatchObject({ sp: 3, threadId: 'thread-b' });
    expect(inbox.take(SESSION_B)).toBeNull();
    inbox.put({ sessionId: SESSION_B, sp: 3, threadId: 'thread-b', back: null });
    inbox.drop();
    expect(inbox.peek(SESSION_B)).toBeNull();
  });
});

describe('E-A — through the ONE switch seam', () => {
  function serveB(h: IntegrationHarness, refuse: boolean) {
    const sessionOf = (url: string) => url.match(/\/conversation\/sessions\/([^/?]+)/u)?.[1] ?? SESSION_A;
    h.http.on('/temporal', (request) => (refuse && sessionOf(request.url) === SESSION_B ? { status: 500, body: {} } : { status: 200, body: snapshot({ sessionId: sessionOf(request.url), liveHead: 4 }) }));
    h.http.on('/temporal/events', (request) => ({ status: 200, body: { sessionId: sessionOf(request.url), events: [] } }));
    h.http.on('/temporal/live-focus-events', (request) => ({ status: 200, body: { sessionId: sessionOf(request.url), events: [] } }));
  }
  it('the landing is held for the opened conversation (which stands on its position itself), and a failed switch drops it', async () => {
    const h = await harness();
    harnesses.push(h);
    serveB(h, false);
    const land = { sp: 3, threadId: 'thread-b', back: { camera: null, focusThreadId: 'thread-b' } };
    await expect(h.runtime.switchConversation({ kind: 'OPEN', sessionId: SESSION_B, sp: 3, land })).resolves.toBe('SWITCHED');
    await settle();
    const opened = h.ready();
    expect(opened.bundle.sessionId).toBe(SESSION_B);
    expect(opened.analysisLanding.peek(SESSION_B)).toEqual({ sessionId: SESSION_B, ...land });
    // The runtime does not commit a landing's position: the analysis it opens does, then inspects (one act each, in order).
    expect(effectiveTC(opened.store.getState())).toBe(4);
    opened.analysisLanding.drop();

    const g = await harness();
    harnesses.push(g);
    serveB(g, true);
    // The inbox is app-level: the same one every Session of this app holds.
    const inbox = g.ready().analysisLanding;
    await expect(g.runtime.switchConversation({ kind: 'OPEN', sessionId: SESSION_B, sp: 3, land })).resolves.toBe('FAILED');
    await settle();
    // Nothing is left to ride a later opening of the same conversation.
    expect(inbox.peek(SESSION_B)).toBeNull();
  });
});

describe('E-A — arriving with a landing, and D-5a Back', () => {
  it('the analysis commits the topic\'s position and inspects it there, once; Back dismisses the PEEK, then restores the CURRENT context once, then is as before', async () => {
    const m = await mount({ before: (h) => h.ready().analysisLanding.put({ sessionId: SESSION_A, sp: 2, threadId: 'thread-a', back: { camera: null, focusThreadId: 'thread-b' } }) });
    expect(effectiveTC(m.h.ready().store.getState())).toBe(2);
    expect(inspected(m.h)).toMatchObject({ family: 'THREAD', id: 'thread-a' });
    expect(m.h.ready().store.getState().history.filter((e) => e.act === 'DIRECT_JUMP')).toHaveLength(1);
    expect(m.h.ready().analysisLanding.peek(SESSION_A)).toBeNull();
    expect(selected(m.view, PERSONAL_WORLD_MODE_SESSION_TEST_ID)).toBe(true);

    expect(await pressBack(m)).toBe(true); // the PEEK
    expect(selected(m.view, PERSONAL_WORLD_MODE_SESSION_TEST_ID)).toBe(true);
    expect(await pressBack(m)).toBe(true); // the CURRENT context, restored
    expect(selected(m.view, PERSONAL_WORLD_MODE_CURRENT_TEST_ID)).toBe(true);
    expect(currentOwner!.held().focusThreadId).toBe('thread-b');
    expect(words(m.view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:name`, hidden))).toBe('My plan');
    expect(await pressBack(m)).toBe(true); // the CURRENT PEEK, its own step
    expect(await pressBack(m)).toBe(false); // nothing more here: the Analysis Back handler then returns, as before
    // The landing was carried out once: no second jump, whatever the composition re-rendered.
    expect(m.h.ready().store.getState().history.filter((e) => e.act === 'DIRECT_JUMP')).toHaveLength(1);
  });

  it('a CURRENT topic no longer served is not focused on the way back: the whole world is shown', async () => {
    const m = await mount({ before: (h) => h.ready().analysisLanding.put({ sessionId: SESSION_A, sp: 2, threadId: 'thread-a', back: { camera: null, focusThreadId: 'thread-gone' } }) });
    expect(await pressBack(m)).toBe(true);
    expect(await pressBack(m)).toBe(true);
    expect(selected(m.view, PERSONAL_WORLD_MODE_CURRENT_TEST_ID)).toBe(true);
    expect(currentOwner!.held().focusThreadId).toBeNull();
    expect(m.view.queryByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:name`, hidden)).toBeNull();
  });

  it('without a CURRENT context (a topic opened from a conversation\'s PEEK), Back is exactly as before', async () => {
    const m = await mount({ before: (h) => h.ready().analysisLanding.put({ sessionId: SESSION_A, sp: 2, threadId: 'thread-a', back: null }) });
    expect(inspected(m.h)).toMatchObject({ family: 'THREAD', id: 'thread-a' });
    expect(await pressBack(m)).toBe(true);
    expect(await pressBack(m)).toBe(false);
    expect(selected(m.view, PERSONAL_WORLD_MODE_SESSION_TEST_ID)).toBe(true);
  });

  it('in this conversation, from the CURRENT world: lands on the topic, and Back returns to the CURRENT world with its focus', async () => {
    const m = await mount();
    await toCurrentFocused(m.view, 'thread-a');
    await press(m.view, `${PERSONAL_PEEK_TEST_ID}:source`);
    expect(m.open).not.toHaveBeenCalled();
    expect(effectiveTC(m.h.ready().store.getState())).toBe(2);
    expect(inspected(m.h)).toMatchObject({ family: 'THREAD', id: 'thread-a' });
    expect(await pressBack(m)).toBe(true);
    expect(await pressBack(m)).toBe(true);
    expect(selected(m.view, PERSONAL_WORLD_MODE_CURRENT_TEST_ID)).toBe(true);
    expect(currentOwner!.held().focusThreadId).toBe('thread-a');
  });

  it('in this conversation, from its own PEEK (already in the analysis): lands where the topic began, once; Back is as before', async () => {
    const m = await mount();
    expect(effectiveTC(m.h.ready().store.getState())).toBe(LIVE_HEAD);
    await act(async () => {
      const runtime = m.h.ready();
      const request = mapProjectionRequest(runtime.store.getState());
      const derived = request === null ? null : mapInspectionContext(runtime.bundle.projection.lookup(request.sessionId, request.tc, request.depth), request);
      if (derived === null || !derived.ok) throw new Error('no inspection context');
      expect(inspectObject(runtime.store, derived.context, { family: 'THREAD', id: 'thread-a' }).outcome).toBe('APPLIED');
      await settle();
    });
    await flush();
    // The mode does not change here, so only the act itself can carry the landing.
    await press(m.view, `${PERSONAL_PEEK_TEST_ID}:source`);
    expect(m.open).not.toHaveBeenCalled();
    expect(effectiveTC(m.h.ready().store.getState())).toBe(2);
    expect(inspected(m.h)).toMatchObject({ family: 'THREAD', id: 'thread-a' });
    expect(m.h.ready().store.getState().history.filter((e) => e.act === 'DIRECT_JUMP')).toHaveLength(1);
    expect(await pressBack(m)).toBe(true); // the PEEK
    expect(await pressBack(m)).toBe(false); // no CURRENT context to restore
    expect(selected(m.view, PERSONAL_WORLD_MODE_SESSION_TEST_ID)).toBe(true);
  });

  it('a declined switch (a message being sent, a call up) is said in the approved words; nothing moves here', async () => {
    const m = await mount({ outcome: 'BUSY' });
    await toCurrentFocused(m.view, 'thread-b');
    await press(m.view, `${PERSONAL_PEEK_TEST_ID}:source`);
    expect(m.open).toHaveBeenCalledWith({ kind: 'OPEN', sessionId: SESSION_B, sp: 3, land: { sp: 3, threadId: 'thread-b', back: expect.objectContaining({ focusThreadId: 'thread-b' }) } });
    expect(words(m.view.getByTestId(`${PERSONAL_PEEK_TEST_ID}:busy`, hidden))).toBe(conversationCatalogCopy('en').busy);
    expect(effectiveTC(m.h.ready().store.getState())).toBe(LIVE_HEAD);
  });
});

describe('E-A — the first depth of a conversation opened with a landing', () => {
  const METRICS: Metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } };
  it('is the analysis (the landing waits there); without one it is the Conversation, as before', async () => {
    const h = await harness({ liveHead: LIVE_HEAD, projection });
    harnesses.push(h);
    const plain = await render(<SafeAreaProvider initialMetrics={METRICS}><RuntimePhaseSurface runtime={h.runtime} /></SafeAreaProvider>);
    await flush();
    expect(plain.queryByTestId('andeel-depth-to-analysis', hidden)).not.toBeNull();
    expect(plain.queryByTestId('andeel-analysis-return-bar', hidden)).toBeNull();
    cleanup();

    const g = await harness({ liveHead: LIVE_HEAD, projection });
    harnesses.push(g);
    g.ready().analysisLanding.put({ sessionId: SESSION_A, sp: 2, threadId: 'thread-a', back: null });
    const landed = await render(<SafeAreaProvider initialMetrics={METRICS}><RuntimePhaseSurface runtime={g.runtime} /></SafeAreaProvider>);
    await flush();
    expect(landed.queryByTestId('andeel-analysis-return-bar', hidden)).not.toBeNull();
  });
});

// ── E-B ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = (n: number) => new Date(Date.UTC(2026, 10, 30) - n * 60_000).toISOString();
/** Rows newest first: n = 0 is the newest. Row 2 has no analysis to land in; row 1 is the conversation open now. */
const rowOf = (n: number) => ({
  sessionId: n === 1 ? SESSION_A : uuid(n), latestSp: (n % 5) + 1, latestAt: at(n), title: n % 3 === 0 ? `Title ${n}` : null,
  opening: n % 3 === 1 ? `Opening ${n}` : null, covered: n !== 2,
});
function serveConversations(h: IntegrationHarness, total: number, fail: { first?: boolean } = {}) {
  const asked: string[] = [];
  let failing = fail.first === true;
  h.http.on('/conversations', (request) => {
    asked.push(request.url.replace(/^.*\/conversations/u, ''));
    if (failing) { failing = false; return { status: 503, body: {} }; }
    const params = new URL(request.url).searchParams;
    const after = params.get('afterSessionId');
    const all = Array.from({ length: total }, (_unused, n) => rowOf(n)).sort((a, b) => (a.latestAt === b.latestAt ? (a.sessionId < b.sessionId ? -1 : 1) : a.latestAt < b.latestAt ? 1 : -1));
    const from = after === null ? 0 : all.findIndex((r) => r.sessionId === after) + 1;
    const page = all.slice(from, from + 50);
    const last = page[page.length - 1];
    const next = from + 50 < all.length && last !== undefined ? { afterLatestAt: last.latestAt, afterSessionId: last.sessionId } : null;
    return { status: 200, body: { conversations: page, next } };
  });
  return asked;
}
const listed = (view: RenderResult) => view.queryAllByTestId(new RegExp(`^${PERSONAL_CURRENT_PEEK_TEST_ID}:conversation:`, 'u'), hidden);

describe('E-B — the topic\'s conversations', () => {
  it.each(['en', 'ar'] as const)('%s: newest first, a page of 50, «more» continues with the served cursor exactly, and no cap', async (language) => {
    let asked: string[] = [];
    const m = await mount({ language, before: (h) => { asked = serveConversations(h, 53); } });
    await toCurrentFocused(m.view, 'thread-b');
    expect(asked).toEqual(['']);
    expect(listed(m.view)).toHaveLength(50);
    const copy = conversationCatalogCopy(language);
    const first = listed(m.view)[0];
    expect(first.props.accessibilityLabel).toBe(`Title 0 · ${first.props.accessibilityLabel.split(' · ')[1]}`);
    // The open conversation is marked in the approved catalog word; a conversation with no title is its opening words.
    expect(m.view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:conversation:${SESSION_A}`, hidden).props.accessibilityLabel).toBe(`Opening 1 · ${copy.current}`);
    // HONOR F-1: the marker is its own line, never cut with a long name; only the name is bounded.
    const nameText = m.view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:conversation-name:${SESSION_A}`, hidden);
    const whenText = m.view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:conversation-when:${SESSION_A}`, hidden);
    expect([nameText.props.children, nameText.props.numberOfLines]).toEqual(['Opening 1', 2]);
    expect([whenText.props.children, whenText.props.numberOfLines]).toEqual([copy.current, undefined]);
    // HONOR F-2: the list keeps the PEEK words' own side inset.
    const insetOf = (testID: string) => StyleSheet.flatten(m.view.getByTestId(testID, hidden).props.style).paddingHorizontal;
    expect(insetOf(`${PERSONAL_CURRENT_PEEK_TEST_ID}:conversations`)).toBeGreaterThan(0);
    expect(insetOf(`${PERSONAL_CURRENT_PEEK_TEST_ID}:conversations`)).toBe(insetOf(PERSONAL_CURRENT_PEEK_TEST_ID));
    await press(m.view, `${PERSONAL_CURRENT_PEEK_TEST_ID}:conversations-more`);
    expect(asked).toHaveLength(2);
    const page1Last = rowOf(49);
    expect(asked[1]).toBe(`?afterLatestAt=${encodeURIComponent(page1Last.latestAt)}&afterSessionId=${encodeURIComponent(page1Last.sessionId)}`);
    expect(listed(m.view)).toHaveLength(53);
    expect(m.view.queryByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:conversations-more`, hidden)).toBeNull();
    expect(within(m.view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:conversations`, hidden)).getByText(copy.title, hidden)).toBeTruthy();
  });

  it('a conversation elsewhere lands at the topic\'s latest position there (E-A, with the CURRENT context); one with no analysis opens plainly; this one lands here', async () => {
    const m = await mount({ before: (h) => { serveConversations(h, 5); } });
    await toCurrentFocused(m.view, 'thread-b');
    const row0 = rowOf(0);
    await press(m.view, `${PERSONAL_CURRENT_PEEK_TEST_ID}:conversation:${row0.sessionId}`);
    expect(m.open).toHaveBeenLastCalledWith({ kind: 'OPEN', sessionId: row0.sessionId, sp: row0.latestSp, land: { sp: row0.latestSp, threadId: 'thread-b', back: expect.objectContaining({ focusThreadId: 'thread-b' }) } });
    await press(m.view, `${PERSONAL_CURRENT_PEEK_TEST_ID}:conversation:${rowOf(2).sessionId}`);
    expect(m.open).toHaveBeenLastCalledWith({ kind: 'OPEN', sessionId: rowOf(2).sessionId });
    expect(m.open).toHaveBeenCalledTimes(2);
    // This conversation: the topic thread-b is not in its disclosure, so the jump cannot locate it and nothing is inspected
    // that does not exist; the position is committed and the Session mode shown.
    await press(m.view, `${PERSONAL_CURRENT_PEEK_TEST_ID}:conversation:${SESSION_A}`);
    expect(m.open).toHaveBeenCalledTimes(2);
    expect(selected(m.view, PERSONAL_WORLD_MODE_SESSION_TEST_ID)).toBe(true);
    expect(effectiveTC(m.h.ready().store.getState())).toBe(rowOf(1).latestSp);
  });

  it('a page that cannot be read says so in the approved words and is asked again on «try again»', async () => {
    let asked: string[] = [];
    const m = await mount({ before: (h) => { asked = serveConversations(h, 3, { first: true }); } });
    await toCurrentFocused(m.view, 'thread-b');
    expect(words(m.view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:conversations-unavailable`, hidden))).toBe(conversationCatalogCopy('en').unavailable);
    expect(listed(m.view)).toHaveLength(0);
    await press(m.view, `${PERSONAL_CURRENT_PEEK_TEST_ID}:conversations-retry`);
    expect(asked).toEqual(['', '']);
    expect(listed(m.view)).toHaveLength(3);
  });

  it('the «more» word is the proposed CP-2 row in both languages', () => {
    expect(analysisCopy('ar').conversationsMore).toBe('المزيد');
    expect(analysisCopy('en').conversationsMore).toBe('More');
  });
});

describe('RECOVERY-01 Task 9 v1.1 — a prepared Replay part rides the SAME switch seam', () => {
  const PARTS = [{ firstTurnId: '33333333-3333-4333-8333-333333333333', lastTurnId: '44444444-4444-4444-8444-444444444444' }];
  function serve(h: IntegrationHarness, refuse: boolean) {
    const sessionOf = (url: string) => url.match(/\/conversation\/sessions\/([^/?]+)/u)?.[1] ?? SESSION_A;
    h.http.on('/temporal', (request) => (refuse && sessionOf(request.url) === SESSION_B ? { status: 500, body: {} } : { status: 200, body: snapshot({ sessionId: sessionOf(request.url), liveHead: 4 }) }));
    h.http.on('/temporal/events', (request) => ({ status: 200, body: { sessionId: sessionOf(request.url), events: [] } }));
    h.http.on('/temporal/live-focus-events', (request) => ({ status: 200, body: { sessionId: sessionOf(request.url), events: [] } }));
  }
  it('is held for the conversation it belongs to (and only that one); a failed switch drops it', async () => {
    const h = await harness();
    harnesses.push(h);
    serve(h, false);
    await expect(h.runtime.switchConversation({ kind: 'OPEN', sessionId: SESSION_B, replay: { parts: PARTS } })).resolves.toBe('SWITCHED');
    await settle();
    const opened = h.ready();
    expect(opened.bundle.sessionId).toBe(SESSION_B);
    expect(opened.preparedReplay.take(SESSION_A)).toBeNull();
    expect(opened.preparedReplay.take(SESSION_B)).toEqual({ sessionId: SESSION_B, parts: PARTS });

    const g = await harness();
    harnesses.push(g);
    serve(g, true);
    const inbox = g.ready().preparedReplay;
    await expect(g.runtime.switchConversation({ kind: 'OPEN', sessionId: SESSION_B, replay: { parts: PARTS } })).resolves.toBe('FAILED');
    await settle();
    expect(inbox.take(SESSION_B)).toBeNull();
  });
});
