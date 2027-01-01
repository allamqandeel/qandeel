import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { UnderstandingFactsService } from './understanding-facts.service';

/**
 * Protection & Memory Control, part 6 (0321).
 *
 *   GET  /understanding/facts                  — the facts ANDEEL keeps, as the person may see them (guarded); `?before=` reads them a page at
 *                                                a time, newest first: empty for the first page, then the `next` of the one before
 *   POST /understanding/facts/:ref/correction  — the right words for one of them, from the person (guarded)
 *
 * Identity is the verified token only; `:ref` is an opaque token that resolves only against the caller's own facts.
 */
@Controller('understanding/facts')
@UseGuards(SupabaseAuthGuard)
export class UnderstandingFactsController {
  constructor(private readonly facts: UnderstandingFactsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query('before') before?: unknown) {
    return this.facts.list(request.authenticatedUser.userId, before);
  }

  @Post(':ref/correction')
  @HttpCode(200)
  correct(@Req() request: AuthenticatedRequest, @Param('ref') ref: string, @Body() body: unknown) {
    return this.facts.correct(request.authenticatedUser.userId, ref, body);
  }
}
