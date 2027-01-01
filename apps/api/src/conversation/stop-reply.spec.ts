/** R3 WP3 (`QAN-BL-CONV-01`): stopping a written reply, over the real Orchestrator and an in-memory exchange. */
import { ConversationOrchestratorService } from './conversation-orchestrator.service';
import type { ConversationTurn } from './conversation.types';
import type { ModelRouter } from '../model-router/model-router.types';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import { NOTHING_KNOWN, personalReplyRequest } from './testing/personal-reply-request.fixture';
import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';

const message: ConversationTurn = { id: 'user-turn', session_id: 'session', role: 'USER', status: 'RECEIVED', content: 'hello', processing_path: null,
  routing_reason: null, source_turn_id: null, idempotency_key: 'k', created_at: 'now', updated_at: 'now', completed_at: null };

function world(disposition: 'ALLOW' | 'BLOCK' = 'ALLOW') {
  let user = message; let reply: ConversationTurn | undefined;
  const failed = jest.fn(); const markAsked = jest.fn(async () => undefined);
  const repository = {
    claimTurn: jest.fn(async () => (user.status === 'RECEIVED' ? (user = { ...user, status: 'GENERATING' }) : undefined)),
    // As the database: only a GENERATING message is ever answered, once.
    finalizeTurn: jest.fn(async (input: { content: string; assistantTurnId: string }) => {
      if (user.status !== 'GENERATING') return undefined;
      user = { ...user, status: 'COMPLETED' };
      reply = { ...message, id: input.assistantTurnId, role: 'ASSISTANT', status: 'COMPLETED', content: input.content, source_turn_id: user.id, idempotency_key: null };
      return { userTurn: user, assistantTurn: reply };
    }),
    failTurn: failed, findTurn: async () => user, findAssistantForSource: async () => reply, recoverExpiredGeneratingTurn: async () => undefined,
    recordReadingSupply: async () => true, recordMemorySupply: async () => true, recordGivenNothing: async () => true,
  };
  const provider: { signal?: AbortSignal; answer?: (content: string) => void } = {};
  const router: jest.Mocked<ModelRouter> = { generate: jest.fn((_request, options) => new Promise((resolve, reject) => {
    provider.signal = options?.signal;
    provider.answer = (content) => resolve({ content, routingMetadata: { path: 'DEEP' }, usage: { inputTokens: 1, outputTokens: 1 } });
    options?.signal?.addEventListener('abort', () => reject(new Error('INTERRUPTED')));
  })) };
  const correlation = new CorrelationService(); const telemetry = new TelemetryService(correlation);
  const orchestrator = new ConversationOrchestratorService(repository as never,
    { build: async (_t: string, _u: string, turn: ConversationTurn) => [{ role: 'USER', content: turn.content }] } as never,
    { evaluate: () => (disposition === 'BLOCK' ? { category: 'SELF_HARM_OR_SUICIDE', disposition, deterministicResponse: 'safe words' } : { category: 'NONE', disposition }) } as never,
    personalReplyRequest({ telemetry, correlation, assembler: new IntegratedContextBudgetAssemblerService(telemetry), knowledge: { supply: async () => NOTHING_KNOWN } as never }),
    router, correlation, telemetry, { plan: async () => null, openQuestion: async () => null } as never,
    { readForTurn: async () => ({ preferences: DEFAULT_INTERACTION_PREFERENCES, version: 0 }), planCommand: () => null } as never, undefined, undefined, undefined,
    { prepare: async () => ({ pendingId: 'pending', guidance: 'CONFIRM_CORRECTION: ask once.' }), markAsked } as never);
  const generating = async () => { for (let i = 0; i < 200 && !provider.signal; i += 1) await new Promise((r) => setTimeout(r, 1)); expect(provider.signal).toBeDefined(); };
  return { markAsked, repository, router, provider, orchestrator, failed, generating, now: () => ({ user, reply }) };
}

describe('QAN-BL-INTEL-52 (l): a question about their topics is asked when the reply that carries it is theirs', () => {
  const sent = async (w: ReturnType<typeof world>) => { const sending = w.orchestrator.orchestrate('token', 'user', message); sending.catch(() => undefined); await w.generating(); return { sending }; };

  it('marks it once the reply is kept, not before', async () => {
    const w = world(); const { sending } = await sent(w);
    expect(w.markAsked).not.toHaveBeenCalled();
    w.provider.answer!('the reply'); await sending;
    expect(w.markAsked.mock.calls).toEqual([['user', 'pending', 'user-turn']]);
  });

  it('a reply that was stopped, or that failed, leaves the question to the next reply', async () => {
    const stopped = world(); const one = await sent(stopped);
    await stopped.orchestrator.stop('token', 'user', stopped.now().user); await one.sending;
    expect(stopped.markAsked).not.toHaveBeenCalled();
    const refused = world(); const two = await sent(refused);
    refused.provider.answer!('[[act:'); await expect(two.sending).rejects.toBeDefined();
    expect(refused.markAsked).not.toHaveBeenCalled();
  });
});

describe('stop a written reply', () => {
  it('ends the provider request, closes the exchange with no words, and both requests answer it; the message stays', async () => {
    const w = world();
    const sending = w.orchestrator.orchestrate('token', 'user', message);
    await w.generating();
    const stopped = await w.orchestrator.stop('token', 'user', w.now().user);
    expect(w.provider.signal!.aborted).toBe(true);
    expect(stopped.userTurn).toMatchObject({ status: 'COMPLETED', content: 'hello' });
    expect(stopped.assistantTurn).toMatchObject({ content: '' });
    await expect(sending).resolves.toEqual(stopped);
    expect(w.failed).not.toHaveBeenCalled();
    expect(w.router.generate).toHaveBeenCalledTimes(1);
  });

  it('a reply finished elsewhere after the stop is refused: the stored exchange answers', async () => {
    const w = world();
    const sending = w.orchestrator.orchestrate('token', 'user', message);
    await w.generating();
    // Another process stopped it: nothing ends this provider request, and its answer comes too late.
    await w.repository.finalizeTurn({ content: '', assistantTurnId: 'stopped-elsewhere' });
    w.provider.answer!('a late reply');
    const answer = await sending;
    expect(answer.assistantTurn).toMatchObject({ id: 'stopped-elsewhere', content: '' });
  });

  it('stopped before it began: nothing is asked of the provider', async () => {
    const w = world();
    expect((await w.orchestrator.stop('token', 'user', message)).assistantTurn).toMatchObject({ content: '' });
    await w.orchestrator.orchestrate('token', 'user', message);
    expect(w.router.generate).not.toHaveBeenCalled();
  });

  it('a reply already there stays, and a Safety reply is given, never stopped', async () => {
    const done = world();
    const sending = done.orchestrator.orchestrate('token', 'user', message);
    await done.generating();
    done.provider.answer!('the reply');
    await sending;
    expect((await done.orchestrator.stop('token', 'user', done.now().user)).assistantTurn).toMatchObject({ content: 'the reply' });
    const safety = world('BLOCK');
    expect((await safety.orchestrator.stop('token', 'user', message)).assistantTurn).toMatchObject({ content: 'safe words' });
  });
});
