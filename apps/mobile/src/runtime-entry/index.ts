/**
 * T-12P — Mobile Runtime Entry Preconditions v1: the ONE public surface of this layer.
 *
 * T-12 consumes exactly what is exported here and nothing deeper. Three implementations stay
 * deliberately private and are reachable only through `createMobileRuntimeEntry`:
 *
 *   - the auth session storage (`auth/auth-session-storage.ts`), so the storage mechanism can be
 *     changed in one file without any consumer noticing;
 *   - the Supabase client (`auth/supabase-auth-port.ts` -> `createSupabaseAuthPort`), so there is
 *     exactly one `createClient` call in the repository and no second client can appear;
 *   - the scheduler internals (`live/live-driver-scheduler.ts` -> `createCatchUpSchedule`), so the
 *     cadence has one owner rather than a timer per component.
 *
 * What this layer closes, and what it explicitly does not:
 *
 *   Gate 1  an authorized mobile session/credential source     — direct Supabase Auth, typed config
 *   Gate 2  an owned initial canonical entry state             — the bootstrap authority
 *   Gate 3  a frozen live delivery driver                      — foreground HTTP catch-up
 *
 * NOT here, by design: any Product surface. No Map, no Timeline, no chrome, no login screen, no
 * Product copy, no motion, no locale provider, no responsive composition. `FoundationShell` is
 * still the route output, and T-12 is the first task authorized to replace it. Restart, recovery
 * and Product persistence are T-13's, in its own `recovery/` layer: the only thing THIS layer
 * persists is authentication material, through the official Supabase mechanism. The bootstrap
 * accepts a validated durable viewpoint (`InitialViewpoint`) and an already-authorized Session id
 * from T-13's consumer, and still fetches the authoritative snapshot before any store exists.
 */

export type {
  MobilePublicConfig,
  MobilePublicConfigFailure,
  MobilePublicConfigKey,
  MobilePublicConfigResult,
} from './config/mobile-public-config';
export {
  MOBILE_PUBLIC_CONFIG_KEYS,
  describeConfigFailure,
  readMobilePublicConfig,
} from './config/mobile-public-config';

export type {
  AuthPortFailure,
  AuthPortResult,
  AuthSessionSnapshot,
  EmailCodeFailure,
  EmailCodeResult,
  PasswordUpdateFailure,
  PasswordUpdateResult,
  RecoveryCodeFailure,
  RecoveryCodeResult,
  RecoveryRequestResult,
  ResendFailure,
  ResendResult,
  SignUpFailure,
  SignUpIdentity,
  SignUpResult,
  SupabaseAuthPort,
} from './auth/supabase-auth-port';
export { SIGN_UP_METADATA_KEYS, SUPABASE_AUTH_OPTIONS } from './auth/supabase-auth-port';
export type { AuthSessionStorage } from './auth/auth-session-storage';
export { createEphemeralAuthSessionStorage } from './auth/auth-session-storage';
export type { EmailVerificationTarget, MobileAuthAuthority, MobileAuthAuthorityOptions, MobileAuthState } from './auth/mobile-auth-authority';
export { createMobileAuthAuthority, isEmailIdentifier } from './auth/mobile-auth-authority';

export type { ForegroundSignal, ForegroundState, ManualForegroundSignal } from './lifecycle/foreground-signal';
export { createAppStateForegroundSignal, createManualForegroundSignal } from './lifecycle/foreground-signal';

export type {
  ConversationSessionApiConfig,
  ConversationSessionHandle,
  ConversationSessionOutcome,
  RuntimeHttpFetch,
} from './conversation/conversation-session-api';
export { ConversationSessionApiClient } from './conversation/conversation-session-api';
export type {
  ConversationCatalogApiConfig,
  ConversationCatalogEntry,
  ConversationCatalogListOutcome,
  ConversationCatalogRenameOutcome,
  ThreadAliasOutcome,
} from './conversation/conversation-catalog-api';
export { ConversationCatalogApiClient } from './conversation/conversation-catalog-api';
// COSMOS E-2 corrections, Slice C (the Product Owner's D-5, Option U): the user-level CURRENT Personal World.
export type { CurrentPersonalWorldApiConfig, CurrentPersonalWorldOutcome, TopicConversationsOutcome, TopicKnowledgeOutcome } from './conversation/current-personal-world-api';
export { CurrentPersonalWorldApiClient, TOPIC_CONVERSATIONS_PAGE_SIZE } from './conversation/current-personal-world-api';
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2: E-C, one topic's knowledge across conversations (0213 / 0219).
export type { KnowledgeWordsOutcome, OpenMatter, ReadingWord } from './conversation/knowledge-words-wire';
export type { TopicKnowledgeName, TopicKnowledgePage, TopicKnowledgePageRequest, TopicKnowledgeReading } from './conversation/topic-knowledge-wire';
// ISR-01 S1-D: the person's own deletion of a topic, a Reading or a conversation.
export type { UnderstandingDeletionOutcome, UnderstandingDeletionTarget, UnderstandingDeletionWireConfig } from './conversation/understanding-deletion-wire';
export type {
  KnowledgeCorrectionOutcome, KnowledgeCorrectionsWireConfig, TopicCorrectionAct, TopicPart, TopicPartsOutcome, UnderstandingNote, UnderstandingNotesOutcome,
} from './conversation/knowledge-corrections-wire';
export type {
  ConversationExchangeView,
  ConversationVoiceNoteView,
  ConversationCallDeliveryState,
  ConversationCallEndReason,
  ConversationFinishedCallView,
  ConversationHistoryOutcome,
  ConversationHistoryPageView,
  ConversationOpeningView,
  ConversationReplyState,
  ConversationReplyView,
  ConversationStopOutcome,
  ConversationSubmitOutcome,
  ConversationAnalysisState,
  ConversationTurnApiConfig,
  ConversationTurnSubmission,
  ConversationUnknownReason,
  ConversationUserTurnView,
  ConversationReplyAction,
  ConversationReplyActionKind,
  ConversationReplyActionState,
  ConversationReplyIntentsView,
  ConversationReplyPreferenceOutcome,
  ConversationReplyPreference,
} from './conversation/conversation-turn-api';
export type { PreparedWorld, ReplyActionApiConfig, ReplyActionOpenOutcome, ReplyPreferencesSettlement } from './conversation/reply-action-api';
export { ReplyActionApiClient, decodePreparedWorlds, decodeReplyActionOpen } from './conversation/reply-action-api';
export { CONVERSATION_HISTORY_PAGE_LIMIT, CONVERSATION_REPLY_ACTION_KINDS, ConversationTurnApiClient, decodeReplyIntents, decodeReplyPreferences, decodeSubmitResponse } from './conversation/conversation-turn-api';
// CTKL-01 (D-CTKL-05): the phone's IANA zone, read by the call owner for the call's upgrade header (the turn transport
// reads it inside this layer).
export { deviceTimeZone, timeZoneHeader } from './conversation/device-time-zone';
export type {
  AccountApiConfig,
  AccountFirstUseOutcome,
  AccountFirstUseView,
  AccountIdentityOutcome,
  AccountIdentityView,
  AccountPublicIdOutcome,
  AccountPublicIdView,
  EmailChangeConfirmOutcome,
  EmailChangeRequestOutcome,
  LoginIdAvailabilityOutcome,
  LoginIdChangeOutcome,
  NameChangeOutcome,
  PasswordChangeOutcome,
  PublicIdChangeAnswer,
  PublicIdChangeOutcome,
  SignOutOthersOutcome,
  DeletionCancelOutcome,
  ExportBundleOutcome,
  ExportDownloadOutcome,
  ExportPhotoFile,
  ExportPhotoOutcome,
  ExportPhotoSet,
  ExportVoiceSet,
  PrivacyDeletionStatus,
  PrivacyExportStatus,
  PrivacyRequestOutcome,
  PrivacyStateOutcome,
  PrivacyStateView,
} from './account/account-api';
export { AccountApiClient, EXPORT_VOICE_FILE_NAME, LoginIdAvailabilityClient } from './account/account-api';
export type {
  UnderstandingApiConfig,
  UnderstandingConfidence,
  UnderstandingDetailOutcome,
  UnderstandingDetailView,
  UnderstandingDisagreementOutcome,
  UnderstandingDiscussionOutcome,
  UnderstandingEvidenceChange,
  UnderstandingEvolutionKind,
  UnderstandingEvolutionView,
  UnderstandingFactCorrectionOutcome,
  UnderstandingFactView,
  UnderstandingFactsOutcome,
  UnderstandingStoppedAct,
  UnderstandingStoppedActOutcome,
  UnderstandingStoppedOutcome,
  UnderstandingStoppedView,
  UnderstandingItemView,
  UnderstandingListOutcome,
  UnderstandingResolutionOutcome,
  UnderstandingTheme,
} from './understanding-api';
export { UnderstandingApiClient } from './understanding-api';
export type {
  CognitiveConsentAct,
  CognitiveConsentActOutcome,
  CognitiveConsentDeferOutcome,
  CognitiveConsentReadOutcome,
  CognitiveConsentState,
  CognitiveConsentText,
  CognitiveConsentTransport,
  CognitiveConsentView,
  CognitiveErasure,
} from './cognitive-consent-api';
export type {
  ActivityAttention,
  ActivityAttentionOutcome,
  ActivityAttentionSnapshot,
  ActivityCategory,
  ActivityContextKind,
  ActivityIndicators,
  ActivityItem,
  ActivityOpenOutcome,
  ActivityPage,
  ActivityPreferences,
  ActivityPreferencesInput,
  ActivityPreferencesOutcome,
  BilingualText,
  DirectEntryDestination,
  PublicEntryTarget,
  DisclosureLevel,
  InterruptionCandidate,
  LockSubject,
  ReminderCancelOutcome,
  RemindersOutcome,
  WaitingReminder,
  ProactiveChoice,
  SettingsSection,
} from './activity-api';
export { ActivityApiClient } from './activity-api';
export type {
  InteractionPreferenceChange, InteractionPreferenceField, InteractionPreferences, InteractionPreferencesRead, InteractionPreferencesRecord,
  LegacyPreferenceCandidate, LegacyPreferenceReview,
} from './interaction-preferences-api';
export { InteractionPreferencesApiClient } from './interaction-preferences-api';
export type {
  IntroductionsAvailability, IntroductionsAvailabilityRead, IntroductionsChange, IntroductionsCommandKind, IntroductionsCommandOutcome,
  IntroductionsDimension, IntroductionsDraft, IntroductionsFact, IntroductionsFactState, IntroductionsObjective, IntroductionsPriorClass,
  IntroductionsPriorItem, IntroductionsRead, IntroductionsRequirementItem, IntroductionsSkipStep, IntroductionsView,
} from './introductions-api';
export { IntroductionsApiClient } from './introductions-api';
export type {
  IntroductionProposalsApiConfig, PrivateProposal, ProposalAcceptance, ProposalAcceptanceOutcome, ProposalAction, ProposalDecision,
  ProposalDecisionKind, ProposalDecisionOutcome, ProposalStatus, ProposalsRead,
} from './introduction-proposals-api';
export { IntroductionProposalsApiClient } from './introduction-proposals-api';
export type {
  IntroductionEndResult, IntroductionHistoryRead, IntroductionMessage, IntroductionMessageCursor, IntroductionMessagesRead, IntroductionSendResult,
  IntroductionWorld, IntroductionWorldsApiConfig, IntroductionWorldsRead,
} from './introduction-worlds-api';
export { IntroductionWorldsApiClient } from './introduction-worlds-api';
export type {
  IntroductionAlertsApiConfig, IntroductionAlertsResult, IntroductionSetAlertsResult, IntroductionWorldAlert,
} from './introduction-alerts-api';
export { IntroductionAlertsApiClient } from './introduction-alerts-api';
export type {
  CommittedEventsResult, ReplayApiConfig, ReplayCapabilityResult, ReplayCoverageView, ReplayCurrentVersionView,
  ReplayDraftView, ReplayLifecycleView, ReplayListResult, ReplayOpenAnswer, ReplayOpenRefusal, ReplayOpenResult, ReplayOpenTarget, ReplayPartEnds, ReplayReadResult,
  ReplaySummaryView, TemporalHeadResult,
} from './replay-api';
export { ReplayApiClient } from './replay-api';
export type {
  ReplayAnalysisResult, ReplayAnalyticalObjectView, ReplayHistoryApiConfig, ReplayHistoryCoverage, ReplayHistoryMoment, ReplayHistoryVersion,
  ReplayMaterialAtTcView, ReplayMomentAnalysis, ReplayMomentsResult, ReplayNotViewableClass, ReplayOriginalMedium, ReplayQuestionAppearanceView,
  ReplayRenderContractView, ReplaySessionAnalyticsView, ReplayVersionResult, ReplayViewingView,
} from './replay-history-api';
export { ReplayHistoryApiClient } from './replay-history-api';
// REPLAY-RECOVERY-01 (0209 section 7b; the Product Owner's architectural clarification, 2026-12-01: one engine, no
// competing path): the S7-04 lifecycle client (preview, finalize, reopen) is RETIRED - superseded by the one open act.
export type {
  EnrollmentActKind, EnrollmentActResult, EnrollmentConsentKind, EnrollmentConsentText, EnrollmentOutcome, EnrollmentRead, EnrollmentRevocationOutcome,
  EnrollmentRevocationResult, EnrollmentView, IntroductionsEnrollmentApiConfig,
} from './introductions-enrollment-api';
export { IntroductionsEnrollmentApiClient } from './introductions-enrollment-api';
export type {
  IntroductionDiscloseResult, IntroductionDisclosures, IntroductionDisclosuresRead, IntroductionGrantResult, IntroductionImageRefusal, IntroductionMediaRead,
  IntroductionMyPhoto, IntroductionOwnShare, IntroductionPersonalKey, IntroductionRemoveResult, IntroductionRevokeResult, IntroductionShare,
  IntroductionShareState, IntroductionSharesRead, IntroductionSharesWorld, IntroductionSharingApiConfig, IntroductionSharingFetch, IntroductionStage,
  IntroductionTextType, IntroductionUploadResult,
} from './introduction-sharing-api';
export {
  INTRODUCTION_HOMETOWN_MAX_LENGTH, INTRODUCTION_IMAGE_MAX_BYTES, INTRODUCTION_IMAGE_TYPES, INTRODUCTION_PERSONAL_KEYS, INTRODUCTION_TEXT_MAX_LENGTH,
  IntroductionSharingApiClient,
} from './introduction-sharing-api';
export type {
  IntroductionContinuationApiConfig, IntroductionParticipation, IntroductionParticipationRead, IntroductionPauseReason, IntroductionResumeResult,
  IntroductionSuccessRead, IntroductionSuccessResult,
} from './introduction-continuation-api';
export { IntroductionContinuationApiClient } from './introduction-continuation-api';
export type {
  SharedAcceptResult, SharedDeclineResult, SharedDeleteResult, SharedEntryResult, SharedIdentityResult, SharedInvitation, SharedInviteResult,
  SharedMaterial, SharedMaterialCursor, SharedMaterialsResult, SharedMember, SharedRoot, SharedRootResult, SharedSendResult, SharedWorldShell, SharedWorldSummary,
  SharedApproveResult, SharedClosedWorld, SharedClosedWorldResult, SharedHistoryApproveResult, SharedHistoryCandidate, SharedHistoryCandidatesResult,
  SharedHistoryRequest, SharedLeaveResult, SharedLifecycleMember, SharedManage, SharedManageResult, SharedOwnMaterial, SharedOwnMaterialResult,
  SharedProposal, SharedProposeResult, SharedSettingsValues, SharedMemberRequest, SharedProposeMemberResult, SharedJoinResult,
  SharedFormerHistoryRequest, SharedFormerHistoryResult, SharedWorldAlert, SharedAlertsResult, SharedSetAlertsResult,
} from './shared-world-api';
export { SharedWorldApiClient } from './shared-world-api';
export type { SharedFieldEntry, SharedFieldPlace, SharedFieldResult, SharedPlaceResult, SharedPlaceSource } from './shared-field-api';
export type {
  SharedPermissionAllowResult, SharedPermissionAnswerResult, SharedPermissionEnded, SharedPermissionEnding, SharedPermissionItem, SharedPermissionReconfirm,
  SharedPermissionRequest, SharedPermissions, SharedPermissionsResult, SharedPermissionWithdrawResult,
} from './shared-permissions-api';
export type { PublicDisplay, PublicDisplayMode, PublicDisplayResult, PublicEntryResult, PublicSetDisplayResult } from './public-world-api';
export { PublicWorldApiClient } from './public-world-api';
export type {
  PublicAuthoringAnswer, PublicApprovalRequest, PublicApproveOutcome, PublicAuthoringDraft, PublicAuthoringLifecycle, PublicAuthoringPublisher,
  PublicAuthoringReview, PublicAuthoringSources, PublicOwnApproval, PublicPackageOutcome, PublicPersonalSource, PublicReadyOutcome,
  PublicSharedSource, PublicWithdrawOutcome,
} from './public-authoring-api';
export type {
  PublicSemanticAcceptOutcome, PublicSemanticCorrectionInput, PublicSemanticCorrectionOutcome, PublicSemanticProposalOutcome, PublicSemanticReview,
} from './public-semantic-api';
export { PublicAuthoringApiClient } from './public-authoring-api';
export type {
  PublicFieldEntry, PublicFieldExperience, PublicFieldPanel, PublicFieldRectangle, PublicSpatialPreparation, PublicSpatialPrepareOutcome,
} from './public-field-api';
export type {
  PublicFieldRelation,
} from './public-field-api';
export type { PublicTopicSection } from './public-field-api';
export { PUBLIC_TOPIC_SECTIONS, publicEntryLabel } from './public-field-api';
export { PUBLIC_TOPIC_TEXT_MAX, PUBLIC_TOPIC_TITLE_MAX } from './public-compose-api';
// S8A-05 CP2 — the draft's source, by reference, and its paged items.
export type {
  PublicTopicAcknowledgeOutcome, PublicTopicClearOutcome, PublicTopicConversationChoice, PublicTopicItem, PublicTopicItemRole, PublicTopicItemsPage,
  PublicTopicItemsRead, PublicTopicSource, PublicTopicSourceOutcome, PublicTopicSourceRead, PublicTopicSourceRefusal, PublicTopicSourceResult,
  PublicTopicUnderstandingOutcome,
} from './public-compose-api';
export type { PublicFieldContentItem, PublicFieldContentPage, PublicFieldContentRead } from './public-field-api';
export type {
  PublicTopicDeleteOutcome, PublicTopicDiscardOutcome, PublicTopicDraft, PublicTopicDraftRead, PublicTopicDraftState, PublicTopicDraftSummary,
  PublicTopicPrepareOutcome, PublicTopicPreview, PublicTopicPreviewRead, PublicTopicPrivacyNote, PublicTopicReadiness, PublicTopicSaveOutcome,
  PublicTopicSaveResult, PublicTopicSectionOutcome,
} from './public-compose-api';
export type {
  PublicRelation, PublicRelationAct, PublicRelationActOutcome, PublicRelationExperience, PublicRelationRequestOutcome, PublicRelations,
} from './public-relation-api';
export type {
  PublicDiscussionPage, PublicDiscussionPost, PublicDiscussionPostOutcome, PublicAndeelState,
} from './public-discussion-api';
export type { OsPermission, PushDeviceSync, PushPlatform } from './push-api';
export { PushApiClient } from './push-api';

export type {
  BootstrapFailure,
  BootstrapPhase,
  BootstrapResult,
  CanonicalRuntimeBundle,
  InitialDisclosureDisposition,
  InitialViewpoint,
  LiveDeliveryCursors,
} from './bootstrap/bootstrap-types';
export type { BootstrapClients, BootstrapIdentity, BootstrapRequest } from './bootstrap/canonical-runtime-bootstrap';
export { bootstrapCanonicalRuntime } from './bootstrap/canonical-runtime-bootstrap';
export type { SessionStart } from './bootstrap/session-start';
export { SESSION_ALREADY_STARTED, createSessionStart } from './bootstrap/session-start';

export type {
  ForegroundLiveDriver,
  ForegroundLiveDriverOptions,
  LiveDriverCredential,
  LiveDriverStatus,
  TimerHandle,
} from './live/foreground-live-driver';
export { createForegroundLiveDriver } from './live/foreground-live-driver';
export type { CatchUpSchedule, CatchUpScheduleOptions } from './live/live-driver-scheduler';
export { FOREGROUND_CATCH_UP_INTERVAL_MS, MAX_CATCH_UP_BACKOFF_MS } from './live/live-driver-scheduler';

export type { BootstrapOverrides, MobileRuntimeEntry, MobileRuntimeEntryOptions, MobileRuntimeEntryResult } from './mobile-runtime-entry';
export { createMobileRuntimeEntry } from './mobile-runtime-entry';
// S8B-06 CP3 — the reader's own call as the server holds it (a read only; no socket here).
export type { CallTruthApiConfig, CallTruthRead, ServerCallState } from './call-truth-api';
export { CallTruthApiClient, callConnectUrl, decodeCallTruth } from './call-truth-api';
