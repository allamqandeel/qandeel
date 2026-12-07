import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { capabilityStates, unknownCapabilityStates } from '../capabilities/qandeel-capability-catalogue';
import type { ReplyIntentsRepository } from './reply-intents.repository';
import { ReplyIntentsService } from './reply-intents.service';

/** RECOVERY-01 Task 9 — the capability truth is fail-soft and never AVAILABLE by default; recording is best effort. */
describe('ReplyIntentsService', () => {
  const USER = '11111111-1111-4111-8111-111111111111';
  const TURN = '22222222-2222-4222-8222-222222222222';
  const SESSION = '33333333-3333-4333-8333-333333333333';
  const gates = { shared_invitation: true, shared_birth: true, replay_creation: true, voice_notes: false, live_call: false, introductions: false, public_entry: true };
  const open = capabilityStates({ sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: false, liveCall: false, introductions: false, publicEntry: true });

  function service(overrides: Partial<Record<keyof ReplyIntentsRepository, jest.Mock>> = {}) {
    const repository = {
      availability: jest.fn().mockResolvedValue([gates]),
      record: jest.fn().mockResolvedValue([{ outcome: 'RECORDED', action_kind: 'OPEN_MY_WORLD', action_params: {}, action_state: 'PROPOSED', preference_outcomes: [] }]),
      list: jest.fn().mockResolvedValue([]),
      open: jest.fn(),
      dismiss: jest.fn(),
      ...overrides,
    };
    return { repository, intents: new ReplyIntentsService(repository as unknown as ReplyIntentsRepository) };
  }

  it('reads the gates into capability states', async () => {
    expect(await service().intents.capabilities('token')).toEqual(open);
  });

  it('an unreadable or malformed availability is UNKNOWN, never AVAILABLE, and never throws', async () => {
    for (const answer of [Promise.reject(new Error('down')), Promise.resolve([]), Promise.resolve([{ ...gates, public_entry: 'yes' }]), Promise.resolve([gates, gates])]) {
      answer.catch(() => undefined);
      const { intents } = service({ availability: jest.fn().mockReturnValue(answer) });
      expect(await intents.capabilities('token')).toEqual(unknownCapabilityStates());
    }
  });

  it('records only what validates, and nothing on a GUIDED turn', async () => {
    const { repository, intents } = service();
    const raw = { action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [{ field: 'HUMOUR', value: 'DECLINED' }, { field: 'TONE', value: 'X' }] };
    expect(await intents.record(USER, TURN, raw, open, false)).toEqual({ action: { kind: 'OPEN_MY_WORLD', params: {}, state: 'PROPOSED' }, preferences: [] });
    expect(repository.record).toHaveBeenCalledWith(USER, TURN, { kind: 'OPEN_MY_WORLD', params: {} }, [{ field: 'HUMOUR', value: 'DECLINED' }]);
    repository.record.mockClear();
    expect(await intents.record(USER, TURN, raw, open, true)).toBeUndefined();
    expect(await intents.record(USER, TURN, { action: { kind: 'SHARED_WORLD_INVITE', fields: {} }, preferences: [] }, unknownCapabilityStates(), false)).toBeUndefined();
    expect(repository.record).not.toHaveBeenCalled();
  });

  it('a failed or refused write is never shown', async () => {
    const raw = { action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [] };
    for (const answer of [Promise.reject(new Error('down')), Promise.resolve([{ outcome: 'SOURCE_NOT_READY' }]), Promise.resolve([{ outcome: 'RECORDED', action_kind: 'DROP_TABLE', action_params: {}, action_state: 'PROPOSED', preference_outcomes: [] }])]) {
      answer.catch(() => undefined);
      expect(await service({ record: jest.fn().mockReturnValue(answer) }).intents.record(USER, TURN, raw, open, false)).toBeUndefined();
    }
  });

  it('opens with what to open; a closed capability, a dismissal and an unknown action say so', async () => {
    const opened = { outcome: 'OPENED', action_kind: 'REPLAY', action_params: { part: 'recent', exchanges: 2 }, session_id: SESSION, replay_first_turn_id: TURN, replay_last_turn_id: TURN };
    expect(await service({ open: jest.fn().mockResolvedValue([opened]) }).intents.open('token', TURN))
      .toEqual({ outcome: 'OPENED', kind: 'REPLAY', params: { part: 'recent', exchanges: 2 }, sessionId: SESSION, range: { firstTurnId: TURN, lastTurnId: TURN } });
    expect(await service({ open: jest.fn().mockResolvedValue([{ outcome: 'NOT_AVAILABLE_NOW' }]) }).intents.open('token', TURN)).toEqual({ outcome: 'NOT_AVAILABLE_NOW' });
    expect(await service({ open: jest.fn().mockResolvedValue([{ outcome: 'DISMISSED' }]) }).intents.open('token', TURN)).toEqual({ outcome: 'DISMISSED' });
    await expect(service({ open: jest.fn().mockResolvedValue([{ outcome: 'UNAVAILABLE' }]) }).intents.open('token', TURN)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service({ open: jest.fn().mockResolvedValue([{ ...opened, action_kind: 'RUN_SQL' }]) }).intents.open('token', TURN)).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(service().intents.open('token', 'not-a-uuid')).rejects.toThrow('Unknown action.');
  });

  it('lists only well-formed rows of the asked exchanges', async () => {
    const row = { source_turn_id: TURN, action_kind: null, action_params: null, action_state: null, preference_outcomes: [{ field: 'HUMOUR', value: 'WELCOME', outcome: 'SAVED' }] };
    const other = { ...row, source_turn_id: SESSION };
    const listed = await service({ list: jest.fn().mockResolvedValue([row, other]) }).intents.list('token', [TURN]);
    expect([...listed.entries()]).toEqual([[TURN, { action: null, preferences: [{ field: 'HUMOUR', value: 'WELCOME', outcome: 'SAVED' }] }]]);
    expect((await service({ list: jest.fn().mockRejectedValue(new Error('down')) }).intents.list('token', [TURN])).size).toBe(0);
  });
});
