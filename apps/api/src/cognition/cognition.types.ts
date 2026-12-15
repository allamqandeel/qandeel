/**
 * INTEL-SEMANTIC-REVIEW-01 (ARC 1, stage 1, WP1.0 / WP1.5 / WP1.6) — the cognitive-analysis consent, the immediate-exclusion
 * fences and the activation modes, as the API sees them (migration 0235). Content-free by construction: nothing here carries
 * conversation text.
 */
export const COGNITIVE_CONSENT_STATES = ['GATE_NOT_INSTALLED', 'NOT_GRANTED', 'GRANTED_CURRENT', 'VERSION_NOT_CURRENT', 'PAUSED', 'WITHDRAWN'] as const;
export type CognitiveConsentState = (typeof COGNITIVE_CONSENT_STATES)[number];

// ISR-01 ARC 1 Final Corrective Round, DEC-16 (migration 0256): RETRIEVAL is its own responsibility - gated, held and recorded
// like the seven (not an agent, a brain or a model call; the reply's one unified retrieval and the knowledge index act for it).
export const COGNITIVE_RESPONSIBILITIES = ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE',
  'RETRIEVAL'] as const;
export type CognitiveResponsibility = (typeof COGNITIVE_RESPONSIBILITIES)[number];

export const ACTIVATION_MODES = ['LEGACY', 'SHADOW', 'ACTIVE', 'HELD'] as const;
export type ActivationMode = (typeof ACTIVATION_MODES)[number];

export const SUPPRESSION_KINDS = ['MEMORY', 'READING', 'THREAD', 'SESSION', 'UNIT', 'EMERGING_FOCUS', 'KNOWLEDGE_ITEM'] as const;
export type SuppressionKind = (typeof SUPPRESSION_KINDS)[number];

/** The start of an analysing job: whether it may begin, and the epoch its committing transaction must still find. */
export interface CognitionWorkPermit {
  readonly permitted: boolean;
  readonly consentState: CognitiveConsentState | 'UNAVAILABLE';
  readonly epoch: number | null;
}

export const DECISION_OUTCOMES = ['APPLIED', 'SHADOW_ONLY', 'NO_CHANGE', 'REJECTED', 'FAILED_OWED', 'DISCARDED_CONSENT_CHANGED', 'DISCARDED_SUPPRESSED',
  'SKIPPED_NOT_PERMITTED', 'HELD_OWED'] as const;
export type DecisionOutcome = (typeof DECISION_OUTCOMES)[number];

/** A content-free decision record (CA-11, OD-7). Codes only; ids only; no free text. */
export interface CognitiveDecision {
  readonly responsibility: CognitiveResponsibility | 'LEGACY_SEMANTIC' | 'RETRIEVAL' | 'ERASURE';
  readonly mode: ActivationMode;
  readonly decisionKind: string;
  readonly outcome: DecisionOutcome;
  readonly reasonCode?: string;
  readonly subjectIds?: readonly string[];
  readonly sessionId?: string;
  readonly consentEpoch?: number;
  readonly promptVersion?: string;
  readonly model?: string;
  readonly reasoningEffort?: 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';
  readonly providerCallIds?: readonly string[];
  readonly costMicroUsd?: number;
  readonly durationMs?: number;
}

/**
 * ISR-01 WP1.6 (0241): a failure of one responsibility's work for a person (§5.4 rule 6, "failed, owed"). `mode` is the
 * mode the work ran under; the first subject id is the owed item (what re-activation re-does, §9.4).
 */
export type CognitiveFailure = Omit<CognitiveDecision, 'outcome' | 'responsibility'> & { readonly responsibility: CognitiveResponsibility };

export interface CognitiveFailureOutcome {
  readonly decisionId: string;
  /** The mode now. */
  readonly mode: ActivationMode;
  /** Whether THIS failure put the responsibility in HELD (the policy's threshold reached under SHADOW / ACTIVE). */
  readonly held: boolean;
}

/** One item of owed work (§9.4): ids and codes only. */
export interface OwedCognitiveWork {
  readonly decisionId: string;
  readonly decisionKind: string;
  readonly outcome: 'HELD_OWED' | 'FAILED_OWED';
  readonly subjectIds: readonly string[];
  readonly sessionId: string | null;
  readonly recordedAt: string;
}
