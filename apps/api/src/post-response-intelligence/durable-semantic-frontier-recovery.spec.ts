import type { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { DurableSemanticFrontierRecovery } from './durable-semantic-frontier-recovery';
import { POST_RESPONSE_FRONTIER_RECOVERY, type FrontierRecoveryPort } from './post-response-intelligence.types';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221): the post-response safety net calls the request's own recovery command.
const subject = { userId: '44444444-4444-4444-8444-444444444444', sessionId: '33333333-3333-4333-8333-333333333333', turnId: '11111111-1111-4111-8111-111111111111' };
const adapter = (answer: unknown) => {
  const rpc = jest.fn(async () => {
    if (answer instanceof Error) throw answer;
    return answer;
  });
  return { rpc, port: new DurableSemanticFrontierRecovery({ rpc } as unknown as SupabaseServiceRoleApiService) as FrontierRecoveryPort };
};

describe('CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221): DurableSemanticFrontierRecovery', () => {
  it('calls server_enqueue_text_exchange_recovery_v1 with identifiers only: no reply named (derived), no work lease (it holds none)', async () => {
    const { rpc, port } = adapter('ENQUEUED');
    await port.recover(subject);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('server_enqueue_text_exchange_recovery_v1', {
      p_user_id: subject.userId, p_session_id: subject.sessionId, p_user_turn_id: subject.turnId, p_assistant_turn_id: null, p_own_work_lease_id: null,
    });
  });

  it.each([
    ['ENQUEUED', 'RECOVERY_SCHEDULED'],
    ['ALREADY_QUEUED', 'RECOVERY_SCHEDULED'],
    ['ALREADY_ESTABLISHED', 'NOTHING_TO_RECOVER'],
    ['IN_PROGRESS', 'UNAVAILABLE'],
    ['SOMETHING_ELSE', 'UNAVAILABLE'],
    [null, 'UNAVAILABLE'],
  ] as const)('the database answer %s maps to %s', async (answer, expected) => {
    expect(await adapter(answer).port.recover(subject)).toBe(expected);
  });

  it('a refusal (not a written exchange, a live call) or a transport failure is UNAVAILABLE, never thrown: the consumer keeps waiting', async () => {
    for (const error of [Object.assign(new Error('TEXT_EXCHANGE_NOT_RECOVERABLE'), { code: '22023' }), Object.assign(new Error('LIVE_CALL_IN_PROGRESS'), { code: '55000' }), new Error('socket hang up')]) {
      await expect(adapter(error).port.recover(subject)).resolves.toBe('UNAVAILABLE');
    }
  });

  it('the provider token the module binds it to is the consumer\'s POST_RESPONSE_FRONTIER_RECOVERY', () => {
    expect(POST_RESPONSE_FRONTIER_RECOVERY.description).toBe('POST_RESPONSE_FRONTIER_RECOVERY');
  });

  it('the real module binds the consumer\'s recovery port to the durable recovery, never the no-op default (supersession: the real app path)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PostResponseIntelligenceModule } = require('./post-response-intelligence.module') as typeof import('./post-response-intelligence.module');
    const providers = (Reflect.getMetadata('providers', PostResponseIntelligenceModule) ?? []) as unknown[];
    const bindings = providers.filter((p): p is { provide: unknown; useClass?: unknown } =>
      typeof p === 'object' && p !== null && 'provide' in p && (p as { provide: unknown }).provide === POST_RESPONSE_FRONTIER_RECOVERY);
    expect(bindings).toHaveLength(1);
    expect(bindings[0].useClass).toBe(DurableSemanticFrontierRecovery);
  });
});
