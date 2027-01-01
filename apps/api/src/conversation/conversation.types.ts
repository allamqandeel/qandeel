import type { ConversationTemporalDelivery } from '@andeel/runtime';
import type { ReplyIntentsView } from '../reply-intents/reply-intents.types';

export type SessionStatus = 'ACTIVE' | 'IDLE' | 'CLOSED' | 'EXPIRED';
export type TurnStatus =
  | 'RECEIVED' | 'VALIDATED' | 'CONTEXT_BUILDING' | 'PROCESSING' | 'GENERATING'
  | 'STREAMING' | 'COMPLETED' | 'CANCELLED' | 'FAILED' | 'SUPERSEDED';

export interface ConversationSession {
  id: string;
  status: SessionStatus;
  channel: 'TEXT';
  created_at: string;
  updated_at: string;
  last_activity_at: string;
  closed_at: string | null;
}

/**
 * COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20): one row of the person's own conversation catalog
 * (migration 0327, `list_conversation_sessions_v2`). `title` is the current MANUAL title or null; `opening` is the
 * person's own first message, excerpted (at most 120 characters), the only "suggested title" - never an AI name.
 */
export interface ConversationSessionCatalogEntry extends ConversationSession {
  client_request_id: string | null;
  title: string | null;
  title_at: string | null;
  opening: string | null;
  last_turn_at: string | null;
  turn_count: number;
  /** R3 WP3 (0327): the instant the list is ordered by; with `id`, where the next page begins. */
  listed_at: string;
}

/** The appended manual title of one owned Session (migration 0197, `set_conversation_session_title_v1`). */
export interface ConversationSessionTitle {
  session_id: string;
  title: string;
  created_at: string;
}

/** COSMOS E-2 Slice A (D-3 / D-4): one appended alias of an owned Thread (migration 0198). */
export interface ConversationThreadAlias {
  thread_id: string;
  alias: string;
  created_at: string;
}

/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 E-C (D-CTKL-03, migration 0213): what ANDEEL knows about ONE owned topic, as the database
 * answers it in one read - the topic's present name and origin, the conversations it ran through, its established
 * relations, and its Readings with their appearances, lineage, evidence, contests, confidence and open gaps. The
 * database's own shape; the API neither adds to nor reorders it.
 */
export interface ConversationReadingWord { session_id: string; session_position: number; said: string; said_at: string; this_conversation: boolean }
export interface ConversationOpenMatter { memory_id: string; content: string; open_since: string; thread_ids: string[] }
// ISR-01 B-2 / DEC-14 (migration 0256): origin is null for a topic kept after its founding conversation was deleted.
export interface ConversationThreadKnowledgeThread { id: string; name: { text: string; source: 'ALIAS' | 'DISPLAY' }; origin: { sessionId: string; sp: number } | null }
export interface ConversationThreadKnowledgeSession { sessionId: string; firstSp: number; lastSp: number; firstAt: string; startedAt: string }
export interface ConversationThreadKnowledgeRelation { a: string; b: string; kind: string }
export interface ConversationThreadKnowledgeReading {
  id: string; type: string; domain: string; origin: string; scope: string; status: string; version: number;
  firstFormed: string; lastRevised: string; evidenceChange: string | null;
  statement: string; assumptions: string[]; disconfirmingConditions: string[];
  appearances: Array<{ sessionId: string; boundSp: number; at: string }>;
  lineage: Array<{ kind: string; fromStatus: string | null; toStatus: string | null; fromVersion: number | null; toVersion: number | null; sessionId: string | null; sp: number | null; at: string }>;
  evidence: Array<{ id: string; role: string; standing: string }>;
  contests: Array<{ contestedVersion: number; lifecycle: string; at: string; resolvedAt: string | null; resolutionReason: string | null }>;
  confidence: { targetVersion: number; missingInformationCodes: string[]; alternativeHypothesisIds: string[]; assumptions: string[] } | null;
  openGaps: Array<{ id: string; informationNeeded: string; whyItMatters: string }>;
  competingReadingIds: string[];
  /** CTKL-01 Step B (D-CTKL-10): the Readings this Reading was formed as bearing on (set once, with the Reading); null when none. */
  relatedReadingIds: string[] | null;
}
export interface ConversationThreadKnowledge {
  as_of: string;
  thread: ConversationThreadKnowledgeThread;
  sessions: ConversationThreadKnowledgeSession[];
  relations: ConversationThreadKnowledgeRelation[];
  reading_count: number;
  readings: ConversationThreadKnowledgeReading[];
  /**
   * D-CTKL-14 (migration 0219): the opaque cursor of the next page - pass it back as `after` - or null on the last page.
   * The Readings come in formation order (first bound to this topic first), so a walk by this cursor is complete while
   * knowledge changes: nothing already read shifts, and what forms during the walk is read at its end.
   */
  next_after: string | null;
}

export interface ConversationTurn {
  id: string;
  session_id: string;
  role: 'USER' | 'ASSISTANT';
  status: TurnStatus;
  content: string;
  processing_path: 'FAST' | 'DEEP' | null;
  routing_reason: string | null;
  source_turn_id: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface OrchestratedTurnResult {
  userTurn: ConversationTurn;
  assistantTurn?: ConversationTurn;
  /**
   * T-03A2: the ADDITIVE temporal delivery of a completed exchange - the
   * authoritative Live Head plus the committed-CU advancement events created or
   * replayed for it. Absent while the exchange is not a completed USER +
   * ASSISTANT pair; `userTurn` and `assistantTurn` are never removed or
   * reinterpreted. Since T-03D the production path delivers the additive
   * `ConversationLiveDelivery` subtype here (current Live Focus + the LF
   * transitions of the exchange); the frozen LH fields are unchanged.
   */
  temporal?: ConversationTemporalDelivery;
  /**
   * RECOVERY-01 Task 9: what the reply prepared - at most one action for the person to open or dismiss, and the outcomes
   * of the standing preferences it saved - when it prepared anything and it was recorded. Additive; absent otherwise.
   */
  replyIntents?: ReplyIntentsView;
  /**
   * CTKL-01 T6-B5 (PO Q5): the state of the exchange's semantic establishment, stated on every completed USER + ASSISTANT
   * pair. COMPLETED: established now (or replayed from storage) and `temporal` carries it. PENDING: the database's analysis
   * order durably owns the exchange (the normal hand-off where the analysis worker runs - RECOVERY-01 Task 11: a turn no
   * longer waits for its own analysis - or a deferral behind open items, or a failed establishment durably queued); the reply is
   * final, nothing needs to be sent again, and `temporal` is absent until the worker establishes it. A failure that was NOT
   * durably queued is never PENDING: it is a retryable 503. Absent while the exchange is not a completed pair.
   * ABANDONED (R3, review B5): the order holds the exchange but abandoned its analysis for integrity (0191 B3, confirmed
   * twice): the reply is final, nothing needs to be sent again, and no analysis of it will follow.
   */
  semanticEstablishment?: SemanticEstablishmentState;
}

export type SemanticEstablishmentState = 'COMPLETED' | 'PENDING' | 'ABANDONED';

export interface ConversationExchange {
  userTurn: ConversationTurn;
  assistantTurn: ConversationTurn;
}

/**
 * W1A-01 (E2E-B-04) — the authoritative conversation-so-far of one owned Session, as the mobile
 * Conversation surface reads it. It is raw Conversation history, never the Analysis projection.
 *
 * One exchange per COMMITTED user turn, oldest to newest. A user turn whose ANDEEL reply failed is
 * kept with `replyState: 'FAILED'` — the committed words are never silently dropped — and a turn
 * still awaiting its reply is `PENDING`. A CANCELLED turn is not part of the conversation-so-far.
 */
export type ConversationReplyState = 'COMPLETED' | 'FAILED' | 'PENDING';

export interface ConversationHistoryExchange {
  userTurn: {
    id: string;
    content: string;
    /** The caller's own submission identity, so an ambiguous send can be reconciled by reading. */
    idempotencyKey: string | null;
    createdAt: string;
  };
  replyState: ConversationReplyState;
  assistantTurn: { id: string; content: string; createdAt: string } | null;
  /** S8B-03: present only for a turn that came from a Voice Note; never a storage key or a confidence band. */
  voiceNote?: { recordingId: string; available: boolean; availableUntil: string | null; durationMs: number | null };
  /**
   * RECOVERY-01 Task 11 (0234): present only for a Voice Note turn ANDEEL answered in its voice: the reply audio's id (its
   * play route is the live reply's), its length, and whether it can be played now (kept with its note). Never a key.
   */
  voiceReply?: { replyId: string; durationMs: number | null; playable: boolean };
  /**
   * S8B-05 CP2 (CA-05-02): present only for a live call reply. The reply's content is what was heard: INTERRUPTED,
   * WITHHELD_TAIL and FAILED replies are not complete answers (an empty one is never shown as a bubble, S8B-06).
   */
  deliveryState?: 'COMPLETE' | 'INTERRUPTED' | 'WITHHELD_TAIL' | 'FAILED';
  /** RECOVERY-01 Task 9: what a shown reply prepared (never for an unshown or not completely delivered call reply). */
  replyIntents?: ReplyIntentsView;
}

/**
 * S8B-06 CP3 R3 (0193): a finished call of the Session, from the server's durable call record: a call that ended after it
 * became ACTIVE. Its instants and its end reason are the server's; a call that never became ACTIVE is never one.
 */
export interface ConversationHistoryFinishedCall {
  callId: string;
  startedAt: string;
  endedAt: string;
  endReason: 'USER_ENDED' | 'PEER_LOST_AFTER_GRACE' | 'SYSTEM_INTERRUPTED' | 'FAILED' | 'SERVER_ENDED';
  /** D6 (Copy Gate, 2026-11-04): the call ended at the policy's maximum length (0193 decides it, never the reason alone). */
  atMaxLength: boolean;
  /**
   * S8B-07 CP1-B (0196 G, contract §0.4): whether the call's recording can be listened to: PREPARING while it is still
   * being sealed, AVAILABLE while it is readable, UNAVAILABLE otherwise. No recording id is on the wire: listening is
   * addressed by `callId`.
   */
  recordingStatus: 'PREPARING' | 'AVAILABLE' | 'UNAVAILABLE';
  /** When the recording stops being readable (its own expiry); only while AVAILABLE. */
  availableUntil: string | null;
  /** The cause, only when the database PROVES it (EXPIRED, or the owner's own deletion); otherwise null. Never inferred. */
  unavailableReason: 'EXPIRED' | 'DELETED' | null;
}

export interface ConversationHistoryPage {
  exchanges: ConversationHistoryExchange[];
  /** True when older committed user turns exist before the first exchange of this page. */
  hasOlder: boolean;
  /**
   * S8B-06 CP3 R3 (0193): present only when the page's window holds a finished call, oldest to newest by its end. The
   * window is the page's own: from this page's oldest user turn (open when there is no older page) up to the cursor (open
   * for the newest page), so every finished call is on exactly one page, a call that left no turn included.
   */
  calls?: ConversationHistoryFinishedCall[];
  /** ISR-01 Stage 6B (0309): messages ANDEEL began, oldest first; present only when the page's window (the calls' own) holds one. */
  openings?: { turnId: string; content: string; createdAt: string }[];
}

/** ISR-01 Stage 6B (0309): a completed message ANDEEL began with; it answers no turn and carries its intention's key. */
export const isOpening = (turn: ConversationTurn): boolean => turn.source_turn_id === null && (turn.idempotency_key ?? '').startsWith('initiative:');
