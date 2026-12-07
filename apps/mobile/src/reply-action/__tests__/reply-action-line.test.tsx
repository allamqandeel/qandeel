/**
 * RECOVERY-01 Task 9 — beneath a reply: the prepared action (open / «ليس الآن»), a saved preference in the approved
 * IP-IMP-01 words, nothing for an action set aside; v1.1: on a live call, one quiet line (never a control), an opened
 * action marked as opened, and a part the server could not find offered as the reader's own choice.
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
  const proposed = withIntents({ action: { kind: 'OPEN_UNDERSTANDING', params: {}, state: 'PROPOSED', resolution: null }, preferences: [] });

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
    const dismissed = withIntents({ action: { kind: 'OPEN_UNDERSTANDING', params: {}, state: 'DISMISSED', resolution: null }, preferences: [] });
    const again = await render(<ReplyActionLine exchange={dismissed} controller={controller().controller} language="en" suspended={false} />);
    expect(again.toJSON()).toBeNull();
  });

  it('v1.1: on a live call, one quiet line naming what is ready after the call — no control, nothing opens', async () => {
    const { api, controller: c } = controller();
    const view = await render(<ReplyActionLine exchange={proposed} controller={c} language="ar" suspended />);
    const id = proposed.userTurn.id;
    const copy = replyActionCopy('ar');
    expect(view.getByTestId(`qandeel-reply-action-in-call-${id}`)).toBeTruthy();
    expect(view.getByText(`${copy.afterCall} ${copy.label.OPEN_UNDERSTANDING}`)).toBeTruthy();
    expect(view.queryByTestId(`qandeel-reply-action-open-${id}`)).toBeNull();
    expect(view.queryByTestId(`qandeel-reply-action-dismiss-${id}`)).toBeNull();
    expect(api.open).not.toHaveBeenCalled();
    // English too, and nothing at all for an exchange without a prepared action.
    const en = await render(<ReplyActionLine exchange={proposed} controller={c} language="en" suspended />);
    expect(en.getByText(`Ready after the call: ${replyActionCopy('en').label.OPEN_UNDERSTANDING}`)).toBeTruthy();
    const none = withIntents({ action: null, preferences: [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'UNCHANGED' }] });
    expect((await render(<ReplyActionLine exchange={none} controller={c} language="ar" suspended />)).toJSON()).toBeNull();
  });

  it('v1.1: an opened action is marked as opened; an unresolved part is offered as the reader\'s choice', async () => {
    const opened = withIntents({ action: { kind: 'OPEN_MY_WORLD', params: {}, state: 'OPENED', resolution: null }, preferences: [] });
    const view = await render(<ReplyActionLine exchange={opened} controller={controller().controller} language="ar" suspended={false} />);
    expect(view.getByTestId(`qandeel-reply-action-opened-${opened.userTurn.id}`)).toBeTruthy();
    expect(view.queryByTestId(`qandeel-reply-action-dismiss-${opened.userTurn.id}`)).toBeNull();
    const unresolved = withIntents({ action: { kind: 'REPLAY', params: { part: 'topic', topic: 'التكلفة' }, state: 'PROPOSED', resolution: 'UNRESOLVED' }, preferences: [] });
    const choose = await render(<ReplyActionLine exchange={unresolved} controller={controller().controller} language="ar" suspended={false} />);
    expect(choose.getByText(replyActionCopy('ar').choosePart)).toBeTruthy();
    expect(choose.queryByText(replyActionCopy('ar').label.REPLAY)).toBeNull();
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
