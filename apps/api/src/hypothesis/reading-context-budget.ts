import { HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS } from '../intelligence-runtime/integrated-context-budget-contract';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 - Adaptive Knowledge Context (migration 0215; the Product Owner's "Overnight Review,
// Corrective Execution & Completion Directive", 2026-12-05, §3). How MUCH of the person's knowledge reaches the model is
// an explicit budget of the role that asks, spent on the items exactly as the request carries them - not a count of
// Readings. Which Readings are candidates at all is relevance, decided by the database's doors (0215: recency since the
// previous conversation, topic, the turn's terms, the calibrated meaning floor, Option R); a simple turn has few
// candidates and spends little, a rich one more, and nothing is added because space remains.
//
// The carrying capacity is the request's own: both the reply and the live call assemble through the ONE integrated
// context assembler (QIR-004), whose Hypothesis + Recommendation slice is ATOMIC - a package over it is omitted WHOLE.
// QIR-004 Amendment A3 (QAN-BL-INTEL-11; the Product Owner's decision, 2026-12-05) made that slice a TOKEN slice
// (HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS, 6,144 estimated tokens of the full serialized request), measured by the ONE
// conservative estimator (model-router/input-token-estimate.ts) - no bytes-per-token figure, no provider count. The
// budget is spent in that unit on the rendered package (model-router.types: hypothesisRecommendationFixedTokenUnits +
// hypothesisContextItemTokenUnits), never past the slice's byte resource ceiling (which, by the estimator's floor, only
// Latin-heavy text can reach first), and a role's token budget can only LOWER it. Raising the slice is a controlled change
// of QIR-004, not a setting.

export const READING_CONTEXT_ROLES = ['REPLY', 'LIVE_CALL'] as const;
export type ReadingContextRole = typeof READING_CONTEXT_ROLES[number];
export type ReadingContextBudgets = Readonly<Record<ReadingContextRole, number>>;

/** Nest injection token for the configured budgets. */
export const READING_CONTEXT_BUDGETS = Symbol('READING_CONTEXT_BUDGETS');

/** The slice, in estimated tokens (A3): the most any role can carry; also the default (no role limit below the request's). */
export const READING_CONTEXT_MAX_TOKEN_BUDGET = HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS;
export const DEFAULT_READING_CONTEXT_BUDGETS: ReadingContextBudgets = { REPLY: READING_CONTEXT_MAX_TOKEN_BUDGET, LIVE_CALL: READING_CONTEXT_MAX_TOKEN_BUDGET };

/** The estimated tokens a role may spend on the rendered package: its budget, never more than the request's slice. */
export function readingContextLimitTokens(tokens: number): number {
  return Math.min(tokens, HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS);
}

/** READING_CONTEXT_TOKEN_BUDGET_REPLY / _LIVE_CALL: absent (the slice) or an integer 1..the slice; anything else stops the API. */
export function readReadingContextBudgets(environment: NodeJS.ProcessEnv = process.env): ReadingContextBudgets {
  const read = (role: ReadingContextRole): number => {
    const name = `READING_CONTEXT_TOKEN_BUDGET_${role}`;
    const raw = environment[name]?.trim();
    if (!raw) return DEFAULT_READING_CONTEXT_BUDGETS[role];
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 1 || value > READING_CONTEXT_MAX_TOKEN_BUDGET) {
      throw new Error(`${name} must be an integer between 1 and ${READING_CONTEXT_MAX_TOKEN_BUDGET}.`);
    }
    return value;
  };
  return { REPLY: read('REPLY'), LIVE_CALL: read('LIVE_CALL') };
}
