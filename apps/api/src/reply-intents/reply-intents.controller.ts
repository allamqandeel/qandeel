import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ReplyIntentsService } from './reply-intents.service';

/**
 * RECOVERY-01 Task 9 — the person's prepared actions (migration 0233). Owner-only; identity is the verified token.
 *
 *   POST /qandeel-actions/:sourceTurnId/open     — OPENED with what to open (re-checked NOW) | NOT_AVAILABLE_NOW | DISMISSED
 *   POST /qandeel-actions/:sourceTurnId/dismiss  — DISMISSED (idempotent)
 *   POST /qandeel-actions/:sourceTurnId/preferences/confirm  — v1.2 (FIX-1): CONFIRMED with what each did | ALREADY_SETTLED
 *   POST /qandeel-actions/:sourceTurnId/preferences/dismiss  — v1.2 (FIX-1): DISMISSED, nothing changed | ALREADY_SETTLED
 *   POST /qandeel-actions/:sourceTurnId/prepared-world          — {commandId, name, purpose}: BOUND (v1.1, D-T9-1)
 *   POST /qandeel-actions/:sourceTurnId/prepared-world/settle   — {outcome: USED | DISMISSED}: SETTLED (idempotent)
 *   GET  /qandeel-actions/prepared-worlds        — the kept Shared World suggestions, WAITING or READY in their World
 *
 * Opening executes nothing: it answers what to open, and the app opens it through the existing surface, where every
 * creation, invitation, draft or export keeps its own confirmation. An action is addressed by its exchange's USER turn.
 * Keeping a Shared World suggestion sends nothing: the invitation was sent by the existing invitation authority, and the
 * suggestion is only ever offered back to its own author, as their settings proposal, once they are the World's member.
 */
@Controller('qandeel-actions')
@UseGuards(SupabaseAuthGuard)
export class ReplyIntentsController {
  constructor(private readonly intents: ReplyIntentsService) {}

  @Get('prepared-worlds')
  preparedWorlds(@Req() request: AuthenticatedRequest) {
    return this.intents.preparedWorlds(request.authenticatedUser.accessToken);
  }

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

  @Post(':sourceTurnId/preferences/confirm')
  @HttpCode(200)
  confirmPreferences(@Req() request: AuthenticatedRequest, @Param('sourceTurnId') sourceTurnId: string) {
    return this.intents.confirmPreferences(request.authenticatedUser.accessToken, sourceTurnId);
  }

  @Post(':sourceTurnId/preferences/dismiss')
  @HttpCode(200)
  dismissPreferences(@Req() request: AuthenticatedRequest, @Param('sourceTurnId') sourceTurnId: string) {
    return this.intents.dismissPreferences(request.authenticatedUser.accessToken, sourceTurnId);
  }

  @Post(':sourceTurnId/prepared-world')
  @HttpCode(200)
  bindPreparedWorld(@Req() request: AuthenticatedRequest, @Param('sourceTurnId') sourceTurnId: string, @Body() body: unknown) {
    return this.intents.bindPreparedWorld(request.authenticatedUser.accessToken, sourceTurnId, body);
  }

  @Post(':sourceTurnId/prepared-world/settle')
  @HttpCode(200)
  settlePreparedWorld(@Req() request: AuthenticatedRequest, @Param('sourceTurnId') sourceTurnId: string, @Body() body: unknown) {
    return this.intents.settlePreparedWorld(request.authenticatedUser.accessToken, sourceTurnId, body);
  }
}
