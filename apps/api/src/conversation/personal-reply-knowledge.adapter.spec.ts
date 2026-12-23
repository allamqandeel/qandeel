import { ServiceUnavailableException } from '@nestjs/common';
import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';
import type { PersonalKnowledgeItem } from '../model-router/personal-reply-context.types';
import { PersonalReplyKnowledgeAdapter } from './personal-reply-knowledge.adapter';
import type { PersonalKnowledgeTurn } from './personal-reply-request.types';

const turn: PersonalKnowledgeTurn = { userId: 'u', accessToken: 't', sessionId: 's', turnId: 'x', content: 'كلام', role: 'REPLY' };
const nothing = { knowledge: { aboutThisPerson: [], inPlay: [] }, overflow: [], handles: [], together: [] };
const item = (h: string, size = 10): PersonalKnowledgeItem => ({ h, statement: 'ك'.repeat(size), about: 'USER', said: '2026-12-01', kind: 'STATED', state: 'CURRENT' });

describe('PersonalReplyKnowledgeAdapter', () => {
  const build = (answer: object) => {
    const supply = jest.fn().mockResolvedValue(answer);
    const borrow = jest.fn().mockReturnValue([]);
    const queryFor = jest.fn().mockReturnValue(null);
    return { supply, borrow, queryFor, adapter: new PersonalReplyKnowledgeAdapter({ supply, borrow } as never, { queryFor } as never) };
  };

  it('uses the turn\'s one query vector, and treats no coverage answer as a no', async () => {
    const { adapter, supply, queryFor } = build({ outcome: 'SUPPLIED', ...nothing });
    await adapter.supply(turn);
    expect(queryFor).toHaveBeenCalledWith('u', 'x', 'كلام');
    await expect(supply.mock.calls[0][0].covered).resolves.toBe(false);
  });

  it('tells a failed read apart from "nothing is known", and a refusal supplies nothing', async () => {
    await expect(build({ outcome: 'UNAVAILABLE', ...nothing }).adapter.supply(turn)).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(build({ outcome: 'NOT_PERMITTED', ...nothing }).adapter.supply(turn)).resolves.toMatchObject({ handles: [], overflow: [] });
  });

  it('K-11: the facts of one unsettled slot are carried together or not at all, in the guaranteed room and in the leftover', () => {
    const assemble = (inPlay: PersonalKnowledgeItem[], overflow: PersonalKnowledgeItem[], together: string[][]) =>
      new IntegratedContextBudgetAssemblerService({ recordContextBudgetBytes: jest.fn(), recordContextBudgetSourceDecision: jest.fn() } as never).assemble({
        path: 'FAST', instructionSet: 'andeel-personal-reply-v2', instructions: 'x', messages: [{ role: 'USER', content: 'كلام' }], currentUserContent: 'كلام',
        knowledge: { aboutThisPerson: [], inPlay }, knowledgeOverflow: overflow, knowledgeTogether: together,
        moment: { outcomes: [] } as never, locale: 'ar', latencyBudgetMs: 25_000,
      }).request.personalReply!.knowledge.inPlay.map(({ h }) => h);
    expect(assemble([item('m1'), item('m2'), item('m3')], [item('m4'), item('m5')], [['m2', 'm3'], ['m4', 'm5']])).toEqual(['m1', 'm2', 'm3', 'm4', 'm5']);
    // m5 has no room anywhere in the request, so its companion does not go alone; an unrelated smaller one still does.
    expect(assemble([item('m1')], [item('m4'), item('m5', 90_000), item('m6')], [['m4', 'm5']])).toEqual(['m1', 'm6']);
  });
});
