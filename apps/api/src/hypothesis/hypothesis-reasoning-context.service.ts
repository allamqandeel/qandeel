import { Inject, Injectable, Optional } from '@nestjs/common';
import { EvidenceService } from '../memory/evidence.service';
import { ConfidenceRepository, MAX_BULK_CONFIDENCE_ROWS } from './confidence.repository';
import { CONFIDENCE_MISSING_INFORMATION_CODES, CONFIDENCE_POLICY_VERSION, type ConfidenceEvaluationRecord } from './confidence.types';
import { HypothesisService } from './hypothesis.service';
import { DISCUSSION_FOCUS_WINDOW_MS, HypothesisUserSignalRepository, type HypothesisDiscussionFocusRow } from './hypothesis-user-signal.repository';
import { HYPOTHESIS_DOMAINS, HYPOTHESIS_ORIGINS, HYPOTHESIS_READING_DOORS, HYPOTHESIS_STATUSES, HYPOTHESIS_TYPES, MAX_ACTIVE_HYPOTHESES, MAX_ASSUMPTIONS, MAX_DISCONFIRMING_CONDITIONS, MAX_EVIDENCE_LINKS_PER_ROLE, MAX_READING_CONTEXT_CANDIDATES, MAX_READING_CONTEXT_DOOR, MAX_SCOPE_LENGTH, MAX_STATEMENT_LENGTH, MAX_STRUCTURED_TEXT_LENGTH, type HypothesisReadingContextRow, type HypothesisRecord } from './hypothesis.types';
import { READING_RANK_COLUMNS, fusedOrder, readingDoorsOf } from './reading-rank-fusion';
import { DEFAULT_READING_CONTEXT_BUDGETS, READING_CONTEXT_BUDGETS, readingContextLimitTokens, type ReadingContextBudgets } from './reading-context-budget';
import { hypothesisContextItemBytes, hypothesisContextItemTokenUnits, hypothesisRecommendationFixedBytes, hypothesisRecommendationFixedTokenUnits } from '../model-router/model-router.types';
import { INPUT_TOKEN_ESTIMATE_SCALE, tokensFromUnits } from '../model-router/input-token-estimate';
import { HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES } from '../intelligence-runtime/integrated-context-budget-contract';
import { reliableOnly } from './hypothesis-evidence-reliance';
import { normalizeReadingText } from './reading-text';
import { HYPOTHESIS_REASONING_CONTEXT_CONTRACT_VERSION, HypothesisReasoningInvariantError, type HypothesisReadingOutcome, type HypothesisReasoningContextResult, type HypothesisReasoningItem, type HypothesisReasoningTurn } from './hypothesis-reasoning-context.types';
import { MAX_RETRIEVAL_QUERY_TERMS, memoryQueryTerms, memoryRetrievalTerms } from '../memory/memory-retrieval-terms';
import { READING_QUERY_EMBEDDING, type ReadingQueryEmbedding, type ReadingQueryOutcome } from './reading-query-embedding';
import { validTimeZone } from '../activity/activity.service';
import { MAX_UNIFIED_RETRIEVAL_LIMIT, REPLY_RETRIEVAL_RESPONSIBILITY, UnifiedRetrievalService, type ReplyRetrievalMode } from './unified-retrieval.service';
import type { HypothesisReadingDoor, HypothesisReadingSelection, UnifiedReadingContextRow } from './hypothesis.types';

/** ISR-01 Stage 4 (D2): how many of the person's Memories one turn's unified search may name to the Memory read. */
export const MEMORY_MEANING_CANDIDATE_LIMIT = 16;

/** ISR-01 Stage 4 (D2): the turn's ONE query outcome and what the unified search found of the person's Memories with it. */
export interface TurnKnowledgeQuery {
  /** The turn's words embedded ONCE (null: no embedder configured). The Reading read uses it in place of its own. */
  readonly query: Promise<ReadingQueryOutcome | null>;
  /** Ids only, in the search's own rank order. Never rejects: any failure is an empty list. */
  readonly memoryIds: Promise<readonly string[]>;
}

@Injectable()
export class HypothesisReasoningContextService {
  constructor(
    private readonly hypotheses: HypothesisService, private readonly evidence: EvidenceService, private readonly confidence: ConfidenceRepository,
    // W3-MEGA-U: the reader's own explicit Understanding signals. Absent only where a caller composes the service
    // without the Hypothesis module (unit tests); the module always provides it.
    @Optional() private readonly signals?: HypothesisUserSignalRepository,
    // CTKL-01 (0214): the turn's meaning-door query. Absent (null) unless READING_EMBEDDINGS=openai; it never throws.
    @Optional() @Inject(READING_QUERY_EMBEDDING) private readonly queryEmbedding?: ReadingQueryEmbedding | null,
    // CTKL-01 (0215): the roles' token budgets; the provisional defaults when a caller composes without the module.
    @Optional() @Inject(READING_CONTEXT_BUDGETS) private readonly budgets?: ReadingContextBudgets,
    // ISR-01 WP1.7 (0251): the unified retrieval - the reply's Reading context under ACTIVE only. Absent where a caller
    // composes the service without the module (the present read, exactly as before).
    @Optional() private readonly unified?: UnifiedRetrievalService,
  ) {}

  /**
   * ISR-01 ARC 1 G2 Closure (Final PO Decisions §3): `analysedKnowledge` is the foreground gatherer's one gate - whether the
   * cognitive-analysis consent in force names the REPLY provider in use (0257). The context is assembled exactly as before,
   * beside that answer (no serial stage); when the answer is not a yes (not covered, or no answer: fail-closed), nothing of
   * it is supplied - the result is the NOT_COVERED door, an empty context - and a failure of the assembly cannot fail the
   * turn (nothing of it would be supplied). The reply itself goes on. Absent (no gate composed): unchanged.
   */
  async build(userId: string, token: string, turn?: HypothesisReasoningTurn, analysedKnowledge?: Promise<boolean>,
    sharedQuery?: Promise<ReadingQueryOutcome | null>): Promise<HypothesisReasoningContextResult> {
    if (analysedKnowledge === undefined) return this.assemble(userId, token, turn, sharedQuery);
    const [assembled, covered] = await Promise.allSettled([this.assemble(userId, token, turn, sharedQuery), analysedKnowledge]);
    if (covered.status === 'fulfilled' && covered.value === true) {
      if (assembled.status === 'rejected') throw assembled.reason;
      return assembled.value;
    }
    return { coverageState: 'EMPTY', candidateHypothesisCount: 0, meaningDoor: 'NOT_COVERED' };
  }

  /**
   * ISR-01 Stage 4 (D2) - THE TURN'S ONE QUERY, SHARED. Started once by the foreground gatherer and handed to both source
   * reads: this service's own Reading read (`build`'s sharedQuery, in place of embedding the turn's words itself) and the
   * Memory read, which receives the ids of the person's Memories the SAME unified search found with it (words, meaning and
   * structure in one read: server_unified_retrieval_v1, kinds MEMORY_ITEM, as the reply's RETRIEVAL consumer). A turn
   * still embeds its words at most once, and there is no second engine. Ids only: the Memory read serves them through its
   * own fences. The database answers only under the person's ACTIVE retrieval mode (SHADOW supplies nothing); any failure
   * is an empty list. Undefined where the unified retrieval is not composed: the caller then reads exactly as before.
   */
  turnKnowledge(userId: string, turn: HypothesisReasoningTurn): TurnKnowledgeQuery | undefined {
    const unified = this.unified;
    if (!unified) return undefined;
    const query: Promise<ReadingQueryOutcome | null> = this.queryEmbedding ? this.queryEmbedding.embedQuery(turn.content) : Promise.resolve(null);
    const memoryIds = query.then((outcome) => unified.search({
      userId, responsibility: REPLY_RETRIEVAL_RESPONSIBILITY, text: turn.content, limit: MEMORY_MEANING_CANDIDATE_LIMIT, kinds: ['MEMORY_ITEM'],
      anchorSessionId: turn.sessionId, query: outcome, activeOnly: true,
    })).then((result) => result.candidates.map((candidate) => candidate.itemId), () => [] as string[]);
    return { query, memoryIds };
  }

  private async assemble(userId: string, token: string, turn?: HypothesisReasoningTurn, sharedQuery?: Promise<ReadingQueryOutcome | null>): Promise<HypothesisReasoningContextResult> {
    // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (D-CTKL-04, migration 0213): given the turn, the candidates are the caller's Readings
    // for THIS turn of THIS conversation - the most recently revised ones and the ones in the turn's context (bound to one
    // of the Session's topics, or whose evidence carries the words just said), the latter first - each with the day it
    // was formed and last revised, its topic's present name and its conversation's day, so the reply never mistakes a
    // Reading's own dates for the dates of what it is about. The database selects; nothing is weighed here; WHY a row was
    // selected is kept as the result's diagnostics, not shown to the model (D-CTKL-09). Without a turn (a caller with no
    // Session), the unchanged current list.
    // CTKL-01 (0214): the turn's words are also embedded once, when an embedder is configured, to open the meaning door; a
    // failure of any kind keeps the lexical doors exactly as they were (DEGRADED), never another model.
    // ISR-01 WP1.7 (0251) - ONE ENGINE per person: the person's retrieval mode (read beside the turn's embedding, never after
    // it) chooses the read. ACTIVE: the unified search (get_my_unified_reading_context_v1) INSTEAD of v5, in its own rank
    // order. LEGACY, HELD (DEC-10: reading correct, permitted knowledge continues), SHADOW and an unreadable mode: v5 exactly
    // as before; SHADOW also records, off the reply path, what the unified search would have supplied (never supplied).
    const retrieval: Promise<ReplyRetrievalMode> | null = turn === undefined || !this.unified ? null : this.unified.replyRetrievalMode(userId);
    // ISR-01 Stage 4 (D2): the gatherer's shared outcome, when it started one for this turn, is THIS turn's embedding - used
    // as given, nothing is embedded again here. Without one: exactly as before.
    const meaning: ReadingQueryOutcome | null = turn === undefined ? null
      : sharedQuery !== undefined ? await sharedQuery
        : !this.queryEmbedding ? null : await this.queryEmbedding.embedQuery(turn.content);
    const mode: ReplyRetrievalMode = retrieval === null ? 'LEGACY' : await retrieval;
    // ISR-01 DEC-16 (0259): under ACTIVE the read is RETRIEVAL's decision - recorded (content-free) when it answers, recorded
    // as RETRIEVAL's failure when it throws (the error itself is unchanged).
    const unified = turn === undefined || mode !== 'ACTIVE' ? null
      : await this.hypotheses.listUnifiedReadingContext(token, turn.sessionId, unifiedTermsOf(turn.content), MAX_UNIFIED_RETRIEVAL_LIMIT,
        meaning?.state === 'QUERIED' ? meaning.query : null).catch((error: unknown) => {
        if (this.unified) void this.unified.recordReplyFailure(userId, turn.sessionId);
        throw error;
      });
    if (unified !== null && (!Array.isArray(unified) || unified.length > MAX_UNIFIED_RETRIEVAL_LIMIT)) this.reject();
    if (unified !== null && turn !== undefined && this.unified) void this.unified.recordReplyActive(userId, turn.sessionId, unified.map(({ id }) => id));
    const grounded = turn === undefined || unified !== null ? null
      : await this.hypotheses.listReadingContext(token, turn.sessionId, termsOf(turn.content), meaning?.state === 'QUERIED' ? meaning.query : null);
    if (grounded !== null && (!Array.isArray(grounded) || grounded.length > MAX_READING_CONTEXT_CANDIDATES)) this.reject();
    if (mode === 'SHADOW' && turn !== undefined && grounded !== null && this.unified) {
      void this.unified.recordReplyShadow(userId, turn.sessionId, turn.content, meaning, grounded.map(({ id }) => id));
    }
    // CTKL-01 (0214): a grounded context's candidates are the database's rows in the FUSED order of their doors
    // (reading-rank-fusion: reciprocal rank fusion of the database's own ranks) - no door holds reserved slots and no fixed
    // share is kept for any; a Reading found by several doors rises. Every priority below is unchanged.
    // CTKL-01 (0227) - candidate breadth is not the number supplied. The meaning door CONSIDERS the person's nearest current
    // Readings up to the door bound every door has; it OFFERS on its own only its evidence head - the Readings whose
    // similarity stands at least sqrt(2 ln n) of the person's own standard deviations above the person's own centre for
    // this turn (the universal threshold: the asymptotic upper envelope of the maximum of n Gaussian background draws - a
    // heuristic for non-Gaussian similarities whose background contains the relevant Readings themselves; chosen because at
    // the calibration corpus's n = 170 it coincides with the per-turn rule fitted on its TRAIN split, record §18.3) - and,
    // when none does, its single nearest. A considered Reading it does not offer is a row only when another
    // door brings it, and it then carries no meaning rank into the fusion (reading-rank-fusion: the door takes part with what it
    // offers, the TASK 6 product-outcome correction; its rank stays in the diagnostics). So relevance evidence decides
    // candidacy (the doors), and the token budget below decides how much of it is sent - no k, no fixed share, no floor.
    // ISR-01 (0251): the unified rows keep the engine's own order (no fusion: one engine, one ranking).
    const listed: HypothesisRecord[] = unified ? [...unified] : grounded ? fusedOrder(grounded) : await this.hypotheses.listActiveForUser(userId, token);
    // INTEL-31: a stored Reading is read through the one text rule (reading-text.ts) before the strict checks below, so a
    // statement stored with a surrounding space is not a malformed item; the stored row is unchanged.
    const candidates: HypothesisRecord[] = Array.isArray(listed) ? listed.map((value) => normalizeReadingText(value)) : listed;
    if (!Array.isArray(candidates) || candidates.length > (unified ? MAX_UNIFIED_RETRIEVAL_LIMIT : grounded ? MAX_READING_CONTEXT_CANDIDATES : MAX_ACTIVE_HYPOTHESES)) this.reject();
    if (candidates.length === 0) return { coverageState: 'EMPTY', candidateHypothesisCount: 0 };
    candidates.forEach((value) => this.validateHypothesis(value, userId));
    if (grounded) grounded.forEach((value) => this.validateGrounding(value));
    if (unified) unified.forEach((value, i) => this.validateUnified(value, i));
    // 0227's contract, held here too: a Reading that ONLY the meaning door brought is one it offered. A merely considered
    // Reading arriving alone would be the breadth leaking into the reply (sixty-four unrelated Readings for an unrelated
    // turn), so the read is refused whole, like any other malformed answer.
    if (grounded && grounded.some((row) => row.meaning_offered === false && readingDoorsOf(row).every((door) => door === 'MEANING'))) this.reject();
    const [reliance, eligibleEvidence, evaluations, focus, underReview] = await Promise.all([
      // INTEL-TM-01 (PG-02): read after the list and pinned to its versions. An item ANDEEL may not rely on — linked to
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
    // W3-MEGA-U U2: the ONE item the reader explicitly chose, from ANDEEL Understanding, to talk about — while its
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
    // CTKL-01 Adaptive Knowledge Context (0215): the role's budget is spent on the items in priority order, each counted
    // exactly as the request carries it (the rendered, escaped package the integrated assembler measures); the budget ends
    // the list, not a count, and a context built within it is never omitted whole by the atomic slice. A statement already
    // included is not sent twice. Every candidate here is one the database's doors found for THIS turn.
    // QIR-004 Amendment A3: the budget is ESTIMATED TOKENS (the assembler's admission unit), and the slice's byte resource
    // ceiling is held too, so the assembler can never omit what was built here.
    const role = turn?.role ?? 'REPLY';
    const tokens = (this.budgets ?? DEFAULT_READING_CONTEXT_BUDGETS)[role];
    const limitTokens = readingContextLimitTokens(tokens);
    const limitUnits = limitTokens * INPUT_TOKEN_ESTIMATE_SCALE;
    const limitBytes = HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES;
    const included: HypothesisReasoningItem[] = [];
    const includedIds = new Set<string>();
    const outcomes = new Map<string, HypothesisReadingOutcome>(candidates.filter((candidate) => !reliable.includes(candidate)).map(({ id }) => [id, 'WITHHELD']));
    const statements = new Set<string>();
    // D-CTKL-05: one clock per context - the person's zone when their phone sent a valid IANA zone, else UTC, stated. `today`
    // is server time read in that zone; `formedOn` / `lastRevisedOn` are the stored UTC instants read in the same zone.
    const timeZone = validTimeZone(turn?.timeZone) ?? 'UTC';
    const dayOf = dayIn(timeZone);
    const today = grounded || unified ? { today: dayOf(new Date()), timeZone } : {};
    // The envelope at its longest (every count at its largest, 'false' over 'true'): an upper bound of the one returned.
    const longest = { contractVersion: HYPOTHESIS_REASONING_CONTEXT_CONTRACT_VERSION, source: 'ANDEEL_HYPOTHESIS_REASONING_CONTEXT' as const,
      coverageState: 'AVAILABLE' as const, candidateHypothesisCount: reliable.length, includedHypothesisCount: reliable.length, truncated: false, hypotheses: [], ...today };
    let usedUnits = hypothesisRecommendationFixedTokenUnits(longest);
    let usedBytes = hypothesisRecommendationFixedBytes(longest);
    for (const candidate of ordered) {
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
        ...(grounded || unified ? groundingFacets(candidate as HypothesisReadingContextRow | UnifiedReadingContextRow, dayOf) : {}),
      };
      const statement = sameStatement(candidate.statement);
      if (statements.has(statement)) { outcomes.set(candidate.id, 'REDUNDANT'); continue; }
      const itemUnits = hypothesisContextItemTokenUnits(item);
      const itemBytes = hypothesisContextItemBytes(item);
      if (usedUnits + itemUnits > limitUnits || usedBytes + itemBytes > limitBytes) break;
      included.push(item); includedIds.add(candidate.id); statements.add(statement); outcomes.set(candidate.id, 'INCLUDED'); usedUnits += itemUnits; usedBytes += itemBytes;
    }
    for (const { id } of candidates) if (!outcomes.has(id)) outcomes.set(id, 'BUDGET');
    // Not even the first item fits the role's budget: the reply goes without this context rather than with a cut item.
    if (included.length === 0) return { coverageState: 'EMPTY', candidateHypothesisCount: 0 };
    return { coverageState: 'AVAILABLE', context: {
      contractVersion: HYPOTHESIS_REASONING_CONTEXT_CONTRACT_VERSION,
      source: 'ANDEEL_HYPOTHESIS_REASONING_CONTEXT', coverageState: 'AVAILABLE',
      candidateHypothesisCount: reliable.length, includedHypothesisCount: included.length,
      truncated: included.length < reliable.length, hypotheses: included, ...today,
    },
    // D-CTKL-09: why each candidate was selected stays beside the context, never inside it (the model is handed `context`).
    ...(grounded ? {
      selection: diagnostics(grounded, candidates, outcomes), meaningDoor: meaning === null ? 'OFF' as const : meaning.state,
      budget: { role, tokens, limitTokens, usedTokens: tokensFromUnits(usedUnits), limitBytes, usedBytes, saturatedDoors: saturatedDoors(grounded) },
    } : unified ? {
      // ISR-01 (0251): why each unified candidate is here (its stages as doors, its place in the engine's order), beside the
      // context; the engine is consumer-sized, so no door is reported saturated.
      selection: unifiedDiagnostics(unified, outcomes), meaningDoor: meaning === null ? 'OFF' as const : meaning.state,
      budget: { role, tokens, limitTokens, usedTokens: tokensFromUnits(usedUnits), limitBytes, usedBytes, saturatedDoors: [] },
    } : {}) };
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
      (value.conversation_started_at !== null && !Number.isFinite(Date.parse(String(value.conversation_started_at)))) ||
      READING_RANK_COLUMNS.some((column) => value[column] !== null && (!Number.isSafeInteger(value[column]) || (value[column] as number) < 1)) ||
      // 0227: the meaning evidence is present exactly on a considered row - a boolean and a finite margin or null.
      (value.meaning_rank === null) !== (value.meaning_offered === null) || (value.meaning_offered !== null && typeof value.meaning_offered !== 'boolean') ||
      (value.meaning_margin !== null && (value.meaning_rank === null || typeof value.meaning_margin !== 'number' || !Number.isFinite(value.meaning_margin))) ||
      // ... and n with it: a whole number of scored Readings, at least the row's own rank.
      (value.meaning_rank === null) !== (value.meaning_scored === null) ||
      (value.meaning_scored !== null && (!Number.isSafeInteger(value.meaning_scored) || value.meaning_scored < (value.meaning_rank as number)))) this.reject();
  }

  /** ISR-01 (0251): a unified row - its place, its stages (never TIME alone), its grounding columns - refused whole when malformed. */
  private validateUnified(value: UnifiedReadingContextRow, at: number): void {
    const stages = value.retrieval_stages;
    if (value.retrieval_rank !== at + 1 || !Array.isArray(stages) || stages.length === 0 || stages.some((stage) => !UNIFIED_STAGES.has(stage))
      || !stages.some((stage) => stage !== 'TIME') || new Set(stages).size !== stages.length
      || !Number.isFinite(Date.parse(value.created_at)) || !Number.isFinite(Date.parse(value.updated_at))
      || (value.topic_thread_id !== null && typeof value.topic_thread_id !== 'string') || (value.topic_name !== null && !validText(value.topic_name, MAX_STATEMENT_LENGTH))
      || (value.conversation_started_at !== null && !Number.isFinite(Date.parse(String(value.conversation_started_at))))
      || !Number.isSafeInteger(value.word_hits) || value.word_hits < 0 || (value.word_hits > 0) !== stages.includes('WORDS')
      || (value.similarity !== null && (typeof value.similarity !== 'number' || !Number.isFinite(value.similarity)))
      // A Reading the search found by its words or its conversation and that has NO vector yet (formed a moment ago, or no
      // query vector this turn) is not ranked by meaning: the engine (0243) answers meaning_rank NULL and meaning_offered
      // FALSE for it. That is a well-formed row. What is refused: offered without a rank, or a rank with no verdict.
      || (value.meaning_rank === null ? value.meaning_offered === true : typeof value.meaning_offered !== 'boolean')
      || (value.meaning_rank !== null && (!Number.isSafeInteger(value.meaning_rank) || value.meaning_rank < 1))
      || (value.meaning_offered === true) !== stages.includes('MEANING')
      || value.structure_match !== stages.includes('STRUCTURE')) this.reject();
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
/** ISR-01 (0251): the unified engine's query terms (its one tokenizer, as UnifiedRetrievalService.search uses it). */
const unifiedTermsOf = (content: string): string[] => memoryQueryTerms(content).slice(0, MAX_RETRIEVAL_QUERY_TERMS);
const UNIFIED_STAGES: ReadonlySet<string> = new Set(['WORDS', 'MEANING', 'STRUCTURE', 'TIME']);
/** ISR-01 (0251): a unified stage read as the present read's door, for the one diagnostics shape. */
const STAGE_DOOR: Readonly<Record<string, HypothesisReadingDoor>> = { STRUCTURE: 'TOPIC_CONTINUITY', WORDS: 'READING_TERMS', MEANING: 'MEANING', TIME: 'RECENT' };
function unifiedSelection(stages: readonly string[]): HypothesisReadingSelection {
  return stages.includes('STRUCTURE') ? 'TOPIC_CONTINUITY' : stages.includes('WORDS') ? 'READING_TERMS' : stages.includes('MEANING') ? 'MEANING' : 'RECENT';
}
function unifiedDiagnostics(rows: readonly UnifiedReadingContextRow[], outcomes: ReadonlyMap<string, HypothesisReadingOutcome>) {
  return rows.map((row) => {
    const outcome = outcomes.get(row.id) as HypothesisReadingOutcome;
    return { hypothesisId: row.id, selectedBy: unifiedSelection(row.retrieval_stages), included: outcome === 'INCLUDED',
      retrievedBy: row.retrieval_stages.map((stage) => STAGE_DOOR[stage]), fusedRank: row.retrieval_rank,
      ...(row.meaning_rank === null ? {} : { meaning: { rank: row.meaning_rank, margin: row.meaning_margin, offered: row.meaning_offered as boolean } }), outcome };
  });
}
const READING_SELECTIONS: ReadonlySet<string> = new Set(['RECENT', 'TOPIC_CONTINUITY', 'EVIDENCE_TERMS', 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS', 'READING_TERMS', 'MEANING', 'RELATED']);
/** D-CTKL-09: why each candidate is here (its kind, its doors, its place in the fused order) stays beside the context. */
function diagnostics(rows: readonly HypothesisReadingContextRow[], fused: readonly HypothesisRecord[], outcomes: ReadonlyMap<string, HypothesisReadingOutcome>) {
  const place = new Map(fused.map((row, i) => [row.id, i + 1]));
  return rows.map((row) => {
    const outcome = outcomes.get(row.id) as HypothesisReadingOutcome;
    return { hypothesisId: row.id, selectedBy: row.selection, included: outcome === 'INCLUDED', retrievedBy: readingDoorsOf(row), fusedRank: place.get(row.id) as number,
      ...(row.meaning_rank === null ? {} : { meaning: { rank: row.meaning_rank, margin: row.meaning_margin, offered: row.meaning_offered as boolean } }), outcome };
  });
}
/**
 * CTKL-01 (0215): a door whose rows reached the read's technical bound had more Readings behind it. 0227: the meaning door's
 * rows are only what it offered or another door corroborated, so its breadth is judged from n, the Readings it scored - more
 * than the bound means Readings beyond it could not be considered (reported, never silent).
 */
function saturatedDoors(rows: readonly HypothesisReadingContextRow[]) {
  return HYPOTHESIS_READING_DOORS.filter((door, i) => rows.filter((row) => row[READING_RANK_COLUMNS[i]] !== null).length >= MAX_READING_CONTEXT_DOOR ||
    (door === 'MEANING' && rows.some((row) => row.meaning_scored !== null && row.meaning_scored > MAX_READING_CONTEXT_DOOR)));
}
/** Two statements are the same when they differ only in Unicode form, case or spacing. */
const sameStatement = (statement: string): string => statement.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
const DAY = /^\d{4}-\d{2}-\d{2}$/u;
/**
 * D-CTKL-05: the calendar day (YYYY-MM-DD) of an instant read in one IANA zone - the only grain the model is given, never a
 * time. The zone is already validated (validTimeZone, else 'UTC').
 */
function dayIn(timeZone: string): (instant: string | Date) => string {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  return (instant) => {
    const part = Object.fromEntries(format.formatToParts(new Date(instant)).map(({ type, value }) => [type, value]));
    return `${part.year}-${part.month}-${part.day}`;
  };
}
/**
 * D-CTKL-05: every day the context carries is read on ONE clock, the person's zone (UTC, stated, when none): `formedOn` and
 * `lastRevisedOn` from the Reading's instants, `fromConversationOn` from its conversation's start instant (0218 v4).
 */
function groundingFacets(row: Pick<HypothesisReadingContextRow, 'created_at' | 'updated_at' | 'topic_name' | 'conversation_started_at'>, dayOf: (instant: string) => string): Pick<HypothesisReasoningItem, 'formedOn' | 'lastRevisedOn' | 'topic' | 'fromConversationOn'> {
  return { formedOn: dayOf(row.created_at), lastRevisedOn: dayOf(row.updated_at), topic: row.topic_name,
    fromConversationOn: row.conversation_started_at === null ? null : dayOf(row.conversation_started_at) };
}
function validText(value: unknown, max: number): value is string { return typeof value === 'string' && value.length > 0 && value.trim() === value && [...value].length <= max; }
function validStringList(value: unknown, maxItems: number, maxChars: number): value is string[] { return Array.isArray(value) && value.length <= maxItems && new Set(value).size === value.length && value.every((item) => validText(item, maxChars)); }
function validIds(value: unknown, max: number): value is string[] { return Array.isArray(value) && value.length <= max && new Set(value).size === value.length && value.every((id) => typeof id === 'string' && id.length > 0); }
