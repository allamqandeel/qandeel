import { readWithheldWords, shownTurn, type WithheldWords } from '../cognition/withheld-words';
import { Injectable } from '@nestjs/common';
import { PostResponseDatabaseError, postResponseDatabaseFailureOf } from '../post-response-intelligence/post-response-database-error';
import type { SessionStatus, TurnStatus } from '../conversation/conversation.types';
import type { HimSnapshotSourceRow } from '../human-model/him-intelligence-snapshot.types';
import type { HimBrainContextSourceRow } from '../human-model/him-brain-context.types';
import type { MemoryRecord, MemorySource, MemoryStatus, MemoryType } from '../memory/memory.types';
import { MEMORY_SUBJECT_EMBED, MEMORY_TYPED_CONFIRMATION_EMBED, withMemorySubject } from '../memory/memory-subject';
import { MEMORY_TYPES, MEMORY_SOURCES } from '../memory/memory.types';
import type { HypothesisRecord, HypothesisType, HypothesisDomain, EvidenceRole } from '../hypothesis/hypothesis.types';
import type { HypothesisMutationResult, HypothesisUpdateRequest } from '../hypothesis/hypothesis-update.types';
import type { ConfidenceEvaluationRecord } from '../hypothesis/confidence.types';
import type { HypothesisEvidenceRelianceRow } from '../hypothesis/hypothesis-evidence-reliance';
import {
  type BackgroundIntelligenceEventContext,
  isBackgroundIntelligenceEventContext,
} from './background-intelligence-context.factory';
import { type BackgroundIntelligenceExecutionContext, isBackgroundIntelligenceExecutionContext } from './background-intelligence-authority.service';

const SESSION_FIELDS = 'id,status,channel';
const TURN_FIELDS = 'id,session_id,role,status,source_turn_id';
const SOURCE_TURN_FIELDS = `${TURN_FIELDS},content,processing_path,routing_reason`;
const MEMORY_FIELDS = `id,user_id,scope,type,content,source,confidence,importance,status,version,created_at,updated_at,expires_at,supersedes_memory_id,${MEMORY_SUBJECT_EMBED},${MEMORY_TYPED_CONFIRMATION_EMBED}`;
const HYPOTHESIS_FIELDS = 'id,user_id,statement,type,domain,scope,origin,status,version,supporting_evidence_ids,contradicting_evidence_ids,competing_hypothesis_ids,assumptions,disconfirming_conditions,created_at,updated_at';
// The canonical UUID shape, used only to fail closed on a malformed execution
// identity before it can reach the service-role transport.
const BACKGROUND_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export interface BackgroundConversationSessionState { readonly id: string; readonly status: SessionStatus; readonly channel: 'TEXT'; }
export interface BackgroundConversationTurnState { readonly id: string; readonly session_id: string; readonly role: 'USER' | 'ASSISTANT'; readonly status: TurnStatus; readonly source_turn_id: string | null; }
export interface BackgroundCanonicalSourceTurn extends BackgroundConversationTurnState { readonly content: string; readonly processing_path: 'FAST'|'DEEP'|null; readonly routing_reason: string|null; }

export interface BackgroundMemoryCreateInput {
  readonly id: string;
  readonly type: MemoryType;
  readonly content: string;
  readonly source: MemorySource;
  readonly confidence: number;
  readonly importance: number;
  readonly status: MemoryStatus;
  readonly expiresAt?: string;
}
/** MEM-AR-01C: what background_record_memory_v1 committed for one capture. S8B-02 (0183): LOW_CONFIDENCE_MACHINE_ASR. */
export type BackgroundMemoryRecordResult =
  | { readonly outcome: 'CREATED' | 'ALREADY_RECORDED'; readonly memoryId: string }
  | { readonly outcome: 'SKIPPED_COMMAND_TURN' | 'EQUIVALENT_EXISTS' | 'SUPERSEDED_BY_LATER_COMMAND' | 'LOW_CONFIDENCE_MACHINE_ASR' }
  // CTKL-01 C-16 (0224): the calling delivery is no longer the execution's owner (a newer attempt took it over, or the
  // attempt does not hold MEMORY_WRITE): nothing was written.
  | { readonly outcome: 'OWNER_FENCED' };
/** S8B-02 CP1 (migration 0183, VA-3): the voice provenance of a USER source turn. A typed turn has none. */
export interface BackgroundTurnVoiceProvenance {
  readonly sourceModality: 'VOICE_NOTE' | 'LIVE_CALL_SPEECH';
  readonly transcriptOrigin: 'MACHINE_ASR';
  readonly asrConfidenceBand: 'HIGH' | 'MEDIUM' | 'LOW';
}
export interface BackgroundHypothesisCreateInput { readonly id:string; readonly statement:string; readonly type:HypothesisType; readonly domain:HypothesisDomain; readonly scope:string; readonly assumptions:readonly string[]; readonly disconfirmingConditions:readonly string[]; }

@Injectable()
export class BackgroundIntelligenceDataApiService {
  async findSession(context: BackgroundIntelligenceEventContext): Promise<BackgroundConversationSessionState | undefined> {
    this.assertOwnershipContext(context);
    const query = new URLSearchParams({ select: SESSION_FIELDS, id: `eq.${context.sessionId}`, user_id: `eq.${context.userId}`, limit: '1' });
    return (await this.request<BackgroundConversationSessionState[]>(`conversation_sessions?${query}`))[0];
  }

  async findSourceTurn(context: BackgroundIntelligenceEventContext): Promise<BackgroundConversationTurnState | undefined> {
    this.assertOwnershipContext(context);
    const query = new URLSearchParams({ select: TURN_FIELDS, id: `eq.${context.sourceTurnId}`, session_id: `eq.${context.sessionId}`, user_id: `eq.${context.userId}`, limit: '1' });
    return (await this.request<BackgroundConversationTurnState[]>(`conversation_turns?${query}`))[0];
  }

  async findCompletedAssistant(context: BackgroundIntelligenceEventContext): Promise<BackgroundConversationTurnState | undefined> {
    this.assertOwnershipContext(context);
    const query = new URLSearchParams({ select: TURN_FIELDS, source_turn_id: `eq.${context.sourceTurnId}`, session_id: `eq.${context.sessionId}`, user_id: `eq.${context.userId}`, role: 'eq.ASSISTANT', status: 'eq.COMPLETED', limit: '1' });
    return (await this.request<BackgroundConversationTurnState[]>(`conversation_turns?${query}`))[0];
  }

  // MEM-AR-01C (migration 0152): the ONE background Memory writer, background_record_memory_v1. The source turn - never
  // the owner - names the durable RUNNING execution with MEMORY_WRITE claimed, so the owner, the Session association and
  // the history boundary are the database's. Under the owner's equivalence lock it writes nothing for a turn a Memory
  // command already answered (SKIPPED_COMMAND_TURN), for a fact a later command forgot or corrected
  // (SUPERSEDED_BY_LATER_COMMAND) or one already remembered (EQUIVALENT_EXISTS); a replay of this execution answers the
  // Memory it already wrote (ALREADY_RECORDED). A new Memory is created with its SELF / FIRST_PERSON_CAPTURE subject in
  // the same transaction. The supplied Memory UUID is returned unchanged on CREATED, so `memory:<uuid>` stays exact.
  //
  // CTKL-01 C-16 (0224): through the FENCED writer, background_record_memory_v2 - the same 0152 writer, run only while the
  // caller's attempt (the execution's ownership epoch) still owns the execution and holds MEMORY_WRITE; otherwise OWNER_FENCED.
  async recordMemory(context: BackgroundIntelligenceExecutionContext, input: BackgroundMemoryCreateInput, attempt: number): Promise<BackgroundMemoryRecordResult> {
    this.assertExecutionContext(context);
    const rows = await this.request<Array<{ outcome: unknown; memory_id: unknown }>>('rpc/background_record_memory_v2', {
      method: 'POST',
      body: JSON.stringify({
        p_source_turn_id: context.sourceTurnId,
        p_memory_id: input.id,
        p_type: input.type,
        p_content: input.content,
        p_confidence: input.confidence,
        p_importance: input.importance,
        p_expires_at: input.expiresAt ?? null,
        p_attempt: attempt,
      }),
    });
    const row = Array.isArray(rows) && rows.length === 1 ? rows[0] : undefined;
    const outcome = row?.outcome;
    if (outcome === 'CREATED' || outcome === 'ALREADY_RECORDED') {
      if (typeof row?.memory_id !== 'string' || !BACKGROUND_UUID.test(row.memory_id) || (outcome === 'CREATED' && row.memory_id !== input.id)) {
        throw new Error('BACKGROUND_MEMORY_RECORD_INTEGRITY');
      }
      return { outcome, memoryId: row.memory_id };
    }
    if ((outcome === 'SKIPPED_COMMAND_TURN' || outcome === 'EQUIVALENT_EXISTS' || outcome === 'SUPERSEDED_BY_LATER_COMMAND'
      || outcome === 'LOW_CONFIDENCE_MACHINE_ASR' || outcome === 'OWNER_FENCED') && row?.memory_id === null) {
      return { outcome };
    }
    throw new Error('BACKGROUND_MEMORY_RECORD_INTEGRITY');
  }

  async readCanonicalSourceTurn(context: BackgroundIntelligenceExecutionContext): Promise<BackgroundCanonicalSourceTurn | undefined> {
    this.assertExecutionContext(context);
    const query=new URLSearchParams({select:SOURCE_TURN_FIELDS,id:`eq.${context.sourceTurnId}`,session_id:`eq.${context.sessionId}`,user_id:`eq.${context.userId}`,role:'eq.USER',status:'eq.COMPLETED',limit:'1'});
    const [rows,withheld]=await Promise.all([this.request<BackgroundCanonicalSourceTurn[]>(`conversation_turns?${query}`),this.readWithheld(context)]);
    return rows[0]?shownTurn(rows[0],withheld):undefined;
  }

  /** ISR-01 Stage 5 (0297): what the person had forgotten is withheld from every message the background reads. */
  private readWithheld(context: BackgroundIntelligenceExecutionContext): Promise<WithheldWords> {
    return readWithheldWords((name,body)=>this.request<unknown>(`rpc/${name}`,{method:'POST',body:JSON.stringify(body)}),context.userId,context.sessionId);
  }

  // S8B-02 CP1 (migration 0183, D-7): the source turn's voice provenance, through the server-channel read. Content-free:
  // the modality, the transcript origin and the band only. A typed turn answers no row (undefined).
  async readTurnVoiceProvenance(context: BackgroundIntelligenceExecutionContext): Promise<BackgroundTurnVoiceProvenance | undefined> {
    this.assertExecutionContext(context);
    const rows = await this.request<unknown>('rpc/server_read_turn_voice_provenance_v1', {
      method: 'POST',
      body: JSON.stringify({ p_user_id: context.userId, p_turn_id: context.sourceTurnId }),
    });
    return turnVoiceProvenance(rows, 'BACKGROUND_TURN_VOICE_PROVENANCE_INTEGRITY');
  }

  // INTEL-RECOVERY-01 (migration 0210, P9): whether the source turn issued or answered a Memory command - a boolean read
  // of the committed command rows, never the words. Such a turn is the command's, not material for understanding.
  async readTurnIsMemoryCommand(context: BackgroundIntelligenceExecutionContext): Promise<boolean> {
    this.assertExecutionContext(context);
    const answer = await this.request<unknown>('rpc/server_read_turn_is_memory_command_v1', {
      method: 'POST',
      body: JSON.stringify({ p_user_id: context.userId, p_turn_id: context.sourceTurnId }),
    });
    if (typeof answer !== 'boolean') throw new Error('BACKGROUND_MEMORY_COMMAND_READ_INTEGRITY');
    return answer;
  }

  // ISR-01 Stage 5 (0291, R-18): what the source turn EXECUTED - the kind of its own memory command row, and whether its own
  // finalization changed the person's preferences. Committed records only; never the message's wording. A call turn executes
  // neither, so it answers null / false.
  async readTurnCommands(context: BackgroundIntelligenceExecutionContext): Promise<{ memoryCommand: string | null; preferenceChanged: boolean; readEpoch: number }> {
    this.assertExecutionContext(context);
    const rows = await this.request<Array<{ memory_command: unknown; preference_changed: unknown; read_epoch: unknown }>>('rpc/background_turn_commands_v1', {
      method: 'POST', body: JSON.stringify({ p_source_turn_id: context.sourceTurnId }),
    });
    const row = Array.isArray(rows) && rows.length === 1 ? rows[0] : undefined;
    if (!row || !(row.memory_command === null || typeof row.memory_command === 'string') || typeof row.preference_changed !== 'boolean'
      || typeof row.read_epoch !== 'number' || !Number.isSafeInteger(row.read_epoch) || row.read_epoch < 1) {
      throw new Error('BACKGROUND_TURN_COMMANDS_INTEGRITY');
    }
    return { memoryCommand: row.memory_command, preferenceChanged: row.preference_changed, readEpoch: row.read_epoch };
  }

  // ISR-01 Stage 5 (0293): the Memories this turn's reply was given. Identifiers only; the known read decides what may be shown.
  async readTurnMemorySupply(context: BackgroundIntelligenceExecutionContext): Promise<string[]> {
    this.assertExecutionContext(context);
    const ids = await this.request<unknown>('rpc/background_turn_memory_supply_v1', { method: 'POST', body: JSON.stringify({ p_source_turn_id: context.sourceTurnId }) });
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && BACKGROUND_UUID.test(id))) throw new Error('BACKGROUND_TURN_MEMORY_SUPPLY_INTEGRITY');
    return ids;
  }

  // S8A-03 CP2 (migration 0171): the bounded backfill read. The source turn names the RUNNING execution, and the
  // database answers at most four of its owner's eligible Memories whose semantic keys are not indexed yet.
  async listUnindexedMemories(context: BackgroundIntelligenceExecutionContext, limit: number): Promise<Array<{ memoryId: string; type: MemoryType; content: string }>> {
    this.assertExecutionContext(context);
    const rows = await this.request<Array<{ memory_id: unknown; type: unknown; content: unknown }>>('rpc/background_unindexed_memories_v1', {
      method: 'POST', body: JSON.stringify({ p_source_turn_id: context.sourceTurnId, p_limit: limit }),
    });
    if (!Array.isArray(rows) || rows.length > limit) throw new Error('BACKGROUND_UNDERSTANDING_BACKFILL_INTEGRITY');
    return rows.map((row) => {
      if (typeof row?.memory_id !== 'string' || !BACKGROUND_UUID.test(row.memory_id) || typeof row.type !== 'string' ||
          !(MEMORY_TYPES as readonly string[]).includes(row.type) || typeof row.content !== 'string') {
        throw new Error('BACKGROUND_UNDERSTANDING_BACKFILL_INTEGRITY');
      }
      return { memoryId: row.memory_id, type: row.type as MemoryType, content: row.content };
    });
  }

  // S8A-03 Living Personal Memory (migration 0172): the bounded current-state read. The source turn names the RUNNING
  // execution, and the database answers at most ten of its owner's own current-state Memories, with their index terms.
  async listCurrentStateMemories(context: BackgroundIntelligenceExecutionContext, limit: number): Promise<Array<{ memoryId: string; type: MemoryType; content: string; terms: string[] }>> {
    this.assertExecutionContext(context);
    const rows = await this.request<Array<{ memory_id: unknown; type: unknown; content: unknown; terms: unknown }>>('rpc/background_current_state_memories_v1', {
      method: 'POST', body: JSON.stringify({ p_source_turn_id: context.sourceTurnId, p_limit: limit }),
    });
    if (!Array.isArray(rows) || rows.length > limit) throw new Error('BACKGROUND_UNDERSTANDING_STATE_INTEGRITY');
    return rows.map((row) => {
      if (typeof row?.memory_id !== 'string' || !BACKGROUND_UUID.test(row.memory_id) || typeof row.type !== 'string' ||
          !(MEMORY_TYPES as readonly string[]).includes(row.type) || typeof row.content !== 'string' ||
          !Array.isArray(row.terms) || !row.terms.every((term) => typeof term === 'string')) {
        throw new Error('BACKGROUND_UNDERSTANDING_STATE_INTEGRITY');
      }
      return { memoryId: row.memory_id, type: row.type as MemoryType, content: row.content, terms: row.terms as string[] };
    });
  }

  // S8A-03 Open Understanding (0173): the owner's live Memories the capture may ground people on, restate, end, forget or
  // correct, SELF and OTHER, with person labels. ISR-01 Stage 5 (0291, R-16): chosen for THIS message - what is to be reviewed,
  // the Memories the reply was given for the turn, what shares words with the conversation, then the latest - whole, within a
  // token budget. No count, no order by kind. The source turn names the RUNNING execution.
  // S8B-03 (0186, E5): v2 adds each item's source and whether a MACHINE_ASR item was later confirmed in typed text.
  async listKnownMemories(context: BackgroundIntelligenceExecutionContext,
    choice: { readonly suppliedMemoryIds: readonly string[]; readonly terms: readonly string[]; readonly tokenBudget: number }): Promise<Array<{ memoryId: string; type: MemoryType; content: string;
    subject: 'SELF' | 'OTHER' | 'UNATTRIBUTED'; personName: string | null; personRelation: string | null; temporal: string | null; ended: boolean; terms: string[];
    source: MemorySource; confirmedByTyping: boolean; originTurnId: string | null; restsOn: string[]; review: boolean }>> {
    this.assertExecutionContext(context);
    // 0290: with how the known Memories hang together (identifiers and one flag).
    const rows = await this.request<Array<Record<string, unknown>>>('rpc/background_known_memories_v4', {
      method: 'POST', body: JSON.stringify({ p_source_turn_id: context.sourceTurnId, p_supplied_memory_ids: choice.suppliedMemoryIds.filter((id) => BACKGROUND_UUID.test(id)),
        p_terms: choice.terms, p_token_budget: choice.tokenBudget }),
    });
    if (!Array.isArray(rows)) throw new Error('BACKGROUND_UNDERSTANDING_KNOWN_INTEGRITY');
    const nullableText = (value: unknown): value is string | null => value === null || typeof value === 'string';
    return rows.map((row) => {
      if (typeof row?.memory_id !== 'string' || !BACKGROUND_UUID.test(row.memory_id) || typeof row.type !== 'string' ||
          !(MEMORY_TYPES as readonly string[]).includes(row.type) || typeof row.content !== 'string' ||
          !(row.subject === 'SELF' || row.subject === 'OTHER' || row.subject === 'UNATTRIBUTED') || !nullableText(row.person_name) ||
          !nullableText(row.person_relation) || !nullableText(row.temporal) || typeof row.ended !== 'boolean' ||
          !Array.isArray(row.terms) || !row.terms.every((term) => typeof term === 'string') ||
          typeof row.source !== 'string' || !(MEMORY_SOURCES as readonly string[]).includes(row.source) || typeof row.confirmed_by_typing !== 'boolean' ||
          !(row.origin_turn_id === null || (typeof row.origin_turn_id === 'string' && BACKGROUND_UUID.test(row.origin_turn_id))) ||
          !Array.isArray(row.rests_on) || !row.rests_on.every((id) => typeof id === 'string' && BACKGROUND_UUID.test(id)) || typeof row.review !== 'boolean') {
        throw new Error('BACKGROUND_UNDERSTANDING_KNOWN_INTEGRITY');
      }
      return { memoryId: row.memory_id, type: row.type as MemoryType, content: row.content, subject: row.subject, personName: row.person_name,
        personRelation: row.person_relation, temporal: row.temporal, ended: row.ended, terms: row.terms as string[],
        source: row.source as MemorySource, confirmedByTyping: row.confirmed_by_typing,
        originTurnId: row.origin_turn_id as string | null, restsOn: row.rests_on as string[], review: row.review };
    });
  }

  // S8A-03 Open Understanding: the completed turns of the same Session just before the source turn (oldest first), so the capture
  // can understand a short answer or a person named a moment ago. Owner, Session and source come from the execution.
  async listRecentTurns(context: BackgroundIntelligenceExecutionContext, limit: number): Promise<Array<{ id: string; role: 'USER' | 'ASSISTANT'; content: string }>> {
    this.assertExecutionContext(context);
    const query = new URLSearchParams({ select: 'id,role,content', session_id: `eq.${context.sessionId}`, user_id: `eq.${context.userId}`,
      status: 'eq.COMPLETED', order: 'created_at.desc,id.desc', limit: String(limit + 2) });
    const [rows, withheld] = await Promise.all([this.request<Array<{ id: unknown; role: unknown; content: unknown }>>(`conversation_turns?${query}`), this.readWithheld(context)]);
    if (!Array.isArray(rows)) throw new Error('BACKGROUND_UNDERSTANDING_TURNS_INTEGRITY');
    const at = rows.findIndex((row) => row?.id === context.sourceTurnId);
    return rows.slice(at < 0 ? rows.length : at + 1).slice(0, limit).reverse().flatMap((row) =>
      (row.role === 'USER' || row.role === 'ASSISTANT') && typeof row.content === 'string' && typeof row.id === 'string' ? [shownTurn({ id: row.id, role: row.role, content: row.content }, withheld)] : []);
  }

  async listActiveMemories(context: BackgroundIntelligenceExecutionContext, limit:number, now=new Date()):Promise<MemoryRecord[]> {
    this.assertExecutionContext(context);
    const query=new URLSearchParams({select:MEMORY_FIELDS,user_id:`eq.${context.userId}`,status:'eq.ACTIVE',or:`(expires_at.is.null,expires_at.gt.${now.toISOString()})`,order:'updated_at.desc,id.desc',limit:String(limit)});
    return (await this.request<MemoryRecord[]>(`memories?${query}`)).map(withMemorySubject);
  }

  async listActiveHypotheses(context: BackgroundIntelligenceExecutionContext, limit:number):Promise<HypothesisRecord[]> {
    this.assertExecutionContext(context);
    const query=new URLSearchParams({select:HYPOTHESIS_FIELDS,user_id:`eq.${context.userId}`,status:'in.(CANDIDATE,ACTIVE,SUPPORTED,MIXED,WEAK,REOPENED)',order:'updated_at.desc,id.asc',limit:String(limit)});
    return this.request<HypothesisRecord[]>(`hypotheses?${query}`);
  }

  // INTEL-TM-01 (migration 0151): the reliance of these owned Hypotheses, through the service twin whose owner is the
  // authority-issued execution context's. Validation and version pinning are the caller's (projectEvidenceReliance).
  async readHypothesisEvidenceReliance(context:BackgroundIntelligenceExecutionContext,hypothesisIds:readonly string[]):Promise<HypothesisEvidenceRelianceRow[]>{
    this.assertExecutionContext(context);
    return this.request<HypothesisEvidenceRelianceRow[]>('rpc/background_hypothesis_evidence_reliance_v1',{method:'POST',body:JSON.stringify({p_user_id:context.userId,p_hypothesis_ids:hypothesisIds})});
  }

  // INTEL-TM-01 (CC-4): the bounded housekeeping. The database derives the pending work itself (links naming a Memory
  // the reader forgot or disabled), detaches them with an immutable record, one version step and the same-transaction
  // exact-version Confidence, and answers how many Hypotheses it re-evaluated. It decides no reliance.
  // CTKL-01 (D-CTKL-01, INTEL-09; migration 0213): the v2 housekeeping names this execution's source turn, so the database
  // anchors each detachment as the Session's own event at its Live Head (world-only when no execution owns the turn).
  async reevaluateWithdrawnHypothesisEvidence(context:BackgroundIntelligenceExecutionContext,limit:number):Promise<unknown>{
    this.assertExecutionContext(context);
    return this.request<unknown>('rpc/background_reevaluate_withdrawn_hypothesis_evidence_v2',{method:'POST',body:JSON.stringify({p_user_id:context.userId,p_source_turn_id:context.sourceTurnId,p_limit:limit})});
  }

  // CTKL-01 (migration 0213, §7): the current Readings in this execution's Session context that are NOT the Session's own -
  // what the association authority may offer as targets beside them (the database's own admission, read ahead so the
  // provider is offered exactly what the database will admit). Ids only; the owner is the execution's.
  async listSessionContextReadingIds(context:BackgroundIntelligenceExecutionContext):Promise<string[]>{
    this.assertExecutionContext(context);
    const rows=await this.request<ReadonlyArray<{readonly hypothesis_id:string}>>('rpc/background_session_context_reading_ids_v1',{method:'POST',body:JSON.stringify({p_user_id:context.userId,p_session_id:context.sessionId})});
    if(!Array.isArray(rows)||rows.some(row=>!row||typeof row.hypothesis_id!=='string'))throw new Error('BACKGROUND_SESSION_CONTEXT_INTEGRITY');
    return rows.map(row=>row.hypothesis_id);
  }

  async findHypothesis(context:BackgroundIntelligenceExecutionContext,id:string):Promise<HypothesisRecord|undefined>{
    this.assertExecutionContext(context);const query=new URLSearchParams({select:HYPOTHESIS_FIELDS,id:`eq.${id}`,user_id:`eq.${context.userId}`,limit:'1'});return(await this.request<HypothesisRecord[]>(`hypotheses?${query}`))[0];
  }

  async createSystemHypothesis(context:BackgroundIntelligenceExecutionContext,input:BackgroundHypothesisCreateInput):Promise<HypothesisRecord>{
    this.assertExecutionContext(context);return(await this.request<HypothesisRecord[]>('rpc/background_create_system_hypothesis_v1',{method:'POST',body:JSON.stringify({p_user_id:context.userId,p_hypothesis_id:input.id,p_statement:input.statement,p_type:input.type,p_domain:input.domain,p_scope:input.scope,p_assumptions:input.assumptions,p_disconfirming_conditions:input.disconfirmingConditions})}))[0];
  }

  async attachHypothesisEvidence(context:BackgroundIntelligenceExecutionContext,id:string,evidenceId:string,role:EvidenceRole):Promise<HypothesisRecord>{
    this.assertExecutionContext(context);return(await this.request<HypothesisRecord[]>('rpc/background_attach_hypothesis_evidence_v1',{method:'POST',body:JSON.stringify({p_user_id:context.userId,p_hypothesis_id:id,p_evidence_id:evidenceId,p_role:role})}))[0];
  }

  async linkCompetingHypotheses(context:BackgroundIntelligenceExecutionContext,id:string,competitorId:string):Promise<HypothesisRecord>{
    this.assertExecutionContext(context);return(await this.request<HypothesisRecord[]>('rpc/background_link_competing_hypotheses_v1',{method:'POST',body:JSON.stringify({p_user_id:context.userId,p_hypothesis_id:id,p_competitor_id:competitorId})}))[0];
  }

  // Server-authorized Hypothesis Update invocation (migration 0032). The owner
  // and conversation session are derived from the authority-issued execution
  // context and never from the input; no access token or user JWT exists on
  // this path. The database wrapper binds the target Hypothesis to that owner
  // and session scope and re-checks every canonical mutation invariant.
  async applyHypothesisUpdate(context:BackgroundIntelligenceExecutionContext,updateId:string,request:HypothesisUpdateRequest):Promise<HypothesisMutationResult|undefined>{
    this.assertExecutionContext(context);
    return(await this.request<HypothesisMutationResult[]>('rpc/background_apply_hypothesis_evidence_update_v1',{method:'POST',body:JSON.stringify({p_user_id:context.userId,p_session_id:context.sessionId,p_update_id:updateId,p_hypothesis_id:request.hypothesisId,p_expected_version:request.expectedVersion,p_evidence_id:request.evidenceId,p_evidence_role:request.evidenceRole})}))[0];
  }

  async createConfidenceEvaluation(context:BackgroundIntelligenceExecutionContext,evaluationId:string,hypothesisId:string,targetVersion:number):Promise<ConfidenceEvaluationRecord>{
    this.assertExecutionContext(context);return(await this.request<ConfidenceEvaluationRecord[]>('rpc/background_create_confidence_evaluation_v1',{method:'POST',body:JSON.stringify({p_user_id:context.userId,p_evaluation_id:evaluationId,p_hypothesis_id:hypothesisId,p_target_version:targetVersion})}))[0];
  }

  // HIM Runtime Consumption v1: the ONE narrow background HIM read. It calls
  // only the CONVERSATION_SESSION-only service-role snapshot wrapper
  // (migration 0037) with the authority-issued context's exact user/session
  // identity - no user credential of any kind, no request claims, no direct
  // HIM table read, no generic user/context read authority, nothing persisted.
  async readHimConversationSnapshot(context:BackgroundIntelligenceExecutionContext):Promise<HimSnapshotSourceRow[]>{
    this.assertExecutionContext(context);
    return this.request<HimSnapshotSourceRow[]>('rpc/background_read_him_conversation_snapshot_v1',{method:'POST',body:JSON.stringify({p_user_id:context.userId,p_session_id:context.sessionId})});
  }

  // QHIA-012 Brain Context materialization source: the ONE narrow
  // execution-bound background HIM read. It calls only the service-role
  // migration-0061 source RPC and supplies ONLY the post-response execution ID -
  // no user, no session, no turn, no context kind, no context id, no target, no
  // metric key, no metric list, no definition version, no slot list, no
  // registry, no user credential and no request claims. The database derives
  // owner/session/source-turn authority from the execution itself, resolves only
  // exact ACTIVE QHIA-006 DECISION/SITUATION/GOAL bindings, and answers all
  // eight frozen Brain slots in ONE request: there is no per-slot network fan-out
  // and no generic cross-context HIM read authority anywhere on this path.
  async readHimBrainContextSource(context:BackgroundIntelligenceExecutionContext,executionId:string):Promise<HimBrainContextSourceRow[]>{
    this.assertExecutionContext(context);
    if(typeof executionId!=='string'||!BACKGROUND_UUID.test(executionId))throw new Error('BACKGROUND_INTELLIGENCE_EXECUTION_IDENTITY_REQUIRED');
    return this.request<HimBrainContextSourceRow[]>('rpc/background_read_him_brain_context_source_v1',{method:'POST',body:JSON.stringify({p_execution_id:executionId})});
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const baseUrl = process.env.SUPABASE_URL?.replace(/\/$/u, '');
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!baseUrl || !serviceRoleKey) throw new Error('BACKGROUND_INTELLIGENCE_DATABASE_DISABLED');
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/rest/v1/${path}`, {
        ...init,
        headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // CTKL-01 C-16 (review F1): the same sanitized message, typed: a lost round trip is a genuine interruption.
      throw new PostResponseDatabaseError('BACKGROUND_INTELLIGENCE_DATABASE_UNAVAILABLE', 'UNAVAILABLE');
    }
    if (!response.ok) throw new PostResponseDatabaseError('BACKGROUND_INTELLIGENCE_DATABASE_UNAVAILABLE', await postResponseDatabaseFailureOf(response));
    if (response.status === 204) return undefined as T;
    // CTKL-01 C-16 (review R2-N2): a 2xx whose body read aborts or is not JSON is a LOST round trip, not a refusal.
    try {
      return await response.json() as T;
    } catch {
      throw new PostResponseDatabaseError('BACKGROUND_INTELLIGENCE_DATABASE_UNAVAILABLE', 'UNAVAILABLE');
    }
  }

  private assertOwnershipContext(context: BackgroundIntelligenceEventContext): void {
    if (!isBackgroundIntelligenceEventContext(context)) throw new Error('BACKGROUND_INTELLIGENCE_EVENT_CONTEXT_REQUIRED');
  }

  private assertExecutionContext(context: BackgroundIntelligenceExecutionContext): void {
    if (!isBackgroundIntelligenceExecutionContext(context)) throw new Error('BACKGROUND_INTELLIGENCE_AUTHORITY_REQUIRED');
  }
}

/** S8B-02 CP1: one USER turn has at most one voice source, and it is a MACHINE_ASR transcript with a band. */
export function turnVoiceProvenance(rows: unknown, integrityError: string): BackgroundTurnVoiceProvenance | undefined {
  if (!Array.isArray(rows) || rows.length > 1) throw new Error(integrityError);
  if (rows.length === 0) return undefined;
  const row = rows[0] as { source_modality?: unknown; transcript_origin?: unknown; asr_confidence_band?: unknown } | null;
  if ((row?.source_modality !== 'VOICE_NOTE' && row?.source_modality !== 'LIVE_CALL_SPEECH') || row.transcript_origin !== 'MACHINE_ASR'
    || (row.asr_confidence_band !== 'HIGH' && row.asr_confidence_band !== 'MEDIUM' && row.asr_confidence_band !== 'LOW')) {
    throw new Error(integrityError);
  }
  return { sourceModality: row.source_modality, transcriptOrigin: 'MACHINE_ASR', asrConfidenceBand: row.asr_confidence_band };
}
