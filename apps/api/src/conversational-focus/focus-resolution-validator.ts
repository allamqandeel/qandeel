// T-03B1a - deterministic validation of a provider proposal.
// INTEL-RECOVERY-01 (2026-12-02): a NORMALISER, not a refusal gate.
//
// The provider PROPOSES an interpretation; deterministic code makes it safe to store. What stays mechanical and hard is
// what reliable integration needs: an identity is one of the server-supplied handles / focus candidates / prior CUs or it
// is not an identity at all; every anchor is an exact excerpt of the current CU; the vocabularies are the frozen ones;
// the cardinality of a stored reference matches its state (CU-10); an already-represented locus is attended, never
// minted twice (the UNIQUE backstop of 0066).
//
// What is no longer here (QRE-01 P1 / INTEL-LIVE-01 H-3, the Product Owner's "intelligence freedom" principle): the
// rule that one element-level slip rejects the whole unit, and the semantic rules that refused a reasonable
// interpretation - "a focus may only be grounded by a reference the model itself marked RESOLVED" (the café introduced
// as «بفكر أفتح…» / «المكان ده» never became a topic), and "continuity of a focus needs a resolved link, or the current
// focus with no unresolved mention at all" (THR-11 as made mechanical). The model's judgement of what the conversation
// attends to is accepted; QANDEEL repairs the structure around it and records what it repaired, as content-free codes.
//
//   element that is structurally unusable   -> dropped or repaired, with a repair code
//   START_NEW_FOCUS grounded by an excerpt  -> the excerpt becomes the unit's RESOLVED new reference (FOCUS_GROUNDING_PROMOTED)
//   START_NEW_FOCUS on an attended locus    -> ATTEND_EXISTING_FOCUS of that locus (START_CONVERTED_TO_ATTEND)
//   attention that names nothing usable     -> NO_INDEPENDENT_FOCUS / UNRESOLVED_ATTENTION, recorded - never an invented focus
//
// Only an envelope that is not a proposal at all (not an object, no attention object) is still REJECTED: there is
// nothing to repair, and the evaluator asks once more and otherwise records the unit as uncertain.

import {
  ATTENTION_KINDS,
  ATTENTION_REASONS_BY_KIND,
  CLAIM_FRAMES,
  CLAIMANT_KINDS,
  CONVERSATIONAL_FUNCTIONS,
  FOCUS_TOPIC_RELATIONS,
  MAX_CLAIM_ATTRIBUTIONS_PER_CU,
  MAX_FUNCTIONS_PER_CU,
  MAX_REFERENCES_PER_CU,
  MAX_TOPIC_RELATIONS_PER_CU,
  REFERENCE_RESOLUTION_STATES,
  SEQUENCE_POSITIONS,
  type AttentionKind,
  type AttentionReason,
  type ClaimFrame,
  type ClaimantKind,
  type ConversationalFocusEvaluationInput,
  type ConversationalFunction,
  type ExtractiveAnchor,
  type FocusEvaluationRejectionReason,
  type FocusRepairCode,
  type FocusTopicRelation,
  type MappedAnchor,
  type PreparedAttention,
  type PreparedClaimAttribution,
  type PreparedReferenceResolution,
  type ReferenceResolutionState,
  type SequencePosition,
} from './conversational-focus.types';
import { mapFocusAnchor, sameAnchor } from './focus-anchor-mapper';
import type { FocusResolutionProposal } from './focus-resolution-provider.types';

/** The validated, coordinate-bearing core of a prepared result. */
export interface ValidatedFocusResolution {
  readonly functions: readonly ConversationalFunction[];
  readonly sequencePosition: SequencePosition;
  readonly targetCuId: string | null;
  readonly references: readonly PreparedReferenceResolution[];
  readonly claimAttributions: readonly PreparedClaimAttribution[];
  readonly attention: PreparedAttention;
  /** INTEL-RECOVERY-01 D1: present only when the unit makes a relation between known topics clear. */
  readonly topicRelations?: readonly FocusTopicRelation[];
}

export type FocusResolutionValidationResult =
  | { readonly outcome: 'VALID'; readonly resolution: ValidatedFocusResolution; readonly repairs: readonly FocusRepairCode[] }
  | { readonly outcome: 'REJECTED'; readonly reason: FocusEvaluationRejectionReason; readonly index: number };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isMember = <T extends string>(vocabulary: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (vocabulary as readonly string[]).includes(value);

function isAnchor(value: unknown): value is ExtractiveAnchor {
  return isRecord(value) && isString(value.text) && typeof value.occurrence === 'number' && Number.isSafeInteger(value.occurrence);
}

/** The reason an attention carries when the proposed one does not belong to its kind: the first frozen reason of the kind. */
const DEFAULT_REASON: Readonly<Record<AttentionKind, AttentionReason>> = Object.freeze({
  NO_INDEPENDENT_FOCUS: 'UNRESOLVED_ATTENTION',
  ATTEND_EXISTING_FOCUS: 'DIRECT_SUBJECT',
  START_NEW_FOCUS: 'DIRECT_SUBJECT',
});

const UNRESOLVED_ATTENTION: PreparedAttention = Object.freeze({
  kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, grounding: null, reason: 'UNRESOLVED_ATTENTION',
});

/**
 * Maps an anchor, repairing only the one unambiguous slip: an excerpt that occurs exactly once named with another
 * occurrence. Anything else that does not locate is `null` (the element carrying it is dropped by the caller).
 */
function locate(text: string, anchor: ExtractiveAnchor, repairs: FocusRepairCode[]): MappedAnchor | null {
  if (anchor.occurrence >= 1) {
    const mapped = mapFocusAnchor(text, anchor);
    if (mapped.outcome === 'MAPPED') return mapped.mapped;
  }
  const once = mapFocusAnchor(text, { text: anchor.text, occurrence: 1 });
  if (once.outcome !== 'MAPPED') return null;
  if (mapFocusAnchor(text, { text: anchor.text, occurrence: 2 }).outcome === 'MAPPED') return null;
  repairs.push('ANCHOR_OCCURRENCE_REPAIRED');
  return once.mapped;
}

/**
 * Normalises one proposal against one evaluation input and returns the prepared core with the repairs it needed, or -
 * only for an envelope that carries no proposal - a typed rejection. Pure: no I/O, no clock.
 */
export function validateFocusResolutionProposal(
  proposal: FocusResolutionProposal,
  input: ConversationalFocusEvaluationInput,
): FocusResolutionValidationResult {
  if (!isRecord(proposal) || !isRecord(proposal.attention)) return { outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD', index: -1 };
  const repairs: FocusRepairCode[] = [];
  const text = input.currentCu.committedText;
  const priorCuIds = new Set(input.priorContext.priorCus.map((cu) => cu.cuId));
  const handleIds = new Set(input.priorContext.referenceHandles.map((handle) => handle.handleId));
  const focusById = new Map(input.priorContext.focusCandidates.map((focus) => [focus.focusCandidateId, focus]));

  // 1. Conversational functions: the frozen vocabulary, no duplicates, FUNCTION_UNRESOLVED alone.
  const proposedFunctions: unknown[] = Array.isArray(proposal.functions) ? proposal.functions : [];
  let functions: ConversationalFunction[] = [];
  for (const fn of proposedFunctions) {
    if (!isMember(CONVERSATIONAL_FUNCTIONS, fn) || functions.includes(fn)) {
      repairs.push('FUNCTION_DROPPED');
      continue;
    }
    functions.push(fn);
  }
  if (functions.length > 1 && functions.includes('FUNCTION_UNRESOLVED')) {
    functions = functions.filter((fn) => fn !== 'FUNCTION_UNRESOLVED');
    repairs.push('FUNCTION_DROPPED');
  }
  functions = functions.slice(0, MAX_FUNCTIONS_PER_CU);
  if (functions.length === 0) {
    functions = ['FUNCTION_UNRESOLVED'];
    repairs.push('FUNCTIONS_UNRESOLVED');
  }

  // 2. Sequence position and local target (§14). A target is a PRIOR CU of this input, never the current CU.
  let sequencePosition: SequencePosition = 'UNMARKED';
  if (isMember(SEQUENCE_POSITIONS, proposal.sequencePosition)) sequencePosition = proposal.sequencePosition;
  else repairs.push('SEQUENCE_POSITION_DEFAULTED');
  let targetCuId: string | null = null;
  if (proposal.targetCuId !== null && proposal.targetCuId !== undefined) {
    const target = proposal.targetCuId;
    if (isString(target) && target !== input.currentCu.cuId && priorCuIds.has(target)
      && sequencePosition !== 'INITIATING' && sequencePosition !== 'UNMARKED') {
      targetCuId = target;
    } else {
      repairs.push('TARGET_DROPPED');
    }
  }

  // 3. References (§11). An element that does not locate or names no supplied identity loses only what it cannot
  //    carry: an unknown handle is not an identity, so the mention stays as UNRESOLVED - uncertainty is preserved.
  const references: PreparedReferenceResolution[] = [];
  const proposedReferences: unknown[] = Array.isArray(proposal.references) ? proposal.references : [];
  for (const entry of proposedReferences) {
    if (references.length >= MAX_REFERENCES_PER_CU) {
      repairs.push('REFERENCE_DROPPED');
      continue;
    }
    if (!isRecord(entry) || !isAnchor(entry.anchor)) {
      repairs.push('REFERENCE_DROPPED');
      continue;
    }
    const mapped = locate(text, entry.anchor, repairs);
    if (mapped === null) {
      repairs.push('REFERENCE_DROPPED');
      continue;
    }
    if (references.some((reference) => sameAnchor(reference.anchor, mapped.anchor))) {
      repairs.push('REFERENCE_DROPPED');
      continue;
    }
    const resolved = normaliseReference(entry, handleIds, repairs);
    references.push({ anchor: mapped.anchor, span: mapped.span, ...resolved });
  }

  // 4. Claim attributions (§12). The conversational speaker is never proposed; an attribution that cannot be carried is
  //    dropped (the claim stays in the committed words, unattributed).
  const claimAttributions: PreparedClaimAttribution[] = [];
  const proposedClaims: unknown[] = Array.isArray(proposal.claimAttributions) ? proposal.claimAttributions : [];
  for (const entry of proposedClaims) {
    if (claimAttributions.length >= MAX_CLAIM_ATTRIBUTIONS_PER_CU || !isRecord(entry) || !isAnchor(entry.anchor) || !isRecord(entry.claimant)
      || !isMember(CLAIM_FRAMES, entry.frame) || !isMember(CLAIMANT_KINDS, entry.claimant.kind)) {
      repairs.push('CLAIM_DROPPED');
      continue;
    }
    const mapped = locate(text, entry.anchor, repairs);
    const handleId = entry.claimant.handleId ?? null;
    const referenceIndex = entry.claimant.referenceIndex ?? null;
    const shapeOk = (handleId === null || isString(handleId))
      && (referenceIndex === null || (typeof referenceIndex === 'number' && Number.isSafeInteger(referenceIndex)));
    if (mapped === null || !shapeOk
      || claimantShape(entry.claimant.kind, handleId as string | null, referenceIndex as number | null, references, handleIds) !== 'OK') {
      repairs.push('CLAIM_DROPPED');
      continue;
    }
    claimAttributions.push({
      anchor: mapped.anchor,
      span: mapped.span,
      claimant: { kind: entry.claimant.kind, handleId: handleId as string | null, referenceIndex: referenceIndex as number | null },
      frame: entry.frame as ClaimFrame,
    });
  }

  // 5. Independent attention (§15): the model's judgement, made storable.
  const attention = normaliseAttention(proposal.attention, input, text, references, focusById, repairs);

  // 6. INTEL-RECOVERY-01 D1 - optional relation discoveries or corrections between topics known before this unit. The
  //    model's judgement is accepted as given; only identity and vocabulary are mechanical. One statement per pair.
  const topicRelations = normaliseTopicRelations(proposal.topicRelations, focusById, repairs);

  return {
    outcome: 'VALID',
    resolution: { functions, sequencePosition, targetCuId, references, claimAttributions, attention, ...(topicRelations.length > 0 ? { topicRelations } : {}) },
    repairs,
  };
}

/**
 * INTEL-RECOVERY-01 D1. An entry names two DIFFERENT focus candidates supplied in the prior context and a frozen relation;
 * anything else is dropped (TOPIC_RELATION_DROPPED). The first statement about a pair is kept, whichever side it is
 * stated from. Absent or empty is the normal answer: most units say nothing about how their subjects relate.
 */
function normaliseTopicRelations(
  value: unknown,
  focusById: ReadonlyMap<string, unknown>,
  repairs: FocusRepairCode[],
): FocusTopicRelation[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    repairs.push('TOPIC_RELATION_DROPPED');
    return [];
  }
  const kept: FocusTopicRelation[] = [];
  const pairs = new Set<string>();
  for (const entry of value) {
    const usable =
      isRecord(entry) &&
      isString(entry.focusCandidateId) &&
      isString(entry.relatedFocusCandidateId) &&
      entry.focusCandidateId !== entry.relatedFocusCandidateId &&
      focusById.has(entry.focusCandidateId) &&
      focusById.has(entry.relatedFocusCandidateId) &&
      isMember(FOCUS_TOPIC_RELATIONS, entry.relation);
    if (!usable || kept.length >= MAX_TOPIC_RELATIONS_PER_CU) {
      repairs.push('TOPIC_RELATION_DROPPED');
      continue;
    }
    const a = entry.focusCandidateId as string;
    const b = entry.relatedFocusCandidateId as string;
    const pair = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (pairs.has(pair)) {
      repairs.push('TOPIC_RELATION_DROPPED');
      continue;
    }
    pairs.add(pair);
    kept.push({ focusCandidateId: a, relatedFocusCandidateId: b, relation: entry.relation as FocusTopicRelation['relation'] });
  }
  return kept;
}

/** CU-10, repaired rather than refused: the stored state asserts exactly what the supplied identities support. */
function normaliseReference(
  entry: Record<string, unknown>,
  handleIds: ReadonlySet<string>,
  repairs: FocusRepairCode[],
): Pick<PreparedReferenceResolution, 'state' | 'resolvedHandleId' | 'candidateHandleIds' | 'newReference'> {
  const state: ReferenceResolutionState = isMember(REFERENCE_RESOLUTION_STATES, entry.state) ? entry.state : 'UNRESOLVED';
  if (state !== entry.state) repairs.push('REFERENCE_CARDINALITY_REPAIRED');
  const proposedCandidates: unknown[] = Array.isArray(entry.candidateHandleIds) ? entry.candidateHandleIds : [];
  const candidates = [...new Set(proposedCandidates.filter((id): id is string => isString(id) && handleIds.has(id)))];
  if (candidates.length !== proposedCandidates.length) repairs.push('REFERENCE_HANDLE_UNKNOWN');
  const proposedId = isString(entry.resolvedHandleId) ? entry.resolvedHandleId : null;
  const resolvedHandleId = proposedId !== null && handleIds.has(proposedId) ? proposedId : null;
  if (proposedId !== null && resolvedHandleId === null) repairs.push('REFERENCE_HANDLE_UNKNOWN');
  const newReference = entry.newReference === true;

  const unresolved = { state: 'UNRESOLVED' as const, resolvedHandleId: null, candidateHandleIds: [], newReference: false };
  if (state === 'RESOLVED') {
    // An existing identity wins over a second, new one (no duplication of a known referent).
    if (resolvedHandleId !== null) {
      if (newReference || candidates.length > 0) repairs.push('REFERENCE_CARDINALITY_REPAIRED');
      return { state, resolvedHandleId, candidateHandleIds: [], newReference: false };
    }
    if (proposedId === null && newReference) {
      if (candidates.length > 0) repairs.push('REFERENCE_CARDINALITY_REPAIRED');
      return { state, resolvedHandleId: null, candidateHandleIds: [], newReference: true };
    }
    repairs.push('REFERENCE_CARDINALITY_REPAIRED');
    return unresolved;
  }
  if (state === 'AMBIGUOUS') {
    if (candidates.length >= 2) {
      if (resolvedHandleId !== null || newReference) repairs.push('REFERENCE_CARDINALITY_REPAIRED');
      return { state, resolvedHandleId: null, candidateHandleIds: candidates, newReference: false };
    }
    repairs.push('REFERENCE_CARDINALITY_REPAIRED');
    return unresolved;
  }
  if (resolvedHandleId !== null || newReference || candidates.length > 0) repairs.push('REFERENCE_CARDINALITY_REPAIRED');
  return unresolved;
}

function normaliseAttention(
  value: Record<string, unknown>,
  input: ConversationalFocusEvaluationInput,
  text: string,
  references: PreparedReferenceResolution[],
  focusById: ReadonlyMap<string, { readonly focusCandidateId: string; readonly groundingHandleIds: readonly string[] }>,
  repairs: FocusRepairCode[],
): PreparedAttention {
  if (!isMember(ATTENTION_KINDS, value.kind)) {
    repairs.push('ATTENTION_UNRESOLVED');
    return UNRESOLVED_ATTENTION;
  }
  const kind: AttentionKind = value.kind;
  const reasonFor = (target: AttentionKind): AttentionReason => {
    if (isMember(ATTENTION_REASONS_BY_KIND[target], value.reason)) return value.reason;
    repairs.push('ATTENTION_REASON_REPAIRED');
    return DEFAULT_REASON[target];
  };

  if (kind === 'NO_INDEPENDENT_FOCUS') {
    if (value.existingFocusCandidateId != null || value.groundingAnchor != null) repairs.push('ATTENTION_DETAIL_DROPPED');
    return { kind, existingFocusCandidateId: null, grounding: null, reason: reasonFor(kind) };
  }

  if (kind === 'ATTEND_EXISTING_FOCUS') {
    // THR-11 as a hard rule is withdrawn: an implicit continuation («المكان ده», an omitted subject) of any focus of the
    // session is the model's judgement. The identity must still be a supplied focus.
    const focusId = isString(value.existingFocusCandidateId) ? value.existingFocusCandidateId : null;
    if (focusId === null || !focusById.has(focusId)) {
      repairs.push('ATTEND_UNKNOWN_FOCUS');
      return UNRESOLVED_ATTENTION;
    }
    if (value.groundingAnchor != null) repairs.push('ATTENTION_DETAIL_DROPPED');
    return { kind, existingFocusCandidateId: focusId, grounding: null, reason: reasonFor(kind) };
  }

  // START_NEW_FOCUS: no provider-authored id; the grounding is an exact excerpt of this unit.
  if (value.existingFocusCandidateId != null) repairs.push('ATTENTION_DETAIL_DROPPED');
  const grounding = isAnchor(value.groundingAnchor) ? locate(text, value.groundingAnchor, repairs) : null;
  if (grounding === null) {
    repairs.push('FOCUS_GROUNDING_UNUSABLE');
    return UNRESOLVED_ATTENTION;
  }
  let index = references.findIndex((reference) => sameAnchor(reference.anchor, grounding.anchor));
  if (index < 0 || references[index].state !== 'RESOLVED') {
    // H-3: the model named what the unit introduces, but did not (or not as RESOLVED) list it as a reference. The excerpt
    // it chose IS the new referent: it becomes the unit's RESOLVED new reference, exactly at that excerpt.
    //
    // Never at the cost of a duplicate identity: a mention the model itself judged AMBIGUOUS between known identities, or
    // an excerpt that is exactly the surface of a known identity, is not a NEW referent. That stays uncertain (CU-16).
    const knownSurface = input.priorContext.referenceHandles.some((handle) => handle.grounding.some((g) => g.exactSurface === grounding.anchor.text));
    if ((index >= 0 && references[index].state === 'AMBIGUOUS') || knownSurface) {
      repairs.push('FOCUS_GROUNDING_UNUSABLE');
      return UNRESOLVED_ATTENTION;
    }
    if (index < 0 && references.length >= MAX_REFERENCES_PER_CU) {
      repairs.push('FOCUS_GROUNDING_UNUSABLE');
      return UNRESOLVED_ATTENTION;
    }
    const promoted: PreparedReferenceResolution = {
      anchor: grounding.anchor, span: grounding.span, state: 'RESOLVED', resolvedHandleId: null, candidateHandleIds: [], newReference: true,
    };
    if (index < 0) {
      references.push(promoted);
      index = references.length - 1;
    } else {
      references[index] = promoted;
    }
    repairs.push('FOCUS_GROUNDING_PROMOTED');
  }
  const handle = references[index].resolvedHandleId;
  if (handle !== null) {
    // FIX-T03B1A-02, kept: an identity that already grounds a focus candidate is that locus. Attend it.
    const represented = input.priorContext.focusCandidates.find((focus) => focus.groundingHandleIds.includes(handle));
    if (represented) {
      repairs.push('START_CONVERTED_TO_ATTEND');
      return { kind: 'ATTEND_EXISTING_FOCUS', existingFocusCandidateId: represented.focusCandidateId, grounding: null, reason: reasonFor('ATTEND_EXISTING_FOCUS') };
    }
  }
  return { kind, existingFocusCandidateId: null, grounding, reason: reasonFor(kind) };
}

function claimantShape(
  kind: ClaimantKind,
  handleId: string | null,
  referenceIndex: number | null,
  references: readonly PreparedReferenceResolution[],
  handleIds: ReadonlySet<string>,
): 'OK' | 'INVALID' {
  switch (kind) {
    case 'CURRENT_CONVERSATIONAL_SPEAKER':
    case 'UNRESOLVED':
      return handleId === null && referenceIndex === null ? 'OK' : 'INVALID';
    case 'REFERENCE_HANDLE':
      return handleId !== null && referenceIndex === null && handleIds.has(handleId) ? 'OK' : 'INVALID';
    case 'NEW_CURRENT_CU_REFERENCE': {
      if (handleId !== null || referenceIndex === null) return 'INVALID';
      const reference = references[referenceIndex];
      return reference !== undefined && reference.state === 'RESOLVED' && reference.newReference ? 'OK' : 'INVALID';
    }
    default:
      return 'INVALID';
  }
}
