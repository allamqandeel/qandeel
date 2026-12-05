import { HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES } from '../intelligence-runtime/integrated-context-budget-contract';
import { DEFAULT_READING_CONTEXT_BUDGETS, READING_CONTEXT_MAX_TOKEN_BUDGET, readingContextLimitBytes, readReadingContextBudgets } from './reading-context-budget';

// CTKL-01 Adaptive Knowledge Context (0215): a role's budget may LOWER what reaches the model, never raise it past the
// request's own atomic slice (QIR-004) - raising that is a controlled change, not a setting.
describe('CTKL-01 reading context budgets (0215)', () => {
  it('defaults every role to the request slice, in the estimator tokens', () => {
    expect(READING_CONTEXT_MAX_TOKEN_BUDGET).toBe(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES / 4);
    expect(readReadingContextBudgets({})).toEqual(DEFAULT_READING_CONTEXT_BUDGETS);
    expect(DEFAULT_READING_CONTEXT_BUDGETS).toEqual({ REPLY: READING_CONTEXT_MAX_TOKEN_BUDGET, LIVE_CALL: READING_CONTEXT_MAX_TOKEN_BUDGET });
  });
  it('reads each role separately and refuses anything outside 1..the slice', () => {
    expect(readReadingContextBudgets({ READING_CONTEXT_TOKEN_BUDGET_LIVE_CALL: '2000' })).toEqual({ REPLY: READING_CONTEXT_MAX_TOKEN_BUDGET, LIVE_CALL: 2000 });
    for (const value of ['0', '-1', '1.5', 'many', String(READING_CONTEXT_MAX_TOKEN_BUDGET + 1)]) {
      expect(() => readReadingContextBudgets({ READING_CONTEXT_TOKEN_BUDGET_REPLY: value })).toThrow(/READING_CONTEXT_TOKEN_BUDGET_REPLY/u);
    }
  });
  it('spends bytes: the token budget times four, never above the slice', () => {
    expect(readingContextLimitBytes(2000)).toBe(8000);
    expect(readingContextLimitBytes(READING_CONTEXT_MAX_TOKEN_BUDGET)).toBe(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES);
    expect(readingContextLimitBytes(10 ** 6)).toBe(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES);
  });
});
