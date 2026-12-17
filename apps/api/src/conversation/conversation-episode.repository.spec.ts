import { ConversationEpisodeRepository } from './conversation-episode.repository';

/**
 * ISR-01 WP1.2 — the repository is the database's answer, fail-closed; the rule, the mode gate and the fences themselves
 * are proven against real PostgreSQL by verify-migration-0240.
 */
const U = '11111111-1111-4111-8111-111111111111';
const S = '22222222-2222-4222-8222-222222222222';
const E1 = '33333333-3333-4333-8333-333333333333';
const E2 = '44444444-4444-4444-8444-444444444444';
const row = (episodeId: string, ordinal: number, extra: Record<string, unknown> = {}) => ({
  episode_id: episodeId, session_id: S, episode_kind: 'MESSAGE_RUN', call_id: null, ordinal, first_turn_id: episodeId, last_turn_id: episodeId,
  turn_count: 2, user_turn_count: 1, written_count: 1, voice_note_count: 0, started_at: '2026-03-02T09:00:00+00:00',
  last_activity_at: '2026-03-02T09:00:03+00:00', boundary_at: '2026-03-02T09:30:03+00:00', boundary_kind: 'SILENCE', is_open: false,
  silence_ms: 1800000, rule_version: 'EPISODE_V1', consolidation_mode: 'SHADOW', ...extra,
});
const api = (impl: (name: string, body: Record<string, unknown>) => unknown) => ({ rpc: jest.fn(async (name: string, body: Record<string, unknown>) => impl(name, body)) });

describe('ISR-01 WP1.2 ConversationEpisodeRepository', () => {
  it('read: maps the database rows in order (ids, counts and instants only), an open call included', async () => {
    const rpc = api(() => [row(E2, 2, { episode_kind: 'CALL', call_id: E2, first_turn_id: null, last_turn_id: null, turn_count: 0, user_turn_count: 0,
      written_count: 0, boundary_at: null, boundary_kind: null, is_open: true, consolidation_mode: 'ACTIVE' }), row(E1, 1)]);
    const read = await new ConversationEpisodeRepository(rpc as never).read(U, S);
    expect(rpc.rpc).toHaveBeenCalledWith('server_read_conversation_episodes_v1', { p_user_id: U, p_session_id: S });
    expect(read.map((e) => [e.ordinal, e.kind, e.isOpen, e.boundaryKind])).toEqual([[1, 'MESSAGE_RUN', false, 'SILENCE'], [2, 'CALL', true, null]]);
    expect(read[0]).toEqual({
      episodeId: E1, sessionId: S, kind: 'MESSAGE_RUN', callId: null, ordinal: 1, firstTurnId: E1, lastTurnId: E1, turnCount: 2, userTurnCount: 1,
      writtenCount: 1, voiceNoteCount: 0, startedAt: '2026-03-02T09:00:00+00:00', lastActivityAt: '2026-03-02T09:00:03+00:00',
      boundaryAt: '2026-03-02T09:30:03+00:00', boundaryKind: 'SILENCE', isOpen: false, silenceMs: 1800000, ruleVersion: 'EPISODE_V1', consolidationMode: 'SHADOW',
    });
  });

  it('read: LEGACY / HELD (the database answers nothing) gives nothing; a row of another mode, conversation or rule is never supplied', async () => {
    await expect(new ConversationEpisodeRepository(api(() => []) as never).read(U, S)).resolves.toEqual([]);
    const foreign = api(() => [row(E1, 1, { consolidation_mode: 'LEGACY' }), row(E1, 1, { consolidation_mode: 'HELD' }),
      row(E1, 1, { session_id: U }), row(E1, 1, { rule_version: 'EPISODE_V0' })]);
    await expect(new ConversationEpisodeRepository(foreign as never).read(U, S)).resolves.toEqual([]);
  });

  it('read: fail-closed - nothing when the database cannot answer; nothing asked for an invalid id', async () => {
    await expect(new ConversationEpisodeRepository(api(() => { throw new Error('down'); }) as never).read(U, S)).resolves.toEqual([]);
    const untouched = api(() => { throw new Error('must not be called'); });
    await expect(new ConversationEpisodeRepository(untouched as never).read('x', S)).resolves.toEqual([]);
    await expect(new ConversationEpisodeRepository(untouched as never).read(U, 'y')).resolves.toEqual([]);
    expect(untouched.rpc).not.toHaveBeenCalled();
  });

  it('derive: the outcome of one conversation\'s derivation; null when the database cannot answer or answers something unknown', async () => {
    const rpc = api(() => [{ outcome: 'DERIVED', kept: 2, inserted: 1, removed: 1, silence_ms: 1800000 }]);
    await expect(new ConversationEpisodeRepository(rpc as never).derive(U, S)).resolves.toEqual({ outcome: 'DERIVED', kept: 2, inserted: 1, removed: 1, silenceMs: 1800000 });
    expect(rpc.rpc).toHaveBeenCalledWith('server_derive_conversation_episodes_v1', { p_user_id: U, p_session_id: S });
    await expect(new ConversationEpisodeRepository(api(() => [{ outcome: 'NOT_FOUND', kept: 0, inserted: 0, removed: 0, silence_ms: null }]) as never).derive(U, S))
      .resolves.toEqual({ outcome: 'NOT_FOUND', kept: 0, inserted: 0, removed: 0, silenceMs: null });
    await expect(new ConversationEpisodeRepository(api(() => [{ outcome: 'SOMETHING', kept: 0, inserted: 0, removed: 0, silence_ms: null }]) as never).derive(U, S)).resolves.toBeNull();
    await expect(new ConversationEpisodeRepository(api(() => { throw new Error('down'); }) as never).derive(U, S)).resolves.toBeNull();
    const untouched = api(() => { throw new Error('must not be called'); });
    await expect(new ConversationEpisodeRepository(untouched as never).derive(U, 'y')).resolves.toBeNull();
    expect(untouched.rpc).not.toHaveBeenCalled();
  });
});
