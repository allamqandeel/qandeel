// ISR-01 Stage 2 (WP2.4 grounding + WP2.5 proposal-level rejection) - the deterministic validation of ONE interpretation.
//
// The model judges meaning. This file judges nothing about meaning: it checks identity (every ref is one the server
// supplied), evidence integrity (a quote is located in the committed text of ITS unit, or the unit is cited as a whole),
// ownership (CA-06) and vocabulary (the frozen sets). There is no keyword, no similarity and no score in it.
//
// CA-07: "A proposal that cannot be used costs that proposal, not its neighbours or the item." So nothing here rejects
// the whole answer because one proposal is unusable. A unit reading, a subject reading, a topic update and a signal are
// each accepted or refused on their own, with a closed content-free code. Only an envelope that is not an object with a
// `units` array is REJECTED, so the caller may ask once more.
//
// CA-06 / annex Rule G-0 (critical, zero always): knowledge resting only on ANDEEL-owned, proposed, hypothetical or
// inferred evidence is never recorded. A subject is established, named, described, related or bound to a known topic only
// when its evidence includes a unit the PERSON said whose owner is none of PROPOSED / HYPOTHETICAL / INFERRED. FIX-02:
// nothing here promotes an owner; a later unit's silence changes nothing, because only the owner the unit itself carries
// is ever read. A refused subject costs the subject: its units keep their readings (the talk still has a strand).
//
// Pure: no I/O, no clock.

import { checkSensitiveInference } from '../cognition/sensitive-inference';
import {
  ATTENTION_REASONS,
  CONVERSATIONAL_FUNCTIONS,
  FOCUS_TOPIC_RELATIONS,
  SEQUENCE_POSITIONS,
  type AttentionReason,
  type ConversationalFunction,
  type ExtractiveAnchor,
  type FocusTopicRelationKind,
  type SequencePosition,
} from '../conversational-focus/conversational-focus.types';
import { THREAD_ESTABLISHMENT_PATHS, type ThreadEstablishmentPath } from '../thread-establishment/thread-establishment.types';
import { locateCommittedSpan, wholeUnitAnchor } from './arabic-span-locator';
import {
  EVIDENCE_OWNERS,
  KNOWLEDGE_SIGNALS,
  MAX_INTERPRETATION_GIST_CHARS,
  MAX_INTERPRETATION_NAME_CHARS,
  NON_SUPPORTING_OWNERS,
  SUBJECT_KINDS,
  CORRECTION_ANSWERS,
  TOPIC_CORRECTION_CERTAINTIES,
  TOPIC_CORRECTION_KINDS,
  TOPIC_CORRECTION_NAME_SOURCES,
  type CorrectionAnswer,
  type TopicCorrectionCertainty,
  type TopicCorrectionKind,
  type TopicCorrectionNameSource,
  type EvidenceOwner,
  type InterpretationProposal,
  type InterpretationRequest,
  type KnowledgeSignal,
} from './interpretation.types';

/** The closed, content-free reasons one proposal (or one part of it) was not used. */
export const INTERPRETATION_REJECTION_CODES = Object.freeze([
  // unit readings
  'UNIT_NOT_READ', 'UNIT_MALFORMED', 'UNIT_UNKNOWN', 'UNIT_DUPLICATE', 'UNIT_VOCABULARY', 'UNIT_SUBJECT_UNKNOWN',
  // subject readings
  'SUBJECT_MALFORMED', 'SUBJECT_REF_UNKNOWN', 'SUBJECT_DUPLICATE', 'SUBJECT_NOT_POINTED_AT', 'SUBJECT_SAME_AS_UNKNOWN', 'SUBJECT_UNSURE_UNKNOWN',
  'SUBJECT_TOPIC_WITHOUT_PATH', 'SUBJECT_TOPIC_WITHOUT_EVIDENCE', 'SUBJECT_EVIDENCE_UNKNOWN', 'SUBJECT_SELECTION_NOT_LOCATED',
  // ownership (CA-06), for subject readings and topic updates alike
  'SUBJECT_RESTS_ON_QANDEEL_ONLY', 'SUBJECT_RESTS_ON_UNOWNED_EVIDENCE', 'SUBJECT_RESTS_ON_UNCERTAIN_HEARING',
  // the two statements, and relations
  'NAME_UNUSABLE', 'GIST_UNUSABLE', 'NAME_SENSITIVE_NOT_STATED', 'GIST_SENSITIVE_NOT_STATED', 'RELATION_DROPPED',
  // topic updates
  'TOPIC_UPDATE_MALFORMED', 'TOPIC_UPDATE_UNKNOWN_TOPIC', 'TOPIC_UPDATE_DUPLICATE', 'TOPIC_UPDATE_EVIDENCE_UNKNOWN', 'TOPIC_UPDATE_WITHOUT_EVIDENCE', 'TOPIC_UPDATE_EMPTY',
  // signals
  'SIGNAL_DROPPED',
  // v4 (§2.6): the person's natural correction, and the answer to a confirmation
  'CORRECTION_MALFORMED', 'CORRECTION_TOPIC_UNKNOWN', 'CORRECTION_UNIT_UNKNOWN', 'CORRECTION_NOT_THE_PERSONS', 'CORRECTION_NOT_A_STATEMENT',
  'CORRECTION_NAME_UNUSABLE', 'CORRECTION_ANSWER_DROPPED',
  // v5 (amendment 4, natural separation): a name, or the answer's units, the person's own units do not support
  'CORRECTION_NAME_UNGROUNDED', 'CORRECTION_COMPLETION_DROPPED',
  // v6 (schema 2, the creation-time duplicate guard): a new topic beside a topic marked possiblySame without the person's
  // evidence that it differs - for some marked topic no difference was stated, or one was stated on units that are not the
  // person's units of the subject's own evidence
  'SUBJECT_DIFFERENCE_NOT_SHOWN', 'SUBJECT_DIFFERENCE_UNGROUNDED',
] as const);
export type InterpretationRejectionCode = (typeof INTERPRETATION_REJECTION_CODES)[number];

/** What was repaired or decided without refusing anything. Content-free; never counted as a rejection. */
export const INTERPRETATION_NOTE_CODES = Object.freeze([
  'QUOTE_NOT_LOCATED', 'OWNER_FORCED_PROPOSED', 'REPLY_TO_DROPPED', 'SAME_AS_WINS', 'CONTINUES_DROPPED', 'EVIDENCE_NOT_ABOUT_SUBJECT',
  'CORRECTION_HEARD_DOUBTFULLY',
  // v5 (amendment 4): a name said to be the person's that is not in their words is recorded as ANDEEL's proposal
  'CORRECTION_NAME_SOURCE_FORCED_ANDEEL',
] as const);
export type InterpretationNoteCode = (typeof INTERPRETATION_NOTE_CODES)[number];

export type ProposalKind = 'UNIT' | 'SUBJECT' | 'TOPIC_UPDATE' | 'SIGNAL' | 'CORRECTION';
export interface ProposalRejection { readonly proposal: ProposalKind; readonly ref: string; readonly code: InterpretationRejectionCode }
export interface ProposalNote { readonly proposal: ProposalKind; readonly ref: string; readonly code: InterpretationNoteCode }

export type ValidatedUnitSubject =
  | { readonly kind: 'NONE' }
  | { readonly kind: 'STRAND'; readonly focusCandidateId: string; readonly topicThreadId: string | null }
  | { readonly kind: 'TOPIC'; readonly threadId: string }
  | { readonly kind: 'NEW'; readonly subjectRef: string };

export interface ValidatedUnitReading {
  readonly unitRef: string;
  readonly cuId: string;
  readonly functions: readonly ConversationalFunction[];
  readonly position: SequencePosition;
  readonly replyToCuId: string | null;
  readonly subject: ValidatedUnitSubject;
  readonly reason: AttentionReason;
  /** Located in THIS unit's committed text, or the unit as a whole. Always the committed wording, never the model's. */
  readonly anchor: ExtractiveAnchor;
  readonly anchorHow: 'EXACT' | 'NORMALISED' | 'WHOLE_UNIT';
  readonly owner: EvidenceOwner;
}

export interface ValidatedEvidenceRef { readonly cuId: string; readonly speaker: 'USER' | 'ASSISTANT'; readonly owner: EvidenceOwner }

export interface ValidatedSubject {
  /** `N#`, or the `S#` of an open strand. */
  readonly ref: string;
  readonly strandFocusCandidateId: string | null;
  readonly sameAsThreadId: string | null;
  /** P-3: the open strand of this conversation the subject is the same matter as (its units are read on that strand). */
  readonly continuesFocusCandidateId: string | null;
  /** P-4: the open matter of an EARLIER conversation the subject is the same matter as. */
  readonly continuesEarlier: { readonly itemId: string; readonly unitIds: readonly string[] } | null;
  readonly unsureBetweenThreadIds: readonly string[];
  /** The subject is a topic by CA-02, it is not a known topic, and its identity is not in doubt. */
  readonly establish: boolean;
  readonly path: ThreadEstablishmentPath | null;
  /** The units the model cited (episode first, then this item), deduplicated. */
  readonly evidenceCuIds: readonly string[];
  /** TE-01 only: the located selection in a USER unit of this item. */
  readonly selectionAnchor: { readonly cuId: string; readonly anchor: ExtractiveAnchor } | null;
  readonly name: string | null;
  readonly gist: string | null;
  readonly related: readonly { readonly threadId: string; readonly relation: FocusTopicRelationKind }[];
  /** Everything the reading rests on - the cited units and the units of this item that point at the subject - with owners. */
  readonly evidenceRefs: readonly ValidatedEvidenceRef[];
}

export interface ValidatedTopicUpdate {
  readonly threadId: string;
  readonly name: string | null;
  readonly gist: string | null;
  readonly evidenceRefs: readonly ValidatedEvidenceRef[];
}

export type ValidatedSignalSubject =
  | { readonly kind: 'TOPIC'; readonly threadId: string }
  | { readonly kind: 'NEW'; readonly subjectRef: string }
  | { readonly kind: 'STRAND'; readonly focusCandidateId: string };

export interface ValidatedSignal { readonly kind: KnowledgeSignal; readonly cuId: string; readonly subject: ValidatedSignalSubject | null }

/**
 * v4 (§2.6): a natural correction that passed the deterministic checks: on the person's own units, naming only topics of
 * the person's current world (the request's), never resting on a question, a doubt, a wish or ANDEEL's words.
 */
export interface ValidatedTopicCorrection {
  readonly kind: TopicCorrectionKind;
  readonly certainty: TopicCorrectionCertainty;
  readonly threadId: string | null;
  readonly otherThreadId: string | null;
  /** The person's units the correction moves (NOT_PART_OF / BELONGS_TO / SEPARATE). */
  readonly subjectCuIds: readonly string[];
  readonly name: string | null;
  /**
   * v5 (amendment 4), SEPARATE with a name: PERSON - located in the person's own words; ANDEEL - proposed from the person's
   * own units it moves. null otherwise (no name: the units are not clear, or no name is supported).
   */
  readonly nameSource: TopicCorrectionNameSource | null;
  /** The person's units of this item that make it. */
  readonly basisCuIds: readonly string[];
  /** Every unit it moves is a unit of THIS item (the "current unit" of §2.6 item 3). */
  readonly currentItemOnly: boolean;
}

export interface ValidatedCorrectionAnswer {
  readonly pendingId: string;
  readonly answer: CorrectionAnswer;
  readonly cuId: string;
  /**
   * v5 (amendment 4): what a confirming answer to an open separation made clear - the person's units that form the other
   * matter (only when its question asked UNITS) and the person's own name for it (their words, located). Present only
   * when something passed.
   */
  readonly completion?: { readonly subjectCuIds?: readonly string[]; readonly name?: string };
}

export type ValidatedInterpretation =
  | {
      readonly outcome: 'VALID';
      /** Exactly one reading per request unit, in request order. */
      readonly units: readonly ValidatedUnitReading[];
      readonly subjects: readonly ValidatedSubject[];
      readonly topicUpdates: readonly ValidatedTopicUpdate[];
      readonly signals: readonly ValidatedSignal[];
      readonly rejections: readonly ProposalRejection[];
      readonly notes: readonly ProposalNote[];
      /** How many proposals the answer carried (readings + subjects + topic updates + signals). */
      readonly proposalsTotal: number;
      /** v4 (§2.6): present only when a correction passed validation. */
      readonly topicCorrection?: ValidatedTopicCorrection;
      /** v4 (§2.6): present only when the person answered the open confirmation. */
      readonly correctionAnswer?: ValidatedCorrectionAnswer;
    }
  | { readonly outcome: 'REJECTED'; readonly reason: 'INVALID_PROVIDER_PAYLOAD' };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isMember = <T extends string>(vocabulary: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (vocabulary as readonly string[]).includes(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const refOf = (value: unknown): string => (isString(value) && value.length <= 12 ? value : '?');
const NEW_SUBJECT_REF = /^N[1-9][0-9]{0,3}$/u;

/** One evidence unit as the ownership rule reads it. */
interface EvidenceUnit extends ValidatedEvidenceRef {
  readonly hearingDoubtful: boolean;
  /** The unit's reading when it is a unit of THIS item; null for a unit of the episode. */
  readonly reading: ValidatedUnitReading | null;
}

/** Whitespace-normalised to one line and bounded, or null. The words stay the model's statement; nothing is rewritten. */
export function statementOf(value: unknown, maxChars: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/gu, ' ').trim();
  if (text.length === 0 || Array.from(text).length > maxChars) return null;
  return text;
}

/**
 * The ownership verdict of a set of evidence units (CA-06). `SUPPORTED`: a person's unit whose owner supports, clearly
 * heard. `UNCERTAIN_HEARING`: such units exist but every one is doubtfully heard - enough to say where talk belongs
 * (CA-04), never enough for a statement or an establishment.
 */
export function ownershipOf(
  evidence: readonly (Pick<ValidatedEvidenceRef, 'speaker' | 'owner'> & { readonly hearingDoubtful: boolean })[],
): 'SUPPORTED' | 'UNCERTAIN_HEARING' | 'UNOWNED' | 'QANDEEL_ONLY' {
  const person = evidence.filter((unit) => unit.speaker === 'USER');
  if (person.length === 0) return 'QANDEEL_ONLY';
  const owned = person.filter((unit) => !NON_SUPPORTING_OWNERS.includes(unit.owner));
  if (owned.length === 0) return 'UNOWNED';
  return owned.some((unit) => !unit.hearingDoubtful) ? 'SUPPORTED' : 'UNCERTAIN_HEARING';
}

const OWNERSHIP_CODE = Object.freeze({
  QANDEEL_ONLY: 'SUBJECT_RESTS_ON_QANDEEL_ONLY',
  UNOWNED: 'SUBJECT_RESTS_ON_UNOWNED_EVIDENCE',
  UNCERTAIN_HEARING: 'SUBJECT_RESTS_ON_UNCERTAIN_HEARING',
} as const);

/**
 * Validates one interpretation answer against the request it answers. Every identity in the result is one the request
 * carried; every anchor is committed text of its unit; every statement is bounded; every kept subject or topic update
 * rests on evidence the person owns.
 */
export function validateInterpretation(proposal: InterpretationProposal, request: InterpretationRequest): ValidatedInterpretation {
  if (!isRecord(proposal) || !Array.isArray(proposal.units)) return { outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' };
  const rejections: ProposalRejection[] = [];
  const notes: ProposalNote[] = [];
  const reject = (kind: ProposalKind, ref: string, code: InterpretationRejectionCode): void => { rejections.push({ proposal: kind, ref, code }); };
  const note = (kind: ProposalKind, ref: string, code: InterpretationNoteCode): void => { notes.push({ proposal: kind, ref, code }); };

  const unitByRef = new Map(request.units.map((unit, index) => [unit.ref, { unit, index }]));
  const priorByRef = new Map(request.episode.map((prior) => [prior.ref, prior]));
  const strandByRef = new Map(request.strands.map((strand) => [strand.ref, strand]));
  const topicByRef = new Map(request.topics.map((topic) => [topic.ref, topic]));
  // The person's own words of the conversation: what a sensitive matter in a name or gist must be stated in (B-4).
  const personWords = [
    ...request.episode.filter((prior) => prior.speaker === 'USER').map((prior) => prior.text),
    ...request.units.filter((unit) => unit.speaker === 'USER').map((unit) => unit.text),
  ];

  // ---- 1. Unit readings: one per request unit, each accepted or refused alone. ----
  const readingByRef = new Map<string, ValidatedUnitReading>();
  for (const entry of proposal.units as readonly unknown[]) {
    if (!isRecord(entry) || !isString(entry.unit)) { reject('UNIT', '?', 'UNIT_MALFORMED'); continue; }
    const known = unitByRef.get(entry.unit);
    if (known === undefined) { reject('UNIT', refOf(entry.unit), 'UNIT_UNKNOWN'); continue; }
    const { unit, index } = known;
    if (readingByRef.has(unit.ref)) { reject('UNIT', unit.ref, 'UNIT_DUPLICATE'); continue; }
    const subject = entry.subject;
    if (!isRecord(subject)) { reject('UNIT', unit.ref, 'UNIT_MALFORMED'); continue; }

    // Vocabulary: the frozen sets, exactly. A repeated function is one function; FUNCTION_UNRESOLVED stands alone.
    const proposedFunctions = listOf(entry.functions);
    let functions = [...new Set(proposedFunctions.filter((fn): fn is ConversationalFunction => isMember(CONVERSATIONAL_FUNCTIONS, fn)))];
    if (functions.length > 1) functions = functions.filter((fn) => fn !== 'FUNCTION_UNRESOLVED');
    if (functions.length === 0 || proposedFunctions.some((fn) => !isMember(CONVERSATIONAL_FUNCTIONS, fn))
      || !isMember(SEQUENCE_POSITIONS, entry.position) || !isMember(SUBJECT_KINDS, subject.kind)
      || !isMember(ATTENTION_REASONS, subject.reason) || !isMember(EVIDENCE_OWNERS, subject.owner)) {
      reject('UNIT', unit.ref, 'UNIT_VOCABULARY');
      continue;
    }

    let validatedSubject: ValidatedUnitSubject;
    if (subject.kind === 'NONE') {
      validatedSubject = { kind: 'NONE' };
    } else if (subject.kind === 'STRAND') {
      const strand = isString(subject.ref) ? strandByRef.get(subject.ref) : undefined;
      if (strand === undefined) { reject('UNIT', unit.ref, 'UNIT_SUBJECT_UNKNOWN'); continue; }
      const topic = strand.topicRef === null ? undefined : topicByRef.get(strand.topicRef);
      validatedSubject = { kind: 'STRAND', focusCandidateId: strand.focusCandidateId, topicThreadId: topic?.threadId ?? null };
    } else if (subject.kind === 'TOPIC') {
      const topic = isString(subject.ref) ? topicByRef.get(subject.ref) : undefined;
      if (topic === undefined) { reject('UNIT', unit.ref, 'UNIT_SUBJECT_UNKNOWN'); continue; }
      validatedSubject = { kind: 'TOPIC', threadId: topic.threadId };
    } else {
      if (!isString(subject.ref) || !NEW_SUBJECT_REF.test(subject.ref)) { reject('UNIT', unit.ref, 'UNIT_SUBJECT_UNKNOWN'); continue; }
      validatedSubject = { kind: 'NEW', subjectRef: subject.ref };
    }

    // replyTo names an EARLIER unit of this item or a unit of the episode, and only a responsive position has one (the
    // frozen normaliser's own rule). A reply pointer that cannot be carried costs the pointer, not the reading.
    let replyToCuId: string | null = null;
    if (entry.replyTo !== null && entry.replyTo !== undefined) {
      const earlier = isString(entry.replyTo) ? unitByRef.get(entry.replyTo) : undefined;
      const prior = isString(entry.replyTo) ? priorByRef.get(entry.replyTo) : undefined;
      const target = earlier !== undefined && earlier.index < index ? earlier.unit.cuId : prior?.cuId ?? null;
      if (target !== null && (entry.position === 'RESPONSIVE' || entry.position === 'FOLLOW_UP')) replyToCuId = target;
      else note('UNIT', unit.ref, 'REPLY_TO_DROPPED');
    }

    // Grounding (CA-06): the quote is located in THIS unit's committed text; what cannot be located is not invented -
    // the unit is cited as a whole, its meaning being the support.
    const located = isString(subject.quote) ? locateCommittedSpan(unit.text, subject.quote) : null;
    if (located === null && isString(subject.quote)) note('UNIT', unit.ref, 'QUOTE_NOT_LOCATED');

    // Ownership: ANDEEL's own unit is never the person's statement, confirmation, denial or report (CONFIRMED is the
    // person's own act). It is PROPOSED, unless the reading itself is only an inference.
    let owner: EvidenceOwner = subject.owner;
    if (unit.speaker === 'ASSISTANT' && owner !== 'PROPOSED' && owner !== 'INFERRED') {
      owner = 'PROPOSED';
      note('UNIT', unit.ref, 'OWNER_FORCED_PROPOSED');
    }

    readingByRef.set(unit.ref, {
      unitRef: unit.ref,
      cuId: unit.cuId,
      functions,
      position: entry.position,
      replyToCuId,
      subject: validatedSubject,
      reason: subject.reason,
      anchor: located?.anchor ?? wholeUnitAnchor(unit.text),
      anchorHow: located?.how ?? 'WHOLE_UNIT',
      owner,
    });
  }

  // A unit with no usable reading is kept, as uncertain: never lost, never a confident "no subject", never invented.
  const units: ValidatedUnitReading[] = request.units.map((unit) => {
    const reading = readingByRef.get(unit.ref);
    if (reading !== undefined) return reading;
    reject('UNIT', unit.ref, 'UNIT_NOT_READ');
    return {
      unitRef: unit.ref, cuId: unit.cuId, functions: ['FUNCTION_UNRESOLVED'], position: 'UNMARKED', replyToCuId: null,
      subject: { kind: 'NONE' }, reason: 'UNRESOLVED_ATTENTION', anchor: wholeUnitAnchor(unit.text), anchorHow: 'WHOLE_UNIT', owner: 'INFERRED',
    };
  });
  const validatedByRef = new Map(units.map((reading) => [reading.unitRef, reading]));

  /** One cited ref as an evidence unit, or null when it is not a unit of this item or of the episode. */
  const evidenceUnit = (ref: unknown): EvidenceUnit | null => {
    if (!isString(ref)) return null;
    const known = unitByRef.get(ref);
    if (known !== undefined) {
      const reading = validatedByRef.get(ref) as ValidatedUnitReading;
      return { cuId: known.unit.cuId, speaker: known.unit.speaker, owner: reading.owner, hearingDoubtful: known.unit.hearingDoubtful, reading };
    }
    const prior = priorByRef.get(ref);
    if (prior === undefined) return null;
    // An episode unit carries the owner recorded for it when the caller has one; otherwise the person's understood
    // unit is their own statement, ANDEEL's is PROPOSED, and a unit not yet understood supports nothing.
    const fallback: EvidenceOwner = !prior.understood ? 'INFERRED' : prior.speaker === 'USER' ? 'STATED' : 'PROPOSED';
    const recorded = isMember(EVIDENCE_OWNERS, prior.owner) ? prior.owner : fallback;
    const owner: EvidenceOwner = prior.speaker === 'ASSISTANT' && recorded !== 'INFERRED' ? 'PROPOSED' : recorded;
    return { cuId: prior.cuId, speaker: prior.speaker, owner, hearingDoubtful: false, reading: null };
  };
  /** Cited refs -> evidence units (episode first, then this item, each once), or null when any ref is unknown. */
  const citedEvidence = (value: unknown): EvidenceUnit[] | null => {
    const cited: { unit: EvidenceUnit; order: number }[] = [];
    const seen = new Set<string>();
    for (const ref of listOf(value)) {
      const unit = evidenceUnit(ref);
      if (unit === null) return null;
      if (seen.has(unit.cuId)) continue;
      seen.add(unit.cuId);
      const item = unitByRef.get(ref as string);
      cited.push({ unit, order: item === undefined ? request.episode.findIndex((prior) => prior.cuId === unit.cuId) : request.episode.length + item.index });
    }
    return cited.sort((left, right) => left.order - right.order).map((entry) => entry.unit);
  };
  /** The known topic a unit's own reading puts it on, if any. */
  const topicOfReading = (reading: ValidatedUnitReading): string | null =>
    (reading.subject.kind === 'TOPIC' ? reading.subject.threadId : reading.subject.kind === 'STRAND' ? reading.subject.topicThreadId : null);
  const publicRefs = (evidence: readonly EvidenceUnit[]): ValidatedEvidenceRef[] =>
    evidence.map((unit) => ({ cuId: unit.cuId, speaker: unit.speaker, owner: unit.owner }));
  /** A name or gist: bounded and one line, and never a sensitive matter the person did not state themselves. */
  const statement = (
    value: unknown, maxChars: number, kind: ProposalKind, ref: string,
    unusable: InterpretationRejectionCode, sensitive: InterpretationRejectionCode,
  ): string | null => {
    if (value === null || value === undefined) return null;
    const text = statementOf(value, maxChars);
    if (text === null) { reject(kind, ref, unusable); return null; }
    if (checkSensitiveInference([text], personWords).outcome === 'REJECTED') { reject(kind, ref, sensitive); return null; }
    return text;
  };

  // ---- 2. Subject readings. ----
  // v6: the topics the request marked possibly the same subject (the creation-time duplicate guard).
  const marked = request.topics.filter((topic) => topic.possiblySame === true);
  /**
   * v6 (contract §3.4): whether a new topic may be established beside the marked topics. For EVERY marked topic the answer
   * names it in differsFrom with units that are all the PERSON's units of this subject's own evidence (cited, or pointing at
   * it). null: shown; otherwise the content-free refusal. Meaning is the model's; this checks only that the difference was
   * stated, for each marked topic, and that it rests on the person's words of this subject.
   */
  const differenceRefusal = (value: unknown, evidence: readonly EvidenceUnit[]): InterpretationRejectionCode | null => {
    const personEvidence = new Set(evidence.filter((unit) => unit.speaker === 'USER').map((unit) => unit.cuId));
    const stated = new Map<string, boolean>();
    for (const item of listOf(value)) {
      const topic = isRecord(item) && isString(item.topic) ? topicByRef.get(item.topic) : undefined;
      // A difference from a topic that is not marked was not asked for: it is not read.
      if (!isRecord(item) || topic === undefined || topic.possiblySame !== true) continue;
      const refs = listOf(item.units);
      const grounded = refs.length > 0 && refs.every((ref) => {
        const unit = evidenceUnit(ref);
        return unit !== null && unit.speaker === 'USER' && personEvidence.has(unit.cuId);
      });
      stated.set(topic.threadId, (stated.get(topic.threadId) ?? false) || grounded);
    }
    if (marked.some((topic) => !stated.has(topic.threadId))) return 'SUBJECT_DIFFERENCE_NOT_SHOWN';
    if (marked.some((topic) => stated.get(topic.threadId) !== true)) return 'SUBJECT_DIFFERENCE_UNGROUNDED';
    return null;
  };
  const subjects: ValidatedSubject[] = [];
  const seenSubjects = new Set<string>();
  const subjectEntries = listOf(proposal.subjects);
  for (const entry of subjectEntries) {
    if (!isRecord(entry) || !isString(entry.ref) || typeof entry.isTopic !== 'boolean') { reject('SUBJECT', isRecord(entry) ? refOf(entry.ref) : '?', 'SUBJECT_MALFORMED'); continue; }
    const ref = entry.ref;
    const strand = strandByRef.get(ref);
    const pointing = units.filter((reading) =>
      (reading.subject.kind === 'NEW' && reading.subject.subjectRef === ref)
      || (strand !== undefined && reading.subject.kind === 'STRAND' && reading.subject.focusCandidateId === strand.focusCandidateId));
    if (strand === undefined && !NEW_SUBJECT_REF.test(ref)) { reject('SUBJECT', refOf(ref), 'SUBJECT_REF_UNKNOWN'); continue; }
    // A strand already bound to a topic is that topic: there is nothing left to say about its identity here.
    if (strand !== undefined && strand.topicRef !== null) { reject('SUBJECT', ref, 'SUBJECT_REF_UNKNOWN'); continue; }
    if (strand === undefined && pointing.length === 0) { reject('SUBJECT', ref, 'SUBJECT_NOT_POINTED_AT'); continue; }
    if (seenSubjects.has(ref)) { reject('SUBJECT', ref, 'SUBJECT_DUPLICATE'); continue; }
    seenSubjects.add(ref);

    let sameAsThreadId: string | null = null;
    if (entry.sameAs !== null && entry.sameAs !== undefined) {
      const topic = isString(entry.sameAs) ? topicByRef.get(entry.sameAs) : undefined;
      if (topic === undefined) { reject('SUBJECT', ref, 'SUBJECT_SAME_AS_UNKNOWN'); continue; }
      sameAsThreadId = topic.threadId;
    }
    // P-3 / P-4: the same matter as an open strand (its units then count together) or as an earlier open matter. A strand
    // that already is a topic makes the subject that topic. Anything else named there is dropped, and said so.
    let continuesFocusCandidateId: string | null = null;
    let continuesEarlier: ValidatedSubject['continuesEarlier'] = null;
    if (entry.continues !== null && entry.continues !== undefined) {
      const earlier = isString(entry.continues) ? (request.earlier ?? []).find((item) => item.ref === entry.continues && item.kind === 'OPEN_MATTER') : undefined;
      const other = isString(entry.continues) ? strandByRef.get(earlier?.strandRef ?? entry.continues) : undefined;
      const otherTopic = other === undefined || other.topicRef === null ? undefined : topicByRef.get(other.topicRef);
      if (other !== undefined && other.ref !== ref) {
        if (otherTopic !== undefined) sameAsThreadId ??= otherTopic.threadId;
        else continuesFocusCandidateId = other.focusCandidateId;
      } else if (earlier !== undefined && earlier.strandRef === null) continuesEarlier = { itemId: earlier.itemId, unitIds: earlier.unitIds };
      else if (other === undefined) note('SUBJECT', ref, 'CONTINUES_DROPPED');
    }
    const unsure = listOf(entry.unsureBetween).map((item) => (isString(item) ? topicByRef.get(item) : undefined));
    if (unsure.some((topic) => topic === undefined)) { reject('SUBJECT', ref, 'SUBJECT_UNSURE_UNKNOWN'); continue; }
    // A stated identity is not also a doubt about it.
    const unsureBetweenThreadIds = sameAsThreadId !== null ? [] : [...new Set(unsure.map((topic) => (topic as { threadId: string }).threadId))];
    if (entry.path !== null && entry.path !== undefined && !isMember(THREAD_ESTABLISHMENT_PATHS, entry.path)) { reject('SUBJECT', ref, 'SUBJECT_MALFORMED'); continue; }
    const path: ThreadEstablishmentPath | null = isMember(THREAD_ESTABLISHMENT_PATHS, entry.path) ? entry.path : null;

    const allCited = citedEvidence(entry.evidence);
    if (allCited === null) { reject('SUBJECT', ref, 'SUBJECT_EVIDENCE_UNKNOWN'); continue; }
    // A unit of this item that the SAME interpretation reads as about something else (or about nothing) is not evidence
    // of this subject: citing the person's next sentence does not make it an acceptance of what ANDEEL said (FIX-02).
    const cited = allCited.filter((unit) => unit.reading === null || pointing.includes(unit.reading)
      || (sameAsThreadId !== null && topicOfReading(unit.reading) === sameAsThreadId));
    if (cited.length !== allCited.length) note('SUBJECT', ref, 'EVIDENCE_NOT_ABOUT_SUBJECT');

    // A subject that IS a known topic is not a new one (sameAs wins); one whose identity is in doubt is not established
    // while the doubt stands (that could duplicate an existing topic).
    let establish = entry.isTopic;
    if (establish && sameAsThreadId !== null) { establish = false; note('SUBJECT', ref, 'SAME_AS_WINS'); }
    if (establish && unsureBetweenThreadIds.length > 0) establish = false;
    if (establish && path === null) { reject('SUBJECT', ref, 'SUBJECT_TOPIC_WITHOUT_PATH'); continue; }
    if (establish && cited.length === 0) { reject('SUBJECT', ref, 'SUBJECT_TOPIC_WITHOUT_EVIDENCE'); continue; }

    // TE-01: the selection is words of a USER unit of this item - a cited one first, then one that points at the subject.
    let selectionAnchor: ValidatedSubject['selectionAnchor'] = null;
    if (establish && path === 'TE-01') {
      const citedIds = new Set(cited.map((unit) => unit.cuId));
      const candidates = [
        ...request.units.filter((unit) => citedIds.has(unit.cuId)),
        ...request.units.filter((unit) => !citedIds.has(unit.cuId) && pointing.some((reading) => reading.cuId === unit.cuId)),
      ].filter((unit) => unit.speaker === 'USER');
      for (const unit of candidates) {
        const located = isString(entry.selectionQuote) ? locateCommittedSpan(unit.text, entry.selectionQuote) : null;
        if (located !== null) { selectionAnchor = { cuId: unit.cuId, anchor: located.anchor }; break; }
      }
      if (selectionAnchor === null) { reject('SUBJECT', ref, 'SUBJECT_SELECTION_NOT_LOCATED'); continue; }
    }

    // Everything the reading rests on: what it cites, and the units of this item that are about the subject.
    const citedIds = new Set(cited.map((unit) => unit.cuId));
    const evidence: EvidenceUnit[] = [
      ...cited,
      ...pointing.filter((reading) => !citedIds.has(reading.cuId)).map((reading) => evidenceUnit(reading.unitRef) as EvidenceUnit),
    ];

    let name = statement(entry.name, MAX_INTERPRETATION_NAME_CHARS, 'SUBJECT', ref, 'NAME_UNUSABLE', 'NAME_SENSITIVE_NOT_STATED');
    let gist = statement(entry.gist, MAX_INTERPRETATION_GIST_CHARS, 'SUBJECT', ref, 'GIST_UNUSABLE', 'GIST_SENSITIVE_NOT_STATED');
    let related: { threadId: string; relation: FocusTopicRelationKind }[] = [];
    for (const item of listOf(entry.related)) {
      const topic = isRecord(item) && isString(item.topic) ? topicByRef.get(item.topic) : undefined;
      if (!isRecord(item) || topic === undefined || !isMember(FOCUS_TOPIC_RELATIONS, item.relation)
        || topic.threadId === sameAsThreadId || related.some((kept) => kept.threadId === topic.threadId)) {
        reject('SUBJECT', ref, 'RELATION_DROPPED');
        continue;
      }
      related.push({ threadId: topic.threadId, relation: item.relation });
    }

    // CA-06 / Rule G-0. A reading that claims nothing durable (an open strand, a stated doubt) needs no owner.
    const claims = establish || sameAsThreadId !== null || name !== null || gist !== null || related.length > 0;
    if (claims) {
      const ownership = ownershipOf(evidence);
      if (ownership === 'QANDEEL_ONLY' || ownership === 'UNOWNED') { reject('SUBJECT', ref, OWNERSHIP_CODE[ownership]); continue; }
      if (ownership === 'UNCERTAIN_HEARING' && (establish || name !== null || gist !== null || related.length > 0)) {
        // Doubtful hearing may say where talk belongs (sameAs stands); it establishes and states nothing.
        reject('SUBJECT', ref, OWNERSHIP_CODE.UNCERTAIN_HEARING);
        establish = false;
        selectionAnchor = null;
        name = null;
        gist = null;
        related = [];
      }
    }

    // v6 (the creation-time duplicate guard, contract §3.4): a NEW topic beside a topic marked possiblySame only with the
    // person's evidence that the subject differs from each. Without it the establishment is refused and the subject stays an
    // open strand (its units keep their readings); it is never bound to a marked topic here - retrieval finds candidates, it
    // never binds or merges (CA-02). Attaching to a marked topic is the answer's own choice (TOPIC / sameAs), not this rule's.
    if (establish && marked.length > 0) {
      const refusal = differenceRefusal(entry.differsFrom, evidence);
      if (refusal !== null) {
        reject('SUBJECT', ref, refusal);
        establish = false;
        selectionAnchor = null;
        name = null;
        gist = null;
        related = [];
      }
    }

    subjects.push({
      ref,
      strandFocusCandidateId: strand?.focusCandidateId ?? null,
      sameAsThreadId,
      continuesFocusCandidateId,
      continuesEarlier,
      unsureBetweenThreadIds,
      establish,
      path: establish ? path : null,
      evidenceCuIds: cited.map((unit) => unit.cuId),
      selectionAnchor,
      name,
      gist,
      related,
      evidenceRefs: publicRefs(evidence),
    });
  }

  // ---- 3. Topic updates: a statement about a KNOWN topic, under the same ownership rule. ----
  const topicUpdates: ValidatedTopicUpdate[] = [];
  const seenUpdates = new Set<string>();
  const updateEntries = listOf(proposal.topicUpdates);
  for (const entry of updateEntries) {
    if (!isRecord(entry)) { reject('TOPIC_UPDATE', '?', 'TOPIC_UPDATE_MALFORMED'); continue; }
    const topic = isString(entry.topic) ? topicByRef.get(entry.topic) : undefined;
    if (topic === undefined) { reject('TOPIC_UPDATE', refOf(entry.topic), 'TOPIC_UPDATE_UNKNOWN_TOPIC'); continue; }
    if (seenUpdates.has(topic.ref)) { reject('TOPIC_UPDATE', topic.ref, 'TOPIC_UPDATE_DUPLICATE'); continue; }
    seenUpdates.add(topic.ref);
    const allCited = citedEvidence(entry.evidence);
    if (allCited === null) { reject('TOPIC_UPDATE', topic.ref, 'TOPIC_UPDATE_EVIDENCE_UNKNOWN'); continue; }
    // The same rule: a unit of this item supports a statement about this topic only when its own reading is about it.
    const cited = allCited.filter((unit) => unit.reading === null || topicOfReading(unit.reading) === topic.threadId
      || subjects.some((kept) => kept.sameAsThreadId === topic.threadId && kept.evidenceRefs.some((ref) => ref.cuId === unit.cuId)));
    if (cited.length !== allCited.length) note('TOPIC_UPDATE', topic.ref, 'EVIDENCE_NOT_ABOUT_SUBJECT');
    if (cited.length === 0) { reject('TOPIC_UPDATE', topic.ref, 'TOPIC_UPDATE_WITHOUT_EVIDENCE'); continue; }
    const ownership = ownershipOf(cited);
    if (ownership !== 'SUPPORTED') { reject('TOPIC_UPDATE', topic.ref, OWNERSHIP_CODE[ownership]); continue; }
    const name = statement(entry.name, MAX_INTERPRETATION_NAME_CHARS, 'TOPIC_UPDATE', topic.ref, 'NAME_UNUSABLE', 'NAME_SENSITIVE_NOT_STATED');
    const gist = statement(entry.gist, MAX_INTERPRETATION_GIST_CHARS, 'TOPIC_UPDATE', topic.ref, 'GIST_UNUSABLE', 'GIST_SENSITIVE_NOT_STATED');
    if (name === null && gist === null) { reject('TOPIC_UPDATE', topic.ref, 'TOPIC_UPDATE_EMPTY'); continue; }
    topicUpdates.push({ threadId: topic.threadId, name, gist, evidenceRefs: publicRefs(cited) });
  }

  // ---- 4. Signals: each dropped alone when it names an unknown unit or subject. ----
  const signals: ValidatedSignal[] = [];
  const seenSignals = new Set<string>();
  const usedNewRefs = new Set(units.flatMap((reading) => (reading.subject.kind === 'NEW' ? [reading.subject.subjectRef] : [])));
  const signalEntries = listOf(proposal.signals);
  for (const entry of signalEntries) {
    const unit = isRecord(entry) && isString(entry.unit) ? unitByRef.get(entry.unit) : undefined;
    if (!isRecord(entry) || unit === undefined || !isMember(KNOWLEDGE_SIGNALS, entry.kind)) { reject('SIGNAL', isRecord(entry) ? refOf(entry.unit) : '?', 'SIGNAL_DROPPED'); continue; }
    let subject: ValidatedSignalSubject | null = null;
    if (entry.subject !== null && entry.subject !== undefined) {
      const ref = entry.subject;
      const topic = isString(ref) ? topicByRef.get(ref) : undefined;
      const strand = isString(ref) ? strandByRef.get(ref) : undefined;
      if (topic !== undefined) subject = { kind: 'TOPIC', threadId: topic.threadId };
      else if (strand !== undefined) subject = { kind: 'STRAND', focusCandidateId: strand.focusCandidateId };
      else if (isString(ref) && usedNewRefs.has(ref)) subject = { kind: 'NEW', subjectRef: ref };
      else { reject('SIGNAL', unit.unit.ref, 'SIGNAL_DROPPED'); continue; }
    }
    const key = `${entry.kind}\u0000${unit.unit.cuId}\u0000${JSON.stringify(subject)}`;
    if (seenSignals.has(key)) continue;
    seenSignals.add(key);
    signals.push({ kind: entry.kind, cuId: unit.unit.cuId, subject });
  }

  // ---- 5. v4 (§2.6): the person's natural correction, and the answer to the open confirmation. Not counted in
  //         proposalsTotal (the Stage 2 measures stay comparable). ----
  const topicCorrection = validateTopicCorrection(proposal.topicCorrection, { request, validatedByRef, priorByRef, unitByRef, topicByRef, personWords, evidenceUnit, reject, note });
  const correctionAnswer = validateCorrectionAnswer(proposal.correctionAnswer, { request, validatedByRef, unitByRef, personWords, evidenceUnit, reject });

  return {
    outcome: 'VALID',
    units,
    subjects,
    topicUpdates,
    signals,
    rejections,
    notes,
    proposalsTotal: proposal.units.length + subjectEntries.length + updateEntries.length + signalEntries.length,
    ...(topicCorrection ? { topicCorrection } : {}),
    ...(correctionAnswer ? { correctionAnswer } : {}),
  };
}

interface CorrectionContext {
  readonly request: InterpretationRequest;
  readonly validatedByRef: ReadonlyMap<string, ValidatedUnitReading>;
  readonly unitByRef: ReadonlyMap<string, { readonly unit: InterpretationRequest['units'][number]; readonly index: number }>;
  readonly personWords: readonly string[];
  /** The ONE ownership view of a cited unit (this item's reading, or the episode unit's recorded / default owner). */
  readonly evidenceUnit: (ref: unknown) => EvidenceUnit | null;
  readonly reject: (kind: ProposalKind, ref: string, code: InterpretationRejectionCode) => void;
}

/** The words of the person's own units among these refs (this item or the episode), for grounding checks. */
function personTextsOf(refs: readonly string[], context: CorrectionContext & {
  readonly priorByRef?: ReadonlyMap<string, InterpretationRequest['episode'][number]>;
}): string[] {
  const texts: string[] = [];
  for (const ref of refs) {
    const known = context.unitByRef.get(ref);
    const prior = context.priorByRef?.get(ref);
    if (known !== undefined && known.unit.speaker === 'USER') texts.push(known.unit.text);
    else if (prior !== undefined && prior.speaker === 'USER') texts.push(prior.text);
  }
  return texts;
}

/**
 * v5 (amendment 4, natural separation): the name of a SEPARATE correction's other matter, grounded the way every name in
 * this file is - never by a keyword or a similarity:
 *   - the units that form the other matter are clear (one or more) and rest on the person's own words (CA-06 `ownershipOf`
 *     SUPPORTED: a clearly heard unit of theirs whose owner is not PROPOSED / HYPOTHETICAL / INFERRED); otherwise no name is
 *     supported and the pending separation holds none (its question then asks);
 *   - it carries no sensitive matter the person did not state in those units or in the words that made the correction;
 *   - it is not the source topic's own name (no distinction);
 *   - PERSON only when the name is located in the person's own words (the span locator CA-06 uses for quotes); a name
 *     said to be theirs that is not is recorded as ANDEEL's proposal (never the reverse).
 * An unusable or ungrounded name costs the name, never the correction.
 */
function separationName(
  value: Record<string, unknown>, movedRefs: readonly string[], basisRefs: readonly string[], sourceName: string | null,
  context: CorrectionContext & {
    readonly priorByRef: ReadonlyMap<string, InterpretationRequest['episode'][number]>;
    readonly note: (kind: ProposalKind, ref: string, code: InterpretationNoteCode) => void;
  },
): { name: string | null; nameSource: TopicCorrectionNameSource | null } {
  const none = { name: null, nameSource: null };
  if (value.name === null || value.name === undefined) return none;
  const name = statementOf(value.name, MAX_INTERPRETATION_NAME_CHARS);
  if (name === null) { context.reject('CORRECTION', 'SEPARATE', 'CORRECTION_NAME_UNUSABLE'); return none; }
  const moved = movedRefs.map((ref) => context.evidenceUnit(ref)).filter((unit): unit is EvidenceUnit => unit !== null);
  const sourceKey = sourceName === null ? null : statementOf(sourceName, MAX_INTERPRETATION_NAME_CHARS)?.toLocaleLowerCase();
  if (moved.length === 0 || ownershipOf(moved) !== 'SUPPORTED' || name.toLocaleLowerCase() === sourceKey) {
    context.reject('CORRECTION', 'SEPARATE', 'CORRECTION_NAME_UNGROUNDED');
    return none;
  }
  const words = personTextsOf([...movedRefs, ...basisRefs], context);
  if (checkSensitiveInference([name], words).outcome === 'REJECTED') { context.reject('CORRECTION', 'SEPARATE', 'CORRECTION_NAME_UNUSABLE'); return none; }
  const claimed: TopicCorrectionNameSource = isMember(TOPIC_CORRECTION_NAME_SOURCES, value.nameSource) ? value.nameSource : 'ANDEEL';
  if (claimed === 'PERSON' && !words.some((text) => locateCommittedSpan(text, name) !== null)) {
    context.note('CORRECTION', 'SEPARATE', 'CORRECTION_NAME_SOURCE_FORCED_ANDEEL');
    return { name, nameSource: 'ANDEEL' };
  }
  return { name, nameSource: claimed };
}

/**
 * Whether a person's unit, as the SAME interpretation read it, can carry a correction: the person states, clarifies,
 * corrects or asks for something (never a question, a wish, a doubt or ANDEEL's proposal - the owner says which), and a
 * question is one only when it also corrects. No word is read here: only the judged vocabulary of the unit's own reading.
 */
function carriesCorrection(reading: ValidatedUnitReading): boolean {
  if (NON_SUPPORTING_OWNERS.includes(reading.owner)) return false;
  const functions = reading.functions;
  if (functions.includes('ASK') && !functions.includes('CORRECT')) return false;
  return functions.some((fn) => fn === 'CORRECT' || fn === 'CLARIFY' || fn === 'INFORM_REPORT' || fn === 'REQUEST');
}

function validateTopicCorrection(
  value: unknown,
  context: CorrectionContext & {
    readonly priorByRef: ReadonlyMap<string, InterpretationRequest['episode'][number]>;
    readonly topicByRef: ReadonlyMap<string, InterpretationRequest['topics'][number]>;
    readonly personWords: readonly string[];
    readonly note: (kind: ProposalKind, ref: string, code: InterpretationNoteCode) => void;
  },
): ValidatedTopicCorrection | null {
  if (value === null || value === undefined) return null;
  const { reject } = context;
  if (!isRecord(value) || !isMember(TOPIC_CORRECTION_KINDS, value.kind) || !isMember(TOPIC_CORRECTION_CERTAINTIES, value.certainty)
    || !Array.isArray(value.basis) || value.basis.length === 0 || (value.units !== undefined && !Array.isArray(value.units))) {
    reject('CORRECTION', '?', 'CORRECTION_MALFORMED');
    return null;
  }
  const kind = value.kind;
  // 1. The basis: the PERSON's own units of this item, each carrying a correction (§2.6 item 1).
  const basis: ValidatedUnitReading[] = [];
  for (const ref of value.basis) {
    const known = isString(ref) ? context.unitByRef.get(ref) : undefined;
    if (known === undefined || known.unit.speaker !== 'USER') { reject('CORRECTION', kind, 'CORRECTION_NOT_THE_PERSONS'); return null; }
    const reading = context.validatedByRef.get(known.unit.ref);
    if (reading === undefined || !carriesCorrection(reading)) { reject('CORRECTION', kind, 'CORRECTION_NOT_A_STATEMENT'); return null; }
    if (!basis.includes(reading)) basis.push(reading);
  }
  // 2. Topics: only those of the person's current world this request showed.
  const topicOf = (ref: unknown): string | null | undefined => {
    if (ref === null || ref === undefined) return null;
    const topic = isString(ref) ? context.topicByRef.get(ref) : undefined;
    return topic === undefined ? undefined : topic.threadId;
  };
  const threadId = topicOf(value.topic);
  const otherThreadId = topicOf(value.otherTopic);
  if (threadId === undefined || otherThreadId === undefined) { reject('CORRECTION', kind, 'CORRECTION_TOPIC_UNKNOWN'); return null; }
  // 3. Units it moves: the person's own (of this item or of the episode).
  const subjectCuIds: string[] = [];
  let currentItemOnly = true;
  for (const ref of listOf(value.units)) {
    const known = isString(ref) ? context.unitByRef.get(ref) : undefined;
    const prior = isString(ref) ? context.priorByRef.get(ref) : undefined;
    const speaker = known?.unit.speaker ?? prior?.speaker;
    const cuId = known?.unit.cuId ?? prior?.cuId;
    if (cuId === undefined) { reject('CORRECTION', kind, 'CORRECTION_UNIT_UNKNOWN'); return null; }
    if (speaker !== 'USER') { reject('CORRECTION', kind, 'CORRECTION_NOT_THE_PERSONS'); return null; }
    if (known === undefined) currentItemOnly = false;
    if (!subjectCuIds.includes(cuId)) subjectCuIds.push(cuId);
  }
  // 4. What each kind needs, exactly.
  const needs: Record<TopicCorrectionKind, { topic: boolean | null; other: boolean; units: boolean | null; name: boolean | null }> = {
    SAME_AS: { topic: true, other: true, units: false, name: false },
    NOT_A_TOPIC: { topic: true, other: false, units: false, name: false },
    NOT_PART_OF: { topic: true, other: false, units: true, name: false },
    BELONGS_TO: { topic: null, other: true, units: true, name: false },
    CALL_IT: { topic: true, other: false, units: false, name: true },
    // v5 (amendment 4): the units may not be clear yet ([]): the pending separation then asks which they are.
    SEPARATE: { topic: true, other: false, units: null, name: null },
  };
  const need = needs[kind];
  if ((need.topic !== null && (threadId !== null) !== need.topic) || (otherThreadId !== null) !== need.other
    || (need.units !== null && (subjectCuIds.length > 0) !== need.units) || (threadId !== null && threadId === otherThreadId)) {
    reject('CORRECTION', kind, 'CORRECTION_MALFORMED');
    return null;
  }
  let name: string | null = null;
  let nameSource: TopicCorrectionNameSource | null = null;
  if (kind === 'SEPARATE') {
    const source = [...context.topicByRef.values()].find((topic) => topic.threadId === threadId);
    ({ name, nameSource } = separationName(value, listOf(value.units).filter(isString), basis.map((reading) => reading.unitRef), source?.name ?? null, context));
  } else if (need.name !== false && value.name !== null && value.name !== undefined) {
    name = statementOf(value.name, MAX_INTERPRETATION_NAME_CHARS);
    if (name === null || checkSensitiveInference([name], context.personWords).outcome === 'REJECTED') { reject('CORRECTION', kind, 'CORRECTION_NAME_UNUSABLE'); return null; }
  }
  if (need.name === true && name === null) { reject('CORRECTION', kind, 'CORRECTION_NAME_UNUSABLE'); return null; }
  // 5. A correction heard doubtfully is never applied as said: it is confirmed first (§2.6 item 4, CA-04).
  let certainty: TopicCorrectionCertainty = value.certainty;
  const doubtful = basis.every((reading) => context.unitByRef.get(reading.unitRef)?.unit.hearingDoubtful === true);
  if (doubtful && certainty === 'EXPLICIT') { certainty = 'TENTATIVE'; context.note('CORRECTION', kind, 'CORRECTION_HEARD_DOUBTFULLY'); }
  return { kind, certainty, threadId, otherThreadId, subjectCuIds, name, nameSource, basisCuIds: basis.map((reading) => reading.cuId), currentItemOnly };
}

function validateCorrectionAnswer(value: unknown, context: CorrectionContext): ValidatedCorrectionAnswer | null {
  if (value === null || value === undefined) return null;
  const pending = context.request.pendingCorrection;
  const known = isRecord(value) && isString(value.unit) ? context.unitByRef.get(value.unit) : undefined;
  const reading = known === undefined ? undefined : context.validatedByRef.get(known.unit.ref);
  // Only an open question is answered; only by the person's own unit, never by a question, a doubt or a wish of theirs.
  if (pending === undefined || !isRecord(value) || !isMember(CORRECTION_ANSWERS, value.answer) || known === undefined
    || known.unit.speaker !== 'USER' || reading === undefined || NON_SUPPORTING_OWNERS.includes(reading.owner)
    || (reading.functions.includes('ASK') && !reading.functions.includes('AGREE') && !reading.functions.includes('CORRECT'))) {
    context.reject('CORRECTION', 'ANSWER', 'CORRECTION_ANSWER_DROPPED');
    return null;
  }
  const answer = { pendingId: pending.pendingId, answer: value.answer, cuId: known.unit.cuId };
  if (value.answer !== 'CONFIRMS' || pending.kind !== 'SEPARATE') return answer;
  // v5 (amendment 4): what the answer made clear about an open separation. A part that does not pass costs that part only.
  const completion: { subjectCuIds?: string[]; name?: string } = {};
  const unitRefs = listOf(value.units);
  if ((pending.asks ?? []).includes('UNITS') && unitRefs.length > 0) {
    // The units that form the other matter: the person's own, resting on their own words (CA-06).
    const units = unitRefs.map((ref) => context.evidenceUnit(ref));
    if (units.some((unit) => unit === null || unit.speaker !== 'USER') || ownershipOf(units as EvidenceUnit[]) !== 'SUPPORTED') {
      context.reject('CORRECTION', 'ANSWER', 'CORRECTION_COMPLETION_DROPPED');
    } else {
      completion.subjectCuIds = [...new Set((units as EvidenceUnit[]).map((unit) => unit.cuId))];
    }
  }
  if (value.name !== null && value.name !== undefined) {
    // The person's own name for it (it replaces ANDEEL's): their words in this item, located; nothing sensitive unstated.
    const name = statementOf(value.name, MAX_INTERPRETATION_NAME_CHARS);
    const own = context.request.units.filter((unit) => unit.speaker === 'USER').map((unit) => unit.text);
    if (name === null || !own.some((text) => locateCommittedSpan(text, name) !== null)) {
      context.reject('CORRECTION', 'ANSWER', 'CORRECTION_NAME_UNGROUNDED');
    } else if (checkSensitiveInference([name], context.personWords).outcome === 'REJECTED') {
      context.reject('CORRECTION', 'ANSWER', 'CORRECTION_NAME_UNUSABLE');
    } else {
      completion.name = name;
    }
  }
  return Object.keys(completion).length > 0 ? { ...answer, completion } : answer;
}
