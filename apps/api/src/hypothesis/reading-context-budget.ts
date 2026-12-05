import { HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES } from '../intelligence-runtime/integrated-context-budget-contract';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 - Adaptive Knowledge Context (migration 0215; the Product Owner's "Overnight Review,
// Corrective Execution & Completion Directive", 2026-12-05, §3). How MUCH of the person's knowledge reaches the model is
// an explicit budget of the role that asks, spent on the items exactly as the request carries them - not a count of
// Readings. Which Readings are candidates at all is relevance, decided by the database's doors (0215: recency since the
// previous conversation, topic, the turn's terms, the calibrated meaning floor, Option R); a simple turn has few
// candidates and spends little, a rich one more, and nothing is added because space remains.
//
// The carrying capacity is the request's own: both the reply and the live call assemble through the ONE integrated
// context assembler (QIR-004), whose Hypothesis + Recommendation slice (HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES, 24,576
// UTF-8 bytes) is ATOMIC - a package over it is omitted WHOLE. The retired 24,000-character bound did not measure that
// slice (characters, not bytes; some fields only; no preambles), so a rich Arabic context could pass it and still lose
// the entire package (record §17). The budget is therefore spent in the slice's own unit, on the rendered package
// (model-router.types: hypothesisRecommendationFixedBytes + hypothesisContextItemBytes), and a role's token budget can
// only LOWER it (for latency, once measured). Raising the slice itself is a controlled change of QIR-004, not a setting.

export const READING_CONTEXT_ROLES = ['REPLY', 'LIVE_CALL'] as const;
export type ReadingContextRole = typeof READING_CONTEXT_ROLES[number];
export type ReadingContextBudgets = Readonly<Record<ReadingContextRole, number>>;

/** Nest injection token for the configured budgets. */
export const READING_CONTEXT_BUDGETS = Symbol('READING_CONTEXT_BUDGETS');

/** The repository's one token estimate (the live call's window uses the same): UTF-8 bytes / 4, rounded up. */
export const CONTEXT_BYTES_PER_TOKEN = 4;
export function estimateContextTokens(text: string): number { return Math.ceil(Buffer.byteLength(text, 'utf8') / CONTEXT_BYTES_PER_TOKEN); }

/** The slice, in the estimator's tokens: the most any role can carry; also the default (no role limit below the request's). */
export const READING_CONTEXT_MAX_TOKEN_BUDGET = HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES / CONTEXT_BYTES_PER_TOKEN;
export const DEFAULT_READING_CONTEXT_BUDGETS: ReadingContextBudgets = { REPLY: READING_CONTEXT_MAX_TOKEN_BUDGET, LIVE_CALL: READING_CONTEXT_MAX_TOKEN_BUDGET };

/** The bytes a role may spend on the rendered package: its token budget, never more than the request's slice. */
export function readingContextLimitBytes(tokens: number): number {
  return Math.min(tokens * CONTEXT_BYTES_PER_TOKEN, HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES);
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
