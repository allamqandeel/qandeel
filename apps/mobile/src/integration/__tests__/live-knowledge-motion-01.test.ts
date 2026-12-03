/**
 * LIVE-KNOWLEDGE-MOTION-01 — the Personal owner names committed knowledge, and nothing else, over the PRODUCTION runtime.
 *
 * The fixture server below answers the real projection client; the store, the ONE projection cache, the coordinator and
 * the owner are the production ones. Only the live presence the owner reads (`liveDriver.getStatus()`'s foreground and
 * failures, and the foreground signal's transitions) is driven by the test, so no real catch-up timer races the reads.
 * The C-series: the owner's motion follows a Live Head advance (a topic established), a semantic event at the same Live
 * Head (a relation), a revision of a relation and its withdrawal; it stays silent on a mount, a rename, a background
 * period, a failed delivery, a pinned position and a return from it, and a second owner over the same runtime.
 */
import { createPersonalCosmosOwner, type CosmosWorldOwner, type KnowledgeMotionItem } from '../../cosmos/product';
import { mapProjectionRequest } from '../../map';
import { viewportEnvelope } from '../../map/camera';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { createManualForegroundSignal, type ManualForegroundSignal } from '../../runtime-entry';
import { sessionPosition } from '../../state';
import { harness, settle, SESSION_A, type IntegrationHarness } from '../__fixtures__/integration';
import type { IntegrationSessionRuntime } from '../runtime/integration-runtime';

jest.setTimeout(30000);

const GLASS = viewportEnvelope(390, 844, { top: 104, bottom: 220 })!;
const STEP = 1_000_000;

interface Topic { readonly id: string; readonly x: string; readonly establishedSp: number; readonly name: string }
interface Relation { readonly a: string; readonly b: string; readonly kind: 'PART_OF' | 'CONTAINS' | 'RELATED' }
const server = { liveHead: 6, worldVersion: 1, topics: [] as Topic[], relations: [] as Relation[] };

const projection: Responder = async (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  const tc = Number(params.get('tc') ?? server.liveHead);
  const threads = server.topics.filter((t) => t.establishedSp <= tc).map((t) => ({ id: t.id, x: t.x, y: '0', establishedSp: t.establishedSp, name: t.name, origin: { sessionId: SESSION_A, sp: t.establishedSp } }));
  const present = new Set(threads.map((t) => t.id));
  const body = disclosureFixture({ depth, sessionId: SESSION_A, tc, liveHead: server.liveHead, threads, inspection: inspectionFromQuery((name) => params.get(name)) });
  // Relations as the read knows them at its position: only between topics it discloses (the server's 0211 rule).
  const relations = tc === server.liveHead ? server.relations.filter((r) => present.has(r.a) && present.has(r.b)) : [];
  return { status: 200, body: { ...body, revision: { ...body.revision, worldVersion: server.worldVersion }, world: { ...body.world, relations } } };
};

const harnesses: IntegrationHarness[] = [];
const owners: CosmosWorldOwner[] = [];
beforeEach(() => {
  Object.assign(server, { liveHead: 6, worldVersion: 1 });
  server.topics = [
    { id: 'thread-a', x: '0', establishedSp: 2, name: 'Work' },
    { id: 'thread-b', x: String(STEP), establishedSp: 4, name: 'Family' },
  ];
  server.relations = [];
});
afterEach(async () => {
  for (const owner of owners.splice(0)) owner.dispose();
  for (const h of harnesses.splice(0)) h.dispose();
  await settle();
});

const flush = async () => { for (let n = 0; n < 4; n += 1) await settle(); };

/** The live presence the owner reads, driven by the test. */
interface Presence { readonly signal: ManualForegroundSignal; failures: number }

/** The production runtime, with only the live presence it reports replaced by the test's. */
function presenceOf(runtime: IntegrationSessionRuntime, presence: Presence): IntegrationSessionRuntime {
  return {
    ...runtime,
    foreground: presence.signal,
    liveDriver: { ...runtime.liveDriver, getStatus: () => ({ ...runtime.liveDriver.getStatus(), foreground: presence.signal.current(), consecutiveFailures: presence.failures }) },
  };
}

async function live() {
  const h = await harness({ liveHead: server.liveHead, projection });
  harnesses.push(h);
  const presence: Presence = { signal: createManualForegroundSignal('ACTIVE'), failures: 0 };
  const runtime = presenceOf(h.ready(), presence);
  const owner = createPersonalCosmosOwner({ runtime, language: 'en' });
  owners.push(owner);
  owner.setGlass(GLASS);
  const read = async () => {
    const request = mapProjectionRequest(runtime.store.getState());
    if (request !== null) await runtime.projection.ensure(request);
    await flush();
  };
  await read();
  return { h, runtime, owner, presence, read };
}
const motionOf = (owner: CosmosWorldOwner): readonly KnowledgeMotionItem[] => owner.getSnapshot().motion ?? [];
const newSince = (owner: CosmosWorldOwner, seen: number) => motionOf(owner).filter((item) => item.seq > seen).map(({ id, treatment, below }) => (below === undefined ? { id, treatment } : { id, treatment, below }));
const lastSeq = (owner: CosmosWorldOwner) => motionOf(owner).reduce((n, item) => Math.max(n, item.seq), 0);
const advance = (h: IntegrationHarness, toSp: number) => {
  server.liveHead = toSp;
  expect(h.ready().store.ingest({ type: 'LIVE_HEAD_ADVANCED', toSp: sessionPosition(toSp) }).outcome).toBe('APPLIED');
};
/** QANDEEL's analysis lands at the SAME Live Head: a new World Semantic Clock, delivered as a Live Focus transition. */
const analysed = async (h: IntegrationHarness, read: () => Promise<void>) => {
  server.worldVersion += 1;
  h.ready().store.ingest({ type: 'LIVE_FOCUS_TRANSITION', value: { kind: 'NONE' }, atSp: sessionPosition(server.liveHead) });
  const request = mapProjectionRequest(h.ready().store.getState())!;
  await h.ready().projection.refresh(request);
  await read();
};

describe('LIVE-KNOWLEDGE-MOTION-01 — the owner names committed knowledge (C01–C04)', () => {
  it('C01 mount: everything already known is a baseline, never announced', async () => {
    const { owner } = await live();
    expect(owner.getSnapshot().status).toBe('READY');
    expect(motionOf(owner)).toEqual([]);
  });

  it('C02 a topic established by the next message forms, and the stage records where its drawing lands', async () => {
    const { h, owner, read } = await live();
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    advance(h, 7);
    await read();
    expect(newSince(owner, 0)).toEqual([{ id: 'THREAD:thread-c', treatment: 'RESOLVE' }]);
    const spans = owner.getSnapshot().list.layers[0].spans ?? [];
    expect(spans.map((span) => span.id)).toEqual(['THREAD:thread-c']);
    // The camera is the person's: it did not move.
    expect(owner.getSnapshot().camera).toEqual({ cx: 0, cy: 0, scale: 1 });
  });

  it('C03 a relation committed by QANDEEL\'s analysis at the same Live Head; then its kind revised; then withdrawn', async () => {
    const { h, owner, read } = await live();
    server.relations = [{ a: 'thread-a', b: 'thread-b', kind: 'RELATED' }];
    await analysed(h, read);
    expect(newSince(owner, 0)).toEqual([{ id: 'TIE:THREAD:thread-a|THREAD:thread-b', treatment: 'RESOLVE' }]);
    let seen = lastSeq(owner);
    server.relations = [{ a: 'thread-a', b: 'thread-b', kind: 'PART_OF' }];
    await analysed(h, read);
    expect(newSince(owner, seen)).toEqual([{ id: 'TIE:THREAD:thread-a|THREAD:thread-b', treatment: 'REVISE' }]);
    seen = lastSeq(owner);
    server.relations = [];
    await analysed(h, read);
    expect(newSince(owner, seen)).toEqual([{ id: 'THREAD:thread-a', treatment: 'REVISE' }, { id: 'THREAD:thread-b', treatment: 'REVISE' }]);
    // The withdrawn strand is gone from the drawing at once: no span, no tie.
    expect((owner.getSnapshot().list.layers[0].spans ?? []).some((span) => span.id.startsWith('TIE:'))).toBe(false);
  });

  it('C04 a rename (a new served name, a new revision) is not knowledge: no motion', async () => {
    const { h, owner, read } = await live();
    server.topics = server.topics.map((t) => (t.id === 'thread-a' ? { ...t, name: 'My work' } : t));
    await analysed(h, read);
    expect(motionOf(owner)).toEqual([]);
  });
});

describe('LIVE-KNOWLEDGE-MOTION-01 — a broken presence replays nothing (C05–C10)', () => {
  it('C05 background: what was committed while away is learned on return, never played', async () => {
    const { h, owner, presence, read } = await live();
    presence.signal.set('INACTIVE');
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    advance(h, 7);
    await read();
    presence.signal.set('ACTIVE');
    await analysed(h, read);
    expect(motionOf(owner)).toEqual([]);
    // Presence is unbroken again from here.
    server.topics.push({ id: 'thread-d', x: String(3 * STEP), establishedSp: 8, name: 'Health' });
    advance(h, 8);
    await read();
    expect(newSince(owner, 0)).toEqual([{ id: 'THREAD:thread-d', treatment: 'RESOLVE' }]);
  });

  it('C06 a failed live delivery: its recovery catch-up is not announced', async () => {
    const { h, owner, presence, read } = await live();
    presence.failures = 2;
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    advance(h, 7);
    await read();
    presence.failures = 0;
    await analysed(h, read);
    expect(motionOf(owner)).toEqual([]);
  });

  it('C07 a pinned earlier position, and the return to the Live Head, replay nothing', async () => {
    const { h, owner, read } = await live();
    expect(h.ready().store.dispatch({ type: 'COMMIT_MOMENT', moment: sessionPosition(3) }).outcome).toBe('APPLIED');
    await read();
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    advance(h, 7);
    await flush();
    expect(h.ready().store.dispatch({ type: 'COMMIT_LIVE_EDGE' }).outcome).toBe('APPLIED');
    await read();
    expect(motionOf(owner)).toEqual([]);
  });

  it('C08 a new owner over the same runtime (a remount, a return to the Map) starts from what is known', async () => {
    const { h, owner, presence, read } = await live();
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    advance(h, 7);
    await read();
    expect(motionOf(owner).length).toBe(1);
    const again = createPersonalCosmosOwner({ runtime: presenceOf(h.ready(), presence), language: 'en' });
    owners.push(again);
    again.setGlass(GLASS);
    await flush();
    expect(motionOf(again)).toEqual([]);
  });

  it('C09 the same revision delivered again (a refresh, a duplicate) changes nothing', async () => {
    const { h, owner, read } = await live();
    const request = mapProjectionRequest(h.ready().store.getState())!;
    await h.ready().projection.refresh(request);
    await read();
    expect(motionOf(owner)).toEqual([]);
  });

  it('C10 the retained items are bounded', async () => {
    const { h, owner, read } = await live();
    for (let n = 0; n < 30; n += 1) {
      server.topics.push({ id: `thread-n${n}`, x: String((n + 3) * STEP), establishedSp: 7 + n, name: `T${n}` });
      advance(h, 7 + n);
      await read();
    }
    expect(motionOf(owner).length).toBe(24);
    expect(motionOf(owner)[23].id).toBe('THREAD:thread-n29');
  });
});
