/**
 * T-04 — `MapScene`: the entitled Map derived from the disclosed projection `V`, and from
 * nothing else.
 *
 * `V = Disclose(K(TC), depth, inspection)` is the ONLY entitlement source of the Map. The visual
 * renderer, hit testing and the accessible semantic tree all read this one derivation, so they
 * cannot disagree about what exists: there is no second query, no raw `K(TC)`, no local cache of
 * "everything", and no identity that is present in one surface and hidden in another.
 *
 * What this derivation may and may not do:
 *
 *   - a Thread's ONE permanent Home is read exactly as `V` disclosed it. Homes are never
 *     computed, adjusted, compacted, redistributed or fitted;
 *   - an object that has no canonical Home never receives one. An Emerging Focus is
 *     pregeographic by frozen truth and is NOT given the Home of the Thread it was later
 *     promoted to, because at `TC` that Thread's geography is a different fact;
 *   - a contextual appearance is hosted by its Thread's Home. It has no independent canonical
 *     coordinate, and it never becomes a second canonical identity;
 *   - an entitled identity with no legitimate locus at `TC` is kept, explicitly, as
 *     *ungeographic*. It is not dropped (that would hide disclosed truth) and it is not placed
 *     (that would invent geography);
 *   - a sparse or empty scene is a correct scene. `NOT_FETCHED`, `UNAVAILABLE` and "disclosed
 *     and empty" stay three different answers, exactly as T-03C keeps them apart;
 *   - a malformed world — a Home outside the canonical coordinate bound, two Homes on one
 *     placement, an appearance whose host Thread is not known at `TC` — fails closed for the
 *     whole scene rather than silently dropping the offending row.
 *
 * `MapScene` is derived presentation input. It is Class B, it is never stored in the canonical
 * state, it never appends RH, and no ordering or position in it carries analytical meaning.
 */
import type {
  DisclosedThread,
  HistoricalDisclosure,
  HistoricalProjectionUnavailableCode,
  HistoricalSemanticDepth,
} from '@andeel/runtime';

import { effectiveTC, type CanonicalState, type SemanticDepth, type SessionPosition } from '../../state';
import type { HistoricalDisclosureEntry } from '../../projection';
import { decodeDisclosedHome, worldAddressKey, type CanonicalWorldAddress } from '../world';

export const MAP_OBJECT_FAMILIES = Object.freeze(['THREAD', 'READING', 'EMERGING_FOCUS'] as const);
export type MapObjectFamily = (typeof MAP_OBJECT_FAMILIES)[number];

/** A Thread's own permanent Home: the only canonical placement the Map has. */
export interface MapSceneThreadHomeLocus {
  readonly kind: 'THREAD_HOME';
  readonly threadId: string;
  readonly address: CanonicalWorldAddress;
}

/**
 * One legitimate contextual appearance of a canonical object inside a Thread. `ordinal` is a
 * deterministic presentation slot derived from already-disclosed facts (the binding's own
 * Session Position, then its binding identity). It is a tie-break, not a rank: it states no
 * importance, confidence, strength, ownership, causality or primacy.
 */
export interface MapSceneAppearanceLocus {
  readonly kind: 'CONTEXTUAL_APPEARANCE';
  readonly bindingId: string;
  readonly threadId: string;
  readonly hostAddress: CanonicalWorldAddress;
  readonly boundSp: number;
  readonly current: boolean;
  readonly ordinal: number;
}

export type MapSceneLocus = MapSceneThreadHomeLocus | MapSceneAppearanceLocus;

export interface MapSceneObject {
  readonly family: MapObjectFamily;
  readonly id: string;
  /** `${family}:${id}` — the stable scene key of ONE canonical identity, across every depth. */
  readonly key: string;
  /** The shallowest rung of `V` that disclosed this identity at `TC`. */
  readonly disclosedAtDepth: SemanticDepth;
  /** Zero, one or many legitimate loci. Zero is a truthful answer, not a missing placement. */
  readonly loci: readonly MapSceneLocus[];
}

export interface MapSceneRungs {
  readonly thread: boolean;
  readonly session: boolean;
  readonly analyticalObject: boolean;
  readonly sourceProvenance: boolean;
}

export interface MapScene {
  readonly sessionId: string;
  readonly tc: number;
  readonly liveHead: number;
  readonly sealed: boolean;
  readonly depth: SemanticDepth;
  readonly rungs: MapSceneRungs;
  /** Every entitled Map identity at this depth, in a deterministic order. */
  readonly objects: readonly MapSceneObject[];
  /** The subset that carries a canonical Home. */
  readonly homes: readonly MapSceneObject[];
  /** The subset that legitimately has no locus at `TC`. */
  readonly ungeographic: readonly MapSceneObject[];
  readonly keys: ReadonlySet<string>;
}

export type MapSceneRejectionReason =
  | 'PROJECTION_NOT_FETCHED'
  | 'PROJECTION_UNAVAILABLE'
  | 'PROJECTION_DEPTH_MISMATCH'
  | 'PROJECTION_SESSION_MISMATCH'
  | 'PROJECTION_TC_MISMATCH'
  | 'MALFORMED_WORLD';

export type MapSceneDerivation =
  | { readonly status: 'SCENE'; readonly scene: MapScene }
  | { readonly status: 'PROJECTION_NOT_FETCHED' }
  | { readonly status: 'PROJECTION_UNAVAILABLE'; readonly code: HistoricalProjectionUnavailableCode }
  | { readonly status: 'REJECTED'; readonly reason: MapSceneRejectionReason; readonly detail: string };

/** The (Session, TC, depth) the Map is entitled to ask for, taken from canonical state alone. */
export interface MapProjectionRequest {
  readonly sessionId: string;
  readonly tc: SessionPosition;
  readonly depth: SemanticDepth;
}

/**
 * Derives the projection request from canonical state: the store's Session context, the derived
 * effective `TC` and `MC.depth`. `null` while no authoritative committed Session Position has
 * been mirrored — the Map has nothing addressable to disclose yet, which is not an error.
 */
export function mapProjectionRequest(state: CanonicalState): MapProjectionRequest | null {
  const tc = effectiveTC(state);
  if (tc === null) return null;
  return { sessionId: state.session.id, tc, depth: state.camera.depth };
}

const objectKey = (family: MapObjectFamily, id: string): string => `${family}:${id}`;

const reject = (reason: MapSceneRejectionReason, detail: string): MapSceneDerivation => ({ status: 'REJECTED', reason, detail });

/** `HistoricalSemanticDepth` and `SemanticDepth` are the same frozen five rungs. */
const asSemanticDepth = (depth: HistoricalSemanticDepth): SemanticDepth => depth;

function compareAppearances(a: MapSceneAppearanceLocus, b: MapSceneAppearanceLocus): number {
  if (a.boundSp !== b.boundSp) return a.boundSp - b.boundSp;
  return a.bindingId < b.bindingId ? -1 : a.bindingId > b.bindingId ? 1 : 0;
}

function compareObjects(a: MapSceneObject, b: MapSceneObject): number {
  if (a.family !== b.family) return MAP_OBJECT_FAMILIES.indexOf(a.family) - MAP_OBJECT_FAMILIES.indexOf(b.family);
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const objectOf = (family: MapObjectFamily, id: string, disclosedAtDepth: SemanticDepth, loci: readonly MapSceneLocus[]): MapSceneObject =>
  ({ family, id, key: objectKey(family, id), disclosedAtDepth, loci: Object.freeze(loci) });

// R3 WP2 (AM-01 / AM-03): one position is read at five depths and again on every change, and what did not change is the very
// same list (or the very same topic). What is derived from it is therefore derived once, and stays the same object, so what is
// drawn from it is not made again. Disclosures are immutable; nothing is remembered once the list itself is let go.
interface Topics { readonly ok: true; readonly objects: readonly MapSceneObject[]; readonly homeOf: ReadonlyMap<string, CanonicalWorldAddress> }
interface Readings { readonly ok: true; readonly objects: readonly MapSceneObject[]; readonly ids: ReadonlySet<string> }
type Malformed = { readonly ok: false; readonly detail: string };
const NO_READINGS: Readings = { ok: true, objects: [], ids: new Set() };
const topicLists = new WeakMap<readonly DisclosedThread[], Topics | Malformed>();
const topicObjects = new WeakMap<DisclosedThread, { readonly address: CanonicalWorldAddress; readonly placement: string; readonly object: MapSceneObject }>();
const appearanceLists = new WeakMap<object, { readonly topics: Topics; readonly readings: Readings | Malformed }>();

function deriveTopics(threads: readonly DisclosedThread[]): Topics | Malformed {
  const homeOf = new Map<string, CanonicalWorldAddress>();
  const placements = new Set<string>();
  const objects: MapSceneObject[] = [];
  for (const thread of threads) {
    let known = topicObjects.get(thread);
    if (known === undefined) {
      const decoded = decodeDisclosedHome(thread.home, `world.threads[${thread.id}].home`);
      if (!decoded.ok) return { ok: false, detail: decoded.detail };
      known = { address: decoded.address, placement: worldAddressKey(decoded.address), object: objectOf('THREAD', thread.id, 'WORLD', [{ kind: 'THREAD_HOME', threadId: thread.id, address: decoded.address }]) };
      topicObjects.set(thread, known);
    }
    if (placements.has(known.placement)) return { ok: false, detail: `world.threads[${thread.id}]: two Established Threads share one canonical placement` };
    placements.add(known.placement);
    if (homeOf.has(thread.id)) return { ok: false, detail: `world.threads[${thread.id}]: the same Thread is disclosed twice` };
    homeOf.set(thread.id, known.address);
    objects.push(known.object);
  }
  return { ok: true, objects: Object.freeze(objects.sort(compareObjects)), homeOf };
}
function topicsOf(threads: readonly DisclosedThread[]): Topics | Malformed {
  let known = topicLists.get(threads);
  if (known === undefined) { known = deriveTopics(threads); topicLists.set(threads, known); }
  return known;
}

type Appearance = Extract<HistoricalDisclosure['thread'], { status: 'DISCLOSED' }>['value']['threadReadingAppearances'][number];
function deriveAppearances(appearances: readonly Appearance[], topics: Topics): Readings | Malformed {
  // Two passes: the disclosed appearances are grouped by host Thread and ordered first, then
  // the ordinal is assigned per host Home over that host's own appearances only, so a Thread
  // appearing elsewhere in the world never renumbers an existing Thread's contextual slots.
  const perThread = new Map<string, { readingId: string; locus: MapSceneAppearanceLocus }[]>();
  for (const appearance of appearances) {
    const hostAddress = topics.homeOf.get(appearance.threadId);
    if (hostAddress === undefined) return { ok: false, detail: `thread.threadReadingAppearances[${appearance.bindingId}]: the host Thread is not known at TC` };
    const entry = { readingId: appearance.readingId, locus: { kind: 'CONTEXTUAL_APPEARANCE' as const, bindingId: appearance.bindingId, threadId: appearance.threadId, hostAddress, boundSp: appearance.boundSp, current: appearance.current, ordinal: 0 } };
    const bucket = perThread.get(appearance.threadId);
    if (bucket === undefined) perThread.set(appearance.threadId, [entry]); else bucket.push(entry);
  }
  const loci = new Map<string, MapSceneAppearanceLocus[]>();
  for (const bucket of perThread.values()) {
    bucket.sort((a, b) => compareAppearances(a.locus, b.locus)).forEach((entry, ordinal) => {
      const locus = { ...entry.locus, ordinal }; const known = loci.get(entry.readingId);
      if (known === undefined) loci.set(entry.readingId, [locus]); else known.push(locus);
    });
  }
  const objects = [...loci].map(([id, own]) => objectOf('READING', id, 'THREAD', own.sort(compareAppearances))).sort(compareObjects);
  return { ok: true, objects: Object.freeze(objects), ids: new Set(loci.keys()) };
}
function appearancesOf(appearances: readonly Appearance[], topics: Topics): Readings | Malformed {
  const known = appearanceLists.get(appearances);
  if (known !== undefined && known.topics === topics) return known.readings;
  const readings = deriveAppearances(appearances, topics);
  appearanceLists.set(appearances, { topics, readings });
  return readings;
}

/**
 * Builds the entitled scene from ONE disclosure. The caller must have obtained `disclosure`
 * for the same (Session, TC, depth) it is asking about; the mismatch guards below make a wrong
 * pairing a typed rejection rather than a plausible-looking wrong Map.
 */
export function deriveMapSceneFromDisclosure(disclosure: HistoricalDisclosure, request: MapProjectionRequest): MapSceneDerivation {
  if (disclosure.sessionId !== request.sessionId) {
    return reject('PROJECTION_SESSION_MISMATCH', `the disclosure covers Session ${disclosure.sessionId}, not ${request.sessionId}`);
  }
  if (disclosure.tc !== request.tc) {
    return reject('PROJECTION_TC_MISMATCH', `the disclosure is at TC ${disclosure.tc}, not ${request.tc}`);
  }
  if (asSemanticDepth(disclosure.depth) !== request.depth) {
    return reject('PROJECTION_DEPTH_MISMATCH', `the disclosure was made at depth ${disclosure.depth}, not ${request.depth}`);
  }

  const topics = topicsOf(disclosure.world.threads as readonly DisclosedThread[]);
  if (!topics.ok) return reject('MALFORMED_WORLD', topics.detail);
  let readings: Readings = NO_READINGS;
  if (disclosure.thread.status === 'DISCLOSED') {
    const placed = appearancesOf(disclosure.thread.value.threadReadingAppearances, topics);
    if (!placed.ok) return reject('MALFORMED_WORLD', placed.detail);
    readings = placed;
  }
  const foci: MapSceneObject[] = [];
  if (disclosure.session.status === 'DISCLOSED') {
    // Deliberately no locus: an Emerging Focus is pregeographic, and the Thread it may have
    // been promoted to is a different canonical identity with a different geography.
    for (const id of new Set(disclosure.session.value.emergingFocuses.map((focus) => focus.id))) foci.push(objectOf('EMERGING_FOCUS', id, 'SESSION', []));
    foci.sort(compareObjects);
  }
  if (disclosure.analyticalObject.status === 'DISCLOSED') {
    // A Reading with no disclosed Thread appearance is entitled and ungeographic: an
    // ungrounded Reading has no Thread, and no Thread means no Home to be hosted by.
    const unplaced = [...new Set(disclosure.analyticalObject.value.readings.map((reading) => reading.id))].filter((id) => !readings.ids.has(id));
    if (unplaced.length > 0) readings = { ...readings, objects: [...readings.objects, ...unplaced.map((id) => objectOf('READING', id, 'ANALYTICAL_OBJECT', []))].sort(compareObjects) };
  }
  // In `compareObjects`' order: the families in theirs, each family's identities in theirs.
  const objects: readonly MapSceneObject[] = readings.objects.length + foci.length === 0 ? topics.objects : Object.freeze([...topics.objects, ...readings.objects, ...foci]);
  let keys: ReadonlySet<string> | null = null;

  const scene: MapScene = Object.freeze({
    sessionId: disclosure.sessionId,
    tc: disclosure.tc,
    liveHead: disclosure.liveHead,
    sealed: disclosure.sealed,
    depth: asSemanticDepth(disclosure.depth),
    rungs: Object.freeze({
      thread: disclosure.thread.status === 'DISCLOSED',
      session: disclosure.session.status === 'DISCLOSED',
      analyticalObject: disclosure.analyticalObject.status === 'DISCLOSED',
      sourceProvenance: disclosure.sourceProvenance.status === 'DISCLOSED',
    }),
    objects,
    homes: topics.objects,
    ungeographic: Object.freeze(objects.filter((object) => object.loci.length === 0)),
    get keys() { return (keys ??= new Set(objects.map((object) => object.key))); },
  });
  return { status: 'SCENE', scene };
}

/**
 * Derives the scene from what the client actually holds. `NOT_FETCHED` is the absence of a
 * fetch and says nothing about history; `UNAVAILABLE` is the server's typed refusal and is never
 * "unknown"; a disclosed-and-empty world is a correct, sparse Map.
 */
export function deriveMapScene(entry: HistoricalDisclosureEntry, request: MapProjectionRequest): MapSceneDerivation {
  switch (entry.status) {
    case 'NOT_FETCHED':
      return { status: 'PROJECTION_NOT_FETCHED' };
    case 'UNAVAILABLE':
      return { status: 'PROJECTION_UNAVAILABLE', code: entry.code };
    case 'FETCHED':
      return deriveMapSceneFromDisclosure(entry.value, request);
    default: {
      const exhaustive: never = entry;
      return exhaustive;
    }
  }
}

// ------------------------------------------------------------------------------------------
// Context freshness — the ONE rule (R2-01)
// ------------------------------------------------------------------------------------------

/**
 * The canonical projection tuple a disclosure was made for. Every derived Map value carries one,
 * so any surface or act can be checked against the store's CURRENT tuple with the same rule.
 */
export interface DisclosedProjectionTuple {
  readonly sessionId: string;
  readonly tc: number;
  readonly depth: SemanticDepth;
}

/** A disclosed projection and the scene derived from it, travelling together. */
export interface DisclosedProjectionContext {
  readonly disclosure: HistoricalDisclosure;
  readonly scene: MapScene;
}

export const MAP_PROJECTION_STALE_REASONS = Object.freeze([
  'NO_ADDRESSABLE_POSITION',
  'SESSION_CHANGED',
  'TEMPORAL_POSITION_CHANGED',
  'SEMANTIC_DEPTH_CHANGED',
  'CONTEXT_INCOHERENT',
] as const);
export type MapProjectionStaleReason = (typeof MAP_PROJECTION_STALE_REASONS)[number];

export type MapProjectionFreshness =
  | { readonly fresh: true }
  | { readonly fresh: false; readonly reason: MapProjectionStaleReason; readonly detail: string };

const FRESH: MapProjectionFreshness = Object.freeze({ fresh: true });
const stale = (reason: MapProjectionStaleReason, detail: string): MapProjectionFreshness => ({ fresh: false, reason, detail });

/**
 * THE freshness rule (R2-01). A disclosed projection is authority for exactly the canonical tuple
 * it was disclosed for, and for no other. Every render, hit test, accessible tree and promoted act
 * in T-04 answers this one question, so none of them can drift away from another.
 *
 * Semantic Zoom is disclosure, not magnification: when `MC.depth` moves, the scene disclosed at
 * the old rung stops being this Map. `FOLLOW_LIVE` advancing `LH`, a `PINNED` move to an earlier
 * Moment and a Session change are the same fact through a different door — the effective `TC` or
 * the Session no longer matches what was disclosed.
 *
 * A mismatch is a transient projection-availability state, not a new Product truth state: nothing
 * here infers a replacement, falls back to a shallower or deeper disclosure, or keeps the old
 * scene alive in any form. It fails closed until a matching `V` arrives.
 */
export function projectionTupleFreshness(state: CanonicalState, tuple: DisclosedProjectionTuple): MapProjectionFreshness {
  const request = mapProjectionRequest(state);
  if (request === null) {
    return stale('NO_ADDRESSABLE_POSITION', 'no authoritative committed Session Position has been mirrored; nothing is addressable');
  }
  if (tuple.sessionId !== request.sessionId) {
    return stale('SESSION_CHANGED', `disclosed for Session ${tuple.sessionId}; the store is on ${request.sessionId}`);
  }
  if (tuple.tc !== request.tc) {
    return stale('TEMPORAL_POSITION_CHANGED', `disclosed at TC ${tuple.tc}; the effective TC is now ${request.tc}`);
  }
  if (tuple.depth !== request.depth) {
    return stale('SEMANTIC_DEPTH_CHANGED', `disclosed at depth ${tuple.depth}; the camera now discloses ${request.depth}`);
  }
  return FRESH;
}

/**
 * The same rule over a context, plus the one check a tuple alone cannot make: that the disclosure
 * and the scene in this context are the same projection. A derivation guarantees that pairing,
 * but a hand-assembled context could pair a current scene with a foreign disclosure and use the
 * second as entitlement authority.
 */
export function mapContextFreshness(state: CanonicalState, context: DisclosedProjectionContext): MapProjectionFreshness {
  const { disclosure, scene } = context;
  if (disclosure.sessionId !== scene.sessionId || disclosure.tc !== scene.tc || asSemanticDepth(disclosure.depth) !== scene.depth) {
    return stale(
      'CONTEXT_INCOHERENT',
      `the disclosure (${disclosure.sessionId}, TC ${disclosure.tc}, ${disclosure.depth}) is not the projection this scene was derived from`,
    );
  }
  return projectionTupleFreshness(state, { sessionId: scene.sessionId, tc: scene.tc, depth: scene.depth });
}

/** The tuple a scene represents. */
export function sceneProjectionTuple(scene: MapScene): DisclosedProjectionTuple {
  return { sessionId: scene.sessionId, tc: scene.tc, depth: scene.depth };
}

export function mapSceneObject(scene: MapScene, family: MapObjectFamily, id: string): MapSceneObject | null {
  return scene.objects.find((object) => object.family === family && object.id === id) ?? null;
}

export function mapSceneContains(scene: MapScene, family: MapObjectFamily, id: string): boolean {
  return scene.keys.has(objectKey(family, id));
}

export function mapSceneObjectKey(family: MapObjectFamily, id: string): string {
  return objectKey(family, id);
}
