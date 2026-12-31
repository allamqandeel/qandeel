// T-03C - the authenticated historical disclosure read surface.
//
//   GET /conversation/sessions/:sessionId/historical-projection
//       ?tc=<SP>&depth=<WORLD|THREAD|SESSION|ANALYTICAL_OBJECT|SOURCE_PROVENANCE>
//       [&inspectFamily=&inspectId=&inspectVersion=&appearanceKind=&appearanceBindingId=]
//     -> HistoricalDisclosure (V = Disclose(K(TC), depth, inspection))
//
// Explicit authenticated HTTP read; no WebSocket, no SSE, no write, no
// Product action. The database projects K(TC) for the caller's own Session
// (Layer A); the server discloses exactly the rungs the requested depth earns
// (Layer B). K(TC) itself never leaves the server.
//
// Refusals are typed and fail closed, never `UNKNOWN_AT_TC`:
//   409 { code: HISTORICAL_COVERAGE_UNAVAILABLE }  a LEGACY UNCOVERED SESSION
//   409 { code: LIVE_HEAD_NOT_ESTABLISHED }        no addressable Session Position yet
//   409 { code: HISTORICAL_BASELINE_MISSING }      technical corruption
//   400 { code: SESSION_POSITION_NOT_ADDRESSABLE } TC outside [1, LH]
//   404                                            a Session this caller cannot see

import { BadRequestException, ConflictException, Controller, Get, Headers, NotFoundException, Param, Query, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import type { CurrentPersonalWorld, HistoricalDisclosure, HistoricalInspectionRequest, HistoricalProjectionUnavailableBody, HistoricalSemanticDepth, TopicConversationsCursor, TopicConversationsPage } from '@andeel/runtime';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { disclose, isHistoricalFamily, isHistoricalSemanticDepth, resolveInspection } from '../historical-projection/historical-disclosure';
import { heldParts, mapAnswerBytes, packMapAnswer } from '../historical-projection/map-parts';
import { HistoricalProjectionRepository, type MapRegion } from '../historical-projection/historical-projection.repository';
import { HistoricalProjectionUnavailableError } from '../historical-projection/historical-projection.types';

@Controller('conversation')
@UseGuards(SupabaseAuthGuard)
export class ConversationHistoricalProjectionController {
  constructor(private readonly projection: HistoricalProjectionRepository) {}

  @Get('sessions/:sessionId/historical-projection')
  async historicalProjection(
    @Req() request: AuthenticatedRequest,
    @Param('sessionId') sessionId: string,
    @Query('tc') tc?: string,
    @Query('depth') depth?: string,
    @Query('inspectFamily') inspectFamily?: string,
    @Query('inspectId') inspectId?: string,
    @Query('inspectVersion') inspectVersion?: string,
    @Query('appearanceKind') appearanceKind?: string,
    @Query('appearanceBindingId') appearanceBindingId?: string,
    @Headers('x-andeel-map') mapAnswers?: string,
    @Headers('x-andeel-held') held?: string,
    @Headers('accept-encoding') acceptEncoding?: string,
    @Headers('x-andeel-regions') regions?: string,
    @Res({ passthrough: true }) response?: ServerResponse,
  ): Promise<HistoricalDisclosure | StreamableFile> {
    const { accessToken } = request.authenticatedUser;
    const selected = parseSessionPosition(tc);
    const semanticDepth = parseDepth(depth);
    const inspection = parseInspection(inspectFamily, inspectId, inspectVersion, appearanceKind, appearanceBindingId);
    try {
      if (mapAnswers === '1' && response !== undefined) {
        return await this.liveMap(accessToken, sessionId, selected, semanticDepth, inspection, parseRegions(regions), heldParts(held), acceptEncoding, response);
      }
      const knowledge = await this.projection.project(accessToken, sessionId, selected);
      // MAP-RECOVERY-01 FIX-2 (0211): the disclosed topics' established relations, as known at the same position.
      const relations = await this.projection.relations(accessToken, { sessionId, tc: selected }, knowledge.threads.map((thread) => thread.id));
      return disclose(knowledge, semanticDepth, inspection, relations);
    } catch (error) {
      if (error instanceof HistoricalProjectionUnavailableError) throw toHttp(error);
      throw error;
    }
  }

  /**
   * COSMOS E-2 corrections, Slice C (PO D-5, Option U; migration 0199): the user-level CURRENT Personal World — the
   * Threads the caller has NOW, with Home, served name and origin. Beside the Session-bound read above; it carries no
   * TC, no Live Head, no lifecycle and no appearance (Session-anchored facts stay under the frozen temporal authority).
   */
  @Get('personal-world')
  async personalWorld(
    @Req() request: AuthenticatedRequest,
    @Headers('x-andeel-map') mapAnswers?: string,
    @Headers('x-andeel-held') held?: string,
    @Headers('accept-encoding') acceptEncoding?: string,
    @Res({ passthrough: true }) response?: ServerResponse,
  ): Promise<CurrentPersonalWorld | StreamableFile> {
    const { accessToken } = request.authenticatedUser;
    try {
      const world = await this.projection.currentPersonalWorld(accessToken);
      return mapAnswers === '1' && response !== undefined ? answer(packMapAnswer(world, heldParts(held)), acceptEncoding, response) : world;
    } catch (error) {
      if (error instanceof HistoricalProjectionUnavailableError) throw toHttp(error);
      throw error;
    }
  }

  /**
   * R3 WP2 (AM-02, AM-03): the same disclosure for a phone that says it reads map answers (`x-andeel-map: 1`); a phone that does not is answered as before.
   *  - It is answered ONCE with every rung (the depth law is monotonic, so the phone draws each depth from it): every topic's place and name, and the
   *    knowledge of the topics in `x-andeel-regions` and of this conversation; `detail` names the topics given whole (null: all of them).
   *  - A read about an inspection answers at its own depth. What the region does not hold is looked for in everything before it is called unknown.
   *  - Long lists are named by part, and only the parts not in `x-andeel-held` are sent.
   */
  private async liveMap(accessToken: string, sessionId: string, tc: number, depth: HistoricalSemanticDepth, inspection: HistoricalInspectionRequest | null,
    regions: readonly MapRegion[], held: ReadonlySet<string>, acceptEncoding: string | undefined, response: ServerResponse): Promise<StreamableFile> {
    const { knowledge, detail, recent } = await this.projection.liveMap(accessToken, sessionId, tc, regions,
      inspection !== null && inspection.family === 'READING' && UUID.test(inspection.id) ? inspection.id : null);
    const relations = await this.projection.relations(accessToken, { sessionId, tc }, knowledge.threads.map((thread) => thread.id));
    let disclosure = disclose(knowledge, inspection === null ? 'SOURCE_PROVENANCE' : depth, inspection, relations);
    const said = disclosure.inspection;
    if (inspection !== null && detail !== null && said !== null
      && (said.knowledge === 'UNKNOWN_AT_TC' ? inspection.family !== 'THREAD' : said.context === 'CONTEXT_UNAVAILABLE_AT_TC')) {
      disclosure = { ...disclosure, inspection: resolveInspection(await this.projection.project(accessToken, sessionId, tc), depth, inspection) };
    }
    return answer(packMapAnswer(disclosure, held, { detail, recent }), acceptEncoding, response);
  }

  /**
   * SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B (migration 0212): the caller's own conversations in which one of their own topics
   * grew, newest first, 50 per page; `afterLatestAt` + `afterSessionId` (the previous page's `next`, together or not at all)
   * continue it, with no cap. No analysis crosses here: a listed conversation opens through the Session-bound read above.
   */
  @Get('personal-world/threads/:threadId/conversations')
  async topicConversations(
    @Req() request: AuthenticatedRequest,
    @Param('threadId') threadId: string,
    @Query('afterLatestAt') afterLatestAt?: string,
    @Query('afterSessionId') afterSessionId?: string,
  ): Promise<TopicConversationsPage> {
    const { accessToken } = request.authenticatedUser;
    if (!UUID.test(threadId)) throw new BadRequestException('threadId must be a topic identity.');
    const after = parseTopicConversationsCursor(afterLatestAt, afterSessionId);
    try {
      return await this.projection.topicConversations(accessToken, threadId, after);
    } catch (error) {
      if (error instanceof HistoricalProjectionUnavailableError) throw toHttp(error);
      throw error;
    }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/u;

function parseTopicConversationsCursor(afterLatestAt?: string, afterSessionId?: string): TopicConversationsCursor | null {
  if (afterLatestAt === undefined && afterSessionId === undefined) return null;
  if (afterLatestAt === undefined || afterSessionId === undefined) throw new BadRequestException('afterLatestAt and afterSessionId come together.');
  if (!INSTANT.test(afterLatestAt) || Number.isNaN(Date.parse(afterLatestAt))) throw new BadRequestException('afterLatestAt must be the instant a page returned.');
  if (!UUID.test(afterSessionId)) throw new BadRequestException('afterSessionId must be a conversation identity.');
  return { afterLatestAt, afterSessionId };
}

/** Up to eight rectangles, `minX,minY,maxX,maxY` in canonical units, separated by `;`. None: this conversation's own knowledge only. */
function parseRegions(raw: string | undefined): readonly MapRegion[] {
  if (raw === undefined || raw.length === 0) return [];
  const regions = raw.split(';').map((region) => region.split(','));
  if (regions.length > 8 || regions.some((region) => region.length !== 4 || region.some((edge) => !/^-?[0-9]{1,18}$/u.test(edge)))) {
    throw new BadRequestException('x-andeel-regions must be up to eight rectangles of the world.');
  }
  return regions as unknown as readonly MapRegion[];
}

function answer(text: string, acceptEncoding: string | undefined, response: ServerResponse): StreamableFile {
  const { bytes, encoding } = mapAnswerBytes(text, acceptEncoding);
  if (encoding !== null) response.setHeader('Content-Encoding', encoding);
  response.setHeader('Vary', 'Accept-Encoding, x-andeel-map');
  return new StreamableFile(bytes, { type: 'application/json; charset=utf-8', length: bytes.length });
}

function toHttp(error: HistoricalProjectionUnavailableError): Error {
  const body: HistoricalProjectionUnavailableBody = { code: error.code };
  switch (error.code) {
    case 'SESSION_NOT_VISIBLE': return new NotFoundException('Conversation session was not found.');
    case 'SESSION_POSITION_NOT_ADDRESSABLE': return new BadRequestException(body);
    default: return new ConflictException(body);
  }
}

function parseSessionPosition(raw: string | undefined): number {
  if (raw === undefined || !/^[0-9]{1,16}$/u.test(raw)) throw new BadRequestException('tc must be an addressable Session Position (an integer >= 1).');
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new BadRequestException('tc must be an addressable Session Position (an integer >= 1).');
  return value;
}

function parseDepth(raw: string | undefined): HistoricalSemanticDepth {
  if (raw === undefined) return 'WORLD';
  if (!isHistoricalSemanticDepth(raw)) throw new BadRequestException('depth must be one of the five frozen semantic depths.');
  return raw;
}

function parseInspection(family?: string, id?: string, version?: string, appearanceKind?: string, appearanceBindingId?: string): HistoricalInspectionRequest | null {
  if (family === undefined && id === undefined && version === undefined && appearanceKind === undefined && appearanceBindingId === undefined) return null;
  if (!isHistoricalFamily(family)) throw new BadRequestException('inspectFamily must name one historical family.');
  if (typeof id !== 'string' || id.length === 0 || id.length > 128) throw new BadRequestException('inspectId must be a non-empty identity.');
  let parsedVersion: number | undefined;
  if (version !== undefined) {
    if (!/^[0-9]{1,16}$/u.test(version) || !Number.isSafeInteger(Number(version)) || Number(version) < 1) throw new BadRequestException('inspectVersion must be an integer >= 1.');
    parsedVersion = Number(version);
  }
  if ((appearanceKind === undefined) !== (appearanceBindingId === undefined)) throw new BadRequestException('appearanceKind and appearanceBindingId come together.');
  if (appearanceKind !== undefined) {
    if (appearanceKind !== 'THREAD_READING' && appearanceKind !== 'QUESTION_TURN') throw new BadRequestException('appearanceKind must be THREAD_READING or QUESTION_TURN.');
    if (typeof appearanceBindingId !== 'string' || appearanceBindingId.length === 0 || appearanceBindingId.length > 128) throw new BadRequestException('appearanceBindingId must be a non-empty identity.');
    return { family, id, ...(parsedVersion === undefined ? {} : { version: parsedVersion }), appearance: { kind: appearanceKind, bindingId: appearanceBindingId } };
  }
  return { family, id, ...(parsedVersion === undefined ? {} : { version: parsedVersion }) };
}
