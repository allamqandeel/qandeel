import { Injectable } from '@nestjs/common';
import { MemoryDataApiService } from '../memory/memory-data-api.service';
import { HypothesisServiceRoleApiService } from './hypothesis-service-role-api.service';
import type { HypothesisEvidenceRelianceRow } from './hypothesis-evidence-reliance';
import type { CreateHypothesisInput, EvidenceRole, HypothesisReadingContextRow, ReadingContextQuery, HypothesisRecord, HypothesisStatus, UnifiedReadingContextRow } from './hypothesis.types';
const FIELDS = 'id,user_id,statement,type,domain,scope,origin,status,version,supporting_evidence_ids,contradicting_evidence_ids,competing_hypothesis_ids,assumptions,disconfirming_conditions,created_at,updated_at';
// Reads stay on the authenticated owner-scoped path. Creation goes through the
// narrow server-only database command added by migration 0027: `authenticated`
// holds no INSERT on public.hypotheses any more, so a user token is neither
// used nor usable as Hypothesis creation authority here, and status, version,
// Evidence lists, competitors and both timestamps are derived in the database
// rather than submitted. The Evidence attachment and competition commands are
// unchanged and still run on the caller's identity; the lifecycle transition
// moved to the exact-version, audited migration-0036 boundary below and also
// runs on the caller's identity.
@Injectable()
export class HypothesisRepository {
  constructor(
    private readonly dataApi: MemoryDataApiService,
    private readonly serverAuthority: HypothesisServiceRoleApiService,
  ) {}
  async create(id: string, userId: string, input: CreateHypothesisInput): Promise<HypothesisRecord> {
    const rows = await this.serverAuthority.rpc<HypothesisRecord[]>('server_create_hypothesis_v1', {
      p_user_id: userId, p_hypothesis_id: id, p_statement: input.statement, p_type: input.type,
      p_domain: input.domain, p_scope: input.scope, p_origin: input.origin,
      p_assumptions: input.assumptions ?? [], p_disconfirming_conditions: input.disconfirmingConditions ?? [],
    });
    return rows[0];
  }
  async find(token: string, userId: string, id: string): Promise<HypothesisRecord | undefined> {
    const query = new URLSearchParams({ select: FIELDS, id: `eq.${id}`, user_id: `eq.${userId}`, limit: '1' });
    return (await this.dataApi.request<HypothesisRecord[]>(token, `hypotheses?${query}`))[0];
  }
  listActive(token: string, userId: string, limit: number): Promise<HypothesisRecord[]> {
    const query = new URLSearchParams({ select: FIELDS, user_id: `eq.${userId}`, status: 'in.(CANDIDATE,ACTIVE,SUPPORTED,MIXED,WEAK,REOPENED)', order: 'updated_at.desc,id.asc', limit: String(limit) });
    return this.dataApi.request<HypothesisRecord[]>(token, `hypotheses?${query}`);
  }
  // CTKL-01 (migration 0213): the caller's Readings for one turn of one of their conversations, on the authenticated
  // owner-scoped path; the database derives the caller, refuses another person's Session (42501) and bounds the page.
  // CTKL-01 (migration 0214): the hybrid read v2 - v1's rows exactly when no query is given, plus the Reading-terms and
  // meaning doors and one rank per door. v1 is retired from every client role; this is the one read path.
  // CTKL-01 (migration 0218): v4 - the meaning door is rank-only (the k nearest current Readings, no floor); v3 is retired.
  // CTKL-01 (migration 0227): v5 - no k. The meaning door CONSIDERS the nearest current Readings up to the same door bound as
  // every door and OFFERS on its own only its evidence head (a margin over the person's own similarity distribution for the
  // turn of at least sqrt(2 ln n)), else the nearest alone; each considered row carries its margin and whether it was
  // offered. v4 is retired.
  readReadingContext(token: string, sessionId: string, terms: readonly string[], doorLimit: number, query: ReadingContextQuery | null = null): Promise<HypothesisReadingContextRow[]> {
    return this.dataApi.request<HypothesisReadingContextRow[]>(token, 'rpc/get_my_reading_context_v5', {
      method: 'POST', body: JSON.stringify({
        p_session_id: sessionId, p_terms: terms,
        p_query_embedding: query ? query.embedding : null, p_embedding_model: query ? query.model : null, p_embedding_dimensions: query ? query.dimensions : null,
        p_door_limit: doorLimit,
      }),
    });
  }
  // ISR-01 WP1.7 (migration 0251): the reply's UNIFIED Reading context - the one engine of words, meaning and structure
  // (server_unified_retrieval_v1) - on the authenticated owner-scoped path. It answers only while the caller's retrieval
  // responsibility is ACTIVE (otherwise nothing); the database derives the caller and refuses another person's Session.
  readUnifiedReadingContext(token: string, sessionId: string, terms: readonly string[], limit: number, query: ReadingContextQuery | null = null): Promise<UnifiedReadingContextRow[]> {
    return this.dataApi.request<UnifiedReadingContextRow[]>(token, 'rpc/get_my_unified_reading_context_v1', {
      method: 'POST', body: JSON.stringify({
        p_session_id: sessionId, p_terms: terms,
        p_query_embedding: query ? query.embedding : null, p_embedding_model: query ? query.model : null, p_embedding_dimensions: query ? query.dimensions : null,
        p_limit: limit,
      }),
    });
  }
  // INTEL-TM-01 (migration 0151): the owner's reliance read, on the authenticated owner-scoped path. The database
  // derives the owner from the token and answers only the caller's own ids, each with the version it judged.
  readEvidenceReliance(token: string, hypothesisIds: readonly string[]): Promise<HypothesisEvidenceRelianceRow[]> {
    return this.dataApi.request<HypothesisEvidenceRelianceRow[]>(token, 'rpc/hypothesis_evidence_reliance_v1', { method: 'POST', body: JSON.stringify({ p_hypothesis_ids: hypothesisIds }) });
  }
  // Migration 0036: the exact-version, audited lifecycle transition boundary.
  // The legacy last-writer-wins `transition_hypothesis` RPC holds no
  // application EXECUTE authority any more, so this is the only authenticated
  // transition path. The owner is derived from auth.uid() inside the database
  // and the transition source is forced there; the caller supplies only the
  // target, the exact expected version taken from the owned current
  // Hypothesis, and the requested status. A concurrent mutation between that
  // read and this call fails closed with the canonical stale-version error
  // rather than transitioning the newer Hypothesis.
  async transition(token: string, id: string, expectedVersion: number, status: HypothesisStatus): Promise<HypothesisRecord | undefined> {
    return (await this.dataApi.request<HypothesisRecord[]>(token, 'rpc/transition_hypothesis_v2', { method: 'POST', body: JSON.stringify({ p_hypothesis_id: id, p_expected_version: expectedVersion, p_status: status }) }))[0];
  }
  async attachEvidence(token: string, id: string, evidenceId: string, role: EvidenceRole): Promise<HypothesisRecord | undefined> {
    return (await this.dataApi.request<HypothesisRecord[]>(token, 'rpc/attach_hypothesis_evidence', { method: 'POST', body: JSON.stringify({ p_hypothesis_id: id, p_evidence_id: evidenceId, p_role: role }) }))[0];
  }
  async linkCompetitor(token: string, id: string, competitorId: string): Promise<HypothesisRecord | undefined> {
    return (await this.dataApi.request<HypothesisRecord[]>(token, 'rpc/link_competing_hypotheses', { method: 'POST', body: JSON.stringify({ p_hypothesis_id: id, p_competitor_id: competitorId }) }))[0];
  }
}
