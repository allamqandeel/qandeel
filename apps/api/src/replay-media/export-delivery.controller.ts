import { Body, Controller, Delete, Get, Header, HttpCode, Inject, Param, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { ExportDeliveryService } from './export-delivery.service';
import { TRANSIENT_STREAM_TIMING } from './replay-tokens';
import { streamTransient, type TransientStreamTiming } from './transient-stream';

const PRIVATE_NO_STORE = 'no-store, private';

/** An AbortSignal that fires when the client goes away before the answer is complete. */
function clientGone(response: ServerResponse): AbortSignal {
  const controller = new AbortController();
  response.once('close', () => {
    if (!response.writableFinished) controller.abort();
  });
  return controller.signal;
}

/**
 * S8B-07 CP2-B (contract v0.2 FINAL §4 – §7, annex; 0207) — the finished video's delivery routes, on the Replay Media
 * Service only (never the API). Each route is the verified bearer's own; no route takes a user, a key or a URL, and no
 * answer carries one. Every answer is `Cache-Control: no-store, private`; the published video is served to an admitted
 * viewer only through the per-request check, never through a signed URL. Fail-closed in production: the gate is closed
 * and no PUBLISH package can be committed (QAN-BL-PRIV-06, QAN-BL-REPLAY-PUB-01).
 */
@Controller()
@UseGuards(SupabaseAuthGuard)
export class ExportDeliveryController {
  constructor(
    private readonly delivery: ExportDeliveryService,
    @Inject(TRANSIENT_STREAM_TIMING) private readonly timing: TransientStreamTiming,
  ) {}

  @Get('voice/transient/export-sets/:setId/destinations')
  @Header('Cache-Control', PRIVATE_NO_STORE)
  destinations(@Req() request: AuthenticatedRequest, @Param('setId') setId: string) {
    return this.delivery.destinations(request.authenticatedUser.userId, setId);
  }

  @Post('voice/transient/export-sets/:setId/checks/:packageId')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  check(@Req() request: AuthenticatedRequest, @Param('setId') setId: string, @Param('packageId') packageId: string) {
    return this.delivery.check(request.authenticatedUser.userId, setId, packageId);
  }

  @Post('voice/transient/deliveries/:commandId')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  recordDelivery(@Req() request: AuthenticatedRequest, @Param('commandId') commandId: string, @Body() body: unknown) {
    return this.delivery.recordDelivery(request.authenticatedUser.userId, commandId, body);
  }

  @Post('voice/transient/public-uploads/:commandId')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  beginUpload(@Req() request: AuthenticatedRequest, @Param('commandId') commandId: string, @Body() body: unknown) {
    return this.delivery.beginUpload(request.authenticatedUser.userId, commandId, body);
  }

  @Put('voice/transient/public-uploads/:uploadId/content')
  @HttpCode(200)
  async receiveUpload(@Req() request: AuthenticatedRequest & IncomingMessage, @Res({ passthrough: true }) response: ServerResponse,
    @Param('uploadId') uploadId: string) {
    response.setHeader('Cache-Control', PRIVATE_NO_STORE);
    return this.delivery.receiveUpload(request.authenticatedUser.userId, uploadId, request, clientGone(response));
  }

  @Get('voice/transient/public-uploads/:uploadId')
  @Header('Cache-Control', PRIVATE_NO_STORE)
  uploadStatus(@Req() request: AuthenticatedRequest, @Param('uploadId') uploadId: string) {
    return this.delivery.status(request.authenticatedUser.userId, uploadId);
  }

  @Post('voice/transient/public-uploads/:uploadId/commit')
  @HttpCode(200)
  @Header('Cache-Control', PRIVATE_NO_STORE)
  commit(@Req() request: AuthenticatedRequest, @Param('uploadId') uploadId: string) {
    return this.delivery.commit(request.authenticatedUser.userId, uploadId);
  }

  @Delete('voice/transient/public-uploads/:uploadId')
  @Header('Cache-Control', PRIVATE_NO_STORE)
  cancel(@Req() request: AuthenticatedRequest, @Param('uploadId') uploadId: string) {
    return this.delivery.cancel(request.authenticatedUser.userId, uploadId);
  }

  @Delete('voice/transient/public-videos/:packageId')
  @Header('Cache-Control', PRIVATE_NO_STORE)
  withdraw(@Req() request: AuthenticatedRequest, @Param('packageId') packageId: string) {
    return this.delivery.withdraw(request.authenticatedUser.userId, packageId);
  }

  @Get('public/replay-videos/:reference')
  async publicVideo(@Req() request: AuthenticatedRequest & IncomingMessage, @Res() response: ServerResponse,
    @Param('reference') reference: string): Promise<void> {
    response.setHeader('Cache-Control', PRIVATE_NO_STORE);
    const viewer = request.authenticatedUser.userId;
    const opened = await this.delivery.openPublic(viewer, reference, request.headers.range, clientGone(response));
    const report = await streamTransient(response, opened, this.timing,
      () => this.delivery.recheckPublic(viewer, reference, this.timing.recheckTimeoutMs));
    this.delivery.recordStream(report.outcome.toLowerCase());
  }
}
