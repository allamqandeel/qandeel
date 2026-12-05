import { HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS } from '../intelligence-runtime/integrated-context-budget-contract';
import { DEFAULT_READING_CONTEXT_BUDGETS, READING_CONTEXT_MAX_TOKEN_BUDGET, readingContextLimitTokens, readReadingContextBudgets } from './reading-context-budget';
import * as budget from './reading-context-budget';

// CTKL-01 Adaptive Knowledge Context (0215): a role's budget may LOWER what reaches the model, never raise it past the
// request's own atomic slice (QIR-004) - raising that is a controlled change, not a setting.
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QIR-004 amendment, PO 2026-12-05): the slice is a TOKEN slice (Amendment
// A3), measured by the one conservative estimator; the retired bytes-per-token figure (CONTEXT_BYTES_PER_TOKEN = 4) is gone.
describe('CTKL-01 reading context budgets (0215; QIR-004 A3)', () => {
  it('defaults every role to the request slice, in estimated tokens', () => {
    expect(READING_CONTEXT_MAX_TOKEN_BUDGET).toBe(HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS);
    expect(readReadingContextBudgets({})).toEqual(DEFAULT_READING_CONTEXT_BUDGETS);
    expect(DEFAULT_READING_CONTEXT_BUDGETS).toEqual({ REPLY: READING_CONTEXT_MAX_TOKEN_BUDGET, LIVE_CALL: READING_CONTEXT_MAX_TOKEN_BUDGET });
  });
  it('reads each role separately and refuses anything outside 1..the slice', () => {
    expect(readReadingContextBudgets({ READING_CONTEXT_TOKEN_BUDGET_LIVE_CALL: '2000' })).toEqual({ REPLY: READING_CONTEXT_MAX_TOKEN_BUDGET, LIVE_CALL: 2000 });
    for (const value of ['0', '-1', '1.5', 'many', String(READING_CONTEXT_MAX_TOKEN_BUDGET + 1)]) {
      expect(() => readReadingContextBudgets({ READING_CONTEXT_TOKEN_BUDGET_REPLY: value })).toThrow(/READING_CONTEXT_TOKEN_BUDGET_REPLY/u);
    }
  });
  it('spends estimated tokens: the role budget, never above the slice; no bytes-per-token figure survives', () => {
    expect(readingContextLimitTokens(2000)).toBe(2000);
    expect(readingContextLimitTokens(READING_CONTEXT_MAX_TOKEN_BUDGET)).toBe(HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS);
    expect(readingContextLimitTokens(10 ** 6)).toBe(HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS);
    expect(Object.keys(budget)).not.toContain('CONTEXT_BYTES_PER_TOKEN');
    expect(Object.keys(budget)).not.toContain('estimateContextTokens');
  });
});
