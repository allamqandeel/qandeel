import { Inject, Injectable, Optional } from '@nestjs/common';
import { EvidenceService } from '../memory/evidence.service';
import { ConfidenceRepository, MAX_BULK_CONFIDENCE_ROWS } from './confidence.repository';
import { CONFIDENCE_MISSING_INFORMATION_CODES, CONFIDENCE_POLICY_VERSION, type ConfidenceEvaluationRecord } from './confidence.types';
import { HypothesisService } from './hypothesis.service';
import { DISCUSSION_FOCUS_WINDOW_MS, HypothesisUserSignalRepository, type HypothesisDiscussionFocusRow } from './hypothesis-user-signal.repository';
import { HYPOTHESIS_DOMAINS, HYPOTHESIS_ORIGINS, HYPOTHESIS_STATUSES, HYPOTHESIS_TYPES, MAX_ACTIVE_HYPOTHESES, MAX_ASSUMPTIONS, MAX_DISCONFIRMING_CONDITIONS, MAX_EVIDENCE_LINKS_PER_ROLE, MAX_READING_CONTEXT_CANDIDATES, MAX_SCOPE_LENGTH, MAX_STATEMENT_LENGTH, MAX_STRUCTURED_TEXT_LENGTH, type HypothesisReadingContextRow, type HypothesisRecord } from './hypothesis.types';
import { READING_RANK_COLUMNS, fusedOrder, readingDoorsOf } from './reading-rank-fusion';
import { reliableOnly } from './hypothesis-evidence-reliance';
import { HYPOTHESIS_REASONING_CONTEXT_CONTRACT_VERSION, HypothesisReasoningInvariantError, MAX_HYPOTHESIS_CONTEXT_STRING_CHARS, MAX_MODEL_HYPOTHESES, type HypothesisReasoningContextResult, type HypothesisReasoningItem, type HypothesisReasoningTurn } from './hypothesis-reasoning-context.types';
import { MAX_RETRIEVAL_QUERY_TERMS, memoryRetrievalTerms } from '../memory/memory-retrieval-terms';
import { READING_QUERY_EMBEDDING, type ReadingQueryEmbedding, type ReadingQueryOutcome } from './reading-query-embedding';

@Injectable()
export class HypothesisReasoningContextService {
  constructor(
    private readonly hypotheses: HypothesisService, private readonly evidence: EvidenceService, private readonly confidence: ConfidenceRepository,
    // W3-MEGA-U: the reader's own explicit Understanding signals. Absent only where a caller composes the service
    // without the Hypothesis module (unit tests); the module always provides it.
    @Optional() private readonly signals?: HypothesisUserSignalRepository,
    // CTKL-01 (0214): the turn's meaning-door query. Absent (null) unless READING_EMBEDDINGS=openai; it never throws.
    @Optional() @Inject(READING_QUERY_EMBEDDING) private readonly queryEmbedding?: ReadingQueryEmbedding | null,
  ) {}

  async build(userId: string, token: string, turn?: HypothesisReasoningTurn): Promise<HypothesisReasoningContextResult> {
    // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (D-CTKL-04, migration 0213): given the turn, the candidates are the caller's Readings
    // for THIS turn of THIS conversation - the most recently revised ones and the ones in the turn's context (bound to one
    // of the Session's topics, or whose evidence carries the words just said), the latter first - each with the day it
    // was formed and last revised, its topic's present name and its conversation's day, so the reply never mistakes a
    // Reading's own dates for the dates of what it is about. The database selects; nothing is weighed here; WHY a row was
    // selected is kept as the result's diagnostics, not shown to the model (D-CTKL-09). Without a turn (a caller with no
    // Session), the unchanged current list.
    // CTKL-01 (0214): the turn's words are also embedded once, when an embedder is configured, to open the meaning door; a
    // failure of any kind keeps the lexical doors exactly as they were (DEGRADED), never another model.
    const meaning: ReadingQueryOutcome | null = turn === undefined || !this.queryEmbedding ? null : await this.queryEmbedding.embedQuery(turn.content);
    const grounded = turn === undefined ? null
      : await this.hypotheses.listReadingContext(token, turn.sessionId, termsOf(turn.content), meaning?.state === 'QUERIED' ? meaning.query : null);
    if (grounded !== null && (!Array.isArray(grounded) || grounded.length > MAX_READING_CONTEXT_CANDIDATES)) this.reject();
    // CTKL-01 (0214): a grounded context's candidates are the database's rows in the FUSED order of their doors
    // (reading-rank-fusion: reciprocal rank fusion of the database's own ranks) - no door holds reserved slots and no fixed
    // share is kept for any; a Reading found by several doors rises. Every priority below is unchanged.
    const candidates: HypothesisRecord[] = grounded ? fusedOrder(grounded) : await this.hypotheses.listActiveForUser(userId, token);
    if (!Array.isArray(candidates) || candidates.length > (grounded ? MAX_READING_CONTEXT_CANDIDATES : MAX_ACTIVE_HYPOTHESES)) this.reject();
    if (candidates.length === 0) return { coverageState: 'EMPTY', candidateHypothesisCount: 0 };
    candidates.forEach((value) => this.validateHypothesis(value, userId));
    if (grounded) grounded.forEach((value) => this.validateGrounding(value));
    const [reliance, eligibleEvidence, evaluations, focus, underReview] = await Promise.all([
      // INTEL-TM-01 (PG-02): read after the list and pinned to its versions. An item QANDEEL may not rely on — linked to
      // forgotten, disabled or corrected information, or left with no eligible support — never reaches the model: not
      // as an ordinary item, not as the reader's discussed item and not as a contested one. A failed read omits the
      // whole context, exactly like every other read here.
      this.hypotheses.readEvidenceReliance(token, candidates),
      this.evidence.listEligibleForUser(userId, token),
      // CTKL-01: paged at the confidence read's own bound - a grounded context may hold more candidates than one read
      // answers (0213: 48; 0214: 80), and one over-long read used to fail the whole context closed.
      this.readExactConfidence(token, userId, candidates),
      this.signals ? this.signals.readOpenDiscussionFocus(token, userId) : Promise.resolve(null),
      // U3 (PG-01): the reader's explicit disagreements. A contested interpretation is never offered as uncontested.
      this.signals ? this.signals.listUnderReview(token, userId, candidates.map(({ id }) => id)) : Promise.resolve(new Set<string>()),
    ]);
    const reliable = reliableOnly(candidates, reliance);
    if (reliable.length === 0) return { coverageState: 'EMPTY', candidateHypothesisCount: 0 };
    // W3-MEGA-U U2: the ONE item the reader explicitly chose, from QANDEEL Understanding, to talk about — while its
    // focus is open and recent — is marked and offered first. W3-CORR-U (U-5): every other item the reader explicitly
    // disagreed with and is still under review comes next, ahead of ordinary items, so an active contest never gives
    // way to an ordinary item under the model bound. Both groups are the reader's own explicit acts, not a relevance
    // ranking (that remains QAN-BL-CTX-01): within each group, and for every other item, the repository order is kept.
    const discussedId = this.discussedHypothesisId(focus, reliable);
    const ordered = [
      ...reliable.filter(({ id }) => id === discussedId),
      ...reliable.filter(({ id }) => id !== discussedId && underReview.has(id)),
      ...reliable.filter(({ id }) => id !== discussedId && !underReview.has(id)),
    ];
    const eligibleIds = new Set(eligibleEvidence.map(({ evidenceId }) => evidenceId));
    if (!Array.isArray(evaluations)) this.reject();
    const evaluationsByTarget = new Map<string, ConfidenceEvaluationRecord>();
    for (const evaluation of evaluations) {
      const target = candidates.find(({ id }) => id === evaluation.target_id);
      if (!target) this.reject();
      this.validateConfidence(evaluation, userId, target);
      if (!evaluationsByTarget.has(evaluation.target_id)) evaluationsByTarget.set(evaluation.target_id, evaluation);
    }
    const included: HypothesisReasoningItem[] = [];
    const includedIds = new Set<string>();
    let chars = 0;
    for (const candidate of ordered) {
      if (included.length === MAX_MODEL_HYPOTHESES) break;
      this.validateLinks(candidate);
      const evaluation = evaluationsByTarget.get(candidate.id);
      const item: HypothesisReasoningItem = {
        statement: candidate.statement, type: candidate.type, domain: candidate.domain, scope: candidate.scope,
        origin: candidate.origin, status: candidate.status, hypothesisVersion: candidate.version,
        currentlyEligibleSupportingEvidenceCount: candidate.supporting_evidence_ids.filter((id) => eligibleIds.has(id)).length,
        currentlyEligibleContradictingEvidenceCount: candidate.contradicting_evidence_ids.filter((id) => eligibleIds.has(id)).length,
        assumptions: [...candidate.assumptions], disconfirmingConditions: [...candidate.disconfirming_conditions],
        confidence: evaluation ? {
          state: 'EXACT_CURRENT_VERSION_EVALUATED', targetVersion: evaluation.target_version,
          numericScore: null, confidenceBand: null, calibrationState: 'UNCALIBRATED', stability: 'UNASSESSED',
          missingInformationCodes: [...evaluation.missing_information_codes], policyVersion: evaluation.policy_version,
        } : { state: 'NOT_EVALUATED_FOR_CURRENT_VERSION', targetVersion: candidate.version },
        ...(candidate.id === discussedId ? { userDiscussion: 'OPENED_FROM_UNDERSTANDING' as const } : {}),
        ...(underReview.has(candidate.id) ? { userContest: 'UNDER_REVIEW' as const } : {}),
        ...(grounded ? groundingFacets(candidate as HypothesisReadingContextRow) : {}),
      };
      const itemChars = stringCharacterCount(item);
      if (chars + itemChars > MAX_HYPOTHESIS_CONTEXT_STRING_CHARS) break;
      included.push(item); includedIds.add(candidate.id); chars += itemChars;
    }
    if (included.length === 0) this.reject();
    return { coverageState: 'AVAILABLE', context: {
      contractVersion: HYPOTHESIS_REASONING_CONTEXT_CONTRACT_VERSION,
      source: 'QANDEEL_HYPOTHESIS_REASONING_CONTEXT', coverageState: 'AVAILABLE',
      candidateHypothesisCount: reliable.length, includedHypothesisCount: included.length,
      truncated: included.length < reliable.length, hypotheses: included,
      ...(grounded ? { today: dayOf(new Date().toISOString()), timeZone: 'UTC' as const } : {}),
    },
    // D-CTKL-09: why each candidate was selected stays beside the context, never inside it (the model is handed `context`).
    ...(grounded ? { selection: diagnostics(grounded, candidates, includedIds), meaningDoor: meaning === null ? 'OFF' as const : meaning.state } : {}) };
  }

  /** The exact-version confidence of every candidate, read in pages of the repository's own bound, each page judged. */
  private async readExactConfidence(token: string, userId: string, candidates: readonly HypothesisRecord[]) {
    const evaluations = [];
    for (let start = 0; start < candidates.length; start += MAX_ACTIVE_HYPOTHESES) {
      const page = candidates.slice(start, start + MAX_ACTIVE_HYPOTHESES);
      const rows = await this.confidence.listExactVersionsForTargets(token, userId, page.map(({ id, version }) => ({ id, version })));
      if (!Array.isArray(rows) || rows.length >= MAX_BULK_CONFIDENCE_ROWS) this.reject();
      evaluations.push(...rows);
    }
    return evaluations;
  }

  /** CTKL-01: the grounding columns of a reading-context row - the database's own, refused whole when malformed. */
  private validateGrounding(value: HypothesisReadingContextRow): void {
    if (!READING_SELECTIONS.has(value.selection) || !Number.isFinite(Date.parse(value.created_at)) || !Number.isFinite(Date.parse(value.updated_at)) ||
      (value.topic_thread_id !== null && typeof value.topic_thread_id !== 'string') || (value.topic_name !== null && !validText(value.topic_name, MAX_STATEMENT_LENGTH)) ||
      (value.conversation_started_on !== null && !DAY.test(String(value.conversation_started_on))) ||
      READING_RANK_COLUMNS.some((column) => value[column] !== null && (!Number.isSafeInteger(value[column]) || (value[column] as number) < 1))) this.reject();
  }

  private validateHypothesis(value: HypothesisRecord, userId: string): void {
    const active = HYPOTHESIS_STATUSES.slice(0, 5).concat('REOPENED' as never);
    if (value.user_id !== userId || typeof value.id !== 'string' || !Number.isSafeInteger(value.version) || value.version < 1 ||
      !HYPOTHESIS_TYPES.includes(value.type) || !HYPOTHESIS_DOMAINS.includes(value.domain) || !HYPOTHESIS_ORIGINS.includes(value.origin) || !active.includes(value.status) ||
      !validText(value.statement, MAX_STATEMENT_LENGTH) || !validText(value.scope, MAX_SCOPE_LENGTH) ||
      !validStringList(value.assumptions, MAX_ASSUMPTIONS, MAX_STRUCTURED_TEXT_LENGTH) || !validStringList(value.disconfirming_conditions, MAX_DISCONFIRMING_CONDITIONS, MAX_STRUCTURED_TEXT_LENGTH)) this.reject();
  }
  private validateLinks(value: HypothesisRecord): void {
    const support = value.supporting_evidence_ids, contradict = value.contradicting_evidence_ids;
    if (!validIds(support, MAX_EVIDENCE_LINKS_PER_ROLE) || !validIds(contradict, MAX_EVIDENCE_LINKS_PER_ROLE) || support.some((id) => contradict.includes(id))) this.reject();
  }
  private validateConfidence(value: ConfidenceEvaluationRecord, userId: string, target: HypothesisRecord): void {
    if (value.user_id !== userId || value.target_id !== target.id || value.target_type !== 'HYPOTHESIS' || value.target_version !== target.version ||
      !Number.isSafeInteger(value.version) || value.version < 1 || value.lifecycle_state !== 'EVALUATED' || value.numeric_score !== null || value.confidence_band !== null ||
      value.calibration_state !== 'UNCALIBRATED' || value.stability !== 'UNASSESSED' || value.policy_version !== CONFIDENCE_POLICY_VERSION || value.provenance !== 'QANDEEL_CONFIDENCE_RUNTIME' ||
      !validIds(value.supporting_evidence_ids, MAX_EVIDENCE_LINKS_PER_ROLE) || !validIds(value.contradicting_evidence_ids, MAX_EVIDENCE_LINKS_PER_ROLE) ||
      value.supporting_evidence_ids.some((id) => value.contradicting_evidence_ids.includes(id)) ||
      !validStringList(value.assumptions, MAX_ASSUMPTIONS, MAX_STRUCTURED_TEXT_LENGTH) || !validIds(value.alternative_hypothesis_ids, 16) ||
      !Array.isArray(value.missing_information_codes) || new Set(value.missing_information_codes).size !== value.missing_information_codes.length ||
      value.missing_information_codes.some((code) => !CONFIDENCE_MISSING_INFORMATION_CODES.includes(code))) this.reject();
  }
  private discussedHypothesisId(focus: HypothesisDiscussionFocusRow | null, candidates: readonly HypothesisRecord[]): string | null {
    if (focus === null) return null;
    const openedAt = typeof focus.opened_at === 'string' ? Date.parse(focus.opened_at) : Number.NaN;
    if (typeof focus.hypothesis_id !== 'string' || !Number.isSafeInteger(focus.hypothesis_version) || focus.hypothesis_version < 1 ||
      !Number.isFinite(openedAt)) this.reject();
    if (Date.now() - openedAt > DISCUSSION_FOCUS_WINDOW_MS) return null;
    // R2: the reader chose the EXACT revision they saw. Once that item has advanced, the focus names an interpretation
    // that is no longer current, so it marks nothing — it is never silently moved onto the newer version here. The one
    // lawful move is the database's own (W3-CORR-U, migration 0134): the reader's disagreement re-binds their open focus
    // to the re-evaluated version inside the same transaction, so the exact match below still holds after it.
    return candidates.some(({ id, version }) => id === focus.hypothesis_id && version === focus.hypothesis_version)
      ? focus.hypothesis_id : null;
  }
  private reject(): never { throw new HypothesisReasoningInvariantError(); }
}

/** CTKL-01: the words of the turn, as the Memory index tokenizes them (0171) - the one tokenizer of retrieval terms. */
const termsOf = (content: string): string[] => memoryRetrievalTerms(content).slice(0, MAX_RETRIEVAL_QUERY_TERMS);
const READING_SELECTIONS: ReadonlySet<string> = new Set(['RECENT', 'TOPIC_CONTINUITY', 'EVIDENCE_TERMS', 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS', 'READING_TERMS', 'MEANING']);
/** D-CTKL-09: why each candidate is here (its kind, its doors, its place in the fused order) stays beside the context. */
function diagnostics(rows: readonly HypothesisReadingContextRow[], fused: readonly HypothesisRecord[], includedIds: ReadonlySet<string>) {
  const place = new Map(fused.map((row, i) => [row.id, i + 1]));
  return rows.map((row) => ({ hypothesisId: row.id, selectedBy: row.selection, included: includedIds.has(row.id), retrievedBy: readingDoorsOf(row), fusedRank: place.get(row.id) as number }));
}
const DAY = /^\d{4}-\d{2}-\d{2}$/u;
/** The calendar day (UTC) of an instant: the only grain the model is given, never a time. */
const dayOf = (instant: string): string => new Date(instant).toISOString().slice(0, 10);
function groundingFacets(row: HypothesisReadingContextRow): Pick<HypothesisReasoningItem, 'formedOn' | 'lastRevisedOn' | 'topic' | 'fromConversationOn'> {
  return { formedOn: dayOf(row.created_at), lastRevisedOn: dayOf(row.updated_at), topic: row.topic_name, fromConversationOn: row.conversation_started_on };
}
function validText(value: unknown, max: number): value is string { return typeof value === 'string' && value.length > 0 && value.trim() === value && [...value].length <= max; }
function validStringList(value: unknown, maxItems: number, maxChars: number): value is string[] { return Array.isArray(value) && value.length <= maxItems && new Set(value).size === value.length && value.every((item) => validText(item, maxChars)); }
function validIds(value: unknown, max: number): value is string[] { return Array.isArray(value) && value.length <= max && new Set(value).size === value.length && value.every((id) => typeof id === 'string' && id.length > 0); }
function stringCharacterCount(value: HypothesisReasoningItem): number { return [value.statement, value.type, value.domain, value.scope, value.origin, value.status, ...value.assumptions, ...value.disconfirmingConditions, value.confidence.state, ...[value.topic, value.formedOn, value.lastRevisedOn, value.fromConversationOn].filter((text): text is string => typeof text === 'string'), ...(value.confidence.state === 'EXACT_CURRENT_VERSION_EVALUATED' ? [value.confidence.calibrationState, value.confidence.stability, value.confidence.policyVersion, ...value.confidence.missingInformationCodes] : [])].reduce((sum, text) => sum + [...text].length, 0); }
