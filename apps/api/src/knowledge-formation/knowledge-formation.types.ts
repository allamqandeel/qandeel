// ISR-01 ARC 2 / Stage 4 (Deep Personal Understanding), Step 2: Personal Knowledge Formation and Evolution.
//
// Formation is ONE model call per person turn, in the existing durable UNDERSTANDING_CAPTURE_PROVIDER effect, for a person
// whose READING_FORMATION is ACTIVE. It is the Open Understanding capture (its request, its semantic verifier, its atomic
// command and every rule of theirs, unchanged) extended so the same reading also keeps the person's Readings alive and
// marks what is awaiting an outcome. It needs no topic: nothing here reads topic discovery, establishment or attribution.
//
// Intelligence decides: which facts matter, whether a Reading is supported, contradicted or no longer holds, whether a new
// understanding has formed, what is pending. Engineering protects: structure, bounds, identity (handles resolve to the
// person's own verified ids), evidence eligibility, the canonical lifecycle edges, sensitive inference and consent.
import type { HypothesisDomain, HypothesisStatus, HypothesisType } from '../hypothesis/hypothesis.types';
import type {
  PersonalUnderstandingCaptureCommandV3,
  PersonalUnderstandingCaptureOutputV3,
  PersonalUnderstandingCaptureRequestV3,
} from '../personal-understanding/personal-understanding.types';

export const KNOWLEDGE_FORMATION_PROMPT_VERSION = 'isr-01-knowledge-formation-v1' as const;
export const KNOWLEDGE_FORMATION_PROVIDER = Symbol('KNOWLEDGE_FORMATION_PROVIDER');

/** Bounds. The database command (0288) refuses anything larger. */
export const MAX_FORMATION_KNOWN_READINGS = 12;
export const MAX_FORMATION_NEW_READINGS = 2;
export const MAX_FORMATION_MOVES = 4;
export const MAX_FORMATION_PENDING = 6;
export const MAX_FORMATION_READING_CHARS = 600;
export const MAX_FORMATION_READING_EVIDENCE = 6;
export const MAX_FORMATION_MOVE_EVIDENCE = 4;

/** How the model says a known Reading stands after this message. UNCHANGED moves nothing. */
export const FORMATION_STANDINGS = ['UNCHANGED', 'STRONGER', 'MIXED', 'WEAKER', 'NO_LONGER_HOLDS'] as const;
export type FormationStanding = (typeof FORMATION_STANDINGS)[number];
export const FORMATION_PENDING_STATES = ['OPEN', 'RESOLVED', 'DROPPED'] as const;
export type FormationPendingState = (typeof FORMATION_PENDING_STATES)[number];

/** A Reading the person currently has, as sent to the model (handle r1-r12). The id and version never leave the server. */
export interface FormationKnownReading {
  readonly handle: string;
  readonly readingId: string;
  readonly version: number;
  readonly status: HypothesisStatus;
  readonly statement: string;
  /** `memory:<uuid>` already attached, either role: evidence is attached once. */
  readonly attachedEvidenceIds: readonly string[];
}

/** What the model answers beyond the capture output. Evidence is cited by handle only: k1-k40 (known) or f1-f6 (this answer's facts). */
export interface FormationReadingProposal {
  readonly statement: string;
  readonly type: HypothesisType;
  readonly domain: HypothesisDomain;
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
export interface KnowledgeFormationOutput {
  readonly capture: PersonalUnderstandingCaptureOutputV3;
  readonly extras: KnowledgeFormationExtras;
}

export interface KnowledgeFormationProvider {
  form(request: PersonalUnderstandingCaptureRequestV3, readings: readonly FormationKnownReading[]): Promise<KnowledgeFormationOutput>;
}

/** The verified formation part of the command: ids only (the 0288 p_formation shape, key for key). */
export interface VerifiedFormation {
  readonly readings: ReadonlyArray<{ readonly id: string; readonly statement: string; readonly type: HypothesisType; readonly domain: HypothesisDomain;
    readonly supporting: readonly string[]; readonly contradicting: readonly string[] }>;
  readonly moves: ReadonlyArray<{ readonly readingId: string; readonly expectedVersion: number; readonly supporting: readonly string[];
    readonly contradicting: readonly string[]; readonly standing: HypothesisStatus | null }>;
  readonly pendingOpen: readonly string[];
  readonly pendingResolved: readonly string[];
  readonly pendingDropped: readonly string[];
}
export const EMPTY_FORMATION: VerifiedFormation = { readings: [], moves: [], pendingOpen: [], pendingResolved: [], pendingDropped: [] };

export interface KnowledgeFormationCommand {
  readonly capture: PersonalUnderstandingCaptureCommandV3;
  readonly formation: VerifiedFormation;
}
