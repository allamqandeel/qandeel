import { createHash } from 'node:crypto';
import { callRetrievalTerms } from '../voice/call-turn/call-reply';

/**
 * What a reply reaches back to never includes an exchange that something since forgotten was formed from (0293, recorded
 * provenance): the newest exchanges are the conversation itself, but bringing an older one back would supply it again.
 * `null` - it could not be read - brings none back.
 */
export function withoutForgotten<T extends { readonly user: string }>(exchanges: readonly T[], forgottenFrom: readonly string[] | null): T[] {
  if (forgottenFrom === null) return [];
  if (forgottenFrom.length === 0) return [...exchanges];
  return exchanges.filter(({ user }) => !forgottenFrom.includes(createHash('sha256').update(user, 'utf8').digest('hex')));
}

/**
 * ISR-01 Stage 5 (CA-S5-07): the in-conversation retrieval live calls already have, for a written conversation that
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
