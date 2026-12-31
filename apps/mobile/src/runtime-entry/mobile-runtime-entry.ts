/**
 * T-12P §5 / §12 — the one coordinator that assembles the runtime entry, and the only place the
 * private pieces (the Supabase client, the auth session store, the scheduler) are constructed.
 *
 * It exists so that "one ANDEEL conversation Session per authenticated runtime generation" is a
 * property of the code rather than a rule a caller has to remember. A rerender, a remount or a
 * second call cannot produce a second Session: `bootstrap()` memoises its in-flight promise per
 * auth generation, and a token refresh does not change the auth generation, so it does not reach
 * the create call at all.
 *
 * COSMOS E-2 corrections, Slice B (Product Owner D-2, 2026-11-20): a person may hold several
 * conversations. The integration owner opens the next one by `rebind()` — retiring the runtime
 * generation while the auth generation stays — and bootstrapping again, so there is still exactly one
 * Session per runtime generation, and a New Chat carries a `clientRequestId` the server answers
 * idempotently.
 *
 * Identity replacement and sign-out retire the runtime generation. Everything bound to it — the
 * store, the projection cache, the live driver — is then stale by construction, and every late
 * async completion is dropped rather than applied.
 *
 * AC-01 — CREDENTIAL FRESHNESS IS A PROPERTY OF THE SEAM, NOT OF EACH CLIENT. A refresh keeps the
 * auth generation, which is precisely why it must not create a second Session — and precisely why
 * it cannot be allowed to leave a captured token behind either. The bootstrap clients used to be
 * built from the access token as it stood at bootstrap and would have gone on presenting it for
 * the life of the attempt. They are now built on `createAuthorizedFetch`, which decides the bearer
 * at the moment of each request. The live driver and T-12's projection coordinator reach the same
 * property the other way, by building a transport immediately before each request; neither is
 * changed here, and `credential-freshness.test.ts` proves all of them together.
 *
 * Nothing here mounts anything. T-12 composes the bundle this produces into the Product shell;
 * T-12P deliberately leaves `FoundationShell` as the route output.
 */
import { createMapPartStore, HistoricalProjectionApiClient, type MapPartStore } from '../projection';
import { TemporalApiClient } from '../temporal';
import { createAuthSessionStorage, type AuthSessionStorage } from './auth/auth-session-storage';
import { createMobileAuthAuthority, type MobileAuthAuthority } from './auth/mobile-auth-authority';
import { createAuthorizationHeader, createAuthorizedFetch, NO_CAPTURED_CREDENTIAL } from './auth/request-credential';
import { createSupabaseAuthPort, type SupabaseAuthPort } from './auth/supabase-auth-port';
import { CallTruthApiClient, callConnectUrl } from './call-truth-api';
import { bootstrapCanonicalRuntime } from './bootstrap/canonical-runtime-bootstrap';
import type { BootstrapResult, CanonicalRuntimeBundle, InitialViewpoint } from './bootstrap/bootstrap-types';
import { ConversationSessionApiClient, type RuntimeHttpFetch } from './conversation/conversation-session-api';
import { ConversationCatalogApiClient } from './conversation/conversation-catalog-api';
import { CurrentPersonalWorldApiClient } from './conversation/current-personal-world-api';
import { ConversationTurnApiClient } from './conversation/conversation-turn-api';
import { AccountApiClient, LoginIdAvailabilityClient } from './account/account-api';
import { UnderstandingApiClient } from './understanding-api';
import { ActivityApiClient } from './activity-api';
import { InteractionPreferencesApiClient } from './interaction-preferences-api';
import { ReplyActionApiClient } from './conversation/reply-action-api';
import { IntroductionsApiClient } from './introductions-api';
import { IntroductionProposalsApiClient } from './introduction-proposals-api';
import { IntroductionWorldsApiClient } from './introduction-worlds-api';
import { IntroductionAlertsApiClient } from './introduction-alerts-api';
import { ReplayApiClient } from './replay-api';
import { ReplayHistoryApiClient } from './replay-history-api';
import { IntroductionsEnrollmentApiClient } from './introductions-enrollment-api';
import { IntroductionSharingApiClient, type IntroductionSharingFetch } from './introduction-sharing-api';
import { IntroductionContinuationApiClient } from './introduction-continuation-api';
import { PushApiClient } from './push-api';
import { SharedWorldApiClient } from './shared-world-api';
import { PublicWorldApiClient } from './public-world-api';
import { VoiceNoteApiClient, type VoiceNoteFetch } from '../voice-note/voice-note-api';
import { TransientMediaApiClient, type TransientMediaFetch } from '../original-audio/transient-media-api';
import { createReplayVideoApi } from '../replay-video/video-api';
import type { ReplayExportAudioFetch } from '../replay-export/export-audio';
import type { ReplayVideoTransports } from '../replay-video/runtime';
import {
  createAppStateForegroundSignal,
  type ForegroundSignal,
} from './lifecycle/foreground-signal';
import {
  createForegroundLiveDriver,
  type ForegroundLiveDriver,
} from './live/foreground-live-driver';
import { createCatchUpSchedule, type CatchUpScheduleOptions } from './live/live-driver-scheduler';
import {
  describeConfigFailure,
  readMobilePublicConfig,
  type MobilePublicConfig,
  type MobilePublicConfigFailure,
} from './config/mobile-public-config';
import type { StoreDependencies } from '../state';

export interface MobileRuntimeEntryOptions {
  /**
   * Explicit public config. Production omits it and the validated Expo `extra` is read instead;
   * the tests supply one so config rules are provable without a build.
   */
  readonly config?: MobilePublicConfig;
  /** Substituted by the tests. Production builds the real Supabase-backed port. */
  readonly authPort?: SupabaseAuthPort;
  readonly authStorage?: AuthSessionStorage;
  readonly foreground?: ForegroundSignal;
  /** The HTTP implementation for every request this layer makes. Defaults to the platform `fetch`. */
  readonly httpFetch?: RuntimeHttpFetch;
  readonly schedule?: CatchUpScheduleOptions;
}

export interface BootstrapOverrides {
  /** Wired by T-12 when it composes the Product surfaces. T-12P passes none. */
  readonly storeDependencies?: StoreDependencies;
  /**
   * An already-authorized Session id for a test or integration seam. Skips creation entirely.
   * T-13 passes the Session locator of the identity's validated Product recovery record here.
   */
  readonly existingSessionId?: string;
  /** T-13 — the validated durable viewpoint the store is constructed from, judged against the fresh snapshot. */
  readonly initialViewpoint?: InitialViewpoint;
  /**
   * COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20): the request identity of a New Chat, minted
   * once per tap by the integration owner. The create call is then idempotent on the server (migration 0197).
   */
  readonly clientRequestId?: string;
  /** R3 WP3: open a new conversation on this phone only, under this id; its record is created by the first act in it. */
  readonly notStartedSessionId?: string;
}

export interface MobileRuntimeEntry {
  readonly config: MobilePublicConfig;
  readonly auth: MobileAuthAuthority;
  /**
   * A3-01 — the ONE foreground signal this entry already owns (shared by auth refresh and the live driver), read by the
   * Activity attention seam so it installs no second platform listener.
   */
  readonly foreground: ForegroundSignal;
  /** Restore the persisted session and begin observing auth. Idempotent. */
  start(): Promise<void>;
  /**
   * Bootstrap the canonical runtime for the currently authenticated identity.
   *
   * Called twice for the same identity it returns the SAME attempt, so a rerender cannot create a
   * second conversation Session. After a sign-out or a user replacement the generation is retired
   * and the next call is a genuinely new attempt.
   */
  bootstrap(overrides?: BootstrapOverrides): Promise<BootstrapResult>;
  /**
   * COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20): retire the current runtime generation WITHOUT
   * touching the auth generation, so the next `bootstrap()` for the SAME identity is a genuinely new attempt — the
   * "separate session-runtime lifecycle under the same authentication generation" a conversation switch needs.
   * Everything bound to the retired generation (store, projection cache, live driver, writer) is stale by construction
   * and every late completion is dropped, exactly as after an identity replacement. Nothing is created here.
   */
  rebind(): void;
  /**
   * The live driver for a bundle this coordinator produced.
   *
   * There is at most ONE driver per runtime generation: asking twice returns the same one. Two
   * drivers on one generation would poll the same streams concurrently, which is precisely the
   * overlap the contract forbids, so it is prevented here rather than left to a caller's discipline.
   */
  liveDriverFor(bundle: CanonicalRuntimeBundle): ForegroundLiveDriver;
  /**
   * W1A-01 — the Conversation turn transport for a bundle this coordinator produced.
   *
   * Built on the AC-01 request-time seam bound to the bundle's OWN auth generation, so a token
   * refresh is carried on the next request and a replaced identity's request is refused before it
   * is issued. The client holds no credential and no Session of its own: the caller passes the
   * bundle's Session id with every request.
   */
  conversationTurnsFor(bundle: CanonicalRuntimeBundle): ConversationTurnApiClient;
  /** Slice B: the person's own conversation catalog, on the same identity-bound seam. */
  conversationCatalogFor(bundle: CanonicalRuntimeBundle): ConversationCatalogApiClient;
  /** Slice C (D-5, Option U): the person's CURRENT Personal World, on the same identity-bound seam. */
  currentPersonalWorldFor(bundle: CanonicalRuntimeBundle): CurrentPersonalWorldApiClient;
  /** R3 WP2 (AM-03): the parts of the person's map this phone holds in memory, for this identity alone. */
  mapPartsFor(bundle: CanonicalRuntimeBundle): MapPartStore;
  /**
   * W1B-01 — the account client for a bundle this coordinator produced, on the same AC-01 seam bound
   * to the bundle's own auth generation: a replaced identity's request is refused before it is issued.
   */
  accountFor(bundle: CanonicalRuntimeBundle): AccountApiClient;
  /**
   * W3-MEGA-U — the ANDEEL Understanding client for a bundle this coordinator produced, on the same AC-01 seam bound
   * to the bundle's own auth generation: a replaced identity's request is refused before it is issued.
   */
  understandingFor(bundle: CanonicalRuntimeBundle): UnderstandingApiClient;
  /**
   * A3-01 — the Activity client for a bundle this coordinator produced, on the same AC-01 seam bound to the bundle's own
   * auth generation: a replaced identity's request is refused before it is issued.
   */
  activityFor(bundle: CanonicalRuntimeBundle): ActivityApiClient;
  /**
   * IP-IMP-01 — the Interaction Preferences client for a bundle this coordinator produced, on the same AC-01 seam bound
   * to the bundle's own auth generation: a replaced identity's request is refused before it is issued.
   */
  interactionPreferencesFor(bundle: CanonicalRuntimeBundle): InteractionPreferencesApiClient;
  /**
   * RECOVERY-01 Task 9 — the prepared-actions client (open / set aside what a reply prepared) for a bundle this coordinator
   * produced, on the same AC-01 seam bound to the bundle's own auth generation. Optional: absent, no action is offered.
   */
  replyActionsFor?(bundle: CanonicalRuntimeBundle): ReplyActionApiClient;
  /**
   * S6-01 — the Introductions preparation client for a bundle this coordinator produced, on the same AC-01 seam bound to
   * the bundle's own auth generation: a replaced identity's request is refused before it is issued.
   */
  introductionsFor(bundle: CanonicalRuntimeBundle): IntroductionsApiClient;
  /**
   * S6-04 — the private Introduction proposals client for a bundle this coordinator produced, on the same AC-01 seam bound
   * to the bundle's own auth generation: a replaced identity's request is refused before it is issued.
   */
  introductionProposalsFor(bundle: CanonicalRuntimeBundle): IntroductionProposalsApiClient;
  /**
   * S6-05 — the Introduction World client (the two humans' words, END and the closed history) for a bundle this
   * coordinator produced, on the same AC-01 seam bound to the bundle's own auth generation: a replaced identity's request
   * is refused before it is issued.
   */
  introductionWorldsFor(bundle: CanonicalRuntimeBundle): IntroductionWorldsApiClient;
  /** S6-07 — the per-Introduction alerts client (0167), on the same AC-01 seam bound to the bundle's own auth generation. */
  introductionAlertsFor(bundle: CanonicalRuntimeBundle): IntroductionAlertsApiClient;
  /**
   * S7-02 — the Personal Replay entry client (the S7-01 capability and conversation reads, REPLAY-RECOVERY-01's one open
   * act, and the committed-unit events a selection is proven against), on the same AC-01 seam bound to the bundle's own
   * auth generation.
   */
  replayFor(bundle: CanonicalRuntimeBundle): ReplayApiClient;
  /**
   * S7-04 — the Personal Replay player's history reads (version, moments, analysis), on the same AC-01 seam bound to the
   * bundle's own auth generation. A replaced identity's request is refused before it is issued. REPLAY-RECOVERY-01 (0209
   * section 7b): the player's lifecycle client (preview, finalize, reopen) is RETIRED, superseded by the one open act.
   */
  replayHistoryFor(bundle: CanonicalRuntimeBundle): ReplayHistoryApiClient;
  /** S6-07 — the governed enrollment and the withdrawal of one consent (0165), on the same AC-01 seam bound to the bundle's own auth generation. */
  introductionsEnrollmentFor(bundle: CanonicalRuntimeBundle): IntroductionsEnrollmentApiClient;
  /**
   * S6-06 — the Introduction sharing client (text shares, the three-stage photo, the display-name consent and the reader's
   * own shares) for a bundle this coordinator produced, on the same AC-01 seam bound to the bundle's own auth generation.
   */
  introductionSharingFor(bundle: CanonicalRuntimeBundle): IntroductionSharingApiClient;
  /** S6-06 — SUCCESS and resuming Introductions, on the same AC-01 seam bound to the bundle's own auth generation. */
  introductionContinuationFor(bundle: CanonicalRuntimeBundle): IntroductionContinuationApiClient;
  /**
   * S8B-03 — the Voice Note client for a bundle this coordinator produced, on the same AC-01 seam bound to the bundle's own
   * auth generation, and the bearer header the media player is handed for the note's bytes (null for another identity).
   */
  voiceNotesFor(bundle: CanonicalRuntimeBundle): { readonly api: VoiceNoteApiClient; readonly authorization: () => Record<string, string> | null };
  /**
   * S8B-06 CP3 — the live call's server-side reads for a bundle this coordinator produced: the call truth on the same AC-01
   * seam bound to the bundle's own auth generation, the call channel's address, and the bearer the channel is opened with
   * (null for another identity). No socket is opened here.
   */
  callsFor(bundle: CanonicalRuntimeBundle): { readonly truth: CallTruthApiClient; readonly connectUrl: string | null; readonly authorization: () => Record<string, string> | null };
  /**
   * S8B-07 CP1-B — the Replay Media Service's client for a bundle this coordinator produced, on the same AC-01 seam bound to
   * the bundle's own auth generation (the Replay pool's own origin, INFRA-07 P-1, never the API's), and the bearer header
   * the player is handed for the audio. Null when no Replay Media origin is configured (`NONE`).
   */
  transientMediaFor(bundle: CanonicalRuntimeBundle): { readonly api: TransientMediaApiClient; readonly authorization: () => Record<string, string> | null } | null;
  /**
   * S8B-07 CP2-B G-1 — «إنشاء فيديو»'s transports for a bundle this coordinator produced: the API's creator path (0207 10b)
   * and the Replay Media Service's export and delivery routes, each on the same AC-01 seam bound to the bundle's own auth
   * generation, and the bearer header for the native audio fetch and upload. Null when no Replay Media origin is
   * configured (nothing is then offered). Optional: an entry without it offers no video.
   */
  replayVideoFor?(bundle: CanonicalRuntimeBundle): ReplayVideoTransports | null;
  /**
   * A3-02 — the device-registration client for a bundle this coordinator produced, on the same AC-01 seam bound to the
   * bundle's own auth generation: a replaced identity's request is refused before it is issued.
   */
  pushFor(bundle: CanonicalRuntimeBundle): PushApiClient;
  /**
   * S4-01 — the Shared World client for a bundle this coordinator produced, on the same AC-01 seam bound to the bundle's
   * own auth generation: a replaced identity's request is refused before it is issued.
   */
  sharedWorldsFor(bundle: CanonicalRuntimeBundle): SharedWorldApiClient;
  /**
   * S5-01 — the Public World client for a bundle this coordinator produced, on the same AC-01 seam bound to the bundle's
   * own auth generation: a replaced identity's request is refused before it is issued.
   */
  publicWorldFor(bundle: CanonicalRuntimeBundle): PublicWorldApiClient;
  /**
   * W1B-01 — the one signed-out account question: may a Login ID still be chosen. It carries no
   * credential, because there is no account yet.
   */
  readonly loginIds: LoginIdAvailabilityClient;
  /** The runtime generation currently in force. */
  currentRuntimeGeneration(): number;
  dispose(): void;
}

export type MobileRuntimeEntryResult =
  | { readonly ok: true; readonly runtime: MobileRuntimeEntry }
  | { readonly ok: false; readonly failure: MobilePublicConfigFailure; readonly detail: string };

/**
 * Build the runtime entry, or fail closed.
 *
 * A malformed or absent public config is a hard stop here: it is far better to refuse to build a
 * runtime than to build one pointing at nothing, or at the wrong backend.
 */
export function createMobileRuntimeEntry(options: MobileRuntimeEntryOptions = {}): MobileRuntimeEntryResult {
  let config = options.config;
  if (config === undefined) {
    const read = readMobilePublicConfig();
    if (!read.ok) return { ok: false, failure: read.failure, detail: describeConfigFailure(read.failure) };
    config = read.config;
  }

  const foreground = options.foreground ?? createAppStateForegroundSignal();
  const port =
    options.authPort ??
    createSupabaseAuthPort({ config, storage: options.authStorage ?? createAuthSessionStorage() });
  const auth = createMobileAuthAuthority({ port, foreground });
  const httpFetch: RuntimeHttpFetch =
    options.httpFetch ?? ((input, init) => fetch(input, init as RequestInit) as unknown as ReturnType<RuntimeHttpFetch>);
  const schedule = createCatchUpSchedule(options.schedule ?? {});

  let runtimeGeneration = 0;
  let bootstrappedAuthGeneration: number | null = null;
  let inFlight: Promise<BootstrapResult> | null = null;
  let disposed = false;
  let liveDriver: { generation: number; driver: ForegroundLiveDriver } | null = null;

  /**
   * Retire the current runtime generation. Everything bound to the old one becomes stale.
   *
   * The driver is disposed rather than merely orphaned: it holds a foreground subscription and a
   * scheduled timer, so leaving it alive would keep polling for an identity that no longer exists.
   * Its own generation gate would refuse to APPLY anything, but it would still issue requests.
   */
  function retire(): void {
    runtimeGeneration += 1;
    bootstrappedAuthGeneration = null;
    inFlight = null;
    liveDriver?.driver.dispose();
    liveDriver = null;
  }

  const unsubscribeAuth = auth.subscribe((state) => {
    if (disposed) return;
    if (state.kind === 'AUTHENTICATED') {
      // A token refresh keeps the generation, so it must NOT retire the runtime. Only a different
      // identity does — which is exactly what a changed auth generation means.
      if (bootstrappedAuthGeneration !== null && bootstrappedAuthGeneration !== state.authGeneration) retire();
      return;
    }
    if (bootstrappedAuthGeneration !== null) retire();
  });

  const credential = () => {
    const state = auth.getState();
    return state.kind === 'AUTHENTICATED'
      ? { accessToken: state.accessToken, authGeneration: state.authGeneration }
      : null;
  };

  /**
   * AC-01 — the HTTP implementation every request issued on behalf of ONE identity goes through.
   *
   * Bound to an auth generation rather than to a token, because that is what identifies the reader:
   * a refresh keeps the generation and the seam simply carries the new token, while a replacement
   * changes it and the seam refuses instead of authorizing a request for the wrong person.
   */
  // R3 WP2 (AM-03): the parts of the map held for the ONE signed-in person of this generation; a new identity starts from nothing.
  let mapParts: { readonly authGeneration: number; readonly store: MapPartStore } | null = null;
  const mapPartsFor = (authGeneration: number): MapPartStore => {
    if (mapParts === null || mapParts.authGeneration !== authGeneration) mapParts = { authGeneration, store: createMapPartStore() };
    return mapParts.store;
  };
  const authorizedFetchFor = (authGeneration: number): RuntimeHttpFetch =>
    createAuthorizedFetch({ credential, authGeneration, fetch: httpFetch });

  const runtime: MobileRuntimeEntry = {
    config,
    auth,
    foreground,
    async start() {
      await auth.start();
    },
    bootstrap(overrides = {}) {
      if (disposed) return Promise.resolve({ kind: 'FAILED', failure: { kind: 'RETIRED' } } as BootstrapResult);
      const state = auth.getState();
      if (state.kind !== 'AUTHENTICATED') {
        return Promise.resolve({ kind: 'FAILED', failure: { kind: 'NOT_AUTHENTICATED' } } as BootstrapResult);
      }
      if (inFlight !== null && bootstrappedAuthGeneration === state.authGeneration) return inFlight;

      const generation = runtimeGeneration;
      bootstrappedAuthGeneration = state.authGeneration;
      // AC-01. Every client this attempt uses is built on the seam, so the bearer on each request
      // is the credential as it stands AT THAT REQUEST. The two frozen T-03 transports capture
      // `NO_CAPTURED_CREDENTIAL` rather than the live token: the seam overwrites the header before
      // every request, so a real token here would be dead weight that a later change could
      // resurrect as a stale bearer without any test noticing.
      //
      // `identity.accessToken` below is NOT what authorizes the Session create — the seam is. It
      // stays because it is a true statement about the identity this attempt is bound to, and
      // because `bootstrapCanonicalRuntime` is exported and must remain usable by a caller that
      // supplies its own plain transport.
      const authorized = authorizedFetchFor(state.authGeneration);
      const attempt = bootstrapCanonicalRuntime({
        identity: { userId: state.userId, accessToken: state.accessToken, authGeneration: state.authGeneration },
        clients: {
          conversation: new ConversationSessionApiClient({ baseUrl: config.apiBaseUrl, fetch: authorized }),
          temporal: new TemporalApiClient({ baseUrl: config.apiBaseUrl, accessToken: NO_CAPTURED_CREDENTIAL, fetch: authorized }),
          projection: new HistoricalProjectionApiClient({
            baseUrl: config.apiBaseUrl,
            accessToken: NO_CAPTURED_CREDENTIAL,
            fetch: authorized,
            parts: mapPartsFor(state.authGeneration),
          }),
        },
        runtimeGeneration: generation,
        isCurrent: () => !disposed && runtimeGeneration === generation,
        storeDependencies: overrides.storeDependencies,
        existingSessionId: overrides.existingSessionId,
        initialViewpoint: overrides.initialViewpoint,
        clientRequestId: overrides.clientRequestId,
        notStartedSessionId: overrides.notStartedSessionId,
      });
      inFlight = attempt;
      return attempt;
    },
    rebind() {
      if (disposed) return;
      retire();
    },
    liveDriverFor(bundle) {
      if (liveDriver !== null && liveDriver.generation === bundle.runtimeGeneration) return liveDriver.driver;
      // A bundle from a different generation gets its own driver, and the previous one is retired
      // rather than left running.
      liveDriver?.driver.dispose();
      const driver = createForegroundLiveDriver({
        bundle,
        credential,
        createTemporalClient: (accessToken) =>
          new TemporalApiClient({ baseUrl: config.apiBaseUrl, accessToken, fetch: httpFetch }),
        foreground,
        isCurrent: () => !disposed && runtimeGeneration === bundle.runtimeGeneration,
        schedule,
        // CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2: the temporal v2 delivery - the same snapshot, with the knowledge revision.
        knowledge: true,
      });
      liveDriver = { generation: bundle.runtimeGeneration, driver };
      return driver;
    },
    conversationTurnsFor(bundle) {
      return new ConversationTurnApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    conversationCatalogFor(bundle) {
      return new ConversationCatalogApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    currentPersonalWorldFor(bundle) {
      return new CurrentPersonalWorldApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration), parts: mapPartsFor(bundle.authGeneration) });
    },
    mapPartsFor: (bundle) => mapPartsFor(bundle.authGeneration),
    accountFor(bundle) {
      return new AccountApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    activityFor(bundle) {
      return new ActivityApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    interactionPreferencesFor(bundle) {
      return new InteractionPreferencesApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    replyActionsFor(bundle) {
      return new ReplyActionApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    introductionsFor(bundle) {
      return new IntroductionsApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    introductionProposalsFor(bundle) {
      return new IntroductionProposalsApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    introductionWorldsFor(bundle) {
      return new IntroductionWorldsApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    introductionAlertsFor(bundle) {
      return new IntroductionAlertsApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    replayFor(bundle) {
      const authorized = authorizedFetchFor(bundle.authGeneration);
      // The temporal reads go through the same seam: `NO_CAPTURED_CREDENTIAL` is overwritten by the bundle's own token.
      return new ReplayApiClient({
        baseUrl: config.apiBaseUrl,
        fetch: authorized,
        temporal: new TemporalApiClient({ baseUrl: config.apiBaseUrl, accessToken: NO_CAPTURED_CREDENTIAL, fetch: authorized }),
      });
    },
    replayHistoryFor(bundle) {
      return new ReplayHistoryApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    introductionsEnrollmentFor(bundle) {
      return new IntroductionsEnrollmentApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    introductionSharingFor(bundle) {
      // The same seam: it only sets the bearer and passes the request and the platform's response through untouched, so
      // a photo's raw bytes go out, and a rendition's come back, exactly as the platform fetch carries them.
      return new IntroductionSharingApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) as unknown as IntroductionSharingFetch });
    },
    callsFor(bundle) {
      return {
        truth: new CallTruthApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) }),
        connectUrl: callConnectUrl(config.apiBaseUrl),
        authorization: createAuthorizationHeader({ credential, authGeneration: bundle.authGeneration }),
      };
    },
    replayVideoFor(bundle) {
      if (config.replayMediaBaseUrl === undefined) return null;
      const authorized = authorizedFetchFor(bundle.authGeneration);
      return {
        api: createReplayVideoApi({ baseUrl: config.apiBaseUrl, fetch: authorized }),
        media: { baseUrl: config.replayMediaBaseUrl, fetch: authorized as unknown as ReplayExportAudioFetch },
        authorization: createAuthorizationHeader({ credential, authGeneration: bundle.authGeneration }),
      };
    },
    transientMediaFor(bundle) {
      if (config.replayMediaBaseUrl === undefined) return null;
      return {
        api: new TransientMediaApiClient({ baseUrl: config.replayMediaBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) as unknown as TransientMediaFetch }),
        authorization: createAuthorizationHeader({ credential, authGeneration: bundle.authGeneration }),
      };
    },
    voiceNotesFor(bundle) {
      // The same seam as the photos: it only sets the bearer and passes a note's raw bytes through untouched.
      return {
        api: new VoiceNoteApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) as unknown as VoiceNoteFetch }),
        authorization: createAuthorizationHeader({ credential, authGeneration: bundle.authGeneration }),
      };
    },
    introductionContinuationFor(bundle) {
      return new IntroductionContinuationApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    pushFor(bundle) {
      return new PushApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    sharedWorldsFor(bundle) {
      return new SharedWorldApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    publicWorldFor(bundle) {
      return new PublicWorldApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    understandingFor(bundle) {
      return new UnderstandingApiClient({ baseUrl: config.apiBaseUrl, fetch: authorizedFetchFor(bundle.authGeneration) });
    },
    loginIds: new LoginIdAvailabilityClient({ baseUrl: config.apiBaseUrl, fetch: httpFetch }),
    currentRuntimeGeneration: () => runtimeGeneration,
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribeAuth();
      liveDriver?.driver.dispose();
      liveDriver = null;
      auth.dispose();
      inFlight = null;
    },
  };

  return { ok: true, runtime };
}
