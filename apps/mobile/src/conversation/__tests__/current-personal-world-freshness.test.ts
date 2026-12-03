/**
 * LIVE-KNOWLEDGE-MOTION-01, D-MOTION-02 — «all my topics now» follows the knowledge the conversation commits while it is
 * shown, headless. The follower reads only what the ONE cache already holds for the open head; it asks the existing
 * controller for a read only when the knowledge CURRENT shows (topics, their served names, their relations) changed —
 * whatever revision carries it, since the 0210 writer records a relation or a name without advancing the revision — and
 * never for a turn, a re-read or a depth that changed nothing. The controller coalesces what is asked during a read into
 * ONE read after it: rapid commits never overlap requests, never lose the latest state, never land out of order.
 */
import type { DisclosedThreadRelation, HistoricalDisclosure, HistoricalSemanticDepth } from '@qandeel/runtime';

import { disclosureFixture, type ThreadFixture } from '../../map/__fixtures__/disclosure';
import type { CurrentPersonalWorldApiClient } from '../../runtime-entry';
import { createCurrentPersonalWorldController } from '../current-personal-world-controller';
import { followCurrentWorldFreshness, type CurrentWorldFreshnessSource } from '../current-personal-world-freshness';

const T1: ThreadFixture = { id: 't1', x: '0', y: '0', establishedSp: 1, name: 'work' };
const T2: ThreadFixture = { id: 't2', x: '65536', y: '0', establishedSp: 2, name: 'family' };
const RELATED: DisclosedThreadRelation = { a: 't1', b: 't2', kind: 'RELATED' };

function at(spec: { lh: number; wv?: number; depth?: HistoricalSemanticDepth; threads?: readonly ThreadFixture[]; relations?: readonly DisclosedThreadRelation[] }): HistoricalDisclosure {
  const base = disclosureFixture({ depth: spec.depth ?? 'WORLD', sessionId: 'session-1', tc: spec.lh, liveHead: spec.lh, threads: spec.threads ?? [T1, T2] });
  return { ...base, revision: { ...base.revision, worldVersion: spec.wv ?? 1 }, world: { ...base.world, relations: spec.relations ?? [] } };
}

/** The cache, as the follower sees it: what is held now, and its change notifications. */
function cache(initial: HistoricalDisclosure[]) {
  let held = initial;
  const listeners = new Set<() => void>();
  const source: CurrentWorldFreshnessSource = { held: () => held, subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); } };
  return { source, hold: (...next: HistoricalDisclosure[]) => { held = next; for (const listener of [...listeners]) listener(); }, listeners };
}

describe('D-MOTION-02 — the follower reads again only when the shown knowledge changed', () => {
  it('starting adds no read; a turn, a new revision, another depth or a re-read with the same knowledge read nothing', () => {
    const { source, hold } = cache([at({ lh: 4 })]);
    const world = { refresh: jest.fn() };
    followCurrentWorldFreshness(source, world);
    expect(world.refresh).not.toHaveBeenCalled();
    hold(at({ lh: 5 }));
    hold(at({ lh: 5, wv: 2 }), at({ lh: 5, wv: 2, depth: 'THREAD' }));
    hold(at({ lh: 5, wv: 2 }), at({ lh: 5, wv: 2, depth: 'THREAD' }), at({ lh: 5, wv: 2, depth: 'ANALYTICAL_OBJECT' }));
    hold(at({ lh: 6, wv: 2 }));
    expect(world.refresh).not.toHaveBeenCalled();
  });

  it('a relation recorded at the SAME revision (no Live Head, no World Semantic Clock), its kind changed, and its withdrawal each read once', () => {
    const { source, hold } = cache([at({ lh: 4, wv: 2 })]);
    const world = { refresh: jest.fn() };
    followCurrentWorldFreshness(source, world);
    hold(at({ lh: 4, wv: 2, relations: [RELATED] }));
    expect(world.refresh).toHaveBeenCalledTimes(1);
    hold(at({ lh: 4, wv: 2, relations: [{ ...RELATED, kind: 'PART_OF' }] }));
    expect(world.refresh).toHaveBeenCalledTimes(2);
    hold(at({ lh: 5, wv: 2, relations: [] }));
    expect(world.refresh).toHaveBeenCalledTimes(3);
  });

  it('a topic formed and a topic named by QANDEEL each read once; a topic no longer disclosed reads once (its removal is the server\'s)', () => {
    const { source, hold } = cache([at({ lh: 4 })]);
    const world = { refresh: jest.fn() };
    followCurrentWorldFreshness(source, world);
    hold(at({ lh: 5, wv: 2, threads: [T1, T2, { id: 't3', x: '0', y: '65536', establishedSp: 5, name: 'travel' }] }));
    hold(at({ lh: 5, wv: 2, threads: [T1, T2, { id: 't3', x: '0', y: '65536', establishedSp: 5, name: 'trips abroad' }] }));
    hold(at({ lh: 6, wv: 3, threads: [T1] }));
    expect(world.refresh).toHaveBeenCalledTimes(3);
  });

  it('stopping detaches it: nothing is read after', () => {
    const { source, hold, listeners } = cache([at({ lh: 4 })]);
    const world = { refresh: jest.fn() };
    const stop = followCurrentWorldFreshness(source, world);
    stop();
    expect(listeners.size).toBe(0);
    hold(at({ lh: 5, relations: [RELATED] }));
    expect(world.refresh).not.toHaveBeenCalled();
  });
});

describe('D-MOTION-02 — over the existing controller: no overlap, nothing lost, nothing older over newer', () => {
  type Outcome = Awaited<ReturnType<CurrentPersonalWorldApiClient['read']>>;
  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const flush = async () => { for (let n = 0; n < 4; n += 1) await tick(); };
  const served = (ids: string[]): Outcome => ({
    kind: 'READ',
    world: { asOf: '2026-12-03T10:00:00.000Z', threads: ids.map((id) => ({ id, home: { x: '0', y: '0' }, name: { text: id, source: 'GROUNDING_WORDING' }, origin: { sessionId: 'session-1', sp: 1 } })) as never, relations: [] },
  });

  it('a burst of knowledge changes during a read is ONE more read; the latest served world is the one shown; the drawing is kept while reads are on their way', async () => {
    const pending: ((value: Outcome) => void)[] = [];
    const transport = { read: jest.fn(() => new Promise<Outcome>((resolve) => { pending.push(resolve); })) };
    const world = createCurrentPersonalWorldController({ transport, isCurrent: () => true });
    world.refresh();
    pending.shift()!(served(['t1']));
    await flush();
    expect(world.getState().status).toBe('READY');

    const { source, hold } = cache([at({ lh: 4 })]);
    followCurrentWorldFreshness(source, world);
    // Twelve committed changes in quick succession: one read starts, the other eleven are coalesced into ONE more.
    for (let n = 0; n < 12; n += 1) hold(at({ lh: 5 + n, wv: 2 + n, threads: n % 2 === 0 ? [T1, T2] : [T1], relations: [] }));
    expect(transport.read).toHaveBeenCalledTimes(2);
    expect(world.getState()).toMatchObject({ status: 'READY' });
    expect(world.getState().threads.map((t) => t.id)).toEqual(['t1']);
    pending.shift()!(served(['t1', 't2']));
    await flush();
    expect(transport.read).toHaveBeenCalledTimes(3);
    pending.shift()!(served(['t1', 't2', 't3']));
    await flush();
    expect(transport.read).toHaveBeenCalledTimes(3);
    expect(world.getState().threads.map((t) => t.id)).toEqual(['t1', 't2', 't3']);
  });
});
