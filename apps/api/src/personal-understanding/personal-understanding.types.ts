// S8A-03 CP2 — Personal Understanding capture: the provider port and the verified command (migration 0171).
//
// The model reads what the person communicated; the server (`personal-understanding-semantic.verifier.ts`) checks grounding,
// ownership and structure, never the meaning, and the database command then applies every 0152 rule of the background writer. Semantic keys only make a Memory findable;
// they are never shown as a fact and never decide anything.
import type { MemoryType } from '../memory/memory.types';

/** The slots the same-slot UNSETTLED rule reads (Founder CP2 condition 3, CP2 R1). Optional: most Memories have none. */
export const UNDERSTANDING_SLOTS = ['RESIDENCE', 'OCCUPATION', 'EMPLOYER', 'STUDY', 'MARITAL_STATUS', 'SMOKING'] as const;
export type UnderstandingSlot = typeof UNDERSTANDING_SLOTS[number];
export const UNDERSTANDING_TEMPORALS = ['CURRENT', 'PAST', 'PLANNED', 'TEMPORARY'] as const;
export type UnderstandingTemporal = typeof UNDERSTANDING_TEMPORALS[number];
/** The Memory types a natural capture may keep (never an Interaction Preference, never a Derived Insight). */
export const UNDERSTANDING_FACT_TYPES = ['PERSONAL_FACT', 'STABLE_PREFERENCE', 'GOAL', 'DECISION_COMMITMENT', 'RELATIONSHIP_CONTEXT', 'TEMPORARY_STATE'] as const;
export type UnderstandingFactType = typeof UNDERSTANDING_FACT_TYPES[number] & MemoryType;
export const UNDERSTANDING_POLARITIES = ['AFFIRMED', 'NEGATED'] as const;
export const MAX_UNDERSTANDING_KEY_LENGTH = 48;

export interface UnderstandingMemoryProposal {
  readonly handle: string;
  readonly slot: UnderstandingSlot | null;
  readonly temporal: UnderstandingTemporal;
  readonly keys: readonly string[];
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
// ISR-01 Stage 5 (CA-S5-10, 0291). Nothing here limits what the model may understand: no number of facts, no length of a
// statement, no required end of a passing state. Two kinds of number remain.
//
// PAYLOAD SANITY - the bounds of a well-formed answer, far above what a message can carry; the output-token budget
// (personal-understanding-capture-provider.config.ts) is always reached first. They refuse a broken payload, nothing else.
export const MAX_CAPTURE_ENTRIES = 256;
export const MAX_CAPTURE_STATEMENT_CHARS = 20_000;
export const MAX_CAPTURE_KEYS = 256;
export const MAX_CAPTURE_STATED_DAYS = 36_500;
/** The estimate 0291's estimated_item_tokens_v1 makes: a workload estimate, never a limit on a text. */
export function estimatedItemTokens(text: string): number { return Math.floor(Buffer.byteLength(text, 'utf8') / 3) + 40; }
export const MAX_PERSON_LABEL_CHARS = 40;

export const UNDERSTANDING_OWNERS = ['SELF', 'OTHER', 'UNCLEAR'] as const;
/** Where the model found whose fact it is. INFERRED is a guess and is never stored. */
export const UNDERSTANDING_OWNER_BASES = ['IN_SPAN', 'IN_MESSAGE', 'CONVERSATION', 'KNOWN_MEMORY', 'INFERRED'] as const;
export const UNDERSTANDING_MODALITIES_V3 = ['STATED', 'QUESTION', 'HYPOTHETICAL', 'QUOTED', 'WISH', 'JOKE_OR_EXAGGERATION'] as const;
/**
 * What memories.importance holds for a learned fact: one value for every one of them. Until Stage 6A (WP6A.5, 2026-12-24) the
 * model judged CORE, USEFUL or MINOR here; nothing read it, so it is no longer asked for. Older rows keep the value they have.
 */
export const LEARNED_MEMORY_IMPORTANCE = 0.6;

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
  /** Descriptive labels, null when none fits. They decide nothing about placement or retention. */
  readonly type: UnderstandingFactType | null;
  readonly slot: UnderstandingSlot | null;
  /** TEMPORARY only, and only when the person said it: how many days from now the state lasts. */
  readonly days: number | null;
  readonly keys: readonly string[];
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
  /** 0303: the fact was over and is so again now; otherwise a corrected fact that was over stays over. */
  readonly holdsAgain?: true;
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
  /** 0315: whom the corrected fact is about, only when ANDEEL said that it was filed under the wrong person; otherwise it stays about the same one. */
  readonly subject?: 'SELF' | 'OTHER';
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
  /** The person's consent epoch the reading began with (0291, 1.7). */
  readonly readEpoch?: number;
  /** What the message asked to forget and this command does not carry out (0291, 1.8): the next reply is told. */
  readonly forgetLeft?: readonly string[];
}

/** The lineage of a verified command: only of what the command still holds (a withheld item carries none). */
export function captureLineage(command: Pick<PersonalUnderstandingCaptureCommandV3, 'items' | 'corrections' | 'reviewed' | 'readEpoch' | 'forgetLeft'>): UnderstandingCaptureLineage {
  const cited = (entry: { readonly memoryId: string; readonly sources?: UnderstandingEvidenceSources }) =>
    entry.sources && entry.sources.turnIds.length + entry.sources.memoryIds.length > 0
      ? [{ memoryId: entry.memoryId, turnIds: [...entry.sources.turnIds], memoryIds: [...entry.sources.memoryIds] }] : [];
  return {
    sources: [...command.items.flatMap(cited), ...command.corrections.flatMap(cited)],
    supersedes: command.corrections.filter((c) => (c.alsoTargetMemoryIds?.length ?? 0) > 0)
      .map((c) => ({ memoryId: c.memoryId, targetIds: [...(c.alsoTargetMemoryIds ?? [])] })),
    ...((command.reviewed?.length ?? 0) > 0 ? { reviewed: [...(command.reviewed ?? [])] } : {}),
    ...(command.readEpoch !== undefined ? { readEpoch: command.readEpoch } : {}),
    ...((command.forgetLeft?.length ?? 0) > 0 ? { forgetLeft: [...(command.forgetLeft ?? [])] } : {}),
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
  /** 0291: the consent epoch this reading began with. */
  readonly readEpoch?: number;
  /** 0291 (1.8): the known Memories the message asked to forget that this command does not forget (identifiers). */
  readonly forgetLeft?: readonly string[];
  /** Content-free verdict per proposal, for counters and tests only: never written, never logged. */
  readonly audit: ReadonlyArray<{ readonly part: 'fact' | 'context' | 'command'; readonly index: number; readonly verdict: string }>;
}
