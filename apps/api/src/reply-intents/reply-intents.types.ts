import type { QandeelActionKind } from '../capabilities/qandeel-capability-catalogue';

/**
 * RECOVERY-01 Task 9 — what a Personal reply prepared, as the person's app receives it (the turn result and each history
 * exchange; additive). Never the reply's words, never a model marker: the validated, recorded intent only.
 */
export type ActionParamValue = string | number;
export type ReplyActionState = 'PROPOSED' | 'OPENED' | 'DISMISSED';
/** UNGROUNDED (v1.1): the words the reply cited are not in the person's message, so nothing was changed. */
export type ReplyPreferenceOutcome = 'SAVED' | 'UNCHANGED' | 'STALE' | 'UNGROUNDED';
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
  readonly preferences: readonly { readonly field: string; readonly value: string; readonly outcome: ReplyPreferenceOutcome }[];
}
