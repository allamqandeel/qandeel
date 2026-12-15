/**
 * ISR-01 S1-D — deleting a conversation from the Personal conversation catalog: one act on a row, a confirmation in place,
 * and only the confirmed act sends. ISR-01 Final Corrective Round (DEC-15): the open conversation too, behind its own
 * confirmation; once deleted, the surface opens a new conversation through the existing switch. Confirmed → the request → the row is gone; cancelled → nothing
 * is sent; failed → the neutral refusal, the row stays, and «Try again» sends the SAME command. Synthetic data only.
 */
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';

import type { ConversationCatalogEntry, UnderstandingDeletionOutcome } from '../../runtime-entry';
import { ConversationCatalogSurface } from '../ConversationCatalogSurface';
import { createConversationCatalogController } from '../conversation-catalog-controller';
import { understandingDeletionCopy } from '../deletion-copy';

const OPEN = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const INSETS = { top: 44, right: 0, bottom: 34, left: 0 };
const entry = (sessionId: string, title: string): ConversationCatalogEntry => ({ sessionId, status: 'IDLE', createdAt: '2026-12-01T00:00:00.000Z', title, opening: null, lastTurnAt: null, turnCount: 1 });
const flush = () => act(async () => { for (let n = 0; n < 6; n += 1) await Promise.resolve(); });

async function mount(language: 'ar' | 'en', answers: UnderstandingDeletionOutcome[] = [], switched: 'SWITCHED' | 'BUSY' = 'SWITCHED') {
  const sent: { id: string; commandId: string }[] = [];
  let n = 0;
  const controller = createConversationCatalogController({
    transport: {
      listSessions: async () => ({ kind: 'LISTED', entries: [entry(OPEN, 'Synthetic open'), entry(OTHER, 'Synthetic other')] }),
      renameSession: async () => ({ kind: 'UNAVAILABLE', detail: 'x' }),
      setThreadAlias: async () => ({ kind: 'UNAVAILABLE', detail: 'x' }),
      deleteConversation: async (id, commandId) => { sent.push({ id, commandId }); return answers.shift() ?? { kind: 'DELETED', already: false }; },
    },
    currentSessionId: OPEN,
    isCurrent: () => true,
    newCommandId: () => `command-${(n += 1)}`,
  });
  const onSwitch = jest.fn(async () => switched);
  const view = await render(
    <ConversationCatalogSurface controller={controller} language={language} insets={INSETS} onBack={jest.fn()} onSwitch={onSwitch} mintRequestId={() => 'request'} />,
  );
  await flush();
  return { view, sent, onSwitch };
}
const press = async (view: RenderResult, testID: string) => { await act(async () => { fireEvent.press(view.getByTestId(testID)); }); await flush(); };

describe('ISR-01 S1-D — delete a conversation from the catalog', () => {
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-15, 2026-12-15; a declared re-anchor): the open conversation may now be deleted after its own confirmation, so it offers the act (asserted below).
  it.each(['ar', 'en'] as const)('%s: another conversation asks, confirms, sends, and leaves the list; nothing switches', async (language) => {
    const copy = understandingDeletionCopy(language);
    const { view, sent, onSwitch } = await mount(language);
    const ask = view.getByTestId(`qandeel-conversation-delete-${OTHER}`);
    expect(ask.props.accessibilityLabel).toBe(copy.deleteConversation);
    await press(view, `qandeel-conversation-delete-${OTHER}`);
    expect(sent).toEqual([]);
    expect(view.getByTestId('qandeel-conversation-delete-explanation').props.children).toBe(copy.deleteConversationConfirm);
    // ISR-01 G2 Closure (DEC-22 row 30, B-5): the video copies outside QANDEEL are named with the confirmation.
    expect(view.getByTestId('qandeel-conversation-delete-copies-outside').props.children).toBe(copy.videoCopiesOutside);
    expect(view.getByTestId('qandeel-conversation-delete-confirm').props.accessibilityLabel).toBe(copy.confirm);
    expect(view.getByTestId('qandeel-conversation-delete-cancel').props.accessibilityLabel).toBe(copy.cancel);
    await press(view, 'qandeel-conversation-delete-confirm');
    expect(sent).toEqual([{ id: OTHER, commandId: 'command-1' }]);
    expect(view.queryByTestId(`qandeel-conversation-row-${OTHER}`)).toBeNull();
    expect(view.getByTestId(`qandeel-conversation-row-${OPEN}`)).toBeTruthy();
    expect(onSwitch).not.toHaveBeenCalled();
  });

  it.each(['ar', 'en'] as const)('%s: (DEC-15) the open conversation asks with its own confirmation, sends only when confirmed, leaves the list and opens a new one', async (language) => {
    const copy = understandingDeletionCopy(language);
    const { view, sent, onSwitch } = await mount(language);
    expect(view.getByTestId(`qandeel-conversation-delete-${OPEN}`).props.accessibilityLabel).toBe(copy.deleteConversation);
    await press(view, `qandeel-conversation-delete-${OPEN}`);
    expect(sent).toEqual([]);
    expect(view.getByTestId('qandeel-conversation-delete-explanation').props.children).toBe(copy.deleteOpenConversationConfirm);
    expect(view.getByTestId('qandeel-conversation-delete-copies-outside').props.children).toBe(copy.videoCopiesOutside);
    expect(copy.deleteOpenConversationConfirm).not.toBe(copy.deleteConversationConfirm);
    await press(view, 'qandeel-conversation-delete-cancel');
    expect(sent).toEqual([]);
    expect(onSwitch).not.toHaveBeenCalled();
    await press(view, `qandeel-conversation-delete-${OPEN}`);
    await press(view, 'qandeel-conversation-delete-confirm');
    expect(sent).toEqual([{ id: OPEN, commandId: 'command-1' }]);
    expect(view.queryByTestId(`qandeel-conversation-row-${OPEN}`)).toBeNull();
    expect(onSwitch).toHaveBeenCalledTimes(1);
    expect(onSwitch).toHaveBeenCalledWith({ kind: 'NEW', clientRequestId: 'request' });
  });

  it('(DEC-15) a failed deletion of the open conversation switches nothing and keeps the row', async () => {
    const { view, onSwitch } = await mount('en', [{ kind: 'UNAVAILABLE', detail: 'server responded 503 UNAVAILABLE' }]);
    await press(view, `qandeel-conversation-delete-${OPEN}`);
    await press(view, 'qandeel-conversation-delete-confirm');
    expect(onSwitch).not.toHaveBeenCalled();
    expect(view.getByTestId('qandeel-conversation-delete-failed')).toBeTruthy();
    expect(view.getByTestId(`qandeel-conversation-row-${OPEN}`)).toBeTruthy();
  });

  it('(DEC-15) a BUSY switch after the deletion (a call still closing) says the existing busy notice', async () => {
    const { view, onSwitch } = await mount('en', [], 'BUSY');
    await press(view, `qandeel-conversation-delete-${OPEN}`);
    await press(view, 'qandeel-conversation-delete-confirm');
    expect(onSwitch).toHaveBeenCalledTimes(1);
    expect(view.getByTestId('qandeel-conversation-busy')).toBeTruthy();
  });

  it('cancel sends nothing and keeps the row', async () => {
    const { view, sent } = await mount('en');
    await press(view, `qandeel-conversation-delete-${OTHER}`);
    await press(view, 'qandeel-conversation-delete-cancel');
    expect(sent).toEqual([]);
    expect(view.queryByTestId('qandeel-conversation-delete-confirm')).toBeNull();
    expect(view.getByTestId(`qandeel-conversation-row-${OTHER}`)).toBeTruthy();
  });

  it('a failure says the neutral refusal and keeps the row; «Try again» is the SAME deletion; a NOT_FOUND removes it too', async () => {
    const copy = understandingDeletionCopy('en');
    const { view, sent } = await mount('en', [{ kind: 'UNAVAILABLE', detail: 'server responded 503 UNAVAILABLE' }, { kind: 'NOT_FOUND' }]);
    await press(view, `qandeel-conversation-delete-${OTHER}`);
    await press(view, 'qandeel-conversation-delete-confirm');
    expect(view.getByTestId('qandeel-conversation-delete-failed').props.children).toBe(copy.failed);
    expect(view.getByTestId(`qandeel-conversation-row-${OTHER}`)).toBeTruthy();
    expect(view.getByTestId('qandeel-conversation-delete-confirm').props.accessibilityLabel).toBe(copy.tryAgain);
    await press(view, 'qandeel-conversation-delete-confirm');
    expect(sent.map((s) => s.commandId)).toEqual(['command-1', 'command-1']);
    expect(view.queryByTestId(`qandeel-conversation-row-${OTHER}`)).toBeNull();
  });
});
