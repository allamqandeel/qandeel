/**
 * S7-02 — the Replay entry inside the REAL Conversation surface: the END-edge control and its ASIDE, the selection
 * mode over the conversation's own messages, Arabic and English sides, accessibility, and a conversation (the
 * composer's words, the depth control) that is exactly where it was after the mode ends.
 *
 * RE-ANCHORED by REPLAY-RECOVERY-01 (0209; the Product Owner's D-01 / D-05 / D-07 / D-09 and the architectural
 * clarification of 2026-12-01): Replay → the whole conversation or a part → watch, in ONE act that opens a finalized
 * version. There is no Save, no saved line and no draft; a part is opened exactly as chosen. The earlier tests of the
 * save asserted the retired draft flow and no longer describe the product.
 */
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { ConversationSurface, createConversationController, type ConversationController } from '../../conversation';
import { exchange, page, scriptedTransport } from '../../conversation/__fixtures__/conversation';
import type { ChromeLanguage } from '../../orientation-chrome';
import { REPLAY_ENTRY_COPY_GATE, REPLAY_ENTRY_COPY_ROWS, REPLAY_SAVE_COPY_GATE, REPLAY_SAVE_COPY_ROWS, REPLAY_SAVE_REUSED_ROWS, ReplayEntryControl, ReplayEntryMenu, ReplayNoticeLine, createReplayEntryController, replayEntryCopy, replaySaveCopy, useReplaySelection, type ReplayEntryController, type ReplayOpenHandoff } from '..';
import { replayPartsCopy } from '../parts-copy';
import { SESSION, fakeReplayTransport, flush, openedAnswer, timeline, type FakeReplayTransport } from '../__fixtures__/replay';

// The test renderer has no native node handles; the precedent (introductions.test.tsx) stands one in.
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual<object>('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (node: unknown) => (node === null || node === undefined ? null : 4242),
}));

const INSETS = { top: 44, right: 0, bottom: 34, left: 0 };

function Composed({ conversation, replay, language, onOpenAnalysis }: {
  conversation: ConversationController; replay: ReplayEntryController; language: ChromeLanguage; onOpenAnalysis: () => void;
}) {
  const selection = useReplaySelection(replay, conversation, language, INSETS);
  return (
    <ConversationSurface
      controller={conversation}
      language={language}
      insets={INSETS}
      onOpenAnalysis={onOpenAnalysis}
      discussion={<ReplayNoticeLine controller={replay} language={language} insets={INSETS} />}
      chromeEnd={<ReplayEntryControl controller={replay} language={language} />}
      overlay={<ReplayEntryMenu controller={replay} language={language} insets={INSETS} />}
      selection={selection}
    />
  );
}

async function mounted(language: ChromeLanguage, options: { open?: boolean; committed?: boolean } = {}) {
  const history = [exchange('fixture: السلام عليكم', { reply: 'fixture: وعليكم السلام' }), exchange('fixture: Andeel and English inside', { reply: 'fixture: نعم' })];
  const turns = scriptedTransport();
  const conversation = createConversationController({
    sessionId: SESSION, transport: turns, isCurrent: () => true, onReplyCommitted: () => undefined,
    newSubmissionKey: () => 'key-1', setTimer: () => null, clearTimer: () => undefined,
  });
  const replayTransport: FakeReplayTransport = fakeReplayTransport({ events: options.committed === false ? [] : timeline(history), open: options.open });
  const handed: ReplayOpenHandoff[] = [];
  let n = 0;
  const replay = createReplayEntryController({
    sessionId: SESSION, transport: replayTransport, conversation, isCurrent: () => true, newCommandId: () => `cmd-${(n += 1)}`,
    onOpened: (handoff) => handed.push(handoff),
  });
  const opened = { count: 0 };
  const view = await render(<Composed conversation={conversation} replay={replay} language={language} onOpenAnalysis={() => { opened.count += 1; }} />);
  await act(async () => {
    turns.answerRead(page(options.committed === false ? [] : history));
    await flush();
  });
  return { view, conversation, replay, replayTransport, history, opened, handed };
}

async function press(view: RenderResult, testID: string) {
  await fireEvent.press(view.getByTestId(testID));
  await act(async () => {
    await flush();
  });
}

const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

describe('S7-02 — the entry in the Conversation chrome', () => {
  it('while the gate is closed the Conversation looks exactly as before: no control, no slot', async () => {
    const { view } = await mounted('ar', { open: false });
    expect(view.queryByTestId('andeel-replay-entry')).toBeNull();
    expect(view.queryByTestId('andeel-replay-entry-slot')).toBeNull();
    expect(view.getByTestId('andeel-depth-to-analysis')).toBeTruthy();
  });

  it('a conversation with nothing committed advertises nothing; its slot is held and hidden from the screen reader', async () => {
    const { view } = await mounted('ar', { committed: false });
    expect(view.queryByTestId('andeel-replay-entry')).toBeNull();
    const slot = view.getByTestId('andeel-replay-entry-slot', { includeHiddenElements: true });
    expect(style(slot)).toMatchObject({ width: 44, height: 44 });
    expect(slot.props.accessibilityElementsHidden).toBe(true);
    expect(slot.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it.each(['ar', 'en'] as const)('%s: a named 44 pt control after the depth control, its ASIDE at the reader’s END edge', async (language) => {
    const { view } = await mounted(language);
    const copy = replayEntryCopy(language);
    const control = view.getByTestId('andeel-replay-entry');
    expect(control.props.accessibilityLabel).toBe(copy.replayName);
    expect(control.props.accessibilityState).toMatchObject({ expanded: false });
    expect(style(control)).toMatchObject({ minWidth: 44, minHeight: 44 });
    expect(view.getByTestId('andeel-glyph-replay', { includeHiddenElements: true })).toBeTruthy();
    await press(view, 'andeel-replay-entry');
    expect(view.getByTestId('andeel-replay-entry').props.accessibilityState).toMatchObject({ expanded: true });
    const menu = style(view.getByTestId('andeel-replay-menu'));
    // END is the edge opposite the reader's start: LEFT for Arabic, RIGHT for English.
    expect(language === 'ar' ? menu.left : menu.right).toBe(10);
    expect(language === 'ar' ? menu.right : menu.left).toBeUndefined();
    expect(view.getByLabelText(copy.whole)).toBeTruthy();
    expect(view.getByLabelText(copy.part)).toBeTruthy();
    // No scrim: the conversation is still reachable while the ASIDE is open.
    expect(view.getByTestId('andeel-conversation-input')).toBeTruthy();
    // A second press closes it, and the screen reader is returned to the control that opened it.
    const focus = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus');
    await press(view, 'andeel-replay-entry');
    expect(view.queryByTestId('andeel-replay-menu')).toBeNull();
    expect(focus).toHaveBeenCalled();
    focus.mockRestore();
  });
});

describe('S7-02 — the selection mode over the conversation’s own messages', () => {
  it('Arabic: a part is chosen on the messages themselves; the composer and its words return untouched on Cancel', async () => {
    const { view, conversation, history, replayTransport, opened } = await mounted('ar');
    const copy = replayEntryCopy('ar');
    await act(async () => {
      conversation.setDraft('كلمات لم تُرسل بعد');
      await flush();
    });
    await press(view, 'andeel-replay-entry');
    await press(view, 'andeel-replay-choose-part');
    // The upper chrome names the mode; the depth control is not offered inside it.
    expect(view.getByTestId('andeel-selection-title')).toBeTruthy();
    expect(view.getByText(copy.part)).toBeTruthy();
    expect(view.queryByTestId('andeel-depth-to-analysis')).toBeNull();
    // The bar stands where the composer was.
    expect(view.queryByTestId('andeel-conversation-composer')).toBeNull();
    expect(view.getByText(copy.pickHint)).toBeTruthy();
    // Every whole message is a checkbox, named by its own words.
    const first = view.getByTestId(`andeel-selectable-${history[0].userTurn.id}`);
    expect(first.props.accessibilityRole).toBe('checkbox');
    expect(first.props.accessibilityState).toMatchObject({ checked: false });
    await press(view, `andeel-selectable-${history[0].reply!.id}`);
    await press(view, `andeel-selectable-${history[1].userTurn.id}`);
    expect(view.getByTestId(`andeel-selectable-${history[0].reply!.id}`).props.accessibilityState).toMatchObject({ checked: true });
    expect(view.getByTestId(`andeel-selectable-${history[1].reply!.id}`).props.accessibilityState).toMatchObject({ checked: false });
    expect(view.getByText(copy.count(2))).toBeTruthy();
    // R3 WP6: another part is added, and its count says so; a message of it is left out by pressing it.
    expect(view.getByTestId('andeel-replay-selection-more').props.children).toBe(replayPartsCopy('ar').moreHint);
    await press(view, `andeel-selectable-${history[0].userTurn.id}`);
    expect(view.queryByTestId('andeel-replay-selection-more')).toBeNull();
    await press(view, `andeel-selectable-${history[0].userTurn.id}`);
    expect(view.getByText(copy.count(3))).toBeTruthy();
    await press(view, `andeel-selectable-${history[0].reply!.id}`);
    expect(view.getByText(replayPartsCopy('ar').countInParts(2, 2))).toBeTruthy();
    expect(view.getByTestId(`andeel-selectable-${history[0].reply!.id}`).props.accessibilityState).toMatchObject({ checked: false });
    await press(view, `andeel-selectable-${history[0].reply!.id}`);
    await press(view, `andeel-selectable-${history[0].reply!.id}`);
    await press(view, `andeel-selectable-${history[0].userTurn.id}`);
    expect(view.getByText(copy.count(2))).toBeTruthy();
    // The mark is in the END gutter: the left for Arabic.
    expect(style(view.getByTestId(`andeel-selection-mark-${history[0].reply!.id}`)).left).toBeDefined();
    await press(view, 'andeel-replay-cancel');
    expect(view.queryByTestId('andeel-selection-title')).toBeNull();
    expect(view.getByTestId('andeel-conversation-input').props.value).toBe('كلمات لم تُرسل بعد');
    expect(replayTransport.commands).toHaveLength(0);
    // The Conversation ↔ Analysis transition is exactly where it was.
    await press(view, 'andeel-depth-to-analysis');
    expect(opened.count).toBe(1);
  });

  it('English: the whole conversation opens in ONE act from the ASIDE - no selection, no Save - and is handed to the player', async () => {
    const { view, replayTransport, handed } = await mounted('en');
    await press(view, 'andeel-replay-entry');
    await press(view, 'andeel-replay-choose-whole');
    expect(view.queryByTestId('andeel-selection-title')).toBeNull();
    expect(view.queryByTestId('andeel-replay-menu')).toBeNull();
    expect(replayTransport.commands).toHaveLength(1);
    expect(replayTransport.commands[0].target).toEqual({ kind: 'WHOLE' });
    // Busy while it opens, said to assistive technology only: there is no saving sentence.
    expect(view.getByTestId('andeel-replay-notice-opening').props.accessibilityState).toMatchObject({ busy: true });
    await act(async () => {
      replayTransport.commands[0].answer(openedAnswer());
      await flush();
    });
    expect(handed).toHaveLength(1);
    expect(view.queryByTestId('andeel-replay-notice-opening')).toBeNull();
    expect(view.queryByTestId('andeel-replay-notice')).toBeNull();
    expect(view.getByTestId('andeel-conversation-composer')).toBeTruthy();
    for (const retired of ['andeel-replay-save', 'andeel-replay-notice-open-head']) expect(view.queryByTestId(retired)).toBeNull();
  });

  it('an act that did not work says so on one line with Try again, which re-sends the SAME command', async () => {
    const { view, replayTransport } = await mounted('en');
    const copy = replayEntryCopy('en');
    await press(view, 'andeel-replay-entry');
    await press(view, 'andeel-replay-choose-whole');
    await act(async () => {
      replayTransport.commands[0].answer({ kind: 'OUTCOME_UNKNOWN' });
      await flush();
    });
    expect(view.getByText(copy.failed)).toBeTruthy();
    await press(view, 'andeel-replay-notice-try-again');
    expect(replayTransport.commands.map((c) => c.commandId)).toEqual(['cmd-1', 'cmd-1']);
  });

  it('not available is said plainly, with nothing to try again', async () => {
    const { view, replayTransport } = await mounted('ar');
    await press(view, 'andeel-replay-entry');
    await press(view, 'andeel-replay-choose-whole');
    await act(async () => {
      replayTransport.commands[0].answer({ kind: 'REFUSED_BY_SERVER', refusal: 'RECORDING_UNAVAILABLE' });
      await flush();
    });
    expect(view.getByText(replayEntryCopy('ar').notAvailable)).toBeTruthy();
    expect(view.queryByTestId('andeel-replay-notice-try-again')).toBeNull();
  });
});

describe('S8B-07 CP2-A.1 — saving is said, and a save not done offers Try again (O-3, RS-01 … RS-05)', () => {
  it('the Copy Gate rows, word for word; RS-01 and RS-05 are the existing approved rows, not copies', () => {
    expect(REPLAY_SAVE_COPY_GATE.status).toMatch(/CLOSED — 2026-11-27/u);
    expect(Object.values(REPLAY_SAVE_COPY_ROWS).map((r) => [r.id, r.ar, r.en, r.status, r.enStatus])).toEqual([
      ['RS-02', 'فتح إعادة العرض', 'Open Replay', 'APPROVED', 'APPROVED'],
      ['RS-03', 'جارٍ حفظ إعادة العرض…', 'Saving Replay…', 'APPROVED', 'APPROVED'],
      ['RS-04', 'تعذّر حفظ إعادة العرض', "Replay couldn't be saved", 'APPROVED', 'APPROVED'],
    ]);
    expect(REPLAY_SAVE_REUSED_ROWS).toEqual({ 'RS-01': 'savedPart', 'RS-05': 'tryAgain' });
    for (const language of ['ar', 'en'] as const) {
      expect(replaySaveCopy(language).savedPart).toBe(REPLAY_ENTRY_COPY_ROWS.savedPart[language]);
      expect(replaySaveCopy(language).tryAgain).toBe(REPLAY_ENTRY_COPY_ROWS.tryAgain[language]);
    }
    // The S7-02 registry keeps its 16 rows, none duplicated.
    expect(Object.keys(REPLAY_ENTRY_COPY_ROWS)).toHaveLength(16);
    const shipped = Object.values(REPLAY_ENTRY_COPY_ROWS).flatMap((r) => [r.ar, r.en]);
    for (const row of Object.values(REPLAY_SAVE_COPY_ROWS)) expect(shipped).not.toContain(row.ar);
  });

  it('Arabic: «فتح إعادة العرض» opens exactly the part chosen; busy while it opens; a part that did not work says so, and RS-05 sends it again', async () => {
    const { view, history, replayTransport, handed } = await mounted('ar');
    const copy = replayEntryCopy('ar');
    const words = replaySaveCopy('ar');
    await press(view, 'andeel-replay-entry');
    await press(view, 'andeel-replay-choose-part');
    await press(view, `andeel-selectable-${history[1].userTurn.id}`);
    // One human message, alone: its answer is not added (principle 5).
    expect(view.getByTestId(`andeel-selectable-${history[1].reply!.id}`).props.accessibilityState).toMatchObject({ checked: false });
    expect(view.getByText(copy.count(1))).toBeTruthy();
    expect(view.getByTestId('andeel-replay-open').props.accessibilityLabel).toBe(words.openReplay);
    await press(view, 'andeel-replay-open');
    const id = history[1].userTurn.id.toLowerCase();
    expect(replayTransport.commands[0].target).toEqual({ kind: 'PART', parts: [{ firstTurnId: id, lastTurnId: id }] });
    expect(view.getByTestId('andeel-replay-open').props.accessibilityState).toMatchObject({ busy: true });
    expect(view.queryByText(words.saving)).toBeNull();
    await act(async () => {
      replayTransport.commands[0].answer({ kind: 'NOT_ADMITTED' });
      await flush();
    });
    expect(view.getByTestId('andeel-replay-problem').props.children).toBe(copy.failed);
    expect(view.queryByText(words.saveFailed)).toBeNull();
    expect(view.getByTestId('andeel-replay-try-again').props.accessibilityLabel).toBe(words.tryAgain);
    expect(view.queryByTestId('andeel-replay-notice')).toBeNull();
    await press(view, 'andeel-replay-try-again');
    expect(replayTransport.commands.map((c) => c.commandId)).toEqual(['cmd-1', 'cmd-1']);
    await act(async () => {
      replayTransport.commands[1].answer(openedAnswer({ coverage: 'SELECTED_EXCERPT', momentCount: 1 }));
      await flush();
    });
    expect(handed).toHaveLength(1);
    expect(view.queryByTestId('andeel-selection-title')).toBeNull();
    expect(view.getByTestId('andeel-conversation-composer')).toBeTruthy();
  });
});

describe('S7-05 — the English of the S7-02 rows (Product Owner decision D2, 2026-10-20)', () => {
  /** Word for word as the Product Owner approved it. */
  const APPROVED_ENGLISH = {
    replayName: 'Conversation replay',
    whole: 'The whole conversation',
    part: 'Part of the conversation',
    savedDraft: 'Saved draft',
    pickHint: 'The first and last messages of the part',
    save: 'Save',
    openHead: 'A Replay that includes the latest message can only be shown once the conversation continues.',
    savedWhole: 'The whole conversation was saved for a Replay.',
    savedPart: 'The selected part was saved for a Replay.',
    changed: 'Something changed since you made this selection. Please select again.',
    notProvable: "This selection can't be saved as one continuous part.",
    unconfirmed: "We couldn't confirm whether it was saved.",
  } as const;

  it('every one of the 12 rows and the message count is APPROVED in English, word for word; no row is PROPOSED', () => {
    const en = replayEntryCopy('en');
    for (const [key, text] of Object.entries(APPROVED_ENGLISH)) {
      const row = REPLAY_ENTRY_COPY_ROWS[key as keyof typeof APPROVED_ENGLISH];
      expect(row.enStatus).toBe('APPROVED');
      expect(row.en).toBe(text);
      expect(en[key as keyof typeof APPROVED_ENGLISH]).toBe(text);
    }
    for (const row of Object.values(REPLAY_ENTRY_COPY_ROWS)) expect(row.enStatus).toBe('APPROVED');
    expect(REPLAY_ENTRY_COPY_GATE.englishProposed).toEqual([]);
    expect(REPLAY_ENTRY_COPY_GATE.englishApproved).toEqual(expect.arrayContaining([...Object.keys(APPROVED_ENGLISH), 'count']));
    expect(REPLAY_ENTRY_COPY_GATE.englishApproval).toMatch(/^S7-05 ENGLISH COPY APPROVAL — 2026-10-20/u);
  });

  it('the message count keeps its plural rule, with no brackets in what is shown', () => {
    const en = replayEntryCopy('en');
    expect(en.count(1)).toBe('1 message');
    expect(en.count(2)).toBe('2 messages');
    expect(en.count(11)).toBe('11 messages');
    for (const n of [1, 2, 7]) expect(en.count(n)).not.toMatch(/[()[\]/]/u);
  });
});

it('R3 WP6: the count of parts keeps its plural rule in both languages', () => {
  expect([2, 3, 10, 11, 99, 100].map((n) => replayPartsCopy('ar').countInParts(12, n))).toEqual(['جزأين', '3 أجزاء', '10 أجزاء', '11 جزءًا', '99 جزءًا', '100 جزء'].map((p) => `${replayEntryCopy('ar').count(12)} في ${p}`));
  expect(replayPartsCopy('en').countInParts(12, 2)).toBe('12 messages in 2 parts');
});
