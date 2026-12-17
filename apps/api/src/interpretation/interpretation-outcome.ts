// ISR-01 Stage 2 (WP2.5, CA-07) - the cognitive outcome of one analysed item.
//
// CA-07: "Every analysed item records, beside its queue state, a cognitive outcome: knowledge changed; understood,
// nothing new; partly understood; not yet clear; failed, owed. [...] An item not fully understood is taken up by the next
// incremental or episode consolidation within the person's existing attempt budget."
//
// The outcome is derived from facts only - what the validator refused, what the walk held, what the commit changed. It
// never re-reads content and never scores understanding. Pure.

import type { DecisionOutcome } from '../cognition/cognition.types';
import type { CognitiveOutcome } from './interpretation.types';
import type { ValidatedInterpretation } from './interpretation-validator';

/** The decision kind of the ONE content-free record an analysed item writes; its `reasonCode` is the cognitive outcome. */
export const ANALYSIS_OUTCOME_DECISION_KIND = 'ANALYSIS_OUTCOME';

export interface CognitiveOutcomeInput {
  /** The validated interpretation, or null when no answer was obtained. */
  readonly validated: ValidatedInterpretation | null;
  /** Provider outage / timeouts exhausted, or an unusable envelope after the one re-ask. */
  readonly failed: boolean;
  /** The commit changed knowledge: a Thread established or bound, a name, a gist or a relation written. */
  readonly changed: boolean;
  /** The content-free codes of the proposals the Thread layer held (`ThreadLayerWalk.holds`). */
  readonly heldCodes: readonly string[];
}

/**
 * In order: nothing usable at all -> FAILED_OWED; no unit read -> NOT_YET_CLEAR; something refused, held or left in doubt
 * -> PARTLY_UNDERSTOOD (even when something else changed: the remainder is owed); otherwise what the commit did.
 */
export function cognitiveOutcomeOf(input: CognitiveOutcomeInput): CognitiveOutcome {
  const { validated } = input;
  if (input.failed || validated === null || validated.outcome === 'REJECTED') return 'FAILED_OWED';
  const unread = validated.rejections.filter((rejection) => rejection.code === 'UNIT_NOT_READ').length;
  if (validated.units.length > 0 && unread === validated.units.length) return 'NOT_YET_CLEAR';
  const inDoubt = validated.subjects.some((subject) => subject.unsureBetweenThreadIds.length > 0);
  if (validated.rejections.length > 0 || input.heldCodes.length > 0 || inDoubt) return 'PARTLY_UNDERSTOOD';
  return input.changed ? 'KNOWLEDGE_CHANGED' : 'UNDERSTOOD_NOTHING_NEW';
}

/** An item that is not fully understood is owed to the next incremental or episode consolidation. */
export function isOwed(outcome: CognitiveOutcome): boolean {
  return outcome === 'PARTLY_UNDERSTOOD' || outcome === 'NOT_YET_CLEAR' || outcome === 'FAILED_OWED';
}

/** The decision-record outcome a cognitive outcome is recorded under (the cognitive outcome itself is the reason code). */
export function decisionOfOutcome(outcome: CognitiveOutcome): Extract<DecisionOutcome, 'APPLIED' | 'NO_CHANGE' | 'FAILED_OWED'> {
  switch (outcome) {
    case 'KNOWLEDGE_CHANGED':
    case 'PARTLY_UNDERSTOOD':
      return 'APPLIED';
    case 'FAILED_OWED':
      return 'FAILED_OWED';
    default:
      return 'NO_CHANGE';
  }
}

/** The fields of the item's decision record that this file owns: kind, outcome, reason and the analysed source turn. */
export function analysisOutcomeDecision(outcome: CognitiveOutcome, sourceTurnId: string): {
  readonly decisionKind: typeof ANALYSIS_OUTCOME_DECISION_KIND;
  readonly outcome: ReturnType<typeof decisionOfOutcome>;
  readonly reasonCode: CognitiveOutcome;
  readonly subjectIds: readonly [string];
} {
  return { decisionKind: ANALYSIS_OUTCOME_DECISION_KIND, outcome: decisionOfOutcome(outcome), reasonCode: outcome, subjectIds: [sourceTurnId] };
}
