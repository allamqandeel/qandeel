import { NO_CONTINUITY, replyMoment } from './reply-moment';

// ISR-01 Stage 5 (CA-S5-02 / CA-S5-07): the moment is facts the app holds; nothing in it is derived about the person.
describe('the moment of a Personal reply', () => {
  const now = new Date('2026-12-23T22:05:00.000Z');

  it('gives the date, weekday and time where the person is, across the day boundary', () => {
    expect(replyMoment({ now, timeZone: 'Africa/Cairo', continuity: NO_CONTINUITY, topics: [] }))
      .toEqual({ today: '2026-12-24', weekday: 'Thursday', time: '00:05', timeZone: 'Africa/Cairo' });
    expect(replyMoment({ now, timeZone: 'America/New_York', continuity: NO_CONTINUITY, topics: [] })).toMatchObject({ today: '2026-12-23', weekday: 'Wednesday', time: '17:05' });
  });

  it('without a zone the clock is UTC and says so', () => {
    expect(replyMoment({ now, continuity: NO_CONTINUITY, topics: [] })).toEqual({ today: '2026-12-23', weekday: 'Wednesday', time: '22:05', timeZone: 'UTC' });
  });

  it('tells the shared history as plain facts, the topics, and what the app did since the last reply', () => {
    const outcomes = [{ outcome: 'KEPT' as const, what: 'بيحب القهوة' }, { outcome: 'FORGOTTEN' as const }, { outcome: 'NOT_DONE' as const, what: 'x' }];
    expect(replyMoment({ now, continuity: { lastTalkedOn: '2026-12-20', knownSince: '2026-10-01', conversations: 14, outcomes }, topics: ['الشغل'] })).toEqual({
      today: '2026-12-23', weekday: 'Wednesday', time: '22:05', timeZone: 'UTC',
      lastTalkedOn: '2026-12-20', knownSince: '2026-10-01', conversations: 14, topics: ['الشغل'], sinceYourLastReply: outcomes,
    });
  });

  it('what could not be read is absent, never a default: a partial history adds only what it holds', () => {
    const partial = replyMoment({ now, continuity: { conversations: 1, outcomes: [] }, topics: [] });
    expect(Object.keys(partial).sort()).toEqual(['conversations', 'time', 'timeZone', 'today', 'weekday']);
  });

  it('tells which words of the message were heard uncertainly, and nothing when all were clear', () => {
    expect(replyMoment({ now, continuity: { outcomes: [], heardUnsurely: ['ونص'] }, topics: [] })).toMatchObject({ heardUnsurely: ['ونص'] });
    expect(replyMoment({ now, continuity: { outcomes: [], heardUnsurely: [] }, topics: [] })).not.toHaveProperty('heardUnsurely');
    // Stage 6A (0303): each requested change as its own operation stands, and the messages not worked through; nothing when none.
    const changes = [{ kind: 'SAME_AS' as const, state: 'WAITING' as const, topics: ['أ', 'ب'], asked: 'ده هو ده' }];
    expect(replyMoment({ now, continuity: { outcomes: [], changes, notWorkedThrough: ['شيلها'] }, topics: [] })).toMatchObject({ changes, notWorkedThrough: ['شيلها'] });
    const none = replyMoment({ now, continuity: { outcomes: [], changes: [], notWorkedThrough: [] }, topics: [] });
    expect(none).not.toHaveProperty('changes');
    expect(none).not.toHaveProperty('notWorkedThrough');
  });

  it('names only well-formed topics', () => {
    expect(replyMoment({ now, continuity: NO_CONTINUITY, topics: ['', 'x'.repeat(200)] })).not.toHaveProperty('topics');
  });
});
