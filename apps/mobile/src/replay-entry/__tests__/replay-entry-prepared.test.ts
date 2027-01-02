/**
 * RECOVERY-01 Task 9 — a part a reply of ANDEEL's prepared opens in ONE act of the line, on the reader's tap, between
 * exactly the two turns the server resolved. It is never a selection, and it is never opened without the call.
 */
import { exchange } from '../../conversation/__fixtures__/conversation';
import { createReplayEntryController, type ReplayOpenHandoff } from '../replay-entry-controller';
import { SESSION, fakeConversation, fakeReplayTransport, flush, openedAnswer, timeline } from '../__fixtures__/replay';

async function rig() {
  const history = [exchange('one'), exchange('two'), exchange('three')];
  const transport = fakeReplayTransport({ events: timeline(history) });
  const opened: ReplayOpenHandoff[] = [];
  let n = 0;
  const controller = createReplayEntryController({
    sessionId: SESSION, transport, conversation: fakeConversation(history), isCurrent: () => true,
    newCommandId: () => `cmd-${(n += 1)}`, onOpened: (handoff) => opened.push(handoff),
  });
  controller.ensure();
  await flush();
  return { controller, transport, opened, history };
}

describe('RECOVERY-01 Task 9 — the prepared part', () => {
  it('opens exactly the two named turns, as one act of the line, and hands the player the version to watch', async () => {
    const r = await rig();
    expect(r.transport.commands).toHaveLength(0);
    const first = r.history[0]!.userTurn.id.toUpperCase();
    const last = r.history[1]!.reply!.id.toUpperCase();
    r.controller.openPrepared([{ firstTurnId: first, lastTurnId: last }]);
    await flush();
    expect(r.transport.commands).toHaveLength(1);
    expect(r.transport.commands[0]).toMatchObject({ sessionId: SESSION, target: { kind: 'PART', parts: [{ firstTurnId: first.toLowerCase(), lastTurnId: last.toLowerCase() }] } });
    expect(r.controller.getState()).toMatchObject({ notice: 'OPENING', selection: null, menu: null });
    // A second tap while it opens issues nothing.
    r.controller.openPrepared([{ firstTurnId: first, lastTurnId: last }]);
    expect(r.transport.commands).toHaveLength(1);
    r.transport.commands[0]!.answer(openedAnswer({ coverage: 'SELECTED_EXCERPT', momentCount: 4 }));
    await flush();
    expect(r.opened).toHaveLength(1);
    expect(r.opened[0]).toMatchObject({ origin: 'CONVERSATION', momentCount: 4 });
    expect(r.controller.getState()).toMatchObject({ notice: null, command: null });
  });

  it('a refusal is said on the line, as for the whole conversation; nothing opens', async () => {
    const r = await rig();
    r.controller.openPrepared([{ firstTurnId: r.history[0]!.userTurn.id, lastTurnId: r.history[0]!.reply!.id }]);
    await flush();
    r.transport.commands[0]!.answer({ kind: 'REFUSED_BY_SERVER', refusal: 'NOT_AVAILABLE_NOW' });
    await flush();
    expect(r.controller.getState()).toMatchObject({ notice: 'NOT_AVAILABLE', opened: null });
    expect(r.opened).toEqual([]);
  });
});

describe('RECOVERY-01 Task 9 v1.1 — a part the server could not find exactly', () => {
  it('opens the reader\'s own choice of part directly: nothing is issued until they choose and confirm', async () => {
    const r = await rig();
    r.controller.choosePart();
    await flush();
    expect(r.controller.getState().selection).toMatchObject({ scope: 'PART', chosen: [], range: null });
    expect(r.controller.getState().menu).toBeNull();
    expect(r.transport.commands).toHaveLength(0);
    // Once a selection is open, a second call changes nothing.
    r.controller.choosePart();
    expect(r.transport.commands).toHaveLength(0);
  });
});
