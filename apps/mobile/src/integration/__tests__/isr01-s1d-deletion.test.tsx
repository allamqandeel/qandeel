/**
 * ISR-01 S1-D — deleting a topic and a Reading, over the PRODUCTION integration runtime, in the PEEK of a topic of «all my
 * topics now» (the topic page) and in an opened Reading of its knowledge (the Reading view):
 *
 *   confirmed → ONE POST /understanding/deletions/{topics|readings}/:id with a command id → the item leaves the screen
 *               and is not drawn again; the worlds are read again;
 *   cancelled → nothing is sent, the item stays;
 *   failed    → the neutral refusal, the item stays, and «Try again» sends the SAME command.
 *
 * Synthetic data only.
 */
import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';

import { understandingDeletionCopy } from '../../conversation';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import { resize } from '../../responsive/__fixtures__/composition';
import type { RecordedRequest, Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import {
  LivingAnalysisMap, PERSONAL_CURRENT_PEEK_DELETE_TEST_ID, PERSONAL_CURRENT_PEEK_KNOWLEDGE_TEST_ID, PERSONAL_CURRENT_PEEK_TEST_ID,
  PERSONAL_WORLD_MODE_CURRENT_TEST_ID,
} from '../composition/LivingAnalysisMap';
import { productLocale } from '../locale/product-locale';
import { harness, settle, SESSION_A, SESSION_B, type IntegrationHarness } from '../__fixtures__/integration';

jest.setTimeout(60000);

const hidden = { includeHiddenElements: true } as const;
const K = PERSONAL_CURRENT_PEEK_KNOWLEDGE_TEST_ID;
const D = PERSONAL_CURRENT_PEEK_DELETE_TEST_ID;
const LIVE_HEAD = 6;
const TOPIC = 'thread-b';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const THREADS = [{ id: 'thread-a', x: '0', y: '0', establishedSp: 2, name: 'Synthetic A', nameSource: 'GROUNDING_WORDING' as const, origin: { sessionId: SESSION_A, sp: 2 } }];
const CURRENT = [
  { id: 'thread-a', home: { x: '0', y: '0' }, name: { text: 'Synthetic A', source: 'GROUNDING_WORDING' }, origin: { sessionId: SESSION_A, sp: 2 } },
  { id: TOPIC, home: { x: '500000', y: '0' }, name: { text: 'Synthetic plan', source: 'USER_ALIAS' }, origin: { sessionId: SESSION_B, sp: 3 } },
];

/** The fixture server: the person's topics and the topic's Readings, minus what was deleted; how deletions are answered. */
const server = {
  readings: [] as Record<string, unknown>[],
  deleted: new Set<string>(),
  answers: [] as { status: number; body: unknown }[],
};
function reading(n: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: id(n), type: 'INTERPRETATION', domain: 'WORK', origin: 'QANDEEL', scope: 'USER', status: 'ACTIVE', version: 1,
    firstFormed: '2026-12-01T10:00:00.000Z', lastRevised: '2026-12-01T10:00:00.000Z', evidenceChange: 'NONE', statement: `Synthetic reading ${n}`,
    assumptions: [], disconfirmingConditions: [], appearances: [], lineage: [], evidence: [], contests: [], confidence: null, openGaps: [],
    competingReadingIds: [], relatedReadingIds: null, ...overrides,
  };
}
const projection: Responder = (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  const tc = Number(params.get('tc') ?? LIVE_HEAD);
  return { status: 200, body: disclosureFixture({ depth, sessionId: SESSION_A, tc, liveHead: LIVE_HEAD, threads: THREADS.filter((t) => t.establishedSp <= tc), inspection: inspectionFromQuery((name) => params.get(name)) }) };
};
const knowledge: Responder = () => {
  const readings = server.readings.filter((r) => !server.deleted.has(r.id as string));
  return {
    status: 200,
    body: {
      as_of: '2026-12-15T09:00:00.000Z', thread: { id: TOPIC, name: { text: 'Synthetic plan', source: 'USER_ALIAS' }, origin: { sessionId: SESSION_B, sp: 3 } },
      sessions: [], relations: [], reading_count: readings.length, readings, next_after: null,
    },
  };
};
const deletions: Responder = (request: RecordedRequest) => {
  const answer = server.answers.shift() ?? { status: 200, body: { outcome: 'DELETED' } };
  if (answer.status === 200) server.deleted.add(decodeURIComponent(new URL(request.url).pathname.split('/').pop() as string));
  return answer;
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
beforeEach(() => { Object.assign(server, { readings: [], deleted: new Set<string>(), answers: [] }); });
afterEach(async () => {
  cleanup();
  for (const h of harnesses.splice(0)) h.dispose();
  currentOwner = null;
  await settle();
});
const flush = () => act(async () => { for (let n = 0; n < 4; n += 1) await settle(); });
const press = async (view: RenderResult, testID: string) => { await act(async () => { fireEvent.press(view.getByTestId(testID, hidden)); }); await flush(); };
const words = (view: RenderResult, testID: string) => view.getByTestId(testID, hidden).props.children as string;
const rows = (view: RenderResult) => view.queryAllByTestId(new RegExp(`^${K}:reading:[^:]+$`, 'u'), hidden).map((node) => node.props.testID.split(':').pop() as string);
const deletionCalls = (h: IntegrationHarness) => h.http.calls.filter((call) => call.url.includes('/understanding/deletions/'));

async function mount(language: 'en' | 'ar' = 'en') {
  const h = await harness({ liveHead: LIVE_HEAD, projection });
  harnesses.push(h);
  h.http.on('/conversation/personal-world', () => ({ status: 200, body: { asOf: '2026-12-15T09:00:00.000Z', threads: CURRENT.filter((t) => !server.deleted.has(t.id)), relations: [] } }));
  h.http.on('/knowledge', knowledge);
  h.http.on('/understanding/deletions/', deletions);
  const view = await render(
    <LivingAnalysisMap runtime={h.ready()} locale={productLocale(language, language === 'ar' ? 'RTL' : 'LTR')} insets={{ top: 44, bottom: 34, left: 0, right: 0 }}
      fontScale={1} envelope={{ width: 390, height: 844 }} registerSheetBack={jest.fn()} />,
  );
  await flush();
  await resize(view, 390, 844, { insetTop: 44, insetBottom: 34 });
  await flush();
  await press(view, PERSONAL_WORLD_MODE_CURRENT_TEST_ID);
  await act(async () => { currentOwner!.focus(TOPIC); await settle(); });
  await flush();
  return { h, view };
}

describe('ISR-01 S1-D — delete a topic from its page', () => {
  it.each(['ar', 'en'] as const)('%s: ask → confirm → ONE POST with a command id → the topic leaves; the worlds are read again', async (language) => {
    const copy = understandingDeletionCopy(language);
    const { h, view } = await mount(language);
    expect(view.getByTestId(PERSONAL_CURRENT_PEEK_TEST_ID, hidden)).toBeTruthy();
    expect(view.getByTestId(`${D}:ask`, hidden).props.accessibilityLabel).toBe(copy.deleteTopic);
    await press(view, `${D}:ask`);
    expect(deletionCalls(h)).toEqual([]);
    expect(words(view, `${D}:explanation`)).toBe(copy.deleteTopicConfirm);
    expect(view.getByTestId(`${D}:confirm`, hidden).props.accessibilityLabel).toBe(copy.confirm);
    expect(view.getByTestId(`${D}:cancel`, hidden).props.accessibilityLabel).toBe(copy.cancel);
    const worldReads = h.http.matching('/conversation/personal-world').length;
    const projectionReads = h.http.matching('/historical-projection').length;
    await press(view, `${D}:confirm`);
    const calls = deletionCalls(h);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('POST');
    expect(new URL(calls[0].url).pathname.endsWith(`/understanding/deletions/topics/${TOPIC}`)).toBe(true);
    expect(JSON.parse(calls[0].body as string).commandId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    expect(view.queryByTestId(PERSONAL_CURRENT_PEEK_TEST_ID, hidden)).toBeNull();
    expect(h.http.matching('/conversation/personal-world').length).toBeGreaterThan(worldReads);
    expect(h.http.matching('/historical-projection').length).toBeGreaterThan(projectionReads);
  });

  it('cancel sends nothing and the topic stays', async () => {
    const { h, view } = await mount();
    await press(view, `${D}:ask`);
    await press(view, `${D}:cancel`);
    expect(deletionCalls(h)).toEqual([]);
    expect(view.queryByTestId(`${D}:confirm`, hidden)).toBeNull();
    expect(view.getByTestId(PERSONAL_CURRENT_PEEK_TEST_ID, hidden)).toBeTruthy();
  });

  it('a failure says the neutral refusal and the topic stays; «Try again» sends the SAME command', async () => {
    const copy = understandingDeletionCopy('en');
    server.answers = [{ status: 503, body: { outcome: 'UNAVAILABLE' } }];
    const { h, view } = await mount();
    await press(view, `${D}:ask`);
    await press(view, `${D}:confirm`);
    expect(words(view, `${D}:failed`)).toBe(copy.failed);
    expect(view.getByTestId(PERSONAL_CURRENT_PEEK_TEST_ID, hidden)).toBeTruthy();
    expect(view.getByTestId(`${D}:confirm`, hidden).props.accessibilityLabel).toBe(copy.tryAgain);
    await press(view, `${D}:confirm`);
    const commands = deletionCalls(h).map((call) => JSON.parse(call.body as string).commandId as string);
    expect(commands).toHaveLength(2);
    expect(commands[1]).toBe(commands[0]);
    expect(view.queryByTestId(PERSONAL_CURRENT_PEEK_TEST_ID, hidden)).toBeNull();
  });
});

describe('ISR-01 S1-D — delete a Reading from its view', () => {
  it.each(['ar', 'en'] as const)('%s: an opened Reading asks → confirm → ONE POST → its row and every related row naming it leave', async (language) => {
    const copy = understandingDeletionCopy(language);
    server.readings = [reading(1), reading(2, { relatedReadingIds: [id(1)] })];
    const { h, view } = await mount(language);
    expect(rows(view)).toEqual([id(1), id(2)]);
    // Only an opened Reading offers it.
    expect(view.queryByTestId(`${K}:delete:${id(1)}:ask`, hidden)).toBeNull();
    await press(view, `${K}:reading:${id(1)}`);
    expect(view.getByTestId(`${K}:delete:${id(1)}:ask`, hidden).props.accessibilityLabel).toBe(copy.deleteReading);
    await press(view, `${K}:delete:${id(1)}:ask`);
    expect(words(view, `${K}:delete:${id(1)}:explanation`)).toBe(copy.deleteReadingConfirm);
    expect(deletionCalls(h)).toEqual([]);
    await press(view, `${K}:delete:${id(1)}:confirm`);
    const calls = deletionCalls(h);
    expect(calls).toHaveLength(1);
    expect(new URL(calls[0].url).pathname.endsWith(`/understanding/deletions/readings/${id(1)}`)).toBe(true);
    expect(rows(view)).toEqual([id(2)]);
    // Reading 2 named Reading 1 as related: opened now, it offers no row for it.
    await press(view, `${K}:reading:${id(2)}`);
    expect(view.queryByTestId(`${K}:related:${id(2)}:${id(1)}`, hidden)).toBeNull();
  });

  it('cancel sends nothing; a failure keeps the Reading and the retry is the SAME command', async () => {
    const copy = understandingDeletionCopy('en');
    server.readings = [reading(1)];
    server.answers = [{ status: 503, body: { outcome: 'UNAVAILABLE' } }];
    const { h, view } = await mount();
    await press(view, `${K}:reading:${id(1)}`);
    await press(view, `${K}:delete:${id(1)}:ask`);
    await press(view, `${K}:delete:${id(1)}:cancel`);
    expect(deletionCalls(h)).toEqual([]);
    await press(view, `${K}:delete:${id(1)}:ask`);
    await press(view, `${K}:delete:${id(1)}:confirm`);
    expect(words(view, `${K}:delete:${id(1)}:failed`)).toBe(copy.failed);
    expect(rows(view)).toEqual([id(1)]);
    await press(view, `${K}:delete:${id(1)}:confirm`);
    const commands = deletionCalls(h).map((call) => JSON.parse(call.body as string).commandId as string);
    expect(commands).toHaveLength(2);
    expect(commands[1]).toBe(commands[0]);
    expect(rows(view)).toEqual([]);
  });
});
