import { ReplyContinuityRepository } from './reply-continuity.repository';

// ISR-01 Stage 5 (0293): the database decides what is counted (verify-migration-0293.mjs); here, what is accepted from it.
describe('the shared history read of a Personal reply', () => {
  const reading = (answer: unknown) => {
    const rpc = jest.fn().mockResolvedValue(answer);
    return { rpc, repository: new ReplyContinuityRepository({ rpc } as never) };
  };
  const turn = { userId: 'user-a', sessionId: 'session-a', accessToken: 'token-a' };

  it('asks once, for the authenticated person and this conversation, in their zone; UTC without one; the token is not sent on', async () => {
    const { rpc, repository } = reading({ lastTalkedOn: '2026-12-20', knownSince: '2026-10-01', conversations: 14, outcomes: [], forgottenFrom: ['a'.repeat(64)] });
    await expect(repository.read({ ...turn, timeZone: 'Africa/Cairo' })).resolves.toEqual({ lastTalkedOn: '2026-12-20', knownSince: '2026-10-01', conversations: 14, outcomes: [], forgottenFrom: ['a'.repeat(64)] });
    await repository.read(turn);
    expect(rpc.mock.calls).toEqual([
      // Stage 6B (0308): their clock, once for as long as it stays the same, beside the read and never before the reply.
      ['server_note_time_zone_v1', { p_user_id: 'user-a', p_time_zone: 'Africa/Cairo' }],
      ['server_reply_continuity_v1', { p_user_id: 'user-a', p_session_id: 'session-a', p_time_zone: 'Africa/Cairo' }],
      ['server_reply_continuity_v1', { p_user_id: 'user-a', p_session_id: 'session-a', p_time_zone: 'UTC' }],
    ]);
  });

  it('a forgotten statement never comes back, even when the answer names it', async () => {
    const { repository } = reading({ outcomes: [{ outcome: 'FORGOTTEN', what: 'FORGOTTEN-MARK' }, { outcome: 'KEPT', what: 'a' }, { outcome: 'CORRECTED', what: 'b' }, { outcome: 'NOT_DONE', what: 'c' }, { outcome: 'NOT_FORGOTTEN', what: 'd' }] });
    const read = await repository.read(turn);
    expect(read.outcomes).toEqual([{ outcome: 'FORGOTTEN' }, { outcome: 'KEPT', what: 'a' }, { outcome: 'CORRECTED', what: 'b' }, { outcome: 'NOT_DONE', what: 'c' }, { outcome: 'NOT_FORGOTTEN', what: 'd' }]);
    expect(JSON.stringify(read)).not.toContain('FORGOTTEN-MARK');
  });

  it('Stage 6A: each requested change keeps its own state, topics and the words that asked for it', async () => {
    const changes = [{ kind: 'NOT_A_TOPIC', state: 'DONE', topics: ['العربية'], asked: 'دي مش موضوع' }, { kind: 'SEPARATE', state: 'NOT_DONE', topics: [], asked: null }];
    const read = await reading({ changes, notWorkedThrough: ['ضمهم'] }).repository.read(turn);
    expect(read.changes).toEqual([changes[0], { kind: 'SEPARATE', state: 'NOT_DONE' }]);
    expect(read.notWorkedThrough).toEqual(['ضمهم']);
  });

  it.each([
    ['nothing', null], ['no fields', {}],
    ['malformed changes', { changes: [null, { kind: 'SAME_AS' }, { kind: 'SAME_AS', state: 'MAYBE' }, { kind: 'DELETE', state: 'DONE' }], notWorkedThrough: [1, ''] }],
    ['malformed fields', { lastTalkedOn: 'yesterday', knownSince: 7, conversations: '14', outcomes: 'none' }],
    ['impossible counts', { conversations: -1 }], ['zero conversations', { conversations: 0 }], ['a fraction', { conversations: 1.5 }],
    ['unknown outcomes', { outcomes: [null, 3, { outcome: 'DELETED', what: 'x' }, { what: 'x' }] }],
  ])('leaves out what is not well formed and defaults nothing: %s', async (_name, answer) => {
    await expect(reading(answer).repository.read(turn)).resolves.toEqual({ outcomes: [], forgottenFrom: null });
  });

  it.each([[undefined], [null], ['none'], [['a']], [[7]], [['A'.repeat(64)]]])('messages a forgotten thing came from that are not well formed are UNKNOWN, never "none": %j', async (forgottenFrom) => {
    expect((await reading({ outcomes: [], forgottenFrom }).repository.read(turn)).forgottenFrom).toBeNull();
  });

  it('Stage 6B: records the clock once while it stays the same, again when it changes or was not recorded; the read never fails with it', async () => {
    const rpc = jest.fn().mockImplementation(async (name: string) => { if (name === 'server_note_time_zone_v1' && rpc.mock.calls.length < 2) throw new Error('down'); return { outcomes: [] }; });
    const repository = new ReplyContinuityRepository({ rpc } as never);
    for (const timeZone of ['Africa/Cairo', 'Africa/Cairo', 'Africa/Cairo', 'Asia/Dubai', undefined]) await expect(repository.read({ ...turn, timeZone })).resolves.toMatchObject({ outcomes: [] });
    expect(rpc.mock.calls.filter(([name]) => name === 'server_note_time_zone_v1').map(([, body]) => body.p_time_zone)).toEqual(['Africa/Cairo', 'Africa/Cairo', 'Asia/Dubai']);
  });

  it('Stage 6B: what ANDEEL began, when, and its words only when the read gives them', async () => {
    const opened = [{ at: '2026-12-24T18:00', words: 'عامل إيه؟' }, { at: '2026-12-24T19:00' }, { at: 'yesterday' }, null];
    await expect(reading({ outcomes: [], opened }).repository.read(turn)).resolves.toEqual({ outcomes: [], forgottenFrom: null, opened: opened.slice(0, 2) });
  });

  it('reads the words of the message that were heard uncertainly', async () => {
    await expect(reading({ outcomes: [], heardUnsurely: ['ونص', 7, ''] }).repository.read(turn)).resolves.toEqual({ outcomes: [], forgottenFrom: null, heardUnsurely: ['ونص'] });
  });

  it('an outcome without its words is still told', async () => {
    await expect(reading({ outcomes: [{ outcome: 'KEPT', what: '' }] }).repository.read(turn)).resolves.toEqual({ outcomes: [{ outcome: 'KEPT' }], forgottenFrom: null });
  });

  it('a read that fails is the caller\'s to leave out: it is not answered as an empty history', async () => {
    await expect(new ReplyContinuityRepository({ rpc: jest.fn().mockRejectedValue(new Error('down')) } as never).read(turn)).rejects.toThrow('down');
  });
});
