// R3 WP5 (QAN-BL-NOTIF-03) — reminders: what the reply's lines are, what is asked of the database, and what may be said for each answer. The database itself
// is proved by database/verify-migration-0340.mjs.
import { IncrementalReleaseGuard } from '../model-router/incremental-release-guard';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import { projectForPlatform } from '../push/push-projection';
import type { ClaimedItem } from '../push/push.types';
import { stripReplyIntentMarkup, type ReplyIntents } from '../reply-intents/reply-intent-markup';
import { REMINDER_COPY } from './reminders.copy';
import { MAX_REMINDER_REQUESTS, RemindersService, remindersMoment } from './reminders.service';
import type { ReplyReminders, ReminderTurn } from './reminders.types';
import { RemindersWorker } from './reminders.worker';

const ID = '00000000-0000-4000-8000-000000000001';
const TURN: ReminderTurn = { userId: 'u', sourceTurnId: 't', content: 'فكّرني بكرة', timeZone: 'Africa/Cairo' };
const WAITING: ReplyReminders = { waiting: [{ item: 'T1', id: ID, version: 3, at: '2027-01-05T09:00', what: 'العيادة' }], more: 0, arrived: [], phone: true };
const SET = '[[rem:SET | at: 2027-01-02 09:00 | what: أكلّم العيادة]]';

const read = (raw: string) => {
  const parsed = stripReplyIntentMarkup(raw);
  if (parsed.kind !== 'OK') throw new Error(parsed.reason);
  return parsed;
};
function service(answers: unknown[] = ['APPLIED']) {
  const asked: Array<{ name: string; body: Record<string, unknown> }> = [];
  const rpc = jest.fn(async (name: string, body: Record<string, unknown>) => {
    asked.push({ name, body });
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const request = jest.fn();
  const telemetry = new TelemetryService(new CorrelationService());
  return { asked, rpc, request, telemetry, reminders: new RemindersService({ rpc } as never, { request } as never, telemetry) };
}
const settle = async (raw: string, answers?: unknown[], supplied: ReplyReminders | undefined = WAITING, turn: ReminderTurn = TURN) => {
  const s = service(answers);
  const { intents, text } = read(raw);
  return { said: await s.reminders.settle(turn, supplied, intents, text.trim()), asked: s.asked };
};

describe('the lines a reply begins with', () => {
  it('several lines, then the reply: none is read by the person, and the reply after them stays whole', () => {
    const { text, intents, beyond } = read(`${SET}\n[[rem:CANCEL | item: T2]]\n\nتمام، هفكّرك بكرة الساعة ٩.\nوشلت التاني.`);
    expect(text.trim()).toBe('تمام، هفكّرك بكرة الساعة ٩.\nوشلت التاني.');
    expect(beyond).toBeUndefined();
    expect(intents.reminders).toEqual({ requests: [{ kind: 'SET', fields: { at: '2027-01-02 09:00', what: 'أكلّم العيادة' } }, { kind: 'CANCEL', fields: { item: 'T2' } }], unreadable: 0 });
  });

  it('beside a speech line, a question that is settled and a prepared action', () => {
    const { text, intents } = read(`[[speech:ar-EG | warm]]\n[[mem:ANSWER | question: q | refuse: all | said: لا]]\n${SET}\nتمام.\n[[act:OPEN_MY_WORLD]]`);
    expect(text).toBe('[[speech:ar-EG | warm]]\nتمام.');
    expect([intents.reminders?.requests.length, intents.answer?.act, intents.action?.kind]).toEqual([1, 'REFUSE', 'OPEN_MY_WORLD']);
  });

  it('a line that cannot be read, is never closed, or stands beyond the message is counted, never lost in silence', () => {
    expect(read('[[rem:SET | tomorrow]]\nتمام.').intents.reminders).toEqual({ requests: [], unreadable: 1 });
    expect(read('[[rem:SET | at: 2027-01-02 09:00 | what: كذا').intents.reminders).toEqual({ requests: [], unreadable: 1 });
    expect(read(`تمام.\n[[act:OPEN_MY_WORLD]]\nكلام زيادة ${SET}`).intents.reminders).toEqual({ requests: [], unreadable: 1 });
  });

  it('a reply without one is as it was', () => {
    expect(read('تمام.\n[[pref:HUMOUR=DECLINED | said: من غير هزار]]\nكلام زيادة')).toMatchObject({ text: 'تمام.\n', beyond: { boundary: 'AFTER_END_BLOCK' } });
    expect(read('تمام.').intents).not.toHaveProperty('reminders');
  });

  it.each([1, 3, 7, 50])('streamed in pieces of %i: nothing written after one leaves before the end', (size) => {
    const stream = (raw: string) => {
      const guard = new IncrementalReleaseGuard({ serverGuidance: '', safetyGuided: false });
      let heard = '';
      for (let i = 0; i < raw.length; i += size) heard += guard.push(raw.slice(i, i + size));
      return { heard, end: guard.end(), stop: guard.earlyReleaseStop };
    };
    const first = stream(`${SET}\nتمام، هفكّرك بكرة. الساعة تسعة بالظبط. مع السلامة.`);
    expect([first.heard, first.stop]).toEqual(['', 'REMINDER']);
    expect(first.end).toMatchObject({ kind: 'COMPLETE', tail: 'تمام، هفكّرك بكرة. الساعة تسعة بالظبط. مع السلامة.' });
    const later = stream(`أهلًا بيك يا صديقي. إزيك؟ ${SET} هفكّرك بكرة. اتفقنا.`);
    expect(later.heard).not.toContain('هفكّرك');
  });

  it('only while it is being written is it not speech (the call\'s word budget)', () => {
    const guard = new IncrementalReleaseGuard({ serverGuidance: '', safetyGuided: false });
    guard.push('[[rem:SET | at: 2027');
    expect(guard.intentChannelOpened).toBe(true);
    guard.push('-01-02 09:00 | what: x]]\nتمام');
    expect(guard.intentChannelOpened).toBe(false);
  });
});

describe('what may be said', () => {
  it('done: her own words; what was asked is exactly what she wrote, on the person\'s clock, in one request', async () => {
    const { said, asked } = await settle(`${SET}\n[[rem:CHANGE | item: T1 | at: 2027-01-06 10:30]]\nتمام، ظبطتهم.`);
    expect(said).toBe('تمام، ظبطتهم.');
    expect(asked).toEqual([{ name: 'server_apply_reminders_v1', body: { p_user_id: 'u', p_source_turn_id: 't', p_time_zone: 'Africa/Cairo', p_requests: [
      { act: 'SET', at: '2027-01-02T09:00', what: 'أكلّم العيادة' }, { act: 'CHANGE', id: ID, version: 3, at: '2027-01-06T10:30' }] } }]);
  });

  it.each([['PAST', REMINDER_COPY.past], ['NOT_FOUND', REMINDER_COPY.notFound], ['FULL', REMINDER_COPY.full], ['NOT_NOW', REMINDER_COPY.failed], ['SOMETHING_ELSE', REMINDER_COPY.failed], [null, REMINDER_COPY.failed]])(
    'the database answered %s: her claim is not said, the truth is, in the person\'s language', async (answer, copy) => {
      expect((await settle(`${SET}\nتمام، هفكّرك.`, [answer])).said).toBe(copy.ar);
      expect((await settle(`${SET}\nDone!`, [answer], WAITING, { ...TURN, content: 'remind me tomorrow' })).said).toBe(copy.en);
    });

  it('no answer came: asked once more, and what the database then says is the truth; twice none: not claimed', async () => {
    const again = await settle(`${SET}\nتمام.`, [new Error('timeout'), 'APPLIED']);
    expect([again.said, again.asked.length]).toEqual(['تمام.', 2]);
    expect(again.asked[0]).toEqual(again.asked[1]);
    const none = await settle(`${SET}\nتمام.`, [new Error('timeout')]);
    expect([none.said, none.asked.length]).toEqual([REMINDER_COPY.failed.ar, 2]);
  });

  it('what cannot be done is not asked, and not claimed', async () => {
    const no = async (raw: string, copy: { ar: string }, supplied: ReplyReminders | undefined = WAITING, turn = TURN) => {
      const { said, asked } = await settle(`${raw}\nتمام.`, ['APPLIED'], supplied, turn);
      expect([raw, said, asked.length]).toEqual([raw, copy.ar, 0]);
    };
    await no('[[rem:SET | at: tomorrow 9 | what: x]]', REMINDER_COPY.failed);
    await no('[[rem:SET | at: 2027-01-02 09:00]]', REMINDER_COPY.failed);
    await no(`[[rem:SET | at: 2027-01-02 09:00 | what: ${'ط'.repeat(201)}]]`, REMINDER_COPY.failed);
    await no('[[rem:CHANGE | item: T1]]', REMINDER_COPY.failed);
    await no('[[rem:REPEAT | at: 2027-01-02 09:00 | what: x]]', REMINDER_COPY.failed);
    await no('[[rem:CANCEL | item: T9]]', REMINDER_COPY.notFound);
    await no('[[rem:CANCEL | item: T1]]', REMINDER_COPY.failed, 'UNREAD');
    await no(`${SET}\n[[rem:SET | broken]]`, REMINDER_COPY.failed);
    await no(Array.from({ length: MAX_REMINDER_REQUESTS + 1 }, () => SET).join('\n'), REMINDER_COPY.failed);
    await no(SET, REMINDER_COPY.failed, WAITING, { userId: 'u', sourceTurnId: 't', content: 'فكّرني' });
  });

  it('done without a word of hers: the app says that it is', async () => {
    expect((await settle(SET)).said).toBe(REMINDER_COPY.done.ar);
  });

  it('a reply that asks for none: nothing is asked, nothing changes', async () => {
    const { said, asked } = await settle('ناوي تسافر إمتى؟');
    expect([said, asked]).toEqual(['ناوي تسافر إمتى؟', []]);
  });

  it('spoken: unheard words are replaced; heard ones stay, and the truth follows them in place of the rest', async () => {
    const spoken = (text: string, tail: string) => {
      const intents: ReplyIntents = { action: null, preferences: [], reminders: { requests: [{ kind: 'SET', fields: { at: '2027-01-02 09:00', what: 'x' } }], unreadable: 0 } };
      return { text, tail, intents, performance: { language: 'ar-EG', directions: [{ at: 0, text: 'glad' }, { at: 12, text: 'softer' }], sensitive: false }, hints: [] };
    };
    const no = (reply: ReturnType<typeof spoken>) => service(['PAST']).reminders.settleSpoken(TURN, WAITING, reply);
    expect(await no(spoken('تمام، هفكّرك بكرة.', 'تمام، هفكّرك بكرة.'))).toMatchObject({ text: REMINDER_COPY.past.ar, tail: REMINDER_COPY.past.ar, performance: { directions: [] } });
    expect(await no(spoken('أهلًا بيك. هفكّرك بكرة.', ' هفكّرك بكرة.'))).toMatchObject({
      text: `أهلًا بيك.\n${REMINDER_COPY.past.ar}`, tail: `\n${REMINDER_COPY.past.ar}`, performance: { directions: [{ at: 0 }] } });
    const done = spoken('أهلًا بيك. هفكّرك بكرة.', ' هفكّرك بكرة.');
    expect(await service().reminders.settleSpoken(TURN, WAITING, done)).toBe(done);
  });
});

describe('what Luna is told', () => {
  it('each that waits has a name of this reply, and no id; nothing to tell is nothing', async () => {
    const { reminders } = service([{ waiting: [{ id: ID, version: 3, at: '2027-01-05T09:00', what: 'العيادة' }], more: 2, arrived: [{ at: '2027-01-01T08:00', what: 'الدوا' }], phone: false }]);
    const supplied = await reminders.read('u', 'Africa/Cairo');
    expect(remindersMoment(supplied)).toEqual({ waiting: [{ item: 'T1', at: '2027-01-05T09:00', what: 'العيادة' }], more: 2, arrived: [{ at: '2027-01-01T08:00', what: 'الدوا' }], phoneNotifications: 'OFF' });
    expect(JSON.stringify(remindersMoment(supplied))).not.toContain(ID);
    expect(remindersMoment({ waiting: [], more: 0, arrived: [], phone: true })).toBeUndefined();
    // 0341: one whose words hold what they asked to forget keeps its place and time, so that it can still be moved or cancelled.
    const held = await service([{ waiting: [{ id: ID, version: 3, at: '2027-01-05T09:00', what: null }], more: 0, arrived: [], phone: true }]).reminders.read('u', 'UTC');
    expect(remindersMoment(held)).toEqual({ waiting: [{ item: 'T1', at: '2027-01-05T09:00', what: null }] });
    expect(remindersMoment('UNREAD')).toBe('UNREAD');
    await expect(service([{}]).reminders.read('u', 'UTC')).rejects.toThrow('REMINDERS_ANSWER_INVALID');
  });
});

describe('their own list', () => {
  it('reads and cancels as the person, and refuses a request it cannot read', async () => {
    const { reminders, request } = service();
    request.mockResolvedValueOnce([{ id: ID, what: 'العيادة', due_at: '2027-01-05T07:00:00+00:00', version: 3, forgotten: false }]).mockResolvedValueOnce('CANCELLED');
    expect(await reminders.list('token')).toEqual({ reminders: [{ id: ID, what: 'العيادة', dueAt: '2027-01-05T07:00:00.000Z', version: 3, forgotten: false }] });
    expect(await reminders.cancel('token', ID, { version: 3 })).toEqual({ outcome: 'CANCELLED' });
    expect(request).toHaveBeenLastCalledWith('token', 'rpc/cancel_my_reminder_v1', { method: 'POST', body: JSON.stringify({ p_reminder_id: ID, p_version: 3 }) });
    for (const [id, body] of [['x', { version: 1 }], [ID, {}], [ID, null], [ID, { version: 0 }], [ID, { version: '3' }]] as const) await expect(reminders.cancel('token', id, body)).rejects.toThrow('Invalid reminder.');
  });
});

describe('the timer', () => {
  it('one ask at a time; a full batch is followed at once; a failure is counted and the next ask is as usual', async () => {
    const telemetry = new TelemetryService(new CorrelationService());
    const outcomes = jest.spyOn(telemetry, 'recordOperationalOutcome');
    const rpc = jest.fn().mockResolvedValueOnce([{ fired: 200, late: 0, failed: 0 }]).mockResolvedValueOnce([{ fired: 1, late: 1, failed: 2 }]).mockRejectedValueOnce(new Error('down')).mockResolvedValue([{ fired: 0, late: 0, failed: 0 }]);
    const worker = new RemindersWorker({ rpc } as never, telemetry);
    await Promise.all([worker.runOnce(), worker.runOnce()]);
    expect(rpc).toHaveBeenCalledTimes(2);
    await worker.runOnce();
    await worker.runOnce();
    expect(rpc).toHaveBeenCalledTimes(4);
    expect(outcomes.mock.calls.map((c) => c[2])).toEqual(['success', 'late', 'deferred', expect.stringMatching(/_failure$/u)]);
  });
});

describe('on the lock screen', () => {
  const item = (o: Partial<ClaimedItem> = {}) => ({
    id: ID, category: 'QANDEEL', kind: 'REMINDER', critical: false, requested: true, context_kind: 'PERSONAL', context_label_ar: null, context_label_en: null,
    body_ar: 'أكلّم دكتور القلب', body_en: 'أكلّم دكتور القلب', secondary_ar: null, secondary_en: null, last_occurred_at: new Date(0).toISOString(), expires_at: null, ...o,
  }) as unknown as ClaimedItem;
  const late = { secondary_ar: 'كان موعد هذا التذكير يوم 2027-01-01 الساعة 09:00.', secondary_en: 'This reminder was due on 2027-01-01 at 09:00.' };

  it('by default it says that it is time, or when it was due, never what it is about; the words only where the person chose them', () => {
    expect(projectForPlatform(item(), 'L2', 'ar', 0)).toMatchObject({ title: 'تذكير', body: REMINDER_COPY.due.ar });
    expect(projectForPlatform(item(late), 'L2', 'en', 0).body).toBe(late.secondary_en);
    for (const level of ['L0', 'L1', 'L2'] as const) expect(JSON.stringify(projectForPlatform(item(late), level, 'ar', 0))).not.toContain('القلب');
    expect(projectForPlatform(item(late), 'L3', 'ar', 0).body).toBe(`أكلّم دكتور القلب\n${late.secondary_ar}`);
  });
});
