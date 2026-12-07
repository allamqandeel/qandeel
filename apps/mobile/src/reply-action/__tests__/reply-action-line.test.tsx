/**
 * RECOVERY-01 Task 9 — beneath a reply: the prepared action (open / «ليس الآن»), a saved preference in the approved
 * IP-IMP-01 words, nothing while a live call is up, and nothing for an action set aside.
 */
import { act, fireEvent, render } from '@testing-library/react-native';
import { exchange } from '../../conversation/__fixtures__/conversation';
import type { ConversationExchangeView, ConversationReplyIntentsView } from '../../runtime-entry';
import { ReplyActionLine, createReplyActionController, replyActionCopy } from '..';

const flush = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };

function withIntents(intents: ConversationReplyIntentsView): ConversationExchangeView {
  return { ...exchange('fixture: words'), replyIntents: intents };
}

function controller(open = jest.fn().mockResolvedValue({ kind: 'NOT_AVAILABLE_NOW' })) {
  const api = { open, dismiss: jest.fn().mockResolvedValue(true) };
  return { api, controller: createReplyActionController({ api, execute: () => true, isCurrent: () => true }) };
}

describe('ReplyActionLine', () => {
  const proposed = withIntents({ action: { kind: 'OPEN_UNDERSTANDING', params: {}, state: 'PROPOSED' }, preferences: [] });

  it('offers the action and «not now»; opening says when it is not available now', async () => {
    const { api, controller: c } = controller();
    const view = await render(<ReplyActionLine exchange={proposed} controller={c} language="ar" suspended={false} />);
    const id = proposed.userTurn.id;
    expect(view.getByText(replyActionCopy('ar').label.OPEN_UNDERSTANDING)).toBeTruthy();
    expect(view.getByTestId(`qandeel-reply-action-dismiss-${id}`)).toBeTruthy();
    expect(api.open).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(view.getByTestId(`qandeel-reply-action-open-${id}`));
      await flush();
    });
    expect(api.open).toHaveBeenCalledWith(id);
    expect(view.getByText(replyActionCopy('ar').notAvailable)).toBeTruthy();
  });

  it('an action set aside is not drawn again', async () => {
    const { controller: c } = controller();
    const view = await render(<ReplyActionLine exchange={proposed} controller={c} language="en" suspended={false} />);
    await act(async () => {
      fireEvent.press(view.getByTestId(`qandeel-reply-action-dismiss-${proposed.userTurn.id}`));
      await flush();
    });
    expect(view.queryByTestId(`qandeel-reply-action-open-${proposed.userTurn.id}`)).toBeNull();
    const dismissed = withIntents({ action: { kind: 'OPEN_UNDERSTANDING', params: {}, state: 'DISMISSED' }, preferences: [] });
    const again = await render(<ReplyActionLine exchange={dismissed} controller={controller().controller} language="en" suspended={false} />);
    expect(again.toJSON()).toBeNull();
  });

  it('draws nothing while a live call is up (the action waits)', async () => {
    const view = await render(<ReplyActionLine exchange={proposed} controller={controller().controller} language="ar" suspended />);
    expect(view.toJSON()).toBeNull();
  });

  it('says a saved preference in the approved words; an unchanged one says nothing', async () => {
    const saved = withIntents({ action: null, preferences: [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'SAVED' }, { field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'UNCHANGED' }] });
    const view = await render(<ReplyActionLine exchange={saved} controller={controller().controller} language="ar" suspended={false} />);
    expect(view.getByText(`${replyActionCopy('ar').preferenceSaved} الفكاهة: بدون فكاهة`)).toBeTruthy();
    const unchanged = withIntents({ action: null, preferences: [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'UNCHANGED' }] });
    const none = await render(<ReplyActionLine exchange={unchanged} controller={controller().controller} language="ar" suspended={false} />);
    expect(none.toJSON()).toBeNull();
  });
});
