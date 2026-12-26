import { Body, Controller, Get, Header, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { CORRECTION_REQUESTS, KnowledgeCorrectionsService } from './knowledge-corrections.service';

const PRIVATE_NO_STORE = 'no-store, private';

/**
 * ISR-01 Stage 3 (contract §2.5, WP3.2) - the person's corrections of their topics. Guarded; no route takes a user id.
 * No server switch (INTEL-48); a person who has not agreed is answered NOT_ACTIVE.
 *
 *   POST /understanding/corrections/topics/:threadId/merge        {commandId, intoThreadId}
 *   POST /understanding/corrections/topics/:threadId/split        {commandId, subjects: [{cuId} | {focusId}], name?}
 *                                                                  (amendment 4: no name - the new topic is established unnamed)
 *   POST /understanding/corrections/topics/:threadId/not-a-topic  {commandId, moves?: [{cuId | focusId, toThreadId | null}]}
 *   POST /understanding/corrections/topics/:threadId/reinstate    {commandId}
 *   POST /understanding/corrections/units/move                    {commandId, subjects, toThreadId | null (= detach)}
 *   GET  /understanding/corrections/topics/:threadId/parts        → {parts: [{cuId, text, clipped}]} (amendment 4; 409 NOT_ACTIVE)
 *   GET  /understanding/corrections/notes                         → {active, notes}
 *   POST /understanding/corrections/notes/:noteId/seen            → SEEN | ALREADY_SEEN
 *
 * 200 {outcome: APPLIED[, establishedThreadId]}; 409 {outcome: NOT_ACTIVE | SHADOW_ONLY | STALE (re-read, re-present) |
 * NOT_NOW | REFUSED, reasonCode?} - nothing changed; 404 NOT_FOUND (default-deny); 400 INVALID_REQUEST; 503 UNAVAILABLE
 * (retry with the same commandId). The rename stays PATCH /conversation/threads/:threadId/alias (unchanged).
 */
@Controller('understanding/corrections')
@UseGuards(SupabaseAuthGuard)
export class KnowledgeCorrectionsController {
  constructor(private readonly corrections: KnowledgeCorrectionsService) {}

  @Post('topics/:threadId/merge')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  merge(@Req() request: AuthenticatedRequest, @Param('threadId') threadId: string, @Body() body: unknown) {
    return this.corrections.correct(request.authenticatedUser.userId, threadId, CORRECTION_REQUESTS.merge(threadId), body);
  }

  @Post('topics/:threadId/split')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  split(@Req() request: AuthenticatedRequest, @Param('threadId') threadId: string, @Body() body: unknown) {
    return this.corrections.correct(request.authenticatedUser.userId, threadId, CORRECTION_REQUESTS.split(threadId), body);
  }

  @Post('topics/:threadId/not-a-topic')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  notATopic(@Req() request: AuthenticatedRequest, @Param('threadId') threadId: string, @Body() body: unknown) {
    return this.corrections.correct(request.authenticatedUser.userId, threadId, CORRECTION_REQUESTS.notATopic(threadId), body);
  }

  @Post('topics/:threadId/reinstate')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  reinstate(@Req() request: AuthenticatedRequest, @Param('threadId') threadId: string, @Body() body: unknown) {
    return this.corrections.correct(request.authenticatedUser.userId, threadId, CORRECTION_REQUESTS.reinstate(threadId), body);
  }

  @Post('units/move')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  move(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.corrections.correct(request.authenticatedUser.userId, null, CORRECTION_REQUESTS.move, body);
  }

  /** Stage 3 contract §7 amendment 4 (World correction controls): the topic's parts the person may split off or move. */
  @Get('topics/:threadId/parts')
  @Header('Cache-Control', PRIVATE_NO_STORE)
  parts(@Req() request: AuthenticatedRequest, @Param('threadId') threadId: string) {
    return this.corrections.parts(request.authenticatedUser.userId, threadId);
  }

  @Get('notes')
  @Header('Cache-Control', PRIVATE_NO_STORE)
  notes(@Req() request: AuthenticatedRequest) {
    return this.corrections.notes(request.authenticatedUser.userId);
  }

  @Post('notes/:noteId/seen')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  seen(@Req() request: AuthenticatedRequest, @Param('noteId') noteId: string) {
    return this.corrections.seeNote(request.authenticatedUser.userId, noteId);
  }
}
