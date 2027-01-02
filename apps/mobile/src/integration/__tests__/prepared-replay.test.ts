/**
 * RECOVERY-01 Task 9 v1.1 (D-T9-2) — the prepared Replay part a conversation switch carries: held for the conversation
 * it belongs to, taken there once, never by another conversation, and dropped on a failed switch or a sign-out.
 */
import { createPreparedReplayInbox } from '../runtime/prepared-replay';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const PARTS = [{ firstTurnId: '33333333-3333-4333-8333-333333333333', lastTurnId: '44444444-4444-4444-8444-444444444444' }];

describe('the prepared Replay inbox', () => {
  it('is taken once, by its own conversation only', () => {
    const inbox = createPreparedReplayInbox();
    inbox.put({ sessionId: B, parts: PARTS });
    expect(inbox.take(A)).toBeNull();
    expect(inbox.take(B)).toEqual({ sessionId: B, parts: PARTS });
    expect(inbox.take(B)).toBeNull();
  });

  it('a newer part replaces an older one; drop forgets it', () => {
    const inbox = createPreparedReplayInbox();
    inbox.put({ sessionId: A, parts: PARTS });
    inbox.put({ sessionId: B, parts: PARTS });
    expect(inbox.take(A)).toBeNull();
    inbox.drop();
    expect(inbox.take(B)).toBeNull();
  });
});
