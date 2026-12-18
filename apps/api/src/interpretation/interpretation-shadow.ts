// ISR-01 Stage 2 (WP2.1) - what the interpretation is compared against in SHADOW, and what it writes after commit in ACTIVE.
//
// SHADOW: the legacy judges write as today; afterwards, detached and off the reply path, the interpretation runs on the
// same pre-commit input and ONE content-free decision record is written. `compareWithLegacy` produces that record's reason
// code: counts only - no text, no id - so the comparison can be read without reading anybody's conversation.
//
// ACTIVE: the chain commits identity (focuses, Threads, bindings) through the frozen writer. What the interpretation
// understood beyond identity - a name, a gist, a relation - is knowledge about a Thread that exists only AFTER that
// commit, so it is delivered here, resolved to Thread ids, each item with the evidence it rests on and its owners
// (CA-06: "A durable item states its content in a self-contained sentence and cites the evidence that supports it").
//
// Pure: no I/O.

import type { FocusTopicRelationKind } from '../conversational-focus/conversational-focus.types';
import type { InterpretationRequest } from './interpretation.types';
import type { ValidatedEvidenceRef, ValidatedInterpretation, ValidatedSubject, ValidatedUnitReading } from './interpretation-validator';

/** What the legacy chain committed for one unit of the same item. */
export interface LegacyUnitDecision {
  readonly cuId: string;
  /** The Thread the unit's focus is bound to after the legacy commit, or null. */
  readonly threadId: string | null;
  /** True on the unit at which the legacy chain established that Thread (ESTABLISH_NEW). */
  readonly established: boolean;
}

export interface ShadowComparison {
  /** `^[A-Z][A-Z0-9_]{2,63}$`, e.g. `AGREE_5_OF_7_NEW_1_VS_2_REJ_0`. */
  readonly reasonCode: string;
  readonly agree: number;
  readonly units: number;
  /** Topics the interpretation would establish / the legacy chain established, in this item. */
  readonly interpretationNew: number;
  readonly legacyNew: number;
  /** Proposals of the interpretation the validator refused. */
  readonly rejected: number;
}

const subjectOfReading = (reading: ValidatedUnitReading, subjects: readonly ValidatedSubject[]): ValidatedSubject | undefined => {
  const subject = reading.subject;
  if (subject.kind === 'NEW') return subjects.find((entry) => entry.ref === subject.subjectRef);
  if (subject.kind === 'STRAND') return subjects.find((entry) => entry.strandFocusCandidateId === subject.focusCandidateId);
  return undefined;
};

/**
 * Unit by unit: do the two readings put the unit on the same topic? Both on no topic agree; both on the same known
 * Thread agree; both on a topic NEW in this item agree when the pairing of new topics is consistent across the item (the
 * interpretation's N1 is the legacy chain's same new Thread everywhere). Content-free.
 */
export function compareWithLegacy(
  validated: ValidatedInterpretation,
  request: InterpretationRequest,
  legacy: readonly LegacyUnitDecision[],
): ShadowComparison {
  const total = request.units.length;
  const legacyNewThreads = new Set(legacy.filter((unit) => unit.established && unit.threadId !== null).map((unit) => unit.threadId as string));
  if (validated.outcome !== 'VALID') {
    return { reasonCode: `ENVELOPE_REJECTED_OF_${total}_NEW_0_VS_${legacyNewThreads.size}`, agree: 0, units: total, interpretationNew: 0, legacyNew: legacyNewThreads.size, rejected: 0 };
  }
  const legacyByCuId = new Map(legacy.map((unit) => [unit.cuId, unit]));
  const pairedThread = new Map<string, string>();
  const pairedSubject = new Map<string, string>();
  let agree = 0;
  for (const reading of validated.units) {
    const subject = subjectOfReading(reading, validated.subjects);
    const known = reading.subject.kind === 'TOPIC' ? reading.subject.threadId
      : reading.subject.kind === 'STRAND' ? reading.subject.topicThreadId ?? subject?.sameAsThreadId ?? null
        : subject?.sameAsThreadId ?? null;
    const fresh = known === null && subject !== undefined && subject.establish ? subject.ref : null;
    const legacyThread = legacyByCuId.get(reading.cuId)?.threadId ?? null;
    if (legacyThread === null) {
      if (known === null && fresh === null) agree += 1;
    } else if (legacyNewThreads.has(legacyThread)) {
      if (fresh === null) continue;
      const thread = pairedThread.get(fresh);
      const ref = pairedSubject.get(legacyThread);
      if (thread === undefined && ref === undefined) {
        pairedThread.set(fresh, legacyThread);
        pairedSubject.set(legacyThread, fresh);
        agree += 1;
      } else if (thread === legacyThread && ref === fresh) {
        agree += 1;
      }
    } else if (known === legacyThread) {
      agree += 1;
    }
  }
  const interpretationNew = validated.subjects.filter((subject) => subject.establish).length;
  const rejected = validated.rejections.length;
  return {
    reasonCode: `AGREE_${agree}_OF_${total}_NEW_${interpretationNew}_VS_${legacyNewThreads.size}_REJ_${rejected}`,
    agree,
    units: total,
    interpretationNew,
    legacyNew: legacyNewThreads.size,
    rejected,
  };
}

/** One piece of knowledge about a Thread, to be written as an understanding revision with its evidence items. */
export type InterpretationKnowledge =
  | { readonly kind: 'NAME'; readonly threadId: string; readonly text: string; readonly evidenceRefs: readonly ValidatedEvidenceRef[] }
  | { readonly kind: 'GIST'; readonly threadId: string; readonly text: string; readonly evidenceRefs: readonly ValidatedEvidenceRef[] }
  | {
      readonly kind: 'RELATION';
      readonly threadId: string;
      readonly relatedThreadId: string;
      readonly relation: FocusTopicRelationKind;
      readonly evidenceRefs: readonly ValidatedEvidenceRef[];
    }
  /**
   * Stage 2 targeted correction: an EARLIER unit of the conversation that the interpretation cites as carrying the
   * subject that has now become (or joined) the topic. The frozen chain places a unit only from the unit at which its
   * focus became a topic, so what the person said about the subject BEFORE that would stay outside its own topic. It is
   * written as a re-attribution of that unit, from this instant on (never earlier), and only when the unit belongs to no
   * topic: it fills in, it never takes a unit from another topic.
   */
  | { readonly kind: 'ATTRIBUTION'; readonly threadId: string; readonly cuId: string; readonly evidenceRefs: readonly ValidatedEvidenceRef[] };

/**
 * The post-commit knowledge of one interpretation. `resolveThreadOfUnit` answers the Thread a unit's focus is bound to
 * AFTER the commit (null when it stayed a strand): a subject that did not become or join a Thread yields nothing.
 *   - a subject established in this item: its name, its gist, its relations;
 *   - a subject that IS a known topic (`sameAs`): its relations only - what a known topic is called or how it is
 *     described changes through a topic update, never as a side effect of a return to it;
 *   - a topic update: the name and / or gist it states;
 *   - for a subject established or bound in this item: the EARLIER units its evidence cites, each as an attribution.
 * Every item passed the validator's ownership rule; its `evidenceRefs` are exactly the units it rests on.
 */
export function interpretationKnowledge(
  validated: ValidatedInterpretation,
  request: InterpretationRequest,
  resolveThreadOfUnit: (cuId: string) => string | null,
): InterpretationKnowledge[] {
  if (validated.outcome !== 'VALID') return [];
  const knownThreads = new Set(request.topics.map((topic) => topic.threadId));
  const itemUnits = new Set(request.units.map((unit) => unit.cuId));
  const episodeUnits = new Set(request.episode.map((prior) => prior.cuId));
  /** One earlier unit is offered to ONE topic: the first subject (in the answer's order) that cites it. */
  const attributed = new Set<string>();
  const knowledge: InterpretationKnowledge[] = [];
  for (const subject of validated.subjects) {
    const pointing = validated.units.filter((reading) => subjectOfReading(reading, [subject]) !== undefined);
    const committed = pointing.map((reading) => resolveThreadOfUnit(reading.cuId)).find((threadId): threadId is string => threadId !== null) ?? null;
    const threadId = committed;
    // A stated identity the commit did not carry out (held, or bound elsewhere) is not written around the commit.
    if (threadId === null || (subject.sameAsThreadId !== null && threadId !== subject.sameAsThreadId)) continue;
    const evidenceRefs = subject.evidenceRefs;
    if (subject.sameAsThreadId === null) {
      if (subject.name !== null) knowledge.push({ kind: 'NAME', threadId, text: subject.name, evidenceRefs });
      if (subject.gist !== null) knowledge.push({ kind: 'GIST', threadId, text: subject.gist, evidenceRefs });
    }
    for (const related of subject.related) {
      if (related.threadId === threadId || !knownThreads.has(related.threadId)) continue;
      knowledge.push({ kind: 'RELATION', threadId, relatedThreadId: related.threadId, relation: related.relation, evidenceRefs });
    }
    // The earlier units of the conversation this subject's evidence cites (the units of THIS item are placed by the commit).
    for (const cuId of subject.evidenceCuIds) {
      if (itemUnits.has(cuId) || !episodeUnits.has(cuId) || attributed.has(cuId)) continue;
      attributed.add(cuId);
      knowledge.push({ kind: 'ATTRIBUTION', threadId, cuId, evidenceRefs });
    }
    // P-4: the units of an EARLIER conversation's open matter that this subject continues (the same rule: only a unit
    // that belongs to no topic, from this instant on, never earlier).
    for (const cuId of subject.continuesEarlier?.unitIds ?? []) {
      if (itemUnits.has(cuId) || attributed.has(cuId)) continue;
      attributed.add(cuId);
      knowledge.push({ kind: 'ATTRIBUTION', threadId, cuId, evidenceRefs });
    }
  }
  for (const update of validated.topicUpdates) {
    if (update.name !== null) knowledge.push({ kind: 'NAME', threadId: update.threadId, text: update.name, evidenceRefs: update.evidenceRefs });
    if (update.gist !== null) knowledge.push({ kind: 'GIST', threadId: update.threadId, text: update.gist, evidenceRefs: update.evidenceRefs });
  }
  return knowledge;
}
