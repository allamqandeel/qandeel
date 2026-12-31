/**
 * T-12 §10 / §18 — coordinating the current canonical viewpoint into T-03C requests.
 *
 * > **Projection coordination writes no canonical state.**
 *
 * There is exactly ONE cache and this owner does not hold it: `bundle.projection` is the
 * `HistoricalDisclosureCache` the T-12P bootstrap created, and everything here writes into that one.
 * Nothing is remembered beside it — no second map of disclosures, no derived copy, no snapshot.
 *
 * ## The gate this adds, and the defect it closes
 *
 * The frozen cache is deliberately passive: `hold` observes the delivered revision and then writes
 * the entry UNCONDITIONALLY. `observeRevision` refuses to rewind a Session's revision, but the write
 * that follows it does not consult anything — so two open-head fetches of the SAME (Session, TC,
 * depth) that resolve out of order leave the OLDER disclosure held, silently, with nothing anywhere
 * able to tell. That is correct behaviour for a holder; deciding which response is still wanted is a
 * composition fact, and composition is here.
 *
 * So every fetch carries an epoch, and a response may write only if its epoch is still the latest one
 * issued for its exact key AND the runtime generation it was issued under is still current. A
 * response that loses that race is dropped — not held for a different key, not merged, not retried
 * into the newer one. Nothing is decided by a timer or by arrival order.
 *
 * ## Identity is proven against the payload, not assumed from the request
 *
 * A disclosure names the Session, the `tc` and the depth it IS. Those are compared with what was
 * asked for before anything is held, so a response that answers a different question — a different
 * Session above all — cannot become this viewpoint's truth even if a transport, a proxy or a cache
 * upstream confused two requests.
 *
 * ## The three technical states stay three
 *
 * A typed refusal is knowledge and is held as `UNAVAILABLE`. A transport failure is NOT knowledge:
 * nothing is held, the key stays `NOT_FETCHED`, and it stays retryable. Neither ever becomes an empty
 * world, and neither is ever converted into the other. No `V` is invented, no future material is
 * disclosed early, and no object is ghosted from a viewpoint the reader has left.
 *
 * ## Credentials
 *
 * `HistoricalProjectionApiConfig` captures the access token at construction and exposes no setter, so
 * a client held across a refresh would go on presenting the token it was born with. A client is
 * therefore built immediately before each request from the credential read at that instant — the same
 * rule T-12P's live driver follows, for the same reason — and a request whose credential belongs to a
 * replaced identity is never issued at all.
 *
 * ## The inspection (COSMOS-FINAL-01 F-1)
 *
 * `V = Disclose(K(TC), semanticDepth, inspectionContext)`. A request that carries the inspection the reader
 * holds is sent with it, and its answer is held under its own key in the same one cache: (Session, TC, depth,
 * the exact inspection). The server's resolution does not repeat the question, so it is bound to the question
 * by the key and the epoch alone: an answer is only ever held under the exact inspection it was asked for, and
 * a later inspection is a different key that never sees it. A plain request must come back with no resolution
 * and an inspected one with one; a payload that disagrees answers a different question and is not held.
 */

import {
  HistoricalTransportError,
  inspectionKey,
  type HistoricalDisclosure,
  type HistoricalDisclosureCache,
  coversLook,
  inspectedNow,
  createRegionPlanner,
  detailOf,
  regionsOf,
  type HistoricalInspectionRequest,
  type MapLook,
  type MapPartStore,
  type MapRegion,
  type HistoricalProjectionApiClient,
} from '../../projection';
import { decodeInspectionRef, type MapProjectionRequest } from '../../map';
import { SEMANTIC_DEPTHS, type InspectionRef, type SessionPosition } from '../../state';

/**
 * COSMOS-FINAL-01 F-1 — a Map projection request, optionally asked about the inspection the reader holds
 * (`V = Disclose(K(TC), depth, inspection)`). Absent: the plain V, exactly as before. The Map's own request type is
 * untouched; the inspection is composition's to add, from the canonical `IF_ref` alone (`inspectionRequestOf`).
 */
export interface ProjectionRequest extends MapProjectionRequest {
  readonly inspection?: HistoricalInspectionRequest;
}

/**
 * The inspection request a T-04 reference asks the server about: exactly the decoded identity, its version intent
 * (absent: "the then-current one at TC") and its contextual appearance (absent: none requested). Nothing is added,
 * guessed or widened; a reference that does not decode asks about nothing. It grants nothing: the server answers.
 */
export function inspectionRequestOf(ref: InspectionRef | null): HistoricalInspectionRequest | null {
  const decoded = decodeInspectionRef(ref);
  if (decoded === null) return null;
  return Object.freeze({
    family: decoded.family,
    id: decoded.id,
    ...(decoded.version === null ? {} : { version: decoded.version }),
    ...(decoded.appearance === null ? {} : { appearance: Object.freeze({ kind: decoded.appearance.kind, bindingId: decoded.appearance.bindingId }) }),
  });
}

/** The credential a request is authorized with, read fresh at every request boundary. */
export interface ProjectionCredential {
  readonly accessToken: string;
  readonly authGeneration: number;
}

export interface ProjectionCoordinatorOptions {
  readonly sessionId: string;
  readonly cache: HistoricalDisclosureCache;
  /** The authenticated identity this bundle belongs to. A request is never issued for another. */
  readonly authGeneration: number;
  readonly credential: () => ProjectionCredential | null;
  /** Builds a transport for ONE request. Never held across requests. */
  readonly createProjectionClient: (accessToken: string) => HistoricalProjectionApiClient;
  /** Whether this coordinator's runtime generation is still the current one. */
  readonly isCurrent: () => boolean;
  /**
   * R3 WP2 (AM-02): the parts this person's phone holds, and where the canonical camera rests (null: nothing addressable). With
   * them the five depths are one read, of what is around the camera. Absent: one plain read per depth, as before.
   */
  readonly live?: { readonly parts: MapPartStore; readonly look: () => (MapLook & { readonly tc: SessionPosition }) | null };
}

/** Why a fetch did not happen, or what it produced. Technical throughout; never a semantic claim. */
export type ProjectionFetchOutcome =
  | 'FETCHED'
  | 'UNAVAILABLE'
  | 'NOT_FETCHED'
  | 'ALREADY_HELD'
  | 'IN_FLIGHT'
  | 'NOT_AUTHENTICATED'
  | 'RETIRED'
  | 'STALE'
  | 'IDENTITY_MISMATCH';

export interface ProjectionCoordinator {
  /**
   * Make sure the disclosure for this exact request is held, fetching it once if it is not.
   *
   * Idempotent per key: a key already held, or already being fetched, issues nothing. That is what
   * keeps a render loop from becoming a fetch loop.
   */
  ensure(request: ProjectionRequest): Promise<ProjectionFetchOutcome>;
  /** Re-fetch a key whose held value the cache has invalidated. Same gate, same identity proof. */
  refresh(request: ProjectionRequest): Promise<ProjectionFetchOutcome>;
  /**
   * R3 WP2 (AM-02): the camera came to rest. What is known around it is asked for when it is not here yet; otherwise nothing is.
   */
  look(): void;
  /**
   * R3 WP2 (AM-02, AM-04): what is known where the camera is about to go, asked for before it travels. Settles when it is here (true),
   * or when it could not be read (false); it never holds the camera by itself.
   */
  prepare(to: MapLook): Promise<boolean>;
  /**
   * MAP-RECOVERY-01 (M4): a kept topic rename — every disclosure this Session holds (or is still fetching) at a position
   * other than `tc` is forgotten, so no position keeps showing the old name; a later read of it asks again.
   */
  forgetOtherPositions(tc: number): void;
  /**
   * Observe the moments the CACHE's contents actually changed.
   *
   * The frozen cache is passive and publishes nothing, so a reader cannot subscribe to it. This is
   * the notification for the writes THIS coordinator made — never a second copy of what it holds, and
   * never a claim about what is in it. Readers still ask the cache itself.
   */
  subscribe(listener: () => void): () => void;
  /** A counter that advances on each such change. The `useSyncExternalStore` snapshot. */
  revision(): number;
  /** How many fetches are outstanding. For proofs and for nothing else. */
  inFlightCount(): number;
  /** Retire every outstanding fetch: nothing issued under this coordinator may write again. */
  retire(): void;
}

const keyOf = (request: ProjectionRequest): string =>
  [request.sessionId, String(request.tc), request.depth, ...(request.inspection === undefined ? [] : [inspectionKey(request.inspection)])].join(' ');

/**
 * Whether a delivered disclosure IS the answer to the question that was asked.
 *
 * A response is data, and a payload that names a different Session, position or rung is not this
 * viewpoint's truth however well-formed it is.
 */
function answers(disclosure: HistoricalDisclosure, request: ProjectionRequest): boolean {
  return disclosure.sessionId === request.sessionId && disclosure.tc === request.tc && disclosure.depth === request.depth
    && (request.inspection === undefined) === (disclosure.inspection === null);
}

export function createProjectionCoordinator(options: ProjectionCoordinatorOptions): ProjectionCoordinator {
  const { sessionId, cache, authGeneration, credential, createProjectionClient, isCurrent, live } = options;
  const planner = createRegionPlanner();

  /** key -> the epoch of the most recent request issued for it. The whole staleness rule. */
  const latest = new Map<string, number>();
  const listeners = new Set<() => void>();
  let epochs = 0;
  let changes = 0;
  let retired = false;

  const changed = () => {
    changes += 1;
    for (const listener of Array.from(listeners)) listener();
  };

  /** R3 WP2: the one live-map read on its way, and the depths waiting for it. Every depth it answers is held at once. */
  let reading: { readonly tc: number; readonly done: Promise<ProjectionFetchOutcome> } | null = null;
  const mapped = (request: ProjectionRequest): boolean => live !== undefined && live.parts.server !== 'PLAIN' && request.inspection === undefined;
  const readMap = (request: ProjectionRequest, regions: readonly MapRegion[]): Promise<ProjectionFetchOutcome> => {
    const own: NonNullable<typeof reading> = { tc: request.tc, done: issue(request, regions).then((outcome) => {
      if (reading === own) reading = null;
      // The camera may have moved on meanwhile. A read that failed is not asked again until something changes.
      if (outcome === 'FETCHED') lookAgain();
      return outcome;
    }) };
    reading = own;
    return own.done;
  };
  const regionsHere = (tc: number): readonly MapRegion[] => { const at = live?.look() ?? null; return at === null || at.tc !== tc ? [] : planner.look(at); };
  /** The open or pinned position's held world, when it was read by region and is not whole. */
  const partial = (tc: number): readonly MapRegion[] | null => {
    const held = cache.lookup(sessionId, tc, 'SOURCE_PROVENANCE');
    return held.status !== 'FETCHED' || detailOf(held.value) === null ? null : regionsOf(held.value);
  };
  function lookAgain(): void {
    if (live === undefined || retired || reading !== null || !isCurrent()) return;
    const at = live.look();
    const held = at === null ? null : partial(at.tc);
    if (at === null || held === null || coversLook(held, at)) return;
    void readMap({ sessionId, tc: at.tc, depth: 'WORLD' }, planner.look(at));
  }

  async function issue(request: ProjectionRequest, regions: readonly MapRegion[] | null = null): Promise<ProjectionFetchOutcome> {
    if (retired || !isCurrent()) return 'RETIRED';
    // A request for another Session cannot be built from this bundle at all: the Session is the
    // bundle's, not the caller's, so a foreign viewpoint is refused before a URL exists.
    if (request.sessionId !== sessionId) return 'IDENTITY_MISMATCH';

    const held = credential();
    if (held === null) return 'NOT_AUTHENTICATED';
    // A credential belonging to a replaced identity never authorizes a request for this bundle.
    if (held.authGeneration !== authGeneration) return 'RETIRED';

    // R3 WP2: reads of the live map answer every depth, so they supersede each other whatever depth asked.
    const key = regions === null ? keyOf(request) : [request.sessionId, String(request.tc), 'MAP'].join(' ');
    const epoch = (epochs += 1);
    latest.set(key, epoch);

    // Built here, immediately before the request, from the credential read one line above.
    const client = createProjectionClient(held.accessToken);

    // R3 WP2 (AM-03): where the live map is read by part, a question about an inspection is too: every part is held, so opening a
    // topic costs its answer, not the world again.
    const about = request.inspection !== undefined && live?.parts.server === 'MAP' ? partial(request.tc) : null;
    let disclosures: readonly HistoricalDisclosure[];
    try {
      const asked = request.inspection === undefined ? { tc: request.tc, depth: request.depth } : { tc: request.tc, depth: request.depth, inspection: request.inspection };
      disclosures = regions === null && about === null ? [await client.fetchDisclosure(request.sessionId, asked)] : (await client.fetchLiveMap(request.sessionId, asked, regions ?? about ?? [])).disclosures;
    } catch (cause) {
      // The gate applies to a refusal exactly as it does to a success: a typed refusal that lost the
      // race describes a viewpoint whose answer has already been superseded, and writing it would
      // replace a newer truth with an older one.
      if (retired || !isCurrent()) return 'RETIRED';
      if (latest.get(key) !== epoch) return 'STALE';
      latest.delete(key);
      if (cause instanceof HistoricalTransportError && cause.failure.kind === 'UNAVAILABLE') {
        for (const depth of regions === null ? [request.depth] : SEMANTIC_DEPTHS) cache.holdUnavailable(request.sessionId, request.tc, depth, cause.failure.code, request.inspection);
        changed();
        return 'UNAVAILABLE';
      }
      // A transport failure is not knowledge. Nothing is held; the key stays NOT_FETCHED and
      // retryable, which is the truthful "we do not know" rather than an empty world.
      return 'NOT_FETCHED';
    }

    if (retired || !isCurrent()) return 'RETIRED';
    if (latest.get(key) !== epoch) return 'STALE';
    if (!disclosures.some((disclosure) => answers(disclosure, request))) {
      latest.delete(key);
      return 'IDENTITY_MISMATCH';
    }
    latest.delete(key);
    for (const disclosure of disclosures) cache.hold(disclosure, request.inspection);
    changed();
    return 'FETCHED';
  }

  const coordinator: ProjectionCoordinator = {
    ensure(request) {
      if (retired || !isCurrent()) return Promise.resolve<ProjectionFetchOutcome>('RETIRED');
      if (request.sessionId !== sessionId) return Promise.resolve<ProjectionFetchOutcome>('IDENTITY_MISMATCH');
      const key = keyOf(request);
      if (latest.has(key)) return Promise.resolve<ProjectionFetchOutcome>('IN_FLIGHT');
      // The cache is the one authority on what is already known. NOT_FETCHED is the only state that
      // warrants a request: a typed refusal is knowledge and is not re-asked on every render, and the
      // cache clears the two refusals that depend on the Live Head when a newer revision arrives.
      if (cache.lookup(request.sessionId, request.tc, request.depth, request.inspection).status !== 'NOT_FETCHED') {
        return Promise.resolve<ProjectionFetchOutcome>('ALREADY_HELD');
      }
      if (!mapped(request)) return issue(request);
      // One read answers every depth: another depth of the same position waits for the one on its way. A server that answers
      // plainly gave that depth alone, so this one is then asked for itself.
      const waiting = reading;
      if (waiting !== null && waiting.tc === request.tc) {
        return waiting.done.then((outcome) => (outcome === 'FETCHED' ? coordinator.ensure(request) : outcome));
      }
      return readMap(request, regionsHere(request.tc));
    },

    refresh(request) {
      return mapped(request) ? readMap(request, regionsHere(request.tc)) : issue(request);
    },

    look: lookAgain,

    async prepare(to) {
      for (let tries = 0; tries < 3; tries += 1) {
        const at = live?.look() ?? null;
        if (live === undefined || retired || !isCurrent() || at === null) return false;
        const held = partial(at.tc);
        if (held === null && cache.lookup(sessionId, at.tc, 'WORLD').status === 'FETCHED') return true; // a whole world: everything is here
        if (held !== null && coversLook(held, to)) return true;
        const regions = planner.ahead(to);
        const outcome = reading !== null ? await reading.done : await readMap({ sessionId, tc: at.tc, depth: 'WORLD' }, regions);
        if (outcome === 'NOT_FETCHED' || outcome === 'RETIRED' || outcome === 'NOT_AUTHENTICATED') return false;
      }
      return false;
    },

    forgetOtherPositions(tc) {
      if (retired) return;
      // A read still on its way for another position would land the old name: its epoch is retired with it.
      for (const key of [...latest.keys()]) if (key.split(' ')[1] !== String(tc)) latest.delete(key);
      cache.forgetOtherPositions(sessionId, tc);
      changed();
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    revision: () => changes,

    inFlightCount: () => latest.size,

    retire() {
      retired = true;
      // Every outstanding epoch is now unmatchable, so no response still in flight can write.
      latest.clear();
      listeners.clear();
    },
  };
  return coordinator;
}

const entries = new WeakMap<HistoricalDisclosure, ReturnType<HistoricalDisclosureCache['lookup']>>();
function entryOf(value: HistoricalDisclosure): ReturnType<HistoricalDisclosureCache['lookup']> {
  const held = entries.get(value) ?? Object.freeze({ status: 'FETCHED', value, sealed: value.sealed } as const);
  entries.set(value, held);
  return held;
}

/**
 * COSMOS-FINAL-01 F-1 — the ONE rule for what a viewpoint's inspection-reading surfaces (T-04's context, T-08's chrome)
 * read from the one cache: the inspected V when it is held for the inspection asked NOW (its key is that inspection,
 * so an answer about an earlier one is never read), otherwise the plain V. Both are the same disclosure; the inspected
 * one adds the server's answer about the inspection. R3 WP2: where the map is read by region, that answer is read with the
 * plain V of the same state of knowledge, which knows the regions read since. Nothing is fetched here.
 */
export function heldContextEntry(
  cache: HistoricalDisclosureCache,
  request: MapProjectionRequest,
  inspection: HistoricalInspectionRequest | null | undefined,
): ReturnType<HistoricalDisclosureCache['lookup']> {
  if (inspection !== null && inspection !== undefined) {
    const inspected = cache.lookup(request.sessionId, request.tc, request.depth, inspection);
    if (inspected.status === 'FETCHED') {
      const plain = cache.lookup(request.sessionId, request.tc, request.depth);
      const value = plain.status === 'FETCHED' ? inspectedNow(plain.value, inspected.value) : inspected.value;
      return value === inspected.value ? inspected : entryOf(value);
    }
  }
  return cache.lookup(request.sessionId, request.tc, request.depth);
}
