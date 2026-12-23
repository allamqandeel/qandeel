import { callRetrievalTerms } from '../voice/call-turn/call-reply';

/**
 * ISR-01 Stage 5 (CA-S5-07, S5-H1): the in-conversation retrieval live calls already have, for a written conversation that
 * outgrew its room. Same rule as the call's (0190 `call_turn_retrieval_v1`): exchanges that share a term with the person's
 * message, the most shared first, then the newest. The page is already in memory: no read, no provider, nothing stored.
 *
 * It only ever ADDS older exchanges to the newest ones the reply carries anyway; the assembler decides how many fit.
 */
export function rankEarlierExchanges(exchanges: ReadonlyArray<{ readonly user: string; readonly reply: string }>, message: string): number[] {
  const asked = new Set(callRetrievalTerms(message));
  if (asked.size === 0) return [];
  return exchanges
    .map(({ user, reply }, index) => ({ index, shared: callRetrievalTerms(`${user}\n${reply}`).filter((term) => asked.has(term)).length }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared || b.index - a.index)
    .map(({ index }) => index);
}
