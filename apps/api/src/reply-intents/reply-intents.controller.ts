import { Controller, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ReplyIntentsService } from './reply-intents.service';

/**
 * RECOVERY-01 Task 9 — the person's prepared actions (migration 0233). Owner-only; identity is the verified token.
 *
 *   POST /qandeel-actions/:sourceTurnId/open     — OPENED with what to open (re-checked NOW) | NOT_AVAILABLE_NOW | DISMISSED
 *   POST /qandeel-actions/:sourceTurnId/dismiss  — DISMISSED (idempotent)
 *
 * Opening executes nothing: it answers what to open, and the app opens it through the existing surface, where every
 * creation, invitation, draft or export keeps its own confirmation. An action is addressed by its exchange's USER turn.
 */
@Controller('qandeel-actions')
@UseGuards(SupabaseAuthGuard)
export class ReplyIntentsController {
  constructor(private readonly intents: ReplyIntentsService) {}

  @Post(':sourceTurnId/open')
  @HttpCode(200)
  open(@Req() request: AuthenticatedRequest, @Param('sourceTurnId') sourceTurnId: string) {
    return this.intents.open(request.authenticatedUser.accessToken, sourceTurnId);
  }

  @Post(':sourceTurnId/dismiss')
  @HttpCode(200)
  dismiss(@Req() request: AuthenticatedRequest, @Param('sourceTurnId') sourceTurnId: string) {
    return this.intents.dismiss(request.authenticatedUser.accessToken, sourceTurnId);
  }
}
