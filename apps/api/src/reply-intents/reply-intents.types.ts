import type { QandeelActionKind } from '../capabilities/qandeel-capability-catalogue';

/**
 * RECOVERY-01 Task 9 — what a Personal reply prepared, as the person's app receives it (the turn result and each history
 * exchange; additive). Never the reply's words, never a model marker: the validated, recorded intent only.
 */
export type ActionParamValue = string | number;
export type ReplyActionState = 'PROPOSED' | 'OPENED' | 'DISMISSED';
/**
 * UNGROUNDED (v1.1): the words the reply cited are not in the person's message, so nothing was changed.
 * v1.2 (FIX-1): PROPOSED — offered to the person, nothing changed until they confirm it; DISMISSED — set aside, nothing
 * changed. SAVED / UNCHANGED / STALE are what the person's confirmation did (STALE: Settings changed since; not applied).
 */
export type ReplyPreferenceOutcome = 'PROPOSED' | 'SAVED' | 'UNCHANGED' | 'STALE' | 'DISMISSED' | 'UNGROUNDED';
/**
 * What the server resolved a named target to when the reply was prepared (v1.1): RESOLVED (a conversation / topic / range
 * of the person's own), UNRESOLVED (a Replay part it could not find with certainty: the person chooses it), or null (a
 * kind that names nothing).
 */
export type ReplyActionResolution = 'RESOLVED' | 'UNRESOLVED' | null;

export interface ReplyIntentsView {
  readonly action: {
    readonly kind: QandeelActionKind;
    readonly params: Readonly<Record<string, ActionParamValue>>;
    readonly state: ReplyActionState;
    readonly resolution: ReplyActionResolution;
  } | null;
  readonly preferences: readonly ReplyPreferenceView[];
  /**
   * v1.2 (FIX-5): the reply tried to prepare an action and nothing was prepared (an unusable marker, a target naming
   * nothing certain, nothing before this exchange, or the record could not be written). Present only when true.
   */
  readonly notPrepared?: true;
}

export interface ReplyPreferenceView { readonly field: string; readonly value: string; readonly outcome: ReplyPreferenceOutcome }

/** v1.2 (FIX-1): what the person's confirmation or dismissal of a reply's proposed preferences did. */
export interface ReplyPreferencesSettledView {
  readonly outcome: 'CONFIRMED' | 'DISMISSED' | 'ALREADY_SETTLED';
  readonly preferences: readonly ReplyPreferenceView[];
}
