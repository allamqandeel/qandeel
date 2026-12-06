import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { ConversationController } from './conversation.controller';
import type { ConversationService } from './conversation.service';
import { PERSON_TIME_ZONE_HEADER, personTimeZone } from './person-time-zone';

// CTKL-01 (D-CTKL-05): the phone's IANA zone, validated at the edge; an invalid or absent zone is no refusal - it is dropped
// and the turn's grounded context is read in UTC, stated.
describe('D-CTKL-05 the person\'s time zone at the edge', () => {
  it('keeps a valid IANA zone (UTC included) and drops anything else', () => {
    for (const zone of ['Africa/Cairo', 'America/Los_Angeles', 'Asia/Kolkata', 'America/Argentina/Buenos_Aires', 'Etc/GMT+3', 'UTC']) expect(personTimeZone(zone)).toBe(zone);
    for (const bad of [undefined, null, 3, ['Africa/Cairo'], '', ' ', 'Mars/Olympus_Mons', 'Africa/Cairo; DROP', 'Africa/Cairo\n', 'x'.repeat(65), '../../etc/passwd']) {
      expect(personTimeZone(bad)).toBeUndefined();
    }
  });

  it('the typed turn route hands the validated header on, and nothing when it is absent or invalid; the body is untouched', async () => {
    const createTurn = jest.fn().mockResolvedValue({});
    const controller = new ConversationController({ createTurn } as unknown as ConversationService);
    const request = { headers: {}, authenticatedUser: { userId: 'user-a', accessToken: 'token-a' } } as AuthenticatedRequest;
    const body = { content: 'hello', idempotencyKey: 'k' };
    await controller.createTurn(request, 'session-1', body, 'Africa/Cairo');
    expect(createTurn).toHaveBeenLastCalledWith('user-a', 'token-a', 'session-1', body, 'Africa/Cairo');
    await controller.createTurn(request, 'session-1', body, 'Not/A_Zone');
    expect(createTurn).toHaveBeenLastCalledWith('user-a', 'token-a', 'session-1', body, undefined);
    await controller.createTurn(request, 'session-1', body);
    expect(createTurn).toHaveBeenLastCalledWith('user-a', 'token-a', 'session-1', body, undefined);
    expect(PERSON_TIME_ZONE_HEADER).toBe('x-qandeel-time-zone');
  });
});
