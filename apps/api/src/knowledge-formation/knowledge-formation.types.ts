// ISR-01 ARC 2 (Deep Personal Understanding): Personal Knowledge Formation and Evolution.
//
// Stage 5 (CA-S5-10, R-9): a person turn has ONE background reading, the Open Understanding capture. What needs more than
// one message - keeping the person's Readings alive, forming a new one, opening and closing what awaits an outcome, context
// keys and the Personal Picture - is the DEEPER PASS (knowledge-formation-episode.ts): at a pause, or while a conversation
// goes on once enough new knowledge has gathered. It needs no topic.
//
// Intelligence decides: whether a Reading is supported, contradicted or no longer holds, whether a new understanding has
// formed and how many, what is pending. Engineering protects: structure, identity (handles resolve to the person's own
// verified ids), evidence eligibility, the canonical lifecycle edges, sensitive inference and consent.
import type { HypothesisDomain, HypothesisStatus, HypothesisType } from '../hypothesis/hypothesis.types';

/**
 * PAYLOAD SANITY: the bounds of a well-formed answer (0291 refuses a larger one), far above what a stretch gives; the
 * output-token budget is reached first. They say nothing about how much may be understood.
 */
/** The canonical store's own row bounds of a Reading (0021): its statement, and its evidence in each role. */
export const MAX_FORMATION_READING_CHARS = 2_000;
export const MAX_FORMATION_READING_EVIDENCE = 32;

/** What a Reading is stored as: the store requires both labels, nothing reads them as meaning, and the model is not asked. */
export const FORMATION_READING_TYPE: HypothesisType = 'INTERPRETIVE';
export const FORMATION_READING_DOMAIN: HypothesisDomain = 'GENERAL';

/** How the model says a known Reading stands after this stretch. UNCHANGED moves nothing. */
export const FORMATION_STANDINGS = ['UNCHANGED', 'STRONGER', 'MIXED', 'LESS_SURE', 'WEAK', 'NO_LONGER_HOLDS'] as const;
export type FormationStanding = (typeof FORMATION_STANDINGS)[number];
export const FORMATION_PENDING_STATES = ['OPEN', 'RESOLVED', 'DROPPED'] as const;
export type FormationPendingState = (typeof FORMATION_PENDING_STATES)[number];

/** A Reading the person currently has, as sent to the model (handles r1, r2, …). The id and version never leave the server. */
export interface FormationKnownReading {
  readonly handle: string;
  readonly readingId: string;
  readonly version: number;
  readonly status: HypothesisStatus;
  readonly statement: string;
  /** `memory:<uuid>` already attached, either role: evidence is attached once. */
  readonly attachedEvidenceIds: readonly string[];
}

/** What the model proposes, by handle only. */
export interface FormationReadingProposal {
  readonly statement: string;
  /** 0314: the handles of the known understandings it grew from. */
  readonly grewFrom?: readonly string[];
  /** R3 WP4-B (0330): the handles of the known understandings whose whole meaning now lives in it. */
  readonly absorbs?: readonly string[];
  readonly supports: readonly string[];
  readonly contradicts: readonly string[];
}
export interface FormationMoveProposal {
  readonly handle: string;
  readonly supports: readonly string[];
  readonly contradicts: readonly string[];
  readonly standing: FormationStanding;
}
export interface FormationPendingProposal {
  readonly ref: string;
  readonly state: FormationPendingState;
}
export interface KnowledgeFormationExtras {
  readonly readings: readonly FormationReadingProposal[];
  readonly readingMoves: readonly FormationMoveProposal[];
  readonly pending: readonly FormationPendingProposal[];
}

/** The verified formation part of the command: ids only (the p_formation shape, key for key). */
export interface VerifiedFormation {
  readonly readings: ReadonlyArray<{ readonly id: string; readonly statement: string; readonly type: HypothesisType; readonly domain: HypothesisDomain;
    readonly supporting: readonly string[]; readonly contradicting: readonly string[];
    /** 0314: the earlier understandings it grew from. Recorded; nothing about them changes. */
    readonly grewFrom?: readonly string[];
    /** R3 WP4-B (0330): those that now live whole in it. They leave what is current, and were not wrong. */
    readonly absorbs?: readonly string[] }>;
  readonly moves: ReadonlyArray<{ readonly readingId: string; readonly expectedVersion: number; readonly supporting: readonly string[];
    readonly contradicting: readonly string[]; readonly standing: HypothesisStatus | null }>;
  readonly pendingOpen: readonly string[];
  readonly pendingResolved: readonly string[];
  readonly pendingDropped: readonly string[];
}
