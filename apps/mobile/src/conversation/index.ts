/**
 * W1A-01 — the Conversation owner layer: its ONE public surface.
 *
 * It owns the Conversation's presentation — the conversation-so-far as the server reports it, the
 * composer and the submissions not resolved yet — and the frozen visual language that presents it. It
 * owns no canonical state, no Session, no credential and no persistence: the integration owner
 * builds one controller per runtime generation over the T-12P transport and retires it with that
 * generation, and the Analysis world is reached only through the existing live catch-up seam.
 */

export type {
  ConversationController,
  ConversationControllerOptions,
  ConversationPresentationState,
  ConversationTransport,
  HistoryStatus,
  PendingSubmission,
  QueuedSubmission,
  SubmissionPhase,
} from './conversation-controller';
export {
  ABANDONED_REPLY_RECHECKS,
  ABANDONED_REPLY_RECHECK_MS,
  MAX_PENDING_SUBMISSIONS,
  EARLY_REPLY_READS,
  EARLY_REPLY_READ_MS,
  MAX_SUBMISSION_LENGTH,
  PREPARING_RECHECKS,
  PREPARING_RECHECK_MS,
  SUBMISSION_CONFIRMATION_WINDOW_MS,
  STOP_RETRIES,
  createConversationController,
  mintSubmissionKey,
  replyStopped,
  stoppableReply,
} from './conversation-controller';

export { mergeOpenings, placeOpenings, type PlacedOpenings } from './openings';
export type { ConversationCopy } from './copy';
export { conversationCopy } from './copy';
// COSMOS E-2 corrections, Slice B: the Personal conversation catalog (the Product Owner's D-2).
export type { ConversationCatalogController, ConversationCatalogControllerOptions, ConversationCatalogState, ConversationCatalogStatus } from './conversation-catalog-controller';
export { conversationDisplayName, createConversationCatalogController } from './conversation-catalog-controller';
export { CONVERSATION_CATALOG_COPY_GATE, conversationCatalogCopy, type ConversationCatalogCopy } from './catalog/copy';
// COSMOS E-2 corrections, Slice C: the user-level CURRENT Personal World (the Product Owner's D-5, Option U).
export type { CurrentPersonalWorldController, CurrentPersonalWorldControllerOptions, CurrentPersonalWorldState, CurrentPersonalWorldStatus, TopicCorrectionResult } from './current-personal-world-controller';
export { createCurrentPersonalWorldController } from './current-personal-world-controller';
export type { CurrentWorldFreshnessSource } from './current-personal-world-freshness';
export { currentKnowledgeOf, followCurrentWorldFreshness } from './current-personal-world-freshness';
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2: the walk over one topic's knowledge (E-C) and its Reading relations.
export type { RelatedReadings, TopicKnowledgeWalk } from './topic-knowledge';
export { continueTopicKnowledgeWalk, FIRST_TOPIC_KNOWLEDGE_PAGE, relatedReadingsOf, topicKnowledgeRereadTarget } from './topic-knowledge';
export { CONVERSATIONS_ENTRY_TEST_ID, ConversationsEntry } from './ConversationsEntry';
export { CONVERSATION_CATALOG_TEST_ID, ConversationCatalogSurface, whenOf as conversationWhenOf, type ConversationLandingRequest, type ConversationSwitchOutcome, type ConversationSwitchTarget } from './ConversationCatalogSurface';
// ISR-01 S1-D: the person's own deletion of a topic, a Reading or a conversation (copy PROPOSED, not approved).
export type { UnderstandingDeletionCommands, UnderstandingDeletionResult, UnderstandingDeletionSend } from './understanding-deletion';
export { createUnderstandingDeletionCommands, mintDeletionCommandId } from './understanding-deletion';
export { UNDERSTANDING_DELETION_COPY_GATE, understandingDeletionCopy, type UnderstandingDeletionCopy } from './deletion-copy';
export { KNOWLEDGE_CORRECTIONS_COPY_GATE, knowledgeCorrectionsCopy, type KnowledgeCorrectionsCopy } from './knowledge-corrections-copy';

export type { DirectedParagraph, ParagraphDirection, PhysicalSide } from './bidi';
export { directedParagraphs, oppositeSide, paragraphDirection, readerDirection, readerSide, withDirectionMark } from './bidi';

export type { ConversationReplyCompanion, ConversationSelection, ConversationSelectionMark, ConversationSurfaceProps, SurfaceInsets } from './ConversationSurface';
export { CONVERSATION_HEADER_MIN_HEIGHT, CONVERSATION_SURFACE_TEST_ID, ConversationSurface, OpeningRow, THREAD_GUTTER } from './ConversationSurface';
export type { AnalysisReturnBarProps } from './AnalysisReturnBar';
export { ANALYSIS_RETURN_BAR_MIN_HEIGHT, AnalysisReturnBar } from './AnalysisReturnBar';

export { DEPTH_CROSSFADE_MS, DEPTH_CROSSFADE_REDUCED_MOTION_MS } from './visual/motion';
export { useReduceMotion } from './visual/reduce-motion';

// W1B-01 — the frozen visual foundation this layer resolved, published so the account entry and the
// first-use surfaces are painted from the SAME generated constants rather than a second copy.
export type { ConversationPalette, TypeRole } from './visual/theme';
export { typeStyle, useIncreasedContrast, usePalette, withAlpha } from './visual/theme';
export type { ControlProps } from './visual/Control';
export { Control, MIN_TARGET } from './visual/Control';
export type { GlyphName, GlyphProps } from './visual/Glyph';
export { Glyph } from './visual/Glyph';
export { useConversationTypeface } from './visual/fonts';
