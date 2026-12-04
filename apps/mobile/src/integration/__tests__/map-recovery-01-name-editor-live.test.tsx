/**
 * MAP-RECOVERY-01 FIX-3 (HONOR, 2026-12-02) — naming a topic DURING a live call.
 *
 * Over the PRODUCTION integration runtime, with a fixture server whose answers can be held back: the person opens the
 * topic-name editor in the conversation's PEEK and types; QANDEEL commits the next message (a Live Head advance, FOLLOW_LIVE)
 * and the new position's reads are on their way. The editor, the draft and the keyboard stay with the SAME inspected topic
 * across that wait, and Save still sends the draft through the ONE alias seam. Before the fix the acts unmounted for the
 * wait: the draft was lost and Android kept a keyboard with no field (a number pad). An editor that does leave while open
 * (another subject) closes the keyboard.
 */
import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { Keyboard } from 'react-native';

import { inspectObject, mapInspectionContext, mapProjectionRequest } from '../../map';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import { resize } from '../../responsive/__fixtures__/composition';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { sessionPosition } from '../../state';
import { LivingAnalysisMap, PERSONAL_PEEK_TEST_ID } from '../composition/LivingAnalysisMap';
import { productLocale } from '../locale/product-locale';
import { harness, settle, SESSION_A, type IntegrationHarness } from '../__fixtures__/integration';

jest.setTimeout(30000);

const hidden = { includeHiddenElements: true } as const;
const STEP = 1_000_000;
const FIELD = `${PERSONAL_PEEK_TEST_ID}:name-field`;

const server = { liveHead: 6, held: null as Promise<void> | null, release: () => undefined as void };
function holdAnswers() { server.held = new Promise<void>((resolve) => { server.release = () => { server.held = null; resolve(); }; }); }
const THREADS = [
  { id: 'thread-a', x: '0', y: '0', establishedSp: 2, name: 'السفر', nameSource: 'GROUNDING_WORDING' as const, origin: { sessionId: SESSION_A, sp: 2 } },
  { id: 'thread-b', x: String(STEP), y: '0', establishedSp: 4, name: 'العمل', nameSource: 'GROUNDING_WORDING' as const, origin: { sessionId: SESSION_A, sp: 4 } },
];
const projection: Responder = async (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  if (server.held !== null) await server.held;
  return {
    status: 200,
    body: disclosureFixture({ depth, sessionId: SESSION_A, tc: Number(params.get('tc') ?? server.liveHead), liveHead: server.liveHead, threads: THREADS, inspection: inspectionFromQuery((name) => params.get(name)) }),
  };
};

const harnesses: IntegrationHarness[] = [];
beforeEach(() => { Object.assign(server, { liveHead: 6, held: null }); });
afterEach(async () => {
  server.release();
  jest.restoreAllMocks();
  cleanup();
  for (const h of harnesses.splice(0)) h.dispose();
  await settle();
});

const flush = () => act(async () => { for (let n = 0; n < 4; n += 1) await settle(); });

async function mount(): Promise<{ h: IntegrationHarness; view: RenderResult; onAlias: jest.Mock<Promise<boolean>, [string, string]> }> {
  const h = await harness({ liveHead: server.liveHead, projection });
  harnesses.push(h);
  const onAlias = jest.fn<Promise<boolean>, [string, string]>(async () => true);
  const view = await render(
    <LivingAnalysisMap runtime={h.ready()} locale={productLocale('ar', 'RTL')} insets={{ top: 44, bottom: 34, left: 0, right: 0 }}
        fontScale={1} envelope={{ width: 360, height: 780 }} registerSheetBack={jest.fn()} onAlias={onAlias} onOpenConversation={jest.fn()} />,
  );
  await flush();
  await resize(view, 360, 780, { insetTop: 44, insetBottom: 220 });
  await flush();
  return { h, view, onAlias };
}
async function inspectThread(h: IntegrationHarness, id: string) {
  const runtime = h.ready();
  const request = mapProjectionRequest(runtime.store.getState())!;
  const derived = mapInspectionContext(runtime.bundle.projection.lookup(request.sessionId, request.tc, request.depth), request);
  if (!derived.ok) throw new Error('no inspection context');
  await act(async () => { expect(inspectObject(runtime.store, derived.context, { family: 'THREAD', id }).outcome).toBe('APPLIED'); await settle(); });
  await flush();
}
const press = async (view: RenderResult, testID: string) => { await act(async () => { fireEvent.press(view.getByTestId(testID, hidden)); }); await flush(); };
const advance = async (h: IntegrationHarness, toSp: number) => {
  server.liveHead = toSp;
  await act(async () => { expect(h.ready().store.ingest({ type: 'LIVE_HEAD_ADVANCED', toSp: sessionPosition(toSp) }).outcome).toBe('APPLIED'); await settle(); });
  await flush();
};

describe('MAP-RECOVERY-01 FIX-3: the topic-name editor during a live call', () => {
  it('a Live Head advance keeps the open editor, its draft and the keyboard; Save sends the draft through the ONE alias seam', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const { h, view, onAlias } = await mount();
    await inspectThread(h, 'thread-a');
    await press(view, `${PERSONAL_PEEK_TEST_ID}:name-edit`);
    await act(async () => { fireEvent.changeText(view.getByTestId(FIELD, hidden), 'رحلتي'); });

    // QANDEEL commits the next message; the new position's reads are held back (the window HONOR met on every turn).
    holdAnswers();
    await advance(h, 7);
    // BEFORE the fix: no field (the acts unmounted with the stale context), the draft gone.
    expect(view.getByTestId(FIELD, hidden).props.value).toBe('رحلتي');
    expect(dismiss).not.toHaveBeenCalled();

    server.release();
    await flush();
    expect(view.getByTestId(FIELD, hidden).props.value).toBe('رحلتي');

    await press(view, `${PERSONAL_PEEK_TEST_ID}:name-save`);
    expect(onAlias).toHaveBeenCalledTimes(1);
    expect(onAlias).toHaveBeenCalledWith('thread-a', 'رحلتي');
    expect(view.queryByTestId(FIELD, hidden)).toBeNull();
  });

  it('an editor that leaves while open — another topic inspected — closes the keyboard; the other topic opens with no editor', async () => {
    const { h, view, onAlias } = await mount();
    await inspectThread(h, 'thread-a');
    await press(view, `${PERSONAL_PEEK_TEST_ID}:name-edit`);
    await act(async () => { fireEvent.changeText(view.getByTestId(FIELD, hidden), 'رحلتي'); });
    const dismiss = jest.spyOn(Keyboard, 'dismiss');

    await inspectThread(h, 'thread-b');
    expect(dismiss).toHaveBeenCalled();
    expect(view.queryByTestId(FIELD, hidden)).toBeNull();
    expect(view.getByTestId(`${PERSONAL_PEEK_TEST_ID}:name-edit`, hidden)).toBeTruthy();
    expect(onAlias).not.toHaveBeenCalled();
  });
});
