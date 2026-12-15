import { Body, Controller, Get, Header, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ProviderDisclosureService } from './provider-disclosure.service';

const PRIVATE_NO_STORE = 'no-store, private';

/**
 * ISR-01 AI-01 (G2 Final Acceptance Directions, 2026-12-15; migration 0265) — the owner's provider-disclosure routes.
 * Guarded; no route takes a user id.
 *
 *   GET  /understanding/provider-disclosures            the person's state per service (REPLY, SHARED_WORLD, PUBLIC_WORLD)
 *                                                       and the CURRENT installed text exactly as the catalogue holds it
 *                                                       (null while none is installed: 0265 installs none), askNow
 *   POST /understanding/provider-disclosures/agree      {commandId, service, version} → AGREED | VERSION_NOT_CURRENT
 *   POST /understanding/provider-disclosures/decline    {commandId, service, version} → DECLINED | VERSION_NOT_CURRENT
 */
@Controller('understanding/provider-disclosures')
@UseGuards(SupabaseAuthGuard)
export class ProviderDisclosureController {
  constructor(private readonly disclosures: ProviderDisclosureService) {}

  @Get()
  @Header('Cache-Control', PRIVATE_NO_STORE)
  state(@Req() request: AuthenticatedRequest) {
    return this.disclosures.state(request.authenticatedUser.userId);
  }

  @Post('agree')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  agree(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.disclosures.decide(request.authenticatedUser.userId, 'AGREED', body);
  }

  @Post('decline')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  decline(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.disclosures.decide(request.authenticatedUser.userId, 'DECLINED', body);
  }
}
