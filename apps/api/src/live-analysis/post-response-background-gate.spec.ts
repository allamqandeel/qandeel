import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabasePostResponseBackgroundGate, POST_RESPONSE_GATE_POLICY } from './post-response-background-gate';

const USER = '44444444-4444-4444-8444-444444444444';
const SESSION = '33333333-3333-4333-8333-333333333333';

// S8B-05 CP3 as amended by CTKL-01 AEA (Product Owner, 2026-12-05): the post-response gate is the shared permit ONLY.
describe('the post-response background gate: one shared permit, no session lease', () => {
  const envelope = JSON.stringify({ subject_user_id: USER, subject_session_id: SESSION, subject_turn_id: USER });

  it('takes one permit with L2 respected and returns it with the entry', async () => {
    const release = jest.fn(async () => undefined);
    const permits = { acquire: jest.fn(async () => ({ waitedMs: 0, release })) };
    const entry = await new DatabasePostResponseBackgroundGate(permits).enter(envelope);
    expect(entry).not.toBeNull();
    expect(permits.acquire).toHaveBeenCalledWith(USER, 'POST_RESPONSE_INTELLIGENCE', { respectCriticalWindow: true, maxWaitMs: POST_RESPONSE_GATE_POLICY.permitWaitMs });
    await entry!.release();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('a permit not granted in time is null: nothing started (the consumer keeps the entry and retries it)', async () => {
    expect(await new DatabasePostResponseBackgroundGate({ acquire: jest.fn(async () => null) }).enter(envelope)).toBeNull();
  });

  it('an envelope naming no valid subject is not gated (the dispatcher refuses it on its own terms)', async () => {
    const permits = { acquire: jest.fn() };
    const gate = new DatabasePostResponseBackgroundGate(permits);
    expect(await gate.enter('not json')).not.toBeNull();
    expect(await gate.enter(JSON.stringify({ subject_user_id: USER, subject_session_id: 'x' }))).not.toBeNull();
    expect(permits.acquire).not.toHaveBeenCalled();
  });

  it('the session semantic lease is no longer taken for a delivery: the gate has no service-role channel and names no lease RPC', () => {
    const source = readFileSync(join(__dirname, 'post-response-background-gate.ts'), 'utf8').replace(/^\s*\/\/.*$/gmu, '');
    expect(source).not.toMatch(/server_acquire_session_semantic_lease_v1|server_release_session_semantic_lease_v1|SupabaseServiceRoleApiService/u);
    expect(DatabasePostResponseBackgroundGate.length).toBe(1);
  });
});
