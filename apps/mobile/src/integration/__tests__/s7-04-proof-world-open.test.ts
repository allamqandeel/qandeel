/**
 * REPLAY-RECOVERY-01 — the S7-04 proof world (VALIDATION ONLY) behind the iOS Replay gate's journey: every open act the
 * entry sends is recorded as one readout line, and a part is answered with the ONE captured open act (a declared
 * stand-in; what a part contains is proven by verify-migration-0209 and the API's specs, never by this world).
 */
import { createS704ProofWorld, S704_PROOF_CONFIG } from '../__validation__/s704-proof-world';
import { ReplayApiClient } from '../../runtime-entry';
import { PLAYER_WIRE } from '../../replay-player/__fixtures__/player-wire';

const OPEN = `${S704_PROOF_CONFIG.apiBaseUrl}/replay/open`;
const SESSION = 'a7040000-0000-4000-8000-000000000001';
const COMMAND = '6f1c2d3e-4a5b-4c6d-8e7f-000000000001';
const U1 = '00000000-0000-4000-8000-000000000001';
const R2 = '00000000-0000-4000-8000-000000000004';
const CALL = 'c0000000-0000-4000-8000-0000000000ca';

describe('the S7-04 proof world: the open act the iOS journey reads', () => {
  it('says nothing was opened before the first act, and notifies on each act', async () => {
    const world = createS704ProofWorld();
    expect(world.openRequests.get()).toBe('open=none');
    const seen: string[] = [];
    const stop = world.openRequests.subscribe(() => seen.push(world.openRequests.get()));
    await world.fetch(OPEN, { method: 'POST', body: JSON.stringify({ commandId: COMMAND, sessionId: SESSION }) });
    stop();
    await world.fetch(OPEN, { method: 'POST', body: JSON.stringify({ commandId: COMMAND, sessionId: SESSION, callId: CALL }) });
    expect(seen).toEqual(['open=WHOLE']);
    expect(world.openRequests.get()).toBe('open=CALL:00ca');
  });

  it('the whole conversation is answered by the captured open act', async () => {
    const world = createS704ProofWorld();
    const answer = await world.fetch(OPEN, { method: 'POST', body: JSON.stringify({ commandId: COMMAND, sessionId: SESSION }) });
    expect(answer.status).toBe(PLAYER_WIRE.steps.open.status);
    expect(await answer.json()).toEqual(PLAYER_WIRE.steps.open.body);
  });

  it('a part, as the app itself sends it, is recorded as exactly its ends in the order sent, and answered by the captured open act', async () => {
    const world = createS704ProofWorld();
    // The app's own client, so that this world cannot keep an older form of the request than the app sends (run 53192498647).
    const api = new ReplayApiClient({ baseUrl: S704_PROOF_CONFIG.apiBaseUrl, fetch: world.fetch, getAccessToken: async () => 'bearer' } as never);
    const open = (...parts: { firstTurnId: string; lastTurnId: string }[]) => api.open(COMMAND, SESSION, { kind: 'PART', parts });
    expect((await open({ firstTurnId: U1, lastTurnId: R2 })).kind).toBe('OPENED');
    expect(world.openRequests.get()).toBe('open=PART:0001-0004');
    await open({ firstTurnId: R2, lastTurnId: U1 });
    expect(world.openRequests.get()).toBe('open=PART:0004-0001');
    await open({ firstTurnId: U1, lastTurnId: U1 }, { firstTurnId: R2, lastTurnId: R2 });
    expect(world.openRequests.get()).toBe('open=PART:0001-0001+0004-0004');
  });

  it('a call is not answered: the captured wire holds no call', async () => {
    const world = createS704ProofWorld();
    const answer = await world.fetch(OPEN, { method: 'POST', body: JSON.stringify({ commandId: COMMAND, sessionId: SESSION, callId: CALL }) });
    expect(answer.status).toBe(404);
  });
});
