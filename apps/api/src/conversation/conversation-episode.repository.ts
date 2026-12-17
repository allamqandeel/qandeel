import { Injectable, Logger } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from './supabase-service-role-api.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * ISR-01 WP1.2 (migration 0240): one conversation episode - a DERIVED record (contract CA-12, PO-14): ids, counts and
 * instants only, never a word of the conversation.
 *
 * The rule EPISODE_V1 (cognition_private.derive_episodes_v1, a pure function of the conversation's evidence and the
 * silence): a call is one episode; the other turns (written messages, Voice Notes, replies) form runs, a new run beginning
 * after a call or after a gap of at least the silence (a reply never opens one). The silence is ONE database setting,
 * cognition_private.episode_policy (5 minutes since 0245, the Product Owner's DEC-02; 0240 began at a conservative 30),
 * tuned by the operator act cognition_private.operator_set_episode_silence_v1; every episode records the silence it was
 * derived with. The end of an episode is never the end of a topic (DEC-02; verify-migration-0245 T1 / S1).
 *
 * THE END OF AN EPISODE IS NEVER A CONDITION FOR FORMING OR SHOWING KNOWLEDGE: an open episode (isOpen) is answered like
 * a closed one, and nothing in the present architecture reads episodes. They bound the episode consolidation, the digest
 * and "last time" (WP2.2).
 */
export interface ConversationEpisode {
  readonly episodeId: string;
  readonly sessionId: string;
  readonly kind: 'CALL' | 'MESSAGE_RUN';
  readonly callId: string | null;
  readonly ordinal: number;
  readonly firstTurnId: string | null;
  readonly lastTurnId: string | null;
  readonly turnCount: number;
  readonly userTurnCount: number;
  readonly writtenCount: number;
  readonly voiceNoteCount: number;
  readonly startedAt: string;
  readonly lastActivityAt: string;
  /** The instant the episode ends absent further evidence; null while a call is in progress. */
  readonly boundaryAt: string | null;
  readonly boundaryKind: 'SILENCE' | 'CALL_STARTED' | 'CALL_ENDED' | null;
  readonly isOpen: boolean;
  readonly silenceMs: number;
  readonly ruleVersion: 'EPISODE_V1';
  /** The CONSOLIDATION mode the database answered under: SHADOW or ACTIVE (it answers nothing otherwise). */
  readonly consolidationMode: 'SHADOW' | 'ACTIVE';
}

export type EpisodeDerivationOutcome = 'DERIVED' | 'NOT_FOUND' | 'DISCARDED_SUPPRESSED';

export interface EpisodeDerivation {
  readonly outcome: EpisodeDerivationOutcome;
  readonly kept: number;
  readonly inserted: number;
  readonly removed: number;
  readonly silenceMs: number | null;
}

interface EpisodeRow {
  episode_id: string; session_id: string; episode_kind: string; call_id: string | null; ordinal: number; first_turn_id: string | null;
  last_turn_id: string | null; turn_count: number; user_turn_count: number; written_count: number; voice_note_count: number;
  started_at: string; last_activity_at: string; boundary_at: string | null; boundary_kind: string | null; is_open: boolean;
  silence_ms: number; rule_version: string; consolidation_mode: string;
}

interface DerivationRow { outcome: string; kept: number; inserted: number; removed: number; silence_ms: number | null }

const OUTCOMES: readonly string[] = ['DERIVED', 'NOT_FOUND', 'DISCARDED_SUPPRESSED'];

/**
 * ISR-01 WP1.2 — the episode repository. Two server functions, both service_role, both called only from background work
 * (never in front of a reply, never on the live call's path):
 *   - derive: server_derive_conversation_episodes_v1 materialises the rule for one conversation, a past one included
 *     (contract §9.2: "past episodes derived deterministically"); evidence bookkeeping, independent of mode and consent,
 *     except that a deleted conversation records nothing (annex §4).
 *   - read: server_read_conversation_episodes_v1 derives and answers ONLY when the person's CONSOLIDATION responsibility
 *     is SHADOW or ACTIVE, only while their knowledge is usable, never for a deleted conversation. Under LEGACY (the
 *     default) and HELD it answers and derives nothing, so today's behaviour is unchanged.
 * FAIL-CLOSED: nothing when the database cannot answer. No log line carries an id or any content.
 */
@Injectable()
export class ConversationEpisodeRepository {
  private readonly logger = new Logger('ConversationEpisodes');

  constructor(private readonly serverApi: SupabaseServiceRoleApiService) {}

  async read(userId: string, sessionId: string): Promise<ConversationEpisode[]> {
    if (!UUID.test(userId) || !UUID.test(sessionId)) return [];
    try {
      const rows = await this.serverApi.rpc<EpisodeRow[]>('server_read_conversation_episodes_v1', { p_user_id: userId, p_session_id: sessionId });
      return (Array.isArray(rows) ? rows : [])
        .filter((r) => r.session_id === sessionId && (r.consolidation_mode === 'SHADOW' || r.consolidation_mode === 'ACTIVE')
          && (r.episode_kind === 'CALL' || r.episode_kind === 'MESSAGE_RUN') && r.rule_version === 'EPISODE_V1')
        .map((r) => ({
          episodeId: r.episode_id, sessionId: r.session_id, kind: r.episode_kind as ConversationEpisode['kind'], callId: r.call_id,
          ordinal: Number(r.ordinal), firstTurnId: r.first_turn_id, lastTurnId: r.last_turn_id, turnCount: Number(r.turn_count),
          userTurnCount: Number(r.user_turn_count), writtenCount: Number(r.written_count), voiceNoteCount: Number(r.voice_note_count),
          startedAt: r.started_at, lastActivityAt: r.last_activity_at, boundaryAt: r.boundary_at,
          boundaryKind: r.boundary_kind as ConversationEpisode['boundaryKind'], isOpen: r.is_open === true, silenceMs: Number(r.silence_ms),
          ruleVersion: 'EPISODE_V1' as const, consolidationMode: r.consolidation_mode as ConversationEpisode['consolidationMode'],
        }))
        .sort((x, y) => x.ordinal - y.ordinal);
    } catch {
      this.logger.warn('conversation episodes unavailable: nothing is supplied');
      return [];
    }
  }

  async derive(userId: string, sessionId: string): Promise<EpisodeDerivation | null> {
    if (!UUID.test(userId) || !UUID.test(sessionId)) return null;
    try {
      const rows = await this.serverApi.rpc<DerivationRow[]>('server_derive_conversation_episodes_v1', { p_user_id: userId, p_session_id: sessionId });
      const row = Array.isArray(rows) ? rows[0] : undefined;
      if (!row || !OUTCOMES.includes(row.outcome)) return null;
      return {
        outcome: row.outcome as EpisodeDerivationOutcome, kept: Number(row.kept), inserted: Number(row.inserted), removed: Number(row.removed),
        silenceMs: row.silence_ms === null ? null : Number(row.silence_ms),
      };
    } catch {
      this.logger.warn('conversation episode derivation unavailable: nothing is derived');
      return null;
    }
  }
}
