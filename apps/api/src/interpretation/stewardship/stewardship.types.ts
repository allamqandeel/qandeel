// ISR-01 ARC 1 Stage 3 (WP3.1); one path since Stage 6A (WP6A.1) - the vocabulary of joining and separating a person's topics.
//
// A reflection proposes them; the validator and the stability rule check them on the person's world as the database released it, and the
// database's ONE act writer (`public.server_record_understanding_act_v1`) decides (mode, consent, precedence, basis). The person's own
// corrections go to the same writer (knowledge-corrections/).

import type { FocusTopicRelationKind } from '../../conversational-focus/conversational-focus.types';
import type { EvidenceOwner } from '../interpretation.types';

export const STEWARDSHIP_SCHEMA_VERSION = 1 as const;

// ------------------------------------------------------------------------------------------------ what is proposed

/** LIKELY_DUPLICATE: the two topics are one matter. TWO_MATTERS: one topic holds two, and the units named are the other. */
export const STEWARDSHIP_SIGNAL_KINDS = Object.freeze(['LIKELY_DUPLICATE', 'TWO_MATTERS'] as const);
export type StewardshipSignalKind = (typeof STEWARDSHIP_SIGNAL_KINDS)[number];

/** What one proposed change is about. Ids only. */
export interface StewardshipSignal {
  readonly kind: StewardshipSignalKind;
  /** The topics the signal is about (a join: the two; a separation: the one). */
  readonly threadIds: readonly string[];
  /** A separation: the units of the other matter; otherwise empty. */
  readonly cuIds: readonly string[];
}

// ------------------------------------------------------------------------------------------------ act kinds

/** The act writer's kinds (contract §2.2). */
export const STEWARDSHIP_ACT_KINDS = Object.freeze(['MERGE', 'REINSTATE', 'RETIRE', 'SPLIT', 'MOVE', 'DETACH', 'RENAME', 'REDESCRIBE', 'RELATE'] as const);
export type StewardshipActKind = (typeof STEWARDSHIP_ACT_KINDS)[number];

/** What each may become; anything else is refused (SIGNAL_KIND_MISMATCH). */
export const KINDS_FOR_SIGNAL: Readonly<Record<StewardshipSignalKind, StewardshipActKind>> = Object.freeze({ LIKELY_DUPLICATE: 'MERGE', TWO_MATTERS: 'SPLIT' });

/** The reason code an act carries: the signal that led to it (^[A-Z][A-Z0-9_]{2,63}$). */
export const REASON_FOR_SIGNAL: Readonly<Record<StewardshipSignalKind, string>> = Object.freeze({
  LIKELY_DUPLICATE: 'STEWARDSHIP_LIKELY_DUPLICATE',
  TWO_MATTERS: 'STEWARDSHIP_TWO_MATTERS',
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
  readonly units: readonly StewardshipRequestUnit[];
}

/** UNTRUSTED: what a model proposed. Every field is checked by `validateStewardship`. */
export interface StewardshipAnswer {
  readonly act: {
    readonly kind: string;
    readonly topic: string | null;
    readonly otherTopic: string | null;
    readonly units: readonly string[];
    readonly name: string | null;
    readonly statement: string | null;
    readonly evidence: readonly { readonly unit: string; readonly owner: string }[];
  } | null;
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
