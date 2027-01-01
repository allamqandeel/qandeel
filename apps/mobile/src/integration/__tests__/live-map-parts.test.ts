/**
 * R3 WP2 (AM-02, AM-03): the live map between the server's answer and the phone's part store - one read for the five
 * depths, only what changed on the wire, nothing forgotten ever brought back, and the region ahead of the camera asked once.
 */
import type { HistoricalDisclosure } from '@andeel/runtime';

import { createKnowledgeObserver } from '../../cosmos/product/knowledge-motion';
import {
  HistoricalDisclosureCache, HistoricalProjectionApiClient, coversLook, createMapPartStore, createRegionPlanner, detailOf, knowsTopic, type HistoricalFetchLike, type MapLook,
} from '../../projection';
import { createProjectionCoordinator, heldContextEntry } from '../projection/projection-coordinator';

/** The answer's shape as the API writes it (apps/api map-parts.ts, whose spec pins the same shape): long lists named by part, only the parts not held sent. */
function packMapAnswer(value: unknown, held: ReadonlySet<string>, beside: Readonly<Record<string, unknown>>): string {
  const parts: Record<string, unknown[]> = {};
  const pack = (node: unknown): unknown => {
    if (Array.isArray(node) && node.length >= 24) {
      const every = Math.max(32, Math.ceil(node.length / 128)); const names: string[] = [];
      for (let i = 0; i < node.length;) { // a part ends where an entry's own words say so, as the server cuts
        let end = i + 1; while (end < node.length && end - i < every * 4 && hash(JSON.stringify(node[end - 1])) % every !== 0) end += 1;
        const body = node.slice(i, end); const words = JSON.stringify(body); const name = `${hash(words)}-${hash(`${words}|`)}`.padEnd(16, '_').slice(0, 16);
        names.push(name); if (!held.has(name)) parts[name] = body; i = end;
      }
      return { $parts: names };
    }
    if (Array.isArray(node)) return node.map(pack);
    return node !== null && typeof node === 'object' ? Object.fromEntries(Object.entries(node).map(([key, inner]) => [key, pack(inner)])) : node;
  };
  return JSON.stringify({ map: 1, ...beside, value: pack(value), parts });
}
function hash(text: string): number { let h = 2166136261; for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return ((h ^ (h >>> 15)) >>> 0) % 9973; }

const SESSION = 's-1';
const id = (n: number) => `t-${String(n).padStart(5, '0')}`;
interface World { readonly names: Map<number, string>; readonly relations: { a: string; b: string; kind: 'RELATED' }[]; worldVersion: number }
const world = (n: number): World => ({ names: new Map(Array.from({ length: n }, (_, i) => [i, `Topic ${i}`])), relations: Array.from({ length: n - 1 }, (_, i) => ({ a: id(i), b: id(i + 1), kind: 'RELATED' as const })), worldVersion: 1 });
const homeOf = (n: number) => ({ x: (n % 40) * 60 * 8192, y: Math.floor(n / 40) * 60 * 8192 });

function disclosed(w: World, detail: (n: number) => boolean): { value: HistoricalDisclosure; detail: string[] } {
  const topics = [...w.names.keys()];
  const known = topics.filter(detail);
  return {
    detail: known.map(id),
    value: {
      sessionId: SESSION, liveHead: 5, tc: 5, sealed: false, depth: 'SOURCE_PROVENANCE', revision: { liveHead: 5, worldVersion: w.worldVersion, pendingExpiries: 0 },
      world: {
        threads: topics.map((n) => ({ id: id(n), establishmentPath: 'P', establishedInSession: false, establishedSp: null, groundingEmergingFocusId: null, home: { x: String(homeOf(n).x), y: String(homeOf(n).y) },
          state: 'ESTABLISHED_UNBOUND_IN_SESSION', name: { text: w.names.get(n)!, source: 'QANDEEL_NAME' }, origin: { sessionId: 's-0', sp: 1 } })),
        liveFocus: { value: { kind: 'NONE' }, atSp: null }, relations: w.relations,
      },
      thread: { status: 'DISCLOSED', value: { threadReadingAppearances: known.map((n) => ({ bindingId: `b-${n}`, threadId: id(n), readingId: `r-${n}`, boundSp: 1, current: true })) } },
      session: { status: 'DISCLOSED', value: { moments: [1, 2, 3, 4, 5].map((sp) => ({ id: `m-${sp}`, sp, sourceRole: 'USER', sourceTurnId: `u-${sp}`, ordinalWithinTurn: 0, committedText: 'x', spanStart: 0, spanEnd: 1 })), emergingFocuses: [], questionAppearances: [] } },
      analyticalObject: { status: 'DISCLOSED', value: { readings: [], readingRelations: [], materials: [], gaps: [], questions: [], confidences: [] } },
      sourceProvenance: { status: 'DISCLOSED', value: { evidenceParticipations: [] } },
      inspection: null,
    } as unknown as HistoricalDisclosure,
  };
}

/** The server as it answers, and what each answer cost. */
function server(w: () => World, plain = false) {
  const asked: { held: number; regions: string; bytes: number }[] = [];
  let hold: Promise<void> | null = null;
  const fetch: HistoricalFetchLike = async (_url, init) => {
    const headers = init?.headers ?? {};
    const regions = (headers['x-andeel-regions'] ?? '').split(';').filter((r) => r !== '').map((r) => r.split(',').map(Number));
    const { value, detail } = disclosed(w(), (n) => regions.some((r) => homeOf(n).x >= r[0] && homeOf(n).x <= r[2] && homeOf(n).y >= r[1] && homeOf(n).y <= r[3]));
    if (hold !== null) await hold;
    const depth = /depth=([A-Z_]+)/u.exec(_url)?.[1] ?? 'WORLD';
    const withheld = { status: 'DEPTH_WITHHELD' };
    const rank = ['WORLD', 'THREAD', 'SESSION', 'ANALYTICAL_OBJECT', 'SOURCE_PROVENANCE'].indexOf(depth);
    const text = plain
      ? JSON.stringify({ ...value, depth, thread: rank >= 1 ? value.thread : withheld, session: rank >= 2 ? value.session : withheld, analyticalObject: rank >= 3 ? value.analyticalObject : withheld, sourceProvenance: rank >= 4 ? value.sourceProvenance : withheld })
      : packMapAnswer(/inspectId=/u.test(_url) ? { ...value, depth, thread: rank >= 1 ? value.thread : withheld, session: rank >= 2 ? value.session : withheld, analyticalObject: rank >= 3 ? value.analyticalObject : withheld, sourceProvenance: rank >= 4 ? value.sourceProvenance : withheld,
        inspection: { knowledge: 'KNOWN_AND_CURRENT_AT_TC', noncurrent: null, context: 'NOT_REQUESTED', disclosure: 'AVAILABLE_AND_RENDERABLE', requiredDepth: 'WORLD' } } : value, new Set((headers['x-andeel-held'] ?? '').split(',')), { detail });
    asked.push({ held: (headers['x-andeel-held'] ?? '').split(',').filter((h) => h !== '').length, regions: headers['x-andeel-regions'] ?? '', bytes: text.length });
    return { ok: true, status: 200, json: async () => JSON.parse(text) as unknown };
  };
  return { asked, fetch, block() { let open = () => undefined as void; hold = new Promise((r) => { open = () => { hold = null; r(); }; }); return () => open(); } };
}

function phone(source: ReturnType<typeof server>, start: MapLook) {
  const parts = createMapPartStore();
  const cache = new HistoricalDisclosureCache();
  let at: MapLook = start;
  const coordinator = createProjectionCoordinator({
    sessionId: SESSION, cache, authGeneration: 1, credential: () => ({ accessToken: 'x', authGeneration: 1 }), isCurrent: () => true,
    createProjectionClient: (accessToken) => new HistoricalProjectionApiClient({ baseUrl: '', accessToken, fetch: source.fetch, parts }),
    live: { parts, look: () => ({ ...at, tc: 5 as never }) },
  });
  const held = (depth: 'WORLD' | 'THREAD' | 'SOURCE_PROVENANCE' = 'SOURCE_PROVENANCE') => { const e = cache.lookup(SESSION, 5, depth); return e.status === 'FETCHED' ? e.value : null; };
  return { coordinator, cache, parts, held, go: (next: MapLook) => { at = next; coordinator.look(); }, ask: (depth: 'WORLD' | 'THREAD' | 'SOURCE_PROVENANCE' = 'WORLD') => ({ sessionId: SESSION, tc: 5 as never, depth }) };
}
const settle = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };
const start: MapLook = { x: 200, y: 200, rung: 0 };

test('the five depths are one read, and each is the server answer with its deeper rungs withheld', async () => {
  const s = server(() => world(400));
  const p = phone(s, start);
  await Promise.all([p.coordinator.ensure(p.ask('WORLD')), p.coordinator.ensure(p.ask('THREAD')), p.coordinator.ensure(p.ask('SOURCE_PROVENANCE'))]);
  expect(s.asked).toHaveLength(1);
  expect(p.held('WORLD')!.world.threads).toHaveLength(400);
  expect(p.held('WORLD')!.thread.status).toBe('DEPTH_WITHHELD');
  expect(p.held('THREAD')!.thread.status).toBe('DISCLOSED');
  expect(p.held('THREAD')!.session.status).toBe('DEPTH_WITHHELD');
  // the same topics, not five copies of them
  expect(p.held('WORLD')!.world.threads).toBe(p.held()!.world.threads);
});

test('an unchanged world costs nothing again; one rename costs one part and every other topic stays the same object', async () => {
  const w = world(1000);
  const s = server(() => w);
  const p = phone(s, start);
  await p.coordinator.ensure(p.ask());
  const first = p.held()!;
  await p.coordinator.refresh(p.ask());
  expect(p.held()!.world.threads).toBe(first.world.threads);
  expect(s.asked[1].bytes).toBeLessThan(s.asked[0].bytes / 50);
  w.names.set(500, 'Renamed'); w.worldVersion = 2;
  await p.coordinator.refresh(p.ask());
  const renamed = p.held()!;
  expect(renamed.world.threads[500].name.text).toBe('Renamed');
  expect(renamed.world.threads[0]).toBe(first.world.threads[0]);
  expect(renamed.world.threads[999]).toBe(first.world.threads[999]);
  expect(renamed.world.threads.filter((t, i) => t !== first.world.threads[i]).length).toBeLessThan(140);
  expect(s.asked[2].bytes).toBeLessThan(s.asked[0].bytes / 5);
});

test('a forgotten topic leaves with its links, and an update that was missed changes nothing about that', async () => {
  let w = world(600);
  const s = server(() => w);
  const p = phone(s, start);
  await p.coordinator.ensure(p.ask());
  // several changes happen while the phone hears nothing
  const names = new Map(w.names); names.delete(300); names.set(700, 'New');
  w = { names, relations: w.relations.filter((r) => r.a !== id(300) && r.b !== id(300)), worldVersion: 9 };
  await p.coordinator.refresh(p.ask());
  const now = p.held()!.world;
  expect(now.threads.map((t) => t.id)).toEqual([...names.keys()].map(id));
  expect(now.relations.some((r) => r.a === id(300) || r.b === id(300))).toBe(false);
  // and a phone that never held anything reads exactly the same world
  const fresh = phone(server(() => w), start);
  await fresh.coordinator.ensure(fresh.ask());
  expect(p.held('WORLD')).toEqual(fresh.held('WORLD'));
});

test('the knowledge around the camera is asked for when it moves away, once, and a destination before it travels', async () => {
  const s = server(() => world(1600));
  const p = phone(s, start);
  await p.coordinator.ensure(p.ask());
  expect(knowsTopic(p.held()!, id(0))).toBe(true);
  const far = 39 * 40 + 39;
  expect(knowsTopic(p.held()!, id(far))).toBe(false); // shown, and known not to be known yet
  p.go({ x: 210, y: 190, rung: 1 });
  await settle();
  expect(s.asked).toHaveLength(1); // still well inside
  expect(await p.coordinator.prepare({ x: 39 * 60, y: 39 * 60, rung: 1 })).toBe(true);
  expect(s.asked).toHaveLength(2);
  expect(knowsTopic(p.held()!, id(far))).toBe(true);
  expect(knowsTopic(p.held()!, id(0))).toBe(true); // where one came from stays
  p.go({ x: 39 * 60, y: 39 * 60, rung: 1 });
  await settle();
  expect(s.asked).toHaveLength(2); // arriving asks nothing
});

test('a camera that moves on during a read is caught up with after it, and a failed read is not asked in a loop', async () => {
  const s = server(() => world(1600));
  const p = phone(s, start);
  await p.coordinator.ensure(p.ask());
  const open = s.block();
  p.go({ x: 1200, y: 1200, rung: 1 });
  p.go({ x: 2300, y: 200, rung: 1 });
  open();
  await settle(); await settle();
  expect(knowsTopic(p.held()!, id(3 * 40 + 38))).toBe(true);
  expect(s.asked).toHaveLength(3);
  let failures = 0;
  const failing = { ...s, fetch: (async () => { failures += 1; throw new Error('offline'); }) as HistoricalFetchLike };
  const q = phone(failing, start);
  expect(await q.coordinator.ensure(q.ask())).toBe('NOT_FETCHED');
  await settle();
  expect(failures).toBe(1);
});

test('opening a topic asks about it alone: the world is not sent again, and what is read since stays with the answer', async () => {
  const s = server(() => world(1600));
  const p = phone(s, start);
  await p.coordinator.ensure(p.ask());
  const inspection = { family: 'THREAD', id: id(1599) } as const;
  await p.coordinator.ensure({ ...p.ask(), inspection });
  expect(s.asked).toHaveLength(2);
  expect(s.asked[1].bytes).toBeLessThan(s.asked[0].bytes / 20);
  const context = () => { const entry = heldContextEntry(p.cache, p.ask(), inspection); if (entry.status !== 'FETCHED') throw new Error(entry.status); return entry.value; };
  expect(context().inspection).toMatchObject({ knowledge: 'KNOWN_AND_CURRENT_AT_TC' });
  expect(context().depth).toBe('WORLD');
  expect(context()).toBe(context());
  expect(knowsTopic(context(), id(1599))).toBe(false);
  // The camera reaches the topic: its knowledge joins the answer already held.
  await p.coordinator.prepare({ x: 39 * 60, y: 39 * 60, rung: 0 });
  expect(knowsTopic(context(), id(1599))).toBe(true);
  expect(context().inspection).toMatchObject({ knowledge: 'KNOWN_AND_CURRENT_AT_TC' });
  // The plain world never takes the answer of a question.
  expect(p.held('WORLD')!.inspection).toBeNull();
});

test('a server that answers plainly is read as before, each depth by itself', async () => {
  const s = server(() => world(5), true);
  const p = phone(s, start);
  await Promise.all([p.coordinator.ensure(p.ask('WORLD')), p.coordinator.ensure(p.ask('THREAD'))]);
  expect(p.held('WORLD')!.thread.status).toBe('DEPTH_WITHHELD');
  expect(p.held('THREAD')!.thread.status).toBe('DISCLOSED');
  expect(detailOf(p.held('THREAD')!)).toBeNull();
  expect(p.parts.server).toBe('PLAIN');
});

test('knowledge that only came into view is never announced as formed now', async () => {
  const w = world(1600);
  const s = server(() => w);
  const p = phone(s, start);
  await p.coordinator.ensure(p.ask());
  const observer = createKnowledgeObserver();
  observer.observe(SESSION, [p.held()!]);
  w.worldVersion = 2;
  p.go({ x: 2300, y: 2300, rung: 1 });
  await settle();
  expect(observer.observe(SESSION, [p.held()!])).toEqual([]);
});

test('a region always holds what a view resting in it needs, whichever way it was moving', () => {
  for (const rung of [0, 1, 2, 3, 4]) for (const [dx, dy] of [[900, 0], [-900, 900], [0, -900], [40, 40]]) {
    const planner = createRegionPlanner();
    planner.look({ x: 0, y: 0, rung });
    const at = { x: dx, y: dy, rung };
    expect(coversLook(planner.look(at), at)).toBe(true);
  }
});
