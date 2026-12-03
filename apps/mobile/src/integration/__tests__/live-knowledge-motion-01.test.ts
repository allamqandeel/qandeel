/**
 * LIVE-KNOWLEDGE-MOTION-01 — the Personal owner names committed knowledge, and nothing else, over the PRODUCTION runtime.
 *
 * The fixture server below answers the real projection client; the store, the ONE projection cache, the coordinator and
 * the owner are the production ones. Only the live presence the owner reads (`liveDriver.getStatus()`'s foreground and
 * failures, and the foreground signal's transitions) is driven by the test, so no real catch-up timer races the reads.
 * The O-series (this file's own labels; the contract's acceptance matrix is mapped in the record, §5): the owner's
 * motion follows a Live Head advance (a topic established), a semantic event at the same Live Head (a relation), a
 * revision of a relation and its withdrawal; it stays silent on a mount, a rename, a background period, a failed
 * delivery, a pinned position and a return from it, and a second owner over the same runtime.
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

describe('LIVE-KNOWLEDGE-MOTION-01 — the owner names committed knowledge (O-01–O-04)', () => {
  it('O-01 mount: everything already known is a baseline, never announced', async () => {
    const { owner } = await live();
    expect(owner.getSnapshot().status).toBe('READY');
    expect(motionOf(owner)).toEqual([]);
  });

  it('O-02 a topic established by the next message forms, and the stage records where its drawing lands', async () => {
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

  it('O-03 a relation committed by QANDEEL\'s analysis at the same Live Head; then its kind revised; then withdrawn', async () => {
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

  it('O-04 a rename (a new served name, a new revision) is not knowledge: no motion', async () => {
    const { h, owner, read } = await live();
    server.topics = server.topics.map((t) => (t.id === 'thread-a' ? { ...t, name: 'My work' } : t));
    await analysed(h, read);
    expect(motionOf(owner)).toEqual([]);
  });
});

describe('LIVE-KNOWLEDGE-MOTION-01 — a broken presence replays nothing (O-05–O-10)', () => {
  it('O-05 background: what was committed while away is learned on return, never played', async () => {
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

  it('O-06 a failed live delivery: its recovery catch-up is not announced', async () => {
    const { h, owner, presence, read } = await live();
    presence.failures = 2;
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    advance(h, 7);
    await read();
    presence.failures = 0;
    await analysed(h, read);
    expect(motionOf(owner)).toEqual([]);
  });

  it('O-07 a pinned earlier position, and the return to the Live Head, replay nothing', async () => {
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

  it('O-08 a new owner over the same runtime (a remount, a return to the Map) starts from what is known', async () => {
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

  it('O-09 the same revision delivered again (a refresh, a duplicate) changes nothing', async () => {
    const { h, owner, read } = await live();
    const request = mapProjectionRequest(h.ready().store.getState())!;
    await h.ready().projection.refresh(request);
    await read();
    expect(motionOf(owner)).toEqual([]);
  });

  it('O-10 the retained items are bounded', async () => {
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

/**
 * K-1.2 / §7.2 — the Product Owner's focused proofs over the PRODUCTION owner (2026-12-03): reconnection followed by
 * genuine commits, a burst beyond the retained bound, a historical position and the return, and the owner's identity
 * (one sequence for every owner of the process, so a canvas that outlives an owner is never handed a number twice).
 */
describe('LIVE-KNOWLEDGE-MOTION-01 — K-1.2 and the owner lifecycle (§7.2)', () => {
  it('a reconnection: the catch-up is learned; the genuine commits after it move normally, and nothing stays suppressed', async () => {
    const { h, owner, presence, read } = await live();
    presence.failures = 1;
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    advance(h, 7);
    await read();
    presence.failures = 0;
    // The first read after recovery holds the catch-up: learned.
    await analysed(h, read);
    expect(motionOf(owner)).toEqual([]);
    // Two genuine commits after it: each moves, once.
    server.topics.push({ id: 'thread-d', x: String(3 * STEP), establishedSp: 8, name: 'Health' });
    advance(h, 8);
    await read();
    expect(newSince(owner, 0)).toEqual([{ id: 'THREAD:thread-d', treatment: 'RESOLVE' }]);
    const seen = lastSeq(owner);
    server.relations = [{ a: 'thread-b', b: 'thread-d', kind: 'RELATED' }];
    await analysed(h, read);
    expect(newSince(owner, seen)).toEqual([{ id: 'TIE:THREAD:thread-b|THREAD:thread-d', treatment: 'RESOLVE' }]);
    // No knowledge was lost: the stage draws every topic, and the catch-up's topic is drawn at rest (no span).
    const hits = owner.getSnapshot().list.layers[0].hits.map((hit) => hit.id);
    expect(hits).toEqual(expect.arrayContaining(['THREAD:thread-a', 'THREAD:thread-b', 'THREAD:thread-c', 'THREAD:thread-d']));
  });

  it('a historical position: nothing moves there, nothing of the future is read; the return to the Live Head replays nothing, and the next commit moves', async () => {
    const { h, owner, read } = await live();
    expect(h.ready().store.dispatch({ type: 'COMMIT_MOMENT', moment: sessionPosition(3) }).outcome).toBe('APPLIED');
    await read();
    // At position 3 only the topic established at 2 is disclosed; the one established at 4 is the future.
    expect(owner.getSnapshot().list.layers[0].hits.map((hit) => hit.id)).toEqual(['THREAD:thread-a']);
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    advance(h, 7);
    await flush();
    expect(motionOf(owner)).toEqual([]);
    expect(owner.getSnapshot().list.layers[0].hits.map((hit) => hit.id)).toEqual(['THREAD:thread-a']);
    expect(h.ready().store.dispatch({ type: 'COMMIT_LIVE_EDGE' }).outcome).toBe('APPLIED');
    await read();
    expect(motionOf(owner)).toEqual([]);
    server.topics.push({ id: 'thread-d', x: String(3 * STEP), establishedSp: 8, name: 'Health' });
    advance(h, 8);
    await read();
    expect(newSince(owner, 0)).toEqual([{ id: 'THREAD:thread-d', treatment: 'RESOLVE' }]);
  });

  it('a burst beyond the retained bound in ONE delivery: the newest 24 move, and the final knowledge is complete', async () => {
    const { h, owner, read } = await live();
    for (let n = 0; n < 30; n += 1) server.topics.push({ id: `thread-n${n}`, x: String((n + 3) * STEP), establishedSp: 7, name: `T${n}` });
    advance(h, 7);
    await read();
    expect(motionOf(owner)).toHaveLength(24);
    const hits = new Set(owner.getSnapshot().list.layers[0].hits.map((hit) => hit.id));
    for (let n = 0; n < 30; n += 1) expect(hits.has(`THREAD:thread-n${n}`)).toBe(true);
    // The ones not retained are drawn at rest (no span): nothing is hidden for want of motion.
    const spans = new Set((owner.getSnapshot().list.layers[0].spans ?? []).map((span) => span.id));
    expect(spans.size).toBe(24);
  });

  it('§7.2 owner identity: an owner re-created over the same view (a new runtime or language) continues the ONE sequence', async () => {
    const { h, owner, presence, read } = await live();
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 7, name: 'Travel' });
    advance(h, 7);
    await read();
    const before = lastSeq(owner);
    expect(before).toBeGreaterThan(0);
    // LivingAnalysisMap re-creates the owner on a language change; the canvas under the same view stays mounted.
    owner.dispose();
    const again = createPersonalCosmosOwner({ runtime: presenceOf(h.ready(), presence), language: 'ar' });
    owners.push(again);
    again.setGlass(GLASS);
    await flush();
    expect(motionOf(again)).toEqual([]);
    server.topics.push({ id: 'thread-d', x: String(3 * STEP), establishedSp: 8, name: 'Health' });
    advance(h, 8);
    await read();
    const next = motionOf(again);
    expect(next.map((item) => item.id)).toEqual(['THREAD:thread-d']);
    // Never a number the canvas has already played.
    expect(next[0].seq).toBeGreaterThan(before);
  });
});

/**
 * K-1.2 relations over the production runtime, with the PRODUCTION revision semantics: the 0210 writer records a relation
 * after the canonical commit and advances neither the Live Head nor the World Semantic Clock, so the fixture serves it at
 * the SAME revision (unlike O-03, whose relation lands together with a World Semantic Clock event). B12: an analysis that
 * was refused, or is not yet committed, is never read as knowledge (the read discloses only what is committed at or
 * before its position); nothing is guarded for it.
 */
describe('LIVE-KNOWLEDGE-MOTION-01 — K-1.2 relations at the same revision, and B12 (uncommitted or refused analysis)', () => {
  const reread = async (h: IntegrationHarness, read: () => Promise<void>) => {
    await h.ready().projection.refresh(mapProjectionRequest(h.ready().store.getState())!);
    await read();
  };

  it('a relation recorded after the commit (no new revision) reaches a re-read of the same revision: nothing moves then, and it is not formed at the next commit', async () => {
    const { h, owner, read } = await live();
    server.relations = [{ a: 'thread-a', b: 'thread-b', kind: 'RELATED' }];
    await reread(h, read);
    expect(motionOf(owner)).toEqual([]);
    advance(h, 7);
    await read();
    expect(motionOf(owner)).toEqual([]);
  });

  it('B12 a refused analysis commits nothing: the Live Head advances with no knowledge and nothing moves; the next genuine commit moves normally', async () => {
    const { h, owner, read } = await live();
    // The turn is committed; its analysis was refused, so nothing was written: the read at the new position is unchanged.
    advance(h, 7);
    await read();
    await reread(h, read);
    expect(motionOf(owner)).toEqual([]);
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 8, name: 'Travel' });
    advance(h, 8);
    await read();
    expect(newSince(owner, 0)).toEqual([{ id: 'THREAD:thread-c', treatment: 'RESOLVE' }]);
  });

  it('B12 an analysis not yet committed is never read: what lies beyond the committed position appears only with its commit, and moves once then', async () => {
    const { h, owner, read } = await live();
    // The analysis has produced a topic for a position not committed yet (8, while the Live Head is 6).
    server.topics.push({ id: 'thread-c', x: String(2 * STEP), establishedSp: 8, name: 'Travel' });
    await reread(h, read);
    advance(h, 7);
    await read();
    expect(motionOf(owner)).toEqual([]);
    advance(h, 8);
    await read();
    expect(newSince(owner, 0)).toEqual([{ id: 'THREAD:thread-c', treatment: 'RESOLVE' }]);
    const seen = lastSeq(owner);
    await reread(h, read);
    expect(newSince(owner, seen)).toEqual([]);
  });
});
