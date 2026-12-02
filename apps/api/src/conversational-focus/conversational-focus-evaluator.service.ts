// T-03B1a - the prepared reference / attention evaluator.
//
// Turns ONE committed CU plus its PRIOR context into a prepared, in-memory
// resolution:
//
//   input boundary gate -> provider-proposed structured resolution
//   -> deterministic mapping + validation -> prepared result with provenance.
//
// It writes nothing. It allocates no reference handle, no emerging_focus_id
// and no SP. It is not a Nest provider, has no module, and is imported by no
// runtime path: T-03B1b will call it inside the SP-native atomic transaction,
// one Moment at a time, in canonical order.
//
// THE NO-HINDSIGHT RULE (§16) is enforced here twice. The one-CU evaluator
// refuses any input whose "prior" context contains the current CU or a later
// CU of the same source turn, and the sequential helper builds each later
// CU's context ONLY from history plus the prepared results of the CUs already
// evaluated before it. The provider call for CU-1 therefore cannot see CU-2.

import {
  FOCUS_EVALUATOR_VERSION,
  FOCUS_POLICY_VERSION,
  FOCUS_TOPIC_RELATIONS,
  FocusEvaluationRejectedError,
  MAX_FOCUS_SOURCE_CHARS,
  type ConversationalFocusEvaluationInput,
  type CurrentCuInput,
  type FocusCandidate,
  type FocusEvaluationDiagnostics,
  type FocusEvaluationProvenance,
  type FocusRepairCode,
  type FocusTopicRelation,
  type PreparedConversationalFocusResult,
  type PriorContext,
  type PriorCuContext,
  type ReferenceHandleCandidate,
} from './conversational-focus.types';
import { codePointLength } from '../conversation-unit/cu-anchor-mapper';
import { FOCUS_RESOLUTION_PROMPT_VERSION } from './focus-resolution-provider.config';
import {
  FOCUS_RESOLUTION_SCHEMA_VERSION,
  FocusResolutionProviderError,
  type FocusResolutionProposal,
  type FocusResolutionProvider,
} from './focus-resolution-provider.types';
import { validateFocusResolutionProposal } from './focus-resolution-validator';

/**
 * Every identity minted by the sequential helper carries this prefix. It is a
 * PREPARED, transient, batch-local identity: not canonical, not client-visible,
 * not historically queryable. T-03B1b assigns durable identity and writes.
 */
export const PREPARED_ID_PREFIX = 'prepared:';

/** A reference first grounded by a CU of this sequence, with its transient id. */
export interface PreparedReferenceHandle {
  readonly preparedHandleId: string;
  readonly cuId: string;
  readonly referenceIndex: number;
  readonly exactSurface: string;
}

/** An Emerging Focus candidate first proposed by a CU of this sequence. */
export interface PreparedFocusCandidate extends FocusCandidate {
  readonly startedByCuId: string;
}

export interface PreparedSequenceEvaluation {
  readonly sessionId: string;
  /** One prepared result per CU, in the exact evaluation order. */
  readonly results: readonly PreparedConversationalFocusResult[];
  /** History plus every prepared candidate: the transient context after the last CU. */
  readonly preparedContext: PriorContext;
  readonly preparedReferenceHandles: readonly PreparedReferenceHandle[];
  readonly preparedFocusCandidates: readonly PreparedFocusCandidate[];
}

/**
 * INTEL-RECOVERY-01. PROVIDER - the normal path. PROVIDER_FREE - no provider request at all: every unit is recorded as
 * uncertain. The call worker uses it after its bounded paid attempts, so a unit is kept (never lost) and the session moves
 * on (never paralysed) without another paid request.
 */
export type FocusEvaluationMode = 'PROVIDER' | 'PROVIDER_FREE';

/** One structural re-ask, never more: a second unusable answer is recorded as uncertainty, not retried. */
export const MAX_FOCUS_PROPOSALS_PER_CU = 2;

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isOrdinal = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export class ConversationalFocusEvaluatorService {
  constructor(
    private readonly provider: FocusResolutionProvider,
    private readonly providerName: string,
    private readonly providerModel: string,
  ) {}

  /**
   * Evaluates ONE committed CU with PRIOR context only and returns the prepared result. Nothing is written.
   *
   * INTEL-RECOVERY-01: an input that breaks the boundary (§6) is still a typed rejection - that is integrity, not
   * meaning. A provider that cannot be reached is still a typed rejection (FOCUS_PROVIDER_UNAVAILABLE) - the caller owns
   * when to try again. But an ANSWER that is unusable is no longer a refusal of the unit: the proposal is normalised; an
   * answer that is not a proposal at all is asked for once more; after that the unit is recorded as UNCERTAIN, with a
   * content-free cause. Uncertainty is stated as uncertainty (UNRESOLVED_ATTENTION, FUNCTION_UNRESOLVED), never as a
   * confident "no focus" and never as an invented one.
   */
  async evaluateOne(input: ConversationalFocusEvaluationInput, mode: FocusEvaluationMode = 'PROVIDER'): Promise<PreparedConversationalFocusResult> {
    assertEvaluationInput(input);
    if (mode === 'PROVIDER_FREE') return this.uncertain(input, 'PROVIDER_FREE', 0);

    let lastCause = 'INVALID_PROVIDER_PAYLOAD';
    for (let attempt = 1; attempt <= MAX_FOCUS_PROPOSALS_PER_CU; attempt += 1) {
      let proposal: FocusResolutionProposal;
      try {
        proposal = await this.provider.propose({
          schemaVersion: FOCUS_RESOLUTION_SCHEMA_VERSION,
          currentCu: input.currentCu,
          priorCus: input.priorContext.priorCus,
          referenceHandles: input.priorContext.referenceHandles,
          focusCandidates: input.priorContext.focusCandidates,
          currentFocusCandidateId: input.priorContext.currentFocusCandidateId,
          ...(input.priorContext.topicRelations !== undefined && input.priorContext.topicRelations.length > 0
            ? { topicRelations: input.priorContext.topicRelations }
            : {}),
          ...(attempt > 1 ? { reask: true as const } : {}),
        });
      } catch (error) {
        if (!(error instanceof FocusResolutionProviderError)) throw error;
        // Outage or timeout: not an answer, and not "no independent focus".
        if (error.code !== 'INVALID_STRUCTURED_OUTPUT') {
          throw Object.assign(new FocusEvaluationRejectedError('FOCUS_PROVIDER_UNAVAILABLE'), { providerCode: error.code });
        }
        lastCause = 'INVALID_PROVIDER_PAYLOAD';
        continue;
      }
      const validated = validateFocusResolutionProposal(proposal, input);
      if (validated.outcome === 'REJECTED') {
        lastCause = validated.reason;
        continue;
      }
      return this.prepared(input, validated.resolution, { outcome: 'INTERPRETED', repairs: validated.repairs, uncertainCause: null, proposals: attempt });
    }
    return this.uncertain(input, lastCause, MAX_FOCUS_PROPOSALS_PER_CU);
  }

  private uncertain(input: ConversationalFocusEvaluationInput, cause: string, proposals: number): PreparedConversationalFocusResult {
    const repairs: FocusRepairCode[] = [];
    return this.prepared(
      input,
      {
        functions: ['FUNCTION_UNRESOLVED'],
        sequencePosition: 'UNMARKED',
        targetCuId: null,
        references: [],
        claimAttributions: [],
        attention: { kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, grounding: null, reason: 'UNRESOLVED_ATTENTION' },
      },
      { outcome: 'UNCERTAIN', repairs, uncertainCause: cause, proposals },
    );
  }

  private prepared(
    input: ConversationalFocusEvaluationInput,
    resolution: Pick<
      PreparedConversationalFocusResult,
      'functions' | 'sequencePosition' | 'targetCuId' | 'references' | 'claimAttributions' | 'attention' | 'topicRelations'
    >,
    diagnostics: FocusEvaluationDiagnostics,
  ): PreparedConversationalFocusResult {
    return {
      sessionId: input.sessionId,
      cuId: input.currentCu.cuId,
      sourceTurnId: input.currentCu.sourceTurnId,
      // Canonical conversational speaker: copied from the committed CU, never
      // from the proposal (CU-13).
      sourceRole: input.currentCu.sourceRole,
      ...resolution,
      provenance: this.provenance(),
      diagnostics,
    };
  }

  /**
   * Evaluates an ordered sequence of committed CUs one at a time, threading a
   * PREPARED transient context between them (§16/§17):
   *
   *   evaluate CU-1 with history only -> update transient context
   *   evaluate CU-2 with history + CU-1 prepared result -> update
   *   evaluate CU-3 ...
   *
   * The sequence must be in canonical order: CUs of one source turn strictly
   * ascending by ordinal and never interleaved with another turn. For a
   * finalized exchange, build it with `orderFinalizedExchange`. The history
   * may not already contain any CU or turn of the sequence - that would be
   * hindsight smuggled in as history.
   *
   * Everything returned is in-memory only.
   */
  async evaluateSequence(
    sessionId: string,
    sequence: readonly CurrentCuInput[],
    history: PriorContext,
    mode: FocusEvaluationMode = 'PROVIDER',
  ): Promise<PreparedSequenceEvaluation> {
    assertCanonicalSequence(sequence);
    assertHistoryPrecedesSequence(history, sequence);

    const results: PreparedConversationalFocusResult[] = [];
    const preparedReferenceHandles: PreparedReferenceHandle[] = [];
    const preparedFocusCandidates: PreparedFocusCandidate[] = [];
    let context: PriorContext = history;

    for (const currentCu of sequence) {
      const result = await this.evaluateOne({ sessionId, currentCu, priorContext: context }, mode);
      results.push(result);

      // New references grounded by THIS CU become selectable candidates for
      // every LATER CU, with exact grounding back to this CU.
      const newHandles: ReferenceHandleCandidate[] = [];
      const handleForReferenceIndex = new Map<number, string>();
      result.references.forEach((reference, index) => {
        if (reference.state === 'RESOLVED' && reference.resolvedHandleId !== null) {
          handleForReferenceIndex.set(index, reference.resolvedHandleId);
          return;
        }
        if (reference.state !== 'RESOLVED' || !reference.newReference) return;
        const preparedHandleId = `${PREPARED_ID_PREFIX}reference:${currentCu.cuId}:${index}`;
        handleForReferenceIndex.set(index, preparedHandleId);
        preparedReferenceHandles.push({ preparedHandleId, cuId: currentCu.cuId, referenceIndex: index, exactSurface: reference.anchor.text });
        newHandles.push({ handleId: preparedHandleId, grounding: [{ cuId: currentCu.cuId, exactSurface: reference.anchor.text }] });
      });

      let focusCandidates: readonly FocusCandidate[] = context.focusCandidates;
      let currentFocusCandidateId = context.currentFocusCandidateId;
      const { attention } = result;
      if (attention.kind === 'START_NEW_FOCUS' && attention.grounding !== null) {
        const groundingAnchor = attention.grounding.anchor;
        const groundingIndex = result.references.findIndex(
          (reference) => reference.anchor.text === groundingAnchor.text && reference.anchor.occurrence === groundingAnchor.occurrence,
        );
        const groundingHandleId = handleForReferenceIndex.get(groundingIndex);
        // The normaliser guarantees a RESOLVED grounding reference exists (promoting the excerpt when needed).
        if (groundingHandleId === undefined) throw new FocusEvaluationRejectedError('FOCUS_GROUNDING_REQUIRED');
        const candidate: PreparedFocusCandidate = {
          focusCandidateId: `${PREPARED_ID_PREFIX}focus:${currentCu.cuId}`,
          groundingHandleIds: [groundingHandleId],
          priorGroundingCuIds: [currentCu.cuId],
          startedByCuId: currentCu.cuId,
        };
        preparedFocusCandidates.push(candidate);
        focusCandidates = [...focusCandidates, candidate];
        currentFocusCandidateId = candidate.focusCandidateId;
      } else if (attention.kind === 'ATTEND_EXISTING_FOCUS' && attention.existingFocusCandidateId !== null) {
        const attended = attention.existingFocusCandidateId;
        focusCandidates = focusCandidates.map((focus) =>
          focus.focusCandidateId === attended
            ? { ...focus, priorGroundingCuIds: [...focus.priorGroundingCuIds, currentCu.cuId] }
            : focus,
        );
        currentFocusCandidateId = attended;
      }

      const priorCu: PriorCuContext = {
        cuId: currentCu.cuId,
        sourceTurnId: currentCu.sourceTurnId,
        sourceRole: currentCu.sourceRole,
        committedText: currentCu.committedText,
        ordinalWithinTurn: currentCu.ordinalWithinTurn,
        functions: result.functions,
        sequencePosition: result.sequencePosition,
        targetCuId: result.targetCuId,
      };
      // D1: what this unit made clear about how known topics relate is known to every LATER unit.
      const topicRelations = foldTopicRelations(context.topicRelations ?? [], result.topicRelations ?? []);
      context = {
        priorCus: [...context.priorCus, priorCu],
        referenceHandles: [...context.referenceHandles, ...newHandles],
        focusCandidates,
        currentFocusCandidateId,
        ...(topicRelations.length > 0 ? { topicRelations } : {}),
      };
    }

    return { sessionId, results, preparedContext: context, preparedReferenceHandles, preparedFocusCandidates };
  }

  private provenance(): FocusEvaluationProvenance {
    return {
      evaluatorVersion: FOCUS_EVALUATOR_VERSION,
      policyVersion: FOCUS_POLICY_VERSION,
      provider: this.providerName,
      model: this.providerModel,
      promptVersion: FOCUS_RESOLUTION_PROMPT_VERSION,
      schemaVersion: FOCUS_RESOLUTION_SCHEMA_VERSION,
    };
  }
}

/**
 * The canonical evaluation order of one finalized USER -> ASSISTANT exchange:
 * every USER CU in source order, then every ASSISTANT CU in source order.
 * Assistant CUs may consume the prepared USER results; USER CUs can never see
 * assistant material, because it is not in the sequence before them.
 */
export function orderFinalizedExchange(
  userCus: readonly CurrentCuInput[],
  assistantCus: readonly CurrentCuInput[],
): readonly CurrentCuInput[] {
  if (userCus.some((cu) => cu.sourceRole !== 'USER') || assistantCus.some((cu) => cu.sourceRole !== 'ASSISTANT')) {
    throw new FocusEvaluationRejectedError('INVALID_EVALUATION_INPUT');
  }
  const bySource = (left: CurrentCuInput, right: CurrentCuInput) => left.ordinalWithinTurn - right.ordinalWithinTurn;
  return [...[...userCus].sort(bySource), ...[...assistantCus].sort(bySource)];
}

function assertCurrentCu(cu: CurrentCuInput): void {
  if (
    !cu ||
    !isNonEmptyString(cu.cuId) ||
    !isNonEmptyString(cu.sourceTurnId) ||
    (cu.sourceRole !== 'USER' && cu.sourceRole !== 'ASSISTANT') ||
    !isNonEmptyString(cu.committedText) ||
    codePointLength(cu.committedText) > MAX_FOCUS_SOURCE_CHARS ||
    !isOrdinal(cu.ordinalWithinTurn)
  ) {
    throw new FocusEvaluationRejectedError('INVALID_EVALUATION_INPUT');
  }
}

/**
 * The input boundary (§6): one committed CU, and a prior context that holds
 * nothing from this CU or after it. Later CUs of the same source turn are
 * detectable by ordinal and are refused as FUTURE_CONTEXT_FORBIDDEN.
 *
 * FIX-T03B1A-01 - prior-grounding CLOSURE. Every reference-handle grounding
 * CU and every focus-candidate grounding CU must exist in the supplied
 * `priorCus`: opaque grounding from outside the supplied prior-history cut
 * cannot be smuggled into the provider request, and unknown grounding is
 * never silently discarded. Responsibilities are exact:
 *   T-03B1a forbids current/later-CU leakage within the supplied sequence and
 *           requires every grounding to be closed over the supplied priorCus;
 *   T-03B1b constructs that priorCus set from the authoritative SP-native
 *           historical cut when the evaluator becomes production-active.
 * T-03B1a alone does not prove global cross-turn chronology.
 */
function assertEvaluationInput(input: ConversationalFocusEvaluationInput): void {
  if (!input || !isNonEmptyString(input.sessionId) || !input.priorContext) {
    throw new FocusEvaluationRejectedError('INVALID_EVALUATION_INPUT');
  }
  const { currentCu, priorContext } = input;
  assertCurrentCu(currentCu);
  const invalid = () => new FocusEvaluationRejectedError('INVALID_EVALUATION_INPUT');
  const future = () => new FocusEvaluationRejectedError('FUTURE_CONTEXT_FORBIDDEN');
  const unavailable = () => new FocusEvaluationRejectedError('PRIOR_GROUNDING_NOT_AVAILABLE');

  if (!Array.isArray(priorContext.priorCus) || !Array.isArray(priorContext.referenceHandles) || !Array.isArray(priorContext.focusCandidates)) {
    throw invalid();
  }
  const priorCuIds = new Set<string>();
  for (const prior of priorContext.priorCus) {
    if (
      !prior ||
      !isNonEmptyString(prior.cuId) ||
      !isNonEmptyString(prior.sourceTurnId) ||
      (prior.sourceRole !== 'USER' && prior.sourceRole !== 'ASSISTANT') ||
      typeof prior.committedText !== 'string' ||
      !isOrdinal(prior.ordinalWithinTurn) ||
      priorCuIds.has(prior.cuId)
    ) {
      throw invalid();
    }
    if (prior.cuId === currentCu.cuId) throw future();
    if (prior.sourceTurnId === currentCu.sourceTurnId && prior.ordinalWithinTurn >= currentCu.ordinalWithinTurn) throw future();
    priorCuIds.add(prior.cuId);
  }

  const handleIds = new Set<string>();
  for (const handle of priorContext.referenceHandles) {
    if (!handle || !isNonEmptyString(handle.handleId) || handleIds.has(handle.handleId) || !Array.isArray(handle.grounding) || handle.grounding.length === 0) {
      throw invalid();
    }
    for (const grounding of handle.grounding) {
      if (!grounding || !isNonEmptyString(grounding.cuId) || !isNonEmptyString(grounding.exactSurface)) throw invalid();
      if (grounding.cuId === currentCu.cuId) throw future();
      if (!priorCuIds.has(grounding.cuId)) throw unavailable();
    }
    handleIds.add(handle.handleId);
  }

  const focusIds = new Set<string>();
  for (const focus of priorContext.focusCandidates) {
    if (!focus || !isNonEmptyString(focus.focusCandidateId) || focusIds.has(focus.focusCandidateId)) throw invalid();
    if (!Array.isArray(focus.groundingHandleIds) || focus.groundingHandleIds.length === 0 || !Array.isArray(focus.priorGroundingCuIds)) throw invalid();
    for (const handleId of focus.groundingHandleIds) if (!handleIds.has(handleId)) throw invalid();
    for (const cuId of focus.priorGroundingCuIds) {
      if (!isNonEmptyString(cuId)) throw invalid();
      if (cuId === currentCu.cuId) throw future();
      if (!priorCuIds.has(cuId)) throw unavailable();
    }
    focusIds.add(focus.focusCandidateId);
  }
  if (priorContext.currentFocusCandidateId !== null && !focusIds.has(priorContext.currentFocusCandidateId)) throw invalid();
  // D1: a known relation is between two different supplied focus candidates, in the frozen vocabulary, never a withdrawal.
  if (priorContext.topicRelations !== undefined) {
    if (!Array.isArray(priorContext.topicRelations)) throw invalid();
    for (const known of priorContext.topicRelations) {
      if (
        !known ||
        !focusIds.has(known.focusCandidateId) ||
        !focusIds.has(known.relatedFocusCandidateId) ||
        known.focusCandidateId === known.relatedFocusCandidateId ||
        !(FOCUS_TOPIC_RELATIONS as readonly string[]).includes(known.relation) ||
        known.relation === 'NOT_RELATED'
      ) {
        throw invalid();
      }
    }
  }
}

/**
 * INTEL-RECOVERY-01 D1 - the running understanding of how known topics relate, after one unit's statements. A statement
 * replaces whatever was understood about its pair (from either side); NOT_RELATED leaves the pair with no relation.
 * Pure: the durable history is the append-only relation ledger, written after commit.
 */
export function foldTopicRelations(
  known: readonly FocusTopicRelation[],
  statements: readonly FocusTopicRelation[],
): readonly FocusTopicRelation[] {
  if (statements.length === 0) return known;
  const samePair = (left: FocusTopicRelation, right: FocusTopicRelation) =>
    (left.focusCandidateId === right.focusCandidateId && left.relatedFocusCandidateId === right.relatedFocusCandidateId) ||
    (left.focusCandidateId === right.relatedFocusCandidateId && left.relatedFocusCandidateId === right.focusCandidateId);
  let next = [...known];
  for (const statement of statements) {
    next = next.filter((entry) => !samePair(entry, statement));
    if (statement.relation !== 'NOT_RELATED') next.push(statement);
  }
  return next;
}

function assertCanonicalSequence(sequence: readonly CurrentCuInput[]): void {
  if (!Array.isArray(sequence)) throw new FocusEvaluationRejectedError('INVALID_EVALUATION_INPUT');
  const seenTurns = new Set<string>();
  const seenCus = new Set<string>();
  let currentTurn: string | null = null;
  let lastOrdinal = -1;
  for (const cu of sequence) {
    assertCurrentCu(cu);
    if (seenCus.has(cu.cuId)) throw new FocusEvaluationRejectedError('INVALID_EVALUATION_INPUT');
    seenCus.add(cu.cuId);
    if (cu.sourceTurnId !== currentTurn) {
      // A turn, once left, never resumes: no interleaving.
      if (seenTurns.has(cu.sourceTurnId)) throw new FocusEvaluationRejectedError('FUTURE_CONTEXT_FORBIDDEN');
      seenTurns.add(cu.sourceTurnId);
      currentTurn = cu.sourceTurnId;
      lastOrdinal = -1;
    }
    if (cu.ordinalWithinTurn <= lastOrdinal) throw new FocusEvaluationRejectedError('FUTURE_CONTEXT_FORBIDDEN');
    lastOrdinal = cu.ordinalWithinTurn;
  }
}

function assertHistoryPrecedesSequence(history: PriorContext, sequence: readonly CurrentCuInput[]): void {
  if (!history || !Array.isArray(history.priorCus)) throw new FocusEvaluationRejectedError('INVALID_EVALUATION_INPUT');
  const cuIds = new Set(sequence.map((cu) => cu.cuId));
  const turnIds = new Set(sequence.map((cu) => cu.sourceTurnId));
  for (const prior of history.priorCus) {
    if (cuIds.has(prior.cuId) || turnIds.has(prior.sourceTurnId)) throw new FocusEvaluationRejectedError('FUTURE_CONTEXT_FORBIDDEN');
  }
}
