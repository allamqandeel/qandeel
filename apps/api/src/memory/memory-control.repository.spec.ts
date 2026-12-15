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
