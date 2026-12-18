// ISR-01 Stage 2 (WP2.1) - the three views of ONE validated interpretation.
//
// The existing canonical chain (`ConversationalFocusEvaluatorService.evaluateSequence` -> canonicalizer ->
// `ThreadLayerWalk` -> the atomic commit) asks three judges, unit by unit. Under the INTERPRETATION mode the model has
// already answered once for the whole item; these views answer the chain's questions FROM that one answer, through the
// three existing provider interfaces. Nothing here judges meaning: each view looks up what the interpretation said about
// the unit under evaluation (`request.currentCu.cuId`) and expresses it in the shape the frozen validator of that judge
// accepts - without repairs, by construction. The frozen validators, reducers, DB validators and the commit therefore
// keep every guarantee; only WHO judged changed.
//
// What the views must satisfy (read from the frozen code, never loosened):
//   focus        START_NEW_FOCUS carries a grounding anchor that is exact committed text of the unit AND the same anchor
//                as a RESOLVED new reference; ATTEND names a supplied focus candidate; reasons belong to their kind.
//   continuity   BIND_EXISTING cites a current RESOLVED reference whose handle grounds the focus (the canonical bundle's
//                own `grounding_reference_index`) and an existing identity-evidence item of exactly that Thread.
//   establishment evidence includes the current unit; every prior evidence unit attended the SAME focus; TE-01 is the
//                selecting USER unit alone; TE-02 / TE-03 include a unit the person said.
// When the interpretation cannot be expressed within those rules the view answers the truthful smaller thing
// (uncertain attention, DISTINCT_NEW with no establishment, NO_ESTABLISHMENT): the focus stays an open strand and a
// later unit or consolidation asks again. It never bends the shape to force a Thread.
//
// Pure and deterministic: no I/O, no clock, no state between calls.

import {
  ATTENTION_REASONS_BY_KIND,
  type AttentionKind,
  type AttentionReason,
  type ExtractiveAnchor,
  type FocusCandidate,
} from '../conversational-focus/conversational-focus.types';
import { mapFocusAnchor } from '../conversational-focus/focus-anchor-mapper';
import type {
  FocusResolutionProposal,
  FocusResolutionProvider,
  FocusResolutionRequest,
  ReferenceResolutionProposal,
} from '../conversational-focus/focus-resolution-provider.types';
import type {
  ThreadEstablishmentProposal,
  ThreadEstablishmentProvider,
  ThreadEstablishmentRequest,
} from '../thread-establishment/thread-establishment-provider.types';
import { TOPIC_RELATIONS, type RelatedTopicProposal, type TopicRelation } from '../thread-establishment/thread-understanding';
import type {
  ThreadContinuityProvider,
  ThreadContinuityResolutionProposal,
  ThreadContinuityResolutionRequest,
  ThreadContinuityScreeningProposal,
  ThreadContinuityScreeningRequest,
} from '../thread-lifecycle/thread-continuity-provider.types';
import { compareThreadIdText } from '../thread-lifecycle/thread-continuity.types';
import { wholeUnitAnchor } from './arabic-span-locator';
import type { InterpretationRequest } from './interpretation.types';
import type { ValidatedInterpretation, ValidatedSubject, ValidatedUnitReading } from './interpretation-validator';

export interface InterpretationJudges {
  readonly focus: FocusResolutionProvider;
  readonly continuity: ThreadContinuityProvider;
  readonly establishment: ThreadEstablishmentProvider;
  /**
   * Stage 2 targeted correction: the subjects the interpretation read as a topic that this view could not offer to the
   * chain at ANY unit of the item, each with the content-free reason. Read after the walk. A subject offered at a later
   * unit of the item is not listed. Nothing here is silent any more: the caller records these as held (the item is then
   * partly understood and owed, CA-07).
   */
  establishmentDeclines(): readonly EstablishmentDeclineCode[];
}

/** Why the view could not express an establishment the interpretation read, within the frozen rules. Closed, content-free. */
export const ESTABLISHMENT_DECLINE_CODES = Object.freeze([
  'EST_DECLINED_NOT_ATTENDED', 'EST_DECLINED_SELECTION_NOT_AT_UNIT', 'EST_DECLINED_EVIDENCE_NOT_YET_VISIBLE',
  'EST_DECLINED_RETURN_NOT_PROVEN', 'EST_DECLINED_NO_SAME_STRAND_EVIDENCE', 'EST_DECLINED_NO_PERSON_EVIDENCE',
] as const);
export type EstablishmentDeclineCode = (typeof ESTABLISHMENT_DECLINE_CODES)[number];

/** Where one unit's attention goes, in the chain's terms. */
type UnitPlan =
  | { readonly kind: 'NONE' }
  /** A focus the conversation already has. `bind`: it is not yet a topic and the interpretation says which topic it is. */
  | { readonly kind: 'STRAND'; readonly focusCandidateId: string; readonly bind: boolean }
  /** A focus this item itself starts, at `firstCuId`; later units of the item attend the focus that unit started. */
  | { readonly kind: 'ITEM_FOCUS'; readonly firstCuId: string; readonly bind: boolean };

/** The first frozen reason of each kind a confident reading may fall back to (the frozen normaliser's own defaults for a focus). */
const FALLBACK_REASON: Readonly<Record<AttentionKind, AttentionReason>> = Object.freeze({
  NO_INDEPENDENT_FOCUS: 'INCIDENTAL_OR_SUBORDINATE',
  ATTEND_EXISTING_FOCUS: 'DIRECT_SUBJECT',
  START_NEW_FOCUS: 'DIRECT_SUBJECT',
});
const reasonFor = (kind: AttentionKind, reason: AttentionReason): AttentionReason =>
  (ATTENTION_REASONS_BY_KIND[kind].includes(reason) ? reason : FALLBACK_REASON[kind]);

const UNRESOLVED_ATTENTION: FocusResolutionProposal['attention'] = Object.freeze<FocusResolutionProposal['attention']>({
  kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, groundingAnchor: null, reason: 'UNRESOLVED_ATTENTION',
});
const UNCERTAIN_FOCUS: FocusResolutionProposal = Object.freeze<FocusResolutionProposal>({
  functions: ['FUNCTION_UNRESOLVED'], sequencePosition: 'UNMARKED', targetCuId: null, references: [], claimAttributions: [], attention: UNRESOLVED_ATTENTION,
});
const DISTINCT_NEW: ThreadContinuityResolutionProposal = Object.freeze<ThreadContinuityResolutionProposal>({
  decision: 'DISTINCT_NEW', threadId: null, candidateThreadIds: [], currentEvidenceReferenceIndexes: [], priorEvidenceRefs: [],
});
const NO_ESTABLISHMENT: ThreadEstablishmentProposal = Object.freeze<ThreadEstablishmentProposal>({
  decision: 'NO_ESTABLISHMENT', path: null, evidenceCuIds: [], explicitSelectionAnchor: null, topicName: null, relatedTopics: [],
});
const FOCUS_BEARING: readonly string[] = ['START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS'];

/**
 * The three judges of the existing chain, answering from ONE validated interpretation. An envelope that was REJECTED has
 * no readings: every unit is then uncertain (kept, no focus, no Thread action) - the caller records the item as owed.
 */
export function interpretationJudges(validated: ValidatedInterpretation, request: InterpretationRequest): InterpretationJudges {
  const units: readonly ValidatedUnitReading[] = validated.outcome === 'VALID' ? validated.units : [];
  const subjects: readonly ValidatedSubject[] = validated.outcome === 'VALID' ? validated.subjects : [];
  const readingByCuId = new Map(units.map((reading) => [reading.cuId, reading]));
  const indexByCuId = new Map(units.map((reading, index) => [reading.cuId, index]));
  const topicByRef = new Map(request.topics.map((topic) => [topic.ref, topic]));
  const topicByThreadId = new Map(request.topics.map((topic) => [topic.threadId, topic]));
  /** thread id -> the focus of THIS conversation already bound to it (one Thread has at most one binding per Session). */
  const boundStrandByThreadId = new Map<string, string>();
  for (const strand of request.strands) {
    const topic = strand.topicRef === null ? undefined : topicByRef.get(strand.topicRef);
    if (topic !== undefined && !boundStrandByThreadId.has(topic.threadId)) boundStrandByThreadId.set(topic.threadId, strand.focusCandidateId);
  }

  /** The validated subject reading a unit's reading points at, when one was kept. */
  const subjectOf = (reading: ValidatedUnitReading): ValidatedSubject | undefined => {
    const subject = reading.subject;
    if (subject.kind === 'NEW') return subjects.find((entry) => entry.ref === subject.subjectRef);
    if (subject.kind === 'STRAND') return subjects.find((entry) => entry.strandFocusCandidateId === subject.focusCandidateId);
    return undefined;
  };
  // P-3: strands that are ONE matter are read together. The open strand a unit's subject continues: the one the
  // interpretation names (`continues`), or - when the unit that opens a new subject is itself read as an elaboration or a
  // correction of an earlier unit - the open strand that earlier unit attends (the reading's own words: an elaboration
  // goes on with the matter it elaborates). Only strands that are not yet a topic: a known topic is joined through sameAs.
  const openStrandIds = new Set(request.strands.filter((strand) => strand.topicRef === null).map((strand) => strand.focusCandidateId));
  const strandIdByRef = new Map(request.strands.map((strand) => [strand.ref, strand.focusCandidateId]));
  const strandOfEpisodeUnit = new Map<string, string>();
  for (const prior of request.episode) {
    const id = prior.strandRef === null ? undefined : strandIdByRef.get(prior.strandRef);
    if (id !== undefined && openStrandIds.has(id)) strandOfEpisodeUnit.set(prior.cuId, id);
  }
  const CONTINUING_REASONS: readonly string[] = ['SUBSTANTIVE_ELABORATION', 'LOCAL_CLARIFICATION_OR_CORRECTION'];
  const continuedStrandOf = (reading: ValidatedUnitReading): string | null => {
    const named = subjectOf(reading)?.continuesFocusCandidateId ?? null;
    if (named !== null) return openStrandIds.has(named) ? named : null;
    const subject = reading.subject;
    if (subject.kind !== 'NEW') return null;
    const opening = units.find((candidate) => candidate.subject.kind === 'NEW' && candidate.subject.subjectRef === subject.subjectRef);
    if (opening === undefined || opening.replyToCuId === null || !CONTINUING_REASONS.includes(opening.reason)) return null;
    return strandOfEpisodeUnit.get(opening.replyToCuId) ?? null;
  };
  /** The known topic the interpretation says the unit is about, if any. */
  const threadOf = (reading: ValidatedUnitReading): string | null => {
    const subject = reading.subject;
    if (subject.kind === 'TOPIC') return subject.threadId;
    if (subject.kind === 'STRAND') return subject.topicThreadId ?? subjectOf(reading)?.sameAsThreadId ?? null;
    if (subject.kind === 'NEW') return subjectOf(reading)?.sameAsThreadId ?? null;
    return null;
  };
  /** What groups the units of this item that open ONE focus together: the known topic, or the new subject. */
  const itemFocusKey = (reading: ValidatedUnitReading): string | null => {
    if (reading.subject.kind === 'NONE' || reading.subject.kind === 'STRAND') return null;
    const threadId = threadOf(reading);
    if (threadId !== null) return boundStrandByThreadId.has(threadId) ? null : `T:${threadId}`;
    return reading.subject.kind === 'NEW' ? `N:${reading.subject.subjectRef}` : null;
  };
  const planOf = (reading: ValidatedUnitReading): UnitPlan => {
    const subject = reading.subject;
    if (subject.kind === 'NONE') return { kind: 'NONE' };
    const threadId = threadOf(reading);
    // The topic already has its focus in this conversation: attend that focus, whatever words pointed at it.
    const bound = threadId === null ? undefined : boundStrandByThreadId.get(threadId);
    if (bound !== undefined) return { kind: 'STRAND', focusCandidateId: bound, bind: false };
    const continued = threadId === null ? continuedStrandOf(reading) : null;
    if (continued !== null) return { kind: 'STRAND', focusCandidateId: continued, bind: false };
    if (subject.kind === 'STRAND') return { kind: 'STRAND', focusCandidateId: subject.focusCandidateId, bind: threadId !== null };
    const key = itemFocusKey(reading);
    const first = units.find((candidate) => itemFocusKey(candidate) === key) as ValidatedUnitReading;
    return { kind: 'ITEM_FOCUS', firstCuId: first.cuId, bind: threadId !== null };
  };

  // ---------------------------------------------------------------- focus
  const focus: FocusResolutionProvider = {
    async propose(req: FocusResolutionRequest): Promise<FocusResolutionProposal> {
      const reading = readingByCuId.get(req.currentCu.cuId);
      if (reading === undefined) return UNCERTAIN_FOCUS;
      const text = req.currentCu.committedText;
      // The anchor was located in this unit's text; should the committed text differ, the unit is cited as a whole.
      const fits = mapFocusAnchor(text, reading.anchor).outcome === 'MAPPED';
      const anchor: ExtractiveAnchor = fits ? reading.anchor : wholeUnitAnchor(text);
      const located = fits && reading.anchorHow !== 'WHOLE_UNIT';
      const base = {
        functions: reading.functions,
        sequencePosition: reading.position,
        targetCuId: reading.replyToCuId !== null && req.priorCus.some((cu) => cu.cuId === reading.replyToCuId) ? reading.replyToCuId : null,
        claimAttributions: [],
      };
      const unresolved: FocusResolutionProposal = { ...base, references: [], attention: UNRESOLVED_ATTENTION };
      const attend = (candidate: FocusCandidate | undefined, bind: boolean): FocusResolutionProposal => {
        if (candidate === undefined) return unresolved;
        // A RESOLVED reference to the focus's own grounding handle, at the words that point at it. Without located
        // words the continuation is identity-free (the frozen "implicit continuation") - except when the focus is about
        // to be bound to a known topic: the binding must cite this unit, so the unit is cited as a whole (CA-06).
        const handleId = candidate.groundingHandleIds.find((id) => req.referenceHandles.some((handle) => handle.handleId === id));
        const references: ReferenceResolutionProposal[] = handleId !== undefined && (located || bind) && mapFocusAnchor(text, anchor).outcome === 'MAPPED'
          ? [{ anchor, state: 'RESOLVED', resolvedHandleId: handleId, candidateHandleIds: [], newReference: false }]
          : [];
        return {
          ...base,
          references,
          attention: {
            kind: 'ATTEND_EXISTING_FOCUS', existingFocusCandidateId: candidate.focusCandidateId, groundingAnchor: null,
            reason: reasonFor('ATTEND_EXISTING_FOCUS', reading.reason),
          },
        };
      };

      const plan = planOf(reading);
      if (plan.kind === 'NONE') {
        return {
          ...base,
          references: [],
          attention: { kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, groundingAnchor: null, reason: reasonFor('NO_INDEPENDENT_FOCUS', reading.reason) },
        };
      }
      if (plan.kind === 'STRAND') return attend(req.focusCandidates.find((candidate) => candidate.focusCandidateId === plan.focusCandidateId), plan.bind);
      if (plan.firstCuId !== reading.cuId) {
        // A later unit of the item: the focus its first unit started is now a supplied candidate grounded by that unit.
        return attend(req.focusCandidates.find((candidate) => candidate.priorGroundingCuIds[0] === plan.firstCuId)
          ?? req.focusCandidates.find((candidate) => candidate.priorGroundingCuIds.includes(plan.firstCuId)), plan.bind);
      }
      if (mapFocusAnchor(text, anchor).outcome !== 'MAPPED') return unresolved;
      return {
        ...base,
        references: [{ anchor, state: 'RESOLVED', resolvedHandleId: null, candidateHandleIds: [], newReference: true }],
        attention: { kind: 'START_NEW_FOCUS', existingFocusCandidateId: null, groundingAnchor: anchor, reason: reasonFor('START_NEW_FOCUS', reading.reason) },
      };
    },
  };

  // ---------------------------------------------------------------- continuity
  /** What the interpretation says about the identity of the unit's focus, restricted to the supplied candidates. */
  const identityAmong = (cuId: string, candidateIds: readonly string[]): { readonly same: string | null; readonly unsure: readonly string[] } => {
    const reading = readingByCuId.get(cuId);
    if (reading === undefined) return { same: null, unsure: [] };
    const threadId = threadOf(reading);
    if (threadId !== null) return { same: candidateIds.includes(threadId) ? threadId : null, unsure: [] };
    const unsure = (subjectOf(reading)?.unsureBetweenThreadIds ?? []).filter((id) => candidateIds.includes(id));
    return { same: null, unsure: [...unsure].sort(compareThreadIdText) };
  };
  const continuity: ThreadContinuityProvider = {
    async screen(req: ThreadContinuityScreeningRequest): Promise<ThreadContinuityScreeningProposal> {
      const identity = identityAmong(req.currentCu.cuId, req.candidates.map((candidate) => candidate.threadId));
      return { possibleSameThreadIds: identity.same !== null ? [identity.same] : identity.unsure };
    },
    async resolve(req: ThreadContinuityResolutionRequest): Promise<ThreadContinuityResolutionProposal> {
      const identity = identityAmong(req.currentCu.cuId, req.candidates.map((candidate) => candidate.threadId));
      if (identity.same !== null) {
        const dossier = req.candidates.find((candidate) => candidate.threadId === identity.same);
        // Prior evidence: an existing identity-evidence item of exactly that Thread, the person's own when there is one.
        const prior = dossier?.identityEvidence.find((item) => item.sourceRole === 'USER') ?? dossier?.identityEvidence[0];
        // Current evidence: the unit's own RESOLVED reference that grounds the focus, as the canonical bundle names it.
        const index = req.currentFocusSemantics.attention.grounding_reference_index;
        return {
          decision: 'BIND_EXISTING',
          threadId: identity.same,
          candidateThreadIds: [],
          currentEvidenceReferenceIndexes: index === null ? [] : [index],
          priorEvidenceRefs: prior === undefined ? [] : [{ cuId: prior.cuId, exactSurface: prior.exactSurface }],
        };
      }
      if (identity.unsure.length >= 2) {
        return { decision: 'AMBIGUOUS_EXISTING', threadId: null, candidateThreadIds: identity.unsure, currentEvidenceReferenceIndexes: [], priorEvidenceRefs: [] };
      }
      return DISTINCT_NEW;
    },
  };

  // ---------------------------------------------------------------- establishment
  /** subject ref -> why it was last declined; removed when the subject is offered to the chain. */
  const declinedBySubject = new Map<string, EstablishmentDeclineCode>();
  const offered = new Set<string>();
  const establishment: ThreadEstablishmentProvider = {
    async propose(req: ThreadEstablishmentRequest): Promise<ThreadEstablishmentProposal> {
      const currentCuId = req.currentCu.cuId;
      const reading = readingByCuId.get(currentCuId);
      const subject = reading === undefined ? undefined : subjectOf(reading);
      const attention = req.currentFocusSemantics.attention;
      const target = FOCUS_BEARING.includes(attention.kind) ? attention.emerging_focus_id : null;
      if (subject === undefined || !subject.establish || subject.path === null || subject.sameAsThreadId !== null) return NO_ESTABLISHMENT;
      const decline = (code: EstablishmentDeclineCode): ThreadEstablishmentProposal => {
        if (!offered.has(subject.ref)) declinedBySubject.set(subject.ref, code);
        return NO_ESTABLISHMENT;
      };
      const offer = <T extends ThreadEstablishmentProposal>(proposal: T): T => {
        offered.add(subject.ref);
        declinedBySubject.delete(subject.ref);
        return proposal;
      };
      if (target === null) return decline('EST_DECLINED_NOT_ATTENDED');

      // Every cited unit of this item must already be visible: a decision never rests on a unit after it.
      const currentIndex = indexByCuId.get(currentCuId) as number;
      const understanding = { topicName: subject.name, relatedTopics: relatedTopicsOf(subject, req) };

      if (subject.path === 'TE-01') {
        // The selecting USER unit, alone, at that unit.
        const selection = subject.selectionAnchor;
        if (selection === null || selection.cuId !== currentCuId || req.currentCu.sourceRole !== 'USER'
          || mapFocusAnchor(req.currentCu.committedText, selection.anchor).outcome !== 'MAPPED') return decline('EST_DECLINED_SELECTION_NOT_AT_UNIT');
        return offer({ decision: 'ESTABLISH_THREAD', path: 'TE-01', evidenceCuIds: [currentCuId], explicitSelectionAnchor: selection.anchor, ...understanding });
      }

      if (subject.evidenceCuIds.some((cuId) => (indexByCuId.get(cuId) ?? -1) > currentIndex)) return decline('EST_DECLINED_EVIDENCE_NOT_YET_VISIBLE');
      // Prior evidence the frozen validator accepts: a supplied prior unit whose canonical attention is on the SAME focus.
      const position = new Map(req.priorCus.map((cu, index) => [cu.cuId, index]));
      const sameFocus = new Set(req.focusAttentionHistory
        .filter((entry) => FOCUS_BEARING.includes(entry.attentionKind) && entry.emergingFocusId === target && position.has(entry.cuId))
        .map((entry) => entry.cuId));
      const priorEvidence = new Set(subject.evidenceRefs.map((ref) => ref.cuId).filter((cuId) => cuId !== currentCuId && sameFocus.has(cuId)));

      if (subject.path === 'TE-03') {
        // The return boundary is the frozen one: the LATEST prior unit on this focus (cited or not - it is the same focus
        // by identity), then committed material whose attention lay elsewhere, then an independent return.
        const latest = [...sameFocus].sort((left, right) => (position.get(right) as number) - (position.get(left) as number))[0];
        if (latest === undefined || attention.reason === 'LOCAL_CLARIFICATION_OR_CORRECTION') return decline('EST_DECLINED_RETURN_NOT_PROVEN');
        const boundary = position.get(latest) as number;
        const departed = req.focusAttentionHistory.some((entry) =>
          (position.get(entry.cuId) ?? -1) > boundary && entry.emergingFocusId !== target && entry.attentionReason !== 'LOCAL_CLARIFICATION_OR_CORRECTION');
        if (!departed) return decline('EST_DECLINED_RETURN_NOT_PROVEN');
        priorEvidence.add(latest);
      }
      if (priorEvidence.size === 0 && subject.path === 'TE-02') {
        // P-3: the units on this focus are this subject's by identity, cited or not (the reasoning of the return boundary
        // above): what the person said earlier on the strand counts together with this unit.
        const own = [...sameFocus].filter((cuId) => req.priorCus.find((cu) => cu.cuId === cuId)?.sourceRole === 'USER')
          .sort((left, right) => (position.get(right) as number) - (position.get(left) as number))[0];
        if (own !== undefined) priorEvidence.add(own);
      }
      if (priorEvidence.size === 0) return decline('EST_DECLINED_NO_SAME_STRAND_EVIDENCE');
      const evidenceCuIds = [...[...priorEvidence].sort((left, right) => (position.get(left) as number) - (position.get(right) as number)), currentCuId];
      // THR-06 / THR-13: QANDEEL's units never establish alone.
      const role = new Map<string, 'USER' | 'ASSISTANT'>(req.priorCus.map((cu) => [cu.cuId, cu.sourceRole]));
      role.set(currentCuId, req.currentCu.sourceRole);
      if (!evidenceCuIds.some((cuId) => role.get(cuId) === 'USER')) return decline('EST_DECLINED_NO_PERSON_EVIDENCE');
      return offer({ decision: 'ESTABLISH_THREAD', path: subject.path, evidenceCuIds, explicitSelectionAnchor: null, ...understanding });
    },
  };

  /**
   * The establishment request names known topics by its own opaque refs and their committed surfaces; Thread ids are
   * internal to the walk. A relation is carried only when exactly one known topic has the same surfaces as the related
   * topic; otherwise it is omitted here (it is also delivered, with its evidence, by `interpretationKnowledge`).
   */
  function relatedTopicsOf(subject: ValidatedSubject, req: ThreadEstablishmentRequest): RelatedTopicProposal[] {
    const key = (surfaces: readonly string[]): string => [...new Set(surfaces.filter((surface) => surface.trim().length > 0))].sort().join('\u0000');
    const related: RelatedTopicProposal[] = [];
    for (const relation of subject.related) {
      const topic = topicByThreadId.get(relation.threadId);
      if (topic === undefined || !(TOPIC_RELATIONS as readonly string[]).includes(relation.relation)) continue;
      const wanted = key(topic.surfaces);
      const matches = wanted.length === 0 ? [] : (req.knownTopics ?? []).filter((known) => key(known.surfaces) === wanted);
      if (matches.length !== 1 || related.some((kept) => kept.topicRef === matches[0].topicRef)) continue;
      related.push({ topicRef: matches[0].topicRef, relation: relation.relation as TopicRelation });
    }
    return related;
  }

  // A subject read as a topic that no unit of the item points at through a focus the chain evaluated is declined too:
  // its establishment was never asked.
  const establishmentDeclines = (): readonly EstablishmentDeclineCode[] => {
    const codes = new Set<EstablishmentDeclineCode>(declinedBySubject.values());
    const bound = new Set(request.strands.filter((strand) => strand.topicRef !== null).map((strand) => strand.focusCandidateId));
    for (const subject of subjects) {
      if (subject.strandFocusCandidateId !== null && bound.has(subject.strandFocusCandidateId)) continue; // already a topic: nothing was lost
      if (subject.establish && subject.sameAsThreadId === null && !offered.has(subject.ref) && !declinedBySubject.has(subject.ref)) codes.add('EST_DECLINED_NOT_ATTENDED');
    }
    return ESTABLISHMENT_DECLINE_CODES.filter((code) => codes.has(code));
  };

  return { focus, continuity, establishment, establishmentDeclines };
}
