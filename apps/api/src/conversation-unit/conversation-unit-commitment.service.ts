// T-03A1 - the commitment evaluator.
//
// Turns canonical committed source into a durable commitment batch candidate:
//   eligibility gate -> provider-proposed anchors -> deterministic mapping ->
//   deterministic validation -> batch payload.
//
// It is NOT a Nest provider and this directory contains no module file, so
// nothing here can be imported into AppModule. Combined with the migration
// granting the producer to no application role, T-03A1 is production-inert
// until T-03A2 attaches the temporal establishment boundary.
//
// The four INPUT-01 commitment conditions are established here as a fail-fast
// gate and re-established authoritatively inside the database producer. The
// current TEXT-runtime eligibility signal is a COMPLETED source turn: a turn
// that terminalized as CANCELLED or FAILED never entered the conversation, and
// a turn still in flight has no stable boundary. That signal is NOT the Product
// definition of commitment, and `completed_at` is never read.

import { randomUUID } from 'node:crypto';
import {
  CU_BOUNDARY_EVALUATOR_VERSION,
  CU_COMMITMENT_POLICY_VERSION,
  CommitmentRejectedError,
  MAX_COMMITTABLE_SOURCE_CHARS,
  MAX_SOURCE_EXCERPT_CHARS,
  MAX_UNITS_PER_COMMIT_BATCH,
  type CommitConversationUnitsRequest,
  type CommitmentSource,
  type ProposedCommitUnit,
} from './conversation-unit.types';
import { codePointLength, mapAnchorsToSpans } from './cu-anchor-mapper';
import { CU_SEGMENTATION_PROMPT_VERSION } from './cu-segmentation-provider.config';
import {
  CU_SEGMENTATION_SCHEMA_VERSION,
  CuSegmentationProviderError,
  type CuSegmentationProvider,
} from './cu-segmentation-provider.types';
import { validateNewBatchFrontier, validateUnitStructure } from './cu-span-validator';

export interface CommitmentEvaluationOptions {
  /** Stable identity for this batch. A retry MUST reuse the same value. */
  readonly batchId?: string;
  /**
   * Identity for one proposed unit. T-03A2 passes the unit's index and its
   * canonical source span so an automatic runtime batch can derive a stable
   * identity for equivalent segmentation output; the default stays random.
   */
  readonly newUnitId?: (unit: { readonly index: number; readonly spanStart: number; readonly spanEnd: number }) => string;
  /**
   * S8B-05 CP3, CA-05-01 INPUT-01 (contract v1.1 §1.5): a live call's numbered USER turn is final-content at its commit and
   * can only ever become COMPLETED (0190's guard, R2′), so its half is committable while the turn is still GENERATING.
   * Only the call half coordinator passes it; migration 0191's writer re-checks the same rule under the turn lock.
   */
  readonly liveCallUserTurn?: boolean;
  /**
   * INTEL-RECOVERY-01: PROVIDER_FREE commits the turn as ONE whole-turn unit with no provider call (the call worker's
   * bounded fallback). Default PROVIDER.
   */
  readonly mode?: 'PROVIDER' | 'PROVIDER_FREE';
  /** INTEL-RECOVERY-01: told the content-free cause whenever the whole-turn unit is used instead of a segmentation. */
  readonly onWholeTurn?: (cause: string) => void;
  /** ISR-01 Stage 5, Step 2: the prompt that found the units when it was not the segmentation's own (the unified reading). */
  readonly promptVersion?: string;
}

export class ConversationUnitCommitmentService {
  constructor(
    private readonly provider: CuSegmentationProvider,
    private readonly providerName: string,
    private readonly providerModel: string,
  ) {}

  /**
   * Produces the exact payload the durable producer accepts, or throws a typed
   * fail-closed rejection. Nothing is written here.
   *
   * INTEL-RECOVERY-01 (supersedes "the turn is never collapsed to a single CU"): an outage is still a typed rejection
   * (SEGMENTATION_UNAVAILABLE, retried by its caller), but a segmentation that is not usable - malformed output, an anchor
   * that is not in the source, an impossible order - no longer abandons what the person said. The turn is committed as
   * ONE whole-turn unit from the frontier to its end (the frozen grammar allows `1 turn = 0..N committed CUs`); its
   * meaning is then interpreted like any other unit. The fallback is reported through `onWholeTurn` as a code, never
   * as words.
   */
  async evaluate(
    source: CommitmentSource,
    options: CommitmentEvaluationOptions = {},
  ): Promise<CommitConversationUnitsRequest> {
    // Condition 3 (speaker-state stability) and the v1 source-role domain: role
    // is server-forced and immutable; SYSTEM is not committable.
    if (source.role !== 'USER' && source.role !== 'ASSISTANT') {
      throw new CommitmentRejectedError('UNSUPPORTED_SOURCE_ROLE');
    }
    // Condition 2 (boundary stability): a turn has no continuation mechanism, so
    // a terminal COMPLETED turn is the whole contribution; provisional,
    // cancelled, failed and superseded source is never committable.
    const liveCallUser = options.liveCallUserTurn === true && source.role === 'USER' && source.status === 'GENERATING';
    if (source.status !== 'COMPLETED' && !liveCallUser) {
      throw new CommitmentRejectedError('SOURCE_TURN_NOT_COMMITTABLE');
    }
    if (source.channel !== 'TEXT') {
      throw new CommitmentRejectedError('UNSUPPORTED_SOURCE_MODALITY');
    }
    // Condition 1 (source stability) and condition 4 (provenance stability) are
    // structural: `conversation_turns.content` is write-once and the producer
    // re-derives the digest, the span bounds and the committed wording from the
    // locked canonical row.
    const sourceLength = codePointLength(source.content);
    if (sourceLength === 0 || sourceLength > MAX_COMMITTABLE_SOURCE_CHARS) {
      throw new CommitmentRejectedError('SOURCE_TURN_NOT_COMMITTABLE');
    }
    if (!Number.isSafeInteger(source.sourceFrontier) || source.sourceFrontier < 0 || source.sourceFrontier > sourceLength) {
      throw new CommitmentRejectedError('SPAN_BEFORE_SOURCE_FRONTIER');
    }

    const newUnitId = options.newUnitId ?? (() => randomUUID());
    const wholeTurn = (cause: string): CommitConversationUnitsRequest => {
      options.onWholeTurn?.(cause);
      const span = { start: source.sourceFrontier, end: sourceLength };
      const units: ProposedCommitUnit[] = span.end > span.start
        ? [{ unitId: newUnitId({ index: 0, spanStart: span.start, spanEnd: span.end }), spanStart: span.start, spanEnd: span.end }]
        : [];
      return this.batch(source, options, units);
    };
    if (options.mode === 'PROVIDER_FREE') return wholeTurn('PROVIDER_FREE');

    let proposal;
    try {
      proposal = await this.provider.propose({
        sourceText: source.content,
        sourceRole: source.role,
        maxUnits: MAX_UNITS_PER_COMMIT_BATCH,
        maxExcerptChars: MAX_SOURCE_EXCERPT_CHARS,
        schemaVersion: CU_SEGMENTATION_SCHEMA_VERSION,
      });
    } catch (error) {
      // Outage or timeout: retryable, nothing committed. A malformed answer: the whole-turn unit.
      if (error instanceof CuSegmentationProviderError) {
        if (error.code === 'INVALID_STRUCTURED_OUTPUT') return wholeTurn('SEGMENTATION_INVALID_OUTPUT');
        throw Object.assign(new CommitmentRejectedError('SEGMENTATION_UNAVAILABLE'), { providerCode: error.code });
      }
      throw error;
    }

    const mapped = mapAnchorsToSpans(source.content, proposal.units, source.sourceFrontier);
    if (mapped.outcome === 'REJECTED') return wholeTurn(`SEGMENTATION_${mapped.reason}`);

    const units: ProposedCommitUnit[] = mapped.spans.map((span, index) => ({
      unitId: newUnitId({ index, spanStart: span.start, spanEnd: span.end }),
      spanStart: span.start,
      spanEnd: span.end,
    }));

    const structure = validateUnitStructure(source.content, units);
    if (structure.outcome === 'REJECTED') return wholeTurn(`SEGMENTATION_${structure.reason}`);
    const forward = validateNewBatchFrontier(units, source.sourceFrontier);
    if (forward.outcome === 'REJECTED') return wholeTurn(`SEGMENTATION_${forward.reason}`);

    return this.batch(source, options, units);
  }

  private batch(source: CommitmentSource, options: CommitmentEvaluationOptions, units: ProposedCommitUnit[]): CommitConversationUnitsRequest {
    return {
      sessionId: source.sessionId,
      userId: source.userId,
      sourceTurnId: source.turnId,
      batchId: options.batchId ?? randomUUID(),
      units,
      evaluatorVersion: CU_BOUNDARY_EVALUATOR_VERSION,
      policyVersion: CU_COMMITMENT_POLICY_VERSION,
      segmentationProvider: this.providerName,
      segmentationModel: this.providerModel,
      segmentationPromptVersion: options.promptVersion ?? CU_SEGMENTATION_PROMPT_VERSION,
    };
  }

  /**
   * S8B-05 CP3, CA-05-01 R6: a call reply of which nothing was heard is a COMPLETED ASSISTANT turn with empty content. Its
   * half is the zero-unit batch the frozen grammar allows (`1 turn = 0..N committed CUs`), built WITHOUT a segmentation
   * call: there is no source to segment. Anything else is not this case.
   */
  emptyReplyBatch(source: CommitmentSource, options: CommitmentEvaluationOptions = {}): CommitConversationUnitsRequest {
    if (source.role !== 'ASSISTANT' || source.status !== 'COMPLETED' || source.channel !== 'TEXT'
      || codePointLength(source.content) !== 0 || source.sourceFrontier !== 0) {
      throw new CommitmentRejectedError('SOURCE_TURN_NOT_COMMITTABLE');
    }
    return {
      sessionId: source.sessionId,
      userId: source.userId,
      sourceTurnId: source.turnId,
      batchId: options.batchId ?? randomUUID(),
      units: [],
      evaluatorVersion: CU_BOUNDARY_EVALUATOR_VERSION,
      policyVersion: CU_COMMITMENT_POLICY_VERSION,
      segmentationProvider: this.providerName,
      segmentationModel: this.providerModel,
      segmentationPromptVersion: CU_SEGMENTATION_PROMPT_VERSION,
    };
  }
}
