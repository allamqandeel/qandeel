import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { RemindersService } from './reminders.service';

/**
 * R3 WP5 (0340) — the person's own list. Owner-only; identity is the verified token.
 *   GET  /reminders             — those that wait, soonest first
 *   POST /reminders/:id/cancel  — {version}: CANCELLED (idempotent) | CHANGED (read the list again) | GONE
 * They are made and changed in conversation.
 */
@Controller('reminders')
@UseGuards(SupabaseAuthGuard)
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.reminders.list(request.authenticatedUser.accessToken);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.reminders.cancel(request.authenticatedUser.accessToken, id, body);
  }
}
