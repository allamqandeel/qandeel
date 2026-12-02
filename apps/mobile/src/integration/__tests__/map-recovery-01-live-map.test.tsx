/**
 * MAP-RECOVERY-01 M2 — the Personal map stays a living, usable world while QANDEEL keeps analysing (QRE-01 P13 C-4b, P14 (iii)).
 *
 * Over the PRODUCTION integration runtime, with a fixture server whose answers can be held back, so the window between a
 * live update and its replacement reads is observed exactly as a person meets it:
 *  - a Live Head advance moves the viewpoint (FOLLOW_LIVE: TC = LH) and every rung's read is new: the rungs keep drawing
 *    what they held until the new reads land — no blank world, no camera move, the inspected topic kept, a pinch centred;
 *  - a newer revision landing at one depth drops the open head of every other depth: each dropped rung is asked once more;
 *  - QANDEEL's analysis of the latest message (a Live Focus transition at the same Live Head) re-reads the open head, so a
 *    topic it has just established reaches the map without waiting for the next message;
 *  - and never hindsight: an earlier position never draws a later one's knowledge, and a refused read draws nothing.
 */
import { act, cleanup, render } from '@testing-library/react-native';

import { createPersonalCosmosOwner, viewOf, type CosmosWorldOwner } from '../../cosmos/product';
import { project } from '../../cosmos/core/camera';
import { inspectObject, mapInspectionContext, mapProjectionRequest } from '../../map';
import { viewportEnvelope, type ScreenPoint } from '../../map/camera';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import { resize } from '../../responsive/__fixtures__/composition';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { sessionPosition } from '../../state';
import { LivingAnalysisMap } from '../composition/LivingAnalysisMap';
import { productLocale } from '../locale/product-locale';
import { harness, settle, SESSION_A, type IntegrationHarness } from '../__fixtures__/integration';

jest.setTimeout(30000);

const GLASS = viewportEnvelope(390, 844, { top: 104, bottom: 220 })!;
const VIEW = viewOf(GLASS);
const AIM: ScreenPoint = { x: VIEW.focusX, y: 300 };
const STEP = 1_000_000;

/** The fixture server: what it knows, at which position each topic was established, and whether it answers yet. */
interface Topic { readonly id: string; readonly x: string; readonly establishedSp: number; readonly name: string }
const server = {
  liveHead: 6,
  worldVersion: 1,
  topics: [] as Topic[],
  refuseFrom: Infinity,
  held: null as Promise<void> | null,
  release: () => undefined as void,
};
function holdAnswers() { server.held = new Promise<void>((resolve) => { server.release = () => { server.held = null; resolve(); }; }); }

const projection: Responder = async (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  const tc = Number(params.get('tc') ?? server.liveHead);
  if (server.held !== null) await server.held;
  if (tc >= server.refuseFrom) return { status: 409, body: { code: 'HISTORICAL_COVERAGE_UNAVAILABLE' } };
  // No hindsight in the fixture either: a topic exists at TC only from the position that established it.
  const threads = server.topics.filter((t) => t.establishedSp <= tc).map((t) => ({ id: t.id, x: t.x, y: '0', establishedSp: t.establishedSp, name: t.name, origin: { sessionId: SESSION_A, sp: t.establishedSp } }));
  const body = disclosureFixture({ depth, sessionId: SESSION_A, tc, liveHead: server.liveHead, threads, inspection: inspectionFromQuery((name) => params.get(name)) });
  return { status: 200, body: { ...body, revision: { ...body.revision, worldVersion: server.worldVersion } } };
};

const harnesses: IntegrationHarness[] = [];
const owners: CosmosWorldOwner[] = [];
beforeEach(() => {
  Object.assign(server, { liveHead: 6, worldVersion: 1, refuseFrom: Infinity, held: null });
  server.topics = [
    { id: 'thread-a', x: '0', establishedSp: 2, name: 'العمل' },
    { id: 'thread-b', x: String(STEP), establishedSp: 4, name: 'Family' },
  ];
});
afterEach(async () => {
  server.release();
  cleanup();
  for (const owner of owners.splice(0)) owner.dispose();
  for (const h of harnesses.splice(0)) h.dispose();
  await settle();
});

const flush = async () => { for (let n = 0; n < 4; n += 1) await settle(); };
const reads = (h: IntegrationHarness) => h.http.calls.filter((call) => call.url.includes('/historical-projection'));

/** The Personal owner over a fresh production runtime with every rung of the live viewpoint held. */
async function live() {
  const h = await harness({ liveHead: server.liveHead, projection });
  harnesses.push(h);
  const runtime = h.ready();
  const owner = createPersonalCosmosOwner({ runtime, language: 'en' });
  owners.push(owner);
  owner.setGlass(GLASS);
  const read = async () => {
    const request = mapProjectionRequest(runtime.store.getState());
    if (request !== null) await runtime.projection.ensure(request);
    await flush();
  };
  await read();
  return { h, runtime, owner, read };
}
/** The viewpoint's own depth: the composition asks for it in the product (LivingAnalysisMap); these owner-only tests do. */
const ensureHere = async (h: IntegrationHarness) => { const request = mapProjectionRequest(h.ready().store.getState()); if (request !== null) await h.ready().projection.ensure(request); await flush(); };
const shownIds = (owner: CosmosWorldOwner) => owner.getSnapshot().shown.map((p) => p.id).sort();
const advance = (h: IntegrationHarness, toSp: number) => {
  server.liveHead = toSp;
  expect(h.ready().store.ingest({ type: 'LIVE_HEAD_ADVANCED', toSp: sessionPosition(toSp) }).outcome).toBe('APPLIED');
};

describe('MAP-RECOVERY-01 M2: a live update never blanks, moves or empties the map the person is in', () => {
  it('a Live Head advance: every rung keeps drawing what it held while the new reads are on their way; then the new topic appears', async () => {
    const { h, owner } = await live();
    const before = owner.getSnapshot();
    expect(before.status).toBe('READY');
    expect(before.held).toEqual([true, true, true, true, true]);
    expect(shownIds(owner)).toEqual(['THREAD:thread-a', 'THREAD:thread-b']);

    // QANDEEL commits the next message and establishes a third topic there; its reads are held back.
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'السفر' });
    holdAnswers();
    advance(h, 7);
    await flush();
    const waiting = owner.getSnapshot();
    // BEFORE MAP-RECOVERY-01: LOADING, every rung unheld, nothing shown — the world blinked out on every message.
    expect(waiting.status).toBe('READY');
    expect(waiting.held).toEqual([true, true, true, true, true]);
    expect(shownIds(owner)).toEqual(['THREAD:thread-a', 'THREAD:thread-b']);
    expect(waiting.camera).toEqual(before.camera);
    expect(waiting.list.layers[0].hits.map((hit) => hit.id).sort()).toEqual(['THREAD:thread-a', 'THREAD:thread-b']);

    server.release();
    await ensureHere(h);
    expect(owner.getSnapshot().status).toBe('READY');
    expect(shownIds(owner)).toEqual(['THREAD:thread-a', 'THREAD:thread-b', 'THREAD:thread-c']);
    expect(owner.getSnapshot().camera).toEqual(before.camera);
  });

  it('the inspected topic is kept and drawn as inspected across the advance; nothing is inspected from the held drawing', async () => {
    const { h, runtime, owner } = await live();
    const request = mapProjectionRequest(runtime.store.getState())!;
    const derived = mapInspectionContext(runtime.bundle.projection.lookup(request.sessionId, request.tc, request.depth), request);
    if (!derived.ok) throw new Error('no context');
    expect(inspectObject(runtime.store, derived.context, { family: 'THREAD', id: 'thread-a' }).outcome).toBe('APPLIED');
    await flush();
    expect(owner.getSnapshot().focusId).toBe('THREAD:thread-a');
    const inspected = runtime.store.getState().inspection;
    holdAnswers();
    advance(h, 7);
    await flush();
    expect(owner.getSnapshot().inspectedId).toBe('THREAD:thread-a');
    expect(owner.getSnapshot().focusId).toBe('THREAD:thread-a');
    // A tap on the held drawing takes no inspection act (only a disclosure of THIS viewpoint is acted on).
    const b = owner.getSnapshot().list.layers[0].hits.find((hit) => hit.id === 'THREAD:thread-b')!;
    const at = project(owner.getSnapshot().camera, VIEW, b.x, b.y);
    owner.tap(at.x, at.y, owner.getSnapshot().camera);
    expect(runtime.store.getState().inspection).toBe(inspected);
    server.release();
    await flush();
    expect(owner.getSnapshot().focusId).toBe('THREAD:thread-a');
  });

  it('a pinch released while the advance is on its way is still centred on its topic (held[next] is kept)', async () => {
    const { h, owner, read } = await live();
    holdAnswers();
    advance(h, 7);
    await flush();
    const a = owner.getSnapshot().list.layers[0].hits.find((hit) => hit.id === 'THREAD:thread-a')!;
    const fingers = project(owner.getSnapshot().camera, VIEW, a.x - 40, a.y + 30);
    expect(owner.step('IN', fingers, owner.getSnapshot().camera, AIM)).toEqual({ applied: true, aboutFingers: true });
    server.release();
    await read();
    const landed = owner.getSnapshot().list.layers[1].hits.find((hit) => hit.id === 'THREAD:thread-a')!;
    const drawn = project(owner.getSnapshot().camera, VIEW, landed.x, landed.y);
    expect(Math.hypot(drawn.x - AIM.x, drawn.y - AIM.y)).toBeLessThan(0.5);
  });

  it('a newer revision at one depth drops the open head of the others: each is asked once more, and drawn meanwhile', async () => {
    const { h, runtime, owner } = await live();
    const request = mapProjectionRequest(runtime.store.getState())!;
    const asked = reads(h).length;
    // QANDEEL's analysis lands at the same Live Head (a new world version): one depth is re-read and evicts the rest.
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 6, name: 'السفر' });
    server.worldVersion = 2;
    holdAnswers();
    const refreshed = runtime.projection.refresh({ sessionId: request.sessionId, tc: request.tc, depth: 'THREAD' });
    server.release();
    await refreshed;
    holdAnswers();
    await flush();
    // The four dropped rungs (WORLD is the viewpoint's own depth, re-asked by the composition) were asked again, once.
    const again = reads(h).slice(asked + 1).map((call) => new URL(call.url).searchParams.get('depth')).sort();
    expect(again).toEqual(['ANALYTICAL_OBJECT', 'SESSION', 'SOURCE_PROVENANCE']);
    expect(owner.getSnapshot().held).toEqual([true, true, true, true, true]);
    server.release();
    await flush();
    expect(owner.getSnapshot().held).toEqual([true, true, true, true, true]);
    expect(owner.getSnapshot().list.layers[1].hits.map((hit) => hit.id).sort()).toEqual(['THREAD:thread-a', 'THREAD:thread-b', 'THREAD:thread-c']);
    expect(reads(h).length).toBe(asked + 4);
  });

  it('never hindsight: moving to an EARLIER position draws nothing of the later one while its reads are on their way', async () => {
    const { h, runtime, owner } = await live();
    holdAnswers();
    expect(runtime.store.dispatch({ type: 'COMMIT_MOMENT', moment: sessionPosition(3) }).outcome).toBe('APPLIED');
    await flush();
    expect(owner.getSnapshot().status).toBe('LOADING');
    expect(shownIds(owner)).toEqual([]);
    server.release();
    await ensureHere(h);
    // At SP 3 only the topic established at SP 2 exists.
    expect(shownIds(owner)).toEqual(['THREAD:thread-a']);
  });

  it('a refused read draws nothing carried: the position the server will not disclose shows nothing', async () => {
    const { h, owner } = await live();
    server.refuseFrom = 7;
    advance(h, 7);
    const request = mapProjectionRequest(h.ready().store.getState())!;
    await h.ready().projection.ensure(request);
    await flush();
    expect(owner.getSnapshot().status).toBe('UNAVAILABLE');
    expect(shownIds(owner)).toEqual([]);
  });
});

describe('MAP-RECOVERY-01 M2/M3: QANDEEL\'s analysis of the latest message reaches the map at the same Live Head', () => {
  const INSETS = { top: 44, bottom: 34, left: 0, right: 0 };
  async function mount() {
    const h = await harness({ liveHead: server.liveHead, projection });
    harnesses.push(h);
    const view = await render(
      <LivingAnalysisMap runtime={h.ready()} locale={productLocale('en', 'LTR')} insets={INSETS} fontScale={1} envelope={{ width: 390, height: 844 }} registerSheetBack={jest.fn()} />,
    );
    await act(async () => { await settle(); });
    await resize(view, 390, 844, { insetTop: 44, insetBottom: 34 });
    await act(async () => { await flush(); });
    return { h, view };
  }
  const worldThreads = (h: IntegrationHarness) => {
    const request = mapProjectionRequest(h.ready().store.getState())!;
    const entry = h.ready().bundle.projection.lookup(request.sessionId, request.tc, request.depth);
    return entry.status === 'FETCHED' ? entry.value.world.threads.map((t) => t.id).sort() : null;
  };

  it('a Live Focus transition at an unchanged Live Head re-reads the open head: the topic QANDEEL just established appears', async () => {
    const { h } = await mount();
    expect(worldThreads(h)).toEqual(['thread-a', 'thread-b']);
    // The analysis of SP 6 establishes a topic AT the Live Head; the live driver delivers it as a Live Focus transition.
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 6, name: 'السفر' });
    server.worldVersion = 2;
    await act(async () => {
      expect(h.ready().store.ingest({ type: 'LIVE_FOCUS_TRANSITION', value: { kind: 'ESTABLISHED_THREAD', threadId: 'thread-c' }, atSp: sessionPosition(6) }).outcome).toBe('APPLIED');
      await flush();
    });
    await act(async () => { await flush(); });
    // BEFORE MAP-RECOVERY-01: nothing re-read the open head until the NEXT message moved the Live Head.
    expect(worldThreads(h)).toEqual(['thread-a', 'thread-b', 'thread-c']);
  });

  it('a pinned (sealed) earlier position is never re-read on a Live Focus transition', async () => {
    const { h } = await mount();
    await act(async () => {
      expect(h.ready().store.dispatch({ type: 'COMMIT_MOMENT', moment: sessionPosition(4) }).outcome).toBe('APPLIED');
      await flush();
    });
    const asked = reads(h).length;
    await act(async () => {
      h.ready().store.ingest({ type: 'LIVE_FOCUS_TRANSITION', value: { kind: 'ESTABLISHED_THREAD', threadId: 'thread-b' }, atSp: sessionPosition(6) });
      await flush();
    });
    expect(reads(h).length).toBe(asked);
  });
});
