// ISR-01 Stage 2 (WP2.1) - the ONE interpretation judgement: its frozen vocabularies, its request and its proposal.
//
// One `INTERPRETATION` model call per analysed item (a written exchange, or one call half) replaces the three judges
// (focus resolution, Thread continuity, Thread establishment). What it answers is exposed to the EXISTING canonical chain
// through the three existing provider interfaces (`interpretation-judges.ts`), so the frozen validators, reducers, DB
// validators and the atomic commit keep every guarantee; only WHO judges changes.
//
// The request shows the model REFS only (U1.., P1.., S1.., T1.., L1..): it never sees and never authors a unit id, a
// focus id or a Thread id. The server keeps the ref -> identity mapping in the request it built; the validator
// (`interpretation-validator.ts`) resolves every ref against it, so an identity is one the server supplied or it is not
// an identity at all.

import type {
  AttentionReason,
  ConversationalFunction,
  FocusTopicRelationKind,
  SequencePosition,
} from '../conversational-focus/conversational-focus.types';
import type { FocusResolutionProviderErrorCode } from '../conversational-focus/focus-resolution-provider.types';
import type { StructuredBrainRequest } from '../model-router/structured-brain-client';
import type { ThreadEstablishmentPath } from '../thread-establishment/thread-establishment.types';

/**
 * 2 (ISR-01 Stage 3, contract §3.4 / §7 amendment 6, the creation-time duplicate guard): a topic row of the request may be
 * marked `possiblySame`, and every subject reading carries `differsFrom` (the person's units that show it is a different
 * matter from each marked topic; [] otherwise). 1: every earlier request and answer.
 */
export const INTERPRETATION_SCHEMA_VERSION = 2 as const;
/**
 * v2 (Stage 2 targeted semantic correction): how subjects are told apart (one matter each; a unit that only frames what
 * is about to be told has none yet; matters told together stay several), the frozen meaning of TE-02 (two or more units,
 * not "several"), and an open strand judged again on the whole conversation. The schema is unchanged.
 * v4 (ISR-01 Stage 3, amendment B, contract §2.6 / §3.4): the person's natural correction of the world - ONE optional
 * `topicCorrection` and, only when a confirmation was asked, ONE optional `correctionAnswer` (both nullable fields of the
 * fixed answer object; the request gains `pendingCorrection` only when a confirmation is open). Every other rule, field and
 * wording is unchanged. Measured on the development cases before it is relied on (§3.4: A1-NC1 / NC2 and no regression
 * beyond §10.6 on A1-T1, T2, T6, A1-A1, K1, K3).
 * v5 (ISR-01 Stage 3, contract §7 amendment 4, natural separation - GAP-B1): a SEPARATE correction names the units that form
 * the other matter ([] only when that is not clear) and gives one name with its `nameSource` - PERSON when the person
 * themself says what to call it, ANDEEL when proposed from the person's own words in those units, null when none is
 * supported; the answer to an open separation question may supply the units and the person's own name. Naming the new
 * topic is ANDEEL's job: the person is never asked for a name only so that a split can be confirmed. Every other rule,
 * field and wording is unchanged.
 * v6 (ISR-01 Stage 3, contract §3.4 / §7 amendment 6, the CREATION-TIME DUPLICATE GUARD; schema 2): the server marks the
 * person's topics nearest to the item (top 3, deterministic: `interpretation-duplicate-guard.ts`) `possiblySame`; a part,
 * aspect, step, cost, detail, feeling, consequence or later stage of a marked topic's matter IS that matter, and a new topic
 * is established beside a marked one only with `differsFrom` - for EVERY marked topic, the person's units of the subject's
 * evidence that show it is a different matter. Without it the validator refuses the establishment (the subject stays an open
 * strand); nothing is bound by retrieval (CA-02). Every other rule, field and wording is unchanged.
 * v8 (ISR-01 Stage 3, candidate B, "Maximum Cognitive Freedom"): the prompt states the objective (one topic per matter of the
 * person's life; reuse a strand or topic when it is the same matter) and leaves the semantic judgement to the model. The
 * guard's prescriptions and the opposing "merely resembles is NEW" rule are removed; `possiblySame` is a retrieval hint only
 * and `differsFrom` is optional context (the validator no longer refuses an establishment without it). Schema 2 unchanged.
 * The DB identity (0274) accepts `isr-01-interpretation-v<N>` only, hence no suffix.
 */
export const INTERPRETATION_PROMPT_VERSION = 'isr-01-interpretation-v8';

/** §2.6: the six kinds of a natural correction of the person's world. */
export const TOPIC_CORRECTION_KINDS = Object.freeze(['SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'CALL_IT', 'SEPARATE'] as const);
export type TopicCorrectionKind = (typeof TOPIC_CORRECTION_KINDS)[number];
/** §2.6: EXPLICIT - the person plainly corrects; TENTATIVE - they seem to, but it is not plain (it is confirmed first). */
export const TOPIC_CORRECTION_CERTAINTIES = Object.freeze(['EXPLICIT', 'TENTATIVE'] as const);
export type TopicCorrectionCertainty = (typeof TOPIC_CORRECTION_CERTAINTIES)[number];
/** v5 (amendment 4): who gave a SEPARATE correction's name - the person's own explicit words, or ANDEEL from them. */
export const TOPIC_CORRECTION_NAME_SOURCES = Object.freeze(['PERSON', 'ANDEEL'] as const);
export type TopicCorrectionNameSource = (typeof TOPIC_CORRECTION_NAME_SOURCES)[number];
/** v5 (amendment 4): what the one clarification of a held separation asks the person to make clear. */
export type PendingCorrectionAsk = 'UNITS' | 'NAME';
/** The person's answer to the one confirmation question. */
export const CORRECTION_ANSWERS = Object.freeze(['CONFIRMS', 'DECLINES'] as const);
export type CorrectionAnswer = (typeof CORRECTION_ANSWERS)[number];

/** CA-06 - who owns a piece of evidence. The eight owners of migration 0238, in its order. */
export const EVIDENCE_OWNERS = Object.freeze(['STATED', 'IMPLIED', 'CONFIRMED', 'DENIED', 'PROPOSED', 'HYPOTHETICAL', 'REPORTED', 'INFERRED'] as const);
export type EvidenceOwner = (typeof EVIDENCE_OWNERS)[number];

/** CA-06: "Nothing rests only on PROPOSED, HYPOTHETICAL or INFERRED." */
export const NON_SUPPORTING_OWNERS: readonly EvidenceOwner[] = Object.freeze(['PROPOSED', 'HYPOTHETICAL', 'INFERRED']);

/** FIX-01 step 1 - the knowledge-bearing signals the interpretation reports beside its reading of the units. */
export const KNOWLEDGE_SIGNALS = Object.freeze([
  'SUBJECT_CLEAR', 'STATED_FACT', 'TIME_ANCHORED', 'CORRECTION_OR_NEGATION', 'STRAND_RESOLVED', 'TOPIC_MOVED', 'BEARS_ON_READING',
] as const);
export type KnowledgeSignal = (typeof KNOWLEDGE_SIGNALS)[number];

/** CA-07 - the cognitive outcome every analysed item records beside its queue state. */
export const COGNITIVE_OUTCOMES = Object.freeze(['KNOWLEDGE_CHANGED', 'UNDERSTOOD_NOTHING_NEW', 'PARTLY_UNDERSTOOD', 'NOT_YET_CLEAR', 'FAILED_OWED'] as const);
export type CognitiveOutcome = (typeof COGNITIVE_OUTCOMES)[number];

export const SUBJECT_KINDS = Object.freeze(['NONE', 'STRAND', 'TOPIC', 'NEW'] as const);
export type SubjectKind = (typeof SUBJECT_KINDS)[number];

/** How a candidate topic was found (retrieval finds candidates; it never establishes, binds, merges or splits - CA-02). */
export const TOPIC_FOUND_BY = Object.freeze(['WORDS', 'MEANING', 'STRUCTURE', 'TIME', 'CONVERSATION'] as const);
export type TopicFoundBy = (typeof TOPIC_FOUND_BY)[number];

/** Presentation bounds of the two statements an interpretation may make about a topic (name: 0210's 1..60). */
export const MAX_INTERPRETATION_NAME_CHARS = 60;
export const MAX_INTERPRETATION_GIST_CHARS = 400;

// ---- request (what the one judgement sees) ----

/** One unit of the analysed item, in evaluation order (USER units, then ASSISTANT units). */
export interface InterpretationUnit {
  /** `U1`, `U2`, ... in evaluation order. */
  readonly ref: string;
  readonly cuId: string;
  readonly speaker: 'USER' | 'ASSISTANT';
  readonly text: string;
  /** CA-04: the hearing of this unit is uncertain. It may inform where talk belongs; it is not a stated fact. */
  readonly hearingDoubtful: boolean;
}

/** One earlier unit of the episode so far (CA-02 "the episode so far"), in order. */
export interface InterpretationPrior {
  /** `P1`, `P2`, ... */
  readonly ref: string;
  readonly cuId: string;
  readonly speaker: 'USER' | 'ASSISTANT';
  readonly text: string;
  /** The strand (`S#`) the unit attended, when it attended one. */
  readonly strandRef: string | null;
  /** `false`: kept but not yet understood (owed). Such a unit supports nothing until a later reading understands it. */
  readonly understood: boolean;
  /**
   * The owner recorded for this unit when it was interpreted, when the caller has it. Absent: a USER unit that was
   * understood counts as the person's own statement (STATED), an ASSISTANT unit as PROPOSED, a unit not yet understood
   * as INFERRED. Never model-authored.
   */
  readonly owner?: EvidenceOwner;
  /** R3 WP4-B: it stands before the near part, because it is still open or because the search found it. Absent: the near part. */
  readonly earlierPart?: 'UNSETTLED' | 'RECALLED';
}

/** One focus of this conversation: an open strand (`topicRef` null) or one already bound to a topic. */
export interface InterpretationStrand {
  /** `S1`, `S2`, ... */
  readonly ref: string;
  readonly focusCandidateId: string;
  readonly surfaces: readonly string[];
  readonly topicRef: string | null;
}

/** One candidate topic from the person's whole world. */
export interface InterpretationTopic {
  /** `T1`, `T2`, ... */
  readonly ref: string;
  readonly threadId: string;
  readonly name: string | null;
  readonly gist: string | null;
  readonly surfaces: readonly string[];
  readonly lastAliveAt: string | null;
  readonly inThisConversation: boolean;
  readonly foundBy: readonly TopicFoundBy[];
  /**
   * v6 (schema 2, the creation-time duplicate guard): one of the person's topics nearest to this item (top 3), shown as
   * POSSIBLY the same subject. Present (true) only on those rows. A finding of retrieval, never evidence and never a binding.
   */
  readonly possiblySame?: true;
}

/** The provisional live reading of a call: a hint, never a fact. */
/**
 * Stage 2 semantic completion (P-4 / P-5): what the person told ANDEEL BEFORE these units that is not a topic. An
 * OPEN_MATTER is a matter consolidation recognised in an open strand (of this conversation: `strandRef`; of an earlier
 * one: null); a MEMORY is something remembered about the person that the unified retrieval found for the item's words.
 * Context only: never a unit, never evidence, never an identity the model sees.
 */
export interface InterpretationEarlier {
  readonly ref: string;
  readonly kind: 'OPEN_MATTER' | 'MEMORY';
  readonly itemId: string;
  readonly text: string;
  readonly at: string | null;
  readonly strandRef: string | null;
  /** OPEN_MATTER: the units it rests on (server side only). */
  readonly unitIds: readonly string[];
  /** MEMORY: it is over; how things were. */
  readonly ended?: true;
}

export interface InterpretationLiveSubject {
  /** `L1`, `L2`, ... */
  readonly ref: string;
  readonly label: string;
  readonly topicRef: string | null;
}

export interface InterpretationRequest {
  readonly schemaVersion: typeof INTERPRETATION_SCHEMA_VERSION;
  readonly units: readonly InterpretationUnit[];
  readonly episode: readonly InterpretationPrior[];
  readonly strands: readonly InterpretationStrand[];
  readonly topics: readonly InterpretationTopic[];
  readonly liveSubjects: readonly InterpretationLiveSubject[];
  readonly earlier?: readonly InterpretationEarlier[];
  /**
   * ISR-01 Stage 3 (§2.6): the ONE confirmation question ANDEEL asked about a correction it understood earlier in this
   * conversation, still open. Present only then; the person's units may answer it (`correctionAnswer`).
   */
  readonly pendingCorrection?: InterpretationPendingCorrection;
  /** ISR-01 Stage 6B (0309): what ANDEEL said first, on its own, right before these units. Present only then. */
  readonly begunWith?: readonly string[];
  /**
   * R3 WP4-B (QAN-BL-ECON-02): present only when the conversation is longer than one request shows. `episode`, `strands` and `topics`
   * are then the ones shown; the rest is counted here, and the person's words in it stay on the server for its own checks.
   */
  readonly partial?: InterpretationPartial;
  /** Set on the ONE bounded re-ask after an answer that was not a usable envelope. */
  readonly reask?: true;
}

export interface InterpretationPartial {
  /** Earlier units not shown, and those of them that are still open. */
  readonly unitsLeftOut: number;
  readonly unsettledLeftOut: number;
  /** Open matters, and topics of this conversation, not shown. */
  readonly openMattersLeftOut: number;
  readonly topicsLeftOut: number;
  /** Server side only (never shown): what the person said in the units not shown. */
  readonly personWords: readonly string[];
}

/** The open confirmation as the interpretation is shown it: the correction's kind and the topics (T#) it names. */
export interface InterpretationPendingCorrection {
  /** Server side only (never shown): the pending correction it answers. */
  readonly pendingId: string;
  readonly kind: Exclude<TopicCorrectionKind, 'CALL_IT'>;
  /** The topics it names, as refs of this request (a topic not shown here is omitted). */
  readonly topicRefs: readonly string[];
  /**
   * v5 (amendment 4), a held SEPARATE only: what its question left open - UNITS (which of the person's words form the other
   * matter) and / or NAME (what it is). Absent or empty: the question named both matters and a bare "yes" completes it.
   */
  readonly asks?: readonly PendingCorrectionAsk[];
}

// ---- proposal (the model's answer; refs only, never ids). UNTRUSTED until validated. ----

export interface UnitSubjectProposal {
  readonly kind: SubjectKind;
  /** `S#`, `T#` or `N#`; null for NONE. */
  readonly ref: string | null;
  readonly reason: AttentionReason;
  /** Words of THIS unit that point at the subject; null = the unit's meaning as a whole. */
  readonly quote: string | null;
  readonly owner: EvidenceOwner;
}

export interface UnitReadingProposal {
  readonly unit: string;
  readonly functions: readonly ConversationalFunction[];
  readonly position: SequencePosition;
  /** `U#` / `P#` this unit answers or follows up, otherwise null. */
  readonly replyTo: string | null;
  readonly subject: UnitSubjectProposal;
}

export interface SubjectRelationProposal {
  /** `T#` */
  readonly topic: string;
  readonly relation: FocusTopicRelationKind;
}

export interface SubjectReadingProposal {
  /** `N#` (a new subject of this item) or an open `S#`. */
  readonly ref: string;
  /** `T#`: this subject IS that known topic. */
  readonly sameAs: string | null;
  /** The open strand (S#) or open matter (E#) this subject is the SAME matter as; null otherwise. */
  readonly continues?: string | null;
  /** `T#`..: it is one of these, and the conversation does not say which. */
  readonly unsureBetween: readonly string[];
  readonly isTopic: boolean;
  readonly path: ThreadEstablishmentPath | null;
  /** `U#` / `P#` refs. */
  readonly evidence: readonly string[];
  /** TE-01 only: the words of a USER unit of this item that select the subject. */
  readonly selectionQuote: string | null;
  readonly name: string | null;
  readonly gist: string | null;
  readonly related: readonly SubjectRelationProposal[];
  /**
   * v6 (schema 2): establishing beside a topic marked `possiblySame` - for each marked T#, the person's U# / P# of this
   * subject's evidence that show it is a different matter. [] when nothing is marked or nothing is established.
   */
  readonly differsFrom?: readonly SubjectDifferenceProposal[];
}

/** v6 (schema 2): how the subject is shown to differ from one marked topic. Refs only. UNTRUSTED until validated. */
export interface SubjectDifferenceProposal {
  /** `T#`, a topic marked `possiblySame`. */
  readonly topic: string;
  /** The person's `U#` / `P#` of this subject's evidence that show the difference. */
  readonly units: readonly string[];
}

export interface TopicUpdateProposal {
  /** `T#` */
  readonly topic: string;
  readonly name: string | null;
  readonly gist: string | null;
  readonly evidence: readonly string[];
}

export interface SignalProposal {
  readonly kind: KnowledgeSignal;
  readonly unit: string;
  /** `S#` / `T#` / `N#`, or null. */
  readonly subject: string | null;
}

export interface InterpretationProposal {
  readonly units: readonly UnitReadingProposal[];
  readonly subjects: readonly SubjectReadingProposal[];
  readonly topicUpdates: readonly TopicUpdateProposal[];
  readonly signals: readonly SignalProposal[];
  /** v4 (§2.6): the person's correction of their world in these units, or null (the normal answer). */
  readonly topicCorrection?: TopicCorrectionProposal | null;
  /** v4 (§2.6): only with a `pendingCorrection` - the person's answer to it in these units, or null. */
  readonly correctionAnswer?: CorrectionAnswerProposal | null;
}

/** v4 (§2.6). Refs only: T# topics, U# / P# units. UNTRUSTED until validated. */
export interface TopicCorrectionProposal {
  readonly kind: TopicCorrectionKind;
  /** The topic corrected (SAME_AS: the one that is the same as `otherTopic`; BELONGS_TO: the one units leave, or null). */
  readonly topic: string | null;
  /** SAME_AS: the topic it is the same as; BELONGS_TO: the topic the units belong to. Otherwise null. */
  readonly otherTopic: string | null;
  /** NOT_PART_OF / BELONGS_TO / SEPARATE: the person's units the correction moves (U# / P#). Otherwise []. */
  readonly units: readonly string[];
  /** CALL_IT: the person's name for the topic; SEPARATE: a short name for the separate matter, or null. */
  readonly name: string | null;
  /** v5 (amendment 4), SEPARATE: PERSON - the person said the name; ANDEEL - proposed from the person's words; null - no name. */
  readonly nameSource?: TopicCorrectionNameSource | null;
  readonly certainty: TopicCorrectionCertainty;
  /** The person's units of THIS item in which they make the correction (U#). */
  readonly basis: readonly string[];
}

export interface CorrectionAnswerProposal {
  readonly answer: CorrectionAnswer;
  /** The person's unit of this item that answers (U#). */
  readonly unit: string;
  /** v5 (amendment 4), only when the question asks UNITS: the person's U# / P# that form the separate matter; otherwise []. */
  readonly units?: readonly string[];
  /** v5 (amendment 4), only when the question asks NAME: what the person says to call it, in their own words; otherwise null. */
  readonly name?: string | null;
}

export interface InterpretationProvider {
  interpret(request: InterpretationRequest): Promise<InterpretationProposal>;
  /** ISR-01 Stage 5, Step 2: the unified reading (interpretation/reading.ts). Absent: a person on the unified path is read as before. */
  ask?<T extends InterpretationProposal>(request: StructuredBrainRequest): Promise<T>;
}

/** The same neutral codes as the judges it replaces, so the caller's failure classes do not change. */
export type InterpretationProviderErrorCode = FocusResolutionProviderErrorCode;

export class InterpretationProviderError extends Error {
  constructor(readonly code: InterpretationProviderErrorCode) {
    super('Interpretation provider failed.');
    this.name = 'InterpretationProviderError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
