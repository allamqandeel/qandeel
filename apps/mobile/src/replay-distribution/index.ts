/**
 * S8B-07 CP2-B — delivering the finished Replay video (contract v0.2 FINAL with its annex A – F): the server's delivery
 * routes, the evidence queue, the working-copy controller and the one sheet after DONE. Production stays fail-closed:
 * REPLAY_AUDIO_DISTRIBUTION is DISABLED and I-06C refuses, so the server offers no destination (QAN-BL-PRIV-06).
 */
export {
  createReplayDistributionClient, decodeCheck, decodeDestinations, decodeUploadAnswer,
  type Answer, type ReplayDeliveryCheck, type ReplayDeliveryOutcome, type ReplayDestination, type ReplayDestinationRow, type ReplayDestinations,
  type ReplayDistributionClient, type ReplayDistributionClientOptions, type ReplayDistributionFailure, type ReplayUploadAnswer, type ReplayUploadState,
} from './client';
export {
  SHARE_GRACE_MS, UPLOAD_RESUMES, WORKING_COPY_MAX_MS, createReplayDistribution,
  type ReplayDistributionActivity, type ReplayDistributionController, type ReplayDistributionNotice, type ReplayDistributionPhase,
  type ReplayDistributionPorts, type ReplayDistributionRequest, type ReplayDistributionState,
} from './controller';
export { EVIDENCE_FIRST_RETRY_MS, EVIDENCE_GIVE_UP_MS, EVIDENCE_MAX_RETRY_MS, createEvidenceQueue, type EvidenceQueue, type EvidenceStore, type PendingEvidence } from './evidence-queue';
export { REPLAY_DISTRIBUTION_COPY_ROWS, replayDistributionCopy, type ReplayDistributionCopyKey, type ReplayDistributionCopyStatus } from './copy';
export { REPLAY_DISTRIBUTION_SHEET_TEST_ID, REPLAY_DISTRIBUTION_TICK_MS, ReplayDistributionSheet, type ReplayDistributionSheetProps } from './DistributionSheet';
export { ReplayVideoPreview, type ReplayVideoPreviewProps } from './preview';
