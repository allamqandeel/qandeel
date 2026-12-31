// R3 WP4-A (0326, AM-02): learning that stops is seen by an operator, without anybody's name or word.
import { DataApiError } from '../conversation/supabase-data-api.service';
import { LEARNING_WAITING_CAUSES, UnifiedWorkerHost } from './unified-worker.host';

function host(rpc: jest.Mock) {
  const telemetry = { recordOperationalOutcome: jest.fn(), recordPrivacyOperationState: jest.fn() };
  return { telemetry, worker: new UnifiedWorkerHost({ rpc } as never, {} as never, {} as never, {} as never, telemetry as never) };
}

describe('R3 WP4-A: what waits to be learned', () => {
  it('reports every cause, zero where nothing waits, and nothing the closed list does not name', async () => {
    const { worker, telemetry } = host(jest.fn().mockResolvedValue([{ cause: 'NOT_PROCESSED', turns: 3, people: 1, oldest_seconds: 4000 }, { cause: 'SOMETHING', turns: 9, people: 9, oldest_seconds: 9 }]));
    await worker.reportWaiting();
    expect(telemetry.recordPrivacyOperationState.mock.calls).toEqual(LEARNING_WAITING_CAUSES.map((cause) => ['LEARNING', cause.toLowerCase(), cause === 'NOT_PROCESSED' ? 3 : 0, cause === 'NOT_PROCESSED' ? 4000 : 0]));
    expect(telemetry.recordOperationalOutcome).toHaveBeenCalledWith('LEARNING', 'operations_scan', 'success');
  });
  it.each([[new DataApiError(503), 'transport_failure'], [new DataApiError(400), 'integrity_failure']])('a scan that failed is a failure, never a zero', async (error, outcome) => {
    const { worker, telemetry } = host(jest.fn().mockRejectedValue(error));
    await expect(worker.reportWaiting()).resolves.toBeUndefined();
    expect(telemetry.recordPrivacyOperationState).not.toHaveBeenCalled();
    expect(telemetry.recordOperationalOutcome).toHaveBeenCalledWith('LEARNING', 'operations_scan', outcome);
  });
  it('a claim that failed is not reported as nothing being due', async () => {
    const before = process.env; process.env = { ...before, MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'synthetic' };
    const { worker, telemetry } = host(jest.fn().mockRejectedValue(new DataApiError(503)));
    try { await worker.reflect(); } finally { process.env = before; }
    expect(telemetry.recordOperationalOutcome.mock.calls).toEqual([['LEARNING', 'reflect', 'claim_failed']]);
  });
});
