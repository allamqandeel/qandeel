/**
 * MAP-RECOVERY-01 M4 — a topic's name, and a rename, reach every place the person meets that topic (QRE-01 P15).
 *
 * The real `LivingAnalysisMap` over the real bootstrapped runtime, with a fixture server that serves the 0210 precedence
 * (`USER_ALIAS > QANDEEL_NAME > GROUNDING_WORDING > NONE`) and learns an alias only through the ONE alias seam:
 *  - QANDEEL's own name is said as QANDEEL's suggestion (AR «اسم اقترحه قنديل» / EN "Suggested by QANDEEL"); once the person
 *    names the topic, their name wins and is said as their choice;
 *  - a rename made in «all my topics» reaches this conversation's map without any other trigger (before: only the current
 *    world was re-read, and the conversation's map kept the old name);
 *  - a rename reaches a position the map already held (a name is current, not positional: before, a held disclosure of an
 *    earlier position kept the old name until it was evicted for another reason);
 *  - every name shown is the server's, never a local echo.
 */
import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';

import { analysisCopy } from '../../analysis-language';
import { inspectObject, mapInspectionContext, mapProjectionRequest, type MapInspectionContext } from '../../map';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import { resize } from '../../responsive/__fixtures__/composition';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { effectiveTC, sessionPosition } from '../../state';
import { LivingAnalysisMap, PERSONAL_CURRENT_PEEK_TEST_ID, PERSONAL_PEEK_TEST_ID, PERSONAL_WORLD_MODE_CURRENT_TEST_ID, PERSONAL_WORLD_MODE_SESSION_TEST_ID } from '../composition/LivingAnalysisMap';
import { productLocale } from '../locale/product-locale';
import { harness, settle, SESSION_A, type IntegrationHarness } from '../__fixtures__/integration';

jest.setTimeout(30000);

const hidden = { includeHiddenElements: true } as const;
const LIVE_HEAD = 6;
const STEP = 1_000_000;

/** `thread-a` carries QANDEEL's own name (established at SP 2), `thread-b` only the grounding wording (SP 4). */
const THREADS = [
  { id: 'thread-a', x: '0', y: '0', establishedSp: 2, name: 'Work and the manager', nameSource: 'QANDEEL_NAME' as const, origin: { sessionId: SESSION_A, sp: 2 } },
  { id: 'thread-b', x: String(STEP), y: '0', establishedSp: 4, name: 'مديري', nameSource: 'GROUNDING_WORDING' as const, origin: { sessionId: SESSION_A, sp: 4 } },
];
/** What the server learned through the alias seam: the alias then wins over every other source, at every position. */
const learned = new Map<string, string>();
const served = (tc: number) => THREADS
  .filter((t) => t.establishedSp <= tc)
  .map((t) => (learned.has(t.id) ? { ...t, name: learned.get(t.id)!, nameSource: 'USER_ALIAS' as const } : t));
const currentServed = () => served(LIVE_HEAD).map((t) => ({ id: t.id, home: { x: t.x, y: t.y }, name: { text: t.name, source: t.nameSource }, origin: t.origin }));

const projection: Responder = (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  const tc = Number(params.get('tc') ?? LIVE_HEAD);
  const inspection = inspectionFromQuery((name) => params.get(name));
  return { status: 200, body: disclosureFixture({ depth, sessionId: SESSION_A, tc, liveHead: LIVE_HEAD, threads: served(tc), inspection }) };
};

const harnesses: IntegrationHarness[] = [];
afterEach(async () => {
  learned.clear();
  cleanup();
  for (const h of harnesses.splice(0)) h.dispose();
  await settle();
});

const INSETS = { top: 44, bottom: 34, left: 0, right: 0 };
async function mount(language: 'en' | 'ar' = 'en') {
  const h = await harness({ liveHead: LIVE_HEAD, projection });
  harnesses.push(h);
  h.http.on('/conversation/personal-world', () => ({ status: 200, body: { asOf: '2026-12-02T10:00:00.000Z', threads: currentServed(), relations: [] } }));
  const onAlias = jest.fn<Promise<boolean>, [string, string]>(async (threadId, alias) => { learned.set(threadId, alias.trim()); return true; });
  const view = await render(
    <LivingAnalysisMap runtime={h.ready()} locale={productLocale(language, language === 'ar' ? 'RTL' : 'LTR')} insets={INSETS}
        fontScale={1} envelope={{ width: 390, height: 844 }} registerSheetBack={jest.fn()} onAlias={onAlias} onOpenConversation={jest.fn()} />,
  );
  await act(async () => { await settle(); });
  await resize(view, 390, 844, { insetTop: 44, insetBottom: 34 });
  await act(async () => { await settle(); });
  return { h, view, onAlias };
}

const flush = () => act(async () => { for (let n = 0; n < 4; n += 1) await settle(); });
const words = (node: { props: { children?: unknown } }) => (Array.isArray(node.props.children) ? node.props.children.join('') : node.props.children) as string;
const press = async (view: RenderResult, testID: string) => { await act(async () => { fireEvent.press(view.getByTestId(testID, hidden)); }); await flush(); };

function context(h: IntegrationHarness): MapInspectionContext {
  const request = mapProjectionRequest(h.ready().store.getState())!;
  const derived = mapInspectionContext(h.ready().bundle.projection.lookup(request.sessionId, request.tc, request.depth), request);
  if (!derived.ok) throw new Error('no inspection context');
  return derived.context;
}
async function inspectThread(h: IntegrationHarness, id: string) {
  await act(async () => { expect(inspectObject(h.ready().store, context(h), { family: 'THREAD', id }).outcome).toBe('APPLIED'); await settle(); });
  await flush();
}
async function rename(view: RenderResult, alias: string) {
  await press(view, `${PERSONAL_PEEK_TEST_ID}:name-edit`);
  await act(async () => { fireEvent.changeText(view.getByTestId(`${PERSONAL_PEEK_TEST_ID}:name-field`, hidden), alias); });
  await press(view, `${PERSONAL_PEEK_TEST_ID}:name-save`);
}
/** The name a HELD disclosure of this Session gives a topic at (tc, depth), or undefined when that read is not held. */
function heldName(h: IntegrationHarness, tc: number, id: string, depth: HistoricalSemanticDepth = 'WORLD') {
  const entry = h.ready().bundle.projection.lookup(SESSION_A, sessionPosition(tc), depth);
  return entry.status === 'FETCHED' ? entry.value.world.threads.find((t) => t.id === id)?.name : undefined;
}

let currentOwnerFocus: (id: string) => void = () => { throw new Error('no current owner'); };
jest.mock('../../cosmos/product', () => {
  const actual = jest.requireActual('../../cosmos/product');
  return {
    ...actual,
    createCurrentPersonalCosmosOwner: (options: Parameters<typeof actual.createCurrentPersonalCosmosOwner>[0]) => {
      const owner = actual.createCurrentPersonalCosmosOwner(options);
      currentOwnerFocus = (id) => owner.focus(actual.currentThreadMarkId(id));
      return owner;
    },
  };
});

describe('MAP-RECOVERY-01 M4: QANDEEL\'s name, and the person\'s rename over it', () => {
  it.each(['en', 'ar'] as const)('%s: QANDEEL\'s name is said as its suggestion; once the person names the topic, their name wins and is said as their choice', async (language) => {
    const copy = analysisCopy(language);
    expect(copy.topicNameByQandeel).toBe(language === 'ar' ? 'اسم اقترحه قنديل' : 'Suggested by QANDEEL');
    const { h, view, onAlias } = await mount(language);
    await inspectThread(h, 'thread-a');
    expect(words(view.getByTestId(`${PERSONAL_PEEK_TEST_ID}:name`, hidden))).toBe('Work and the manager');
    expect(words(view.getByTestId(`${PERSONAL_PEEK_TEST_ID}:name-hint`, hidden))).toBe(copy.topicNameByQandeel);

    await rename(view, '  العمل  ');
    expect(onAlias).toHaveBeenCalledWith('thread-a', '  العمل  ');
    expect(words(view.getByTestId(`${PERSONAL_PEEK_TEST_ID}:name`, hidden))).toBe('العمل');
    expect(words(view.getByTestId(`${PERSONAL_PEEK_TEST_ID}:name-hint`, hidden))).toBe(copy.topicNameYours);
    // Every rung of the viewpoint carries the server's name — the map's labels read WORLD, the PEEK the inspected read.
    for (const depth of ['WORLD', 'THREAD', 'SESSION', 'ANALYTICAL_OBJECT', 'SOURCE_PROVENANCE'] as const) {
      expect(heldName(h, LIVE_HEAD, 'thread-a', depth)).toEqual({ text: 'العمل', source: 'USER_ALIAS' });
    }
    // The other topic is untouched.
    expect(heldName(h, LIVE_HEAD, 'thread-b')).toEqual({ text: 'مديري', source: 'GROUNDING_WORDING' });
  });

  it('a rename in «all my topics» reaches this conversation\'s map without any other trigger', async () => {
    const copy = analysisCopy('en');
    const { h, view } = await mount('en');
    expect(heldName(h, LIVE_HEAD, 'thread-a')).toEqual({ text: 'Work and the manager', source: 'QANDEEL_NAME' });
    await press(view, PERSONAL_WORLD_MODE_CURRENT_TEST_ID);
    await act(async () => { currentOwnerFocus('thread-a'); await settle(); });
    await flush();
    expect(words(view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:name-hint`, hidden))).toBe(copy.topicNameByQandeel);

    await rename(view, 'Work');
    expect(words(view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:name`, hidden))).toBe('Work');
    expect(words(view.getByTestId(`${PERSONAL_CURRENT_PEEK_TEST_ID}:name-hint`, hidden))).toBe(copy.topicNameYours);
    // BEFORE MAP-RECOVERY-01: only the current world was re-read; this conversation's map kept QANDEEL's name.
    expect(heldName(h, LIVE_HEAD, 'thread-a')).toEqual({ text: 'Work', source: 'USER_ALIAS' });

    await press(view, PERSONAL_WORLD_MODE_SESSION_TEST_ID);
    await inspectThread(h, 'thread-a');
    expect(words(view.getByTestId(`${PERSONAL_PEEK_TEST_ID}:name`, hidden))).toBe('Work');
  });

  it('a rename reaches a position the map already held: an earlier moment re-asked shows the new name, never the old', async () => {
    const { h, view } = await mount('en');
    // The person looked at SP 4 earlier (its sealed disclosure is held), then returned to the live conversation.
    await act(async () => { expect(h.ready().store.dispatch({ type: 'COMMIT_MOMENT', moment: sessionPosition(4) }).outcome).toBe('APPLIED'); await settle(); });
    await flush();
    expect(heldName(h, 4, 'thread-a')).toEqual({ text: 'Work and the manager', source: 'QANDEEL_NAME' });
    await act(async () => { expect(h.ready().store.dispatch({ type: 'COMMIT_LIVE_EDGE' }).outcome).toBe('APPLIED'); await settle(); });
    await flush();
    expect(effectiveTC(h.ready().store.getState())).toBe(LIVE_HEAD);

    await inspectThread(h, 'thread-a');
    await rename(view, 'Work');
    // BEFORE MAP-RECOVERY-01: SP 4's held disclosure kept QANDEEL's name for as long as it stayed in the cache.
    expect(heldName(h, 4, 'thread-a')).toBeUndefined();

    await act(async () => { expect(h.ready().store.dispatch({ type: 'COMMIT_MOMENT', moment: sessionPosition(4) }).outcome).toBe('APPLIED'); await settle(); });
    await flush();
    expect(heldName(h, 4, 'thread-a')).toEqual({ text: 'Work', source: 'USER_ALIAS' });
    // No hindsight: SP 4 still holds only what was established by SP 4.
    expect(h.ready().bundle.projection.lookup(SESSION_A, sessionPosition(4), 'WORLD').status).toBe('FETCHED');
  });

  it('a refused rename changes nothing anywhere: no re-read, no forgetting', async () => {
    const { h, view, onAlias } = await mount('en');
    onAlias.mockResolvedValueOnce(false);
    await inspectThread(h, 'thread-a');
    const before = h.http.calls.length;
    await rename(view, 'x');
    expect(h.http.calls.length).toBe(before);
    expect(heldName(h, LIVE_HEAD, 'thread-a')).toEqual({ text: 'Work and the manager', source: 'QANDEEL_NAME' });
  });
});
