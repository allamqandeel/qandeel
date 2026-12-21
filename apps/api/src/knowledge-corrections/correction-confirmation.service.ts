import { Injectable } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { confirmCorrectionGuidance, type ConfirmableCorrectionKind } from '../reply-intents/confirm-correction';
import { knowledgeCorrectionsEnabled } from './knowledge-corrections.flag';
import { separationAsks } from './natural-correction.router';

const KINDS: readonly ConfirmableCorrectionKind[] = ['SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'SEPARATE'];

interface PendingRow { pending_id: string; correction_kind: string; thread_ids: string[] | null; asked: boolean; subject_cu_ids?: string[] | null; proposed_name?: string | null }

/**
 * ISR-01 Stage 3 (contract §2.6 item 4) - the reply's side of a pending correction: the guidance of reply intent
 * CONFIRM_CORRECTION for the one open, not yet asked correction of this conversation, and the mark that it was asked
 * (the person's answer then comes from a LATER turn). Behind the same server flag as the corrections (off: no read, and
 * the reply's guidance is byte for byte what it was). FAIL-SOFT: an unreadable answer asks nothing; it never fails a turn.
 */
@Injectable()
export class CorrectionConfirmationService {
  /** The environment the flag is read from (a test replaces it). */
  environment: NodeJS.ProcessEnv = process.env;

  constructor(private readonly serverApi: SupabaseServiceRoleApiService) {}

  async prepare(userId: string, sessionId: string): Promise<{ pendingId: string; guidance: string } | null> {
    if (!knowledgeCorrectionsEnabled(this.environment)) return null;
    try {
      const rows = await this.serverApi.rpc<PendingRow[]>('server_read_pending_correction_v1', { p_user_id: userId, p_session_id: sessionId });
      const row = Array.isArray(rows) ? rows[0] : undefined;
      if (row === undefined || row.asked || !KINDS.includes(row.correction_kind as ConfirmableCorrectionKind)) return null;
      const threadIds = Array.isArray(row.thread_ids) ? row.thread_ids : [];
      const names = new Map<string, string | null>();
      if (threadIds.length > 0) {
        const current = await this.serverApi.rpc<{ thread_id: string; name_text: string | null }[]>('server_read_understanding_current_v1', { p_user_id: userId, p_thread_ids: threadIds });
        for (const topic of Array.isArray(current) ? current : []) names.set(topic.thread_id, topic.name_text ?? null);
      }
      return {
        pendingId: row.pending_id,
        guidance: confirmCorrectionGuidance({ kind: row.correction_kind as ConfirmableCorrectionKind, topicNames: threadIds.map((id) => names.get(id) ?? null),
          // Amendment 4 (natural separation): the held name and whether its units are clear choose the question.
          ...(row.correction_kind === 'SEPARATE' ? { separation: {
            newName: typeof row.proposed_name === 'string' && row.proposed_name.length > 0 ? row.proposed_name : null,
            unitsClear: !separationAsks(row).includes('UNITS') } } : {}) }),
      };
    } catch {
      return null;
    }
  }

  /** The reply to `turnId` carries the question: only a unit of a later turn answers it. */
  async markAsked(userId: string, pendingId: string, turnId: string): Promise<void> {
    try {
      await this.serverApi.rpc('server_mark_pending_correction_asked_v1', { p_user_id: userId, p_pending_id: pendingId, p_turn_id: turnId });
    } catch {
      // Not asked as far as the database knows: the next reply may ask it; nothing else depends on it.
    }
  }
}
