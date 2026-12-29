import { personCachePurge } from '../cognition/person-cache-purge';
import type { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { UnderstandingFactsService } from './understanding-facts.service';
import { understandingFactRef } from './understanding-projection';

const USER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const COMMAND = '33333333-3333-4333-8333-333333333333';
const row = { memory_id: 'a1a1a1a1-0000-4000-8000-000000000001', type: 'GOAL', content: 'أتعلم العزف على العود.', importance: 0.7, expires_at: null as string | null };
const REF = understandingFactRef(USER, row.memory_id);

describe('UnderstandingFactsService (0321)', () => {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  let outcome: unknown; let rows: unknown;
  const service = new UnderstandingFactsService({ rpc: async (fn: string, args: Record<string, unknown>) => {
    calls.push({ fn, args }); if (outcome instanceof Error) throw outcome; return fn === 'server_owner_facts_v1' ? rows : outcome;
  } } as unknown as SupabaseServiceRoleApiService);
  const purge = jest.spyOn(personCachePurge, 'purgePerson');
  beforeEach(() => { calls.length = 0; outcome = 'CORRECTED'; rows = [row]; purge.mockClear(); });
  const status = (work: Promise<unknown>) => work.then(() => 200, (e: { getStatus(): number }) => e.getStatus());

  it('lists the words and an opaque reference, and nothing else', async () => {
    expect(await service.list(USER)).toEqual({ facts: [{ ref: REF, text: row.content }] });
    expect(calls).toEqual([{ fn: 'server_owner_facts_v1', args: { p_user_id: USER } }]);
  });

  it('writes the words as they were typed, as the same fact with a new value, and drops what this process holds', async () => {
    expect(await service.correct(USER, REF, { commandId: COMMAND, text: '  أتعلم العزف\nعلى القانون ' })).toEqual({ corrected: true });
    expect(calls[1]).toEqual({ fn: 'server_correct_memory_v1', args: expect.objectContaining({
      p_user_id: USER, p_command_id: COMMAND, p_memory_id: row.memory_id, p_type: 'GOAL', p_content: 'أتعلم العزف على القانون', p_importance: 0.7, p_expires_at: null }) });
    expect(purge).toHaveBeenCalledWith(USER);
  });

  it('keeps an end that is still ahead, and drops one that has passed', async () => {
    const ahead = new Date(Date.now() + 86_400_000).toISOString();
    rows = [{ ...row, expires_at: ahead }]; await service.correct(USER, REF, { commandId: COMMAND, text: 'x y' }); expect(calls[1]!.args.p_expires_at).toBe(ahead);
    calls.length = 0; rows = [{ ...row, expires_at: '2020-01-01T00:00:00Z' }]; await service.correct(USER, REF, { commandId: COMMAND, text: 'x y' }); expect(calls[1]!.args.p_expires_at).toBeNull();
  });

  it('a reference that names none of this person\'s facts reaches the database as none: the same command again, or a change', async () => {
    for (const ref of [understandingFactRef(OTHER, row.memory_id), 'A'.repeat(22)]) {
      calls.length = 0; outcome = 'CHANGED'; expect(await status(service.correct(USER, ref, { commandId: COMMAND, text: 'x y' }))).toBe(409); expect(calls[1]!.args.p_memory_id).toBeNull();
    }
    expect(purge).not.toHaveBeenCalled();
    outcome = 'CORRECTED'; rows = []; expect(await service.correct(USER, REF, { commandId: COMMAND, text: 'x y' })).toEqual({ corrected: true });
  });

  it('refuses what is not a correction before anything is read, and never keeps a password', async () => {
    for (const body of [null, {}, { commandId: COMMAND }, { commandId: 'x', text: 'a b' }, { commandId: COMMAND, text: '  ' }, { commandId: COMMAND, text: 'س'.repeat(281) }, { commandId: COMMAND, text: 'a\u0000b' },
      { commandId: COMMAND, text: 'a b', userId: OTHER }, { commandId: COMMAND, text: 'my password is hunter2hunter2' }]) expect(await status(service.correct(USER, REF, body))).toBe(400);
    expect(await status(service.correct(USER, 'nope', { commandId: COMMAND, text: 'a b' }))).toBe(404);
    expect(calls).toEqual([]);
  });

  it('a failure or an unknown answer is never a success', async () => {
    outcome = 'WHAT'; expect(await status(service.correct(USER, REF, { commandId: COMMAND, text: 'a b' }))).toBe(503);
    outcome = new Error('down'); expect(await status(service.correct(USER, REF, { commandId: COMMAND, text: 'a b' }))).toBe(503); expect(await status(service.list(USER))).toBe(503);
    expect(purge).not.toHaveBeenCalled();
  });
});
