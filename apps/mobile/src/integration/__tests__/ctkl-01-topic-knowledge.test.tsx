/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 — knowledge across conversations, topics and time on Task 5's components, over the
 * PRODUCTION integration runtime (record §5, §11.1, §15.7, §17.9 items 5, 6, 8, 10, 12; amendment C-2.5, C-3, C-7):
 *
 *   E-C: the PEEK of a topic of «all my topics now» carries the Readings QANDEEL holds now about it across conversations,
 *        in approved words only, walked by the served cursor (D-CTKL-14) - beside Task 5's E-B list, which is unchanged;
 *   D-CTKL-10: a Reading opens in place and offers the related Readings the walk holds; one it does not hold (another
 *        topic's) is given no row and no words;
 *   temporal v2: the live driver's knowledge revision re-reads E-C and the map's open head when - and only when - it
 *        advanced; a reply that only RECEIVED a Reading advances nothing (D-CTKL-11) and leaves no trace; a sealed
 *        position is never re-read.
 */
import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';

import { analysisCopy } from '../../analysis-language';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import { resize } from '../../responsive/__fixtures__/composition';
import type { RecordedRequest, Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { sessionPosition } from '../../state';
import { understandingCopy } from '../../understanding';
import {
  LivingAnalysisMap, PERSONAL_CURRENT_PEEK_KNOWLEDGE_TEST_ID, PERSONAL_CURRENT_PEEK_TEST_ID, PERSONAL_WORLD_MODE_CURRENT_TEST_ID,
} from '../composition/LivingAnalysisMap';
import { productLocale } from '../locale/product-locale';
import { harness, settle, SESSION_A, SESSION_B, type IntegrationHarness } from '../__fixtures__/integration';

jest.setTimeout(60000);

const hidden = { includeHiddenElements: true } as const;
const K = PERSONAL_CURRENT_PEEK_KNOWLEDGE_TEST_ID;
const LIVE_HEAD = 6;
const STEP = 1_000_000;
const TOPIC = 'thread-b';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const THREADS = [{ id: 'thread-a', x: '0', y: '0', establishedSp: 2, name: 'مديري', nameSource: 'GROUNDING_WORDING' as const, origin: { sessionId: SESSION_A, sp: 2 } }];
const CURRENT = [
  { id: 'thread-a', home: { x: '0', y: '0' }, name: { text: 'مديري', source: 'GROUNDING_WORDING' }, origin: { sessionId: SESSION_A, sp: 2 } },
  { id: TOPIC, home: { x: String(STEP / 2), y: '0' }, name: { text: 'My plan', source: 'USER_ALIAS' }, origin: { sessionId: SESSION_B, sp: 3 } },
];

/** The fixture server: the person's knowledge revision, and the topic's Readings in formation order. */
const server = { worldVersion: 1, readings: [] as Record<string, unknown>[] };
function reading(n: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: id(n), type: 'INTERPRETATION', domain: 'WORK', origin: 'QANDEEL', scope: 'USER', status: 'ACTIVE', version: 1,
    firstFormed: '2026-12-01T10:00:00.000Z', lastRevised: '2026-12-01T10:00:00.000Z', evidenceChange: 'NONE', statement: `Reading ${n}`,
    assumptions: [], disconfirmingConditions: [], appearances: [], lineage: [], evidence: [], contests: [], confidence: null, openGaps: [],
    competingReadingIds: [], relatedReadingIds: null, ...overrides,
  };
}
const projection: Responder = (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  const tc = Number(params.get('tc') ?? LIVE_HEAD);
  const body = disclosureFixture({ depth, sessionId: SESSION_A, tc, liveHead: LIVE_HEAD, threads: THREADS.filter((t) => t.establishedSp <= tc), inspection: inspectionFromQuery((name) => params.get(name)) });
  return { status: 200, body: { ...body, revision: { ...body.revision, worldVersion: server.worldVersion } } };
};
/** 0219: a page of 32 in formation order, the cursor the last Reading's key while another follows. */
const knowledge = (asked: string[]): Responder => (request: RecordedRequest) => {
  const url = new URL(request.url);
  asked.push(url.search);
  const keyOf = (index: number) => `k1.${index + 1}.${server.readings[index].id as string}`;
  const after = url.searchParams.get('after');
  const from = after === null ? 0 : server.readings.findIndex((_r, index) => keyOf(index) === after) + 1;
  const limit = Number(url.searchParams.get('limit'));
  const page = server.readings.slice(from, from + limit);
  return {
    status: 200,
    body: {
      as_of: '2026-12-05T09:00:00.000Z', thread: { id: TOPIC, name: { text: 'My plan', source: 'USER_ALIAS' }, origin: { sessionId: SESSION_B, sp: 3 } },
      sessions: [], relations: [], reading_count: server.readings.length, readings: page,
      next_after: from + limit < server.readings.length ? keyOf(from + limit - 1) : null,
    },
  };
};

let currentOwner: { focus(id: string): void } | null = null;
jest.mock('../../cosmos/product', () => {
  const actual = jest.requireActual('../../cosmos/product');
  return {
    ...actual,
    createCurrentPersonalCosmosOwner: (options: Parameters<typeof actual.createCurrentPersonalCosmosOwner>[0]) => {
      const owner = actual.createCurrentPersonalCosmosOwner(options);
      currentOwner = { focus: (threadId: string) => owner.focus(actual.currentThreadMarkId(threadId)) };
      return owner;
    },
  };
});

const harnesses: IntegrationHarness[] = [];
beforeEach(() => { Object.assign(server, { worldVersion: 1, readings: [] }); });
afterEach(async () => {
  cleanup();
  for (const h of harnesses.splice(0)) h.dispose();
  currentOwner = null;
  await settle();
});
const flush = () => act(async () => { for (let n = 0; n < 4; n += 1) await settle(); });
const words = (node: { props: { children?: unknown } }) => (Array.isArray(node.props.children) ? node.props.children.join('') : node.props.children) as string;
const press = async (view: RenderResult, testID: string) => { await act(async () => { fireEvent.press(view.getByTestId(testID, hidden)); }); await flush(); };
const rows = (view: RenderResult) => view.queryAllByTestId(new RegExp(`^${K}:reading:[^:]+$`, 'u'), hidden).map((node) => node.props.testID.split(':').pop() as string);
const projectionCalls = (h: IntegrationHarness) => h.http.calls.filter((call) => call.url.includes('/historical-projection'));
const projectionReads = (h: IntegrationHarness) => projectionCalls(h).length;

async function mount(language: 'en' | 'ar' = 'en') {
  const h = await harness({ liveHead: LIVE_HEAD, projection });
  harnesses.push(h);
  h.http.setWorldVersion(server.worldVersion);
  h.http.on('/conversation/personal-world', () => ({ status: 200, body: { asOf: '2026-12-05T09:00:00.000Z', threads: CURRENT, relations: [] } }));
  const asked: string[] = [];
  h.http.on('/knowledge', knowledge(asked));
  const view = await render(
    <LivingAnalysisMap runtime={h.ready()} locale={productLocale(language, language === 'ar' ? 'RTL' : 'LTR')} insets={{ top: 44, bottom: 34, left: 0, right: 0 }}
      fontScale={1} envelope={{ width: 390, height: 844 }} registerSheetBack={jest.fn()} />,
  );
  await flush();
  await resize(view, 390, 844, { insetTop: 44, insetBottom: 34 });
  await flush();
  return { h, view, asked };
}
async function focusTopic(view: RenderResult) {
  await press(view, PERSONAL_WORLD_MODE_CURRENT_TEST_ID);
  await act(async () => { currentOwner!.focus(TOPIC); await settle(); });
  await flush();
}
/** One live-driver catch-up, as the app's foreground gives it; then the driver is left idle (no timer stays armed). */
async function catchUp(h: IntegrationHarness) {
  await act(async () => { h.foreground.set('ACTIVE'); await settle(); });
  await flush();
  await act(async () => { h.foreground.set('INACTIVE'); await settle(); });
}

describe('E-C — a topic\'s knowledge across conversations, in the CURRENT PEEK', () => {
  it.each(['en', 'ar'] as const)('%s: the Readings in approved words only - statement, the withheld line, «no longer current» - beside E-B', async (language) => {
    server.readings = [reading(1), reading(2, { evidenceChange: 'REVIEW_PENDING', statement: null }), reading(3, { status: 'RETIRED' })];
    const { view, asked } = await mount(language);
    await focusTopic(view);
    expect(asked).toEqual(['?limit=32']);
    expect(rows(view)).toEqual([id(1), id(2), id(3)]);
    const copy = analysisCopy(language);
    expect(view.getByTestId(`${K}:reading:${id(1)}`, hidden).props.accessibilityLabel).toBe(`${copy.family.READING} · Reading 1`);
    expect(words(view.getByTestId(`${K}:reading:${id(2)}:words`, hidden))).toBe(understandingCopy(language).evidenceChange.REVIEW_PENDING);
    expect(words(view.getByTestId(`${K}:reading:${id(3)}:qualifier`, hidden))).toBe(copy.readingWords.noLongerCurrent);
    // Task 5's E-B list is still there, unchanged, and E-C sits after it.
    expect(view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:conversations`, hidden)).toBeTruthy();
  });

  it('pages by the served cursor exactly («المزيد» / More), never asks a page unasked, and ends where the server says', async () => {
    server.readings = Array.from({ length: 40 }, (_unused, n) => reading(n + 1));
    const { view, asked } = await mount();
    await focusTopic(view);
    expect(rows(view)).toHaveLength(32);
    expect(asked).toEqual(['?limit=32']);
    expect(view.getByTestId(`${K}:more`, hidden).props.accessibilityLabel).toBe(analysisCopy('en').conversationsMore);
    await press(view, `${K}:more`);
    expect(asked).toEqual(['?limit=32', `?limit=32&after=${encodeURIComponent(`k1.32.${id(32)}`)}`]);
    expect(rows(view)).toHaveLength(40);
    expect(view.queryByTestId(`${K}:more`, hidden)).toBeNull();
  });

  it('a page that cannot be read offers «try again» (the E-B row) and says nothing else; the retry reads it', async () => {
    server.readings = [reading(1)];
    const { h, view } = await mount();
    let failing = true;
    const ok = knowledge([]);
    h.http.on('/knowledge', (request) => (failing ? { status: 503, body: {} } : ok(request)));
    await focusTopic(view);
    expect(rows(view)).toEqual([]);
    expect(view.getByTestId(`${K}:retry`, hidden).props.accessibilityLabel).toBe('Try again');
    failing = false;
    await press(view, `${K}:retry`);
    expect(rows(view)).toEqual([id(1)]);
  });
});

describe('D-CTKL-10 — from a Reading to its related Readings', () => {
  it('a Reading opens in place with the related Readings the walk holds; another topic\'s is given no row; choosing one opens it', async () => {
    server.readings = [
      reading(1, { relatedReadingIds: [id(3), id(99)], openGaps: [{ id: id(90), informationNeeded: null, whyItMatters: null }] }),
      reading(2), reading(3, { relatedReadingIds: [id(2)] }),
    ];
    const { view } = await mount();
    await focusTopic(view);
    expect(view.queryByTestId(`${K}:related:${id(1)}`, hidden)).toBeNull();
    await press(view, `${K}:reading:${id(1)}`);
    expect(view.getByTestId(`${K}:reading:${id(1)}`, hidden).props.accessibilityState).toEqual({ expanded: true });
    // Its open gap is said in Task 5's approved words (never its planning text).
    expect(words(view.getByTestId(`${K}:unclear:${id(1)}`, hidden))).toBe(analysisCopy('en').readingWords.notYetClear);
    const related = view.queryAllByTestId(new RegExp(`^${K}:related:${id(1)}:[^:]+$`, 'u'), hidden).map((node) => node.props.testID.split(':').pop());
    // id(99) is a Reading of another topic: nothing is drawn or said for it.
    expect(related).toEqual([id(3)]);
    expect(view.queryByText(id(99), hidden)).toBeNull();
    await press(view, `${K}:related:${id(1)}:${id(3)}`);
    expect(view.getByTestId(`${K}:reading:${id(3)}`, hidden).props.accessibilityState).toEqual({ expanded: true });
    expect(view.getByTestId(`${K}:reading:${id(1)}`, hidden).props.accessibilityState).toEqual({ expanded: false });
    expect(view.queryAllByTestId(new RegExp(`^${K}:related:${id(3)}:[^:]+$`, 'u'), hidden).map((node) => node.props.testID.split(':').pop())).toEqual([id(2)]);
  });
});

describe('temporal v2 — knowledge re-read only on a development (record §7 item 11; D-CTKL-11)', () => {
  it('E-C is read again when the driver delivers a newer revision - a Reading formed meanwhile appears; a quiet catch-up reads nothing', async () => {
    server.readings = [reading(1)];
    const { h, view, asked } = await mount();
    await catchUp(h); // the driver learns the revision (1)
    await focusTopic(view);
    expect(asked).toEqual(['?limit=32']);
    // A reply that only received Reading 1 writes no clock: the revision is unchanged, nothing is read, nothing shown.
    await catchUp(h);
    expect(asked).toHaveLength(1);
    // A development: Reading 2 forms in another conversation and the person's knowledge revision advances.
    server.readings.push(reading(2));
    server.worldVersion = 2;
    h.http.setWorldVersion(2);
    await catchUp(h);
    expect(asked).toEqual(['?limit=32', '?limit=32']);
    expect(rows(view)).toEqual([id(1), id(2)]);
  });

  it('the map re-reads the open head it follows when the revision advanced, not when it did not, and never a sealed position', async () => {
    const { h } = await mount();
    await catchUp(h);
    const quiet = projectionReads(h);
    await catchUp(h);
    expect(projectionReads(h)).toBe(quiet);
    server.worldVersion = 2;
    h.http.setWorldVersion(2);
    await catchUp(h);
    // The open head re-read at the newer revision; the cache then drops the open head of every other held rung, and each is
    // asked once more (MAP-RECOVERY-01 M2) - every rung once, none twice, and the viewpoint's own rung among them.
    const depths = projectionCalls(h).slice(quiet).map((call) => new URL(call.url).searchParams.get('depth'));
    expect(depths.length).toBeGreaterThan(0);
    expect(new Set(depths).size).toBe(depths.length);
    expect(depths[0]).toBe('WORLD');
    // Pinned at an earlier (sealed) position: a newer revision re-reads nothing there.
    await act(async () => { expect(h.ready().store.dispatch({ type: 'COMMIT_MOMENT', moment: sessionPosition(4) }).outcome).toBe('APPLIED'); await settle(); });
    await flush();
    const pinned = projectionReads(h);
    server.worldVersion = 3;
    h.http.setWorldVersion(3);
    await catchUp(h);
    expect(projectionReads(h)).toBe(pinned);
  });
});
