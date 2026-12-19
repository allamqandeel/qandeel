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
import type { ThreadEstablishmentPath } from '../thread-establishment/thread-establishment.types';

export const INTERPRETATION_SCHEMA_VERSION = 1 as const;
/**
 * v2 (Stage 2 targeted semantic correction): how subjects are told apart (one matter each; a unit that only frames what
 * is about to be told has none yet; matters told together stay several), the frozen meaning of TE-02 (two or more units,
 * not "several"), and an open strand judged again on the whole conversation. The schema is unchanged.
 */
export const INTERPRETATION_PROMPT_VERSION = 'isr-01-interpretation-v3';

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
}

/** The provisional live reading of a call: a hint, never a fact. */
/**
 * Stage 2 semantic completion (P-4 / P-5): what the person told QANDEEL BEFORE these units that is not a topic. An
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
  /** Set on the ONE bounded re-ask after an answer that was not a usable envelope. */
  readonly reask?: true;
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
}

export interface InterpretationProvider {
  interpret(request: InterpretationRequest): Promise<InterpretationProposal>;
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
