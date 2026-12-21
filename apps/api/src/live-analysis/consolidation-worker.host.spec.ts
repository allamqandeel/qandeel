import type { CognitionGateService } from '../cognition/cognition-gate.service';
import type { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { UNGATED_BACKGROUND_PERMITS } from './background-permits';
import { ConsolidationWorkerHost, consolidationWorkerEnabled, stewardshipWorkerEnabled } from './consolidation-worker.host';

describe('the consolidation worker host', () => {
  it('is inert by default: ON only where it is explicitly switched on, and never in a test process', () => {
    expect(consolidationWorkerEnabled({})).toBe(false);
    expect(consolidationWorkerEnabled({ NODE_ENV: 'development' })).toBe(false);
    expect(consolidationWorkerEnabled({ NODE_ENV: 'development', ISR_CONSOLIDATION_WORKER: 'off' })).toBe(false);
    expect(consolidationWorkerEnabled({ NODE_ENV: 'development', ISR_CONSOLIDATION_WORKER: 'ON' })).toBe(false);
    expect(consolidationWorkerEnabled({ NODE_ENV: 'development', ISR_CONSOLIDATION_WORKER: 'on' })).toBe(true);
    expect(consolidationWorkerEnabled({ NODE_ENV: 'test', ISR_CONSOLIDATION_WORKER: 'on' })).toBe(false);
  });

  it('starts nothing in this (test) process: no claim, no consent read, no permit', async () => {
    const rpc = jest.fn();
    const begin = jest.fn();
    const host = new ConsolidationWorkerHost({ rpc } as unknown as SupabaseServiceRoleApiService, { begin } as unknown as CognitionGateService, UNGATED_BACKGROUND_PERMITS);
    host.onModuleInit();
    await host.onModuleDestroy();
    expect(rpc).not.toHaveBeenCalled();
    expect(begin).not.toHaveBeenCalled();
  });
});

describe('the stewardship worker (ISR-01 Stage 3), hosted beside it', () => {
  it('is ON only where the consolidation worker AND stewardship are switched on, and never in a test process', () => {
    expect(stewardshipWorkerEnabled({})).toBe(false);
    expect(stewardshipWorkerEnabled({ NODE_ENV: 'development', ISR_STEWARDSHIP_WORKER: 'on' })).toBe(false);
    expect(stewardshipWorkerEnabled({ NODE_ENV: 'development', ISR_CONSOLIDATION_WORKER: 'on' })).toBe(false);
    expect(stewardshipWorkerEnabled({ NODE_ENV: 'development', ISR_CONSOLIDATION_WORKER: 'on', ISR_STEWARDSHIP_WORKER: 'ON' })).toBe(false);
    expect(stewardshipWorkerEnabled({ NODE_ENV: 'development', ISR_CONSOLIDATION_WORKER: 'on', ISR_STEWARDSHIP_WORKER: 'on' })).toBe(true);
    expect(stewardshipWorkerEnabled({ NODE_ENV: 'test', ISR_CONSOLIDATION_WORKER: 'on', ISR_STEWARDSHIP_WORKER: 'on' })).toBe(false);
  });
});
