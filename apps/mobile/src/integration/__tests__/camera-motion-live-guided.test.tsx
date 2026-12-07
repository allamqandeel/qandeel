/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7, Work Package B) — the live guided camera over the PRODUCTION
 * runtime: the real store, the ONE projection cache, the real Personal owner (its knowledge motion, its canonical acts and
 * its §18 target centring) and the real stage view and canvas (headless). Only the server is a fixture and the live
 * presence the owner reads is driven by the test (as in `live-knowledge-motion-01.test.ts`).
 *
 * Proven end to end: a topic QANDEEL establishes off the glass is approached by ONE canonical semantic step IN through the
 * owner's own act, centred where the owner's target centring puts it; nothing at all moves without `guided`; and after the
 * person has taken the camera the next commit moves nothing until they ask.
 */
import { act, cleanup, fireEvent, render, type RenderResult } from '@testing-library/react-native';

import { project } from '../../cosmos/core/camera';
import { COSMOS_BACK_TEST_ID, CosmosWorldView, createPersonalCosmosOwner, usableCentre, viewOf, type CosmosWorldOwner } from '../../cosmos/product';
import type { MapActionOutcome } from '../../map/outcome';
import { GUIDED_CAMERA_CHIP_TEST_ID } from '../../cosmos/camera-motion/GuidedCameraChip';
import { mapProjectionRequest } from '../../map';
import { panByTranslation, viewportEnvelope } from '../../map/camera';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { createManualForegroundSignal } from '../../runtime-entry';
import { sessionPosition } from '../../state';
import { harness, settle, SESSION_A, type IntegrationHarness } from '../__fixtures__/integration';
import type { IntegrationSessionRuntime } from '../runtime/integration-runtime';

jest.setTimeout(30000);

const GLASS = viewportEnvelope(390, 844, { top: 104, bottom: 220 })!;
const STEP = 1_000_000;

interface Topic { readonly id: string; readonly x: string; readonly establishedSp: number; readonly name: string }
const server = { liveHead: 6, topics: [] as Topic[] };
const projection: Responder = async (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  const tc = Number(params.get('tc') ?? server.liveHead);
  const threads = server.topics.filter((t) => t.establishedSp <= tc).map((t) => ({ id: t.id, x: t.x, y: '0', establishedSp: t.establishedSp, name: t.name, origin: { sessionId: SESSION_A, sp: t.establishedSp } }));
  const body = disclosureFixture({ depth, sessionId: SESSION_A, tc, liveHead: server.liveHead, threads, inspection: inspectionFromQuery((name) => params.get(name)) });
  return { status: 200, body: { ...body, world: { ...body.world, relations: [] } } };
};

const harnesses: IntegrationHarness[] = [];
const owners: CosmosWorldOwner[] = [];
let view: RenderResult | null = null;
beforeEach(() => {
  server.liveHead = 6;
  // Four topics before the next one: a fifth is approached (every third topic would be framed instead).
  server.topics = [
    { id: 'thread-a', x: '0', establishedSp: 2, name: 'Work' },
    { id: 'thread-b', x: String(STEP / 4), establishedSp: 3, name: 'Family' },
    { id: 'thread-d', x: String(-STEP / 4), establishedSp: 4, name: 'Health' },
    { id: 'thread-e', x: String(STEP / 8), establishedSp: 5, name: 'Music' },
  ];
});
afterEach(async () => {
  await cleanup();
  view = null;
  for (const owner of owners.splice(0)) owner.dispose();
  for (const h of harnesses.splice(0)) h.dispose();
  await settle();
});

const flush = async () => { for (let n = 0; n < 6; n += 1) await settle(); };

async function live(onOutcome?: (outcome: MapActionOutcome) => void) {
  const h = await harness({ liveHead: server.liveHead, projection });
  harnesses.push(h);
  const signal = createManualForegroundSignal('ACTIVE');
  const base = h.ready();
  const runtime: IntegrationSessionRuntime = {
    ...base, foreground: signal,
    liveDriver: { ...base.liveDriver, getStatus: () => ({ ...base.liveDriver.getStatus(), foreground: signal.current(), consecutiveFailures: 0 }) },
  };
  const owner = createPersonalCosmosOwner({ runtime, language: 'en', onOutcome });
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
const commitTopic = async (h: IntegrationHarness, read: () => Promise<void>, topic: Topic) => {
  server.topics.push(topic);
  server.liveHead = topic.establishedSp;
  await act(async () => {
    expect(h.ready().store.ingest({ type: 'LIVE_HEAD_ADVANCED', toSp: sessionPosition(topic.establishedSp) }).outcome).toBe('APPLIED');
    await read();
  });
};
const mount = async (owner: CosmosWorldOwner, guided: boolean) => {
  view = await render(<CosmosWorldView owner={owner} world="PERSONAL" language="en" glass={GLASS} worldLabel="Map" zoomInLabel="More" zoomOutLabel="Less" guided={guided} />);
  await act(async () => { await flush(); });
};

describe('COSMOS-CAMERA-MOTION-UNIFICATION-01 — the live guided camera over the production runtime', () => {
  it('a topic established off the glass: ONE canonical step IN through the owner, which centres it (§18)', async () => {
    const { h, owner, read } = await live();
    await mount(owner, true);
    expect(owner.getSnapshot().status).toBe('READY');
    expect(owner.getSnapshot().held?.[1]).toBe(true);
    expect(owner.getSnapshot().camera).toEqual({ cx: 0, cy: 0, scale: 1 });
    await commitTopic(h, read, { id: 'thread-far', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    const at = owner.getSnapshot();
    expect(at.rung).toBe(1);
    // Where the owner's own target centring put it: the topic is drawn at the usable centre.
    const hit = at.list.layers[1].hits.find((h2) => h2.id === 'THREAD:thread-far')!;
    const drawn = project(at.camera, viewOf(GLASS), hit.x, hit.y);
    const aim = usableCentre(GLASS, null, null);
    expect(Math.abs(drawn.x - aim.x)).toBeLessThan(1);
    expect(Math.abs(drawn.y - aim.y)).toBeLessThan(1);
    expect(view!.queryByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeNull();
  });

  it('without `guided` the same commit moves nothing (LIVE-KNOWLEDGE-MOTION-01: the camera stays the person\'s)', async () => {
    const { h, owner, read } = await live();
    await mount(owner, false);
    await commitTopic(h, read, { id: 'thread-far', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    expect(owner.getSnapshot().motion?.map((m) => m.id)).toContain('THREAD:thread-far');
    expect([owner.getSnapshot().rung, owner.getSnapshot().camera]).toEqual([0, { cx: 0, cy: 0, scale: 1 }]);
  });

  it('after the person moved the camera (here through the store, as the accessible Map does), the next commit moves nothing and the chip offers it', async () => {
    const { h, runtime, owner, read } = await live();
    await mount(owner, true);
    await act(async () => { expect(panByTranslation(runtime.store, 40, 0).outcome).toBe('APPLIED'); await flush(); });
    const moved = owner.getSnapshot().camera;
    expect(moved).not.toEqual({ cx: 0, cy: 0, scale: 1 });
    expect(view!.queryByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeNull();
    await commitTopic(h, read, { id: 'thread-far', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    expect([owner.getSnapshot().rung, owner.getSnapshot().camera]).toEqual([0, moved]);
    expect(view!.getByTestId(GUIDED_CAMERA_CHIP_TEST_ID)).toBeTruthy();
  });

  // Review finding L10 (PO targeted verification, 2026-12-07): guided acts are the owner's canonical acts, so they reach
  // T-07's journey like the person's. They must not make Back surprising: the stage's Back is ONE depth up from where the
  // camera now is (never a history replay), and a guided move is never an inspection (it cannot begin or end a journey).
  it('after a guided move, Back is one depth up from where guidance put the camera; guided acts are camera acts only', async () => {
    const outcomes: MapActionOutcome[] = [];
    const { h, owner, read } = await live((outcome) => outcomes.push(outcome));
    await mount(owner, true);
    await commitTopic(h, read, { id: 'thread-far', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    expect(owner.getSnapshot().rung).toBe(1);
    // Every act guidance made is a camera act (a semantic step or a pan): none inspects, none is a direct jump.
    const acts = outcomes.flatMap((o) => (o.outcome === 'APPLIED' && o.entry !== null ? [o.entry.act] : []));
    expect(acts.length).toBeGreaterThan(0);
    for (const a of acts) expect(['ZOOM_SEMANTIC', 'PAN']).toContain(a);
    expect(owner.getSnapshot().inspectedId ?? null).toBeNull();
    // The person presses Back: exactly one depth up (WORLD), and guidance does not take the camera back.
    await act(async () => { fireEvent.press(view!.getByTestId(COSMOS_BACK_TEST_ID)); await flush(); });
    expect(owner.getSnapshot().rung).toBe(0);
    const after = owner.getSnapshot().camera;
    await act(async () => { await flush(); });
    expect([owner.getSnapshot().rung, owner.getSnapshot().camera]).toEqual([0, after]);
  });
});
