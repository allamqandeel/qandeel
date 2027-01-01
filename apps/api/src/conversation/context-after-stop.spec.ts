import { ContextBuilderService } from './context-builder.service';
import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';

// R3 WP4-B: a reply the person stopped has no words (R3 WP3). What they say next is a message like any other and is answered.
it('the message after a stopped reply is assembled, with what they had said before it', async () => {
  const turn = (id: string, role: string, content: string, more: object = {}) => ({ id, session_id: 's', user_id: 'u', role, content, status: 'COMPLETED', created_at: '2026-01-01', ...more });
  const builder = new ContextBuilderService({ findRecentAuthoritativeExchanges: async () => [{ userTurn: turn('a', 'USER', 'الأولى'), assistantTurn: turn('b', 'ASSISTANT', '', { source_turn_id: 'a' }) }] } as never);
  const messages = await builder.build('token', 'u', turn('c', 'USER', 'الثانية') as never);
  const { request } = new IntegratedContextBudgetAssemblerService({ recordContextBudgetBytes: jest.fn(), recordContextBudgetSourceDecision: jest.fn() } as never)
    .assemble({ path: 'FAST', instructionSet: 'x', instructions: 'i', messages, currentUserContent: 'الثانية', moment: {} as never, locale: 'ar', latencyBudgetMs: 1 });
  expect(JSON.stringify(request.context)).toContain('الأولى');
  expect(request.context.at(-1)).toEqual({ role: 'USER', content: 'الثانية' });
});
