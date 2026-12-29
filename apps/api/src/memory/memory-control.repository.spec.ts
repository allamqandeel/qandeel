import { MemoryControlRepository } from './memory-control.repository';
import type { MemoryDataApiService } from './memory-data-api.service';

// ISR-01 WP1.0 (migration 0236): the Memory control screens are the owner's own view - a deleted (suppressed) Memory is never
// listed or acted on; a paused or withdrawn consent hides nothing there (it bars use, not the person's view of their records).
describe('MemoryControlRepository and the suppression marks (ISR-01 WP1.0)', () => {
  const [a, b] = ['33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444'];
  const rows = [{ id: a, content: 'x', subject: null }, { id: b, content: 'y', subject: null }];
  const dataApi = () => ({ request: jest.fn().mockResolvedValue(rows) }) as unknown as MemoryDataApiService;

  it('lists and finds only what is not suppressed, asking the owner-view filter (never the use filter)', async () => {
    const gate = { unsuppressed: jest.fn(async (_u: string, _k: string, ids: readonly string[]) => ids.filter((x) => x !== b)), usable: jest.fn() };
    const repo = new MemoryControlRepository(dataApi(), gate as never);
    expect((await repo.listControllable('token', 'user-a')).map((r) => r.id)).toEqual([a]);
    expect((await repo.findOwned('token', 'user-a', [a, b])).map((r) => r.id)).toEqual([a]);
    expect(gate.unsuppressed).toHaveBeenCalledWith('user-a', 'MEMORY', [a, b]);
    expect(gate.usable).not.toHaveBeenCalled();
  });

  it('without the gate (a context that does not provide it) the rows are unchanged', async () => {
    expect((await new MemoryControlRepository(dataApi()).listControllable('token', 'user-a')).map((r) => r.id)).toEqual([a, b]);
  });
});

// ISR-01 Stage 5 (migration 0293): the two server commands behind a confirmation.
describe('MemoryControlRepository and the confirmation a reply opened (ISR-01 Stage 5)', () => {
  const opening = { userId: 'user-a', sourceTurnId: 'turn-a', kind: 'FORGET' as const, said: 'انساها', candidateMemoryIds: ['m-a'] };
  const repository = (rpc?: jest.Mock) => new MemoryControlRepository({} as MemoryDataApiService, undefined, rpc ? { rpc } as never : undefined);

  it('opens the question through the server command only, with exactly what it was given', async () => {
    const rpc = jest.fn().mockResolvedValue('CLARIFICATION_REQUIRED');
    await expect(repository(rpc).openConfirmation(opening)).resolves.toBe('CLARIFICATION_REQUIRED');
    await repository(rpc).openConfirmation({ ...opening, kind: 'CORRECT', wording: 'ساكن في طنطا' });
    expect(rpc.mock.calls).toEqual([
      ['server_open_memory_confirmation_v1', { p_user_id: 'user-a', p_source_turn_id: 'turn-a', p_kind: 'FORGET', p_said: 'انساها', p_candidate_memory_ids: ['m-a'], p_wording: null }],
      ['server_open_memory_confirmation_v1', { p_user_id: 'user-a', p_source_turn_id: 'turn-a', p_kind: 'CORRECT', p_said: 'انساها', p_candidate_memory_ids: ['m-a'], p_wording: 'ساكن في طنطا' }],
    ]);
  });

  // QAN-BL-INTEL-49, option A+
  it('points the question at the understanding the reply meant, and the question stands when that fails', async () => {
    const rpc = jest.fn().mockResolvedValueOnce('OPENED').mockResolvedValueOnce(true).mockResolvedValueOnce('OPENED').mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce('UNGROUNDED');
    const input = { ...opening, candidateMemoryIds: [], readingId: 'r-a' };
    expect(await repository(rpc).openConfirmation(input)).toBe('OPENED');
    expect(rpc).toHaveBeenLastCalledWith('server_point_forgetting_v1', { p_user_id: 'user-a', p_source_turn_id: 'turn-a', p_reading_id: 'r-a' });
    expect(await repository(rpc).openConfirmation(input)).toBe('OPENED');
    expect(await repository(rpc).openConfirmation(input)).toBe('UNGROUNDED');
    expect(rpc).toHaveBeenCalledTimes(5);
  });

  it('takes a forgetting for done only when the database says so', async () => {
    for (const [answer, state] of [['FOUND', 'FOUND'], ['NOT_FOUND', 'NOT_FOUND'], ['UNFINISHED', 'UNFINISHED'], [null, 'UNFINISHED'], [true, 'UNFINISHED']]) {
      expect(await repository(jest.fn().mockResolvedValue(answer)).forgettingState('user-a', 'c')).toBe(state);
    }
    expect(await repository(jest.fn().mockRejectedValue(new Error('down'))).forgettingState('user-a', 'c')).toBe('UNFINISHED');
    expect(await repository().forgettingState('user-a', 'c')).toBe('UNFINISHED');
  });

  it('without the server command nothing is opened, and nothing is claimed', () => {
    expect(() => repository().openConfirmation(opening)).toThrow('MEMORY_CONFIRMATION_UNAVAILABLE');
  });

  // 0320
  it('reads the open question whole; one that is not what it should be is an error, never a guess', async () => {
    const [command, memory] = ['c0c0c0c0-0000-4000-8000-000000000001', '3e3e3e3e-0000-4000-8000-000000000001'];
    const row = { commandId: command, kind: 'FORGET', asked: 'انساها', given: true, options: [{ number: 1, memoryId: memory, text: null }], wording: null };
    const rpc = jest.fn().mockResolvedValueOnce(row);
    expect(await repository(rpc).findOpenQuestion('user-a', 'session-a', 'turn-a')).toEqual({ commandId: command, kind: 'FORGET', askedFor: 'انساها', given: true, options: row.options, wording: null });
    expect(rpc).toHaveBeenCalledWith('server_open_memory_question_v1', { p_user_id: 'user-a', p_session_id: 'session-a', p_source_turn_id: 'turn-a' });
    expect(await repository(jest.fn().mockResolvedValue(null)).findOpenQuestion('user-a', 's', 't')).toBeNull();
    expect(await repository().findOpenQuestion('user-a', 's', 't')).toBeNull();
    for (const wrong of [{ kind: 'INSPECT' }, { given: 'yes' }, { options: [{ number: 1, memoryId: 'x', text: null }] }, { options: undefined }, { wording: 3 }]) {
      await expect(repository(jest.fn().mockResolvedValue({ ...row, ...wrong })).findOpenQuestion('user-a', 's', 't')).rejects.toThrow('MEMORY_CONTROL_OPEN_QUESTION_INTEGRITY');
    }
  });
});
