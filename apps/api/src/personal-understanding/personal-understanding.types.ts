// S8A-03 CP2 — Personal Understanding capture: the provider port and the verified command (migration 0171).
//
// The provider PROPOSES; it never decides. A fact proposal names a verbatim span of the user's current message and how
// the model read it (whose fact, stated or not, affirmed or negated, when). The server's deterministic verifier
// (`personal-understanding-capture.verifier.ts`) accepts a proposal only when the words themselves agree, and the
// database command then applies every 0152 rule of the background writer. Semantic keys only make a Memory findable;
// they are never shown as a fact and never decide anything.
import type { MemoryType } from '../memory/memory.types';

export const PERSONAL_UNDERSTANDING_CAPTURE_PROVIDER = Symbol('PERSONAL_UNDERSTANDING_CAPTURE_PROVIDER');
/** S8A-03 Living Personal Memory: 2 adds the current items and the REAFFIRMED / ENDED context answer. */
export const PERSONAL_UNDERSTANDING_CAPTURE_SCHEMA_VERSION = 2 as const;

/** The slots the same-slot UNSETTLED rule reads (Founder CP2 condition 3, CP2 R1). Optional: most Memories have none. */
export const UNDERSTANDING_SLOTS = ['RESIDENCE', 'OCCUPATION', 'EMPLOYER', 'STUDY', 'MARITAL_STATUS', 'SMOKING'] as const;
export type UnderstandingSlot = typeof UNDERSTANDING_SLOTS[number];
export const UNDERSTANDING_TEMPORALS = ['CURRENT', 'PAST', 'PLANNED', 'TEMPORARY'] as const;
export type UnderstandingTemporal = typeof UNDERSTANDING_TEMPORALS[number];
/** The Memory types a natural capture may keep (never an Interaction Preference, never a Derived Insight). */
export const UNDERSTANDING_FACT_TYPES = ['PERSONAL_FACT', 'STABLE_PREFERENCE', 'GOAL', 'DECISION_COMMITMENT', 'RELATIONSHIP_CONTEXT', 'TEMPORARY_STATE'] as const;
export type UnderstandingFactType = typeof UNDERSTANDING_FACT_TYPES[number] & MemoryType;
export const UNDERSTANDING_SUBJECTS = ['SELF', 'OTHER', 'UNCLEAR'] as const;
export const UNDERSTANDING_POLARITIES = ['AFFIRMED', 'NEGATED'] as const;
export const UNDERSTANDING_MODALITIES = ['STATED', 'QUESTION', 'HYPOTHETICAL', 'QUOTED', 'WISH'] as const;
/** S8A-03 Living Personal Memory: what the current message says about one supplied current item. */
export const UNDERSTANDING_CONTEXT_STATUSES = ['REAFFIRMED', 'ENDED'] as const;
export type UnderstandingContextStatus = typeof UNDERSTANDING_CONTEXT_STATUSES[number];

/** At most three new Memories per turn (0171), four backfilled Memories, sixteen keys per proposal. */
export const MAX_UNDERSTANDING_FACTS = 3;
export const MAX_UNDERSTANDING_BACKFILL = 4;
export const MAX_UNDERSTANDING_KEYS = 16;
export const MAX_UNDERSTANDING_KEY_LENGTH = 48;
/** The longest message sent for capture; a longer one is not captured (backfill still runs). */
/**
 * The longest message the capture reads: the product's own bound on one message (the composer's 20,000 characters, and
 * the 20,000 a voice transcript may hold). A message is never left unread, and never cut, for its length (PO "Final
 * Cognitive Freedom & Knowledge Integrity Completion", 2026-12-22, constraint 5): the request grows with the message it
 * reads and with nothing else - its output bound is unchanged.
 */
export const MAX_UNDERSTANDING_MESSAGE_CHARS = 20_000;
export const MAX_UNDERSTANDING_SPAN_CHARS = 280;
/** S8A-03 Living Personal Memory: at most ten current items are sent, and at most ten restated / ended per turn (0172). */
export const MAX_UNDERSTANDING_CURRENT_ITEMS = 10;

export interface UnderstandingFactProposal {
  readonly span: string;
  readonly subject: typeof UNDERSTANDING_SUBJECTS[number];
  readonly polarity: typeof UNDERSTANDING_POLARITIES[number];
  readonly modality: typeof UNDERSTANDING_MODALITIES[number];
  readonly temporal: UnderstandingTemporal;
  readonly type: UnderstandingFactType;
  readonly slot: UnderstandingSlot | null;
  readonly keys: readonly string[];
}

export interface UnderstandingMemoryProposal {
  readonly handle: string;
  readonly slot: UnderstandingSlot | null;
  readonly temporal: UnderstandingTemporal;
  readonly keys: readonly string[];
}

/** S8A-03 Living Personal Memory: the model's reading of one supplied current item in the current message. */
export interface UnderstandingContextProposal {
  readonly handle: string;
  readonly status: UnderstandingContextStatus;
  readonly span: string;
}

/**
 * What the provider sees: the current message (or null when only backfill runs), opaque Memory handles for backfill,
 * and (with a message only) the user's current items under opaque handles c1-c10.
 */
export interface PersonalUnderstandingCaptureRequest {
  readonly schemaVersion: typeof PERSONAL_UNDERSTANDING_CAPTURE_SCHEMA_VERSION;
  readonly currentUserText: string | null;
  readonly memories: ReadonlyArray<{ readonly handle: string; readonly type: MemoryType; readonly content: string }>;
  readonly current: ReadonlyArray<{ readonly handle: string; readonly type: MemoryType; readonly content: string }>;
}

/** The parsed provider answer. Structure only: nothing in it is verified yet. */
export interface PersonalUnderstandingCaptureOutput {
  readonly facts: readonly UnderstandingFactProposal[];
  readonly memories: readonly UnderstandingMemoryProposal[];
  readonly context: readonly UnderstandingContextProposal[];
}

export type PersonalUnderstandingCaptureErrorCode = 'TIMEOUT' | 'UNAVAILABLE' | 'PROVIDER_ERROR' | 'INVALID_STRUCTURED_OUTPUT'
  // ISR-01 G2 Closure (decisions §3): refused BEFORE any request - the consent in force does not name the provider.
  | 'PROVIDER_NOT_COVERED';
export class PersonalUnderstandingCaptureProviderError extends Error {
  constructor(readonly code: PersonalUnderstandingCaptureErrorCode) {
    super(code);
    this.name = 'PersonalUnderstandingCaptureProviderError';
  }
}

export interface PersonalUnderstandingCaptureProvider {
  capture(request: PersonalUnderstandingCaptureRequest): Promise<PersonalUnderstandingCaptureOutput>;
}

/** One verified new Memory: the user's own words, a canonical type, and its index. */
export interface VerifiedUnderstandingItem {
  readonly memoryId: string;
  readonly type: UnderstandingFactType;
  readonly content: string;
  readonly importance: number;
  readonly expiresAt: string | null;
  readonly slot: UnderstandingSlot | null;
  readonly temporal: UnderstandingTemporal;
  /** SELF: the user's own fact. OTHER: a statement of who one of the user's family is (0172), never the user's fact. */
  readonly subject: 'SELF' | 'OTHER';
  readonly terms: readonly string[];
}

/** One verified backfill index row for an existing Memory. */
export interface VerifiedUnderstandingIndex {
  readonly memoryId: string;
  readonly slot: UnderstandingSlot | null;
  readonly temporal: UnderstandingTemporal;
  readonly terms: readonly string[];
}

/** The input of the ONE atomic database command (0172 complete_post_response_personal_capture_v2). */
export interface PersonalUnderstandingCaptureCommand {
  readonly items: readonly VerifiedUnderstandingItem[];
  readonly index: readonly VerifiedUnderstandingIndex[];
  /** S8A-03 Living Personal Memory: existing SELF Memories the user verifiably restated / explicitly ended (0172). */
  readonly reaffirmed: readonly string[];
  readonly ended: readonly string[];
}

/** Why a fact proposal was not kept. Content-free: safe for counters and tests, never carries the words. */
export type UnderstandingRejection =
  | 'MALFORMED' | 'NOT_SELF' | 'NOT_A_STATEMENT' | 'NOT_VERBATIM' | 'TOO_SHORT_OR_LONG' | 'SENSITIVE_DATA'
  | 'QUESTION' | 'HYPOTHETICAL' | 'QUOTED_OR_REPORTED' | 'SPECULATIVE' | 'NEGATION_MISMATCH' | 'THIRD_PARTY'
  | 'NO_FIRST_PERSON' | 'TEMPORAL_MISMATCH' | 'TRANSIENT_EMOTION' | 'DUPLICATE' | 'REVERSAL_NEEDS_CORRECTION'
  | 'NOT_ABOUT_ITEM' | 'NOT_AN_ENDING';

// ---------------------------------------------------------------------------------------------------------------------
// S8A-03 Open Understanding (Product Owner decision 2026-10-24, CP2 amendment §10): capture schema v3. DeepSeek
// understands; ANDEEL verifies grounding, ownership and structure, then organizes, saves, corrects and forgets. No
// closed vocabulary list decides what the user meant. Migration 0173 holds the database half.
// ---------------------------------------------------------------------------------------------------------------------
export const PERSONAL_UNDERSTANDING_CAPTURE_SCHEMA_VERSION_V3 = 3 as const;
// ISR-01 Stage 5 (CA-S5-10, 0291). Nothing here limits what the model may understand: no number of facts, no length of a
// statement, no required end of a passing state. Two kinds of number remain.
//
// PAYLOAD SANITY - the bounds of a well-formed answer, far above what a message can carry; the output-token budget
// (personal-understanding-capture-provider.config.ts) is always reached first. They refuse a broken payload, nothing else.
export const MAX_CAPTURE_ENTRIES = 256;
export const MAX_CAPTURE_STATEMENT_CHARS = 20_000;
export const MAX_CAPTURE_KEYS = 256;
export const MAX_CAPTURE_LIVING_UPDATES = 1_024;
export const MAX_CAPTURE_STATED_DAYS = 36_500;
//
// WORKLOAD BUDGETS - how much of what is already known, and of the conversation, one request carries (estimated tokens;
// whole items, whole turns).
export const CAPTURE_KNOWN_TOKEN_BUDGET = 6_000;
export const CAPTURE_RECENT_TURNS_TOKEN_BUDGET = 3_000;
/** The page of turns the budget above is filled from. */
export const CAPTURE_RECENT_TURNS_PAGE = 40;
/** The estimate 0291's estimated_item_tokens_v1 makes: a workload estimate, never a limit on a text. */
export function estimatedItemTokens(text: string): number { return Math.floor(Buffer.byteLength(text, 'utf8') / 3) + 40; }

/** A capture forgets at most three Memories (0173): a destructive act stays as it was. */
export const MAX_UNDERSTANDING_FORGETS = 3;
export const MAX_PERSON_LABEL_CHARS = 40;

export const UNDERSTANDING_OWNERS = ['SELF', 'OTHER', 'UNCLEAR'] as const;
/** Where the model found whose fact it is. INFERRED is a guess and is never stored. */
export const UNDERSTANDING_OWNER_BASES = ['IN_SPAN', 'IN_MESSAGE', 'CONVERSATION', 'KNOWN_MEMORY', 'INFERRED'] as const;
export const UNDERSTANDING_MODALITIES_V3 = ['STATED', 'QUESTION', 'HYPOTHETICAL', 'QUOTED', 'WISH', 'JOKE_OR_EXAGGERATION'] as const;
export const UNDERSTANDING_IMPORTANCES = ['CORE', 'USEFUL', 'MINOR'] as const;
/**
 * How the model's own judgement of importance is stored in memories.importance (0291). The encoding is fixed; no category,
 * type or slot takes part in it. A Memory written before 0291 carries the former value by type.
 */
export const UNDERSTANDING_IMPORTANCE_VALUE: Readonly<Record<(typeof UNDERSTANDING_IMPORTANCES)[number], number>> = Object.freeze({ CORE: 0.9, USEFUL: 0.6, MINOR: 0.3 });
export const UNDERSTANDING_CONTEXT_STATUSES_V3 = ['REAFFIRMED', 'ENDED', 'PAUSED', 'ENDING_PLANNED'] as const;
export const UNDERSTANDING_COMMAND_KINDS = ['FORGET', 'CORRECT'] as const;

export interface UnderstandingFactProposalV3 {
  /** The knowledge as the person meant it: what the Memory holds. Luna's wording; its faithfulness is Luna's. */
  readonly statement: string;
  /** The evidence in the current message: the person's own words, verbatim. Never the Memory's content. */
  readonly span: string;
  /** What else the statement rests on: handles of earlier turns (t1…) and of known items (k1…). */
  readonly from: readonly string[];
  readonly owner: typeof UNDERSTANDING_OWNERS[number];
  readonly ownerBasis: typeof UNDERSTANDING_OWNER_BASES[number];
  /** KNOWN_MEMORY only: the k-handle of the known Memory that says who the person is. */
  readonly evidence: string | null;
  readonly personName: string | null;
  readonly personRelation: string | null;
  readonly polarity: typeof UNDERSTANDING_POLARITIES[number];
  readonly modality: typeof UNDERSTANDING_MODALITIES_V3[number];
  readonly temporal: UnderstandingTemporal;
  /** Descriptive labels, null when none fits. They decide nothing about importance, placement or retention. */
  readonly type: UnderstandingFactType | null;
  readonly slot: UnderstandingSlot | null;
  readonly importance: typeof UNDERSTANDING_IMPORTANCES[number];
  /** TEMPORARY only, and only when the person said it: how many days from now the state lasts. */
  readonly days: number | null;
  readonly keys: readonly string[];
}

export interface UnderstandingContextProposalV3 {
  readonly handle: string;
  readonly status: typeof UNDERSTANDING_CONTEXT_STATUSES_V3[number];
  readonly span: string;
}

export interface UnderstandingCommandProposal {
  readonly kind: typeof UNDERSTANDING_COMMAND_KINDS[number];
  readonly handle: string;
  /** The user's words that ask for it. */
  readonly span: string;
  /** CORRECT only: the right knowledge, as one fact item. */
  readonly replacement: UnderstandingFactProposalV3 | null;
}

export interface UnderstandingKnownItem {
  readonly handle: string;
  readonly memoryId: string;
  readonly type: MemoryType;
  readonly content: string;
  readonly subject: 'SELF' | 'OTHER' | 'UNATTRIBUTED';
  readonly personName: string | null;
  readonly personRelation: string | null;
  readonly temporal: string | null;
  /** S8B-03 (E5): where the Memory came from, and whether a MACHINE_ASR item was later confirmed in typed text. */
  readonly source?: string;
  readonly confirmedByTyping?: boolean;
  readonly ended: boolean;
  readonly terms: readonly string[];
  /** 0290: the turn the Memory was formed from (Memories formed from one message share it); never sent to the provider. */
  readonly originTurnId?: string | null;
  /** 0290: the known Memories it records as a source (identifiers); sent as handles of this request only. */
  readonly restsOn?: readonly string[];
  /** 0290: something it rests on was corrected or ended since, and the model has not had it before it yet. */
  readonly review?: boolean;
}

export interface UnderstandingRecentTurn {
  readonly role: 'USER' | 'QANDEEL';
  readonly content: string;
  /** The turn's id, when the reader knows it: what a fact that cites this turn refers to. Never sent to the provider. */
  readonly turnId?: string;
}

/** The handle of the n-th recent turn (oldest first): t1, t2, … */
export function recentTurnHandle(index: number): string { return `t${index + 1}`; }

export interface PersonalUnderstandingCaptureRequestV3 {
  readonly schemaVersion: typeof PERSONAL_UNDERSTANDING_CAPTURE_SCHEMA_VERSION_V3;
  readonly currentUserText: string | null;
  readonly recentTurns: readonly UnderstandingRecentTurn[];
  readonly memories: ReadonlyArray<{ readonly handle: string; readonly type: MemoryType; readonly content: string }>;
  readonly known: ReadonlyArray<{ readonly handle: string; readonly type: MemoryType; readonly content: string; readonly about: string;
    readonly temporal: string | null; readonly ended: boolean; readonly source?: string; readonly confirmedByTyping?: boolean;
    /** How the known items hang together: the same number = formed from one message / the handles it was built on / to review. */
    readonly formed?: number; readonly restsOn?: readonly string[]; readonly review?: true }>;
  /** The turn EXECUTED a memory or preference command (its own durable record, never the message's wording). */
  readonly commandHandled?: true;
  /** S8B-03 (E6, M-02): a qualifying Voice Note's band; absent for a typed message (M-03) and for a backfill-only call. */
  readonly voiceBand?: 'HIGH' | 'MEDIUM';
}

export interface PersonalUnderstandingCaptureOutputV3 {
  readonly facts: readonly UnderstandingFactProposalV3[];
  readonly memories: readonly UnderstandingMemoryProposal[];
  readonly context: readonly UnderstandingContextProposalV3[];
  readonly commands: readonly UnderstandingCommandProposal[];
  /** S8B-03 (E9, M-03): known handles a typed message explicitly confirms; absent or empty otherwise. */
  readonly confirmedKnown?: readonly string[];
}

export interface PersonalUnderstandingCaptureProviderV3 {
  captureV3(request: PersonalUnderstandingCaptureRequestV3): Promise<PersonalUnderstandingCaptureOutputV3>;
}

/**
 * What a kept statement rests on beside its own source turn (the execution's): the earlier turns of the same
 * conversation and the known Memories it cited, each proved to be in this capture's request. Identifiers only.
 */
export interface UnderstandingEvidenceSources {
  readonly turnIds: readonly string[];
  readonly memoryIds: readonly string[];
}

export interface VerifiedUnderstandingItemV3 extends VerifiedUnderstandingItem {
  readonly personName: string | null;
  readonly personRelation: string | null;
  readonly sources?: UnderstandingEvidenceSources;
}

export interface VerifiedUnderstandingCorrection {
  readonly targetMemoryId: string;
  readonly memoryId: string;
  readonly type: UnderstandingFactType;
  readonly content: string;
  readonly importance: number;
  readonly slot: UnderstandingSlot | null;
  readonly temporal: UnderstandingTemporal;
  readonly terms: readonly string[];
  /**
   * CTKL-01 Task 6 D-2 (candidate, migration 0228 capture v6): the person label the corrected fact itself names, as the
   * model gave it. Null / absent when the replacement names nobody: the database then keeps the old label, minus a name
   * the correction replaced. Never set on the user's own fact.
   */
  readonly personName?: string | null;
  readonly personRelation?: string | null;
  /**
   * ISR-01 Stage 4 (0290, many-to-one): the further known Memories this ONE replacement replaces - other records of the
   * same mistake. Each is also sent as an ending (the capture command's own validation of it); the database then retires
   * it as CORRECTED under this replacement, so it is neither true now nor valid history.
   */
  readonly alsoTargetMemoryIds?: readonly string[];
  /** What the replacement rests on beside its source turn and the Memory it corrects (0290). */
  readonly sources?: UnderstandingEvidenceSources;
}

/**
 * ISR-01 Stage 4 (0290): the provenance the ONE atomic capture command writes with its Memories - for each new Memory
 * (an item or a correction's replacement) the earlier turns and known Memories it rests on, and for each replacement the
 * further Memories it replaces. Identifiers only; the database proves each one is the person's.
 */
export interface UnderstandingCaptureLineage {
  readonly sources: ReadonlyArray<{ readonly memoryId: string; readonly turnIds: readonly string[]; readonly memoryIds: readonly string[] }>;
  readonly supersedes: ReadonlyArray<{ readonly memoryId: string; readonly targetIds: readonly string[] }>;
  /** The known Memories the request showed as "to review": what the model left as it is has been looked at. */
  readonly reviewed?: readonly string[];
}

/** The lineage of a verified command: only of what the command still holds (a withheld item carries none). */
export function captureLineage(command: Pick<PersonalUnderstandingCaptureCommandV3, 'items' | 'corrections' | 'reviewed'>): UnderstandingCaptureLineage {
  const cited = (entry: { readonly memoryId: string; readonly sources?: UnderstandingEvidenceSources }) =>
    entry.sources && entry.sources.turnIds.length + entry.sources.memoryIds.length > 0
      ? [{ memoryId: entry.memoryId, turnIds: [...entry.sources.turnIds], memoryIds: [...entry.sources.memoryIds] }] : [];
  return {
    sources: [...command.items.flatMap(cited), ...command.corrections.flatMap(cited)],
    supersedes: command.corrections.filter((c) => (c.alsoTargetMemoryIds?.length ?? 0) > 0)
      .map((c) => ({ memoryId: c.memoryId, targetIds: [...(c.alsoTargetMemoryIds ?? [])] })),
    ...((command.reviewed?.length ?? 0) > 0 ? { reviewed: [...(command.reviewed ?? [])] } : {}),
  };
}

/** Content-free reasons the v3 verifier refused a proposal (safe for counters and tests, never carries the words). */
export type UnderstandingRejectionV3 =
  | 'MALFORMED' | 'NOT_A_STATEMENT' | 'NOT_VERBATIM' | 'TOO_SHORT_OR_LONG' | 'SENSITIVE_DATA' | 'UNCERTAIN_OWNER'
  | 'OWNER_INFERRED' | 'SOURCE_FORGOTTEN' | 'COMMAND_HANDLED' | 'DUPLICATE' | 'EVIDENCE_UNKNOWN'
  | 'OVER_BOUND' | 'UNKNOWN_HANDLE' | 'HANDLE_REUSED' | 'NO_CHANGE' | 'REPLACEMENT_REJECTED';

export interface PersonalUnderstandingCaptureCommandV3 extends PersonalUnderstandingCaptureCommand {
  readonly items: readonly VerifiedUnderstandingItemV3[];
  readonly forget: readonly string[];
  readonly corrections: readonly VerifiedUnderstandingCorrection[];
  /** S8B-03 (E9): earlier MACHINE_ASR Memories this typed message explicitly confirmed. */
  readonly confirmed?: readonly string[];
  /** 0290: the known Memories this request showed the model as "to review" (identifiers). */
  readonly reviewed?: readonly string[];
  /** Content-free verdict per proposal, for counters and tests only: never written, never logged. */
  readonly audit: ReadonlyArray<{ readonly part: 'fact' | 'context' | 'command'; readonly index: number; readonly verdict: string }>;
}
