import type { PersonalKnowledgeItem, PersonalReplyKnowledge, PlacedKnowledge, SuppliedHandle } from '../model-router/personal-reply-context.types';
import type { ReplyContinuity } from './reply-moment';

/** One turn as the knowledge supply reads it (ISR-01 Stage 5). */
export interface PersonalKnowledgeTurn {
  readonly userId: string;
  readonly accessToken: string;
  readonly sessionId: string;
  /** The person's committed turn: one query vector is computed for it, whoever searches. */
  readonly turnId: string;
  /** The person's words of this turn. */
  readonly content: string;
  readonly role: 'REPLY' | 'LIVE_CALL';
  readonly timeZone?: string;
  /** A call's own words heard uncertainly, known before its hearing map is recorded; a voice note's are read with the shared history. */
  readonly heardUnsurely?: readonly string[];
  /** The turn's one reply-knowledge answer (consent coverage); the supply filters by it. */
  readonly covered?: Promise<boolean>;
}

/** One exchange of another conversation that no reflection has learned yet. `after`: this conversation's last message before it. */
export interface SaidElsewhere { readonly user: string; readonly reply: string; readonly after: string | null }

/**
 * What qualified for this turn, each item already re-validated against the live record. `overflow` qualified too but had no
 * room in the guaranteed budget; the assembler admits it only into capacity nothing else uses. `handles` never leaves the
 * server.
 */
export interface SuppliedPersonalKnowledge {
  readonly knowledge: PersonalReplyKnowledge;
  readonly overflow: readonly PersonalKnowledgeItem[];
  readonly handles: readonly SuppliedHandle[];
  /** The knowledge read itself found that the person's consent bars its use (QAN-BL-INTEL-52: it may be newer than the turn's first answer). */
  readonly refused?: boolean;
  /** Handles sent together or not at all (K-11: the facts of one unsettled slot). */
  readonly together?: ReadonlyArray<readonly string[]>;
  /** The messages an item says nothing beyond, by handle (0296, digests); the assembler leaves out what the request already says. */
  readonly saidIn?: ReadonlyMap<string, readonly string[]>;
  /** Told which overflow items the final request carries; answers with their records. */
  readonly borrowed?: (handles: ReadonlySet<string>) => readonly SuppliedHandle[];
  /** Unified path (0300): what earlier messages of this conversation brought, each by the words it stands beside. */
  readonly placed?: readonly PlacedKnowledge[];
  /** Of those, what this message brings again: given with it when the message it stood beside is not in the request. */
  readonly placedAgain?: ReadonlySet<string>;
  readonly elsewhere?: readonly SaidElsewhere[];
  /** Told which items the final request carries beside THIS message. */
  readonly carried?: (inPlay: ReadonlySet<string>) => void;
}

export const PERSONAL_REPLY_KNOWLEDGE = Symbol('PERSONAL_REPLY_KNOWLEDGE');
export interface PersonalReplyKnowledgeSupply {
  supply(turn: PersonalKnowledgeTurn): Promise<SuppliedPersonalKnowledge>;
}

export const REPLY_CONTINUITY = Symbol('REPLY_CONTINUITY');
export interface ReplyContinuityReader {
  read(turn: { readonly userId: string; readonly accessToken: string; readonly sessionId: string; readonly timeZone?: string }): Promise<ReplyContinuity>;
}
