// T-03C - the authenticated Layer-A read seam.
//
// ONE owner-scoped read and nothing else: `get_session_historical_projection_v2`
// (COSMOS E-2 Slice A, D-4: the ADDITIVE Controlled Personal Projection V2 — V1
// decides everything; V2 adds each Thread's name and origin)
// through the AUTHENTICATED Data API channel with the caller's own token. The
// database derives the owner from `auth.uid()`, decides coverage, validates TC
// against the authoritative Session Position and projects every family by its
// own availability anchor. This seam maps the row strictly and classifies the
// database's typed refusals; it never invents a projection, never falls back
// to current rows and never writes.

import { DataApiError, readDataApiUpstreamIdentity, type SupabaseDataApiService } from '../conversation/supabase-data-api.service';
import { mapCurrentPersonalWorldRow, mapHistoricalProjectionRow, mapThreadRelationsRow, mapTopicConversationsRows } from './historical-projection-mapper';
import { HistoricalProjectionUnavailableError, type HistoricalKnowledge } from './historical-projection.types';
import type { CurrentPersonalWorld, DisclosedThreadRelation, TopicConversationsCursor, TopicConversationsPage } from '@qandeel/runtime';

/** SEMANTIC-ZOOM-RICHNESS-01 E-B: the approved page size (the PO's directive, 2026-12-03). A page size, never a cap. */
export const TOPIC_CONVERSATIONS_PAGE_SIZE = 50;

const TYPED_REFUSALS = ['HISTORICAL_COVERAGE_UNAVAILABLE', 'LIVE_HEAD_NOT_ESTABLISHED', 'HISTORICAL_BASELINE_MISSING', 'SESSION_POSITION_NOT_ADDRESSABLE'] as const;

/**
 * Classifies a Data API failure into the projection's typed refusals. The
 * database raises exactly these tokens; `FORBIDDEN` (a Session the caller does
 * not own, or no caller) is reported as not visible so that existence is
 * never disclosed. Anything else is not a projection refusal and is rethrown.
 */
export function classifyProjectionFailure(error: unknown): HistoricalProjectionUnavailableError | null {
  if (!(error instanceof DataApiError)) return null;
  const { databaseCode, databaseMessage } = readDataApiUpstreamIdentity(error);
  const message = databaseMessage ?? '';
  for (const refusal of TYPED_REFUSALS) {
    if (message.includes(refusal)) return new HistoricalProjectionUnavailableError(refusal);
  }
  if (message.includes('FORBIDDEN') || databaseCode === '42501' || error.status === 403 || error.status === 401) {
    return new HistoricalProjectionUnavailableError('SESSION_NOT_VISIBLE');
  }
  return null;
}

export class HistoricalProjectionRepository {
  constructor(private readonly dataApi: SupabaseDataApiService) {}

  /** `K(TC)` for ONE covered Session at ONE addressable Session Position, as the caller's own owner-scoped read. */
  async project(accessToken: string, sessionId: string, tc: number): Promise<HistoricalKnowledge> {
    if (!Number.isSafeInteger(tc) || tc < 1) throw new HistoricalProjectionUnavailableError('SESSION_POSITION_NOT_ADDRESSABLE');
    let rows: unknown;
    try {
      rows = await this.dataApi.request<unknown>(accessToken, 'rpc/get_session_historical_projection_v2', {
        method: 'POST',
        body: JSON.stringify({ p_session_id: sessionId, p_tc: tc }),
      });
    } catch (error) {
      throw classifyProjectionFailure(error) ?? error;
    }
    if (!Array.isArray(rows) || rows.length !== 1) throw new HistoricalProjectionUnavailableError('SESSION_NOT_VISIBLE');
    const knowledge = mapHistoricalProjectionRow(rows[0]);
    if (knowledge.sessionId !== sessionId || knowledge.tc !== tc) throw new HistoricalProjectionUnavailableError('SESSION_NOT_VISIBLE');
    return knowledge;
  }

  /**
   * COSMOS E-2 corrections, Slice C (PO D-5, Option U; migration 0199): the ONE world the caller has NOW — their own
   * Threads with Home, served name and origin — as the caller's own owner-scoped read, beside the Session-bound
   * projection above and never instead of it. A refusal of the caller's identity is reported as NOT VISIBLE like every
   * owner-scoped read here; any other transport failure is rethrown untouched.
   */
  async currentPersonalWorld(accessToken: string): Promise<CurrentPersonalWorld> {
    let rows: unknown;
    try {
      rows = await this.dataApi.request<unknown>(accessToken, 'rpc/get_user_current_personal_world_v1', { method: 'POST', body: '{}' });
    } catch (error) {
      throw classifyProjectionFailure(error) ?? error;
    }
    if (!Array.isArray(rows) || rows.length !== 1) throw new HistoricalProjectionUnavailableError('SESSION_NOT_VISIBLE');
    const world = mapCurrentPersonalWorldRow(rows[0]);
    return { ...world, relations: await this.relations(accessToken, null, world.threads.map((thread) => thread.id)) };
  }

  /**
   * MAP-RECOVERY-01 FIX-2 (migration 0211): the caller's established topic relations among `threadIds` - the topics the
   * read beside it disclosed - now (`at` null) or as known at one Session Position, as the caller's own owner-scoped read
   * (the database decides which topics that position discloses; a pair naming any other is refused as corruption).
   */
  async relations(accessToken: string, at: { readonly sessionId: string; readonly tc: number } | null, threadIds: readonly string[]): Promise<DisclosedThreadRelation[]> {
    let rows: unknown;
    try {
      rows = await this.dataApi.request<unknown>(accessToken, 'rpc/get_my_thread_relations_v1', {
        method: 'POST',
        body: JSON.stringify({ p_session_id: at?.sessionId ?? null, p_tc: at?.tc ?? null }),
      });
    } catch (error) {
      throw classifyProjectionFailure(error) ?? error;
    }
    if (!Array.isArray(rows) || rows.length !== 1) throw new HistoricalProjectionUnavailableError('SESSION_NOT_VISIBLE');
    return mapThreadRelationsRow(rows[0], threadIds);
  }

  /**
   * SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B (migration 0212): one page of the caller's own conversations in which one of their
   * own topics grew, newest first, continued after `after` (the previous page's `next`). Owner scope is auth.uid() inside
   * the definer: another person's topic answers an empty page, exactly like a topic with no conversations.
   */
  async topicConversations(accessToken: string, threadId: string, after: TopicConversationsCursor | null): Promise<TopicConversationsPage> {
    let rows: unknown;
    try {
      rows = await this.dataApi.request<unknown>(accessToken, 'rpc/get_my_thread_conversations_v1', {
        method: 'POST',
        body: JSON.stringify({ p_thread_id: threadId, p_after_latest_at: after?.afterLatestAt ?? null, p_after_session_id: after?.afterSessionId ?? null,
          p_limit: TOPIC_CONVERSATIONS_PAGE_SIZE }),
      });
    } catch (error) {
      throw classifyProjectionFailure(error) ?? error;
    }
    return mapTopicConversationsRows(rows, TOPIC_CONVERSATIONS_PAGE_SIZE);
  }
}
