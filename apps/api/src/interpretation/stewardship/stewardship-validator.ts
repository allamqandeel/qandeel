// ISR-01 ARC 1 Stage 3 (WP3.1, contract §4 "Its validator enforces §2.2 – §2.3 before the writer does") - the strict
// validation of ONE stewardship answer.
//
// The posture of `consolidation-validator.ts`: only an answer that is not an envelope at all is REJECTED (a failure of the
// provider); inside it, the one act stands or is REFUSED with a content-free code (a verdict, never a failure); `act: null`
// is NONE. The ownership rule is the interpretation's (CA-06, `ownershipOf`): nothing rests only on ANDEEL's words, nor
// only on what is PROPOSED, HYPOTHETICAL or INFERRED, nor only on doubtfully heard words. A MERGE rests on an IDENTITY
// item on the person's own words: the person's units only, at least one STATED / IMPLIED / CONFIRMED and clearly heard
// (amendment C: similarity alone never merges). A DETACH rests on the person's units only (0272's 9.3 rule).
//
// GROUNDING_REVIEW (amendment 7, F-3): its only act is a RETIRE, and that only with the categorical judgement
// INCORRECTLY_ESTABLISHED, grounded in the topic's OWN units of the person, on a topic that still meets every nomination
// condition now (stable, not person-named, no person-placed unit, no person-CONFIRMED evidence, no later return). Sparseness,
// inactivity or similarity alone never retire a topic: the judgement and its grounding are both required. MOVES_INCOMPLETE
// (nothing the person said is left behind) applies as to every RETIRE.
//
// Pure: no I/O. Every identity in the result is one the request (or the world it was built from) carried.

import { FOCUS_TOPIC_RELATIONS, type FocusTopicRelationKind } from '../../conversational-focus/conversational-focus.types';
import { checkSensitiveInference } from '../../cognition/sensitive-inference';
import { ownershipOf, statementOf } from '../interpretation-validator';
import { EVIDENCE_OWNERS, MAX_INTERPRETATION_GIST_CHARS, MAX_INTERPRETATION_NAME_CHARS, type EvidenceOwner } from '../interpretation.types';
import { groundingNomination } from './stewardship-signals';
import { DEFAULT_STEWARDSHIP_STABILITY, type StewardshipStabilityPolicy } from './stewardship-stability';
import {
  GROUNDING_JUDGEMENTS,
  KINDS_FOR_SIGNAL,
  STEWARDSHIP_PROPOSABLE_KINDS,
  type GroundingJudgement,
  type StewardshipAnswer,
  type StewardshipEvidenceRef,
  type StewardshipProposableKind,
  type StewardshipProposal,
  type StewardshipRequest,
  type StewardshipRequestTopic,
  type StewardshipRequestUnit,
  type StewardshipSignal,
  type StewardshipWorld,
} from './stewardship.types';

export const STEWARDSHIP_REFUSAL_CODES = Object.freeze([
  'KIND_UNKNOWN', 'SIGNAL_KIND_MISMATCH', 'TOPIC_UNKNOWN', 'TOPIC_NOT_OF_SIGNAL', 'SAME_TOPIC', 'UNIT_UNKNOWN', 'UNIT_NOT_OF_TOPIC', 'UNIT_DUPLICATE',
  'UNITS_EMPTY', 'MOVES_INCOMPLETE', 'MOVE_TARGET_UNKNOWN', 'RELATION_UNKNOWN', 'RELATION_UNCHANGED', 'NAME_UNUSABLE', 'NAME_UNCHANGED',
  'NAME_SENSITIVE_NOT_STATED', 'STATEMENT_UNUSABLE', 'STATEMENT_UNCHANGED', 'STATEMENT_SENSITIVE_NOT_STATED', 'SPLIT_WHOLE', 'SPLIT_WITHOUT_PERSON_UNIT',
  'EVIDENCE_UNKNOWN', 'WITHOUT_EVIDENCE', 'EVIDENCE_NOT_OF_TOPIC', 'RESTS_ON_QANDEEL_ONLY', 'RESTS_ON_UNOWNED_EVIDENCE', 'RESTS_ON_UNCERTAIN_HEARING',
  'MERGE_WITHOUT_IDENTITY', 'GROUNDING_NOT_INCORRECTLY_ESTABLISHED', 'GROUNDING_NOT_NOMINATED', 'GROUNDING_WITHOUT_PERSON_UNIT', 'GROUNDING_PERSON_UNIT_UNPLACED', 'THIN_PERSON_UNIT_UNPLACED',
] as const);
export type StewardshipRefusalCode = (typeof STEWARDSHIP_REFUSAL_CODES)[number];

export type ValidatedStewardship =
  | { readonly outcome: 'NONE' }
  | { readonly outcome: 'ACT'; readonly proposal: StewardshipProposal }
  | { readonly outcome: 'REFUSED'; readonly code: StewardshipRefusalCode }
  | { readonly outcome: 'REJECTED'; readonly reason: 'INVALID_PROVIDER_PAYLOAD' };

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const OWNERSHIP_CODE = Object.freeze({ QANDEEL_ONLY: 'RESTS_ON_QANDEEL_ONLY', UNOWNED: 'RESTS_ON_UNOWNED_EVIDENCE', UNCERTAIN_HEARING: 'RESTS_ON_UNCERTAIN_HEARING' } as const);
const IDENTITY_OWNERS: ReadonlySet<EvidenceOwner> = new Set<EvidenceOwner>(['STATED', 'IMPLIED', 'CONFIRMED']);

class Refused extends Error {
  constructor(readonly code: StewardshipRefusalCode) { super(code); }
}

/** Amendment 7: the answer's GROUNDING_REVIEW judgement when it is one of the categories; null otherwise (untrusted input). */
export function groundingJudgementOf(answer: unknown): GroundingJudgement | null {
  const judgement = isRecord(answer) ? answer.judgement : undefined;
  return (GROUNDING_JUDGEMENTS as readonly unknown[]).includes(judgement) ? (judgement as GroundingJudgement) : null;
}

export function validateStewardship(answer: StewardshipAnswer, request: StewardshipRequest, signal: StewardshipSignal, world: StewardshipWorld,
  stability: StewardshipStabilityPolicy = DEFAULT_STEWARDSHIP_STABILITY): ValidatedStewardship {
  if (!isRecord(answer) || !('act' in answer)) return { outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' };
  const act: unknown = answer.act;
  if (act === null) return { outcome: 'NONE' };
  if (!isRecord(act)) return { outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' };
  try {
    return { outcome: 'ACT', proposal: validateAct(act, request, signal, world, groundingJudgementOf(answer), stability) };
  } catch (error) {
    if (error instanceof Refused) return { outcome: 'REFUSED', code: error.code };
    throw error;
  }
}

function validateAct(act: Record<string, unknown>, request: StewardshipRequest, signal: StewardshipSignal, world: StewardshipWorld,
  judgement: GroundingJudgement | null, stability: StewardshipStabilityPolicy): StewardshipProposal {
  if (!(STEWARDSHIP_PROPOSABLE_KINDS as readonly unknown[]).includes(act.kind)) throw new Refused('KIND_UNKNOWN');
  const kind = act.kind as StewardshipProposableKind;
  if (!KINDS_FOR_SIGNAL[signal.kind].includes(kind)) throw new Refused('SIGNAL_KIND_MISMATCH');
  const grounding = signal.kind === 'GROUNDING_REVIEW';
  if (grounding) {
    // Amendment 7: only an INCORRECTLY_ESTABLISHED judgement may carry an act, on a topic that is still nominated NOW.
    if (judgement !== 'INCORRECTLY_ESTABLISHED') throw new Refused('GROUNDING_NOT_INCORRECTLY_ESTABLISHED');
    const reviewed = world.topics.find((topic) => topic.threadId === signal.threadIds[0]);
    if (reviewed === undefined || groundingNomination(world, reviewed, stability) !== null) throw new Refused('GROUNDING_NOT_NOMINATED');
  }

  const topicByRef = new Map(request.topics.map((topic) => [topic.ref, topic]));
  const unitByRef = new Map(request.units.map((unit) => [unit.ref, unit]));
  const personWords = request.units.filter((unit) => unit.speaker === 'USER').map((unit) => unit.text);
  const worldTopic = (threadId: string) => world.topics.find((topic) => topic.threadId === threadId);

  const topicOf = (value: unknown, ofSignal: boolean): StewardshipRequestTopic => {
    const topic = typeof value === 'string' ? topicByRef.get(value) : undefined;
    if (topic === undefined) throw new Refused('TOPIC_UNKNOWN');
    if (ofSignal && !signal.threadIds.includes(topic.threadId)) throw new Refused('TOPIC_NOT_OF_SIGNAL');
    return topic;
  };
  const unitsOf = (value: unknown, source: StewardshipRequestTopic): StewardshipRequestUnit[] => {
    if (!Array.isArray(value) || value.length === 0) throw new Refused('UNITS_EMPTY');
    const seen = new Set<string>();
    return value.map((ref) => {
      const unit = typeof ref === 'string' ? unitByRef.get(ref) : undefined;
      if (unit === undefined) throw new Refused('UNIT_UNKNOWN');
      if (unit.topicRef !== source.ref) throw new Refused('UNIT_NOT_OF_TOPIC');
      if (seen.has(unit.ref)) throw new Refused('UNIT_DUPLICATE');
      seen.add(unit.ref);
      return unit;
    });
  };
  /** The cited units with their owners; ANDEEL's unit is PROPOSED unless it is the model's INFERRED. */
  const evidenceOf = (onTopics: readonly StewardshipRequestTopic[], personOnly: boolean): { unit: StewardshipRequestUnit; owner: EvidenceOwner }[] => {
    const value = act.evidence;
    if (!Array.isArray(value) || value.length === 0) throw new Refused('WITHOUT_EVIDENCE');
    const cited = new Map<string, { unit: StewardshipRequestUnit; owner: EvidenceOwner }>();
    for (const entry of value as readonly unknown[]) {
      const unit = isRecord(entry) && typeof entry.unit === 'string' ? unitByRef.get(entry.unit) : undefined;
      if (unit === undefined || !isRecord(entry) || !(EVIDENCE_OWNERS as readonly unknown[]).includes(entry.owner)) throw new Refused('EVIDENCE_UNKNOWN');
      const stated = entry.owner as EvidenceOwner;
      if (!cited.has(unit.ref)) cited.set(unit.ref, { unit, owner: unit.speaker === 'ASSISTANT' && stated !== 'INFERRED' ? 'PROPOSED' : stated });
    }
    const refs = new Set(onTopics.map((topic) => topic.ref));
    const ofTopics = [...cited.values()].filter((item) => refs.has(item.unit.topicRef));
    if (ofTopics.length === 0) throw new Refused('EVIDENCE_NOT_OF_TOPIC');
    const evidence = personOnly ? ofTopics.filter((item) => item.unit.speaker === 'USER') : ofTopics;
    const verdict = evidence.length === 0 ? 'QANDEEL_ONLY'
      : ownershipOf(evidence.map((item) => ({ speaker: item.unit.speaker, owner: item.owner, hearingDoubtful: item.unit.hearingDoubtful })));
    if (verdict !== 'SUPPORTED') throw new Refused(OWNERSHIP_CODE[verdict]);
    return evidence;
  };
  const refsOf = (evidence: readonly { unit: StewardshipRequestUnit; owner: EvidenceOwner }[]): StewardshipEvidenceRef[] =>
    evidence.map((item) => ({ cuId: item.unit.cuId, speaker: item.unit.speaker, owner: item.owner, sessionId: item.unit.sessionId, committedAt: item.unit.committedAt }));
  const text = (value: unknown, maxChars: number, unusable: StewardshipRefusalCode, sensitive: StewardshipRefusalCode, unchanged: StewardshipRefusalCode, current: string | null): string => {
    const statement = statementOf(value, maxChars);
    if (statement === null) throw new Refused(unusable);
    if (checkSensitiveInference([statement], personWords).outcome === 'REJECTED') throw new Refused(sensitive);
    if (statement === current) throw new Refused(unchanged);
    return statement;
  };

  switch (kind) {
    case 'MERGE': {
      const absorbed = topicOf(act.topic, true);
      const survivor = topicOf(act.otherTopic, true);
      if (absorbed.ref === survivor.ref) throw new Refused('SAME_TOPIC');
      // IDENTITY on the person's own words: the person's units only, one clearly heard STATED / IMPLIED / CONFIRMED.
      const evidence = evidenceOf([absorbed, survivor], true);
      if (!evidence.some((item) => IDENTITY_OWNERS.has(item.owner) && !item.unit.hearingDoubtful)) throw new Refused('MERGE_WITHOUT_IDENTITY');
      return { kind, threadId: absorbed.threadId, intoThreadId: survivor.threadId, evidence: refsOf(evidence) };
    }
    case 'RELATE': {
      const topic = topicOf(act.topic, true);
      const related = topicOf(act.otherTopic, true);
      if (topic.ref === related.ref) throw new Refused('SAME_TOPIC');
      if (!(FOCUS_TOPIC_RELATIONS as readonly unknown[]).includes(act.relation)) throw new Refused('RELATION_UNKNOWN');
      const relation = act.relation as FocusTopicRelationKind;
      if (world.relations.some((known) => known.threadId === topic.threadId && known.relatedThreadId === related.threadId && known.relation === relation)) {
        throw new Refused('RELATION_UNCHANGED');
      }
      return { kind, threadId: topic.threadId, relatedThreadId: related.threadId, relation, evidence: refsOf(evidenceOf([topic, related], false)) };
    }
    case 'RETIRE': {
      const topic = topicOf(act.topic, true);
      const moves = Array.isArray(act.moves) ? (act.moves as readonly unknown[]) : [];
      const seen = new Set<string>();
      const resolved = moves.map((move) => {
        if (!isRecord(move)) throw new Refused('UNIT_UNKNOWN');
        const unit = typeof move.unit === 'string' ? unitByRef.get(move.unit) : undefined;
        if (unit === undefined) throw new Refused('UNIT_UNKNOWN');
        if (unit.topicRef !== topic.ref) throw new Refused('UNIT_NOT_OF_TOPIC');
        if (seen.has(unit.cuId)) throw new Refused('UNIT_DUPLICATE');
        seen.add(unit.cuId);
        // Amendment 9 (F-3 safety, 2026-12-21): the false-topic review never leaves the person's own words without a topic.
        // On the development set its one RETIRE judged a facet of a duplicated matter INCORRECTLY_ESTABLISHED and sent four
        // rightly placed person units to no topic (A1-C5 77.3 %). Under GROUNDING_REVIEW a person unit moves to a topic.
        if (move.to === 'NONE' && grounding && unit.speaker === 'USER') throw new Refused('GROUNDING_PERSON_UNIT_UNPLACED');
        // Final corrective round (2026-12-21, knowledge preservation): sparse evidence alone never loses the person's rightly
        // attributed words. A THIN_TOPIC RETIRE moves each person unit to the topic it is part of, or is not made (W dry run:
        // A1-C5 97.6 %). ANDEEL's units may still go to no topic; the person's own corrections are not stewardship acts.
        if (move.to === 'NONE' && signal.kind === 'THIN_TOPIC' && unit.speaker === 'USER') throw new Refused('THIN_PERSON_UNIT_UNPLACED');
        if (move.to === 'NONE') return { cuId: unit.cuId, toThreadId: null };
        const target = typeof move.to === 'string' ? topicByRef.get(move.to) : undefined;
        if (target === undefined || target.ref === topic.ref) throw new Refused('MOVE_TARGET_UNKNOWN');
        return { cuId: unit.cuId, toThreadId: target.threadId };
      });
      // Nothing the person said is left behind in a retired topic (amendment D): every unit of it is moved.
      if ((worldTopic(topic.threadId)?.units ?? []).some((unit) => !seen.has(unit.cuId))) throw new Refused('MOVES_INCOMPLETE');
      const evidence = evidenceOf([topic], false);
      // Amendment 7: the judgement is grounded in the topic's OWN units of the person (never decided on its shape alone).
      if (grounding && !evidence.some((item) => item.unit.speaker === 'USER' && item.unit.topicRef === topic.ref)) throw new Refused('GROUNDING_WITHOUT_PERSON_UNIT');
      return { kind, threadId: topic.threadId, moves: resolved, evidence: refsOf(evidence) };
    }
    case 'SPLIT': {
      const source = topicOf(act.topic, true);
      const units = unitsOf(act.units, source);
      if (!units.some((unit) => unit.speaker === 'USER')) throw new Refused('SPLIT_WITHOUT_PERSON_UNIT');
      const remaining = (worldTopic(source.threadId)?.units ?? []).filter((unit) => !units.some((moved) => moved.cuId === unit.cuId));
      if (!remaining.some((unit) => unit.speaker === 'USER')) throw new Refused('SPLIT_WHOLE');
      const name = text(act.name, MAX_INTERPRETATION_NAME_CHARS, 'NAME_UNUSABLE', 'NAME_SENSITIVE_NOT_STATED', 'NAME_UNCHANGED', source.name);
      const statement = text(act.statement, MAX_INTERPRETATION_GIST_CHARS, 'STATEMENT_UNUSABLE', 'STATEMENT_SENSITIVE_NOT_STATED', 'STATEMENT_UNCHANGED', source.gist);
      // The new topic rests on the person's own words among the units it takes.
      const evidence = evidenceOf([source], false).filter((item) => units.some((unit) => unit.ref === item.unit.ref));
      if (evidence.length === 0) throw new Refused('EVIDENCE_NOT_OF_TOPIC');
      if (ownershipOf(evidence.map((item) => ({ speaker: item.unit.speaker, owner: item.owner, hearingDoubtful: item.unit.hearingDoubtful }))) !== 'SUPPORTED') {
        throw new Refused('RESTS_ON_UNOWNED_EVIDENCE');
      }
      return { kind, fromThreadId: source.threadId, cuIds: units.map((unit) => unit.cuId), name, statement, evidence: refsOf(evidence) };
    }
    case 'MOVE': {
      const source = topicOf(act.topic, true);
      const target = topicOf(act.otherTopic, false);
      if (source.ref === target.ref) throw new Refused('SAME_TOPIC');
      const units = unitsOf(act.units, source);
      return { kind, cuIds: units.map((unit) => unit.cuId), fromThreadId: source.threadId, toThreadId: target.threadId, evidence: refsOf(evidenceOf([source], false)) };
    }
    case 'DETACH': {
      const source = topicOf(act.topic, true);
      const units = unitsOf(act.units, source);
      return { kind, cuIds: units.map((unit) => unit.cuId), fromThreadId: source.threadId, evidence: refsOf(evidenceOf([source], true)) };
    }
    case 'RENAME': {
      const topic = topicOf(act.topic, true);
      const name = text(act.name, MAX_INTERPRETATION_NAME_CHARS, 'NAME_UNUSABLE', 'NAME_SENSITIVE_NOT_STATED', 'NAME_UNCHANGED', topic.name);
      return { kind, threadId: topic.threadId, name, evidence: refsOf(evidenceOf([topic], false)) };
    }
    case 'REDESCRIBE': {
      const topic = topicOf(act.topic, true);
      const statement = text(act.statement, MAX_INTERPRETATION_GIST_CHARS, 'STATEMENT_UNUSABLE', 'STATEMENT_SENSITIVE_NOT_STATED', 'STATEMENT_UNCHANGED', topic.gist);
      return { kind, threadId: topic.threadId, statement, evidence: refsOf(evidenceOf([topic], false)) };
    }
  }
}
