// ISR-01 ARC 1 Stage 3 (WP3.1, contract §4) - the vocabulary of knowledge stewardship.
//
// Stewardship looks back over the person's topics in force, finds what looks wrong by deterministic signals (a likely
// duplicate, a thin topic, a drifted name, a strand holding two matters, a unit placed against its evidence), asks the
// STEWARDSHIP role ONCE per signal for one act or none, and offers that act to the database's ONE act writer
// (`public.server_record_understanding_act_v1`, contract §2.2). The database decides (mode, consent, precedence, basis);
// the service's own stability rule (§2.3) keeps it from even proposing what would churn the person's understanding.
//
// The model is shown refs only (U#, T#); every identity stays on the server. Nothing here carries content beyond the unit
// text and the topic names / gists the request builder hands to the model request.

import type { FocusTopicRelationKind } from '../../conversational-focus/conversational-focus.types';
import type { FocusResolutionProviderErrorCode } from '../../conversational-focus/focus-resolution-provider.types';
import type { EvidenceOwner } from '../interpretation.types';
import type { TopicVectorStats } from './stewardship-topic-vectors';

export const STEWARDSHIP_SCHEMA_VERSION = 1 as const;
/** The STEWARDSHIP role's own prompt identity (contract §4: "its own prompt version"). */
// v2 (amendment 4): the UNNAMED_TOPIC instruction line; v1 was never used in a paid run.
export const STEWARDSHIP_PROMPT_VERSION = 'isr-01-stewardship-v2';

// ------------------------------------------------------------------------------------------------ signals

/** UNNAMED_TOPIC (Stage 3 amendment 4, natural separation): a topic the person separated that has no name yet. */
export const STEWARDSHIP_SIGNAL_KINDS = Object.freeze(['LIKELY_DUPLICATE', 'THIN_TOPIC', 'NAME_DRIFT', 'TWO_MATTERS', 'MISATTRIBUTED_UNIT', 'UNNAMED_TOPIC'] as const);
export type StewardshipSignalKind = (typeof STEWARDSHIP_SIGNAL_KINDS)[number];

/** One deterministic signal. Ids only: no text leaves a signal except through the model request built from it. */
export interface StewardshipSignal {
  readonly kind: StewardshipSignalKind;
  /** The topics the signal is about (a duplicate: the two; otherwise one). */
  readonly threadIds: readonly string[];
  /** The units the signal points at (MISATTRIBUTED_UNIT: the unit; TWO_MATTERS: the smaller cluster); otherwise empty. */
  readonly cuIds: readonly string[];
}

// ------------------------------------------------------------------------------------------------ act kinds

/** The act writer's kinds (contract §2.2). */
export const STEWARDSHIP_ACT_KINDS = Object.freeze(['MERGE', 'REINSTATE', 'RETIRE', 'SPLIT', 'MOVE', 'DETACH', 'RENAME', 'REDESCRIBE', 'RELATE'] as const);
export type StewardshipActKind = (typeof STEWARDSHIP_ACT_KINDS)[number];

/**
 * The kinds the STEWARDSHIP role may answer. REINSTATE is not among them: stewardship is shown topics IN FORCE only, so
 * it has nothing to reinstate; the act binding and the stability rule still know the kind (an operator's or a later
 * version's act takes the same path).
 */
export const STEWARDSHIP_PROPOSABLE_KINDS = Object.freeze(['MERGE', 'RETIRE', 'SPLIT', 'MOVE', 'DETACH', 'RENAME', 'REDESCRIBE', 'RELATE'] as const);
export type StewardshipProposableKind = (typeof STEWARDSHIP_PROPOSABLE_KINDS)[number];

/** What each signal may lead to. Anything else answered for it is refused (SIGNAL_KIND_MISMATCH). */
export const KINDS_FOR_SIGNAL: Readonly<Record<StewardshipSignalKind, readonly StewardshipProposableKind[]>> = Object.freeze({
  LIKELY_DUPLICATE: Object.freeze(['MERGE', 'RELATE'] as const),
  THIN_TOPIC: Object.freeze(['RETIRE', 'DETACH'] as const),
  NAME_DRIFT: Object.freeze(['RENAME', 'REDESCRIBE'] as const),
  TWO_MATTERS: Object.freeze(['SPLIT', 'MOVE', 'DETACH'] as const),
  MISATTRIBUTED_UNIT: Object.freeze(['MOVE', 'DETACH'] as const),
  // Amendment 4: an unnamed topic may only be named (RENAME, from the person's own words); nothing else is decided on it.
  UNNAMED_TOPIC: Object.freeze(['RENAME'] as const),
});

/** The reason code an act carries: the signal that led to it (^[A-Z][A-Z0-9_]{2,63}$). */
export const REASON_FOR_SIGNAL: Readonly<Record<StewardshipSignalKind, string>> = Object.freeze({
  LIKELY_DUPLICATE: 'STEWARDSHIP_LIKELY_DUPLICATE',
  THIN_TOPIC: 'STEWARDSHIP_THIN_TOPIC',
  NAME_DRIFT: 'STEWARDSHIP_NAME_DRIFT',
  TWO_MATTERS: 'STEWARDSHIP_TWO_MATTERS',
  MISATTRIBUTED_UNIT: 'STEWARDSHIP_MISATTRIBUTED_UNIT',
  UNNAMED_TOPIC: 'STEWARDSHIP_UNNAMED_TOPIC',
});

// ------------------------------------------------------------------------------------------------ the world as read

export type RevisionAuthor = 'INTERPRETATION' | 'RECONCILIATION' | 'CONSOLIDATION' | 'STEWARDSHIP' | 'PERSON' | 'OPERATOR';

/** One evidence item citing a unit: what it is about and how the unit is owned in it. Ids and codes only. */
export interface StewardshipUnitEvidence {
  readonly itemId: string;
  readonly itemKind: string;
  /** The topic the item is about (null: none). */
  readonly subjectThreadId: string | null;
  readonly owner: EvidenceOwner;
}

/** One unit currently attributed to a topic in force. */
export interface StewardshipUnit {
  readonly cuId: string;
  readonly speaker: 'USER' | 'ASSISTANT';
  readonly text: string;
  readonly sessionId: string;
  /** The unit's position in its conversation (adjacency is measured on it). */
  readonly ordinal: number;
  /** ISO instant the unit was committed. */
  readonly committedAt: string;
  readonly hearingDoubtful: boolean;
  /** Who placed the unit where it is now: the author of the attribution in force; null = its first binding. */
  readonly attributionAuthor: RevisionAuthor | null;
  /** ISO instant of the attribution in force when it is a revision; null = its first binding. */
  readonly attributionRevisedAt: string | null;
  /** The episode that revised the attribution is still open. */
  readonly attributionEpisodeOpen: boolean;
  readonly evidence: readonly StewardshipUnitEvidence[];
}

/** One topic in force, with what the stability and precedence rules need. */
export interface StewardshipTopic {
  readonly threadId: string;
  readonly name: string | null;
  readonly gist: string | null;
  /**
   * Amendment 4: the topic has no name at all (a separation the person confirmed with no name their words supported; the
   * world read's `unnamed`). Not the same as `name` null, which a withheld sensitive name also is.
   */
  readonly unnamed: boolean;
  /** The ledger head (the act's basis for this topic); null = no revision yet. */
  readonly headRevisionId: string | null;
  /** ISO instant the topic was established. */
  readonly establishedAt: string;
  /** ISO instant of the newest ledger revision naming the topic (thread or related thread); null = none. */
  readonly revisedAt: string | null;
  /** The episode of that newest revision (or of the establishment) is still open. */
  readonly revisingEpisodeOpen: boolean;
  /** The person named it (their alias, or a PERSON NAME revision in force). */
  readonly personNamed: boolean;
  /** A PERSON REINSTATEMENT of it is in force. */
  readonly personReinstated: boolean;
  /** Person-owned evidence items about it beyond its establishment. */
  readonly personEvidenceItems: number;
  /** The topic's vector, when the read supplies one; null otherwise. */
  readonly embedding: readonly number[] | null;
  /** Its units in force, oldest first (the read bounds them). */
  readonly units: readonly StewardshipUnit[];
}

/** A relation in force between two topics. */
export interface StewardshipRelation {
  readonly threadId: string;
  readonly relatedThreadId: string;
  readonly relation: FocusTopicRelationKind;
  readonly author: RevisionAuthor;
}

/** One earlier act (STEWARDSHIP or PERSON) the stability and precedence rules look at. Ids and codes only. */
export interface StewardshipActRecord {
  readonly actId: string;
  readonly author: RevisionAuthor;
  readonly kind: StewardshipActKind;
  /** ISO instant the act committed. */
  readonly committedAt: string;
  /** Every topic the act named (the absorbed and the survivor; the source and the new topic; ...). */
  readonly threadIds: readonly string[];
  /** Every unit it re-attributed or detached. */
  readonly cuIds: readonly string[];
}

/** The world one stewardship run judges on, exactly as the database released it (docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_STEWARDSHIP_DB_READS_v1.md, read 1). */
export interface StewardshipWorld {
  /** The database's own instant of the read (ISO); every window is measured from it. */
  readonly now: string;
  readonly episode: { readonly episodeId: string; readonly sessionId: string; readonly endedAt: string | null };
  readonly topics: readonly StewardshipTopic[];
  readonly relations: readonly StewardshipRelation[];
  /** STEWARDSHIP and PERSON acts in the ledger, newest first (bounded). */
  readonly acts: readonly StewardshipActRecord[];
  /** STEWARDSHIP acts already decided (APPLIED or SHADOW_ONLY) for this episode. */
  readonly actsThisEpisode: number;
}

// ------------------------------------------------------------------------------------------------ request / answer

export interface StewardshipRequestUnit {
  readonly ref: string;
  readonly cuId: string;
  readonly speaker: 'USER' | 'ASSISTANT';
  readonly text: string;
  readonly sessionId: string;
  readonly committedAt: string;
  readonly topicRef: string;
  readonly hearingDoubtful: boolean;
}

export interface StewardshipRequestTopic {
  readonly ref: string;
  readonly threadId: string;
  readonly name: string | null;
  readonly gist: string | null;
}

export interface StewardshipRequest {
  readonly schemaVersion: typeof STEWARDSHIP_SCHEMA_VERSION;
  readonly signal: StewardshipSignalKind;
  readonly topics: readonly StewardshipRequestTopic[];
  readonly relations: readonly { readonly topicRef: string; readonly relatedTopicRef: string; readonly relation: FocusTopicRelationKind }[];
  readonly units: readonly StewardshipRequestUnit[];
  /** The U# the signal points at (MISATTRIBUTED_UNIT, TWO_MATTERS); [] otherwise. */
  readonly pointed: readonly string[];
}

/** UNTRUSTED model output. Every field is checked by `validateStewardship`. */
export interface StewardshipAnswer {
  readonly act: {
    readonly kind: string;
    readonly topic: string | null;
    readonly otherTopic: string | null;
    readonly units: readonly string[];
    readonly moves: readonly { readonly unit: string; readonly to: string }[];
    readonly relation: string | null;
    readonly name: string | null;
    readonly statement: string | null;
    readonly evidence: readonly { readonly unit: string; readonly owner: string }[];
  } | null;
}

export interface StewardshipProvider {
  steward(request: StewardshipRequest): Promise<StewardshipAnswer>;
}

export type StewardshipProviderErrorCode = FocusResolutionProviderErrorCode;
export class StewardshipProviderError extends Error {
  constructor(readonly code: StewardshipProviderErrorCode) {
    super(code);
    this.name = 'StewardshipProviderError';
  }
}

// ------------------------------------------------------------------------------------------------ validated proposal

/** One evidence unit of a kept proposal. */
export interface StewardshipEvidenceRef {
  readonly cuId: string;
  readonly speaker: 'USER' | 'ASSISTANT';
  readonly owner: EvidenceOwner;
  readonly sessionId: string;
  readonly committedAt: string;
}

/** ONE validated act, resolved to server identities. */
export type StewardshipProposal =
  | { readonly kind: 'MERGE'; readonly threadId: string; readonly intoThreadId: string; readonly evidence: readonly StewardshipEvidenceRef[] }
  | { readonly kind: 'REINSTATE'; readonly threadId: string; readonly evidence: readonly StewardshipEvidenceRef[] }
  | { readonly kind: 'RETIRE'; readonly threadId: string; readonly moves: readonly { readonly cuId: string; readonly toThreadId: string | null }[];
      readonly evidence: readonly StewardshipEvidenceRef[] }
  | { readonly kind: 'SPLIT'; readonly fromThreadId: string; readonly cuIds: readonly string[]; readonly name: string; readonly statement: string;
      readonly evidence: readonly StewardshipEvidenceRef[] }
  | { readonly kind: 'MOVE'; readonly cuIds: readonly string[]; readonly fromThreadId: string; readonly toThreadId: string; readonly evidence: readonly StewardshipEvidenceRef[] }
  | { readonly kind: 'DETACH'; readonly cuIds: readonly string[]; readonly fromThreadId: string; readonly evidence: readonly StewardshipEvidenceRef[] }
  | { readonly kind: 'RENAME'; readonly threadId: string; readonly name: string; readonly evidence: readonly StewardshipEvidenceRef[] }
  | { readonly kind: 'REDESCRIBE'; readonly threadId: string; readonly statement: string; readonly evidence: readonly StewardshipEvidenceRef[] }
  | { readonly kind: 'RELATE'; readonly threadId: string; readonly relatedThreadId: string; readonly relation: FocusTopicRelationKind;
      readonly evidence: readonly StewardshipEvidenceRef[] };

// ------------------------------------------------------------------------------------------------ results

/** What one act came to. Content-free. */
export interface StewardshipActOutcome {
  readonly kind: StewardshipActKind;
  readonly signal: StewardshipSignalKind;
  /** The writer's outcome (APPLIED, SHADOW_ONLY, HELD_OWED, NOT_ACTIVE, REJECTED, ...), or the service's own refusal code. */
  readonly outcome: string;
  readonly reasonCode: string | null;
}

/** What one stewardship run (one settled episode) came to. Content-free. */
export interface StewardshipResult {
  readonly userId: string;
  readonly episodeId: string;
  readonly ran: 'DONE' | 'NOT_ACTIVE' | 'HELD' | 'DISCARDED' | 'NO_PERMIT' | 'NOTHING_TO_READ' | 'FAILED';
  readonly signals: number;
  readonly asked: number;
  readonly acts: readonly StewardshipActOutcome[];
  /** Content-free codes of what the validator, the stability rule or the writer refused. */
  readonly refused: readonly string[];
  /**
   * What became of EACH signal of the run, in order (observation only; ids and codes, never text):
   * NOT_ASKED_LIMIT the asks of the episode were used; NOT_ASKED_TOUCHED an act of this run already touched it;
   * NOT_ASKABLE a stability / precedence rule (code); NO_UNITS nothing of the person to show; NONE the model proposed no act;
   * REFUSED the validator refused the proposal (code); NOT_STABLE the proposal broke the stability rule (code);
   * ACT an act was offered to the writer (code = its outcome); FAILED the run stopped on it.
   */
  readonly decisions?: readonly StewardshipSignalDecision[];
  /** F-2 (0284): what the run's topic-vector step did (counts and codes only); absent when the worker has no topic vectors. */
  readonly topicVectors?: TopicVectorStats;
}

export interface StewardshipSignalDecision {
  readonly signal: StewardshipSignalKind;
  readonly threadIds: readonly string[];
  readonly outcome: 'NOT_ASKED_LIMIT' | 'NOT_ASKED_TOUCHED' | 'NOT_ASKABLE' | 'NO_UNITS' | 'NONE' | 'REFUSED' | 'NOT_STABLE' | 'ACT' | 'FAILED';
  readonly code: string | null;
}
