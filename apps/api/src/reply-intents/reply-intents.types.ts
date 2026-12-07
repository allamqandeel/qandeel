import type { QandeelActionKind } from '../capabilities/qandeel-capability-catalogue';

/**
 * RECOVERY-01 Task 9 — what a Personal reply prepared, as the person's app receives it (the turn result and each history
 * exchange; additive). Never the reply's words, never a model marker: the validated, recorded intent only.
 */
export type ActionParamValue = string | number;
export type ReplyActionState = 'PROPOSED' | 'OPENED' | 'DISMISSED';
export type ReplyPreferenceOutcome = 'SAVED' | 'UNCHANGED' | 'STALE';

export interface ReplyIntentsView {
  readonly action: {
    readonly kind: QandeelActionKind;
    readonly params: Readonly<Record<string, ActionParamValue>>;
    readonly state: ReplyActionState;
  } | null;
  readonly preferences: readonly { readonly field: string; readonly value: string; readonly outcome: ReplyPreferenceOutcome }[];
}
