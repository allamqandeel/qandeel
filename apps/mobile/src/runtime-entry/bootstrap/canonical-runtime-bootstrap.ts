/**
 * T-12P §2.6 / §8 — the canonical runtime bootstrap.
 *
 * The store must never be created from guessed Product truth, so this owner does the whole
 * sequence or none of it:
 *
 *   authenticated identity
 *   -> acquire ONE ANDEEL conversation Session
 *   -> fetch the authoritative temporal snapshot for that Session
 *   -> if (and only if) an addressable Live Head exists, fetch the WORLD disclosure at it
 *   -> derive the initial canonical state from already-frozen laws
 *   -> create the CanonicalStore exactly once
 *   -> READY
 *
 * WHAT IS NOT INVENTED HERE. A brand-new Session has no addressable position: `LH` is `null`, which
 * the kernel already defines as a technical absence sentinel — not `SP(0)`, not a Moment, never
 * addressable. So no `SP(1)` is fabricated, no `V` is fabricated, and no historical projection is
 * requested at all, because with no Live Head there is no legal `tc` to request one for. The
 * initial temporal mode is `FOLLOW_LIVE` because it is the only mode the kernel will accept at
 * construction: `PINNED` is rejected outright while `LH` is `null`, and neither act that could
 * establish `FOLLOW_LIVE` can run without a Live Head either. The camera is `initialCameraIntent()`
 * called with no arguments — not a default chosen here, but the canonical World/Z0 target that T-07
 * compares against, so constructing anything else would silently change what "Return to World"
 * means. `inspection` is `null`, the canonical "inspecting nothing".
 *
 * GENERATION SAFETY. Each attempt captures its generation and re-checks it before every step and
 * immediately before creating the store. A superseded attempt creates nothing and reports RETIRED,
 * so an old bootstrap can never become READY late or hand back a store nobody is watching.
 *
 * T-13 — RECOVERY GOES THROUGH THIS SAME SEQUENCE, NOT AROUND IT. A resumed Session arrives as
 * `existingSessionId` (the seam §2.5 already reserved for an already-authorized Session) and the
 * reader's durable viewpoint arrives as `initialViewpoint`. Nothing about the order changes: the
 * Session is validated by fetching its authoritative snapshot, the fresh `LH` / `LF` come from that
 * snapshot and never from storage, the viewpoint is judged against that snapshot — a pinned position
 * or a checkpoint beyond the fresh Live Head fails the attempt closed rather than being clamped — and
 * only then is the ONE store created, from fresh live truth plus the recovered `TM`, `IF_ref`, `MC`
 * and `RH`. The effective `TC` is derived by the kernel as always; it is never stored and never
 * supplied. A stale local frame therefore cannot exist: there is no store to render until the server
 * has answered.
 */
import { createRegionPlanner, HistoricalDisclosureCache, HistoricalTransportError, lookOf, type HistoricalProjectionApiClient } from '../../projection';
import { initialCameraIntent } from '../../map';
import {
  createCanonicalStore,
  sessionPosition,
  type CameraIntent,
  type CanonicalStateInit,
  type StoreDependencies,
} from '../../state';
import { TemporalTransportError, liveTruthFromSnapshot, type TemporalApiClient } from '../../temporal';
import { createSessionStart, SESSION_ALREADY_STARTED } from './session-start';
import { answerInTime } from './start-wait';
import type { ConversationSessionApiClient } from '../conversation/conversation-session-api';
import type {
  BootstrapFailure,
  BootstrapResult,
  CanonicalRuntimeBundle,
  InitialDisclosureDisposition,
  InitialViewpoint,
} from './bootstrap-types';

/** The authenticated identity a bootstrap attempt is bound to. */
export interface BootstrapIdentity {
  readonly userId: string;
  readonly accessToken: string;
  readonly authGeneration: number;
}

export interface BootstrapClients {
  readonly conversation: ConversationSessionApiClient;
  readonly temporal: TemporalApiClient;
  readonly projection: HistoricalProjectionApiClient;
}

export interface BootstrapRequest {
  readonly identity: BootstrapIdentity;
  readonly clients: BootstrapClients;
  /**
   * The runtime generation this attempt belongs to, and the predicate that says whether it is still
   * the current one. Checked before every step and before store creation.
   */
  readonly runtimeGeneration: number;
  readonly isCurrent: () => boolean;
  /**
   * Store dependencies. T-12P supplies none: the Map, temporal and Return authorities belong to
   * T-04, T-06 and T-07, and wiring them is T-12's composition job. A store built without them
   * still ingests authoritative live truth, which is all T-12P needs, and executes no promoted act
   * at all — which is the correct fail-closed posture for a runtime with no Product surface.
   */
  readonly storeDependencies?: StoreDependencies;
  /**
   * An already-authorized conversation Session id, for a test or integration seam. When supplied,
   * NO session is created — this is the "unless an explicit already-authorized session ID is
   * supplied" half of §2.5 and it is the only way to avoid the create call.
   *
   * T-13 is the one production caller: the id comes from the identity's validated Product recovery
   * record, and the snapshot fetch below is what validates the Session against server authority.
   */
  readonly existingSessionId?: string;
  /**
   * COSMOS E-2 corrections, Slice B (the Product Owner's D-2): the client request identity of a New Chat. With it the
   * one create call below is idempotent on the server (migration 0197); without it the call is the 0030 creation.
   */
  readonly clientRequestId?: string;
  /**
   * R3 WP3 (contract v2 §5.1): a new conversation that exists on this phone only, under the id minted for it. Nothing is
   * asked of the server: it has no position, no history and no record until `bundle.start.ensure()`. Its id is that
   * creation's request identity too.
   */
  readonly notStartedSessionId?: string;
  /**
   * T-13 — the reader's validated durable viewpoint, constructed INTO the store in place of the fresh
   * entry laws. Judged against the fresh snapshot first; refused whole if it is incoherent with it.
   */
  readonly initialViewpoint?: InitialViewpoint;
}

const failed = (failure: BootstrapFailure): BootstrapResult => ({ kind: 'FAILED', failure });

/**
 * T-13 — whether a durable viewpoint is possible under the fresh Live Head. The kernel's own
 * construction rule refuses `PINNED(t)` with `t > LH`; the checkpoints need the same judgement, because
 * a restoration is `PINNED(capturedTC)` and a captured position beyond the Live Head could never be
 * restored truthfully. Nothing is clamped, dropped or repaired: the first impossibility refuses all.
 */
function viewpointCoherenceIssue(viewpoint: InitialViewpoint, liveHead: number | null): string | null {
  if (viewpoint.temporal.kind === 'PINNED') {
    if (liveHead === null) return `PINNED(${viewpoint.temporal.at}) is impossible: the Session has no addressable Live Head`;
    if (viewpoint.temporal.at > liveHead) return `PINNED(${viewpoint.temporal.at}) is beyond the authoritative Live Head ${liveHead}`;
  }
  for (let index = 0; index < viewpoint.history.length; index += 1) {
    const captured = viewpoint.history[index].captured.tc;
    if (liveHead === null || captured > liveHead) {
      return `history[${index}] captured Session Position ${captured} is beyond the authoritative Live Head ${liveHead === null ? 'null' : liveHead}`;
    }
  }
  return null;
}

/**
 * Run one bootstrap attempt.
 *
 * Exactly one conversation Session is created per successful attempt, and never more: the single
 * `createSession` call below is the only one, and the caller (`createRuntimeEntryCoordinator`, or
 * T-12's own composition) guarantees one attempt per runtime generation. A token refresh does not
 * reach here at all, because it does not change the auth generation.
 */
export async function bootstrapCanonicalRuntime(request: BootstrapRequest): Promise<BootstrapResult> {
  const { identity, clients, runtimeGeneration, isCurrent } = request;
  if (!isCurrent()) return failed({ kind: 'RETIRED' });

  if (request.notStartedSessionId !== undefined) return emptyConversation(request, request.notStartedSessionId);

  // 1 — one conversation Session for this runtime generation.
  let sessionId: string;
  if (request.existingSessionId !== undefined) {
    sessionId = request.existingSessionId;
  } else {
    const outcome = await answerInTime(clients.conversation.createSession(identity.accessToken, request.clientRequestId),
      () => ({ kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK', detail: 'the creation was not answered in time' } as const));
    if (!isCurrent()) return failed({ kind: 'RETIRED' });
    if (outcome.kind !== 'CREATED') return failed({ kind: 'SESSION_ACQUISITION', outcome });
    sessionId = outcome.session.sessionId;
  }

  // 2 — the authoritative temporal snapshot. Validated by the transport before it is trusted.
  let snapshot;
  try {
    snapshot = await answerInTime(clients.temporal.fetchSessionTemporalState(sessionId), () => { throw new TemporalTransportError({ kind: 'NETWORK' }); });
  } catch (cause) {
    if (!isCurrent()) return failed({ kind: 'RETIRED' });
    return failed({ kind: 'SNAPSHOT', reason: snapshotReason(cause), detail: describe(cause, 'the temporal snapshot could not be read') });
  }
  if (!isCurrent()) return failed({ kind: 'RETIRED' });
  if (snapshot.sessionId !== sessionId) {
    return failed({
      kind: 'SNAPSHOT',
      reason: 'FAILED',
      detail: `snapshot names Session ${snapshot.sessionId}, requested ${sessionId}`,
    });
  }

  // 3 — the initial canonical state: fresh live truth from the snapshot, and either the frozen entry
  // laws or (T-13) the reader's validated durable viewpoint judged against that same snapshot.
  let init: CanonicalStateInit;
  try {
    init = {
      session: { id: sessionId },
      live: liveTruthFromSnapshot(snapshot),
      temporal: { kind: 'FOLLOW_LIVE' },
      inspection: null,
      camera: initialCameraIntent(),
    };
  } catch (cause) {
    return failed({ kind: 'INVALID_INITIAL_STATE', detail: describe(cause, 'the snapshot could not become live truth') });
  }
  if (request.initialViewpoint !== undefined) {
    const issue = viewpointCoherenceIssue(request.initialViewpoint, snapshot.liveHead);
    if (issue !== null) return failed({ kind: 'VIEWPOINT_INCOHERENT', detail: issue });
    // `live` stays the snapshot's. The four recovered fields replace the entry laws, by name.
    init = {
      session: init.session,
      live: init.live,
      temporal: request.initialViewpoint.temporal,
      inspection: request.initialViewpoint.inspection,
      camera: request.initialViewpoint.camera,
      history: request.initialViewpoint.history,
    };
  }

  // 4 — the initial WORLD disclosure, only where one is legal, at the viewpoint the reader will
  // actually stand on: the fresh Live Head when following Live, the exact pinned position otherwise.
  const projection = new HistoricalDisclosureCache();
  let initialDisclosure: InitialDisclosureDisposition = 'NOT_APPLICABLE';
  const initialTc = init.temporal.kind === 'PINNED' ? init.temporal.at : snapshot.liveHead;
  if (initialTc !== null) {
    initialDisclosure = await answerInTime(loadInitialDisclosure(clients.projection, projection, sessionId, initialTc, init.camera ?? null), () => 'NOT_FETCHED');
    if (!isCurrent()) return failed({ kind: 'RETIRED' });
  }

  // 5 — the last possible moment before the store exists. Nothing is created for a stale attempt.
  if (!isCurrent()) return failed({ kind: 'RETIRED' });

  let store;
  try {
    store = createCanonicalStore(init, request.storeDependencies ?? {});
  } catch (cause) {
    return failed({ kind: 'INVALID_INITIAL_STATE', detail: describe(cause, 'the canonical store refused the initial state') });
  }

  const bundle: CanonicalRuntimeBundle = {
    start: SESSION_ALREADY_STARTED,
    runtimeGeneration,
    authGeneration: identity.authGeneration,
    userId: identity.userId,
    sessionId,
    store,
    projection,
    initialDisclosure,
    cursors: {
      // The snapshot already established the mirror, so delivery resumes strictly after it.
      committedAfterSp: snapshot.liveHead === null ? null : sessionPosition(snapshot.liveHead),
      liveFocusAfterSp: snapshot.liveFocusAtSp === null ? null : sessionPosition(snapshot.liveFocusAtSp),
    },
  };
  return { kind: 'READY', bundle };
}

/** R3 WP3: the runtime of a conversation nobody has begun: the entry laws, no position, and nothing asked of the server. */
function emptyConversation(request: BootstrapRequest, sessionId: string): BootstrapResult {
  const { identity, clients, runtimeGeneration, isCurrent } = request;
  let store;
  try {
    store = createCanonicalStore({
      session: { id: sessionId },
      live: liveTruthFromSnapshot({ sessionId, liveHead: null, liveFocus: { kind: 'NONE' }, liveFocusAtSp: null }),
      temporal: { kind: 'FOLLOW_LIVE' },
      inspection: null,
      camera: initialCameraIntent(),
    }, request.storeDependencies ?? {});
  } catch (cause) {
    return failed({ kind: 'INVALID_INITIAL_STATE', detail: describe(cause, 'the canonical store refused the initial state') });
  }
  return {
    kind: 'READY',
    bundle: {
      start: createSessionStart(sessionId, () => clients.conversation.createSession(identity.accessToken, sessionId), isCurrent),
      runtimeGeneration,
      authGeneration: identity.authGeneration,
      userId: identity.userId,
      sessionId,
      store,
      projection: new HistoricalDisclosureCache(),
      initialDisclosure: 'NOT_APPLICABLE',
      cursors: { committedAfterSp: null, liveFocusAfterSp: null },
    },
  };
}

/**
 * Fetch the one WORLD disclosure at the initial viewpoint's position and hold whatever the server
 * actually said. For a fresh Session that is the Live Head; for a recovered `PINNED(t)` it is `t`.
 *
 * A typed refusal is held as `UNAVAILABLE` — it is knowledge, and the frozen contract keeps it
 * distinct from "not fetched". A transport failure holds nothing: the cache stays `NOT_FETCHED`,
 * which is the truthful "we do not know" and stays retryable. Neither becomes an empty world, and
 * neither blocks the runtime: a reader with no projection sees the technical state, which is
 * correct, rather than a fabricated one.
 */
async function loadInitialDisclosure(
  client: HistoricalProjectionApiClient,
  cache: HistoricalDisclosureCache,
  sessionId: string,
  tc: number,
  camera: CameraIntent | null,
): Promise<InitialDisclosureDisposition> {
  try {
    // R3 WP2 (AM-02): the world as it opens - every topic, and what is known around where the camera opens - in one read.
    const at = lookOf(camera ?? initialCameraIntent());
    const disclosures = client.parts === null || at === null
      ? [await client.fetchDisclosure(sessionId, { tc })]
      : (await client.fetchLiveMap(sessionId, { tc }, createRegionPlanner().look(at))).disclosures;
    for (const disclosure of disclosures) cache.hold(disclosure);
    return 'FETCHED';
  } catch (cause) {
    if (cause instanceof HistoricalTransportError && cause.failure.kind === 'UNAVAILABLE') {
      cache.holdUnavailable(sessionId, tc, 'WORLD', cause.failure.code);
      return 'UNAVAILABLE';
    }
    return 'NOT_FETCHED';
  }
}

function snapshotReason(cause: unknown): 'NETWORK' | 'GONE' | 'FAILED' {
  if (!(cause instanceof TemporalTransportError)) return 'FAILED';
  if (cause.failure.kind === 'NETWORK') return 'NETWORK';
  return cause.failure.kind === 'HTTP' && (cause.failure.status === 403 || cause.failure.status === 404) ? 'GONE' : 'FAILED';
}

function describe(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message !== '' ? cause.message : fallback;
}
