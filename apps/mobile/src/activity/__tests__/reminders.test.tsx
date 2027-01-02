/**
 * R3 WP5 (QAN-BL-NOTIF-03) — the waiting reminders in Activity: read strictly, shown at this phone's hour, cancelled only after a confirmation, and nothing said
 * that the server did not answer. And the alert of a late one names its own time.
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { ChromeLanguage } from '../../orientation-chrome';
import { ActivityApiClient, type ReminderCancelOutcome, type RemindersOutcome, type WaitingReminder } from '../../runtime-entry';
import { item, itemId } from '../__fixtures__/activity';
import { AttentionStrip } from '../AttentionStrip';
import { remindersCopy } from '../copy';
import { createRemindersController } from '../reminders-controller';
import { reminderTime } from '../time';
import { REMINDERS_SHOWN, WaitingReminders } from '../WaitingReminders';

afterEach(async () => {
  await cleanup();
  jest.clearAllMocks();
});

const reminder = (what: string): WaitingReminder => ({ id: itemId(), what, dueAt: '2027-03-04T07:00:00.000Z', version: 2, forgotten: false });
function controller(answers: readonly RemindersOutcome[], cancelled: ReminderCancelOutcome = { kind: 'CANCELLED' }) {
  const left = [...answers];
  const readReminders = jest.fn(async () => (left.length > 1 ? left.shift()! : left[0]!));
  const cancelReminder = jest.fn(async () => cancelled);
  return { readReminders, cancelReminder, controller: createRemindersController({ transport: { readReminders, cancelReminder }, isCurrent: () => true }) };
}
const list = (...reminders: WaitingReminder[]): RemindersOutcome => ({ kind: 'READ', reminders });

it('opened again, nothing read before is shown while it is read again (0341)', async () => {
  const c = controller([list(reminder('السلفة')), new Promise(() => undefined) as never]);
  c.controller.open();
  await waitFor(() => expect(c.controller.getState().reminders).toHaveLength(1));
  c.controller.open();
  expect(c.controller.getState().reminders).toEqual([]);
});

describe.each<ChromeLanguage>(['ar', 'en'])('waiting reminders — %s', (language) => {
  const copy = remindersCopy(language);

  it('none waits: nothing is shown', async () => {
    const c = controller([list()]);
    const view = await render(<WaitingReminders controller={c.controller} language={language} />);
    await waitFor(() => expect(c.controller.getState().status).toBe('READY'));
    expect(view.queryByTestId('andeel-waiting-reminders')).toBeNull();
  });

  it('one whose words hold what the reader asked to forget stands without them, and can be cancelled (0341)', async () => {
    const one: WaitingReminder = { ...reminder('x'), what: null, forgotten: true };
    const view = await render(<WaitingReminders controller={controller([list(one, { ...reminder('y'), what: null, dueAt: '2027-03-05T08:00:00.000Z' })]).controller} language={language} />);
    await waitFor(() => expect(view.getByText(copy.forgotten)).toBeTruthy());
    expect(view.getByText(copy.held)).toBeTruthy(); // not known yet: it does not say it was forgotten
    expect(view.getByText(reminderTime(one.dueAt, language))).toBeTruthy();
    expect(view.getByTestId(`andeel-waiting-reminder-${one.id}-cancel`)).toBeTruthy();
  });

  it('each shows its time and words; cancelling asks first, names what was seen, and the list is read again', async () => {
    const one = reminder('أكلّم العيادة');
    const c = controller([list(one), list()]);
    const view = await render(<WaitingReminders controller={c.controller} language={language} />);
    await waitFor(() => expect(view.getByText('أكلّم العيادة')).toBeTruthy());
    expect(view.getByText(reminderTime(one.dueAt, language))).toBeTruthy();
    await fireEvent.press(view.getByTestId(`andeel-waiting-reminder-${one.id}-cancel`));
    expect(view.getByText(copy.explain)).toBeTruthy();
    expect(c.cancelReminder).not.toHaveBeenCalled();
    await fireEvent.press(view.getByTestId(`andeel-waiting-reminder-${one.id}-keep`));
    expect(view.queryByText(copy.explain)).toBeNull();
    await fireEvent.press(view.getByTestId(`andeel-waiting-reminder-${one.id}-cancel`));
    await fireEvent.press(view.getByTestId(`andeel-waiting-reminder-${one.id}-do`));
    await waitFor(() => expect(view.getByText(copy.notices.CANCELLED)).toBeTruthy());
    expect(c.cancelReminder).toHaveBeenCalledWith(one);
    expect(c.readReminders).toHaveBeenCalledTimes(2);
    expect(view.queryByText('أكلّم العيادة')).toBeNull();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(copy.notices.CANCELLED);
  });

  it('no answer: it stays listed, and the cancelling is not claimed; unread is said, with a way to try again', async () => {
    const one = reminder('العيادة');
    const c = controller([list(one)], { kind: 'UNCONFIRMED' });
    const view = await render(<WaitingReminders controller={c.controller} language={language} />);
    await waitFor(() => expect(view.getByText('العيادة')).toBeTruthy());
    await fireEvent.press(view.getByTestId(`andeel-waiting-reminder-${one.id}-cancel`));
    await fireEvent.press(view.getByTestId(`andeel-waiting-reminder-${one.id}-do`));
    await waitFor(() => expect(view.getByText(copy.notices.UNCONFIRMED)).toBeTruthy());
    expect(view.getByText('العيادة')).toBeTruthy();
    await cleanup();
    const failed = controller([{ kind: 'UNAVAILABLE' }, list(one)]);
    const again = await render(<WaitingReminders controller={failed.controller} language={language} />);
    await waitFor(() => expect(again.getByText(copy.unavailable)).toBeTruthy());
    await fireEvent.press(again.getByTestId('andeel-waiting-reminders-retry'));
    await waitFor(() => expect(again.getByText('العيادة')).toBeTruthy());
  });

  it('many: the first few, then all on request', async () => {
    const many = Array.from({ length: REMINDERS_SHOWN + 2 }, (_, i) => reminder(`تذكير ${i}`));
    const view = await render(<WaitingReminders controller={controller([list(...many)]).controller} language={language} />);
    await waitFor(() => expect(view.getByText('تذكير 0')).toBeTruthy());
    expect(view.queryByText(`تذكير ${REMINDERS_SHOWN}`)).toBeNull();
    await fireEvent.press(view.getByTestId('andeel-waiting-reminders-all'));
    expect(view.getByText(`تذكير ${REMINDERS_SHOWN + 1}`)).toBeTruthy();
  });

  it('the alert of a late one names its own time', async () => {
    const late = { ar: 'كان موعد هذا التذكير يوم 2027-01-01 الساعة 09:00.', en: 'This reminder was due on 2027-01-01 at 09:00.' };
    const view = await render(<AttentionStrip item={item({ category: 'QANDEEL', body: { ar: 'العيادة', en: 'العيادة' }, secondary: late })} language={language} top={0} insets={{ left: 0, right: 0 }} onEnter={() => undefined} onDismiss={() => undefined} />);
    expect(view.getByText(late[language])).toBeTruthy();
  });
});

describe('the wire', () => {
  const client = (body: unknown, status = 200) => {
    const fetch = jest.fn(async () => ({ ok: status < 300, status, json: async () => body }));
    return { fetch, client: new ActivityApiClient({ baseUrl: 'https://api', fetch: fetch as never }) };
  };
  const one = reminder('x');

  it('reads strictly and cancels exactly what was seen', async () => {
    expect(await client({ reminders: [one] }).client.readReminders()).toEqual({ kind: 'READ', reminders: [one] });
    for (const bad of [{}, { reminders: [{ ...one, extra: 1 }] }, { reminders: [{ ...one, dueAt: 'tomorrow' }] }, { reminders: [{ ...one, id: 'x' }] }]) expect(await client(bad).client.readReminders()).toEqual({ kind: 'UNAVAILABLE' });
    const c = client({ outcome: 'CHANGED' });
    expect(await c.client.cancelReminder(one)).toEqual({ kind: 'CHANGED' });
    expect(c.fetch).toHaveBeenCalledWith(`https://api/reminders/${one.id}/cancel`, expect.objectContaining({ method: 'POST', body: JSON.stringify({ version: 2 }) }));
    expect(await client({}, 503).client.cancelReminder(one)).toEqual({ kind: 'UNCONFIRMED' });
  });
});
