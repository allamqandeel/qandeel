import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ConversationService } from './conversation.service';
import { PERSON_TIME_ZONE_HEADER, personTimeZone } from './person-time-zone';

@Controller('conversation')
@UseGuards(SupabaseAuthGuard)
export class ConversationController {
  constructor(private readonly conversations: ConversationService) {}

  // COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20): an optional `clientRequestId` makes the
  // creation idempotent (migration 0197); without it the route is the unchanged 0030 creation.
  @Post('sessions')
  createSession(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.createSession(userId, accessToken, body);
  }

  // Slice B: the caller's own conversation catalog (the server-authoritative list behind New Chat / reopen). Read-only.
  @Get('sessions')
  listSessions(@Req() request: AuthenticatedRequest, @Query() query: unknown) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.listSessions(userId, accessToken, query);
  }

  // Slice B: the durable manual title of one owned Session (an append to the 0197 ledger).
  @Patch('sessions/:sessionId/title')
  renameSession(@Req() request: AuthenticatedRequest, @Param('sessionId') sessionId: string, @Body() body: unknown) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.renameSession(userId, accessToken, sessionId, body);
  }

  // Slice A: the person's own name for one owned Personal topic (an append to the 0198 alias ledger).
  @Patch('threads/:threadId/alias')
  renameThread(@Req() request: AuthenticatedRequest, @Param('threadId') threadId: string, @Body() body: unknown) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.renameThread(userId, accessToken, threadId, body);
  }

  // CTKL-01 E-C (D-CTKL-03): what ANDEEL knows about one owned Personal topic (migration 0213), one page of its Readings -
  // by `offset` or by the `after` cursor (D-CTKL-14, migration 0219).
  @Get('threads/:threadId/knowledge')
  topicKnowledge(@Req() request: AuthenticatedRequest, @Param('threadId') threadId: string, @Query() query: Record<string, unknown>) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.topicKnowledge(userId, accessToken, threadId, query ?? {});
  }

  // R3 WP2 (AM-07; WP4-A's readers, migrations 0326 / 0328): what the person said that a Reading rests on, as they see it at one
  // moment of one conversation, also in their other conversations; and what is not clear yet, by topic. Both their own, read-only.
  @Get('sessions/:sessionId/readings/:readingId/words')
  readingWords(@Req() request: AuthenticatedRequest, @Param('sessionId') sessionId: string, @Param('readingId') readingId: string, @Query('tc') tc: unknown) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.readingWords(userId, accessToken, sessionId, readingId, tc);
  }

  @Get('open-matters')
  openMatters(@Req() request: AuthenticatedRequest) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.openMatters(userId, accessToken);
  }

  @Get('sessions/:sessionId')
  resumeSession(@Req() request: AuthenticatedRequest, @Param('sessionId') sessionId: string) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.resumeSession(userId, accessToken, sessionId);
  }

  // W1A-01 (E2E-B-04): the authoritative conversation-so-far of one owned Session. Read-only.
  @Get('sessions/:sessionId/turns')
  listTurns(@Req() request: AuthenticatedRequest, @Param('sessionId') sessionId: string, @Query() query: unknown) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.listTurns(userId, accessToken, sessionId, query);
  }

  // CTKL-01 (D-CTKL-05): the phone's IANA zone rides in a header, additively - an old phone sends none and an older server
  // ignores it; the body's strict shape is unchanged. Validated where it is used (absent or invalid: UTC, stated).
  @Post('sessions/:sessionId/turns')
  createTurn(@Req() request: AuthenticatedRequest, @Param('sessionId') sessionId: string, @Body() body: unknown, @Headers(PERSON_TIME_ZONE_HEADER) timeZone?: unknown) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.createTurn(userId, accessToken, sessionId, body, personTimeZone(timeZone));
  }

  // R3 WP3 (`QAN-BL-CONV-01`): stop the reply to the message sent under this key. It replaces the cancel of a turn, which made
  // the person's own message disappear.
  @Post('sessions/:sessionId/turns/stop')
  @HttpCode(200)
  stopReply(@Req() request: AuthenticatedRequest, @Param('sessionId') sessionId: string, @Body() body: unknown) {
    const { userId, accessToken } = request.authenticatedUser;
    return this.conversations.stopReply(userId, accessToken, sessionId, body);
  }
}
