import { Body, Controller, Get, Header, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { CognitiveConsentService } from './cognitive-consent.service';

const PRIVATE_NO_STORE = 'no-store, private';

/**
 * INTEL-SEMANTIC-REVIEW-01 (WP1.0) — the owner's cognitive-analysis consent routes. Guarded; no route takes a user id.
 *
 *   GET  /understanding/consent                           this person's state (no text until the Copy Gate installs one)
 *   POST /understanding/consent/grant    {commandId, version}  → GRANTED | VERSION_NOT_CURRENT
 *   POST /understanding/consent/pause    {commandId}           → PAUSED | NOT_GRANTED   (formation stops at once)
 *   POST /understanding/consent/resume   {commandId}           → RESUMED | NOT_PAUSED
 *   POST /understanding/consent/withdraw {commandId}           → WITHDRAWN | NOT_GRANTED (use stops at once; erasure in 30 days)
 */
@Controller('understanding/consent')
@UseGuards(SupabaseAuthGuard)
export class CognitiveConsentController {
  constructor(private readonly consent: CognitiveConsentService) {}

  @Get()
  @Header('Cache-Control', PRIVATE_NO_STORE)
  state(@Req() request: AuthenticatedRequest) {
    return this.consent.state(request.authenticatedUser.userId);
  }

  @Post('grant')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  grant(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.consent.grant(request.authenticatedUser.userId, body);
  }

  @Post('pause')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  pause(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.consent.act(request.authenticatedUser.userId, 'pause', body);
  }

  @Post('resume')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  resume(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.consent.act(request.authenticatedUser.userId, 'resume', body);
  }

  @Post('withdraw')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  withdraw(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.consent.act(request.authenticatedUser.userId, 'withdraw', body);
  }
}
