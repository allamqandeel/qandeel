import { Body, Controller, Header, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { PersonDeletionService } from './person-deletion.service';

const PRIVATE_NO_STORE = 'no-store, private';

/**
 * INTEL-SEMANTIC-REVIEW-01 (WP1.0, migration 0247) — the person's own deletion routes. Guarded; no route takes a user id.
 *
 *   POST /understanding/deletions/topics/:topicId                {commandId} → 200 DELETED | ALREADY_DELETED; 404 NOT_FOUND
 *   POST /understanding/deletions/readings/:readingId            {commandId} → idem
 *   POST /understanding/deletions/conversations/:conversationId  {commandId} → idem
 *
 * 400 INVALID_REQUEST (a malformed body, or a commandId that names another act); 503 UNAVAILABLE (nothing recorded: retry
 * with the same commandId). Use is barred from the 200 on; the erasure follows (contract §4.6; DEC-04, DEC-11).
 */
@Controller('understanding/deletions')
@UseGuards(SupabaseAuthGuard)
export class PersonDeletionController {
  constructor(private readonly deletions: PersonDeletionService) {}

  @Post('topics/:topicId')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  topic(@Req() request: AuthenticatedRequest, @Param('topicId') topicId: string, @Body() body: unknown) {
    return this.deletions.delete(request.authenticatedUser.userId, 'topics', topicId, body);
  }

  @Post('readings/:readingId')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  reading(@Req() request: AuthenticatedRequest, @Param('readingId') readingId: string, @Body() body: unknown) {
    return this.deletions.delete(request.authenticatedUser.userId, 'readings', readingId, body);
  }

  @Post('conversations/:conversationId')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  conversation(@Req() request: AuthenticatedRequest, @Param('conversationId') conversationId: string, @Body() body: unknown) {
    return this.deletions.delete(request.authenticatedUser.userId, 'conversations', conversationId, body);
  }
}
