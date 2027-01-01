import { ContextBuilderService, CONVERSATION_READ_PAGE } from './context-builder.service';
import { ConversationRepository } from './conversation.repository';
import type { ConversationExchange, ConversationTurn } from './conversation.types';

describe('ContextBuilderService', () => {
  let repository: jest.Mocked<ConversationRepository>;
  let builder: ContextBuilderService;
  const current: ConversationTurn = {
    id: 'current', session_id: 'session-a', role: 'USER', status: 'RECEIVED', content: 'current input',
    processing_path: null, routing_reason: null, source_turn_id: null, idempotency_key: 'request-2',
    created_at: '2026-01-20T00:00:00.000Z', updated_at: 'now', completed_at: null,
  };

  const at = (minutes: number) => new Date(Date.UTC(2026, 0, 1) + minutes * 60_000).toISOString();
  const exchange = (index: number, overrides: { user?: Partial<ConversationTurn>; assistant?: Partial<ConversationTurn> } = {}): ConversationExchange => {
    const userTurn: ConversationTurn = {
      ...current, id: `user-${index}`, status: 'COMPLETED', content: `input-${index}`, idempotency_key: null,
      created_at: at(index * 2 + 1), completed_at: 'now', ...overrides.user,
    };
    return { userTurn, assistantTurn: {
      ...userTurn, id: `assistant-${index}`, role: 'ASSISTANT', content: `response-${index}`,
      source_turn_id: userTurn.id, created_at: at(index * 2 + 2), ...overrides.assistant,
    } };
  };

  beforeEach(() => {
    repository = { findExchangesSharing: jest.fn().mockResolvedValue([]), findRecentAuthoritativeExchanges: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<ConversationRepository>;
    builder = new ContextBuilderService(repository);
  });

  it('builds first-turn context with the current source USER turn exactly once', async () => {
    await expect(builder.build('token-a', 'user-a', current)).resolves.toEqual([{ role: 'USER', content: 'current input' }]);
    expect(repository.findRecentAuthoritativeExchanges).toHaveBeenCalledWith(
      'token-a', 'session-a', 'user-a', 'current', CONVERSATION_READ_PAGE,
    );
  });

  // QIR-004 retired the competing final provider-context assembly authority:
  // ContextBuilder now owns canonical conversation construction only. Memory
  // channel selection, source budgeting and final normalized request assembly
  // belong to the ONE QIR-004 Integrated Context Budget Assembler.
  it('owns canonical conversation construction only and exposes no provider-assembly authority', () => {
    expect((builder as unknown as Record<string, unknown>).assemble).toBeUndefined();
    expect(Object.getOwnPropertyNames(ContextBuilderService.prototype).filter((name) => name !== 'constructor'))
      .toEqual(['build']);
  });

  it('orders prior complete USER/ASSISTANT exchanges chronologically before the current turn', async () => {
    repository.findRecentAuthoritativeExchanges.mockResolvedValue([exchange(1), exchange(0)]);
    await expect(builder.build('token-a', 'user-a', current)).resolves.toEqual([
      { role: 'USER', content: 'input-0' }, { role: 'ASSISTANT', content: 'response-0' },
      { role: 'USER', content: 'input-1' }, { role: 'ASSISTANT', content: 'response-1' },
      { role: 'USER', content: 'current input' },
    ]);
  });

  it('excludes invalid, non-authoritative, cross-session, and duplicate source exchanges defensively', async () => {
    repository.findRecentAuthoritativeExchanges.mockResolvedValue([
      exchange(0, { user: { status: 'CANCELLED' } }), exchange(1, { assistant: { status: 'FAILED' } }),
      exchange(2, { assistant: { source_turn_id: 'different-user' } }),
      exchange(3, { user: { session_id: 'session-b' }, assistant: { session_id: 'session-b' } }),
      exchange(4, { user: { id: current.id, content: current.content }, assistant: { source_turn_id: current.id } }),
    ]);
    await expect(builder.build('token-a', 'user-a', current)).resolves.toEqual([{ role: 'USER', content: 'current input' }]);
  });

  // R3 WP4-B: a conversation longer than the page.
  it('asks for the exchanges before the page that share words with the message, only when there is something before it, and puts them first', async () => {
    const full = Array.from({ length: CONVERSATION_READ_PAGE }, (_, index) => exchange(index));
    repository.findExchangesSharing.mockResolvedValue([{ user: 'older words', reply: 'older reply' }]);
    repository.findRecentAuthoritativeExchanges.mockResolvedValue(full.slice(1));
    expect((await builder.build('token-a', 'user-a', current))[0]).toEqual({ role: 'USER', content: 'input-1' });
    expect(repository.findExchangesSharing).not.toHaveBeenCalled();
    repository.findRecentAuthoritativeExchanges.mockResolvedValue(full);
    const context = await builder.build('token-a', 'user-a', current);
    expect(context.slice(0, 3)).toEqual([{ role: 'USER', content: 'older words' }, { role: 'ASSISTANT', content: 'older reply' }, { role: 'USER', content: 'input-0' }]);
    expect(context).toHaveLength(CONVERSATION_READ_PAGE * 2 + 3);
    expect(repository.findExchangesSharing).toHaveBeenCalledWith('token-a', 'session-a', CONVERSATION_READ_PAGE, expect.arrayContaining(['current']));
  });

  it('truncates only at complete exchange boundaries when excess history is returned', async () => {
    repository.findRecentAuthoritativeExchanges.mockResolvedValue(
      Array.from({ length: CONVERSATION_READ_PAGE + 1 }, (_, index) => exchange(index)),
    );
    const context = await builder.build('token-a', 'user-a', current);
    expect(context).toHaveLength(CONVERSATION_READ_PAGE * 2 + 1);
    expect(context.slice(0, 2)).toEqual([
      { role: 'USER', content: 'input-1' }, { role: 'ASSISTANT', content: 'response-1' },
    ]);
    expect(context.at(-1)).toEqual({ role: 'USER', content: 'current input' });
  });

  it('carries the whole conversation the page holds: no count of exchanges decides what the reply may remember (CA-S5-07)', async () => {
    repository.findRecentAuthoritativeExchanges.mockResolvedValue(Array.from({ length: 60 }, (_, index) => exchange(index)));
    const context = await builder.build('token-a', 'user-a', current);
    expect(context).toHaveLength(121);
    expect(context[0]).toEqual({ role: 'USER', content: 'input-0' });
  });

  it('never emits an orphan row when a candidate exchange is incomplete at the boundary', async () => {
    const mismatched = exchange(0, { assistant: { source_turn_id: 'missing-user' } });
    repository.findRecentAuthoritativeExchanges.mockResolvedValue([mismatched, exchange(1), exchange(2), exchange(3), exchange(4)]);
    const context = await builder.build('token-a', 'user-a', current);
    expect(context.map(({ role }) => role)).toEqual([
      'USER', 'ASSISTANT', 'USER', 'ASSISTANT', 'USER', 'ASSISTANT', 'USER', 'ASSISTANT', 'USER',
    ]);
    expect(context.some(({ content }) => content === mismatched.assistantTurn.content)).toBe(false);
  });
});
