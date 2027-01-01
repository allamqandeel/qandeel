import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { capabilityStates, unknownCapabilityStates } from '../capabilities/andeel-capability-catalogue';
import type { ReplyIntentsRepository } from './reply-intents.repository';
import { ReplyIntentsService } from './reply-intents.service';

/** RECOVERY-01 Task 9 — the capability truth is fail-soft and never AVAILABLE by default; recording is best effort. */
describe('ReplyIntentsService', () => {
  const USER = '11111111-1111-4111-8111-111111111111';
  const TURN = '22222222-2222-4222-8222-222222222222';
  const SESSION = '33333333-3333-4333-8333-333333333333';
  const OTHER = '44444444-4444-4444-8444-444444444444';
  const COMMAND = '55555555-5555-4555-8555-555555555555';
  const gates = { shared_invitation: true, shared_birth: true, replay_creation: true, voice_notes: false, live_call: false, introductions: false, public_entry: true };
  const open = capabilityStates({ sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: false, liveCall: false, introductions: false, publicEntry: true });
  const said = (field: string, value: string, words = 'من غير هزار') => ({ field, value, said: words });

  function service(overrides: Partial<Record<keyof ReplyIntentsRepository, jest.Mock>> = {}) {
    const repository = {
      availability: jest.fn().mockResolvedValue([{ ...gates, topics: ['مشروع التطبيق', 'التكلفة'] }]),
      record: jest.fn().mockResolvedValue([{ outcome: 'RECORDED', action_kind: 'OPEN_MY_WORLD', action_params: {}, action_state: 'PROPOSED', resolution: null, preference_outcomes: [] }]),
      list: jest.fn().mockResolvedValue([]),
      open: jest.fn(),
      dismiss: jest.fn(),
      bindPreparedWorld: jest.fn().mockResolvedValue([{ outcome: 'BOUND' }]),
      listPreparedWorlds: jest.fn().mockResolvedValue([]),
      settlePreparedWorld: jest.fn().mockResolvedValue([{ outcome: 'SETTLED' }]),
      confirmPreferences: jest.fn(),
      dismissPreferences: jest.fn(),
      ...overrides,
    };
    return { repository, intents: new ReplyIntentsService(repository as unknown as ReplyIntentsRepository) };
  }

  it('reads the gates into capability states, and this conversation\'s topics', async () => {
    const { repository, intents } = service();
    expect(await intents.capabilities('token', SESSION)).toEqual({ states: open, topics: ['مشروع التطبيق', 'التكلفة'] });
    expect(repository.availability).toHaveBeenCalledWith('token', SESSION);
    // Malformed topics name none; the gates still stand.
    const malformed = service({ availability: jest.fn().mockResolvedValue([{ ...gates, topics: [7] }]) });
    expect(await malformed.intents.capabilities('token', SESSION)).toEqual({ states: open, topics: [] });
  });

  it('an unreadable or malformed availability is UNKNOWN, never AVAILABLE, names no topic, and never throws', async () => {
    for (const answer of [Promise.reject(new Error('down')), Promise.resolve([]), Promise.resolve([{ ...gates, public_entry: 'yes' }]), Promise.resolve([gates, gates])]) {
      answer.catch(() => undefined);
      const { intents } = service({ availability: jest.fn().mockReturnValue(answer) });
      expect(await intents.capabilities('token', SESSION)).toEqual({ states: unknownCapabilityStates(), topics: [] });
    }
  });

  it('records only what validates, against the version the TURN read, and nothing on a GUIDED turn', async () => {
    const { repository, intents } = service();
    const raw = { action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [said('HUMOUR', 'DECLINED'), said('TONE', 'X')] };
    expect(await intents.record(USER, TURN, raw, open, false, 7)).toEqual({ outcome: 'RECORDED',
      view: { action: { kind: 'OPEN_MY_WORLD', params: {}, state: 'PROPOSED', resolution: null }, preferences: [] } });
    expect(repository.record).toHaveBeenCalledWith(USER, TURN, { kind: 'OPEN_MY_WORLD', params: {} }, [said('HUMOUR', 'DECLINED')], 7, true);
    repository.record.mockClear();
    expect(await intents.record(USER, TURN, raw, open, true, 7)).toEqual({ outcome: 'NONE' });
    expect(await intents.record(USER, TURN, { action: null, preferences: [said('TONE', 'X')] }, open, false, 0)).toEqual({ outcome: 'NONE' });
    expect(repository.record).not.toHaveBeenCalled();
  });

  it('v1.2 (FIX-5): an action the reply tried to prepare and could not is recorded and shown as NOT prepared', async () => {
    const notPreparedRow = { outcome: 'RECORDED', action_kind: null, action_params: null, action_state: null, resolution: null, preference_outcomes: [], action_not_prepared: true };
    const { repository, intents } = service({ record: jest.fn().mockResolvedValue([notPreparedRow]) });
    // A capability that is not available now, and a marker the parser could not use: both are attempts.
    for (const raw of [{ action: { kind: 'SHARED_WORLD_INVITE', fields: {} }, preferences: [] }, { action: null, preferences: [], rejectedActions: 1 }]) {
      expect(await intents.record(USER, TURN, raw, unknownCapabilityStates(), false, 0)).toEqual({ outcome: 'RECORDED', view: { action: null, preferences: [], notPrepared: true } });
      expect(repository.record).toHaveBeenLastCalledWith(USER, TURN, null, [], 0, true);
    }
    // A Safety GUIDED turn says nothing of an attempt.
    expect(await intents.record(USER, TURN, { action: null, preferences: [], rejectedActions: 1 }, open, true, 0)).toEqual({ outcome: 'NONE' });
    // The record failing: an attempted action is shown as NOT prepared — never as prepared — and preferences are not shown.
    const failing = service({ record: jest.fn().mockRejectedValue(new Error('down')) }).intents;
    expect(await failing.record(USER, TURN, { action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [] }, open, false, 0))
      .toEqual({ outcome: 'FAILED', view: { action: null, preferences: [], notPrepared: true } });
    expect(await failing.record(USER, TURN, { action: null, preferences: [said('HUMOUR', 'DECLINED')] }, open, false, 0)).toEqual({ outcome: 'FAILED' });
    // A row claiming both an action and "not prepared" is malformed, never shown as either.
    const both = service({ record: jest.fn().mockResolvedValue([{ ...notPreparedRow, action_kind: 'OPEN_MY_WORLD', action_params: {}, action_state: 'PROPOSED' }]) }).intents;
    expect(await both.record(USER, TURN, { action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [] }, open, false, 0))
      .toEqual({ outcome: 'FAILED', view: { action: null, preferences: [], notPrepared: true } });
  });

  it('v1.2 (FIX-1): proposals are confirmed or set aside by the person; what each did is the server\'s answer', async () => {
    const confirmed = [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'SAVED' }, { field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'STALE' }];
    const { repository, intents } = service({ confirmPreferences: jest.fn().mockResolvedValue([{ outcome: 'CONFIRMED', preference_outcomes: confirmed }]) });
    expect(await intents.confirmPreferences('token', TURN)).toEqual({ outcome: 'CONFIRMED', preferences: confirmed });
    expect(repository.confirmPreferences).toHaveBeenCalledWith('token', TURN);
    const settled = [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'DISMISSED' }];
    expect(await service({ dismissPreferences: jest.fn().mockResolvedValue([{ outcome: 'DISMISSED', preference_outcomes: settled }]) }).intents
      .dismissPreferences('token', TURN)).toEqual({ outcome: 'DISMISSED', preferences: settled });
    expect(await service({ confirmPreferences: jest.fn().mockResolvedValue([{ outcome: 'ALREADY_SETTLED', preference_outcomes: settled }]) }).intents
      .confirmPreferences('token', TURN)).toEqual({ outcome: 'ALREADY_SETTLED', preferences: settled });
    await expect(service({ confirmPreferences: jest.fn().mockResolvedValue([{ outcome: 'UNAVAILABLE', preference_outcomes: null }]) }).intents
      .confirmPreferences('token', TURN)).rejects.toBeInstanceOf(NotFoundException);
    for (const broken of [[{ outcome: 'DISMISSED', preference_outcomes: settled }], [{ outcome: 'CONFIRMED', preference_outcomes: [{ field: 'HUMOUR', value: 'X', outcome: 'APPLIED' }] }], []]) {
      await expect(service({ confirmPreferences: jest.fn().mockResolvedValue(broken) }).intents.confirmPreferences('token', TURN))
        .rejects.toBeInstanceOf(ServiceUnavailableException);
    }
    await expect(service({ confirmPreferences: jest.fn().mockRejectedValue(new Error('down')) }).intents.confirmPreferences('token', TURN))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(intents.confirmPreferences('token', 'not-a-uuid')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('shows the writer\'s outcomes as they are: UNGROUNDED changes nothing, a proposal waits; an UNRESOLVED part stays one', async () => {
    const row = { outcome: 'RECORDED', action_kind: 'VIDEO_EXPORT', action_params: { part: 'topic', topic: 'المشروع' }, action_state: 'PROPOSED', resolution: 'UNRESOLVED',
      preference_outcomes: [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'UNGROUNDED' }, { field: 'HUMOUR', value: 'DECLINED', outcome: 'PROPOSED' }],
      action_not_prepared: false };
    const raw = { action: { kind: 'VIDEO_EXPORT', fields: { part: 'topic', topic: 'المشروع' } }, preferences: [said('REPLY_LENGTH', 'ALWAYS_BRIEF'), said('HUMOUR', 'DECLINED')] };
    expect(await service({ record: jest.fn().mockResolvedValue([row]) }).intents.record(USER, TURN, raw, open, false, 2)).toEqual({ outcome: 'RECORDED', view: {
      action: { kind: 'VIDEO_EXPORT', params: { part: 'topic', topic: 'المشروع' }, state: 'PROPOSED', resolution: 'UNRESOLVED' },
      preferences: [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'UNGROUNDED' }, { field: 'HUMOUR', value: 'DECLINED', outcome: 'PROPOSED' }],
    } });
  });

  it('a failed or refused write is never shown as prepared (v1.2: it is shown as not prepared)', async () => {
    const raw = { action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [] };
    for (const answer of [Promise.reject(new Error('down')), Promise.resolve([{ outcome: 'SOURCE_NOT_READY' }]),
      Promise.resolve([{ outcome: 'RECORDED', action_kind: 'DROP_TABLE', action_params: {}, action_state: 'PROPOSED', resolution: null, preference_outcomes: [] }]),
      Promise.resolve([{ outcome: 'RECORDED', action_kind: 'OPEN_MY_WORLD', action_params: {}, action_state: 'PROPOSED', resolution: 'GUESSED', preference_outcomes: [] }])]) {
      answer.catch(() => undefined);
      expect(await service({ record: jest.fn().mockReturnValue(answer) }).intents.record(USER, TURN, raw, open, false, 0))
        .toEqual({ outcome: 'FAILED', view: { action: null, preferences: [], notPrepared: true } });
    }
  });

  it('opens with what to open and where, as the server resolved it; a closed capability, a dismissal and an unknown action say so', async () => {
    const opened = { outcome: 'OPENED', action_kind: 'REPLAY', action_params: { part: 'recent', exchanges: 2 }, session_id: SESSION, target_session_id: SESSION,
      target_sp: null, target_thread_id: null, replay_first_turn_id: TURN, replay_last_turn_id: COMMAND, resolution: 'RESOLVED', replay_parts: [{ first: TURN, last: TURN }, { first: OTHER, last: COMMAND }] };
    expect(await service({ open: jest.fn().mockResolvedValue([opened]) }).intents.open('token', TURN)).toEqual({ outcome: 'OPENED', kind: 'REPLAY',
      params: { part: 'recent', exchanges: 2 }, sessionId: SESSION, resolution: 'RESOLVED', targetSessionId: SESSION, targetPosition: null, topicId: null,
      parts: [{ firstTurnId: TURN, lastTurnId: TURN }, { firstTurnId: OTHER, lastTurnId: COMMAND }] });
    const topic = { ...opened, action_kind: 'OPEN_TOPIC', action_params: { topic: 'التكلفة' }, target_session_id: OTHER, target_sp: 4, target_thread_id: COMMAND,
      replay_first_turn_id: null, replay_last_turn_id: null, replay_parts: null };
    expect(await service({ open: jest.fn().mockResolvedValue([topic]) }).intents.open('token', TURN)).toEqual(expect.objectContaining({
      kind: 'OPEN_TOPIC', targetSessionId: OTHER, targetPosition: 4, topicId: COMMAND, parts: null }));
    expect(await service({ open: jest.fn().mockResolvedValue([{ outcome: 'NOT_AVAILABLE_NOW' }]) }).intents.open('token', TURN)).toEqual({ outcome: 'NOT_AVAILABLE_NOW' });
    expect(await service({ open: jest.fn().mockResolvedValue([{ outcome: 'DISMISSED' }]) }).intents.open('token', TURN)).toEqual({ outcome: 'DISMISSED' });
    await expect(service({ open: jest.fn().mockResolvedValue([{ outcome: 'UNAVAILABLE' }]) }).intents.open('token', TURN)).rejects.toBeInstanceOf(NotFoundException);
    for (const broken of [{ ...opened, action_kind: 'RUN_SQL' }, { ...opened, target_session_id: 'x' }, { ...opened, replay_parts: [] }, { ...opened, replay_parts: [{ first: TURN, last: null }] }, { ...opened, replay_parts: { first: TURN, last: TURN } },
      { ...opened, target_sp: -1 }, { ...opened, resolution: 'MAYBE' }]) {
      await expect(service({ open: jest.fn().mockResolvedValue([broken]) }).intents.open('token', TURN)).rejects.toBeInstanceOf(ServiceUnavailableException);
    }
    await expect(service().intents.open('token', 'not-a-uuid')).rejects.toThrow('Unknown action.');
  });

  it('lists only well-formed rows of the asked exchanges', async () => {
    const row = { source_turn_id: TURN, action_kind: null, action_params: null, action_state: null, resolution: null, preference_outcomes: [{ field: 'HUMOUR', value: 'WELCOME', outcome: 'SAVED' }] };
    const other = { ...row, source_turn_id: SESSION };
    const listed = await service({ list: jest.fn().mockResolvedValue([row, other]) }).intents.list('token', [TURN]);
    expect([...listed.entries()]).toEqual([[TURN, { action: null, preferences: [{ field: 'HUMOUR', value: 'WELCOME', outcome: 'SAVED' }] }]]);
    expect((await service({ list: jest.fn().mockRejectedValue(new Error('down')) }).intents.list('token', [TURN])).size).toBe(0);
  });

  it('keeps the edited Shared World suggestion with the invitation command, validated; nothing else', async () => {
    const { repository, intents } = service();
    expect(await intents.bindPreparedWorld('token', TURN, { commandId: COMMAND, name: ' بيتنا ', purpose: '' })).toEqual({ outcome: 'BOUND' });
    expect(repository.bindPreparedWorld).toHaveBeenCalledWith('token', TURN, COMMAND, 'بيتنا', null);
    for (const body of [null, {}, { commandId: 'x', name: 'a' }, { commandId: COMMAND }, { commandId: COMMAND, name: 'ا'.repeat(81) },
      { commandId: COMMAND, purpose: 'a'.repeat(501) }, { commandId: COMMAND, name: 7 }, { commandId: COMMAND, name: 'a\u0007' }]) {
      await expect(intents.bindPreparedWorld('token', TURN, body)).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(service({ bindPreparedWorld: jest.fn().mockResolvedValue([{ outcome: 'UNAVAILABLE' }]) }).intents
      .bindPreparedWorld('token', TURN, { commandId: COMMAND, name: 'a' })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lists the kept suggestions WAITING or READY in their World, and settles them once', async () => {
    const rows = [{ source_turn_id: TURN, name: 'بيتنا', purpose: null, world_id: null }, { source_turn_id: SESSION, name: null, purpose: 'غرض', world_id: OTHER }];
    expect(await service({ listPreparedWorlds: jest.fn().mockResolvedValue(rows) }).intents.preparedWorlds('token')).toEqual([
      { sourceTurnId: TURN, name: 'بيتنا', purpose: null, worldId: null }, { sourceTurnId: SESSION, name: null, purpose: 'غرض', worldId: OTHER }]);
    await expect(service({ listPreparedWorlds: jest.fn().mockResolvedValue([{ ...rows[0], world_id: 'x' }]) }).intents.preparedWorlds('token'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    const { repository, intents } = service();
    expect(await intents.settlePreparedWorld('token', TURN, { outcome: 'USED' })).toEqual({ outcome: 'SETTLED' });
    expect(repository.settlePreparedWorld).toHaveBeenCalledWith('token', TURN, 'USED');
    await expect(intents.settlePreparedWorld('token', TURN, { outcome: 'SENT' })).rejects.toBeInstanceOf(BadRequestException);
    expect(await service({ settlePreparedWorld: jest.fn().mockResolvedValue([{ outcome: 'ALREADY_SETTLED' }]) }).intents
      .settlePreparedWorld('token', TURN, { outcome: 'DISMISSED' })).toEqual({ outcome: 'SETTLED' });
  });
});
