/**
 * W1A-01 — the production Conversation surface: frozen visual language, speaker sides, paragraph
 * direction, accessible names, the approved send / waiting / failure states, and nothing invented.
 */
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { AccessibilityInfo, FlatList, StyleSheet } from 'react-native';

import { QANDEEL_INITIALS, SPEAKER_TONES } from '../../attribution';
import { ConversationSurface, MAX_PENDING_SUBMISSIONS, conversationCopy, createConversationController, type ConversationController, type ConversationSelectionMark } from '..';
import type { ChromeLanguage } from '../../orientation-chrome';
import { CANONICAL_VISUAL } from '../visual/canonical-visual.generated';
import { typeStyle } from '../visual/theme';
import { exchange, flush, page, scriptedTransport, type ScriptedTransport } from '../__fixtures__/conversation';

const SESSION = '11111111-1111-4111-8111-111111111111';
const PALETTE = CANONICAL_VISUAL.palettes.DARK.standard;
const INSETS = { top: 44, right: 0, bottom: 34, left: 0 };

async function mounted(language: ChromeLanguage, history = [exchange('fixture: السلام عليكم', { reply: 'fixture: وعليكم السلام' })], readerName: string | null = null) {
  const transport = scriptedTransport();
  let key = 0;
  const controller = createConversationController({
    sessionId: SESSION,
    transport,
    isCurrent: () => true,
    onReplyCommitted: () => undefined,
    newSubmissionKey: () => `key-${(key += 1)}`,
    setTimer: () => null,
    clearTimer: () => undefined,
  });
  const opened = { count: 0 };
  const view = await render(
    <ConversationSurface controller={controller} language={language} insets={INSETS} onOpenAnalysis={() => { opened.count += 1; }} readerName={readerName} />,
  );
  await act(async () => {
    await flush();
  });
  if (transport.pending().reads > 0) {
    await act(async () => {
      transport.answerRead(page(history));
      await flush();
    });
  }
  return { view, controller, transport, opened };
}

const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

interface JsonNode { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null }
/** Every rendered host node under `root`, depth first. */
function walk(root: unknown): JsonNode[] {
  const out: JsonNode[] = [];
  const visit = (node: unknown) => {
    if (node === null || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    const n = node as JsonNode;
    out.push(n);
    (n.children ?? []).forEach(visit);
  };
  visit(root);
  return out;
}
const byTestId = (view: RenderResult, id: string) => walk(view.toJSON()).find((node) => node.props.testID === id)!;
/** The Text nodes under a node, with their rendered string. */
const texts = (root: unknown) =>
  walk(root).filter((node) => node.type === 'Text').map((node) => ({ node, text: (node.children ?? []).filter((c) => typeof c === 'string').join('') }));

async function type(view: RenderResult, text: string) {
  await fireEvent.changeText(view.getByTestId('qandeel-conversation-input'), text);
}

describe('W1A-01 — speaker sides follow the reader’s language; QANDEEL takes the other edge', () => {
  it('Arabic: the reader’s committed turn is on the RIGHT, bleeding to the edge; QANDEEL is on the LEFT', async () => {
    const { view, controller } = await mounted('ar');
    const [first] = controller.getState().exchanges;
    const utterance = style(view.getByTestId(`qandeel-utterance-${first.userTurn.id}`));
    expect(utterance.alignSelf).toBe('flex-end');
    expect(utterance.marginRight).toBe(-24);
    expect(utterance.borderTopLeftRadius).toBe(18);
    const reply = style(view.getByTestId(`qandeel-reply-${first.reply!.id}`));
    expect(reply.alignSelf).toBe('flex-start');
  });

  it('English: the reader’s committed turn is on the LEFT; QANDEEL is on the RIGHT', async () => {
    const { view, controller } = await mounted('en');
    const [first] = controller.getState().exchanges;
    const utterance = style(view.getByTestId(`qandeel-utterance-${first.userTurn.id}`));
    expect(utterance.alignSelf).toBe('flex-start');
    expect(utterance.marginLeft).toBe(-24);
    expect(utterance.borderTopRightRadius).toBe(18);
    expect(style(view.getByTestId(`qandeel-reply-${first.reply!.id}`)).alignSelf).toBe('flex-end');
  });

  it('the surface is an explicit left-to-right frame, so the platform’s global direction cannot move a side', async () => {
    const { view } = await mounted('ar');
    expect(style(view.getByTestId('qandeel-conversation')).direction).toBe('ltr');
  });
});

describe('W1A-01 — paragraph direction is independent of the speaker', () => {
  it('a mixed Arabic turn keeps each paragraph in its own direction on the reader’s side', async () => {
    // First-strong would read the first paragraph as left-to-right; its majority is Arabic.
    const mixed = exchange('fixture: Q3 numbers لسه ما وصلتش لحد دلوقتي\nfixture: The report is ready');
    const { view } = await mounted('ar', [mixed]);
    const slab = byTestId(view, `qandeel-utterance-${mixed.userTurn.id}`);
    const [arabic, english] = texts(slab).map(({ node }) => style(node));
    expect(arabic).toMatchObject({ textAlign: 'right', writingDirection: 'rtl' });
    expect(english).toMatchObject({ textAlign: 'left', writingDirection: 'ltr' });
    // Both paragraphs are still the READER's, on the reader's side.
    expect(style(slab).alignSelf).toBe('flex-end');
  });

  it('an English turn in an English reader’s conversation is left-to-right, and an Arabic reply in it is right-to-left', async () => {
    const turn = exchange('fixture: hello', { reply: 'أهلا بيك fixture' });
    const { view } = await mounted('en', [turn]);
    const reply = byTestId(view, `qandeel-reply-${turn.reply!.id}`);
    // COSMOS-FINAL-01 E-1: QANDEEL's badge stands before its words; the paragraph is the words themselves.
    const { node: paragraph } = texts(reply).find(({ text }) => text !== QANDEEL_INITIALS)!;
    expect(style(paragraph)).toMatchObject({ textAlign: 'right', writingDirection: 'rtl' });
    expect(style(reply).alignSelf).toBe('flex-end');
  });
});

describe('W1A-01 — the frozen roles: UTTERANCE is the committed turn, FIELD is the composer', () => {
  it('the committed turn and the composer paint their canonical roles; QANDEEL paints no surface; the World is the ground', async () => {
    const { view, controller } = await mounted('ar');
    const [first] = controller.getState().exchanges;
    expect(style(view.getByTestId(`qandeel-utterance-${first.userTurn.id}`)).backgroundColor).toBe(PALETTE.utterance);
    expect(style(view.getByTestId('qandeel-conversation-composer')).backgroundColor).toBe(PALETTE.field);
    expect(style(view.getByTestId(`qandeel-reply-${first.reply!.id}`)).backgroundColor).toBeUndefined();
    expect(style(view.getByTestId('qandeel-conversation')).backgroundColor).toBe(PALETTE.world);
    // The roles resolve through their canonical routes, never a copied literal.
    expect(PALETTE.routes.utterance.startsWith('qandeel.role.utterance.fill')).toBe(true);
    expect(PALETTE.routes.field.startsWith('qandeel.role.field.fill')).toBe(true);
  });

  it('text is set in the Estedad v8.5 static faces at the refined E3 roles, with no letter-spacing and no synthetic weight', async () => {
    const { view, controller } = await mounted('ar');
    const [first] = controller.getState().exchanges;
    const [{ node: paragraph }] = texts(byTestId(view, `qandeel-utterance-${first.userTurn.id}`));
    // UI-POLISH-01 RE-ANCHOR (Product Owner, 2026-11-16, "App-Wide Typography & Premium UI Refinement"). The original
    // protection was that a paragraph is the E3 body role in the Regular face (17 / 30) and the door is the action role in
    // the Medium face (14 / 23). It still holds: the same roles, the same faces, read through `typeStyle`, now at the
    // refined body 16 / 26 and action 14 / 22 (theme.ts). The exact numbers stay pinned, so no silent drift passes.
    expect(style(paragraph)).toMatchObject({ ...typeStyle('body'), fontFamily: 'Estedad-Regular', fontSize: 16, lineHeight: 26 });
    expect(style(paragraph).letterSpacing).toBeUndefined();
    expect(style(paragraph).fontWeight).toBeUndefined();
    const door = view.getByText(conversationCopy('ar').doorLabel);
    expect(style(door)).toMatchObject({ ...typeStyle('action'), fontFamily: 'Estedad-Medium', fontSize: 14, lineHeight: 22 });
  });
});

describe('W1A-01 — accessible names are the approved ones', () => {
  it.each(['ar', 'en'] as const)('%s: turns are read with their speaker, the composer and the depth control carry their names', async (language) => {
    const copy = conversationCopy(language);
    const { view, controller } = await mounted(language);
    const [first] = controller.getState().exchanges;
    expect(view.getByTestId(`qandeel-utterance-${first.userTurn.id}`).props.accessibilityLabel).toBe(copy.userTurnName(first.userTurn.content));
    expect(view.getByTestId(`qandeel-reply-${first.reply!.id}`).props.accessibilityLabel).toBe(copy.replyTurnName(first.reply!.content));
    const input = view.getByTestId('qandeel-conversation-input');
    expect(input.props.accessibilityLabel).toBe(copy.composerName);
    expect(input.props.placeholder).toBe(copy.composerPlaceholder);
    const door = view.getByTestId('qandeel-depth-to-analysis');
    expect(door.props.accessibilityLabel).toBe(copy.doorName);
    expect(door.props.accessibilityRole).toBe('button');
  });

  // UI-POLISH-01 RE-ANCHOR (Product Owner, 2026-11-16): the Arabic composer placeholder is the approved «اكتب هنا» (was
  // «كلامك هنا»); every other string, and the English 'Write here', is pinned exactly as before.
  it('the exact approved strings, both languages', () => {
    expect(conversationCopy('ar')).toMatchObject({
      composerPlaceholder: 'اكتب هنا', composerName: 'رسالتك لقنديل', sendName: 'إرسال', waitingForReply: 'في انتظار رد قنديل',
      sendUnconfirmed: 'تعذّر التأكد من إرسال الرسالة.', sendRefused: 'تعذّر إرسال الرسالة.', replyFailed: 'تعذّر إكمال رد قنديل.', historyUnavailable: 'تعذّر تحميل المحادثة.',
      tryAgain: 'إعادة المحاولة', doorLabel: 'تحليل المحادثة', doorName: 'تحليل المحادثة', backLabel: 'المحادثة', backName: 'المحادثة',
    });
    expect(conversationCopy('ar').userTurnName('x')).toBe('كلامك: x');
    expect(conversationCopy('ar').replyTurnName('x')).toBe('قنديل: x');
    expect(conversationCopy('en')).toMatchObject({
      composerPlaceholder: 'Write here', composerName: 'Your message to QANDEEL', sendName: 'Send', waitingForReply: "Waiting for QANDEEL's reply",
      sendUnconfirmed: "It couldn't be confirmed that the message was sent.", sendRefused: "The message wasn't sent.", replyFailed: "QANDEEL's reply couldn't be completed.",
      historyUnavailable: "The conversation didn't load.", tryAgain: 'Try again', doorLabel: 'Analysis', doorName: 'Analysis of this conversation',
      backLabel: 'Conversation', backName: 'Conversation',
    });
    expect(conversationCopy('en').userTurnName('x')).toBe('You: x');
    expect(conversationCopy('en').replyTurnName('x')).toBe('QANDEEL: x');
  });
});

describe('W1A-01 — the send flow as the Product Owner approved it', () => {
  it('Send is ABSENT without words, present with them, and is the only way to send', async () => {
    const { view, transport } = await mounted('ar', []);
    expect(view.queryByTestId('qandeel-conversation-send')).toBeNull();
    await type(view, '   ');
    expect(view.queryByTestId('qandeel-conversation-send')).toBeNull();
    await type(view, 'fixture: مرحبا');
    const send = view.getByTestId('qandeel-conversation-send');
    expect(send.props.accessibilityLabel).toBe('إرسال');
    const input = view.getByTestId('qandeel-conversation-input');
    // Enter is a new line; submitting from the keyboard is not a second send path.
    expect(input.props.multiline).toBe(true);
    expect(input.props.submitBehavior).toBe('newline');
    expect(input.props.onSubmitEditing).toBeUndefined();
    expect(transport.submissions).toHaveLength(0);
  });

  // Task 11 Corrective Round 01 RE-ANCHOR (Product Owner: "disabling the composer while waiting for Qandeel's response is
  // unacceptable"). Was: the words stay in the LOCKED composer (editable false, no Send). Still protected: the waiting
  // line, and the words become an UTTERANCE only when confirmed. Changed: the composer empties and stays editable, and
  // the words stand at once as a PROVISIONAL message - outlined, never the utterance fill.
  it('after Send the composer is free at once, the words stand as a PROVISIONAL message with the waiting line, and become an utterance only when confirmed', async () => {
    const { view, controller, transport } = await mounted('ar', []);
    await type(view, 'fixture: مرحبا');
    await fireEvent.press(view.getByTestId('qandeel-conversation-send'));

    const input = view.getByTestId('qandeel-conversation-input');
    expect(input.props.value).toBe('');
    expect(input.props.editable).toBe(true);
    // No words in the composer, so no Send (the rule of the FIELD is unchanged).
    expect(view.queryByTestId('qandeel-conversation-send')).toBeNull();
    expect(view.getByTestId('qandeel-conversation-awaiting').props.children).toBe('في انتظار رد قنديل');
    expect(view.queryAllByTestId(/^qandeel-utterance-/u)).toHaveLength(0);
    const provisional = view.getByTestId('qandeel-provisional-key-1');
    expect(texts(byTestId(view, 'qandeel-provisional-key-1')).map(({ text }) => text).join('')).toContain('fixture: مرحبا');
    // On the reader's edge, but not the committed role: no fill, an outline, the secondary ink; busy to a screen reader.
    expect(style(provisional)).toMatchObject({ alignSelf: 'flex-end', marginRight: -24, borderWidth: 1, borderColor: PALETTE.tertiary });
    expect(style(provisional).backgroundColor).toBeUndefined();
    expect(provisional.props.accessibilityLabel).toBe(conversationCopy('ar').userTurnName('fixture: مرحبا'));
    expect(provisional.props.accessibilityHint).toBe('في انتظار رد قنديل');
    expect(provisional.props.accessibilityState).toEqual({ busy: true });
    const [{ node: words }] = texts(byTestId(view, 'qandeel-provisional-key-1')).filter(({ text }) => text.includes('fixture:'));
    expect(style(words).color).toBe(PALETTE.secondary);

    const confirmed = exchange('fixture: مرحبا', { key: 'key-1' });
    await act(async () => {
      transport.answerSubmit({ kind: 'ANSWERED', exchange: confirmed });
      await flush();
    });
    expect(view.getByTestId('qandeel-conversation-input').props.value).toBe('');
    expect(view.getByTestId('qandeel-conversation-input').props.editable).toBe(true);
    expect(view.getByTestId(`qandeel-utterance-${confirmed.userTurn.id}`)).toBeTruthy();
    expect(view.queryByTestId('qandeel-conversation-awaiting')).toBeNull();
    expect(view.queryByTestId('qandeel-provisional-key-1')).toBeNull();
    expect(controller.getState().exchanges).toHaveLength(1);
  });

  it('Task 11 Corrective Round 01: while a reply is awaited the reader types and sends again; ONE request is in flight and the messages keep their order', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const { view, transport } = await mounted('en', []);
    announce.mockClear(); // the platform mock is shared by the suite: only this test's announcements are counted
    await type(view, 'fixture: first');
    await fireEvent.press(view.getByTestId('qandeel-conversation-send'));
    expect(announce.mock.calls).toEqual([["Waiting for QANDEEL's reply"]]);

    // Typing while the reply is awaited: kept, editable, Send present - and nothing is announced per keystroke.
    for (const typed of ['f', 'fi', 'fixture: second']) await type(view, typed);
    const input = view.getByTestId('qandeel-conversation-input');
    expect(input.props.value).toBe('fixture: second');
    expect(input.props.editable).toBe(true);
    expect(announce.mock.calls).toEqual([["Waiting for QANDEEL's reply"]]);
    await fireEvent.press(view.getByTestId('qandeel-conversation-send'));
    expect(view.getByTestId('qandeel-conversation-input').props.value).toBe('');
    expect(transport.submissions).toHaveLength(1);

    // Both stand provisionally, in the order sent, with the waiting line after the one that is in flight.
    const order = () => walk(view.toJSON()).map((node) => node.props.testID).filter((id): id is string => typeof id === 'string' && /^qandeel-(provisional-key|conversation-awaiting|utterance-|reply-)/u.test(id));
    expect(order()).toEqual(['qandeel-provisional-key-1', 'qandeel-conversation-awaiting', 'qandeel-provisional-key-2']);

    const first = exchange('fixture: first', { key: 'key-1', reply: 'fixture: reply one' });
    await act(async () => {
      transport.answerSubmit({ kind: 'ANSWERED', exchange: first });
      await flush();
    });
    // The first is the confirmed exchange now; the second is the one in flight, under its own key.
    expect(order()).toEqual([`qandeel-utterance-${first.userTurn.id}`, `qandeel-reply-${first.reply!.id}`, 'qandeel-provisional-key-2', 'qandeel-conversation-awaiting']);
    expect(transport.submissions.map((s) => s.submission)).toEqual([
      { content: 'fixture: first', idempotencyKey: 'key-1' },
      { content: 'fixture: second', idempotencyKey: 'key-2' },
    ]);
    // One announcement per item that is issued, and the reply's own - said last, so the reply's words are what is heard.
    expect(announce.mock.calls.map(([said]) => said)).toEqual(["Waiting for QANDEEL's reply", "Waiting for QANDEEL's reply", 'QANDEEL: fixture: reply one']);
    announce.mockRestore();
  });

  it('Task 11 Corrective Round 01: at the bound on unresolved submissions Send is not offered, the words stay in the composer, and the waiting line shows', async () => {
    const { view, transport } = await mounted('en', []);
    for (let index = 1; index <= MAX_PENDING_SUBMISSIONS; index += 1) {
      await type(view, `fixture: words ${index}`);
      await fireEvent.press(view.getByTestId('qandeel-conversation-send'));
    }
    await type(view, 'fixture: one too many');
    expect(view.queryByTestId('qandeel-conversation-send')).toBeNull();
    expect(view.getByTestId('qandeel-conversation-input').props.value).toBe('fixture: one too many');
    expect(view.getByTestId('qandeel-conversation-input').props.editable).toBe(true);
    expect(view.getByTestId('qandeel-conversation-awaiting')).toBeTruthy();
    expect(view.queryAllByTestId(/^qandeel-provisional-key-/u)).toHaveLength(MAX_PENDING_SUBMISSIONS);
    expect(transport.submissions).toHaveLength(1);
  });

  it('an unconfirmed send shows the approved line and Try again, which re-issues the SAME key', async () => {
    const { view, transport } = await mounted('en', []);
    await type(view, 'fixture: hello');
    await fireEvent.press(view.getByTestId('qandeel-conversation-send'));
    await act(async () => {
      transport.answerSubmit({ kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' });
      await flush();
      transport.answerRead({ kind: 'UNAVAILABLE', reason: 'NETWORK' });
      await flush();
    });
    expect(view.getByTestId('qandeel-conversation-unconfirmed')).toBeTruthy();
    expect(view.getByText("It couldn't be confirmed that the message was sent.")).toBeTruthy();
    // Task 11 Corrective Round 01 RE-ANCHOR. Was: the unconfirmed words stay in the composer, not editable. Still
    // protected: the approved line, Try again, the SAME key. Changed: the words stand provisionally with the unconfirmed
    // line as their hint, and the composer stays the reader's.
    expect(view.getByTestId('qandeel-conversation-input').props.value).toBe('');
    expect(view.getByTestId('qandeel-conversation-input').props.editable).toBe(true);
    expect(view.getByTestId('qandeel-provisional-key-1').props.accessibilityHint).toBe("It couldn't be confirmed that the message was sent.");
    expect(view.queryByTestId('qandeel-conversation-awaiting')).toBeNull();
    const retry = view.getByTestId('qandeel-conversation-send-retry');
    expect(retry.props.accessibilityLabel).toBe('Try again');
    await fireEvent.press(retry);
    expect(transport.submissions.map((s) => s.submission)).toEqual([
      { content: 'fixture: hello', idempotencyKey: 'key-1' },
      { content: 'fixture: hello', idempotencyKey: 'key-1' },
    ]);
  });

  it.each([
    ['ar', 'تعذّر إرسال الرسالة.'],
    ['en', "The message wasn't sent."],
  ] as const)('%s: a definitive refusal shows the approved "not sent" line, announces it, leaves the words editable, and offers NO retry', async (language, line) => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const { view, transport } = await mounted(language, []);
    await type(view, 'fixture: words');
    await fireEvent.press(view.getByTestId('qandeel-conversation-send'));
    await act(async () => {
      transport.answerSubmit({ kind: 'REFUSED', status: 422 });
      await flush();
    });
    const refused = view.getByTestId('qandeel-conversation-refused');
    const [{ node, text }] = texts(byTestId(view, 'qandeel-conversation-refused'));
    expect(text).toBe(line);
    expect(style(node).color).toBe(PALETTE.error);
    expect(refused).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(line);
    // No server word, no ambiguous-outcome wording, no retry control.
    expect(view.queryByText(conversationCopy(language).sendUnconfirmed)).toBeNull();
    expect(view.queryByTestId('qandeel-conversation-send-retry')).toBeNull();
    const input = view.getByTestId('qandeel-conversation-input');
    expect(input.props.value).toBe('fixture: words');
    expect(input.props.editable).toBe(true);
    expect(view.getByTestId('qandeel-conversation-send')).toBeTruthy();
    announce.mockRestore();
  });

  it('a committed turn whose reply failed shows the approved failure on QANDEEL’s side and NO retry', async () => {
    const failed = exchange('fixture: words', { replyState: 'FAILED' });
    const { view } = await mounted('ar', [failed]);
    const line = view.getByTestId(`qandeel-reply-failed-${failed.userTurn.id}`);
    expect(line.props.children).toBe('تعذّر إكمال رد قنديل.');
    expect(style(line)).toMatchObject({ alignSelf: 'flex-start', color: PALETTE.error });
    expect(view.getByTestId(`qandeel-utterance-${failed.userTurn.id}`)).toBeTruthy();
    expect(view.queryAllByText('إعادة المحاولة')).toHaveLength(0);
  });

  it('CTKL-01 QAN-BL-VOICE-10: a call reply that closed FAILED with no words reads as the approved failure, never an empty bubble', async () => {
    const base = exchange('fixture: words', { reply: '' });
    const silent = { ...base, deliveryState: 'FAILED' as const };
    const spoken = { ...exchange('fixture: more', { reply: 'fixture: a reply', order: 2 }), deliveryState: 'FAILED' as const };
    const { view } = await mounted('ar', [silent, spoken]);
    expect(view.getByTestId(`qandeel-reply-failed-${silent.userTurn.id}`).props.children).toBe('تعذّر إكمال رد قنديل.');
    expect(view.queryByTestId(`qandeel-reply-${silent.reply!.id}`)).toBeNull();
    // A FAILED call reply that has words keeps them (what was heard is the record).
    expect(view.getByTestId(`qandeel-reply-${spoken.reply!.id}`)).toBeTruthy();
    expect(view.queryByTestId(`qandeel-reply-failed-${spoken.userTurn.id}`)).toBeNull();
    expect(view.queryAllByText('إعادة المحاولة')).toHaveLength(0);
  });

  it('a committed turn still awaiting its reply shows the waiting line on QANDEEL’s side', async () => {
    const pending = exchange('fixture: words', { replyState: 'PENDING' });
    const { view } = await mounted('en', [pending]);
    const line = view.getByTestId(`qandeel-reply-pending-${pending.userTurn.id}`);
    expect(line.props.children).toBe("Waiting for QANDEEL's reply");
    expect(style(line).alignSelf).toBe('flex-end');
  });

  it('a history that did not load says so in the approved words, with Try again', async () => {
    const transport: ScriptedTransport = scriptedTransport();
    const controller: ConversationController = createConversationController({
      sessionId: SESSION, transport, isCurrent: () => true, onReplyCommitted: () => undefined, setTimer: () => null, clearTimer: () => undefined,
    });
    const view = await render(<ConversationSurface controller={controller} language="ar" insets={INSETS} onOpenAnalysis={() => undefined} />);
    await act(async () => {
      await flush();
      transport.answerRead({ kind: 'UNAVAILABLE', reason: 'SERVER_ERROR' });
      await flush();
    });
    expect(view.getByText('تعذّر تحميل المحادثة.')).toBeTruthy();
    await fireEvent.press(view.getByTestId('qandeel-conversation-history-retry'));
    expect(transport.reads).toHaveLength(2);
  });
});

describe('W1A-01 — nothing but the approved words and the one depth control', () => {
  it('every visible string is approved copy or the conversation’s own words; no server text, enum or opener', async () => {
    const failed = exchange('fixture: second', { replyState: 'FAILED' });
    const pending = exchange('fixture: third', { replyState: 'PENDING' });
    const { view } = await mounted('ar', [exchange('fixture: first', { reply: 'fixture: reply' }), failed, pending]);
    const copy = conversationCopy('ar');
    const approved = new Set([copy.doorLabel, copy.replyFailed, copy.waitingForReply, copy.tryAgain, copy.historyUnavailable, copy.sendUnconfirmed, QANDEEL_INITIALS]);
    const marks = new RegExp(`^[${String.fromCodePoint(0x200e)}${String.fromCodePoint(0x200f)}]`, 'u');
    const shown = texts(view.toJSON()).map(({ text }) => text.replace(marks, ''));
    expect(shown.length).toBeGreaterThan(3);
    for (const text of shown) {
      expect(approved.has(text) || text.startsWith('fixture:')).toBe(true);
    }
    // What a reader or a screen reader can meet: rendered text, accessible names and placeholders.
    const exposed = [
      ...shown,
      ...walk(view.toJSON()).flatMap((node) => [node.props.accessibilityLabel, node.props.placeholder].filter((v): v is string => typeof v === 'string')),
    ].join('\n');
    for (const internal of ['FAILED', 'PENDING', 'COMPLETED', 'GENERATING', 'session', 'runtime:', 'Conversation generation failed', 'اهلا', 'null', 'undefined']) {
      expect(exposed).not.toContain(internal);
    }
  });

  it('the only upper control is Conversation → Analysis — no Activity, Replay, Understanding, Settings, Voice or world switcher', async () => {
    const { view, opened } = await mounted('ar');
    const buttons = walk(view.toJSON()).filter((node) => node.props.accessibilityRole === 'button');
    // The door, and (with no words typed) nothing else.
    expect(buttons.map((node) => node.props.testID)).toEqual(['qandeel-depth-to-analysis']);
    await fireEvent.press(view.getByTestId('qandeel-depth-to-analysis'));
    expect(opened.count).toBe(1);
  });

  it('every control is at least 44 points in both axes', async () => {
    const { view } = await mounted('en');
    await type(view, 'fixture: words');
    for (const id of ['qandeel-depth-to-analysis', 'qandeel-conversation-send']) {
      const s = style(view.getByTestId(id));
      expect(s.minWidth as number).toBeGreaterThanOrEqual(44);
      expect(s.minHeight as number).toBeGreaterThanOrEqual(44);
    }
  });
});

describe('S8B-03 — the neutral slots: the surface draws what it is handed, and none of its words', () => {
  async function slotted(props: Partial<Parameters<typeof ConversationSurface>[0]>, history = [exchange('fixture: words', { reply: 'fixture: reply' })]) {
    const transport = scriptedTransport();
    const controller = createConversationController({
      sessionId: SESSION, transport, isCurrent: () => true, onReplyCommitted: () => undefined,
      newSubmissionKey: () => 'key-1', setTimer: () => null, clearTimer: () => undefined,
    });
    const view = await render(<ConversationSurface controller={controller} language="en" insets={INSETS} onOpenAnalysis={() => undefined} {...props} />);
    await act(async () => {
      transport.answerRead(page(history));
      await flush();
    });
    return { view, controller };
  }

  it('composerEnd stands at the END edge only while there are no words to send', async () => {
    const { view } = await slotted({ composerEnd: <></> });
    expect(view.getByTestId('qandeel-conversation-composer-end')).toBeTruthy();
    await type(view, 'fixture: words');
    expect(view.queryByTestId('qandeel-conversation-composer-end')).toBeNull();
    expect(view.getByTestId('qandeel-conversation-send')).toBeTruthy();
  });

  it('composerOverride takes the composer’s place on the same FIELD ground; the typed words stay in the controller', async () => {
    const { view, controller } = await slotted({});
    await type(view, 'fixture: kept');
    await act(async () => {
      await view.rerender(<ConversationSurface controller={controller} language="en" insets={INSETS} onOpenAnalysis={() => undefined} composerOverride={<></>} />);
    });
    expect(view.queryByTestId('qandeel-conversation-composer')).toBeNull();
    expect(style(view.getByTestId('qandeel-conversation-composer-override')).backgroundColor).toBe(PALETTE.field);
    expect(controller.getState().draft).toBe('fixture: kept');
  });

  it('threadTail follows the committed thread; utteranceBody draws its own slab, on the reader’s edge, for the exchanges it recognizes', async () => {
    const spoken = exchange('fixture: spoken words', { reply: 'fixture: answer' });
    const plain = exchange('fixture: typed words', { reply: 'fixture: answer two' });
    const { view } = await slotted({
      threadTail: <></>,
      utteranceBody: (e) => (e.userTurn.id === spoken.userTurn.id ? <></> : null),
    }, [spoken, plain]);
    expect(view.getByTestId('qandeel-conversation-tail')).toBeTruthy();
    const drawn = view.getByTestId(`qandeel-utterance-${spoken.userTurn.id}`);
    expect(drawn.props.accessible).not.toBe(true);
    expect(drawn.props.accessibilityLabel).toBeUndefined();
    // The place it sits in is not a surface: the body draws the slab (P4-C3 §1 has its own width and insets).
    expect(style(drawn).backgroundColor).toBeUndefined();
    expect(texts(view.toJSON())).not.toContain('fixture: spoken words');
    // An exchange the composition does not recognize is drawn here exactly as before.
    expect(view.getByTestId(`qandeel-utterance-${plain.userTurn.id}`).props.accessibilityLabel).toBe(conversationCopy('en').userTurnName('fixture: typed words'));
  });

  it('device finding: a follow to the newest survives the thread end growing again mid-animation; the reader’s own drag ends it', async () => {
    const toEnd = jest.spyOn(FlatList.prototype, 'scrollToEnd').mockImplementation(() => undefined);
    const frames: FrameRequestCallback[] = [];
    const raf = jest.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    const nextFrame = () => act(async () => {
      for (const callback of frames.splice(0)) callback(0);
    });
    try {
      const { view } = await slotted({ threadTail: <></> });
      const list = view.getByTestId('qandeel-conversation-thread');
      const scrolled = (y: number, content: number) => act(async () => {
        list.props.onScroll({ nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 390, height: content }, layoutMeasurement: { width: 390, height: 600 } } });
      });
      // RECOVERY-01 Task 10: the height reported is the content's real one (it used to be 2000 whatever the thread did).
      const grown = (height = 2000) => act(async () => {
        list.props.onContentSizeChange(390, height);
      });
      await grown(); // positioned at the newest once the history is read
      await nextFrame();
      await nextFrame();
      // placed again while the native list may still clamp it (RECOVERY-01 Task 11: the opening pin places it once more at once)
      expect(toEnd).toHaveBeenCalledTimes(4);
      await act(async () => {
        list.props.onScrollBeginDrag(); // (the pin's later placements are their own test below; a drag releases it)
      });
      // RECOVERY-01 Task 10: opening is over once the newest turn itself is on screen.
      await act(async () => {
        list.props.onViewableItemsChanged({ viewableItems: [{ index: 0 }], changed: [] });
      });
      await scrolled(1400, 2000); // the reader is at the newest
      toEnd.mockClear();
      await grown(); // the end grows: followed
      expect(toEnd).toHaveBeenCalledTimes(1);
      // A scroll the native list clamped short (it still had the previous height) is applied again over two frames.
      await nextFrame();
      await nextFrame();
      await nextFrame();
      expect(toEnd).toHaveBeenCalledTimes(3);
      toEnd.mockClear();
      await scrolled(1100, 2300); // mid-animation, still far from the new end
      await grown(2300); // it grows again before the animation lands: still followed
      expect(toEnd).toHaveBeenCalledTimes(1);
      await act(async () => {
        list.props.onScrollBeginDrag();
      });
      await nextFrame(); // the reader's drag cancels what was still to be applied
      expect(toEnd).toHaveBeenCalledTimes(1);
      await scrolled(400, 2300); // the reader drags up to read older turns
      await grown(2600);
      await nextFrame();
      expect(toEnd).toHaveBeenCalledTimes(1); // never pulled away from what they are reading
    } finally {
      toEnd.mockRestore();
      raf.mockRestore();
    }
  });

  // RECOVERY-01 Task 11 (device findings, 2026-12-12, iPhone): the surface opened in the middle of the conversation.
  it('RECOVERY-01 Task 11: opening pins the newest turn for a short while, placing it again on its own; the reader’s drag releases it', async () => {
    const toEnd = jest.spyOn(FlatList.prototype, 'scrollToEnd').mockImplementation(() => undefined);
    const raf = jest.spyOn(global, 'requestAnimationFrame').mockImplementation(() => 0);
    const wait = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });
    try {
      const { view } = await slotted({ threadTail: <></> });
      const list = view.getByTestId('qandeel-conversation-thread');
      expect(list.props.initialNumToRender).toBeGreaterThanOrEqual(10);
      await act(async () => { list.props.onContentSizeChange(390, 2000); });
      const opened = toEnd.mock.calls.length;
      await wait(350);
      expect(toEnd.mock.calls.length).toBeGreaterThanOrEqual(opened + 2); // placed again with no change of height
      await act(async () => { list.props.onScrollBeginDrag(); });
      const dragged = toEnd.mock.calls.length;
      await wait(300);
      expect(toEnd.mock.calls.length).toBe(dragged); // the place is the reader's
    } finally {
      toEnd.mockRestore();
      raf.mockRestore();
    }
  });

  // RECOVERY-01 Task 10 (device finding, 2026-12-10): the list moved by itself and did not answer a drag.
  describe('RECOVERY-01 Task 10 — the list is moved by the thread growing, never by its own layout', () => {
    const SELECTION = Object.freeze({ title: 'fixture: part', interactive: true, markOf: () => null, onToggle: () => undefined, bar: <></> });
    async function mounted(props: Partial<Parameters<typeof ConversationSurface>[0]> = {}) {
      const toEnd = jest.spyOn(FlatList.prototype, 'scrollToEnd').mockImplementation(() => undefined);
      const frames: FrameRequestCallback[] = [];
      const raf = jest.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => {
        frames.push(callback);
        return frames.length;
      });
      const { view, controller } = await slotted({ threadTail: <></>, ...props });
      const list = () => view.getByTestId('qandeel-conversation-thread');
      return {
        view, controller, toEnd,
        restore: () => { toEnd.mockRestore(); raf.mockRestore(); },
        nextFrame: () => act(async () => { for (const callback of frames.splice(0)) callback(0); }),
        sized: (height: number) => act(async () => { list().props.onContentSizeChange(390, height); }),
        scrolled: (y: number, content: number) => act(async () => {
          list().props.onScroll({ nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 390, height: content }, layoutMeasurement: { width: 390, height: 600 } } });
        }),
        rested: () => act(async () => { list().props.onMomentumScrollEnd(); }),
        visible: (...indices: number[]) => act(async () => { list().props.onViewableItemsChanged({ viewableItems: indices.map((index) => ({ index })), changed: [] }); }),
      };
    }
    /** Opened and resting at the newest turn of a 2000-high thread. */
    async function atNewest(props: Partial<Parameters<typeof ConversationSurface>[0]> = {}) {
      const m = await mounted(props);
      await m.sized(2000);
      await m.nextFrame();
      await m.nextFrame();
      await m.visible(0);
      await m.scrolled(1400, 2000);
      m.toEnd.mockClear();
      return m;
    }

    it('a height that only wavers while a follow is under way is the list measuring itself: it is not followed again (the heights the device reported)', async () => {
      const m = await atNewest();
      try {
        await m.sized(13729); // the thread grew: followed
        await m.scrolled(13004, 13729);
        await m.sized(13862); // taller than the follow aimed at: followed
        await m.sized(13729); // back down: the list's own layout
        await m.sized(13862);
        await m.sized(13729);
        await m.sized(13862);
        const calls = m.toEnd.mock.calls.length;
        for (let i = 0; i < 40; i += 1) await m.sized(i % 2 === 0 ? 13729 : 13862);
        expect(m.toEnd.mock.calls.length).toBe(calls); // forty more of them move nothing
        await m.sized(13995); // taller again: followed once
        expect(m.toEnd.mock.calls.length).toBe(calls + 1);
      } finally { m.restore(); }
    });

    it('a follow that came to rest short of the newest turn is over: the layout does not start it again', async () => {
      const m = await atNewest();
      try {
        await m.sized(2400);
        await m.nextFrame(); await m.nextFrame(); await m.nextFrame();
        await m.scrolled(1500, 2400); // 300 short of the end
        await m.rested();
        m.toEnd.mockClear();
        await m.sized(2500);
        await m.sized(2600);
        await m.nextFrame();
        expect(m.toEnd).not.toHaveBeenCalled();
      } finally { m.restore(); }
    });

    it('a follow that came to rest AT the newest turn still follows the next reply', async () => {
      const m = await atNewest();
      try {
        await m.sized(2400);
        await m.scrolled(1800, 2400);
        await m.rested();
        m.toEnd.mockClear();
        await m.sized(2300); // a shorter thread end (a reply's trailer left) is still the end
        expect(m.toEnd).toHaveBeenCalledTimes(1);
      } finally { m.restore(); }
    });

    it('while messages are being chosen nothing is followed, and entering the mode drops a follow still to be applied', async () => {
      const m = await atNewest();
      try {
        await m.sized(2400); // followed, with two more applications waiting on the next frames
        expect(m.toEnd).toHaveBeenCalledTimes(1);
        await m.view.rerender(<ConversationSurface controller={m.controller} language="en" insets={INSETS} onOpenAnalysis={() => undefined} threadTail={<></>} selection={SELECTION} />);
        await m.nextFrame(); await m.nextFrame(); await m.nextFrame();
        expect(m.toEnd).toHaveBeenCalledTimes(1); // the waiting applications were dropped
        await m.sized(2900); // every row is laid out again for the mode
        await m.sized(2700);
        await m.scrolled(2100, 2700); // even at the very end of the list
        await m.sized(3100);
        await m.nextFrame();
        expect(m.toEnd).toHaveBeenCalledTimes(1);
      } finally { m.restore(); }
    });

    it('leaving the mode leaves the list where the reader put it', async () => {
      const m = await atNewest({ selection: SELECTION });
      try {
        await m.scrolled(900, 2700);
        await m.view.rerender(<ConversationSurface controller={m.controller} language="en" insets={INSETS} onOpenAnalysis={() => undefined} threadTail={<></>} />);
        await m.sized(2300);
        await m.nextFrame();
        expect(m.toEnd).not.toHaveBeenCalled();
      } finally { m.restore(); }
    });

    it('opening is a follow: rows measured after the first placement still end at the newest turn, without animation', async () => {
      const m = await mounted();
      try {
        await m.sized(2242); // the first rows only
        await m.visible(); // the newest turn is not drawn yet
        await m.scrolled(1642, 2242); // the end of what is drawn so far is NOT the newest turn (what the device did)
        await m.scrolled(0, 2242);
        m.toEnd.mockClear();
        await m.sized(4724);
        await m.sized(8109);
        await m.sized(10177);
        await m.sized(10100); // a row measured shorter: placed again all the same
        expect(m.toEnd.mock.calls.length).toBeGreaterThanOrEqual(4);
        expect(m.toEnd.mock.calls.every(([options]) => options?.animated === false)).toBe(true);
        await m.visible(0);
        await m.scrolled(9500, 10100); // the newest turn is on screen at the end: opening is over
        m.toEnd.mockClear();
        await m.sized(10400); // a reply arrives: followed, animated
        expect(m.toEnd).toHaveBeenCalledTimes(1);
        expect(m.toEnd).toHaveBeenCalledWith({ animated: true });
      } finally { m.restore(); }
    });
  });
});

describe('COSMOS-FINAL-01 E-1 — every turn carries its speaker’s badge (PO UI-Polish Addendum, 2026-11-20)', () => {
  const badge = (view: RenderResult, id: string) => ({
    fill: style(byTestId(view, `qandeel-speaker-${id}`)).backgroundColor,
    initials: texts(byTestId(view, `qandeel-speaker-${id}`)).map(({ text }) => text).join(''),
  });

  it('Arabic: the reader’s turns carry «م ع» as separate letters, QANDEEL’s carry QA, each on one stable tone', async () => {
    const history = [exchange('fixture: one', { reply: 'fixture: r1' }), exchange('fixture: two', { reply: 'fixture: r2' })];
    const { view, controller } = await mounted('ar', history, 'منى عادل');
    const tones = SPEAKER_TONES.DARK;
    for (const turn of controller.getState().exchanges) {
      expect(badge(view, turn.userTurn.id)).toEqual({ fill: tones.READER.fill, initials: 'م ع' });
      expect(badge(view, turn.reply!.id)).toEqual({ fill: tones.QANDEEL.fill, initials: QANDEEL_INITIALS });
      // The badge stands at the turn's own edge: the reader's on the right, QANDEEL's on the left.
      expect(style(view.getByTestId(`qandeel-utterance-${turn.userTurn.id}`)).flexDirection).toBe('row-reverse');
      expect(style(view.getByTestId(`qandeel-reply-${turn.reply!.id}`)).flexDirection).toBe('row');
    }
    expect(tones.READER.fill).not.toBe(tones.QANDEEL.fill);
  });

  it('English: Latin initials are capitals written together; with no Name the reader’s badge is its tone alone', async () => {
    const named = await mounted('en', undefined, 'mona adel');
    const [first] = named.controller.getState().exchanges;
    expect(badge(named.view, first.userTurn.id).initials).toBe('MA');
    const nameless = await mounted('en');
    const [only] = nameless.controller.getState().exchanges;
    expect(badge(nameless.view, only.userTurn.id)).toEqual({ fill: SPEAKER_TONES.DARK.READER.fill, initials: '' });
  });

  it('the badge is a visual mark only: the turn keeps its one accessible name, and the badge is hidden from assistive technology', async () => {
    const { view, controller } = await mounted('ar', [exchange('fixture: one', { reply: 'fixture: r1' })], 'منى عادل');
    const [first] = controller.getState().exchanges;
    const copy = conversationCopy('ar');
    expect(view.getByTestId(`qandeel-utterance-${first.userTurn.id}`).props.accessibilityLabel).toBe(copy.userTurnName(first.userTurn.content));
    expect(byTestId(view, `qandeel-speaker-${first.userTurn.id}`).props.importantForAccessibility).toBe('no-hide-descendants');
    expect(byTestId(view, `qandeel-speaker-${first.userTurn.id}`).props.accessibilityElementsHidden).toBe(true);
  });

  it('rows are slightly tighter and the slab sits close around its words', async () => {
    const { view, controller } = await mounted('en', [exchange('fixture: one', { reply: 'fixture: r1' })], 'Mona Adel');
    const [first] = controller.getState().exchanges;
    const slab = style(view.getByTestId(`qandeel-utterance-${first.userTurn.id}`));
    expect([slab.marginTop, slab.paddingTop, slab.paddingBottom, slab.paddingRight]).toEqual([22, 8, 9, 14]);
    expect(style(view.getByTestId(`qandeel-reply-${first.reply!.id}`)).marginTop).toBe(12);
  });
});

describe('Task 11 Corrective Round 01 — the selection mark lies inside what is pressed, and a chosen message shows it on its whole row', () => {
  async function selecting(language: ChromeLanguage) {
    const history = [exchange('fixture: one', { reply: 'fixture: r1' }), exchange('fixture: two', { reply: 'fixture: r2' })];
    const toggled: string[] = [];
    const chosen = history[0].userTurn.id;
    const selection = {
      title: 'fixture: part', interactive: true, bar: <></>,
      markOf: (id: string): ConversationSelectionMark => ({ mark: id === chosen ? 'IN' : 'OUT', joinAbove: false, joinBelow: false }),
      onToggle: (id: string) => { toggled.push(id); },
    };
    const { view, controller } = await mounted(language, history);
    await act(async () => {
      await view.rerender(<ConversationSurface controller={controller} language={language} insets={INSETS} onOpenAnalysis={() => undefined} selection={selection} />);
    });
    return { view, history, toggled, chosen };
  }

  it.each([['ar', 'left'], ['en', 'right']] as const)('%s: the row spans both gutters and the mark stands inside it, at the reader’s END edge (%s)', async (language, end) => {
    const { view, history, toggled } = await selecting(language);
    for (const id of [history[0].userTurn.id, history[0].reply!.id, history[1].userTurn.id, history[1].reply!.id]) {
      const row = byTestId(view, `qandeel-selectable-${id}`);
      // The row reaches the screen edges (the thread's 24-point gutters) and gives the same room back to its message.
      expect(style(row)).toMatchObject({ marginHorizontal: -24, paddingHorizontal: 24 });
      // The mark is a descendant of the pressed row, and its whole frame is within the row's own box.
      const mark = walk(row).find((node) => node.props.testID === `qandeel-selection-mark-${id}`)!;
      expect(mark).toBeDefined();
      const frame = style(mark);
      expect(frame.position).toBe('absolute');
      expect(frame[end] as number).toBeGreaterThanOrEqual(0);
      expect((frame[end] as number) + (frame.width as number)).toBeLessThanOrEqual(24);
      expect(frame[end === 'left' ? 'right' : 'left']).toBeUndefined();
      expect(frame.top as number).toBeGreaterThanOrEqual(0);
      expect(mark.props.pointerEvents).toBe('none');
    }
    // Pressing the row is what toggles: the mark is part of it.
    await fireEvent.press(view.getByTestId(`qandeel-selectable-${history[1].reply!.id}`));
    expect(toggled).toEqual([history[1].reply!.id]);
  });

  it('a message that is in carries the pressed presence over its whole row; one that is out carries none; the message keeps its own place', async () => {
    const { view, history, chosen } = await selecting('ar');
    const tint = byTestId(view, `qandeel-selection-tint-${chosen}`);
    expect(style(tint)).toMatchObject({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(216,213,202,0.1)' });
    expect(tint.props.pointerEvents).toBe('none');
    expect(view.queryByTestId(`qandeel-selection-tint-${history[1].userTurn.id}`)).toBeNull();
    // The reader's slab still bleeds to the reader's screen edge, exactly as outside the mode.
    expect(style(view.getByTestId(`qandeel-utterance-${chosen}`))).toMatchObject({ alignSelf: 'flex-end', marginRight: -24, paddingRight: 24 });
    // Never colour alone: the checked state says it too.
    expect(view.getByTestId(`qandeel-selectable-${chosen}`).props.accessibilityState).toMatchObject({ checked: true });
  });
});
