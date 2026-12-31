/**
 * T-12 — shared scaffolding for the integration proofs.
 *
 * Everything below the seams is REAL: the store is the production kernel constructed with the
 * production Map, temporal and Return authorities, the bootstrap is T-12P's own, the transports are
 * the frozen T-03 ones, and the disclosures are wire-legal. What is substituted is exactly the two
 * things a test cannot have — a Supabase project and a network — and both are substituted through
 * T-12P's own public injection points rather than by reaching inside anything.
 *
 * The foreground signal defaults to INACTIVE so the live driver issues no request of its own. A
 * driver polling on a real timer through a test's HTTP double would make every other assertion race
 * it; the lifecycle rules that need it awake say so explicitly.
 */

import { createInertVoiceNoteDevice } from '../../voice-note';
import type { CallDevice } from '../../call';
import {
  TEST_CONFIG,
  authPortDouble,
  committedEvent,
  httpDouble,
  liveFocusEvent,
  serveHappyPath,
  settle,
  snapshot,
  worldDisclosure,
  SESSION_A,
  SESSION_B,
  type AuthPortDouble,
  type HttpDouble,
  type Responder,
} from '../../runtime-entry/__fixtures__/runtime-entry';
import { createManualForegroundSignal, type ForegroundState, type ManualForegroundSignal } from '../../runtime-entry';
import { createEphemeralContinuityStorage, type ContinuityStorage, type ProcessMemory } from '../../continuity';
import { createEphemeralProductRecoveryStorage, type ProductRecoveryStorage } from '../../recovery';
import { createEphemeralPushDeviceStore, createInertPushPlatformPort, type PushDeviceStore, type PushPlatformPort } from '../../push';
import { NO_SHARED_LINKS, type SharedLinkSource } from '../../shared-world';
import {
  createEphemeralAppearancePreferenceStore,
  type AppearancePreferenceStore,
  type NativeAppearanceSink,
  type SystemAppearanceSource,
} from '../../appearance';
import {
  createIntegrationRuntime,
  type IntegrationPhase,
  type IntegrationRuntime,
  type IntegrationSessionRuntime,
} from '../runtime/integration-runtime';

export {
  TEST_CONFIG,
  SESSION_A,
  SESSION_B,
  authPortDouble,
  committedEvent,
  httpDouble,
  liveFocusEvent,
  serveHappyPath,
  settle,
  snapshot,
  worldDisclosure,
};
export type { AuthPortDouble, HttpDouble };

export interface IntegrationHarness {
  readonly runtime: IntegrationRuntime;
  readonly auth: AuthPortDouble;
  readonly http: HttpDouble;
  readonly foreground: ManualForegroundSignal;
  /** T-13: the in-memory Product recovery storage this runtime reads and writes. Fresh per harness unless supplied. */
  readonly recoveryStorage: ProductRecoveryStorage;
  /** R3 WP3: what this phone keeps of unfinished writing. Fresh per harness unless supplied. */
  readonly continuityStorage: ContinuityStorage;
  /** R3 WP3: the memory of the running app this harness stands for. */
  readonly process: ProcessMemory;
  /** The READY session runtime, or a thrown error naming the phase that was reached instead. */
  ready(): IntegrationSessionRuntime;
  phase(): IntegrationPhase;
  dispose(): void;
}

/** R3 WP3: a server on which a conversation exists only once it was asked for, under the id the app named. */
export function serveConversationsOnRequest(http: HttpDouble, existing: readonly string[] = []): Set<string> {
  const known = new Set(existing);
  const named = (url: string) => decodeURIComponent(/\/conversation\/sessions\/([^/?]+)/u.exec(url)?.[1] ?? '');
  http.on('/conversation/sessions', (call) => {
    if (call.method !== 'POST') return { status: 200, body: [] };
    const id = (JSON.parse(call.body ?? '{}') as { clientRequestId: string }).clientRequestId;
    known.add(id);
    return { status: 201, body: { id, status: 'ACTIVE' } };
  });
  http.on('/temporal', ({ url }) => (known.has(named(url)) ? { status: 200, body: snapshot({ sessionId: named(url), liveHead: null }) } : { status: 404, body: {} }));
  http.on('/temporal/events', ({ url }) => ({ status: 200, body: { sessionId: named(url), events: [] } }));
  http.on('/temporal/live-focus-events', ({ url }) => ({ status: 200, body: { sessionId: named(url), events: [] } }));
  return known;
}

export interface HarnessOptions {
  readonly initialSession?: { userId: string; accessToken: string } | null;
  readonly foreground?: ForegroundState;
  /** Skip the default happy-path routes so a test can register its own. */
  readonly serve?: boolean;
  readonly sessionId?: string;
  readonly liveHead?: number | null;
  /** T-13: a storage carried across two harnesses stands in for a storage that survived a process death. */
  readonly recoveryStorage?: ProductRecoveryStorage;
  /** R3 WP3: likewise for the unfinished writing. */
  readonly continuityStorage?: ContinuityStorage;
  /**
   * R3 WP3: the memory of the running app. By default the harness is an app already in the conversation `sessionId`, since
   * most proofs are about a conversation that exists; `{ current: null }` is a NEW opening of the app.
   */
  readonly process?: ProcessMemory;
  /** W3-01: the appearance edges. The store defaults to a fresh in-memory one; a shared one survives a "restart". */
  readonly appearanceStore?: AppearancePreferenceStore;
  readonly systemAppearance?: SystemAppearanceSource;
  readonly nativeAppearance?: NativeAppearanceSink;
  readonly pushPlatform?: PushPlatformPort;
  readonly pushDeviceStore?: PushDeviceStore;
  /** S4-04: where ANDEEL links arrive from; none unless a test brings its own. */
  readonly sharedLinks?: SharedLinkSource;
  /** S5-03B R1: the projection route, registered before the bootstrap fetches anything; the happy path otherwise. */
  readonly projection?: Responder;
  /** S8B-06 CP3: the call's device parts (fakes in a test); none by default, so the call is NOT_AVAILABLE. */
  readonly callDevice?: CallDevice;
}

/**
 * Builds an integration runtime and drives it to whatever phase the given inputs produce.
 *
 * `start()` is awaited and then settled, so a harness returns only once the bootstrap chain has run
 * to completion — which is what lets a test assert on the phase rather than on a promise.
 */
export async function harness(options: HarnessOptions = {}): Promise<IntegrationHarness> {
  const sessionId = options.sessionId ?? SESSION_A;
  const http = httpDouble();
  if (options.serve !== false) {
    serveHappyPath(http, {
      sessionId,
      snapshot: snapshot({ sessionId, liveHead: options.liveHead === undefined ? 1 : options.liveHead }),
    });
  }
  if (options.projection !== undefined) http.on('/historical-projection', options.projection);
  const auth = authPortDouble(options.initialSession === undefined ? { userId: 'user-1', accessToken: 'token-1' } : options.initialSession);
  const foreground = createManualForegroundSignal(options.foreground ?? 'INACTIVE');
  const recoveryStorage = options.recoveryStorage ?? createEphemeralProductRecoveryStorage();

  const continuityStorage = options.continuityStorage ?? createEphemeralContinuityStorage();
  const owner = options.initialSession === undefined ? 'user-1' : options.initialSession?.userId ?? null;
  const process: ProcessMemory = options.process ?? { current: owner === null ? null : { owner, sessionId, started: true } };

  const built = createIntegrationRuntime({
    continuity: { storage: continuityStorage, process },
    config: TEST_CONFIG,
    authPort: auth,
    foreground,
    httpFetch: http.fetch,
    recoveryStorage,
    appearanceStore: options.appearanceStore ?? createEphemeralAppearancePreferenceStore(),
    systemAppearance: options.systemAppearance,
    nativeAppearance: options.nativeAppearance ?? { apply: () => undefined },
    // A3-02: no notification system and an in-memory installation, unless a test brings its own.
    pushPlatform: options.pushPlatform ?? createInertPushPlatformPort(),
    pushDeviceStore: options.pushDeviceStore ?? createEphemeralPushDeviceStore(),
    sharedLinks: options.sharedLinks ?? NO_SHARED_LINKS,
    // S8B-03: an in-memory Voice Note device: no microphone, no player, no SQLite.
    voiceNoteDevice: createInertVoiceNoteDevice(),
    callDevice: options.callDevice ?? { platform: null, engine: null },
  });
  if (!built.ok) throw new Error(`the harness could not build a runtime: ${built.phase.detail}`);
  const runtime = built.runtime;

  await runtime.start();
  await settle();

  return {
    runtime,
    auth,
    http,
    foreground,
    recoveryStorage,
    continuityStorage,
    process,
    phase: () => runtime.getPhase(),
    ready() {
      const phase = runtime.getPhase();
      if (phase.kind !== 'READY') throw new Error(`expected READY, reached ${phase.kind}`);
      return phase.runtime;
    },
    dispose: () => runtime.dispose(),
  };
}
