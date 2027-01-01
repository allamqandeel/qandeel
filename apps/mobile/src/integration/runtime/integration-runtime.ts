/**
 * T-12 §7 / §8 — the ONE integration owner.
 *
 * > **Integration connects owners. Integration does not replace owners.**
 *
 * Its whole job is lifecycle and composition: obtain a runtime from T-12P, wire the three frozen
 * promoted-act authorities into the one store that runtime creates, hang the T-12-owned coordinators
 * off that same generation, and retire all of them together. It is not a second canonical store, a
 * second Return engine, a second projection cache, a second temporal cursor, a second camera, a
 * semantic resolver, or persistence — and it holds no Product truth of its own at all.
 *
 * ## One store, and the memoization trap that could have cost it
 *
 * `MobileRuntimeEntry.bootstrap` memoises its in-flight attempt per AUTH generation and — this is the
 * part that matters — ignores the overrides of every later call. A single bootstrap issued without
 * `storeDependencies` would therefore hand this generation a store with no Map, temporal or Return
 * authority, permanently: every promoted act would fail closed, silently, and the app would look
 * mounted while being inert. The trap is that such a call is indistinguishable from a correct one at
 * the call site.
 *
 * It is closed structurally rather than by discipline. `createMobileRuntimeEntry` is called HERE and
 * the resulting entry is never published: nothing outside this module holds it, so no other code can
 * bootstrap it. Inside, `bootstrap` appears exactly once, in `bootstrapWithAuthorities`, which always
 * carries the dependencies and takes only the recovery decision beside them. The static contract pins
 * both facts.
 *
 * ## Generations
 *
 * A runtime generation is the identity of everything bound to one authenticated identity and one
 * conversation Session: the store, the one projection cache, the live driver, the projection
 * coordinator, the journey origin, the composite spatial cause and — since T-13 — the recovery writer.
 * T-12P retires its half on sign-out and identity replacement; this owner retires its half in the same
 * breath, so no coordinator, no outstanding fetch, no armed motion cause and no queued durable write
 * can ever address a store that has been replaced.
 *
 * A token refresh is NOT a generation change and deliberately retires nothing.
 *
 * ## Recovery is consumed here, and owned elsewhere (T-13)
 *
 * The Product recovery boundary is T-13's `recovery/` layer, reached through its barrel exactly as
 * every other owner is. This module holds no record, no codec, no storage and no schema; what it does
 * is sequence the frozen recovery order for one authenticated identity:
 *
 *     auth identity -> read what THIS identity left unfinished on this phone -> decide (`continuity/launch-decision.ts`)
 *       -> EMPTY:        a new conversation on this phone only; its record is created by the first act in it
 *       -> FINISH_START: that conversation, when its record was asked for before the app closed (asked again, same id)
 *       -> OPEN:         the existing bootstrap through its `existingSessionId` seam, validated against server
 *                        authority; with the recovered viewpoint when this identity's T-13 record is of that Session
 *
 * R3 WP3 (contract v2 §5.1, 2026-12-30) amends D-2 and T-13 here: a new opening no longer resumes the last conversation, so
 * an unusable T-13 record is no longer a refusal - it is a viewpoint nobody needs, and the conversation opens without it.
 *
 * READY is published only after that whole sequence succeeded, which is what makes the forbidden order
 * — render a stale local world, then correct it — unrepresentable: there is no store to render until the
 * server has answered. After READY the T-13 writer advances the durable snapshot from the ONE store; it
 * is retired with the generation like everything else.
 *
 * Nothing here is a persistence route: this layer never reads or writes storage itself, and the seam
 * that tears down (`dispose`) is still not a seam that restores.
 */

import { createTemporalPreviewController, type TemporalPreviewController } from '../../temporal-navigation';
import { createPresentationController, disclosedTrack, type PresentationController } from '../../timeline';
import { MAP_ACTION_AUTHORITY } from '../../map';
import { TEMPORAL_ACTION_AUTHORITY } from '../../temporal-navigation';
import { RETURN_ACTION_AUTHORITY, type ReturnSurface } from '../../return-navigation';
import { HistoricalProjectionApiClient, lookOf } from '../../projection';
import { effectiveTC, sessionPosition, type CanonicalStore, type StoreDependencies } from '../../state';
import {
  createMobileRuntimeEntry,
  type BootstrapFailure,
  type CanonicalRuntimeBundle,
  type ForegroundLiveDriver,
  type ForegroundSignal,
  type LoginIdAvailabilityClient,
  type MobileAuthAuthority,
  type MobileAuthState,
  type MobilePublicConfig,
  type MobilePublicConfigFailure,
  type MobileRuntimeEntry,
  type MobileRuntimeEntryOptions,
  type ReplyActionApiClient,
} from '../../runtime-entry';
import {
  attachRecoveryWriter,
  createProductRecoveryStore,

  type ProductRecoveryStorage,
  type ProductRecoveryStore,
  type RecoveredViewpoint,
  type RecoveryWriter,
} from '../../recovery';
import {
  createConversationCatalogController, createConversationController, createCurrentPersonalWorldController,
  type ConversationCatalogController, type ConversationController, type ConversationSwitchOutcome, type ConversationSwitchTarget,
  type CurrentPersonalWorldController,
} from '../../conversation';
import {
  EMPTY_CONTINUITY, PROCESS_MEMORY, createContinuityStorage, createContinuityStore, createWorkKeeper, decideLaunch, forgotten, leftForPermission,
  onLeavingForSettings, opened, openedNotStarted, signedOut, startConversationFirst, startRequested, startVoiceNoteFirst, workHeld,
  type ContinuityState, type ContinuityStorage, type ProcessMemory, type WorkKeeper,
} from '../../continuity';
import { createAccountController, type AccountController } from '../../account';
import {
  createAccountIdentityController,
  createPrivacyDataController,
  createFormerSharedMaterialController,
  createIntroductionSharesController,
  createPublicIdController,
  type AccountIdentityController,
  type FormerSharedMaterialController,
  type IntroductionSharesController,
  type PrivacyDataController,
  type PublicIdController,
} from '../../settings';
import { createCognitiveConsentController, createUnderstandingController, type CognitiveConsentController, type UnderstandingController } from '../../understanding';
import { createReplayEntryController, type ReplayEntryController } from '../../replay-entry';
import { createReplayPlayerController, type ReplayPlayerController } from '../../replay-player';
import { createInteractionPreferencesController, type InteractionPreferencesController } from '../../settings';
import {
  createDevicePhotoSource, createEnrollmentController, createIntroductionAlertsController, createIntroductionSharingController, createIntroductionWorldsController, createIntroductionsController,
  type EnrollmentController, type IntroductionAlertsController,
  createParticipationController, createProposalsController, type IntroductionSharingController, type IntroductionWorldsController, type IntroductionsController,
  releaseIntroductionRenditions, type ParticipationController, type ProposalsController,
} from '../../introductions';
import {
  createActivityAttentionController,
  createActivityFeedController,
  createActivityPreferencesController,
  createRemindersController,
  type ActivityAttentionController,
  type ActivityFeedController,
  type ActivityPreferencesController,
  type RemindersController,
} from '../../activity';
import {
  createAppearanceAuthority,
  createAppearancePreferenceStore,
  createNativeAppearanceSink,
  createSystemAppearanceSource,
  type AppearanceAuthority,
  type AppearancePreferenceStore,
  type NativeAppearanceSink,
  type SystemAppearanceSource,
} from '../../appearance';
import {
  createNotificationEntryInbox,
  createPushController,
  createPushDeviceStore,
  type NotificationEntryInbox,
  type PushController,
  type PushDeviceStore,
  type PushPlatformPort,
} from '../../push';
import {
  createSharedAlertsController, createSharedIdController, createSharedLinkInbox, createSharedWorldController, sharedWorldOfLink,
  type SharedAlertsController, type SharedIdController, type SharedLinkInbox, type SharedLinkSource, type SharedWorldController,
} from '../../shared-world';
import { createLinkingSharedLinkSource } from '../../shared-world/linking-source';
import {
  createPublicLinkInbox, createPublicWorldController, isPublicWorldLink, type PublicLinkInbox, type PublicWorldController,
} from '../../public-world';
import { createPublicDisplayController, type PublicDisplayController } from '../../settings/public-display-controller';
import { createPublicAuthoringController, mintPublicCommandId } from '../../public-authoring';
import { createPublicComposeController } from '../../public-compose';
import { createPublicShareController, type PublicShareController } from '../../public-share';
import { createPublicDiscussionController, createPublicFieldController } from '../../public-world/field';
import { createExpoPushPlatformPort } from '../../push/expo-push-platform';
import type { AccountIdentityTransport } from '../../settings/account-identity-controller';
import { deviceProductLanguage } from '../locale/device-locale';
import { createInspectionJourneyCoordinator, type InspectionJourneyCoordinator } from '../journey/inspection-journey';
import { createCanonicalTransitionWitness, type CanonicalTransitionWitness } from '../motion/canonical-transition-witness';
import { createSpatialCauseBinding, type SpatialCauseBinding } from '../motion/spatial-cause';
import { createProjectionCoordinator, type ProjectionCoordinator } from '../projection/projection-coordinator';
import { createDeviceVoiceNotes, createVoiceNoteSessionRuntime, microphoneForCall, mintVoiceNoteId, type VoiceNoteDevice, type VoiceNoteSession } from '../../voice-note';
import { createCallAwareConversationTransport, createCallOwner, loadCallDevice, type CallDevice, type CallOwner } from '../../call';
import { createCallListening, createReplayAudio, createPlaybackOwner, type CallListening, type PlaybackOwner, type ReplayAudio } from '../../original-audio';
import { createReplayVideoRuntime, type ReplayVideoController } from '../../replay-video';
import { mintReplayCommandId } from '../../replay-entry';
import { createAnalysisLandingInbox, type AnalysisLandingInbox } from './analysis-landing';
import { createPreparedReplayInbox, type PreparedReplayInbox } from './prepared-replay';

/**
 * The three frozen promoted-act authorities, as ONE value.
 *
 * They are the production verifiers their owning tasks published — T-04's, T-06's and T-07's — and
 * they are deliberately three distinct objects: a store given one owner's verifier for another
 * family would let that owner's mint open the neighbouring door. Wiring is all this constant does;
 * no authority is created, wrapped, widened or re-implemented here.
 */
export const T12_STORE_DEPENDENCIES: StoreDependencies = Object.freeze({
  mapActionAuthority: MAP_ACTION_AUTHORITY,
  temporalActionAuthority: TEMPORAL_ACTION_AUTHORITY,
  returnActionAuthority: RETURN_ACTION_AUTHORITY,
});

/**
 * The ONE place this layer bootstraps, and it cannot do so without the authorities.
 *
 * `existingSessionId` is passed only for a Session the SERVER knows as this identity's (this identity's own memory of it, or
 * its catalog): never a literal, never a fixture, never synthesised here; the snapshot GET is what admits it. A new
 * conversation carries an id minted here, which is also its creation's request identity (idempotent on the server, 0197).
 * A launch and a switch run this same one function.
 */
type SessionDecision =
  | { readonly kind: 'EMPTY'; readonly sessionId: string }
  | { readonly kind: 'FINISH_START'; readonly sessionId: string }
  | { readonly kind: 'OPEN'; readonly sessionId: string; readonly viewpoint?: RecoveredViewpoint };

function bootstrapWithAuthorities(entry: MobileRuntimeEntry, decision: SessionDecision) {
  const storeDependencies = T12_STORE_DEPENDENCIES;
  if (decision.kind === 'EMPTY') return entry.bootstrap({ storeDependencies, notStartedSessionId: decision.sessionId });
  if (decision.kind === 'FINISH_START') return entry.bootstrap({ storeDependencies, clientRequestId: decision.sessionId });
  return entry.bootstrap({ storeDependencies, existingSessionId: decision.sessionId, initialViewpoint: decision.viewpoint });
}

/** How this generation's Session came to be: a new one, one opened, or one opened where the reader stood in it. */
export type SessionOrigin = 'NEW' | 'OPENED' | 'RESUMED';

/**
 * RECOVERY-01 Task 9 v1.1 (D-T9-2): the Conversation layer's switch target, widened here - never in that layer, which holds
 * no Replay code (S7-02) - by the Replay part of the opened conversation a reply prepared, opened once it is composed.
 */
export type IntegrationSwitchTarget =
  | Exclude<ConversationSwitchTarget, { readonly kind: 'OPEN' }>
  | (Extract<ConversationSwitchTarget, { readonly kind: 'OPEN' }> & { readonly replay?: { readonly firstTurnId: string; readonly lastTurnId: string } });

/** Everything bound to one runtime generation. Replaced as a whole, never field by field. */
export interface IntegrationSessionRuntime {
  readonly generation: number;
  readonly bundle: CanonicalRuntimeBundle;
  readonly store: CanonicalStore;
  /** The ONE cache, created by the T-12P bootstrap. This layer creates none. */
  readonly projection: ProjectionCoordinator;
  readonly journey: InspectionJourneyCoordinator;
  readonly spatialCause: SpatialCauseBinding;
  /** The canonical state either side of the most recent change. Both backlog bindings read it. */
  readonly witness: CanonicalTransitionWitness;
  readonly preview: TemporalPreviewController;
  readonly presentation: PresentationController;
  /** T-07's surface: the store and the preview it must cancel before any return act. */
  readonly returnSurface: ReturnSurface;
  readonly liveDriver: ForegroundLiveDriver;
  /**
   * LIVE-KNOWLEDGE-MOTION-01: the runtime entry's ONE foreground signal (the one the live driver follows), so the Personal
   * map can tell an unbroken live presence from a return to the app. No second platform listener is installed.
   */
  readonly foreground: ForegroundSignal;
  /** T-13: where this Session came from, and the writer advancing its durable snapshot. */
  readonly recovery: { readonly origin: SessionOrigin; readonly writer: RecoveryWriter };
  /**
   * R3 WP3 (contract v2 §5.1): the conversation before this one, one tap away while this one is empty. Null: there is none
   * (or it was deleted since). Read when drawn.
   */
  readonly previousConversation: () => string | null;
  /**
   * W1A-01: the Conversation's presentation for THIS Session, over the T-12P turn transport. It
   * holds no canonical state; a committed reply reaches the Analysis world only through the live
   * driver's existing immediate catch-up. Retired with the generation like everything else here.
   */
  readonly conversation: ConversationController;
  /**
   * COSMOS E-2 corrections, Slice B (the Product Owner's D-2): the person's own conversation catalog for THIS identity,
   * on the transport bound to it, naming THIS Session as the open one. Retired with the generation; the list is the
   * server's and is never held across generations.
   */
  readonly catalog: ConversationCatalogController;
  /**
   * COSMOS E-2 corrections, Slice C (the Product Owner's D-5, Option U): the person's CURRENT Personal World for THIS
   * identity — the Threads they have now, read on the transport bound to it and held for presentation only. Beside the
   * Session-bound historical projection, never instead of it: the timeline, Replay and history stay Session-scoped.
   */
  readonly currentWorld: CurrentPersonalWorldController;
  /**
   * W1B-01: the account's first use for THIS identity — the Name ANDEEL addresses the reader by, the
   * one-time Welcome and which Conversation opening is owed — on the T-12P account transport bound to
   * this identity. It holds no identity of its own and is retired with the generation.
   */
  readonly account: AccountController;
  /**
   * W3-02: the reader's Public ID and its one lifetime manual change, for THIS identity, on the same
   * account transport. General Settings reads it when shown; it is retired with the generation.
   */
  readonly publicId: PublicIdController;
  /**
   * W3-MEGA-A: the reader's own Name, Login ID, Email and the Security & Sign-in acts, for THIS identity, on the same
   * account transport. General Settings reads it when shown; it is retired with the generation.
   */
  readonly identity: AccountIdentityController;
  /**
   * W3-MEGA-S: the reader's Privacy & Data state and requests (Export My Data; Delete Account), for THIS identity, on the
   * same account transport. General Settings reads it when shown; it is retired with the generation.
   */
  readonly privacy: PrivacyDataController;
  /**
   * W3-MEGA-U: the reader's ANDEEL Understanding, for THIS identity, on the T-12P Understanding transport bound to it.
   * The Understanding depth reads it when shown; it is retired with the generation.
   */
  readonly understanding: UnderstandingController;
  /**
   * ISR-01 (DEC-01): the reader's cognitive-analysis consent, for THIS identity, on the same Understanding transport. The
   * consent screen asks only when the server says so; the Understanding surface manages it. Retired with the generation.
   */
  readonly cognitiveConsent: CognitiveConsentController;
  /**
   * IP-IMP-01: the reader's Interaction Preferences, for THIS identity, on the transport bound to it. General Settings
   * reads it when its page is shown; it is retired with the generation.
   */
  readonly interactionPreferences: InteractionPreferencesController;
  /**
   * RECOVERY-01 Task 9: what ANDEEL's replies prepared, for THIS identity, on the transport bound to it — opened or set
   * aside only by the reader. Absent (or null): no prepared action is offered.
   */
  readonly replyActions?: ReplyActionApiClient | null;
  /**
   * S6-01: the owner's Introductions preparation, for THIS identity, on the transport bound to it. Its entry reads the
   * availability hint when the Personal world is drawn; it is retired with the generation, so no draft of one account
   * reaches the next.
   */
  readonly introductions: IntroductionsController;
  /**
   * S6-04: this identity's own private Introduction proposals, on the transport bound to it. Read when the Personal world
   * draws the Introductions entry and when the proposals are opened; retired with the generation, so no proposal of one
   * account reaches the next.
   */
  readonly introductionProposals: ProposalsController;
  /**
   * S6-05: this identity's own Introduction Worlds — the two humans' words, END and the closed history — on the transport
   * bound to it; the reader's own words are deleted through the same identity-bound Shared transport (R-5). It follows the
   * runtime entry's ONE foreground signal and is retired with the generation, so no word of one account reaches the next.
   */
  readonly introductionWorlds: IntroductionWorldsController;
  /** S6-07: the per-Introduction mute rows of Notifications & Activity (0167), retired with the generation. */
  readonly introductionAlerts: IntroductionAlertsController;
  /**
   * S7-02: the Personal Replay entry and selection over THIS Session's own conversation, on the Replay transport bound to
   * this identity. It reads the conversation and never writes it; retired with the generation, so no selection, proof
   * or unresolved command of one account reaches the next.
   */
  readonly replayEntry: ReplayEntryController;
  /**
   * S8A-05 CP2 — «شارك في العالم العام»: choosing messages of THIS Session's own conversation for a Public topic, proven
   * on the same Replay reads; the draft is created by this generation's Public compose controller. `null` when the
   * Public transport has no compose client. Retired with the generation.
   */
  readonly publicShare: PublicShareController | null;
  /**
   * S7-04: the Personal Replay player over THIS identity's own Replays — the S7-02 reads, the S7-04 lifecycle commands
   * and the S7-03 history reads, all on transports bound to this identity. Its passage is open only inside this
   * generation: retired with it, so no version, moment, timer or command of one account or Session reaches the next.
   */
  readonly replayPlayer: ReplayPlayerController;
  /**
   * S8B-03: Voice Notes in THIS Session's conversation — the capture, the drafts and notes in flight, playback and the
   * consent — on the Voice Note transport bound to this identity. Retired with the generation: a capture stops and is
   * kept as the account's draft, polling and playback stop. The drafts themselves stay the account's, on this device.
   */
  readonly voiceNotes: VoiceNoteSession;
  /**
   * S8B-06 CP3: the ONE live call of this generation (in memory, above the composition): navigation reads it and never
   * reopens it. Retired with the generation: a call still up is ended.
   */
  readonly call: CallOwner;
  /**
   * S8B-07 CP1-B (contract §7): the phone's ONE playback slot (a Voice Note, a call's recording, a Replay's audio), under
   * the live call: a call that begins releases the call or Replay audio, and refuses it while it runs. Retired with the
   * generation.
   */
  readonly playbackOwner: PlaybackOwner;
  /**
   * S8B-07 CP1-B (VA-10): listening to THIS Session's finished calls, on the Replay Media transport bound to this identity
   * (none configured: every play says it cannot be played now). In memory only; retired with the generation.
   */
  readonly callListening: CallListening;
  /** S8B-07 CP1-B: the original audio of this generation's Replay player (Sheet B), its clock source and views. */
  readonly replayAudio: ReplayAudio;
  /** S8B-07 CP2-B G-1: «إنشاء فيديو» in this generation's Replay player; null: no Replay Media origin (nothing offered). */
  readonly replayVideo: ReplayVideoController | null;
  /** S6-07: the governed enrollment and the reader's three consents (0165), retired with the generation. */
  readonly introductionEnrollment: EnrollmentController;
  /**
   * S6-06: what this identity shares in the Introduction World open now (text, the three-stage photo, the display-name
   * consent) and SUCCESS, on the transports bound to it; a text share is deleted through the same identity-bound Shared
   * transport. Renditions are held in memory for the open World only; retired with the generation.
   */
  readonly introductionSharing: IntroductionSharingController;
  /** S6-06: the reader's own Introductions status line and its one explicit resume (P13). */
  readonly introductionParticipation: ParticipationController;
  /** S6-06: «ما شاركته في التعارف» in Privacy & Data (P16): the reader's own shares in every Introduction. */
  readonly introductionShares: IntroductionSharesController;
  /**
   * A3-01: the reader's Activity attention (the presence mark and the one Attention Strip), feed and Notifications &
   * Activity preferences, for THIS identity, on the Activity transport bound to it. Attention follows the runtime entry's
   * ONE foreground signal; all three are retired with the generation.
   */
  readonly attention: ActivityAttentionController;
  readonly activityFeed: ActivityFeedController;
  /** R3 WP5: the reader's waiting reminders, on the same Activity transport. */
  readonly reminders: RemindersController;
  readonly activityPreferences: ActivityPreferencesController;
  /** A3-02 — this installation's OS permission and registration, for this identity. */
  readonly push: PushController;
  /** A3-02 — the native Direct Entry waiting for the ONE Activity `open` boundary (app-level; shared, never per identity). */
  readonly notificationEntries: NotificationEntryInbox;
  /** SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-A: the one-shot landing a switch carries into the analysis it opens (app-level). */
  readonly analysisLanding: AnalysisLandingInbox;
  /** RECOVERY-01 Task 9 v1.1: the one-shot prepared Replay part a switch carries into the conversation it belongs to. */
  readonly preparedReplay: PreparedReplayInbox;
  /**
   * S4-01 — the Shared World area's own state (its root, the World the reader is in, authority-first entry), for THIS
   * identity, on the Shared transport bound to it. It holds nothing of the Personal world; retired with the generation.
   */
  readonly sharedWorld: SharedWorldController;
  /** S4-01 — the reader's own Shared ID, read only when its Settings page is opened; retired with the generation. */
  readonly sharedId: SharedIdController;
  /**
   * S4-03 — the reader's own words in Shared Worlds they no longer belong to (Privacy & Data), read only when its page is
   * opened, on the Shared transport bound to this identity; retired with the generation.
   */
  readonly formerSharedMaterial: FormerSharedMaterialController;
  /** S4-04 — the per-World Shared mute rows of Notifications & Activity, read when that page is shown; retired with the generation. */
  readonly sharedAlerts: SharedAlertsController;
  /**
   * S4-04 — a Shared World link (`andeel://shared/world/<id>`) waiting for the Shared entry authority (app-level, like a
   * notification tap; never per identity, never held across accounts).
   */
  readonly sharedLinks: SharedLinkInbox;
  /** S5-01 — the Public World area's ONE entry controller (the Global Switcher and the `andeel://public` link alike). */
  readonly publicWorld: PublicWorldController;
  /** S5-01 — the reader's Public display choice (Account & Identity). */
  readonly publicDisplay: PublicDisplayController;
  /** S5-01 — the one pending Public World root link, held exactly like a Shared link. */
  readonly publicLinks: PublicLinkInbox;
}


export type IntegrationPhase =
  /** Public configuration is absent or refused. No runtime is built; nothing points anywhere. */
  | { readonly kind: 'CONFIG_REFUSED'; readonly failure: MobilePublicConfigFailure; readonly detail: string }
  | { readonly kind: 'RESTORING' }
  /** Nobody is authenticated. A correct resting state, and not a failure. */
  | { readonly kind: 'SIGNED_OUT' }
  | { readonly kind: 'AUTH_ERROR' }
  /** What this identity left unfinished on this phone is being read. Never a world. */
  | { readonly kind: 'RECOVERING' }
  | { readonly kind: 'BOOTSTRAPPING' }
  | { readonly kind: 'BOOTSTRAP_FAILED'; readonly failure: BootstrapFailure }

  | { readonly kind: 'READY'; readonly runtime: IntegrationSessionRuntime };

export interface IntegrationRuntime {
  readonly config: MobilePublicConfig;
  /**
   * The authenticated identity authority, exposed READ-ONLY for orientation and for the
   * validation-only auth harness `QAN-BL-T12-04` requires. `bootstrap` is deliberately NOT exposed.
   */
  readonly auth: MobileAuthAuthority;
  /**
   * W1B-01: the one signed-out account question — may a Login ID still be chosen. A boolean from the
   * ANDEEL API, carrying no credential; it is how Create account can say a Login ID is unavailable.
   */
  readonly loginIds: LoginIdAvailabilityClient;
  /**
   * W3-01: the ONE appearance authority (P1 §12). Built once for the life of this runtime, like the
   * recovery store, and bound here to whichever identity is authenticated — none when signed out, which
   * is Dark. It lives beside the generations rather than inside one: a preference belongs to the reader
   * on this device, not to a Session, so a runtime generation never rebuilds it.
   */
  readonly appearance: AppearanceAuthority;
  getPhase(): IntegrationPhase;
  subscribe(listener: () => void): () => void;
  /** Restore any persisted AUTH session and begin observing. Idempotent. */
  start(): Promise<void>;
  /**
   * COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20): open another of the person's conversations, or
   * a new one, inside the SAME authentication generation. The current session runtime is retired as a whole and a new
   * one is built through the one bootstrap path, so nothing of one conversation (store, cache, driver, controllers,
   * pending writes) can reach the other. Declined as BUSY while a message is still being sent or a call is up; a new
   * conversation never erases or replaces an existing one; the T-13 locator moves to the opened Session only when it is
   * READY. On a failed switch the phase is the ordinary BOOTSTRAP_FAILED, and the identity's recorded locator (the
   * conversation that was open) is what the next launch recovers.
   */
  switchConversation(target: IntegrationSwitchTarget): Promise<ConversationSwitchOutcome>;
  /**
   * R3 WP3 (`QAN-BL-MOB-07`): the two ways out of BOOTSTRAP_FAILED. `RETRY` opens the same conversation again; `NEW` opens a
   * new, empty one, which asks nothing of the server. In any other phase, nothing.
   */
  recoverStart(how: 'RETRY' | 'NEW'): Promise<void>;
  dispose(): void;
}

export type IntegrationRuntimeResult =
  | { readonly ok: true; readonly runtime: IntegrationRuntime }
  | { readonly ok: false; readonly phase: Extract<IntegrationPhase, { kind: 'CONFIG_REFUSED' }> };

export interface IntegrationRuntimeOptions extends MobileRuntimeEntryOptions {
  /** Injected by the tests so a bootstrap can be driven without a network. Production passes none. */
  readonly httpFetch?: MobileRuntimeEntryOptions['httpFetch'];
  /**
   * T-13: the Product recovery storage. Injected by the tests; production passes none and the T-13
   * owner builds its own SQLite-backed one, separate from the auth store.
   */
  readonly recoveryStorage?: ProductRecoveryStorage;
  /**
   * R3 WP3: where unfinished writing is kept, and the memory of this running app. Production passes neither: the phone's own
   * store, and the one process-wide memory. A test passes both; a proof names the conversation it opens in `process`.
   */
  readonly continuity?: { readonly storage?: ContinuityStorage; readonly process?: ProcessMemory };
  /**
   * W3-01: the appearance authority's three edges. Injected by the tests; production passes none and gets
   * the device-local per-identity store, the operating system's appearance and the platform declaration.
   */
  readonly appearanceStore?: AppearancePreferenceStore;
  readonly systemAppearance?: SystemAppearanceSource;
  readonly nativeAppearance?: NativeAppearanceSink;
  /** A3-02 — the device's notification system. Production: `expo-notifications`; tests and proofs: their own. */
  readonly pushPlatform?: PushPlatformPort;
  readonly pushDeviceStore?: PushDeviceStore;
  /** S4-04 — where ANDEEL links arrive from. Production: React Native `Linking`; tests and proofs: their own. */
  readonly sharedLinks?: SharedLinkSource;
  /** S8B-03 — the device's Voice Note parts. Production: the drafts store, `expo-audio` and the screen hold; tests: their own. */
  readonly voiceNoteDevice?: VoiceNoteDevice;
  /** S8B-06 CP3 — the device's call parts. Production: the native platform call and engine; tests and proofs: their own. */
  readonly callDevice?: CallDevice;
}

export function createIntegrationRuntime(options: IntegrationRuntimeOptions = {}): IntegrationRuntimeResult {
  const built = createMobileRuntimeEntry(options);
  if (!built.ok) {
    return { ok: false, phase: { kind: 'CONFIG_REFUSED', failure: built.failure, detail: built.detail } };
  }
  const entry = built.runtime;
  // The ONE Product recovery store, from the T-13 owner. Built once for the life of this runtime; it is
  // namespaced per identity inside, so identity replacement needs no second store.
  const recovery: ProductRecoveryStore = createProductRecoveryStore(options.recoveryStorage);
  // R3 WP3 — what each account left unfinished on this phone, and the conversation open while this app runs.
  const continuity = createContinuityStore(options.continuity?.storage ?? createContinuityStorage());
  const processMemory = options.continuity?.process ?? PROCESS_MEMORY;
  let keeper: WorkKeeper | null = null;
  let previous: string | null = null;
  // W3-01 — the ONE appearance authority, from the appearance owner. It starts unbound: Dark.
  const appearance: AppearanceAuthority = createAppearanceAuthority({
    store: options.appearanceStore ?? createAppearancePreferenceStore(),
    system: options.systemAppearance ?? createSystemAppearanceSource(),
    native: options.nativeAppearance ?? createNativeAppearanceSink(),
  });

  // A3-02 — the device's notification system, app-level: a tap that launched the app arrives before any identity is
  // restored, so it is held here and executed only through the reader's own Activity `open` (D38).
  const pushPlatform: PushPlatformPort = options.pushPlatform ?? createExpoPushPlatformPort();
  // S8B-03 — the device's Voice Note parts, once: the drafts are the account's on this device, across generations.
  const voiceNoteDevice: VoiceNoteDevice = options.voiceNoteDevice ?? createDeviceVoiceNotes();
  // S8B-06 CP3 — the device's call parts, once: one platform call and one engine for the app.
  const callDevice: CallDevice = options.callDevice ?? loadCallDevice();
  const pushDeviceStore: PushDeviceStore = options.pushDeviceStore ?? createPushDeviceStore();
  const notificationEntries = createNotificationEntryInbox();
  // SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-A: held across the switch it rides on (a switch retires the session generation).
  const analysisLanding = createAnalysisLandingInbox();
  const preparedReplay = createPreparedReplayInbox();
  const unsubscribePush: (() => void)[] = [
    // In front, the in-app law owns the moment (D51): nothing is presented by the OS, and attention re-reads at once.
    pushPlatform.installForegroundPolicy(() => session?.attention.refresh()),
    // Signed out, a tap is not held for whoever signs in next: no cross-account resume.
    pushPlatform.onTap((tap) => {
      const kind = entry.auth.getState().kind;
      if (kind !== 'SIGNED_OUT' && kind !== 'ERROR') notificationEntries.put(tap);
    }),
  ];
  // S4-04 — a Shared World link, app-level and held exactly like a tap: only its exact World id, and only while someone is
  // signed in; it is executed through the Shared entry authority, never trusted.
  const sharedLinkSource: SharedLinkSource = options.sharedLinks ?? createLinkingSharedLinkSource();
  const sharedLinks = createSharedLinkInbox();
  // S5-01 — the Public World root link (`andeel://public`, exactly) arrives through the same source and is held the same way.
  const publicLinks = createPublicLinkInbox();
  const takeLink = (url: unknown) => {
    const worldId = sharedWorldOfLink(url);
    const kind = entry.auth.getState().kind;
    if (worldId !== null && !disposed && kind !== 'SIGNED_OUT' && kind !== 'ERROR') sharedLinks.put(worldId);
    if (isPublicWorldLink(url) && !disposed && kind !== 'SIGNED_OUT' && kind !== 'ERROR') publicLinks.put();
  };
  unsubscribePush.push(sharedLinkSource.subscribe(takeLink));
  void sharedLinkSource.initial().then(takeLink).catch(() => undefined);
  void pushPlatform.takeLaunchTap().then((tap) => {
    const kind = entry.auth.getState().kind;
    if (tap !== null && !disposed && kind !== 'SIGNED_OUT' && kind !== 'ERROR') notificationEntries.put(tap);
  }).catch(() => undefined);

  const listeners = new Set<() => void>();
  let phase: IntegrationPhase = { kind: 'RESTORING' };
  let session: IntegrationSessionRuntime | null = null;
  let attemptedAuthGeneration: number | null = null;
  let disposed = false;

  const publish = (next: IntegrationPhase) => {
    phase = next;
    for (const listener of Array.from(listeners)) listener();
  };

  /** Tear down everything bound to the current generation. Retires; never restores. */
  function retireSession(): void {
    if (session === null) return;
    keeper?.flush();
    keeper = null;
    onLeavingForSettings(null);
    session.recovery.writer.retire();
    session.catalog.retire();
    session.currentWorld.retire();
    session.callListening.retire();
    session.playbackOwner.retire();
    session.call.retire();
    session.voiceNotes.retire();
    session.replayPlayer.retire();
    session.replayEntry.retire();
    session.replayAudio.retire();
    session.replayVideo?.dispose();
    session.publicShare?.retire();
    session.conversation.retire();
    session.account.retire();
    session.publicId.retire();
    session.identity.retire();
    session.privacy.retire();
    session.understanding.retire();
    session.cognitiveConsent.retire();
    session.interactionPreferences.retire();
    session.introductions.retire();
    session.introductionProposals.retire();
    session.introductionWorlds.retire();
    session.introductionAlerts.retire();
    session.introductionEnrollment.retire();
    session.introductionSharing.retire();
    session.introductionParticipation.retire();
    session.introductionShares.retire();
    session.attention.retire();
    session.activityFeed.retire();
    session.reminders.retire();
    session.activityPreferences.retire();
    session.push.retire();
    session.sharedWorld.retire();
    session.sharedId.retire();
    session.formerSharedMaterial.retire();
    session.sharedAlerts.retire();
    session.publicWorld.retire();
    session.publicDisplay.retire();
    session.liveDriver.dispose();
    session.projection.retire();
    session.journey.retire();
    session.spatialCause.retire();
    session.witness.dispose();
    session.preview.cancel();
    session = null;
  }

  function buildSession(bundle: CanonicalRuntimeBundle, decision: SessionDecision, startSequence: number, held: ContinuityState): IntegrationSessionRuntime {
    const generation = bundle.runtimeGeneration;
    const isCurrent = () => !disposed && entry.currentRuntimeGeneration() === generation;
    const { sessionId, userId } = bundle;
    const keep = (change: (now: ContinuityState) => ContinuityState) => continuity.change(userId, change);
    // R3 WP3: the first message, recording or call creates the record. That it was asked for is written down first, so an
    // app closed in between asks for the SAME record again.
    const start = {
      started: () => bundle.start.started(),
      async ensure() {
        if (bundle.start.started()) return true;
        await keep(startRequested(sessionId));
        return bundle.start.ensure();
      },
    };
    const work = createWorkKeeper(held.work[sessionId] ?? null, (now) => void keep(workHeld(sessionId, now)));
    keeper = work;
    onLeavingForSettings(() => {
      work.flush();
      return keep(leftForPermission(sessionId));
    });
    const preview = createTemporalPreviewController();
    // The Track starts empty because nothing is disclosed yet. An empty Track is a legitimate T-05
    // value and says only that no Moment has been disclosed to this reader — it is not a claim that
    // the Session has none, and no surface reads it as one.
    const presentation = createPresentationController(disclosedTrack(bundle.sessionId, []));

    const mapParts = entry.mapPartsFor(bundle);
    const projection = createProjectionCoordinator({
      sessionId: bundle.sessionId,
      cache: bundle.projection,
      authGeneration: bundle.authGeneration,
      credential: () => {
        const state = entry.auth.getState();
        return state.kind === 'AUTHENTICATED' ? { accessToken: state.accessToken, authGeneration: state.authGeneration } : null;
      },
      // Built per request, never held: the config carries the token it was constructed with and has
      // no setter, so a held client would go on presenting a token a refresh has already replaced.
      createProjectionClient: (accessToken) =>
        new HistoricalProjectionApiClient({
          baseUrl: entry.config.apiBaseUrl,
          accessToken,
          fetch: options.httpFetch ?? ((input, init) => fetch(input, init as RequestInit) as never),
          parts: mapParts,
        }),
      isCurrent,
      live: {
        parts: mapParts,
        look: () => {
          const state = bundle.store.getState();
          const tc = effectiveTC(state);
          const at = lookOf(state.camera);
          return tc === null || at === null ? null : { ...at, tc };
        },
      },
    });
    // R3 WP2 (AM-02): wherever the camera comes to rest, by hand or guided, what is known around it is made ready.
    bundle.store.subscribe(() => projection.look());

    // T-13: the durable snapshot advances from the ONE store, for THIS identity and THIS Session, and
    // continues strictly above the sequence the resumed record carried. Retired with the generation.
    // Slice B: after a switch it continues above the sequence the outgoing writer reached, so the opened
    // Session becomes the identity's ONE active locator at attach and an older write can never supersede it.
    const writer = attachRecoveryWriter({
      store: bundle.store,
      recovery,
      ownerUserId: bundle.userId,
      sessionId: bundle.sessionId,
      isCurrent,
      startSequence,
      start: bundle.start,
    });
    // Slice B: the catalog of THIS identity, naming THIS Session as the open one.
    const catalog = createConversationCatalogController({ transport: entry.conversationCatalogFor(bundle), currentSessionId: bundle.sessionId, isCurrent,
      onDeleted(gone) {
        if (previous === gone) previous = null;
        void keep(forgotten(gone));
      } });
    // Slice C: the CURRENT Personal World of THIS identity (read when the person asks for that mode, never at launch).
    const currentWorld = createCurrentPersonalWorldController({ transport: entry.currentPersonalWorldFor(bundle), isCurrent });

    const activity = entry.activityFor(bundle);
    const shared = entry.sharedWorldsFor(bundle);
    // S6-06: the Introduction sharing and continuation transports, and the device photo source (an in-memory ledger only).
    const sharing = entry.introductionSharingFor(bundle);
    const continuation = entry.introductionContinuationFor(bundle);
    const photos = createDevicePhotoSource();
    // Whatever the picker left in this app's cache from an earlier run goes now, before anything else is chosen.
    void photos.sweep();
    const publicTransport = entry.publicWorldFor(bundle);
    const push = createPushController({
      port: pushPlatform, store: pushDeviceStore, transport: entry.pushFor(bundle), foreground: entry.foreground, isCurrent,
      language: deviceProductLanguage,
    });
    // A3-02: when other sessions end ("sign out from other devices", or a password change), their installations stop
    // receiving too. The identity controller is unchanged; only its transport learns to tell the push boundary.
    const accountTransport = entry.accountFor(bundle);
    const identityTransport: AccountIdentityTransport = {
      readIdentity: () => accountTransport.readIdentity(),
      changeName: (name) => accountTransport.changeName(name),
      changeLoginId: (commandId, loginId, password) => accountTransport.changeLoginId(commandId, loginId, password),
      requestEmailChange: (password, email) => accountTransport.requestEmailChange(password, email),
      confirmEmailChange: (email, newCode, currentCode) => accountTransport.confirmEmailChange(email, newCode, currentCode),
      changePassword: async (password, newPassword) => {
        const outcome = await accountTransport.changePassword(password, newPassword);
        if (outcome.kind === 'CHANGED') void push.detachOthers();
        return outcome;
      },
      signOutOtherDevices: async () => {
        const outcome = await accountTransport.signOutOtherDevices();
        if (outcome.kind === 'SIGNED_OUT_OTHERS') void push.detachOthers();
        return outcome;
      },
    };
    // W1A-01: the Conversation of THIS Session, on the T-12P transport bound to this identity. The Session id is the
    // bundle's own — never a literal, a fixture or a synthesised one — and a committed reply asks THIS generation's one
    // driver to catch up, which is how Analysis learns.
    // S8B-06 CP3: the call of THIS Session. A message typed during it goes on the call's channel (D-05-07 T1); every
    // committed call turn and reply end asks this generation's one driver to catch up and the conversation to read again.
    const calls = entry.callsFor(bundle);
    const turns = startConversationFirst(entry.conversationTurnsFor(bundle), start);
    const voiceNotes = entry.voiceNotesFor(bundle);
    const call = createCallOwner({
      sessionId: bundle.sessionId,
      ensureConversation: () => start.ensure(),
      isCurrent,
      platform: callDevice.platform,
      engine: callDevice.engine,
      socketFactory: callDevice.socketFactory,
      insecureLoopbackForProof: callDevice.insecureLoopbackForProof,
      backKey: callDevice.backKey,
      connectUrl: calls.connectUrl,
      authorization: calls.authorization,
      truth: () => calls.truth.read(),
      readHistory: () => turns.readHistory(bundle.sessionId),
      consent: (start) => built.voiceNotes.prepareCall(start),
      requestMicrophone: () => microphoneForCall(voiceNoteDevice),
      language: deviceProductLanguage,
      onAttentionSettled: () => built.liveDriver.requestImmediateCatchUp(),
      onCallTurn: () => {
        built.conversation.ensureHistory();
        built.liveDriver.requestImmediateCatchUp();
      },
      onCallEnded: () => built.attention.refresh(),
      newId: mintVoiceNoteId,
    });
    // S8B-07 CP1-B: the live call outranks every playback; any stage but IDLE is the call's (it may own the audio session).
    const playbackOwner = createPlaybackOwner({ isLive: () => call.getState().stage !== 'IDLE', subscribe: (listener) => call.subscribe(listener) });
    const transientMedia = entry.transientMediaFor(bundle);
    const replayAudio = createReplayAudio({
      api: transientMedia?.api ?? null, owner: playbackOwner, player: voiceNoteDevice.player, foreground: entry.foreground,
      authorization: transientMedia?.authorization ?? (() => null), newCommandId: mintReplayCommandId,
    });
    const conversation = createConversationController({
      sessionId: bundle.sessionId,
      transport: createCallAwareConversationTransport(turns, call),
      isCurrent,
      // CTKL-01 T6-B R3 (review item 9): `analysisPending` is deliberately not read here, and that IS the contract. No
      // pending-knowledge UI contract exists; the live driver (T-12P §2.7, runtime-entry/live/foreground-live-driver.ts) already
      // catches up every FOREGROUND_CATCH_UP_INTERVAL_MS (5 s, live-driver-scheduler.ts) in the foreground, so a PENDING analysis arrives through the same
      // catch-up as any other. One immediate catch-up per committed reply, pending or not.
      onReplyCommitted: () => built.liveDriver.requestImmediateCatchUp(),
      unfinished: held.work[sessionId],
      onUnfinishedChanged: (now) => work.changed(now),
    });
    const built: IntegrationSessionRuntime = {
      generation,
      bundle,
      store: bundle.store,
      projection,
      journey: createInspectionJourneyCoordinator(generation),
      spatialCause: createSpatialCauseBinding(generation),
      witness: createCanonicalTransitionWitness(bundle.store),
      preview,
      presentation,
      returnSurface: { store: bundle.store, preview },
      liveDriver: entry.liveDriverFor(bundle),
      foreground: entry.foreground,
      recovery: { origin: decision.kind !== 'OPEN' ? 'NEW' : decision.viewpoint === undefined ? 'OPENED' : 'RESUMED', writer },
      previousConversation: () => previous,
      catalog,
      currentWorld,
      conversation,
      // S7-02: the Replay entry reads THIS Session's conversation, by the same bundle Session id.
      // REPLAY-RECOVERY-01: what the reader opens is handed straight to this generation's player (below), and played.
      replayEntry: createReplayEntryController({ sessionId: bundle.sessionId, transport: entry.replayFor(bundle), conversation, isCurrent,
        onOpened: (opened) => built.replayPlayer.openOpened(opened) }),
      // S8A-05 CP2: sharing from THIS conversation; the draft is created by this generation's compose controller (below).
      publicShare: publicTransport.compose ? createPublicShareController({
        sessionId: bundle.sessionId, transport: entry.replayFor(bundle), conversation, isCurrent,
        create: (choice) => built.publicWorld.compose?.createFromSource(choice) ?? Promise.resolve({ kind: 'FAILED' }),
      }) : null,
      call,
      playbackOwner,
      callListening: createCallListening({
        api: transientMedia?.api ?? null, owner: playbackOwner, player: voiceNoteDevice.player, foreground: entry.foreground,
        authorization: transientMedia?.authorization ?? (() => null), newCommandId: mintReplayCommandId,
      }),
      // S8B-03: Voice Notes of THIS conversation; a committed note joins it through the conversation's own merge.
      voiceNotes: createVoiceNoteSessionRuntime({
        owner: bundle.userId, sessionId: bundle.sessionId, transport: { ...voiceNotes, api: startVoiceNoteFirst(voiceNotes.api, start) }, device: voiceNoteDevice,
        foreground: entry.foreground, isCurrent, conversation, playbackOwner,
      }),
      // S7-04: the Replay player, on the same identity's transports; it never touches the conversation.
      replayAudio,
      replayVideo: createReplayVideoRuntime(entry.replayVideoFor?.(bundle) ?? null, { isLive: () => call.getState().stage !== 'IDLE', subscribe: (listener) => call.subscribe(listener) }, mintReplayCommandId),
      replayPlayer: createReplayPlayerController({
        sessionId: bundle.sessionId, reads: entry.replayFor(bundle), history: entry.replayHistoryFor(bundle), isCurrent,
        momentClock: replayAudio.clockSource,
      }),
      // W1B-01: the account's first use, on the T-12P account transport bound to this identity.
      account: createAccountController({ transport: entry.accountFor(bundle), isCurrent }),
      // W3-02: the Public ID, on the same account transport bound to this identity.
      publicId: createPublicIdController({ transport: entry.accountFor(bundle), isCurrent }),
      identity: createAccountIdentityController({ transport: identityTransport, isCurrent }),
      privacy: createPrivacyDataController({ transport: entry.accountFor(bundle), isCurrent }),
      understanding: createUnderstandingController({ transport: entry.understandingFor(bundle), isCurrent }),
      cognitiveConsent: createCognitiveConsentController({ transport: entry.understandingFor(bundle), isCurrent }),
      interactionPreferences: createInteractionPreferencesController({ transport: entry.interactionPreferencesFor(bundle), isCurrent }),
      replyActions: entry.replyActionsFor?.(bundle) ?? null,
      introductions: createIntroductionsController({ transport: entry.introductionsFor(bundle), isCurrent }),
      introductionProposals: createProposalsController({ transport: entry.introductionProposalsFor(bundle), isCurrent }),
      // S6-05: the Introduction Worlds; deletion is the existing Shared owner deletion on the Shared transport (R-5).
      introductionWorlds: createIntroductionWorldsController({ transport: entry.introductionWorldsFor(bundle), deletion: shared, isCurrent, foreground: entry.foreground }),
      // S6-07: the per-Introduction alerts.
      introductionAlerts: createIntroductionAlertsController({ transport: entry.introductionAlertsFor(bundle), isCurrent }),
      // S6-07 (CP3): the governed enrollment and the three independent consents.
      introductionEnrollment: createEnrollmentController({ transport: entry.introductionsEnrollmentFor(bundle), isCurrent }),
      // S6-06: sharing, photos, the display-name consent and SUCCESS; the reader's status line; and their Settings page.
      introductionSharing: createIntroductionSharingController({
        transport: sharing, success: continuation, deletion: shared, photos, isCurrent, foreground: entry.foreground,
        clearImageMemory: releaseIntroductionRenditions,
      }),
      introductionParticipation: createParticipationController({ transport: continuation, isCurrent, foreground: entry.foreground }),
      introductionShares: createIntroductionSharesController({ transport: sharing, deletion: shared, isCurrent }),
      // A3-01: Activity, on the Activity transport bound to this identity. Attention re-reads when a row is seen or opened.
      // S8B-06 CP3 (G3 §D): during a live call only the call-safe exceptions are presented; what waited is read after it.
      attention: createActivityAttentionController({ transport: activity, foreground: entry.foreground, isCurrent,
        call: () => (call.getState().stage === 'IDLE' || call.getState().stage === 'PREPARING' ? { kind: 'NO_CALL_KNOWN' } : { kind: 'ACTIVE' }) }),
      activityFeed: createActivityFeedController({ transport: activity, isCurrent, onAttentionChanged: () => built.attention.refresh() }),
      reminders: createRemindersController({ transport: activity, isCurrent }),
      activityPreferences: createActivityPreferencesController({ transport: activity, isCurrent }),
      push,
      notificationEntries,
      analysisLanding,
      preparedReplay,
      // S4-01: the Shared World area and the reader's Shared ID, on the Shared transport bound to this identity.
      // SHARED-VIS-01: the same identity-bound Shared transport carries the World's Living Analysis field reads.
      sharedWorld: createSharedWorldController({ transport: shared, isCurrent, foreground: entry.foreground, fieldTransport: shared, permissionsTransport: shared }),
      sharedId: createSharedIdController({ transport: shared, isCurrent }),
      // S4-03: the reader's own former Shared words, through Privacy & Data — never through a World.
      formerSharedMaterial: createFormerSharedMaterialController({ transport: shared, isCurrent }),
      // S4-04: the per-World Shared mutes, on the same Shared transport (the reader's CURRENT Worlds only).
      sharedAlerts: createSharedAlertsController({ transport: shared, isCurrent }),
      sharedLinks,
      // S5-01: the Public World entry and the reader's Public display choice, on the Public transport bound to this identity.
      // S5-02: the Public authoring workspace, on the same identity-bound Public transport; drawn inside the Public root.
      // S5-03A: its semantic review stage, on the same authoring client.
      publicWorld: createPublicWorldController({
        transport: publicTransport, isCurrent,
        // S5-03C: explicit relations in the same workspace; the other Experience is found by the SAME field search.
        authoring: createPublicAuthoringController({ transport: publicTransport.authoring ?? null, semantic: publicTransport.semantic ?? null, spatial: publicTransport.spatial ?? null,
          relation: publicTransport.relation ?? null, relationSearch: publicTransport.field ?? null, isCurrent }),
        // S5-03B — the Public semantic field: its own viewer state, on the same identity-bound transport.
        field: createPublicFieldController({ transport: publicTransport.field ?? null, isCurrent, foreground: entry.foreground,
          // S5-04 — the focused Experience's dependent discussion, on the same identity-bound transport.
          discussion: createPublicDiscussionController({ transport: publicTransport.discussion ?? null, isCurrent, foreground: entry.foreground,
            newId: mintPublicCommandId }) }),
        // S8A-05 CP1 — «اكتب موضوعك»: the reader's own topic drafts, on the same identity-bound Public transport.
        compose: createPublicComposeController({ transport: publicTransport.compose ?? null, isCurrent, newId: mintPublicCommandId,
          // Leaving the foreground saves unsaved words of a draft at once (autosave).
          foreground: entry.foreground,
          // S8A-05 CP2 — «انشر من قنديل»: a draft's source, by reference only, and its paged items, on the same transport.
          sources: publicTransport.compose ?? null }),
      }),
      publicDisplay: createPublicDisplayController({ transport: publicTransport, isCurrent }),
      publicLinks,
    };
    return built;
  }

  async function bootstrapFor(authGeneration: number, userId: string): Promise<void> {
    attemptedAuthGeneration = authGeneration;

    // Contract v2 §5.1 — what this identity left unfinished on this phone decides, BEFORE anything is asked of the server.
    publish({ kind: 'RECOVERING' });
    const [held, voice, loaded] = await Promise.all([
      continuity.read(userId),
      voiceNoteDevice.store.list(userId).catch(() => ({ drafts: [], accepted: [] })),
      recovery.load(userId),
    ]);
    if (disposed) return;
    if (entry.auth.getState().kind === 'AUTHENTICATED' && attemptedAuthGeneration !== authGeneration) return;
    const running = processMemory.current;
    const decision: SessionDecision = decideLaunch({
      held, stillRunning: running?.owner === userId ? running : null, newId: mintVoiceNoteId,
      voiceWork: new Set([...voice.drafts, ...voice.accepted].map((note) => note.sessionId)),
    });
    const record = loaded.kind === 'RECORD' ? loaded.record : null;
    const viewpoint = decision.kind === 'OPEN' && record?.sessionId === decision.sessionId ? record.viewpoint : undefined;
    await activate(authGeneration, viewpoint === undefined ? decision : { ...decision, kind: 'OPEN', viewpoint }, record?.sequence ?? 0);
  }

  /**
   * The ONE place a Session runtime is built and READY is published, for a launch and for a switch (Slice B).
   * `startSequence` is where the T-13 writes stand: the outgoing writer's last sequence on a switch, the stored record's on
   * a launch. A result that arrived after its identity was replaced creates nothing and publishes nothing.
   */
  async function activate(authGeneration: number, decision: SessionDecision, startSequence: number): Promise<boolean> {
    attempted = { decision, startSequence };
    publish({ kind: 'BOOTSTRAPPING' });
    let result = await bootstrapWithAuthorities(entry, decision);
    // A viewpoint the fresh snapshot makes impossible is only where the reader stood: the conversation opens without it.
    if (!disposed && result.kind !== 'READY' && result.failure.kind === 'VIEWPOINT_INCOHERENT' && decision.kind === 'OPEN' && attemptedAuthGeneration === authGeneration) {
      entry.rebind();
      decision = { kind: 'OPEN', sessionId: decision.sessionId };
      result = await bootstrapWithAuthorities(entry, decision);
    }
    if (disposed) return false;
    // A result that arrived after its identity was replaced creates nothing and publishes nothing:
    // the newer identity's own attempt owns the phase.
    if (entry.auth.getState().kind === 'AUTHENTICATED' && attemptedAuthGeneration !== authGeneration) return false;
    if (result.kind !== 'READY') {
      if (attemptedAuthGeneration !== authGeneration) return false;
      // A conversation the server no longer has is not offered again as the previous one.
      const identity = entry.auth.getState();
      if (decision.kind === 'OPEN' && identity.kind === 'AUTHENTICATED' && result.failure.kind === 'SNAPSHOT' && result.failure.reason === 'GONE') {
        await continuity.change(identity.userId, forgotten(decision.sessionId));
        if (disposed || attemptedAuthGeneration !== authGeneration) return false;
      }
      // No other conversation is opened in its place: the reader is told, and chooses (`recoverStart`).
      publish({ kind: 'BOOTSTRAP_FAILED', failure: result.failure });
      return false;
    }
    const { bundle } = result;
    const held = await continuity.read(bundle.userId).catch(() => EMPTY_CONTINUITY);
    if (disposed || attemptedAuthGeneration !== authGeneration) return false;
    retireSession();
    session = buildSession(bundle, decision, startSequence, held);
    const { sessionId, userId } = bundle;
    const remember = () => { processMemory.current = { owner: userId, sessionId, started: bundle.start.started() }; };
    remember();
    previous = held.previous === sessionId ? null : held.previous;
    void continuity.change(userId, bundle.start.started() ? opened(sessionId) : openedNotStarted(sessionId));
    const { liveDriver } = session;
    bundle.start.onStarted(() => {
      remember();
      void continuity.change(userId, opened(sessionId));
      liveDriver.requestImmediateCatchUp();
    });
    session.conversation.resumeUnfinished();
    session.liveDriver.start();
    session.account.start();
    session.push.start();
    publish({ kind: 'READY', runtime: session });
    return true;
  }

  /** The last opening asked for, so `recoverStart` can repeat it. */
  let attempted: { readonly decision: SessionDecision; readonly startSequence: number } | null = null;

  async function recoverStart(how: 'RETRY' | 'NEW'): Promise<void> {
    const state = entry.auth.getState();
    if (disposed || phase.kind !== 'BOOTSTRAP_FAILED' || attempted === null || state.kind !== 'AUTHENTICATED') return;
    const { decision, startSequence } = attempted;
    const next = how === 'RETRY' ? decision : await newConversation(state.userId);
    entry.rebind();
    await activate(state.authGeneration, next, startSequence);
  }

  /** The account's one new conversation: the one it has not begun yet, or another. */
  async function newConversation(userId: string): Promise<SessionDecision> {
    return decideLaunch({ held: { ...(await continuity.read(userId)), lastOpen: null }, stillRunning: null, voiceWork: new Set(), newId: mintVoiceNoteId });
  }

  // Slice B: one switch at a time; a second request while one runs is BUSY.
  let switching = false;
  async function switchConversation(target: IntegrationSwitchTarget): Promise<ConversationSwitchOutcome> {
    if (disposed || session === null || phase.kind !== 'READY') return 'NOT_READY';
    const state = entry.auth.getState();
    if (state.kind !== 'AUTHENTICATED' || attemptedAuthGeneration !== state.authGeneration) return 'NOT_READY';
    if (target.kind === 'OPEN' && target.sessionId === session.bundle.sessionId) return 'SWITCHED';
    // R3 WP3: the open conversation is already the new one, and nothing was begun in it.
    if (target.kind === 'NEW' && !session.bundle.start.started()) return 'SWITCHED';
    // Pending-operation safety: a message still being sent, or a call that is up, is finished first. One that could not be
    // confirmed is kept with its conversation on this phone (R3 WP3), so it holds nobody here.
    if (switching || session.conversation.getState().submission?.phase === 'AWAITING' || session.call.getState().stage !== 'IDLE') return 'BUSY';
    switching = true;
    // SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-A: a topic's landing is held for the conversation it opens, before that conversation
    // is composed (its first depth is the analysis); a failed switch drops it, so it is never carried into another opening.
    const land = target.kind === 'OPEN' && target.land !== undefined ? target.land : null;
    if (land !== null && target.kind === 'OPEN') analysisLanding.put({ sessionId: target.sessionId, sp: land.sp, threadId: land.threadId, back: land.back });
    // RECOVERY-01 Task 9 v1.1: so is a prepared Replay part of that conversation, opened once it is composed.
    const replay = target.kind === 'OPEN' && target.replay !== undefined ? target.replay : null;
    if (replay !== null && target.kind === 'OPEN') preparedReplay.put({ sessionId: target.sessionId, ...replay });
    let ok = false;
    try {
      const startSequence = session.recovery.writer.status().lastSequence;
      // The outgoing generation is retired by the entry (everything of it is stale by construction) and then torn down
      // here, so the two conversations never run at once; the new one is built through the one path above.
      entry.rebind();
      retireSession();
      ok = await activate(state.authGeneration, target.kind === 'NEW' ? await newConversation(state.userId) : { kind: 'OPEN', sessionId: target.sessionId }, startSequence);
      // Source navigation (COSMOS E-2 Slice A): the opened conversation stands on the named moment through the frozen
      // kernel act — the same act the reader's own timeline tap performs — never by rewriting the viewpoint.
      // A landing stands on its own position itself, from the analysis it opens (the map commits it and then inspects).
      if (ok && target.kind === 'OPEN' && target.sp !== undefined && land === null && session !== null) {
        session.store.dispatch({ type: 'COMMIT_MOMENT', moment: sessionPosition(target.sp) });
      }
      return ok ? 'SWITCHED' : 'FAILED';
    } finally {
      switching = false;
      if (!ok && land !== null) analysisLanding.drop();
      if (!ok && replay !== null) preparedReplay.drop();
    }
  }

  const unsubscribeAuth = entry.auth.subscribe((state: MobileAuthState) => {
    if (disposed) return;
    // W3-01: the reader's appearance follows the identity, synchronously and before any world is composed —
    // theirs when authenticated, the Dark default otherwise. A token refresh re-binds the same identity,
    // which changes nothing.
    appearance.bindAccount(state.kind === 'AUTHENTICATED' ? state.userId : null);
    if (state.kind === 'AUTHENTICATED') {
      // A token refresh keeps the auth generation, so it must change nothing here either.
      if (attemptedAuthGeneration === state.authGeneration) return;
      retireSession();
      void bootstrapFor(state.authGeneration, state.userId);
      return;
    }
    attemptedAuthGeneration = null;
    if (state.kind === 'SIGNED_OUT') {
      const left = processMemory.current;
      processMemory.current = null;
      retireSession();
      // Contract v2 §5.1: signing out deletes the unsent words of this account from this phone. A session that merely ended
      // (nobody chose it) keeps them for the account's return.
      if (left !== null && state.sessionEnded !== true) void continuity.change(left.owner, signedOut);
    }
    // A3-02: a tap is never carried across accounts. Signed out (or failed), the pending entry is dropped.
    if (state.kind === 'SIGNED_OUT' || state.kind === 'ERROR') notificationEntries.drop();
    // SEMANTIC-ZOOM-RICHNESS-01: nor is a topic's landing.
    if (state.kind === 'SIGNED_OUT' || state.kind === 'ERROR') analysisLanding.drop();
    if (state.kind === 'SIGNED_OUT' || state.kind === 'ERROR') preparedReplay.drop();
    // S4-04: nor is a Shared World link.
    if (state.kind === 'SIGNED_OUT' || state.kind === 'ERROR') sharedLinks.drop();
    // S5-01: nor is a Public World link.
    if (state.kind === 'SIGNED_OUT' || state.kind === 'ERROR') publicLinks.drop();
    retireSession();
    publish(state.kind === 'SIGNED_OUT' ? { kind: 'SIGNED_OUT' } : state.kind === 'ERROR' ? { kind: 'AUTH_ERROR' } : { kind: 'RESTORING' });
  });

  // R3 WP3: leaving the front keeps what is written at once; coming back ends an exit to the phone's settings.
  const unsubscribeForeground = entry.foreground.subscribe((now) => {
    if (now !== 'ACTIVE') keeper?.flush();
    else if (session !== null) void continuity.change(session.bundle.userId, leftForPermission(null));
  });

  return {
    ok: true,
    runtime: {
      config: entry.config,
      auth: entry.auth,
      loginIds: entry.loginIds,
      appearance,
      getPhase: () => phase,
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      switchConversation,
      recoverStart,
      async start() {
        // A disposed runtime stays disposed. Without this a remount — React Strict Mode's
        // mount/unmount/mount in development, or any host that re-runs an effect — would call
        // `start()` on an authority that has already been torn down, and the failure would look like
        // a bug in the auth layer rather than in the lifecycle above it.
        if (disposed) return;
        await entry.start();
        if (disposed) return;
        const state = entry.auth.getState();
        if (state.kind === 'AUTHENTICATED' && attemptedAuthGeneration !== state.authGeneration) {
          await bootstrapFor(state.authGeneration, state.userId);
        }
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        unsubscribeAuth();
        unsubscribeForeground();
        for (const unsubscribe of unsubscribePush.splice(0)) unsubscribe();
        retireSession();
        appearance.dispose();
        entry.dispose();
        listeners.clear();
      },
    },
  };
}
