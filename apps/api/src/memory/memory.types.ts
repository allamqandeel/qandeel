export const MEMORY_TYPES = [
  'STABLE_PREFERENCE',
  'PERSONAL_FACT',
  'GOAL',
  'DECISION_COMMITMENT',
  'RELATIONSHIP_CONTEXT',
  'INTERACTION_PREFERENCE',
  'TEMPORARY_STATE',
  'DERIVED_INSIGHT',
] as const;

export const MEMORY_SOURCES = [
  'USER_STATED',
  'USER_CONFIRMED',
  'SYSTEM_DERIVED',
  'IMPORTED',
  'ADMIN_CONTROLLED',
  // S8B-02 CP1 (migration 0183, D-7): a background Memory captured from a voice turn's machine transcript. The database
  // decides it from the turn, never from the caller; it is below the typed-text confidence and is not Evidence.
  'MACHINE_ASR',
] as const;

export const MEMORY_STATUSES = [
  'ACTIVE',
  'SUPERSEDED',
  'EXPIRED',
  'DELETED',
  'DISABLED',
  'PENDING_CONFIRMATION',
] as const;

export type MemoryType = (typeof MEMORY_TYPES)[number];
export type MemorySource = (typeof MEMORY_SOURCES)[number];
export type MemoryStatus = (typeof MEMORY_STATUSES)[number];
export type MemorySubject = 'SELF' | 'OTHER';

export interface MemoryRecord {
  id: string;
  user_id: string;
  scope: 'USER';
  type: MemoryType;
  content: string;
  source: MemorySource;
  confidence: number;
  importance: number;
  status: MemoryStatus;
  version: number;
  created_at: string;
  updated_at: string;
  expires_at: string | null;
  supersedes_memory_id: string | null;
  /**
   * MEM-AR-01C (PD-1, migration 0152): whom the Memory is about, from its append-only attribution. SELF: the user;
   * OTHER: someone else the user told ANDEEL about; null or absent: UNATTRIBUTED - the subject was never established,
   * so it is never personal Evidence.
   */
  subject?: MemorySubject | null;
  /** S8B-03 (E5 / E9, migration 0186): a MACHINE_ASR Memory the user later confirmed in typed text. Absent otherwise. */
  confirmed_by_typing?: boolean;
}

export interface CreateMemoryInput {
  type: MemoryType;
  content: string;
  source: MemorySource;
  confidence: number;
  importance: number;
  status?: MemoryStatus;
  expiresAt?: string;
}

/**
 * The background capture's answer for one turn. WRITE names the Memory this execution recorded (created now, or
 * ALREADY_RECORDED by a replay of the same execution); SKIP says why nothing was written - the evaluator's own reasons,
 * the capture screen's, or the background writer's (MEM-AR-01C: SKIPPED_COMMAND_TURN, EQUIVALENT_EXISTS,
 * SUPERSEDED_BY_LATER_COMMAND).
 */
export type MemoryWriteResult =
  | { decision: 'SKIP'; reason: string; type?: MemoryType }
  | { decision: 'WRITE'; type: MemoryType; memoryId: string; evidenceId: `memory:${string}` };
