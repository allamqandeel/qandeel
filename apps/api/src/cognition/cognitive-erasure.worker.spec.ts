import { COGNITIVE_ERASURE_DEFAULT_POLL_MS, CognitiveErasureWorker } from './cognitive-erasure.worker';

const R1 = '11111111-1111-4111-8111-111111111111';
const R2 = '22222222-2222-4222-8222-222222222222';
const R3 = '33333333-3333-4333-8333-333333333333';
type Impl = (name: string, body: Record<string, unknown>) => unknown;
const api = (impl: Impl) => ({ rpc: jest.fn(async (name: string, body: Record<string, unknown>) => impl(name, body)) });

describe('INTEL-SEMANTIC-REVIEW-01 cognitive erasure worker (0237)', () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; jest.useRealTimers(); });

  it('is enabled only with the server credentials, never under tests, and can be switched off', () => {
    const worker = new CognitiveErasureWorker(api(() => []) as never);
    process.env.SUPABASE_URL = 'http://127.0.0.1:1'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-key';
    process.env.NODE_ENV = 'production';
    delete process.env.COGNITIVE_ERASURE_DISABLED;
    expect(worker.enabled).toBe(true);
    process.env.COGNITIVE_ERASURE_DISABLED = 'true';
    expect(worker.enabled).toBe(false);
    delete process.env.COGNITIVE_ERASURE_DISABLED;
    process.env.NODE_ENV = 'test';
    expect(worker.enabled).toBe(false);
    process.env.NODE_ENV = 'production';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(worker.enabled).toBe(false);
  });

  it('schedules on a timer only when enabled, with the default cadence for an invalid setting; stops on destroy', () => {
    jest.useFakeTimers();
    const spy = jest.spyOn(global, 'setInterval');
    process.env.NODE_ENV = 'test';
    const off = new CognitiveErasureWorker(api(() => []) as never);
    off.onModuleInit();
    expect(spy).not.toHaveBeenCalled();
    process.env.SUPABASE_URL = 'http://127.0.0.1:1'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-key';
    process.env.NODE_ENV = 'production'; process.env.COGNITIVE_ERASURE_POLL_MS = '5';
    const on = new CognitiveErasureWorker(api(() => []) as never);
    on.onModuleInit();
    expect(spy).toHaveBeenCalledWith(expect.any(Function), COGNITIVE_ERASURE_DEFAULT_POLL_MS);
    on.onModuleDestroy();
    spy.mockRestore();
  });

  it('claims the work list and advances each run by bounded passes until the database says it is done', async () => {
    const passes: Record<string, string[]> = { [R1]: ['IN_PROGRESS', 'IN_PROGRESS', 'ERASED'], [R2]: ['CANCELLED'], [R3]: ['BLOCKED'] };
    const rpc = api((name, body) => {
      if (name === 'server_claim_cognitive_erasures_v1') return [{ run_id: R1 }, { run_id: R2 }, { run_id: R3 }, { run_id: 'not-a-uuid' }];
      return [{ outcome: passes[body.p_run_id as string].shift() }];
    });
    const cycle = await new CognitiveErasureWorker(rpc as never).runOnce();
    expect(cycle).toEqual({ claimed: 3, erased: 1, blocked: 1, cancelled: 1, unfinished: 0, failed: 0 });
    expect(rpc.rpc).toHaveBeenCalledWith('server_claim_cognitive_erasures_v1', { p_limit: 20 });
    expect(rpc.rpc).toHaveBeenCalledWith('server_erase_cognitive_run_v1', { p_run_id: R1, p_step_budget: 11 }, { timeoutMs: 60_000 });
    expect(rpc.rpc.mock.calls.filter(([n, b]) => n === 'server_erase_cognitive_run_v1' && b.p_run_id === R1)).toHaveLength(3);
  });

  it('a contended run (RETRY) is left for the next cycle; a run whose pass fails does not stop the others', async () => {
    const rpc = api((name, body) => {
      if (name === 'server_claim_cognitive_erasures_v1') return [{ run_id: R1 }, { run_id: R2 }, { run_id: R3 }];
      if (body.p_run_id === R1) return [{ outcome: 'RETRY' }];
      if (body.p_run_id === R2) throw new Error('down');
      return [{ outcome: 'SOMETHING_ELSE' }];
    });
    await expect(new CognitiveErasureWorker(rpc as never).runOnce()).resolves.toEqual({ claimed: 3, erased: 0, blocked: 0, cancelled: 0, unfinished: 1, failed: 2 });
  });

  it('gives one run at most its share of passes per cycle', async () => {
    const rpc = api((name) => (name === 'server_claim_cognitive_erasures_v1' ? [{ run_id: R1 }] : [{ outcome: 'IN_PROGRESS' }]));
    await expect(new CognitiveErasureWorker(rpc as never).runOnce()).resolves.toMatchObject({ claimed: 1, unfinished: 1 });
    expect(rpc.rpc).toHaveBeenCalledTimes(1 + 8);
  });

  it('survives an unavailable work list, and never doubles a cycle in flight', async () => {
    await expect(new CognitiveErasureWorker(api(() => { throw new Error('down'); }) as never).runOnce())
      .resolves.toEqual({ claimed: 0, erased: 0, blocked: 0, cancelled: 0, unfinished: 0, failed: 1 });
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => { release = r; });
    const rpc = api(async (name) => { if (name === 'server_claim_cognitive_erasures_v1') { await gate; return []; } return []; });
    const worker = new CognitiveErasureWorker(rpc as never);
    const first = worker.runOnce();
    await expect(worker.runOnce()).resolves.toBeNull();
    release();
    await expect(first).resolves.toMatchObject({ claimed: 0 });
    expect(rpc.rpc).toHaveBeenCalledTimes(1);
  });
});

describe('INTEL-SEMANTIC-REVIEW-01 WP1.0 (0244) person deletion sweep', () => {
  const U = '44444444-4444-4444-8444-444444444444';
  it('records every pending (person, turn) through the same command; a failure stays pending for the next cycle', async () => {
    const rpc = api((name, body) => {
      if (name === 'server_pending_person_deletions_v1') return [{ user_id: U, source_turn_id: R1 }, { user_id: U, source_turn_id: R2 }, { user_id: 'x', source_turn_id: R3 }];
      if (body.p_source_turn_id === R2) throw new Error('55P03');
      return [{ outcome: 'SUPPRESSED' }];
    });
    const worker = new CognitiveErasureWorker(rpc as never);
    await expect(worker.sweepPersonDeletions()).resolves.toEqual({ listed: 2, recorded: 1, failed: 1 });
    expect(rpc.rpc).toHaveBeenCalledWith('server_pending_person_deletions_v1', { p_limit: 20 });
    expect(rpc.rpc).toHaveBeenCalledWith('server_record_person_deletions_v1', { p_user_id: U, p_source_turn_id: R1 });
    expect(rpc.rpc).toHaveBeenCalledTimes(3);
  });

  it('survives an unavailable work list and is single-flight', async () => {
    await expect(new CognitiveErasureWorker(api(() => { throw new Error('down'); }) as never).sweepPersonDeletions())
      .resolves.toEqual({ listed: 0, recorded: 0, failed: 1 });
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => { release = r; });
    const rpc = api(async () => { await gate; return []; });
    const worker = new CognitiveErasureWorker(rpc as never);
    const first = worker.sweepPersonDeletions();
    await expect(worker.sweepPersonDeletions()).resolves.toBeNull();
    release();
    await expect(first).resolves.toEqual({ listed: 0, recorded: 0, failed: 0 });
  });
});
