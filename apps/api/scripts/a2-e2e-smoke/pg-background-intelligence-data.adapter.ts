// Smoke-only PostgreSQL transport substitute for
// BackgroundIntelligenceDataApiService. The production service reaches the
// SAME canonical tables and SECURITY DEFINER commands (migrations 0021/0026/
// 0028/0032) through PostgREST with the service_role transport; CI provides
// PostgreSQL without PostgREST, so this adapter issues the identical reads and
// RPCs directly through the shared pg client as service_role. Field lists,
// filters, ordering and limits mirror the production PostgREST queries
// verbatim, and the production context-authority guards are reused unchanged.
// It contains NO business logic: Memory creation shape, Hypothesis mutation,
// Evidence eligibility and Confidence construction all live in the canonical
// database commands and in the real application services above this transport.
import {
  isBackgroundIntelligenceExecutionContext,
  type BackgroundIntelligenceExecutionContext,
} from '../../src/background-intelligence/background-intelligence-authority.service';
import {
  isBackgroundIntelligenceEventContext,
  type BackgroundIntelligenceEventContext,
} from '../../src/background-intelligence/background-intelligence-context.factory';
import type {
  BackgroundIntelligenceDataApiService,
  BackgroundCanonicalSourceTurn,
  BackgroundConversationSessionState,
  BackgroundConversationTurnState,
  BackgroundHypothesisCreateInput,
  BackgroundMemoryCreateInput,
  BackgroundMemoryRecordResult,
  BackgroundTurnVoiceProvenance,
} from '../../src/background-intelligence/background-intelligence-data-api.service';
import { turnVoiceProvenance } from '../../src/background-intelligence/background-intelligence-data-api.service';
import type { ConfidenceEvaluationRecord } from '../../src/hypothesis/confidence.types';
import type { HimSnapshotSourceRow } from '../../src/human-model/him-intelligence-snapshot.types';
import type { HimBrainContextSourceRow } from '../../src/human-model/him-brain-context.types';
import type { EvidenceRole, HypothesisRecord } from '../../src/hypothesis/hypothesis.types';
import type { HypothesisEvidenceRelianceRow } from '../../src/hypothesis/hypothesis-evidence-reliance';
import type { HypothesisMutationResult, HypothesisUpdateRequest } from '../../src/hypothesis/hypothesis-update.types';
import type { MemoryRecord } from '../../src/memory/memory.types';
import type { A2Port } from './production-port';
import type { SmokeDbSession } from './smoke-db';

const SESSION_FIELDS = 'id, status, channel';
const TURN_FIELDS = 'id, session_id, role, status, source_turn_id';
const SOURCE_TURN_FIELDS = `${TURN_FIELDS}, content, processing_path, routing_reason`;
// MEM-AR-01C: every Memory read carries its subject, as the production read does through the attribution embed.
const MEMORY_FIELDS =
  'id, user_id, scope, type, content, source, confidence, importance, status, version, created_at, updated_at, expires_at, supersedes_memory_id, '
  + '(SELECT a.subject FROM public.memory_subject_attributions a WHERE a.memory_id = memories.id AND a.user_id = memories.user_id) AS subject';
const HYPOTHESIS_FIELDS =
  'id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, competing_hypothesis_ids, assumptions, disconfirming_conditions, created_at, updated_at';

/**
 * The production reads this smoke does not reproduce: the Personal Understanding capture's Memory reads (0172 / 0173 /
 * 0186 / 0223), its recent-turn read and its read of what the turn executed (0291). The A2 path (association, intent, generation, update, Confidence, gaps, HIM)
 * never reaches them; if it ever does, the call refuses by name (production-port.ts).
 */
export const A2_DATA_OUTSIDE = ['listUnindexedMemories', 'listCurrentStateMemories', 'listKnownMemories', 'listRecentTurns', 'readTurnCommands', 'readTurnMemorySupply'] as const;

export class PgBackgroundIntelligenceDataApiAdapter implements A2Port<BackgroundIntelligenceDataApiService, typeof A2_DATA_OUTSIDE[number]> {
  /** HIM Runtime Consumption v1: exact background HIM read count, so the smoke can prove zero re-consumption after durable Candidate completion. */
  himSnapshotReadCount = 0;
  /** QHIA-012: exact background Brain Context source read count, so the smoke can prove ONE execution-bound source request and zero recomputation on redelivery. */
  himBrainContextSourceReadCount = 0;

  constructor(private readonly db: SmokeDbSession) {}

  async findSession(context: BackgroundIntelligenceEventContext): Promise<BackgroundConversationSessionState | undefined> {
    this.assertOwnershipContext(context);
    const rows = await this.db.asRole<BackgroundConversationSessionState>(
      'service_role',
      `SELECT ${SESSION_FIELDS} FROM public.conversation_sessions WHERE id = $1 AND user_id = $2 LIMIT 1`,
      [context.sessionId, context.userId],
    );
    return rows[0];
  }

  async findSourceTurn(context: BackgroundIntelligenceEventContext): Promise<BackgroundConversationTurnState | undefined> {
    this.assertOwnershipContext(context);
    const rows = await this.db.asRole<BackgroundConversationTurnState>(
      'service_role',
      `SELECT ${TURN_FIELDS} FROM public.conversation_turns WHERE id = $1 AND session_id = $2 AND user_id = $3 LIMIT 1`,
      [context.sourceTurnId, context.sessionId, context.userId],
    );
    return rows[0];
  }

  async findCompletedAssistant(context: BackgroundIntelligenceEventContext): Promise<BackgroundConversationTurnState | undefined> {
    this.assertOwnershipContext(context);
    const rows = await this.db.asRole<BackgroundConversationTurnState>(
      'service_role',
      `SELECT ${TURN_FIELDS} FROM public.conversation_turns
        WHERE source_turn_id = $1 AND session_id = $2 AND user_id = $3 AND role = 'ASSISTANT' AND status = 'COMPLETED' LIMIT 1`,
      [context.sourceTurnId, context.sessionId, context.userId],
    );
    return rows[0];
  }

  // MEM-AR-01C (K-3): the smoke writes through the ONE guarded background writer, exactly as production does - never the
  // revoked legacy server_create_memory_v1, which would leave an unattributed, non-Evidence row.
  // CTKL-01 C-16 (0224): the FENCED writer, with the delivery's attempt, exactly as production issues it.
  async recordMemory(context: BackgroundIntelligenceExecutionContext, input: BackgroundMemoryCreateInput, attempt: number): Promise<BackgroundMemoryRecordResult> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<{ outcome: string; memory_id: string | null }>(
      'service_role',
      'SELECT * FROM public.background_record_memory_v2($1, $2, $3, $4, $5, $6, $7, $8)',
      [context.sourceTurnId, input.id, input.type, input.content, input.confidence, input.importance, input.expiresAt ?? null, attempt],
    );
    const [row] = rows;
    if (row?.outcome === 'CREATED' || row?.outcome === 'ALREADY_RECORDED') return { outcome: row.outcome, memoryId: row.memory_id as string };
    if ((row?.outcome === 'SKIPPED_COMMAND_TURN' || row?.outcome === 'EQUIVALENT_EXISTS' || row?.outcome === 'SUPERSEDED_BY_LATER_COMMAND'
      || row?.outcome === 'LOW_CONFIDENCE_MACHINE_ASR' || row?.outcome === 'OWNER_FENCED') && row.memory_id === null) return { outcome: row.outcome };
    throw new Error('A2_SMOKE_BACKGROUND_MEMORY_RECORD_INTEGRITY');
  }

  // S8B-02 CP1 (migration 0183): the same server-channel provenance read production issues, with the same validation.
  async readTurnVoiceProvenance(context: BackgroundIntelligenceExecutionContext): Promise<BackgroundTurnVoiceProvenance | undefined> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<Record<string, unknown>>(
      'service_role',
      'SELECT * FROM public.server_read_turn_voice_provenance_v1($1, $2)',
      [context.userId, context.sourceTurnId],
    );
    return turnVoiceProvenance(rows, 'A2_SMOKE_TURN_VOICE_PROVENANCE_INTEGRITY');
  }

  // INTEL-RECOVERY-01 (migration 0210, P9): the same content-free Memory-command read production issues, with the same
  // strict boolean answer; a Memory command turn is the command's, never material for understanding.
  async readTurnIsMemoryCommand(context: BackgroundIntelligenceExecutionContext): Promise<boolean> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<{ is_command: unknown }>(
      'service_role',
      'SELECT public.server_read_turn_is_memory_command_v1($1, $2) AS is_command',
      [context.userId, context.sourceTurnId],
    );
    const answer = rows.length === 1 ? rows[0]!.is_command : undefined;
    if (typeof answer !== 'boolean') throw new Error('A2_SMOKE_BACKGROUND_MEMORY_COMMAND_READ_INTEGRITY');
    return answer;
  }

  async readCanonicalSourceTurn(context: BackgroundIntelligenceExecutionContext): Promise<BackgroundCanonicalSourceTurn | undefined> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<BackgroundCanonicalSourceTurn>(
      'service_role',
      `SELECT ${SOURCE_TURN_FIELDS} FROM public.conversation_turns
        WHERE id = $1 AND session_id = $2 AND user_id = $3 AND role = 'USER' AND status = 'COMPLETED' LIMIT 1`,
      [context.sourceTurnId, context.sessionId, context.userId],
    );
    return rows[0];
  }

  async listActiveMemories(context: BackgroundIntelligenceExecutionContext, limit: number, now = new Date()): Promise<MemoryRecord[]> {
    this.assertExecutionContext(context);
    return this.db.asRole<MemoryRecord>(
      'service_role',
      `SELECT ${MEMORY_FIELDS} FROM public.memories
        WHERE user_id = $1 AND status = 'ACTIVE' AND (expires_at IS NULL OR expires_at > $2)
        ORDER BY updated_at DESC, id DESC LIMIT $3`,
      [context.userId, now.toISOString(), limit],
    );
  }

  async listActiveHypotheses(context: BackgroundIntelligenceExecutionContext, limit: number): Promise<HypothesisRecord[]> {
    this.assertExecutionContext(context);
    return this.db.asRole<HypothesisRecord>(
      'service_role',
      `SELECT ${HYPOTHESIS_FIELDS} FROM public.hypotheses
        WHERE user_id = $1 AND status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
        ORDER BY updated_at DESC, id ASC LIMIT $2`,
      [context.userId, limit],
    );
  }

  // INTEL-TM-01 (migration 0151): the two server reads, through the same service-role twins production calls.
  async readHypothesisEvidenceReliance(context: BackgroundIntelligenceExecutionContext, hypothesisIds: readonly string[]): Promise<HypothesisEvidenceRelianceRow[]> {
    this.assertExecutionContext(context);
    return this.db.asRole<HypothesisEvidenceRelianceRow>(
      'service_role',
      'SELECT hypothesis_id, hypothesis_version, evidence_change FROM public.background_hypothesis_evidence_reliance_v1($1, $2::uuid[])',
      [context.userId, [...hypothesisIds]],
    );
  }

  // CTKL-01 (0213 / 0220): v2, as production - the detachments are captured for the post-response execution that owns
  // the source turn (its Session's own event), world-only when none does. v1 (world-only) is what this adapter used to call.
  async reevaluateWithdrawnHypothesisEvidence(context: BackgroundIntelligenceExecutionContext, limit: number): Promise<unknown> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<{ reevaluated: number }>(
      'service_role',
      'SELECT public.background_reevaluate_withdrawn_hypothesis_evidence_v2($1, $2, $3) AS reevaluated',
      [context.userId, context.sourceTurnId, limit],
    );
    return rows[0]?.reevaluated;
  }

  // CTKL-01 (migration 0213, §7): the production read verbatim - the current Readings in this execution's Session context
  // that are not the Session's own, decided by the database (background_session_context_reading_ids_v1, service_role
  // only), for the owner and Session of the execution. Ids only; the same integrity refusal as production.
  async listSessionContextReadingIds(context: BackgroundIntelligenceExecutionContext): Promise<string[]> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<{ hypothesis_id: unknown }>(
      'service_role',
      'SELECT hypothesis_id FROM public.background_session_context_reading_ids_v1($1, $2)',
      [context.userId, context.sessionId],
    );
    if (!Array.isArray(rows) || rows.some((row) => !row || typeof row.hypothesis_id !== 'string')) throw new Error('BACKGROUND_SESSION_CONTEXT_INTEGRITY');
    return rows.map((row) => row.hypothesis_id as string);
  }

  async findHypothesis(context: BackgroundIntelligenceExecutionContext, id: string): Promise<HypothesisRecord | undefined> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<HypothesisRecord>(
      'service_role',
      `SELECT ${HYPOTHESIS_FIELDS} FROM public.hypotheses WHERE id = $1 AND user_id = $2 LIMIT 1`,
      [id, context.userId],
    );
    return rows[0];
  }

  async createSystemHypothesis(context: BackgroundIntelligenceExecutionContext, input: BackgroundHypothesisCreateInput): Promise<HypothesisRecord> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<HypothesisRecord>(
      'service_role',
      'SELECT * FROM public.background_create_system_hypothesis_v1($1, $2, $3, $4, $5, $6, $7, $8)',
      [context.userId, input.id, input.statement, input.type, input.domain, input.scope, [...input.assumptions], [...input.disconfirmingConditions]],
    );
    return rows[0];
  }

  async attachHypothesisEvidence(context: BackgroundIntelligenceExecutionContext, id: string, evidenceId: string, role: EvidenceRole): Promise<HypothesisRecord> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<HypothesisRecord>(
      'service_role',
      'SELECT * FROM public.background_attach_hypothesis_evidence_v1($1, $2, $3, $4)',
      [context.userId, id, evidenceId, role],
    );
    return rows[0];
  }

  async linkCompetingHypotheses(context: BackgroundIntelligenceExecutionContext, id: string, competitorId: string): Promise<HypothesisRecord> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<HypothesisRecord>(
      'service_role',
      'SELECT * FROM public.background_link_competing_hypotheses_v1($1, $2, $3)',
      [context.userId, id, competitorId],
    );
    return rows[0];
  }

  async applyHypothesisUpdate(
    context: BackgroundIntelligenceExecutionContext,
    updateId: string,
    request: HypothesisUpdateRequest,
  ): Promise<HypothesisMutationResult | undefined> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<HypothesisMutationResult>(
      'service_role',
      'SELECT * FROM public.background_apply_hypothesis_evidence_update_v1($1, $2, $3, $4, $5, $6, $7)',
      [context.userId, context.sessionId, updateId, request.hypothesisId, request.expectedVersion, request.evidenceId, request.evidenceRole],
    );
    return rows[0];
  }

  // HIM Runtime Consumption v1: the production PostgREST call targets the SAME
  // migration-0037 CONVERSATION_SESSION-only service-role snapshot wrapper this
  // adapter invokes directly - identical function, identity binding and rows.
  async readHimConversationSnapshot(context: BackgroundIntelligenceExecutionContext): Promise<HimSnapshotSourceRow[]> {
    this.assertExecutionContext(context);
    this.himSnapshotReadCount += 1;
    return this.db.asRole<HimSnapshotSourceRow>(
      'service_role',
      'SELECT * FROM public.background_read_him_conversation_snapshot_v1($1, $2)',
      [context.userId, context.sessionId],
    );
  }

  // QHIA-012: the production PostgREST call targets the SAME migration-0061
  // execution-bound service-role Brain Context source RPC this adapter invokes
  // directly - identical function, identical single execution-ID input, and
  // therefore identical database-derived authority. Counting it here is what
  // makes "exactly ONE background source request per execution, and none at all
  // in the foreground" checkable rather than assumed.
  async readHimBrainContextSource(context: BackgroundIntelligenceExecutionContext, executionId: string): Promise<HimBrainContextSourceRow[]> {
    this.assertExecutionContext(context);
    this.himBrainContextSourceReadCount += 1;
    return this.db.asRole<HimBrainContextSourceRow>(
      'service_role',
      'SELECT * FROM public.background_read_him_brain_context_source_v1($1)',
      [executionId],
    );
  }

  async createConfidenceEvaluation(
    context: BackgroundIntelligenceExecutionContext,
    evaluationId: string,
    hypothesisId: string,
    targetVersion: number,
  ): Promise<ConfidenceEvaluationRecord> {
    this.assertExecutionContext(context);
    const rows = await this.db.asRole<ConfidenceEvaluationRecord>(
      'service_role',
      'SELECT * FROM public.background_create_confidence_evaluation_v1($1, $2, $3, $4)',
      [context.userId, evaluationId, hypothesisId, targetVersion],
    );
    return rows[0];
  }

  private assertOwnershipContext(context: BackgroundIntelligenceEventContext): void {
    if (!isBackgroundIntelligenceEventContext(context)) throw new Error('BACKGROUND_INTELLIGENCE_EVENT_CONTEXT_REQUIRED');
  }

  private assertExecutionContext(context: BackgroundIntelligenceExecutionContext): void {
    if (!isBackgroundIntelligenceExecutionContext(context)) throw new Error('BACKGROUND_INTELLIGENCE_AUTHORITY_REQUIRED');
  }
}
