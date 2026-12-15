import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { EvidenceService } from '../memory/evidence.service';
import { canTransitionHypothesis } from './hypothesis-lifecycle';
import { MAX_RELIANCE_READ_IDS, projectEvidenceReliance, reliableOnly, type HypothesisEvidenceChange } from './hypothesis-evidence-reliance';
import { HypothesisRepository } from './hypothesis.repository';
import { HYPOTHESIS_DOMAINS, HYPOTHESIS_ORIGINS, HYPOTHESIS_STATUSES, HYPOTHESIS_TYPES, MAX_ACTIVE_HYPOTHESES, MAX_ASSUMPTIONS, MAX_DISCONFIRMING_CONDITIONS, MAX_READING_CONTEXT_DOOR, MAX_SCOPE_LENGTH, MAX_STATEMENT_LENGTH, MAX_STRUCTURED_TEXT_LENGTH, type CreateHypothesisInput, type EvidenceRole, type HypothesisReadingContextRow, ReadingContextQuery, type HypothesisRecord, type HypothesisStatus, type HypothesisView, type UnifiedReadingContextRow } from './hypothesis.types';

@Injectable()
export class HypothesisService {
  constructor(private readonly repository: HypothesisRepository, private readonly evidence: EvidenceService) {}
  // Creation takes no access token. After migration 0027 the authoritative
  // Hypothesis write is a server-authority command, so a caller credential is
  // never the authority for one; validation is unchanged, and reads and the
  // existing constrained mutation commands keep the owner-scoped
  // authenticated path.
  async create(userId: string, input: CreateHypothesisInput): Promise<HypothesisRecord> {
    return this.repository.create(randomUUID(), userId, this.validateCreate(input));
  }
  async find(userId: string, token: string, id: string): Promise<HypothesisView> {
    const hypothesis = await this.getOwned(userId, token, id);
    const eligible = new Set((await this.evidence.listEligibleForUser(userId, token)).map((item) => item.evidenceId));
    return { ...hypothesis, currentlyEligibleSupportingEvidenceIds: hypothesis.supporting_evidence_ids.filter((item) => eligible.has(item)), currentlyEligibleContradictingEvidenceIds: hypothesis.contradicting_evidence_ids.filter((item) => eligible.has(item)) };
  }
  listActiveForUser(userId: string, token: string): Promise<HypothesisRecord[]> {
    return this.repository.listActive(token, userId, MAX_ACTIVE_HYPOTHESES);
  }
  /**
   * CTKL-01 (D-CTKL-04, migration 0213): the caller's Readings for one turn of one of their conversations - the most
   * recently revised and the ones in the turn's context (bound to one of the Session's topics, or whose evidence carries
   * the turn's terms) - each with its topic's present name and its conversation's day. Read on the caller's own token.
   */
  listReadingContext(token: string, sessionId: string, terms: readonly string[], query: ReadingContextQuery | null = null): Promise<HypothesisReadingContextRow[]> {
    return this.repository.readReadingContext(token, sessionId, terms, MAX_READING_CONTEXT_DOOR, query);
  }
  /** ISR-01 WP1.7 (0251): the reply's unified Reading context, consumer-sized (1..32); nothing unless the caller is ACTIVE. */
  listUnifiedReadingContext(token: string, sessionId: string, terms: readonly string[], limit: number, query: ReadingContextQuery | null = null): Promise<UnifiedReadingContextRow[]> {
    return this.repository.readUnifiedReadingContext(token, sessionId, terms, limit, query);
  }
  /**
   * INTEL-TM-01 (PG-02): the version-pinned reliance of these owned Hypotheses, read after them. Only NONE may be relied
   * on; an item answered for another version, or not answered, is absent and so never usable. A malformed answer throws.
   * CTKL-01 (D-CTKL-04): a grounded reading context may hold more items than the database answers in one read (the
   * recent and the turn's own together, 0213), so the read is paged at the database's bound, each page judged against
   * exactly the items it asked for; the order of the items is never changed by the read.
   */
  async readEvidenceReliance(token: string, hypotheses: readonly HypothesisRecord[]): Promise<ReadonlyMap<string, HypothesisEvidenceChange>> {
    const reliance = new Map<string, HypothesisEvidenceChange>();
    for (let start = 0; start < hypotheses.length; start += MAX_RELIANCE_READ_IDS) {
      const page = hypotheses.slice(start, start + MAX_RELIANCE_READ_IDS);
      for (const [id, change] of projectEvidenceReliance(page, await this.repository.readEvidenceReliance(token, page.map(({ id }) => id)))) reliance.set(id, change);
    }
    return reliance;
  }
  /** INTEL-TM-01: the current Hypotheses QANDEEL may rely on. Every provider-facing reader uses this, never the raw list. */
  async listReliableActiveForUser(userId: string, token: string): Promise<HypothesisRecord[]> {
    const active = await this.listActiveForUser(userId, token);
    if (!Array.isArray(active)) return active;
    return reliableOnly(active, await this.readEvidenceReliance(token, active));
  }
  async transition(userId: string, token: string, id: string, status: HypothesisStatus): Promise<HypothesisRecord> {
    if (!HYPOTHESIS_STATUSES.includes(status)) throw new BadRequestException('Invalid hypothesis status.');
    const current = await this.getOwned(userId, token, id);
    if (!canTransitionHypothesis(current.status, status)) throw new BadRequestException('Invalid hypothesis status transition.');
    // The TypeScript graph above stays the early mirror; the database remains
    // authoritative at mutation time. The owned read supplies the exact
    // expected version, so a concurrent mutation between it and the migration
    // 0036 exact-version command fails closed instead of transitioning the
    // newer Hypothesis. The failure is deliberately not retried against the
    // newer version here.
    return this.requireResult(await this.repository.transition(token, id, current.version, status));
  }
  async attachEvidence(userId: string, token: string, id: string, evidenceId: string, role: EvidenceRole): Promise<HypothesisRecord> {
    const current = await this.getOwned(userId, token, id);
    if (role !== 'SUPPORTING' && role !== 'CONTRADICTING') throw new BadRequestException('Invalid evidence role.');
    if (!(await this.evidence.listEligibleForUser(userId, token)).some((item) => item.evidenceId === evidenceId)) throw new BadRequestException('Evidence is not currently eligible.');
    const own = role === 'SUPPORTING' ? current.supporting_evidence_ids : current.contradicting_evidence_ids;
    const opposite = role === 'SUPPORTING' ? current.contradicting_evidence_ids : current.supporting_evidence_ids;
    if (own.includes(evidenceId)) throw new BadRequestException('Evidence is already attached.');
    if (opposite.includes(evidenceId)) throw new BadRequestException('Evidence cannot have both roles.');
    return this.requireResult(await this.repository.attachEvidence(token, id, evidenceId, role));
  }
  async linkCompetitor(userId: string, token: string, id: string, competitorId: string): Promise<HypothesisRecord> {
    if (id === competitorId) throw new BadRequestException('A hypothesis cannot compete with itself.');
    const [current, competitor] = await Promise.all([this.getOwned(userId, token, id), this.getOwned(userId, token, competitorId)]);
    if (current.competing_hypothesis_ids.includes(competitor.id)) throw new BadRequestException('Hypotheses are already competitors.');
    return this.requireResult(await this.repository.linkCompetitor(token, id, competitor.id));
  }
  private async getOwned(userId: string, token: string, id: string): Promise<HypothesisRecord> {
    const value = await this.repository.find(token, userId, id);
    if (!value || value.user_id !== userId) throw new NotFoundException('Hypothesis not found.');
    return value;
  }
  private requireResult(value: HypothesisRecord | undefined): HypothesisRecord {
    if (!value) throw new NotFoundException('Hypothesis not found.');
    return value;
  }
  private validateCreate(input: CreateHypothesisInput): CreateHypothesisInput {
    if (!HYPOTHESIS_TYPES.includes(input.type)) throw new BadRequestException('Invalid hypothesis type.');
    if (!HYPOTHESIS_DOMAINS.includes(input.domain)) throw new BadRequestException('Invalid hypothesis domain.');
    if (!HYPOTHESIS_ORIGINS.includes(input.origin)) throw new BadRequestException('Invalid hypothesis origin.');
    return { ...input, statement: this.text(input.statement, MAX_STATEMENT_LENGTH, 'statement'), scope: this.text(input.scope, MAX_SCOPE_LENGTH, 'scope'), assumptions: this.list(input.assumptions ?? [], MAX_ASSUMPTIONS, 'assumptions'), disconfirmingConditions: this.list(input.disconfirmingConditions ?? [], MAX_DISCONFIRMING_CONDITIONS, 'disconfirming conditions') };
  }
  private list(values: string[], max: number, name: string): string[] {
    if (!Array.isArray(values) || values.length > max) throw new BadRequestException(`Too many ${name}.`);
    const normalized = values.map((value) => this.text(value, MAX_STRUCTURED_TEXT_LENGTH, name));
    if (new Set(normalized).size !== normalized.length) throw new BadRequestException(`Duplicate ${name}.`);
    return normalized;
  }
  private text(value: string, max: number, name: string): string {
    if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > max) throw new BadRequestException(`Invalid hypothesis ${name}.`);
    return value.trim();
  }
}
