import { Injectable, Optional } from '@nestjs/common';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { forgettingAsked } from '../unified/forgetting-asked';
import { MemoryDataApiService } from './memory-data-api.service';
import { MEMORY_SUBJECT_EMBED, withMemorySubject } from './memory-subject';
import type { ForgettingState } from './memory-control.copy';
import type { MemoryRecord } from './memory.types';
import type { PendingCorrectionSubjectClarification, PendingMemoryClarification, PendingSubjectClarification } from './memory-control.types';

// MEM-AR-01C: every candidate carries its subject (SELF / OTHER / UNATTRIBUTED), resolved from the embedded attribution.
const MEMORY_FIELDS = `id,user_id,scope,type,content,source,confidence,importance,status,version,created_at,updated_at,expires_at,supersedes_memory_id,${MEMORY_SUBJECT_EMBED}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** The bounded owner-scoped candidate set a conversational Memory command may name. */
export const MEMORY_CONTROL_CANDIDATE_LIMIT = 64;

// W3-MEGA-M (E2E-D-13): reads only, all with the CALLER's token under row-level security AND an explicit owner filter.
// Writes never happen here: the one atomic server command (migration 0152, v2) is called by the Conversation
// repository, because it also finalizes the turn.
@Injectable()
export class MemoryControlRepository {
  constructor(
    private readonly dataApi: MemoryDataApiService,
    @Optional() private readonly cognition?: CognitionGateService,
    @Optional() private readonly serviceApi?: SupabaseServiceRoleApiService,
  ) {}

  /** ISR-01 Stage 5 (0293): opens the pending question after a reply that asked for a confirmation. No Memory changes. */
  openConfirmation(input: {
    readonly userId: string; readonly sourceTurnId: string; readonly kind: 'FORGET' | 'CORRECT'; readonly said: string;
    readonly candidateMemoryIds: readonly string[]; readonly wording?: string; readonly readingId?: string;
  }): Promise<string> {
    if (!this.serviceApi) throw new Error('MEMORY_CONFIRMATION_UNAVAILABLE');
    return this.serviceApi.rpc<string>('server_open_memory_confirmation_v1', {
      p_user_id: input.userId, p_source_turn_id: input.sourceTurnId, p_kind: input.kind, p_said: input.said,
      p_candidate_memory_ids: [...input.candidateMemoryIds], p_wording: input.wording ?? null,
    }).then(async (outcome) => {
      if (input.kind === 'FORGET' && outcome === 'OPENED') {
        // 0310: failing it, the question stands as one that points at nothing, and the finding reads the understanding too.
        if (input.readingId !== undefined) await this.serviceApi!.rpc<boolean>('server_point_forgetting_v1', { p_user_id: input.userId, p_source_turn_id: input.sourceTurnId, p_reading_id: input.readingId }).catch(() => false);
        forgettingAsked.asked(input.userId);
      }
      return outcome;
    });
  }

  /** ISR-01 Stage 5 (0297): whether this person's knowledge is learned by the unified path (so what they just said may not be a Memory yet). */
  async unified(userId: string): Promise<boolean> {
    return this.serviceApi ? (await this.serviceApi.rpc<unknown>('server_unified_v1', { p_user_id: userId })) === true : false;
  }

  /** 0310: how the forgetting a question asked about stands. What cannot be read is not done. */
  async forgettingState(userId: string, commandId: string): Promise<ForgettingState> {
    const state = this.serviceApi ? await this.serviceApi.rpc<unknown>('server_forgetting_state_v1', { p_user_id: userId, p_command_id: commandId }).catch(() => null) : null;
    return state === 'FOUND' || state === 'NOT_FOUND' ? state : 'UNFINISHED';
  }

  /** How the correction awaiting this answer should read, when a reply opened the question (0293). */
  async findCorrectionWording(userId: string, commandId: string): Promise<string | null> {
    if (!this.serviceApi) return null;
    const wording = await this.serviceApi.rpc<unknown>('server_memory_correction_wording_v1', { p_user_id: userId, p_command_id: commandId });
    return typeof wording === 'string' && wording.trim() !== '' ? wording : null;
  }

  /** ISR-01 WP1.0 (0236): the owner's own view - a deleted (suppressed) Memory is never listed or acted on; consent does not hide it. */
  private async unsuppressed(userId: string, rows: MemoryRecord[]): Promise<MemoryRecord[]> {
    if (!this.cognition || rows.length === 0) return rows;
    const shown = new Set(await this.cognition.unsuppressed(userId, 'MEMORY', rows.map((row) => row.id)));
    return rows.filter((row) => shown.has(row.id));
  }

  /** ACTIVE and DISABLED rows (the only ones a command may act on), newest change first. Expiry is applied by the caller. */
  async listControllable(accessToken: string, userId: string, limit = MEMORY_CONTROL_CANDIDATE_LIMIT): Promise<MemoryRecord[]> {
    const query = new URLSearchParams({
      select: MEMORY_FIELDS, user_id: `eq.${userId}`, status: 'in.(ACTIVE,DISABLED)',
      order: 'updated_at.desc,id.desc', limit: String(limit),
    });
    return this.unsuppressed(userId, (await this.dataApi.request<MemoryRecord[]>(accessToken, `memories?${query}`)).map(withMemorySubject));
  }

  async findOwned(accessToken: string, userId: string, ids: readonly string[]): Promise<MemoryRecord[]> {
    if (ids.length === 0) return [];
    if (!ids.every((id) => UUID.test(id))) throw new Error('MEMORY_CONTROL_INVALID_IDENTITY');
    const query = new URLSearchParams({ select: MEMORY_FIELDS, user_id: `eq.${userId}`, id: `in.(${ids.join(',')})` });
    return this.unsuppressed(userId, (await this.dataApi.request<MemoryRecord[]>(accessToken, `memories?${query}`)).map(withMemorySubject));
  }

  /**
   * CTKL-01 0229 (PO-D3): the caller's own compound coverage of these Memories (0228), identifiers only - for each one that
   * is a covered compound, the atomic facts that cover it. An owner read under the caller's token (auth.uid()).
   */
  async findCompoundCoverage(accessToken: string, ids: readonly string[]): Promise<Map<string, string[]>> {
    if (ids.length === 0) return new Map();
    if (ids.length > 8 || !ids.every((id) => UUID.test(id))) throw new Error('MEMORY_CONTROL_INVALID_IDENTITY');
    const rows = await this.dataApi.request<Array<{ compound_memory_id: unknown; covering_memory_ids: unknown }>>(
      accessToken, 'rpc/get_my_memory_compound_coverage_v1', { method: 'POST', body: JSON.stringify({ p_memory_ids: ids }) });
    if (!Array.isArray(rows)) throw new Error('MEMORY_CONTROL_COVERAGE_INTEGRITY');
    const coverage = new Map<string, string[]>();
    for (const row of rows) {
      if (typeof row?.compound_memory_id !== 'string' || !ids.includes(row.compound_memory_id) || !Array.isArray(row.covering_memory_ids)
        || row.covering_memory_ids.length < 2 || !row.covering_memory_ids.every((id) => typeof id === 'string' && UUID.test(id))) {
        throw new Error('MEMORY_CONTROL_COVERAGE_INTEGRITY');
      }
      coverage.set(row.compound_memory_id, row.covering_memory_ids as string[]);
    }
    return coverage;
  }

  /** The clarification the IMMEDIATELY preceding user turn of this Session received and nobody has answered. */
  async findPendingClarification(accessToken: string, sessionId: string, sourceTurnId: string): Promise<PendingMemoryClarification | undefined> {
    const rows = await this.dataApi.request<Array<{
      command_id: unknown; kind: unknown; candidate_memory_ids: unknown; clarified_turn_content: unknown;
    }>>(accessToken, 'rpc/pending_memory_clarification_v1', {
      method: 'POST', body: JSON.stringify({ p_session_id: sessionId, p_source_turn_id: sourceTurnId }),
    });
    if (!Array.isArray(rows) || rows.length === 0) return undefined;
    const [row] = rows;
    if (rows.length !== 1 || typeof row.command_id !== 'string' || !UUID.test(row.command_id)
      || (row.kind !== 'CORRECT' && row.kind !== 'FORGET' && row.kind !== 'DISABLE')
      || !Array.isArray(row.candidate_memory_ids) || row.candidate_memory_ids.length < (row.kind === 'FORGET' ? 0 : 1) || row.candidate_memory_ids.length > 3
      || !row.candidate_memory_ids.every((id) => typeof id === 'string' && UUID.test(id))
      || typeof row.clarified_turn_content !== 'string') {
      throw new Error('MEMORY_CONTROL_PENDING_CLARIFICATION_INTEGRITY');
    }
    return {
      commandId: row.command_id, kind: row.kind,
      candidateMemoryIds: row.candidate_memory_ids as string[], clarifiedTurnContent: row.clarified_turn_content,
    };
  }

  /**
   * MEM-AR-01C: the subject question («أهذه المعلومة عنك أنت، أم عن شخص آخر؟») the IMMEDIATELY preceding user turn of
   * this Session received and nobody has answered, with that question turn's words (migration 0152).
   */
  async findPendingSubjectClarification(accessToken: string, sessionId: string, sourceTurnId: string): Promise<PendingSubjectClarification | undefined> {
    const rows = await this.dataApi.request<Array<{ command_id: unknown; clarified_turn_content: unknown }>>(
      accessToken, 'rpc/pending_memory_subject_clarification_v1', {
        method: 'POST', body: JSON.stringify({ p_session_id: sessionId, p_source_turn_id: sourceTurnId }),
      });
    if (!Array.isArray(rows) || rows.length === 0) return undefined;
    const [row] = rows;
    if (rows.length !== 1 || typeof row.command_id !== 'string' || !UUID.test(row.command_id) || typeof row.clarified_turn_content !== 'string') {
      throw new Error('MEMORY_CONTROL_PENDING_SUBJECT_CLARIFICATION_INTEGRITY');
    }
    return { commandId: row.command_id, clarifiedTurnContent: row.clarified_turn_content };
  }

  /**
   * L-11: the subject question a CORRECTION asked the IMMEDIATELY preceding user turn of this Session and nobody has
   * answered - its own read, never the REMEMBER one - with the fact it names and the correction request's words.
   */
  async findPendingCorrectionSubjectClarification(
    accessToken: string, sessionId: string, sourceTurnId: string,
  ): Promise<PendingCorrectionSubjectClarification | undefined> {
    const rows = await this.dataApi.request<Array<{ command_id: unknown; target_memory_id: unknown; clarified_turn_content: unknown }>>(
      accessToken, 'rpc/pending_memory_correction_subject_clarification_v1', {
        method: 'POST', body: JSON.stringify({ p_session_id: sessionId, p_source_turn_id: sourceTurnId }),
      });
    if (!Array.isArray(rows) || rows.length === 0) return undefined;
    const [row] = rows;
    if (rows.length !== 1 || typeof row.command_id !== 'string' || !UUID.test(row.command_id)
      || typeof row.target_memory_id !== 'string' || !UUID.test(row.target_memory_id) || typeof row.clarified_turn_content !== 'string') {
      throw new Error('MEMORY_CONTROL_PENDING_CORRECTION_SUBJECT_CLARIFICATION_INTEGRITY');
    }
    return { commandId: row.command_id, targetMemoryId: row.target_memory_id, clarifiedTurnContent: row.clarified_turn_content };
  }
}
