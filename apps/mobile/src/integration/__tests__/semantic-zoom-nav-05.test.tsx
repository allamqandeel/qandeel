/**
 * SEMANTIC-ZOOM-RICHNESS-01 CP-1c — QAN-BL-NAV-05, the freshness race under an open PEEK.
 *
 * During a live call every committed turn moves the live head; until the new position is read the inspection context is
 * not fresh. BEFORE the fix «Go to this place» vanished in that window, and a tap made with the old context did nothing.
 * Now the act stays with the SAME inspected object, and a tap made in the window is HELD and carried out once — by the
 * same `directJump` — on the first fresh context in which that object still has its one place. Another subject drops it.
 */
import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';

import { inspectObject, mapInspectionContext, mapProjectionRequest } from '../../map';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import { resize } from '../../responsive/__fixtures__/composition';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { sessionPosition } from '../../state';
import { LivingAnalysisMap, PERSONAL_PEEK_GO_TEST_ID } from '../composition/LivingAnalysisMap';
import { productLocale } from '../locale/product-locale';
import { harness, settle, SESSION_A, type IntegrationHarness } from '../__fixtures__/integration';

jest.setTimeout(30000);

const hidden = { includeHiddenElements: true } as const;
const STEP = 1_000_000;
const THREADS = [
  { id: 'thread-a', x: '0', y: '0', establishedSp: 2 },
  { id: 'thread-b', x: String(STEP), y: '0', establishedSp: 4 },
];
const server = { liveHead: 6, threads: THREADS as readonly (typeof THREADS)[number][], held: null as Promise<void> | null, release: () => undefined as void };
function holdAnswers() { server.held = new Promise<void>((resolve) => { server.release = () => { server.held = null; resolve(); }; }); }
const projection: Responder = async (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  if (server.held !== null) await server.held;
  return {
    status: 200,
    body: disclosureFixture({ depth, sessionId: SESSION_A, tc: Number(params.get('tc') ?? server.liveHead), liveHead: server.liveHead, threads: server.threads, inspection: inspectionFromQuery((name) => params.get(name)) }),
  };
};

const harnesses: IntegrationHarness[] = [];
beforeEach(() => { Object.assign(server, { liveHead: 6, threads: THREADS, held: null }); });
afterEach(async () => {
  server.release();
  cleanup();
  for (const h of harnesses.splice(0)) h.dispose();
  await settle();
});

const flush = () => act(async () => { for (let n = 0; n < 4; n += 1) await settle(); });

async function mount(): Promise<{ h: IntegrationHarness; view: RenderResult }> {
  const h = await harness({ liveHead: server.liveHead, projection });
  harnesses.push(h);
  const view = await render(
    <LivingAnalysisMap runtime={h.ready()} locale={productLocale('en', 'LTR')} insets={{ top: 44, bottom: 34, left: 0, right: 0 }}
      fontScale={1} envelope={{ width: 360, height: 780 }} registerSheetBack={jest.fn()} />,
  );
  await flush();
  await resize(view, 360, 780, { insetTop: 44, insetBottom: 220 });
  await flush();
  return { h, view };
}
/** The canonical inspection act, made with the context of `tc` (the one the map last read). */
async function inspectThread(h: IntegrationHarness, id: string, tc?: number) {
  const runtime = h.ready();
  const request = mapProjectionRequest(runtime.store.getState())!;
  const at = tc === undefined ? request : { ...request, tc: sessionPosition(tc) };
  const derived = mapInspectionContext(runtime.bundle.projection.lookup(at.sessionId, at.tc, at.depth), at);
  if (!derived.ok) throw new Error('no inspection context');
  let outcome = '';
  await act(async () => { outcome = inspectObject(runtime.store, derived.context, { family: 'THREAD', id }).outcome; await settle(); });
  await flush();
  return outcome;
}
const advance = async (h: IntegrationHarness, toSp: number) => {
  server.liveHead = toSp;
  await act(async () => { expect(h.ready().store.ingest({ type: 'LIVE_HEAD_ADVANCED', toSp: sessionPosition(toSp) }).outcome).toBe('APPLIED'); await settle(); });
  await flush();
};
const jumps = (h: IntegrationHarness) => h.ready().store.getState().history.filter((entry) => entry.act === 'DIRECT_JUMP').length;
const pressGo = async (view: RenderResult) => { await act(async () => { fireEvent.press(view.getByTestId(PERSONAL_PEEK_GO_TEST_ID, hidden)); }); await flush(); };

describe('QAN-BL-NAV-05: «Go to this place» across the freshness window', () => {
  it('stays offered while the new position is read, and a tap made then is carried out once, on the first fresh context', async () => {
    const { h, view } = await mount();
    await inspectThread(h, 'thread-a');
    expect(view.getByTestId(PERSONAL_PEEK_GO_TEST_ID, hidden)).toBeTruthy();
    const before = jumps(h);

    holdAnswers();
    await advance(h, 7);
    // BEFORE the fix: the act had vanished here (no fresh context, so no one place).
    expect(view.getByTestId(PERSONAL_PEEK_GO_TEST_ID, hidden)).toBeTruthy();
    await pressGo(view);
    expect(jumps(h)).toBe(before); // held, not refused and not run against the stale context

    server.release();
    await flush();
    expect(jumps(h)).toBe(before + 1);
    const landed = h.ready().store.getState();
    expect(landed.inspection?.canonicalIdentity.value).toMatchObject({ family: 'THREAD', id: 'thread-a' });

    // Carried out ONCE: a later fresh context does not repeat it.
    await advance(h, 8);
    expect(jumps(h)).toBe(before + 1);
  });

  it('a fresh tap is the plain direct jump, at once (no hold)', async () => {
    const { h, view } = await mount();
    await inspectThread(h, 'thread-a');
    const before = jumps(h);
    await pressGo(view);
    expect(jumps(h)).toBe(before + 1);
  });

  it('in the window no other subject can be inspected (the stale context is refused), so the held tap stays with the same object', async () => {
    const { h, view } = await mount();
    await inspectThread(h, 'thread-a');
    holdAnswers();
    await advance(h, 7);
    await pressGo(view);
    expect(await inspectThread(h, 'thread-b', 6)).toBe('REJECTED');
  });

  it('a held tap is dropped when the fresh context no longer places the object once; it is never carried out later', async () => {
    const { h, view } = await mount();
    await inspectThread(h, 'thread-a');
    const before = jumps(h);
    holdAnswers();
    await advance(h, 7);
    await pressGo(view);
    server.threads = THREADS.filter((t) => t.id !== 'thread-a');
    server.release();
    await flush();
    expect(jumps(h)).toBe(before);
    // The object returns at the next position: the dropped tap is not replayed.
    server.threads = THREADS;
    await advance(h, 8);
    expect(jumps(h)).toBe(before);
  });
});
