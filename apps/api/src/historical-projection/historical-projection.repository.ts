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
import { HistoricalProjectionIntegrityError, HistoricalProjectionUnavailableError, type HistoricalKnowledge } from './historical-projection.types';
import type { CurrentPersonalWorld, DisclosedThreadRelation, TopicConversationsCursor, TopicConversationsPage } from '@andeel/runtime';

/** R3 WP2 (AM-02): a rectangle of the world, `[min x, min y, max x, max y]`, in canonical units as exact integer text. */
export type MapRegion = readonly [string, string, string, string];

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
   * R3 WP2 (AM-02; migration 0328): the live map of ONE Session at ONE position for the phone - every topic's place and name, and the knowledge of
   * the topics in `regions` (each whole), of this conversation itself, and of the Reading the person holds open. `regions` null: the index alone. A small
   * world is answered whole, and `detail` is then null: every topic's knowledge is here. `recent`: the topics spoken of last.
   */
  async liveMap(accessToken: string, sessionId: string, tc: number, regions: readonly MapRegion[] | null, readingId: string | null): Promise<{ readonly knowledge: HistoricalKnowledge; readonly detail: readonly string[] | null; readonly recent: readonly string[] }> {
    if (!Number.isSafeInteger(tc) || tc < 1) throw new HistoricalProjectionUnavailableError('SESSION_POSITION_NOT_ADDRESSABLE');
    let rows: unknown;
    try {
      rows = await this.dataApi.request<unknown>(accessToken, 'rpc/get_session_live_map_v1', {
        method: 'POST',
        body: JSON.stringify({ p_session_id: sessionId, p_tc: tc, p_regions: regions, p_reading_id: readingId }),
      });
    } catch (error) {
      throw classifyProjectionFailure(error) ?? error;
    }
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0] === null || typeof rows[0] !== 'object') throw new HistoricalProjectionUnavailableError('SESSION_NOT_VISIBLE');
    const { detail_thread_ids: detail, recent_thread_ids: recentIds, ...row } = rows[0] as Record<string, unknown>;
    const knowledge = mapHistoricalProjectionRow(row);
    if (knowledge.sessionId !== sessionId || knowledge.tc !== tc) throw new HistoricalProjectionUnavailableError('SESSION_NOT_VISIBLE');
    if (detail !== null && !(Array.isArray(detail) && detail.every((id) => typeof id === 'string'))) throw new HistoricalProjectionIntegrityError('HISTORICAL_PROJECTION_ROW_MALFORMED', 'detail_thread_ids');
    if (!(Array.isArray(recentIds) && recentIds.every((id) => typeof id === 'string'))) throw new HistoricalProjectionIntegrityError('HISTORICAL_PROJECTION_ROW_MALFORMED', 'recent_thread_ids');
    // Only a topic this very answer shows: a hidden, merged or retired one is no place to open at.
    const shown = new Set(knowledge.threads.map((thread) => thread.id));
    const recent = (recentIds as string[]).filter((id) => shown.has(id));
    if (detail === null) return { knowledge, detail, recent };
    const whole = new Set(detail as string[]);
    return { knowledge, detail: knowledge.threads.map((thread) => thread.id).filter((id) => whole.has(id)), recent };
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
