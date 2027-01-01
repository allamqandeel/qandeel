import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConversationRepository } from './conversation.repository';
import { ConversationService } from './conversation.service';
import { DataApiError } from './supabase-data-api.service';

// R3 WP2 (AM-07): WP4-A's two readers reach the phone as the database answers them, for the caller alone.
const SESSION = '11111111-1111-4111-8111-111111111111'; const READING = '22222222-2222-4222-8222-222222222222';
const word = { session_id: SESSION, session_position: 3, said: 'my words', said_at: '2026-12-01T10:00:00Z', this_conversation: false };

function served(answer: () => unknown) {
  const calls: { token: string; path: string; body: unknown }[] = [];
  const dataApi = { request: async (token: string, path: string, init: { body: string }) => { calls.push({ token, path, body: JSON.parse(init.body) }); return answer(); } };
  const service = Object.create(ConversationService.prototype) as ConversationService;
  Object.assign(service, { repository: new ConversationRepository(dataApi as never, undefined as never, undefined as never) });
  return { service, calls };
}

describe('the words behind a Reading, and what is not clear yet', () => {
  it('asks the owner-scoped readers with the caller\'s own token and hands their answer on unchanged', async () => {
    const { service, calls } = served(() => [word]);
    await expect(service.readingWords('u', 'token', SESSION, READING, '7')).resolves.toEqual([word]);
    await service.openMatters('u', 'token');
    expect(calls).toEqual([
      { token: 'token', path: 'rpc/get_my_reading_words_v1', body: { p_session_id: SESSION, p_tc: 7, p_reading_id: READING } },
      { token: 'token', path: 'rpc/get_my_open_matters_v1', body: {} },
    ]);
  });
  it('refuses what is not a moment or an identity before anything is read', async () => {
    const { service, calls } = served(() => []);
    for (const tc of [undefined, '0', '-1', 'x', '1.5']) await expect(service.readingWords('u', 't', SESSION, READING, tc)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.readingWords('u', 't', SESSION, 'nope', '1')).rejects.toBeInstanceOf(NotFoundException);
    expect(calls).toEqual([]);
  });
  it('a refusal of the database is not found, never another person\'s words', async () => {
    const { service } = served(() => { throw new DataApiError(403); });
    await expect(service.readingWords('u', 't', SESSION, READING, '1')).rejects.toBeInstanceOf(NotFoundException);
  });
});
