import { DataApiError, type SupabaseDataApiService } from '../conversation/supabase-data-api.service';
import { classifyProjectionFailure, HistoricalProjectionRepository } from './historical-projection.repository';
import { projectionRow, SESSION } from './historical-projection.fixture.spec';
import { HistoricalProjectionIntegrityError, HistoricalProjectionUnavailableError } from './historical-projection.types';

const api = (request: jest.Mock) => ({ request } as unknown as SupabaseDataApiService);
const TOKEN = 'caller-access-token';

describe('the owner-scoped Layer-A read seam (cases 17-22)', () => {
  it('17. calls exactly the ONE projection RPC with the Session and TC, through the caller\'s own token, and maps the row', async () => {
    const request = jest.fn().mockResolvedValue([projectionRow()]);
    const knowledge = await new HistoricalProjectionRepository(api(request)).project(TOKEN, SESSION, 2);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe(TOKEN);
    // COSMOS E-2 Slice A (D-4): the ONE read is the additive V2 (V1 decides; V2 adds each Thread's name and origin).
    expect(request.mock.calls[0][1]).toBe('rpc/get_session_historical_projection_v2');
    expect(JSON.parse(request.mock.calls[0][2].body)).toEqual({ p_session_id: SESSION, p_tc: 2 });
    expect(knowledge.tc).toBe(2);
    expect(knowledge.readings).toHaveLength(1);
  });

  it('18. the database\'s typed refusals become typed unavailability, never UNKNOWN_AT_TC and never a projection', async () => {
    for (const code of ['HISTORICAL_COVERAGE_UNAVAILABLE', 'LIVE_HEAD_NOT_ESTABLISHED', 'HISTORICAL_BASELINE_MISSING', 'SESSION_POSITION_NOT_ADDRESSABLE'] as const) {
      const request = jest.fn().mockRejectedValue(new DataApiError(400, { databaseCode: code === 'SESSION_POSITION_NOT_ADDRESSABLE' ? '22023' : '55000', databaseMessage: code }));
      await expect(new HistoricalProjectionRepository(api(request)).project(TOKEN, SESSION, 2)).rejects.toMatchObject({ name: 'HistoricalProjectionUnavailableError', code });
    }
  });

  it('19. a Session the caller cannot see is NOT VISIBLE: FORBIDDEN, 42501, 401 and 403 all hide existence', async () => {
    for (const error of [new DataApiError(403, { databaseCode: '42501', databaseMessage: 'FORBIDDEN' }), new DataApiError(403, { databaseCode: '42501' }), new DataApiError(401), new DataApiError(403)]) {
      expect(classifyProjectionFailure(error)).toMatchObject({ code: 'SESSION_NOT_VISIBLE' });
    }
    const request = jest.fn().mockResolvedValue([]);
    await expect(new HistoricalProjectionRepository(api(request)).project(TOKEN, SESSION, 2)).rejects.toMatchObject({ code: 'SESSION_NOT_VISIBLE' });
  });

  it('20. any other transport failure is rethrown untouched: no invented refusal, no invented projection', async () => {
    expect(classifyProjectionFailure(new DataApiError(500))).toBeNull();
    expect(classifyProjectionFailure(new Error('network'))).toBeNull();
    const failure = new DataApiError(503);
    const request = jest.fn().mockRejectedValue(failure);
    await expect(new HistoricalProjectionRepository(api(request)).project(TOKEN, SESSION, 2)).rejects.toBe(failure);
  });

  it('21. a row for another Session or another TC, or a malformed row, fails closed', async () => {
    await expect(new HistoricalProjectionRepository(api(jest.fn().mockResolvedValue([projectionRow({ session_id: '99999999-9999-4999-8999-999999999999' })]))).project(TOKEN, SESSION, 2))
      .rejects.toBeInstanceOf(HistoricalProjectionUnavailableError);
    await expect(new HistoricalProjectionRepository(api(jest.fn().mockResolvedValue([projectionRow()]))).project(TOKEN, SESSION, 1))
      .rejects.toBeInstanceOf(HistoricalProjectionUnavailableError);
    await expect(new HistoricalProjectionRepository(api(jest.fn().mockResolvedValue([{ ...projectionRow(), threads: 'not-a-list' }]))).project(TOKEN, SESSION, 2))
      .rejects.toBeInstanceOf(HistoricalProjectionIntegrityError);
  });

  it('22. SP(0), a negative or a non-integer TC never reaches the database', async () => {
    const request = jest.fn();
    for (const tc of [0, -1, 1.5, Number.NaN]) {
      await expect(new HistoricalProjectionRepository(api(request)).project(TOKEN, SESSION, tc)).rejects.toMatchObject({ code: 'SESSION_POSITION_NOT_ADDRESSABLE' });
    }
    expect(request).not.toHaveBeenCalled();
  });
});

describe('COSMOS E-2 Slice C — the user-level CURRENT Personal World read (PO D-5, Option U; migration 0199)', () => {
  const row = { as_of: '2026-11-20T10:00:00.000Z', threads: [{ id: 'thread-1', home: { x: '0', y: '-3' }, name: { text: 'مديري', source: 'GROUNDING_WORDING' }, origin: { sessionId: SESSION, sp: 1 } }] };

  it('calls exactly the ONE current-world RPC through the caller\'s own token, with no Session and no TC, and maps the row', async () => {
    // MAP-RECOVERY-01 FIX-2 (0211): then the world's established relations, through the caller's own token as well.
    const request = jest.fn().mockResolvedValueOnce([row]).mockResolvedValueOnce([{ relations: [] }]);
    const world = await new HistoricalProjectionRepository(api(request)).currentPersonalWorld(TOKEN);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][0]).toBe(TOKEN);
    expect(request.mock.calls[1][1]).toBe('rpc/get_my_thread_relations_v1');
    expect(JSON.parse(request.mock.calls[1][2].body)).toEqual({ p_session_id: null, p_tc: null });
    expect(world.relations).toEqual([]);
    expect(request.mock.calls[0][0]).toBe(TOKEN);
    expect(request.mock.calls[0][1]).toBe('rpc/get_user_current_personal_world_v1');
    expect(JSON.parse(request.mock.calls[0][2].body)).toEqual({});
    expect(world.asOf).toBe('2026-11-20T10:00:00.000Z');
    expect(world.threads).toEqual([{ id: 'thread-1', home: { x: '0', y: '-3' }, name: { text: 'مديري', source: 'GROUNDING_WORDING' }, origin: { sessionId: SESSION, sp: 1 } }]);
  });

  it('a refused caller is NOT VISIBLE; an empty world is one row with no Threads; a malformed or duplicated row fails closed', async () => {
    const refused = jest.fn().mockRejectedValue(new DataApiError(403, { databaseCode: '42501', databaseMessage: 'FORBIDDEN' }));
    await expect(new HistoricalProjectionRepository(api(refused)).currentPersonalWorld(TOKEN)).rejects.toMatchObject({ code: 'SESSION_NOT_VISIBLE' });
    const empty = jest.fn().mockResolvedValueOnce([{ as_of: '2026-11-20T10:00:00.000Z', threads: [] }]).mockResolvedValueOnce([{ relations: [] }]);
    await expect(new HistoricalProjectionRepository(api(empty)).currentPersonalWorld(TOKEN)).resolves.toEqual({ asOf: '2026-11-20T10:00:00.000Z', threads: [], relations: [] });
    const noRow = jest.fn().mockResolvedValue([]);
    await expect(new HistoricalProjectionRepository(api(noRow)).currentPersonalWorld(TOKEN)).rejects.toMatchObject({ code: 'SESSION_NOT_VISIBLE' });
    const twice = jest.fn().mockResolvedValue([{ ...row, threads: [row.threads[0], row.threads[0]] }]);
    await expect(new HistoricalProjectionRepository(api(twice)).currentPersonalWorld(TOKEN)).rejects.toBeInstanceOf(HistoricalProjectionIntegrityError);
    const lifecycle = jest.fn().mockResolvedValue([{ ...row, threads: [{ ...row.threads[0], sessionLifecycle: 'ACTIVE' }] }]);
    await expect(new HistoricalProjectionRepository(api(lifecycle)).currentPersonalWorld(TOKEN)).rejects.toBeInstanceOf(HistoricalProjectionIntegrityError);
    const failure = new DataApiError(503);
    const other = jest.fn().mockRejectedValue(failure);
    await expect(new HistoricalProjectionRepository(api(other)).currentPersonalWorld(TOKEN)).rejects.toBe(failure);
  });
});

describe('MAP-RECOVERY-01 FIX-2 — the established topic relations read (migration 0211)', () => {
  const [A, B, C] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'];

  it('reads the caller\'s own relations now or as known at one Session Position, through the caller\'s token, and maps them', async () => {
    const request = jest.fn().mockResolvedValue([{ relations: [{ a: A, b: B, kind: 'PART_OF' }, { a: B, b: C, kind: 'RELATED' }] }]);
    const repository = new HistoricalProjectionRepository(api(request));
    await expect(repository.relations(TOKEN, { sessionId: SESSION, tc: 4 }, [A, B, C])).resolves.toEqual([{ a: A, b: B, kind: 'PART_OF' }, { a: B, b: C, kind: 'RELATED' }]);
    expect(request.mock.calls[0][0]).toBe(TOKEN);
    expect(request.mock.calls[0][1]).toBe('rpc/get_my_thread_relations_v1');
    expect(JSON.parse(request.mock.calls[0][2].body)).toEqual({ p_session_id: SESSION, p_tc: 4 });
  });

  it.each([
    ['a topic the read did not disclose', [{ a: A, b: C, kind: 'RELATED' }]],
    ['the reverse orientation', [{ a: B, b: A, kind: 'RELATED' }]],
    ['a pair twice', [{ a: A, b: B, kind: 'RELATED' }, { a: A, b: B, kind: 'PART_OF' }]],
    ['a withdrawal', [{ a: A, b: B, kind: 'NOT_RELATED' }]],
    ['an unknown kind', [{ a: A, b: B, kind: 'NEAR' }]],
    ['an extra key', [{ a: A, b: B, kind: 'RELATED', weight: 1 }]],
    ['no list', null],
  ])('fails closed on %s, never a relation to draw', async (_label, relations) => {
    const request = jest.fn().mockResolvedValue([{ relations }]);
    await expect(new HistoricalProjectionRepository(api(request)).relations(TOKEN, null, [A, B])).rejects.toBeInstanceOf(HistoricalProjectionIntegrityError);
  });

  it('a refused caller or position is the projection\'s own refusal', async () => {
    const refused = jest.fn().mockRejectedValue(new DataApiError(403, { databaseCode: '42501', databaseMessage: 'FORBIDDEN' }));
    await expect(new HistoricalProjectionRepository(api(refused)).relations(TOKEN, { sessionId: SESSION, tc: 1 }, [])).rejects.toMatchObject({ code: 'SESSION_NOT_VISIBLE' });
    const position = jest.fn().mockRejectedValue(new DataApiError(400, { databaseCode: '22023', databaseMessage: 'SESSION_POSITION_NOT_ADDRESSABLE' }));
    await expect(new HistoricalProjectionRepository(api(position)).relations(TOKEN, { sessionId: SESSION, tc: 9 }, [])).rejects.toMatchObject({ code: 'SESSION_POSITION_NOT_ADDRESSABLE' });
  });
});

describe('SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B — the owner\'s conversations of one topic (migration 0212)', () => {
  const THREAD = '44444444-4444-4444-8444-444444444444';
  const sessionOf = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
  const rowOf = (index: number, more: boolean) => ({
    session_id: sessionOf(index), latest_sp: 3, latest_at: new Date(Date.UTC(2026, 11, 3, 12, 0, 0) - index * 60_000).toISOString(),
    title: index % 2 === 0 ? null : 'عنوان', opening: index % 3 === 0 ? null : 'كلامي الأول', covered: index % 5 !== 0, more,
  });
  const page = (from: number, count: number, more: boolean) => Array.from({ length: count }, (_, i) => rowOf(from + i, more));

  it('reads ONE page of 50 through the caller\'s own token and continues from the last row\'s own key; the last page has no next', async () => {
    const request = jest.fn().mockResolvedValueOnce(page(1, 50, true)).mockResolvedValueOnce(page(51, 7, false));
    const repository = new HistoricalProjectionRepository(api(request));
    const first = await repository.topicConversations(TOKEN, THREAD, null);
    expect(request.mock.calls[0][0]).toBe(TOKEN);
    expect(request.mock.calls[0][1]).toBe('rpc/get_my_thread_conversations_v1');
    expect(JSON.parse(request.mock.calls[0][2].body)).toEqual({ p_thread_id: THREAD, p_after_latest_at: null, p_after_session_id: null, p_limit: 50 });
    expect(first.conversations).toHaveLength(50);
    expect(first.conversations[0]).toEqual({ sessionId: sessionOf(1), latestSp: 3, latestAt: rowOf(1, true).latest_at, title: 'عنوان', opening: 'كلامي الأول', covered: true });
    expect(first.next).toEqual({ afterLatestAt: rowOf(50, true).latest_at, afterSessionId: sessionOf(50) });
    const second = await repository.topicConversations(TOKEN, THREAD, first.next);
    expect(JSON.parse(request.mock.calls[1][2].body)).toEqual({ p_thread_id: THREAD, p_after_latest_at: rowOf(50, true).latest_at, p_after_session_id: sessionOf(50), p_limit: 50 });
    expect(second.conversations.map((c) => c.sessionId)).toEqual(page(51, 7, false).map((r) => r.session_id));
    expect(second.next).toBeNull();
  });

  it('an empty page is a truthful answer (another person\'s topic answers exactly this); a refused caller is NOT VISIBLE', async () => {
    await expect(new HistoricalProjectionRepository(api(jest.fn().mockResolvedValue([]))).topicConversations(TOKEN, THREAD, null)).resolves.toEqual({ conversations: [], next: null });
    const refused = jest.fn().mockRejectedValue(new DataApiError(403, { databaseCode: '42501', databaseMessage: 'FORBIDDEN' }));
    await expect(new HistoricalProjectionRepository(api(refused)).topicConversations(TOKEN, THREAD, null)).rejects.toMatchObject({ code: 'SESSION_NOT_VISIBLE' });
    const failure = new DataApiError(400, { databaseCode: '22023', databaseMessage: 'THREAD_CONVERSATIONS_REQUEST_INVALID' });
    await expect(new HistoricalProjectionRepository(api(jest.fn().mockRejectedValue(failure))).topicConversations(TOKEN, THREAD, null)).rejects.toBe(failure);
  });

  it.each([
    ['more than one page', () => page(1, 51, true)],
    ['a conversation twice', () => [rowOf(1, false), rowOf(1, false)]],
    ['rows out of order', () => [rowOf(2, false), rowOf(1, false)]],
    ['more on a short page', () => page(1, 10, true)],
    ['more differing within a page', () => [rowOf(1, false), rowOf(2, true)]],
    ['an unknown key', () => [{ ...rowOf(1, false), statement: 'x' }]],
    ['a missing key', () => [(({ covered: _c, ...rest }) => rest)(rowOf(1, false))]],
    ['a Session Position below 1', () => [{ ...rowOf(1, false), latest_sp: 0 }]],
    ['an instant that is not one', () => [{ ...rowOf(1, false), latest_at: 'yesterday' }]],
  ])('fails closed on %s', async (_label, rows) => {
    await expect(new HistoricalProjectionRepository(api(jest.fn().mockResolvedValue(rows()))).topicConversations(TOKEN, THREAD, null))
      .rejects.toBeInstanceOf(HistoricalProjectionIntegrityError);
  });
});
