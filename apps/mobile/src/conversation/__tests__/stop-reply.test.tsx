/** R3 WP3 (`QAN-BL-CONV-01`) — the person stops ANDEEL's written reply: the wire, the owner, and what is shown. */
import { act, fireEvent, render } from '@testing-library/react-native';

import { ConversationSurface, STOP_RETRIES, conversationCopy, createConversationController } from '..';
import { ConversationTurnApiClient } from '../../runtime-entry';
import { exchange, flush, page, scriptedTransport, submitBody } from '../__fixtures__/conversation';

const SESSION = '11111111-1111-4111-8111-111111111111';

function rig() {
  const transport = scriptedTransport();
  const timers: { callback: () => void; ms: number }[] = [];
  const committed = jest.fn();
  let key = 0;
  const controller = createConversationController({
    sessionId: SESSION, transport, isCurrent: () => true, onReplyCommitted: committed, newSubmissionKey: () => `key-${(key += 1)}`,
    setTimer: (callback, ms) => { timers.push({ callback, ms }); return timers.length; }, clearTimer: () => undefined,
  });
  return { transport, controller, timers, committed };
}
const send = (r: ReturnType<typeof rig>, words: string) => { r.controller.setDraft(words); r.controller.send(); };

describe('the client', () => {
  it('names the message by its key and reads the exchange as it then stands; a message not arrived is said so', async () => {
    const stopped = exchange('words', { key: 'k', reply: '' });
    const calls: { url: string; body: unknown }[] = [];
    const client = (status: number, body: unknown) => new ConversationTurnApiClient({ baseUrl: 'https://api.test', fetch: (async (url: string, init: { body?: string }) => {
      calls.push({ url, body: JSON.parse(init.body ?? 'null') });
      return { ok: status < 400, status, json: async () => body };
    }) as never });
    expect(await client(200, submitBody(stopped, SESSION)).stopReply(SESSION, 'k')).toMatchObject({ kind: 'ANSWERED', exchange: { replyState: 'COMPLETED', reply: { content: '' } } });
    expect(calls[0]).toEqual({ url: `https://api.test/conversation/sessions/${SESSION}/turns/stop`, body: { idempotencyKey: 'k' } });
    expect(await client(404, { code: 'NOT_ADMITTED' }).stopReply(SESSION, 'k')).toEqual({ kind: 'NOT_ADMITTED' });
    expect(await client(404, {}).stopReply(SESSION, 'k')).toEqual({ kind: 'FAILED' });
    expect(await client(200, submitBody(stopped, SESSION)).stopReply(SESSION, 'other')).toEqual({ kind: 'FAILED' });
  });
});

describe('the owner', () => {
  it('a stop closes the exchange, the next message goes, and the request it ended changes nothing later', async () => {
    const r = rig();
    send(r, 'one'); send(r, 'two');
    r.controller.stopReply(); r.controller.stopReply();
    expect(r.transport.stops).toEqual(['key-1']);
    const stopped = exchange('one', { key: 'key-1', reply: '' });
    r.transport.answerStop({ kind: 'ANSWERED', exchange: stopped });
    await flush();
    expect(r.controller.getState()).toMatchObject({ stop: null, submission: { key: 'key-2' }, outbox: [] });
    expect(r.controller.getState().exchanges).toEqual([stopped]);
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: { ...stopped, reply: { ...stopped.reply!, content: 'late' } } });
    await flush();
    expect(r.controller.getState().exchanges).toEqual([stopped]);
    expect(r.committed).toHaveBeenCalledTimes(1);
  });

  it('pressed before the message arrived, it is asked again, a bounded number of times, then said', async () => {
    const r = rig();
    send(r, 'one');
    r.controller.stopReply();
    for (let n = 0; n <= STOP_RETRIES; n += 1) {
      r.transport.answerStop({ kind: 'NOT_ADMITTED' });
      await flush();
      if (n < STOP_RETRIES) r.timers[r.timers.length - 1].callback();
    }
    expect(r.transport.stops).toHaveLength(STOP_RETRIES + 1);
    expect(r.controller.getState()).toMatchObject({ stop: { key: 'key-1', phase: 'FAILED' }, submission: { key: 'key-1', phase: 'AWAITING' } });
    r.controller.stopReply();
    expect(r.controller.getState().stop).toEqual({ key: 'key-1', phase: 'STOPPING' });
  });

  it('nothing to stop: no message waiting, or a spoken one', async () => {
    const r = rig();
    r.controller.stopReply();
    r.controller.adopt({ ...exchange('said', { key: 'v', replyState: 'PENDING' }), voiceNote: { recordingId: 'r', available: true, availableUntil: null, durationMs: 1 } }, SESSION);
    r.controller.stopReply();
    expect(r.transport.stops).toEqual([]);
  });
});

it.each(['ar', 'en'] as const)('what is shown (%s): the act beside the waiting line, then the mark, and no empty reply', async (language) => {
  const r = rig();
  const copy = conversationCopy(language);
  const view = await render(<ConversationSurface controller={r.controller} language={language} insets={{ top: 0, right: 0, bottom: 0, left: 0 }} onOpenAnalysis={() => undefined} />);
  await act(async () => { await flush(); r.transport.answerRead(page([])); await flush(); });
  expect(view.queryByTestId('andeel-reply-stop')).toBeNull();
  await act(async () => { send(r, 'one'); await flush(); });
  expect(view.getByTestId('andeel-reply-stop').props.accessibilityLabel).toBe(copy.stopReply);
  await act(async () => { fireEvent.press(view.getByTestId('andeel-reply-stop')); await flush(); });
  await act(async () => { r.transport.answerStop({ kind: 'FAILED' }); await flush(); });
  expect(view.getByTestId('andeel-reply-stop-failed').props.children).toBe(copy.stopFailed);
  await act(async () => { fireEvent.press(view.getByTestId('andeel-reply-stop')); await flush(); });
  const stopped = exchange('one', { key: 'key-1', reply: '' });
  await act(async () => { r.transport.answerStop({ kind: 'ANSWERED', exchange: stopped }); await flush(); });
  expect(view.getByTestId(`andeel-reply-stopped-${stopped.userTurn.id}`).props.children).toBe(copy.replyStopped);
  expect(view.queryByTestId(`andeel-reply-${stopped.reply!.id}`)).toBeNull();
  expect(view.queryByTestId('andeel-reply-stop')).toBeNull();
  expect(view.getByTestId(`andeel-utterance-${stopped.userTurn.id}`)).toBeTruthy();
  // In a call the call answers what is written.
  await view.rerender(<ConversationSurface controller={r.controller} language={language} insets={{ top: 0, right: 0, bottom: 0, left: 0 }} onOpenAnalysis={() => undefined} replyStoppable={false} />);
  await act(async () => { send(r, 'two'); await flush(); });
  expect(view.getByTestId('andeel-conversation-awaiting')).toBeTruthy();
  expect(view.queryByTestId('andeel-reply-stop')).toBeNull();
});
