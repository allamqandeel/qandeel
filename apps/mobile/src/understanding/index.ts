/**
 * W3-MEGA-U — the «فهم قنديل» / ANDEEL Understanding owner layer: its ONE public surface.
 *
 * A depth of Personal ANDEEL (P1 §11): the U-A entry on the Personal row, the Understanding surface (first view and
 * detail) and the bounded "talk to ANDEEL about this" context the Conversation carries. It owns no canonical state,
 * no Session, no credential and no persistence: the integration owner builds one controller per runtime generation
 * over the T-12P transport and retires it with that generation.
 */
export type {
  UnderstandingController,
  UnderstandingControllerOptions,
  UnderstandingDetailState,
  UnderstandingDisagreementResult,
  UnderstandingDiscussion,
  UnderstandingFactCorrectionResult,
  UnderstandingFactsState,
  UnderstandingStoppedState,
  UnderstandingReadStatus,
  UnderstandingResolutionResult,
  UnderstandingState,
  UnderstandingTalkResult,
  UnderstandingTransport,
} from './understanding-controller';
export { createUnderstandingController, mintUnderstandingCommandId } from './understanding-controller';
export type { UnderstandingCopy } from './copy';
export { understandingCopy } from './copy';
export type { UnderstandingEntryProps } from './UnderstandingEntry';
export { UnderstandingEntry } from './UnderstandingEntry';
export type { UnderstandingDiscussionStripProps } from './UnderstandingDiscussionStrip';
export { UnderstandingDiscussionStrip } from './UnderstandingDiscussionStrip';
export type { UnderstandingShareResult, UnderstandingSurfaceProps } from './UnderstandingSurface';
export { UNDERSTANDING_SURFACE_TEST_ID, UnderstandingSurface } from './UnderstandingSurface';
// ISR-01 (DEC-01): the cognitive-analysis consent screen and its management on this surface.
export type {
  CognitiveConsentCommand,
  CognitiveConsentController,
  CognitiveConsentControllerOptions,
  CognitiveConsentControllerState,
} from './cognitive-consent-controller';
export { consentScreenPlaceAllows, consentScreenShown, createCognitiveConsentController } from './cognitive-consent-controller';
export type { CognitiveConsentCopy } from './consent-copy';
export { COGNITIVE_CONSENT_BUTTONS, cognitiveConsentCopy, consentTextParts } from './consent-copy';
export type { CognitiveConsentScreenProps } from './CognitiveConsentScreen';
export { CONSENT_SCREEN_TEST_ID, CognitiveConsentScreen } from './CognitiveConsentScreen';
export type { CognitiveConsentSectionProps } from './CognitiveConsentSection';
export { CONSENT_SETTINGS_TEST_ID, CognitiveConsentSection } from './CognitiveConsentSection';
