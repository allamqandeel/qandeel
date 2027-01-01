import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';
import { HISTORY_BUDGET_TOKENS } from '../intelligence-runtime/integrated-context-budget-contract';
import type { ModelRouterContextMessage } from '../model-router/model-router.types';
import { createHash } from 'node:crypto';
import { rankEarlierExchanges, withoutForgotten } from './earlier-exchanges';

const ASK = 'فاكر ليه سبت شغل البنك؟';
const OLD = { user: 'سبت شغل البنك عشان كنت حاسس إني بختفي هناك', reply: 'كأنك كنت محتاج تشوف نفسك تاني' };
const filler = (i: number) => ({ user: `كلام طويل عن الجو ${i} ${'سحاب ومطر وشمس '.repeat(70)}`, reply: `رد رقم ${i}` });

describe('rankEarlierExchanges', () => {
  it('ranks by shared terms, then the newest, and needs no recall phrase', () => {
    const page = [{ user: 'البنك قفل بدري', reply: 'تمام' }, OLD, { user: 'الأكل كان حلو', reply: 'بالهنا' }, { user: 'رحت البنك تاني', reply: 'ماشي' }];
    expect(rankEarlierExchanges(page, 'شغل البنك')).toEqual([1, 3, 0]);
  });
  it('finds nothing for a message with no terms', () => {
    expect(rankEarlierExchanges([OLD], '؟')).toEqual([]);
  });
});

describe('withoutForgotten (0293): recorded provenance only', () => {
  const digest = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
  const other = { user: 'الأكل كان حلو', reply: 'بالهنا' };
  it('leaves out the exchange something since forgotten came from, and only it', () => {
    expect(withoutForgotten([OLD, other], [digest(OLD.user)])).toEqual([other]);
    expect(withoutForgotten([OLD, other], [])).toEqual([OLD, other]);
  });
  it('what could not be read brings no older exchange back', () => { expect(withoutForgotten([OLD, other], null)).toEqual([]); });
});

describe('a written conversation beyond its room', () => {
  const assemble = (exchanges: ReadonlyArray<{ user: string; reply: string }>, reach: boolean) => {
    const messages: ModelRouterContextMessage[] = [
      ...exchanges.flatMap(({ user, reply }) => [{ role: 'USER' as const, content: user }, { role: 'ASSISTANT' as const, content: reply }]), { role: 'USER', content: ASK },
    ];
    return new IntegratedContextBudgetAssemblerService({ recordContextBudgetBytes: jest.fn(), recordContextBudgetSourceDecision: jest.fn() } as never).assemble({
      path: 'FAST', instructionSet: 'andeel-personal-reply-v2', instructions: 'x'.repeat(4_000), messages, currentUserContent: ASK,
      ...(reach ? { earlierExchanges: (older) => rankEarlierExchanges(older, ASK) } : {}),
      moment: { outcomes: [] } as never, locale: 'ar', latencyBudgetMs: 25_000,
    });
  };
  const long = [OLD, ...Array.from({ length: 120 }, (_, i) => filler(i))];

  it('carries the early exchange the message reaches back to, and the newest ones too', () => {
    const without = assemble(long, false).request.context.map((m) => m.content);
    const withReach = assemble(long, true);
    const told = withReach.request.personalReply!.toldEarlier!;
    expect(without).not.toContain(OLD.user);
    expect(told[0]).toEqual({ they: OLD.user, you: OLD.reply });
    expect(withReach.request.context.at(-2)!.content).toBe('رد رقم 119');
    expect(withReach.request.context.some((m) => m.content === OLD.user)).toBe(false);
    expect(withReach.decisions[0].outcome).toBe('PARTIALLY_RETAINED');
    expect(withReach.decisions[0].retainedTokens).toBeGreaterThan(HISTORY_BUDGET_TOKENS - 1_000);
  });
  it('changes nothing for a conversation that fits', () => {
    const short = [OLD, filler(1)];
    expect(assemble(short, true).request).toEqual(assemble(short, false).request);
  });
});
