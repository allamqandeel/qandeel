import { Body, Controller, Get, Header, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { CognitiveConsentService } from './cognitive-consent.service';

const PRIVATE_NO_STORE = 'no-store, private';

/**
 * INTEL-SEMANTIC-REVIEW-01 (WP1.0) — the owner's cognitive-analysis consent routes. Guarded; no route takes a user id.
 *
 *   GET  /understanding/consent                           this person's state, the CURRENT installed text exactly as the
 *                                                         catalogue holds it (null while none is installed), askNow
 *   POST /understanding/consent/defer    {version}             → DEFERRED | VERSION_NOT_CURRENT | NOT_ASKED   ("Not now", 0250)
 *   POST /understanding/consent/erase    {commandId}           → ERASED | ERASING | BLOCKED | NOT_GRANTED
 *                                                         ("delete everything QANDEEL understood about me", now; 0250)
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

  @Post('defer')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  defer(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.consent.defer(request.authenticatedUser.userId, body);
  }

  @Post('erase')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  erase(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.consent.eraseNow(request.authenticatedUser.userId, body);
  }
}
