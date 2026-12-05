// Smoke-only PostgreSQL transport substitute for
// PostResponseIntelligenceRepository. The production repository reaches the
// SAME canonical effect-ledger SQL commands (migrations 0022/0024/0029/0031/
// 0033/0034/0035) through PostgREST with the service_role transport; CI
// provides PostgreSQL without PostgREST, so this adapter issues the identical
// RPCs directly through the shared pg client as service_role. It contains NO
// business logic: acquisition, claim rules, typed durable results, the managed
// A2.3c batch, atomic generation persistence and the managed QAN-AUD-06
// Confidence batch all live in the canonical SECURITY DEFINER functions.
import type { HypothesisGenerationIntentExtractionResult } from '../../src/hypothesis/hypothesis-generation-intent-extraction.types';
import type { MemoryWriteResult } from '../../src/memory/memory.types';
import type { DurableAssociationResult } from '../../src/post-response-intelligence/durable-association-result';
import type { DurableCandidateProviderResult } from '../../src/post-response-intelligence/durable-generation-result';
import { parseSubjectGroundingUniverseResolution } from '../../src/hypothesis/hypothesis-subject-grounding.authority';
import type { SubjectGroundingUniverseResolution } from '../../src/hypothesis/hypothesis-subject-grounding.types';
import { parseInformationGapSyncResult } from '../../src/post-response-intelligence/information-gap-sync-result';
import type { InformationGapSyncResult } from '../../src/post-response-intelligence/information-gap-sync-result';
import type { DurableHimBrainContextResult } from '../../src/post-response-intelligence/durable-him-brain-context-result';
import { CONFIDENCE_BATCH_COMMAND_STATUSES, HIM_BRAIN_CONTEXT_COMMAND_STATUSES } from '../../src/post-response-intelligence/post-response-intelligence.types';
import type {
  ClaimableIntelligenceEffect,
  ConfidenceBatchCommandStatus,
  HimBrainContextCommandStatus,
  IntelligenceEffectState,
  IntelligenceExecution,
} from '../../src/post-response-intelligence/post-response-intelligence.types';
import { parsePostResponseReadiness, type PostResponseIntelligenceRepository } from '../../src/post-response-intelligence/post-response-intelligence.repository';
import type { PostResponseReadiness } from '../../src/post-response-intelligence/post-response-intelligence.types';
import type { A2Port } from './production-port';
import type { SmokeDbSession } from './smoke-db';

/** The production command this smoke does not reproduce: the Personal Understanding capture (0186 / 0223), never on the A2 path. */
export const A2_LEDGER_OUTSIDE = ['completeUnderstandingCapture'] as const;

export class PgPostResponseIntelligenceRepositoryAdapter implements A2Port<PostResponseIntelligenceRepository, typeof A2_LEDGER_OUTSIDE[number]> {
  /** Transport-only observability: how many times the canonical migration-0038 sync command was invoked. */
  informationGapSyncCount = 0;
  /** Transport-only observability: how many times the managed migration-0061 Brain Context completion command was invoked. */
  himBrainContextCompletionCount = 0;

  constructor(private readonly db: SmokeDbSession) {}

  async acquire(input: {
    id: string;
    eventId: string;
    userId: string;
    sessionId: string;
    sourceTurnId: string;
    eventVersion: '1.0' | '2.0';
    processingPath: 'FAST' | 'DEEP' | null;
    safetyDisposition: 'ALLOW' | 'GUIDED' | 'BLOCK' | null;
  }): Promise<IntelligenceExecution> {
    const rows = await this.db.asRole<IntelligenceExecution>(
      'service_role',
      'SELECT * FROM public.acquire_post_response_intelligence_execution_v1($1, $2, $3, $4, $5, $6, $7, $8)',
      [input.id, input.eventId, input.userId, input.sessionId, input.sourceTurnId, input.eventVersion, input.processingPath, input.safetyDisposition],
    );
    return rows[0];
  }

  async effects(id: string): Promise<readonly IntelligenceEffectState[]> {
    return this.db.asRole<IntelligenceEffectState>(
      'service_role',
      'SELECT * FROM public.list_post_response_intelligence_effects_v1($1)',
      [id],
    );
  }

  async claim(id: string, effect: ClaimableIntelligenceEffect): Promise<boolean> {
    return this.booleanRpc('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS value', [id, effect]);
  }

  async completeMemory(id: string, result: MemoryWriteResult): Promise<boolean> {
    return result.decision === 'SKIP'
      ? this.booleanRpc('SELECT public.complete_post_response_memory_write_effect_v1($1, $2, $3) AS value', [id, 'NO_FRESH_EVIDENCE', null])
      : this.booleanRpc('SELECT public.complete_post_response_memory_write_effect_v1($1, $2, $3) AS value', [id, 'FRESH_EVIDENCE_CREATED', result.evidenceId]);
  }

  async completeIntent(id: string, result: HypothesisGenerationIntentExtractionResult): Promise<boolean> {
    return result.status === 'AUTHORIZED'
      ? this.booleanRpc('SELECT public.complete_post_response_intent_provider_effect_v1($1, $2, $3::jsonb) AS value', [id, 'INTENT_AUTHORIZED', JSON.stringify(result.intent)])
      : this.booleanRpc('SELECT public.complete_post_response_intent_provider_effect_v1($1, $2, $3::jsonb) AS value', [id, 'INTENT_NOT_AUTHORIZED', null]);
  }

  async completeAssociation(id: string, result: DurableAssociationResult): Promise<boolean> {
    return result.code === 'NO_ASSOCIATION'
      ? this.booleanRpc('SELECT public.complete_post_response_association_provider_effect_v1($1, $2, $3::jsonb) AS value', [id, 'NO_ASSOCIATION', null])
      : this.booleanRpc('SELECT public.complete_post_response_association_provider_effect_v1($1, $2, $3::jsonb) AS value', [id, 'AUTHORIZED_COMMANDS', JSON.stringify(result.commands)]);
  }

  // T-03C R2 / R3: the SAME server-built subject-grounding universe the
  // production repository reads (migration 0072, 11A), cut at the immutable
  // causal semantic frontier of the execution's source finalized exchange and
  // parsed by the SAME production parser - transport substitution only. The
  // not-yet-established condition is surfaced exactly as the repository
  // surfaces it, never rewritten into an empty universe.
  async buildSubjectGroundingUniverse(id: string): Promise<SubjectGroundingUniverseResolution> {
    const rows = await this.db.asRole<{ value: unknown }>(
      'service_role',
      'SELECT public.build_hypothesis_subject_grounding_universe_v1($1) AS value',
      [id],
    );
    const resolved = parseSubjectGroundingUniverseResolution(rows[0]?.value);
    if (!resolved || (resolved.status === 'ESTABLISHED' && resolved.universe.executionId !== id)) {
      throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');
    }
    return resolved;
  }

  async completeCandidateProvider(id: string, result: DurableCandidateProviderResult): Promise<boolean> {
    // T-03C R2: a validated plan goes through the grounded completion (the
    // frozen 0033 completion plus the authorized subject-grounding selection,
    // one transaction), exactly as the production repository issues it.
    if (result.code === 'NO_ACCEPTED_CANDIDATES') {
      return this.booleanRpc('SELECT public.complete_post_response_candidate_provider_effect_v1($1, $2, $3::jsonb) AS value', [id, 'NO_ACCEPTED_CANDIDATES', null]);
    }
    // CTKL-01 Step B (0213, Option R) and 0214: as production, the generation's Reading-relationship and Retrieval Keys
    // proposals are recorded while the candidate claim is still open, before the grounded completion; a proposal the
    // database does not take stops here, and a plan that offered none records nothing.
    if (result.readingRelationships !== undefined && !await this.booleanRpc(
      'SELECT public.propose_post_response_reading_relationships_v1($1, $2::jsonb) AS value', [id, JSON.stringify(result.readingRelationships)])) return false;
    if (result.readingRetrievalKeys !== undefined && !await this.booleanRpc(
      'SELECT public.propose_post_response_reading_retrieval_keys_v1($1, $2::jsonb) AS value', [id, JSON.stringify(result.readingRetrievalKeys)])) return false;
    return this.booleanRpc('SELECT public.complete_post_response_grounded_candidates_v1($1, $2, $3::jsonb, $4::jsonb) AS value',
      [id, 'VALIDATED_CANDIDATES', JSON.stringify(result.candidates), JSON.stringify(result.subjectGroundings)]);
  }

  async persistHypothesisGeneration(id: string): Promise<boolean> {
    return this.booleanRpc('SELECT public.persist_post_response_hypothesis_generation_v1($1) AS value', [id]);
  }

  async executeHypothesisUpdateBatch(
    id: string,
    invocationIds: ReadonlyArray<{ updateId: string; confidenceEvaluationId: string }>,
  ): Promise<boolean> {
    return this.booleanRpc(
      'SELECT public.execute_post_response_hypothesis_update_batch_v1($1, $2::jsonb) AS value',
      [id, JSON.stringify(invocationIds)],
    );
  }

  async executeConfidenceBatch(id: string): Promise<ConfidenceBatchCommandStatus> {
    const rows = await this.db.asRole<{ value: string | null }>(
      'service_role',
      'SELECT public.execute_post_response_confidence_batch_v1($1) AS value',
      [id],
    );
    const value = rows[0]?.value ?? '';
    return (CONFIDENCE_BATCH_COMMAND_STATUSES as readonly string[]).includes(value) ? (value as ConfidenceBatchCommandStatus) : 'NO_OP';
  }

  // QHIA-012: the managed Brain Context materialization completion. Transport
  // substitution only - the same canonical migration-0061 service-role command
  // the production repository calls, with the same typed status vocabulary and
  // the same unrecognised-value-is-NO_OP rule.
  async completeHimBrainContextMaterialization(id: string, result: DurableHimBrainContextResult): Promise<HimBrainContextCommandStatus> {
    this.himBrainContextCompletionCount += 1;
    const rows = await this.db.asRole<{ value: string | null }>(
      'service_role',
      'SELECT public.complete_post_response_him_brain_context_materialization_v1($1, $2, $3::jsonb) AS value',
      result.code === 'NO_HIM_BRAIN_CONTEXT'
        ? [id, 'NO_HIM_BRAIN_CONTEXT', null]
        : [id, 'HIM_BRAIN_CONTEXT_MATERIALIZED', JSON.stringify(result.payload)],
    );
    const value = rows[0]?.value ?? '';
    return (HIM_BRAIN_CONTEXT_COMMAND_STATUSES as readonly string[]).includes(value) ? (value as HimBrainContextCommandStatus) : 'NO_OP';
  }

  async syncInformationGaps(id: string): Promise<InformationGapSyncResult> {
    // Same canonical SQL command and same strict production parser as the
    // production repository; this adapter only substitutes the transport.
    this.informationGapSyncCount += 1;
    const rows = await this.db.asRole<{ value: unknown }>(
      'service_role',
      'SELECT public.sync_post_response_information_gaps_v1($1) AS value',
      [id],
    );
    const parsed = parseInformationGapSyncResult(rows[0]?.value);
    if (!parsed) throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');
    return parsed;
  }

  async finish(id: string, state: 'COMPLETED' | 'SKIPPED' | 'QUARANTINED' | 'FAILED', outcome: string, stage: string): Promise<boolean> {
    return this.booleanRpc('SELECT public.finish_post_response_intelligence_execution_v1($1, $2, $3, $4) AS value', [id, state, outcome, stage]);
  }

  // CTKL-01 AEA (0220): readiness BEFORE the acquire, as the production consumer asks it - the database answers the source
  // exchange's frontier and the earliest earlier turn of the same user still pending. The production parser decides; anything
  // but exactly one well-formed row is the production transport failure.
  async readiness(userId: string, sessionId: string, sourceTurnId: string): Promise<PostResponseReadiness> {
    const rows = await this.db.asRole<Record<string, unknown>>(
      'service_role',
      'SELECT frontier, pending_predecessor_turn_id FROM public.server_post_response_readiness_v1($1, $2, $3)',
      [userId, sessionId, sourceTurnId],
    );
    const parsed = parsePostResponseReadiness(rows);
    if (!parsed) throw new Error('POST_RESPONSE_DATABASE_UNAVAILABLE');
    return parsed;
  }

  private async booleanRpc(text: string, values: readonly unknown[]): Promise<boolean> {
    const rows = await this.db.asRole<{ value: boolean }>('service_role', text, values);
    return rows[0]?.value === true;
  }
}
