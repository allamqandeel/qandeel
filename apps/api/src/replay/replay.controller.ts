import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ReplayService } from './replay.service';

/**
 * S7-01 - the Personal Replay boundary (migration 0169). Owner-only; identity is the verified token.
 *
 *   GET  /replay/capability                                              -> { creationAvailable }
 *   GET  /replay/conversations/:sessionId                                -> { replays }          (one conversation, the caller's own; not a library)
 *   GET  /replay/:replayId                                               -> FOUND | UNAVAILABLE
 *   GET  /replay/:replayId/versions/:versionId                           -> FOUND | UNAVAILABLE
 *   GET  /replay/:replayId/versions/:versionId/moments                   -> FOUND | UNAVAILABLE
 *   GET  /replay/:replayId/versions/:versionId/moments/:ordinal/analysis ?depth=<one of the five frozen depths, default WORLD>
 *                                                                        -> AVAILABLE | NOT_VIEWABLE | ANALYSIS_NOT_CURRENTLY_AVAILABLE | UNAVAILABLE
 *
 *
 * REPLAY-RECOVERY-01 (0209 section 5; the Product Owner's D-01 / D-05 / D-06) - the one act that opens a Replay directly.
 * It SUPERSEDES the S7-01 / S7-04 step-by-step routes (drafts, revisions, preview, finalize, reopen), which are RETIRED
 * (0209 section 7b; the Product Owner's architectural clarification, 2026-12-01: one engine, no competing path, no
 * fallback to a mandatory draft): no route offers them and no application role may execute them. Every Replay they made
 * stays readable, playable and exportable through the reads and the video path below.
 *   POST /replay/open  { commandId, sessionId, callId?, parts?: [{ firstTurnId, lastTurnId }] }
 *        -> OPENED | NOT_AVAILABLE_NOW | UNAVAILABLE | RECORDING_UNAVAILABLE | CHANGED | SOURCE_CHANGED | COMMAND_CONFLICT
 *        The whole conversation (no call, no turns), one call (its id), a part of either (both ends), or one message -
 *        exactly the messages the caller chose, never extended and never shortened.
 *   The moments read carries each moment's analytical state (OWN | HELD | ABSENT); the analysis read can answer NOT_ANALYZED.
 *
 * S8B-07 CP2-B G-1 (0207 section 10b) - the creator's own path to a finished video, through I-06C unchanged:
 *   GET  /replay/:replayId/versions/:versionId/video                     -> { createAvailable, shareAvailable, publishState }
 *        publishState: AVAILABLE | PUBLIC_PUBLICATION_NOT_OPEN | NOT_AVAILABLE (REPLAY-DIST-01 M-2c, 0208: the truthful hint v2)
 *   POST /replay/:replayId/versions/:versionId/video-packages
 *        { commandId, destination: DOWNLOAD | SHARE_EXTERNALLY }                       -> PREPARED | ALREADY_PREPARED | a bounded refusal
 *        { commandId, destination: PUBLISH_TO_PUBLIC_WORLD, confirmed: true }          (the human's explicit confirmation)
 *   POST /replay/video-packages/:packageId/publish   { commandId }       -> PUBLISHED | ALREADY_PUBLISHED | VIDEO_NOT_ATTACHED | a bounded refusal
 *   POST /replay/video-packages/:packageId/unpublish { commandId }       -> UNPUBLISHED | ALREADY_UNPUBLISHED | a bounded refusal (never gated)
 *
 * No route takes a user id, an owner, a source class, a Conversation Unit or a manifest. A selection is one contiguous
 * range of whole messages, named by its first and last message. A finalized version is private until its
 * creator prepares a package for it; the video's bytes move only through the Replay Media Service, never here.
 */
@Controller('replay')
@UseGuards(SupabaseAuthGuard)
export class ReplayController {
  constructor(private readonly replays: ReplayService) {}

  @Get('capability')
  capability(@Req() request: AuthenticatedRequest) {
    return this.replays.capability(request.authenticatedUser.accessToken);
  }

  @Get('conversations/:sessionId')
  conversationReplays(@Req() request: AuthenticatedRequest, @Param('sessionId') sessionId: string) {
    return this.replays.conversationReplays(request.authenticatedUser.accessToken, sessionId);
  }

  @Post('open')
  @HttpCode(200)
  open(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.replays.open(request.authenticatedUser.accessToken, body);
  }

  @Get(':replayId/versions/:versionId/video')
  videoAvailability(@Req() request: AuthenticatedRequest, @Param('replayId') replayId: string, @Param('versionId') versionId: string) {
    return this.replays.videoAvailability(request.authenticatedUser.accessToken, replayId, versionId);
  }

  @Post(':replayId/versions/:versionId/video-packages')
  @HttpCode(200)
  prepareVideoPackage(@Req() request: AuthenticatedRequest, @Param('replayId') replayId: string, @Param('versionId') versionId: string,
    @Body() body: unknown) {
    return this.replays.prepareVideoPackage(request.authenticatedUser.accessToken, replayId, versionId, body);
  }

  @Post('video-packages/:packageId/publish')
  @HttpCode(200)
  publishVideo(@Req() request: AuthenticatedRequest, @Param('packageId') packageId: string, @Body() body: unknown) {
    return this.replays.publishVideo(request.authenticatedUser.accessToken, packageId, body);
  }

  @Post('video-packages/:packageId/unpublish')
  @HttpCode(200)
  unpublishVideo(@Req() request: AuthenticatedRequest, @Param('packageId') packageId: string, @Body() body: unknown) {
    return this.replays.unpublishVideo(request.authenticatedUser.accessToken, packageId, body);
  }

  @Get(':replayId')
  replay(@Req() request: AuthenticatedRequest, @Param('replayId') replayId: string) {
    return this.replays.replay(request.authenticatedUser.accessToken, replayId);
  }

  @Get(':replayId/versions/:versionId')
  version(@Req() request: AuthenticatedRequest, @Param('replayId') replayId: string, @Param('versionId') versionId: string) {
    return this.replays.version(request.authenticatedUser.accessToken, replayId, versionId);
  }

  @Get(':replayId/versions/:versionId/moments')
  moments(@Req() request: AuthenticatedRequest, @Param('replayId') replayId: string, @Param('versionId') versionId: string) {
    return this.replays.moments(request.authenticatedUser.accessToken, replayId, versionId);
  }

  @Get(':replayId/versions/:versionId/moments/:ordinal/analysis')
  momentAnalysis(@Req() request: AuthenticatedRequest, @Param('replayId') replayId: string, @Param('versionId') versionId: string,
    @Param('ordinal') ordinal: string, @Query('depth') depth?: string) {
    return this.replays.momentAnalysis(request.authenticatedUser.accessToken, replayId, versionId, ordinal, depth);
  }
}
