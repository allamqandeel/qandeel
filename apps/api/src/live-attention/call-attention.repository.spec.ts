import { DataApiError } from '../conversation/supabase-data-api.service';
import { CallAttentionRepository, type AttentionRecordInput } from './call-attention.repository';

// ISR-01 WP1.0 (migration 0236): the write fence's refusal of a provisional-attention evaluation is terminal.
describe('CallAttentionRepository.record and the write fence (ISR-01 WP1.0)', () => {
  const input = {
    userId: 'u', callId: 'c', epoch: 1, track: 'USER', coversFromClockMs: 0, coversToClockMs: 1000, outcome: 'DEVELOPMENTS',
    admittedClockMs: 1050, producedClockMs: 1400, providerMs: 300, promptTokens: 1, cacheHitTokens: 0, completionTokens: 1, events: [],
  } as unknown as AttentionRecordInput;
  const repo = (rpc: jest.Mock) => new CallAttentionRepository({ rpc } as never);

  it('a refused evaluation answers FENCED (the tracker stops the lane): nothing written, never re-evaluated', async () => {
    const rpc = jest.fn().mockRejectedValue(new DataApiError(500, { databaseCode: '55000', databaseMessage: 'COGNITION_KNOWLEDGE_DISCARDED' }));
    await expect(repo(rpc).record(input)).resolves.toEqual({ outcome: 'FENCED', accountedToClockMs: null, firstEventSeq: null, lastEventSeq: null });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('any other failure keeps its meaning (rethrown, so the tracker\'s own backoff decides)', async () => {
    for (const other of [new DataApiError(500, { databaseCode: '55000', databaseMessage: 'CALL_NOT_ACTIVE' }), new DataApiError(500, { databaseCode: '40001', databaseMessage: 'COGNITION_KNOWLEDGE_DISCARDED' }), new Error('network')]) {
      await expect(repo(jest.fn().mockRejectedValue(other)).record(input)).rejects.toBe(other);
    }
  });
});
