/**
 * R3 WP2 (AM-02, AM-03) - the parts of the map this phone holds, so that only what changed is ever sent again.
 *
 * A map answer names its long lists by part; the parts this store does not hold arrive with it. An answer is always laid
 * out in the order IT names its parts, so what is drawn is that answer whole: a forgotten, deleted, merged or renamed
 * topic is simply no longer named, and a part no answer names is never read again and soon dropped. A missed update or a
 * lost connection needs nothing special: the next answer is the whole truth, and costs only what differs.
 *
 * Held in memory only, for one signed-in person (its owner retires it with that identity); never written to the device.
 * The entries of a held part are the SAME objects in every answer that names it, and a list naming the same parts is the
 * same array: that is what lets the phone decode, place and draw again only what changed. They are never written to.
 */
import type { HistoricalDisclosure, HistoricalSemanticDepth } from '@andeel/runtime';

import type { HistoricalDisclosureEntry } from './historical-projection-cache';

const PARTS_KEY = '$parts';
/** The answers whose parts are kept: enough to go back to where one has just been, never a second copy of the world. */
const KEPT_ANSWERS = 8;
/** The most part names one request states: they travel in a header. The newest are stated first; a rest is only sent again. */
const MOST_STATED = 380;

export type HeldParts = ReadonlyMap<string, readonly unknown[]>;

export interface MapPartStore {
  /** What is held now: the header to state it with, and the parts themselves, kept for this one answer whatever lands meanwhile. */
  offer(): { readonly header: string; readonly parts: HeldParts };
  /** The answer's value, whole, or null when it is not a map answer or names a part neither held nor sent. */
  read(body: unknown, offered: HeldParts): { readonly value: unknown; readonly beside: Readonly<Record<string, unknown>> } | null;
  /** Whether the server answers with map answers: learned from its first answer. */
  readonly server: 'UNKNOWN' | 'MAP' | 'PLAIN';
  learn(server: 'MAP' | 'PLAIN'): void;
  clear(): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Whether an answer is a map answer at all (a server that does not know them answers the plain value). */
export const isMapAnswer = (body: unknown): boolean => isRecord(body) && body.map === 1 && 'value' in body;

export function createMapPartStore(): MapPartStore {
  let answers: { readonly parts: HeldParts; readonly lists: ReadonlyMap<string, readonly unknown[]> }[] = [];
  let server: MapPartStore['server'] = 'UNKNOWN';
  return {
    get server() { return server; },
    learn(next) { server = next; },
    offer() {
      const parts = new Map<string, readonly unknown[]>();
      for (const answer of answers) for (const [name, entries] of answer.parts) if (parts.size < MOST_STATED) parts.set(name, entries);
      return { header: [...parts.keys()].join(','), parts };
    },
    read(body, offered) {
      if (!isRecord(body) || !isMapAnswer(body) || !isRecord(body.parts)) return null;
      const sent = body.parts;
      const used = new Map<string, readonly unknown[]>();
      const lists = new Map<string, readonly unknown[]>();
      let whole = true;
      const listOf = (names: readonly unknown[]): readonly unknown[] => {
        const key = names.join(',');
        const same = lists.get(key) ?? answers.find((answer) => answer.lists.has(key))?.lists.get(key);
        const out: unknown[] = [];
        for (const name of names) {
          const entries = typeof name !== 'string' ? undefined : offered.get(name) ?? (Array.isArray(sent[name]) ? (sent[name] as unknown[]) : undefined);
          if (entries === undefined) { whole = false; return []; }
          used.set(name as string, entries);
          if (same === undefined) for (const entry of entries) out.push(entry);
        }
        const list = same ?? out;
        lists.set(key, list);
        return list;
      };
      const lay = (node: unknown): unknown => {
        if (Array.isArray(node)) return node;
        if (!isRecord(node)) return node;
        if (Array.isArray(node[PARTS_KEY])) return listOf(node[PARTS_KEY] as unknown[]);
        return Object.fromEntries(Object.entries(node).map(([key, inner]) => [key, lay(inner)]));
      };
      const value = lay(body.value);
      if (!whole) return null;
      answers = [{ parts: used, lists }, ...answers].slice(0, KEPT_ANSWERS);
      const { map: _map, value: _value, parts: _parts, ...beside } = body;
      return { value, beside };
    },
    clear() { answers = []; },
  };
}

/** A rectangle of the world whose topics' knowledge is asked for: `[min x, min y, max x, max y]`, canonical units. */
export type MapRegion = readonly [bigint, bigint, bigint, bigint];
export const regionsHeader = (regions: readonly MapRegion[]): string => regions.map((region) => region.join(',')).join(';');

const DEPTHS: readonly HistoricalSemanticDepth[] = ['WORLD', 'THREAD', 'SESSION', 'ANALYTICAL_OBJECT', 'SOURCE_PROVENANCE'];
const WITHHELD = Object.freeze({ status: 'DEPTH_WITHHELD' } as const);
const details = new WeakMap<HistoricalDisclosure, { readonly detail: ReadonlySet<string> | null; readonly regions: readonly MapRegion[]; readonly recent: string | null }>();

/**
 * One deepest disclosure as each of the five depths: the depth law is monotonic (a depth discloses exactly the rungs at or
 * above it), so each is the server's own answer with its deeper rungs withheld, and nothing is asked five times.
 */
export function atEveryDepth(whole: HistoricalDisclosure, detail: ReadonlySet<string> | null, regions: readonly MapRegion[], recent: string | null = null): readonly HistoricalDisclosure[] {
  return DEPTHS.map((depth, rank) => {
    const at: HistoricalDisclosure = depth === whole.depth ? whole : {
      ...whole, depth,
      thread: rank >= 1 ? whole.thread : WITHHELD, session: rank >= 2 ? whole.session : WITHHELD,
      analyticalObject: rank >= 3 ? whole.analyticalObject : WITHHELD, sourceProvenance: rank >= 4 ? whole.sourceProvenance : WITHHELD,
    };
    details.set(at, { detail, regions, recent });
    return at;
  });
}

/** R3 WP2: one map answer about an inspection, at the depth asked: it says which topics it carries whole, like any other. */
export function withDetail(disclosure: HistoricalDisclosure, detail: ReadonlySet<string> | null, regions: readonly MapRegion[], recent: string | null): HistoricalDisclosure {
  details.set(disclosure, { detail, regions, recent });
  return disclosure;
}

type Fetched = Extract<HistoricalDisclosureEntry, { status: 'FETCHED' }>;
const asked = new WeakMap<Fetched, { readonly about: Fetched; readonly entry: Fetched }>();
/**
 * The world as held now, with the server's answer about the inspection. The answer was read for the regions held when it was
 * asked; the regions that came since stay with it. The same two entries give the same object. Two different states of
 * knowledge are never put together: the answer is then returned as it came.
 */
export function inspectedNow(plain: Fetched, about: Fetched): Fetched {
  const [now, then] = [plain.value, about.value];
  if (detailOf(then) === null || now.tc !== then.tc || now.depth !== then.depth || JSON.stringify(now.revision) !== JSON.stringify(then.revision)) return about;
  const held = asked.get(plain);
  if (held?.about === about) return held.entry;
  const value: HistoricalDisclosure = { ...now, inspection: then.inspection };
  const own = details.get(now);
  if (own !== undefined) details.set(value, own);
  const entry: Fetched = Object.freeze({ ...plain, value });
  asked.set(plain, { about, entry });
  return entry;
}

/** Whether this disclosure carries what is known in that topic. False: the topic is shown, and its knowledge is not here YET. */
export const knowsTopic = (disclosure: HistoricalDisclosure, threadId: string): boolean => detailOf(disclosure)?.has(threadId) ?? true;
/** The topics a disclosure carries whole, or null when it carries all of them. */
export const detailOf = (disclosure: HistoricalDisclosure): ReadonlySet<string> | null => details.get(disclosure)?.detail ?? null;
/** The topic spoken of last, as the map answer names it (the topic the map opens at); null when it names none. */
export const recentOf = (disclosure: HistoricalDisclosure): string | null => details.get(disclosure)?.recent ?? null;
/** The regions a map answer was asked for, or null for a disclosure that was read plainly (whole). */
export const regionsOf = (disclosure: HistoricalDisclosure): readonly MapRegion[] | null => details.get(disclosure)?.regions ?? null;
