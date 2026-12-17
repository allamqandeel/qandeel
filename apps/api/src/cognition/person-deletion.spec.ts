import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { CognitionGateService } from './cognition-gate.service';
import { PersonDeletionController } from './person-deletion.controller';
import { PersonDeletionService } from './person-deletion.service';
import { ConversationService } from '../conversation/conversation.service';

const U = '11111111-1111-4111-8111-111111111111';
const T = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const api = (impl: (name: string, body: Record<string, unknown>) => unknown) => ({ rpc: jest.fn(async (name: string, body: Record<string, unknown>) => impl(name, body)) });

describe('INTEL-SEMANTIC-REVIEW-01 (0247) the person\'s own deletion of a topic, a Reading, a conversation', () => {
  it('sends ONE command for the caller (never the request) with the database kind of each target', async () => {
    for (const [target, kind] of [['topics', 'THREAD'], ['readings', 'READING'], ['conversations', 'SESSION']] as const) {
      const rpc = api(() => [{ outcome: 'DELETED' }]);
      await expect(new PersonDeletionService(rpc as never).delete(U, target, T, { commandId: C })).resolves.toEqual({ outcome: 'DELETED' });
      expect(rpc.rpc).toHaveBeenCalledTimes(1);
      expect(rpc.rpc).toHaveBeenCalledWith('server_delete_my_cognitive_subject_v1', { p_user_id: U, p_command_id: C, p_subject_kind: kind, p_subject_id: T });
    }
  });

  it('is idempotent: a repeat answers 200 (DELETED / ALREADY_DELETED), never a second act', async () => {
    const rpc = api(() => [{ outcome: 'ALREADY_DELETED' }]);
    await expect(new PersonDeletionService(rpc as never).delete(U, 'topics', T, { commandId: C })).resolves.toEqual({ outcome: 'ALREADY_DELETED' });
  });

  it('DEFAULT-DENY: another person\'s id is the same 404 as an unknown id; a malformed id is 404 without a database call', async () => {
    const rpc = api(() => [{ outcome: 'NOT_FOUND' }]);
    const error = await new PersonDeletionService(rpc as never).delete(U, 'conversations', T, { commandId: C }).catch((e) => e);
    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toEqual({ outcome: 'NOT_FOUND' });
    const untouched = api(() => [{ outcome: 'DELETED' }]);
    await expect(new PersonDeletionService(untouched as never).delete(U, 'topics', 'not-a-uuid', { commandId: C })).rejects.toBeInstanceOf(NotFoundException);
    expect(untouched.rpc).not.toHaveBeenCalled();
  });

  it('refuses a malformed body (400) before the database; a conflicting command is 400; an outage or a lock wait is 503', async () => {
    const untouched = api(() => [{ outcome: 'DELETED' }]);
    for (const body of [undefined, null, [], {}, { commandId: 'x' }, { commandId: C, userId: U }]) {
      await expect(new PersonDeletionService(untouched as never).delete(U, 'readings', T, body)).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(untouched.rpc).not.toHaveBeenCalled();
    await expect(new PersonDeletionService(api(() => [{ outcome: 'COMMAND_CONFLICT' }]) as never).delete(U, 'readings', T, { commandId: C }))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(new PersonDeletionService(api(() => { throw new Error('55P03'); }) as never).delete(U, 'readings', T, { commandId: C }))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(new PersonDeletionService(api(() => [{ outcome: 'SOMETHING_ELSE' }]) as never).delete(U, 'readings', T, { commandId: C }))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('the routes: guarded, POST, under /understanding/deletions', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, PersonDeletionController)).toEqual([SupabaseAuthGuard]);
    expect(Reflect.getMetadata(PATH_METADATA, PersonDeletionController)).toBe('understanding/deletions');
    const proto = PersonDeletionController.prototype as unknown as Record<string, () => unknown>;
    expect(['topic', 'reading', 'conversation'].map((m) => [Reflect.getMetadata(PATH_METADATA, proto[m]), Reflect.getMetadata(METHOD_METADATA, proto[m])]))
      .toEqual([['topics/:topicId', RequestMethod.POST], ['readings/:readingId', RequestMethod.POST], ['conversations/:conversationId', RequestMethod.POST]]);
  });

  it('the controller passes the authenticated caller, never anything of the request body, as the person', async () => {
    const service = { delete: jest.fn(async () => ({ outcome: 'DELETED' })) };
    const controller = new PersonDeletionController(service as never);
    await controller.conversation({ authenticatedUser: { userId: U } } as never, T, { commandId: C });
    expect(service.delete).toHaveBeenCalledWith(U, 'conversations', T, { commandId: C });
  });
});

describe('INTEL-SEMANTIC-REVIEW-01 (0247) a deleted conversation is gone from resume / history / new turns at once', () => {
  const session = { id: T, user_id: U, status: 'ACTIVE', channel: 'TEXT' };
  const build = (filtered: string[] | Error, withGate = true) => {
    const repository = { findSession: jest.fn(async () => session) };
    const correlation = { bindCanonical: jest.fn() };
    const rpc = api(() => { if (filtered instanceof Error) throw filtered; return filtered.map((subject_id) => ({ subject_id })); });
    const gate = new CognitionGateService(rpc as never);
    const service = new ConversationService(repository as never, {} as never, correlation as never, {} as never, {} as never, undefined, undefined,
      withGate ? gate : undefined);
    return { service, rpc };
  };

  it('a conversation barred by the person\'s deletion is 404, as an unknown one', async () => {
    const { service, rpc } = build([]);
    await expect(service.resumeSession(U, 'token', T)).rejects.toBeInstanceOf(NotFoundException);
    expect(rpc.rpc).toHaveBeenCalledWith('server_cognition_suppression_filter_v1', { p_user_id: U, p_subject_kind: 'SESSION', p_subject_ids: [T] });
  });

  it('a conversation not deleted opens as before', async () => {
    await expect(build([T]).service.resumeSession(U, 'token', T)).resolves.toBe(session);
  });

  it('an unanswerable filter is an error, never shown as a deletion (404)', async () => {
    const error = await build(new Error('down')).service.resumeSession(U, 'token', T).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(NotFoundException);
  });

  it('NEGATIVE CONTROL: without the gate the deleted conversation would still open', async () => {
    await expect(build([], false).service.resumeSession(U, 'token', T)).resolves.toBe(session);
  });
});
