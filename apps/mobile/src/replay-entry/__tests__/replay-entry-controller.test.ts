/**
 * S7-02 — the Replay entry owner: the hint versus the real permission, the ONE open act, a part chosen by message id and
 * opened EXACTLY as chosen, one command per attempt, the three outcomes and Try again, and a conversation that is read and
 * never written.
 *
 * RE-ANCHORED by REPLAY-RECOVERY-01 (0209; the Product Owner's D-01 .. D-10 and the architectural clarification of
 * 2026-12-01). The entry no longer saves a draft: Replay → the whole conversation, a part, one message or a call → watch,
 * in one act that opens a finalized version. A part is opened EXACTLY as the reader chose it - never extended to ANDEEL's
 * answer and never shortened (principle 5) - and nothing about the analysis or the committed units decides what may be
 * chosen. The earlier tests asserted the retired draft flow (save, the saved draft offered again, revise with an expected
 * revision, a proven unit range) and no longer describe the product.
 */
import { exchange } from '../../conversation/__fixtures__/conversation';
import {
  REPLAY_HINT_RETRY_MS,
  createReplayEntryController,
  mintReplayCommandId,
  partsOf,
  type ReplayEntryController,
  type ReplayOpenHandoff,
} from '../replay-entry-controller';
import {
  REPLAY_ID,
  SESSION,
  VERSION_ID,
  fakeConversation,
  fakeReplayTransport,
  flush,
  openedAnswer,
  timeline,
  type FakeConversation,
  type FakeReplayTransport,
} from '../__fixtures__/replay';

interface Rig {
  readonly controller: ReplayEntryController;
  readonly transport: FakeReplayTransport;
  readonly conversation: FakeConversation;
  readonly history: ReturnType<typeof exchange>[];
  readonly opened: ReplayOpenHandoff[];
  readonly timers: ManualTimers;
  current: boolean;
}

/** D-06: the controller's re-read timer, stepped by hand (no real time passes in these tests). */
interface ManualTimers {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
  pending(): number[];
  fire(): void;
}

function manualTimers(): ManualTimers {
  const queue: { id: number; ms: number; callback: () => void }[] = [];
  let next = 0;
  return {
    set(callback, ms) {
      next += 1;
      queue.push({ id: next, ms, callback });
      return next;
    },
    clear(handle) {
      const at = queue.findIndex((t) => t.id === handle);
      if (at >= 0) queue.splice(at, 1);
    },
    pending: () => queue.map((t) => t.ms),
    fire() {
      queue.shift()?.callback();
    },
  };
}

async function rig(options: { history?: ReturnType<typeof exchange>[]; open?: boolean; commit?: boolean; unreadable?: boolean } = {}): Promise<Rig> {
  const history = options.history ?? [exchange('one'), exchange('two'), exchange('three')];
  const transport = fakeReplayTransport({ events: options.commit === false ? [] : timeline(history), open: options.open });
  const conversation = fakeConversation(history);
  let n = 0;
  if (options.unreadable === true) transport.capabilityAnswer = { kind: 'UNAVAILABLE' };
  const holder = { current: true, opened: [] as ReplayOpenHandoff[] } as Rig;
  const timers = manualTimers();
  const controller = createReplayEntryController({
    sessionId: SESSION, transport, conversation, isCurrent: () => holder.current, newCommandId: () => `cmd-${(n += 1)}`,
    onOpened: (handoff) => holder.opened.push(handoff), setTimer: timers.set, clearTimer: timers.clear,
  });
  Object.assign(holder, { controller, transport, conversation, history, timers });
  controller.ensure();
  await flush();
  return holder;
}

async function choose(r: Rig, choice: 'WHOLE' | 'PART') {
  r.controller.openMenu();
  await flush();
  r.controller.choose(choice);
  await flush();
}

const user = (r: Rig, index: number) => r.history[index].userTurn.id.toLowerCase();
const reply = (r: Rig, index: number) => r.history[index].reply!.id.toLowerCase();
const HANDOFF = (origin: 'CONVERSATION' | 'ANALYSIS' = 'CONVERSATION'): ReplayOpenHandoff => ({
  sessionId: SESSION, replayId: REPLAY_ID, versionId: VERSION_ID, coverage: 'FULL_SOURCE', momentCount: 6, origin,
});

describe('S7-02 — the entry is a hint; the act is the permission', () => {
  // REPLAY-RECOVERY-01 RE-ANCHOR (D-06, P6). Previous pin: "a closed OR UNREADABLE hint draws nothing". An unreadable
  // hint is no longer a closed gate (the D-06 block below); the closed gate keeps exactly this result.
  it('a closed gate draws nothing — no entry and no slot — and reads no conversation', async () => {
    const closed = await rig({ open: false });
    expect(closed.controller.getState().status).toBe('HIDDEN');
    expect(closed.transport.calls.filter((c) => c.startsWith('head') || c.startsWith('events'))).toEqual([]);
    expect(closed.timers.pending()).toEqual([]);
  });

  it('D-02 / D-03: an empty conversation holds the slot; its first message brings the entry at once - committed, answered or not', async () => {
    const r = await rig({ history: [], commit: false });
    expect(r.controller.getState().status).toBe('RESERVED');
    r.controller.openMenu();
    expect(r.controller.getState().menu).toBeNull();
    r.conversation.set([exchange('just sent', { replyState: 'PENDING' })]);
    await flush();
    expect(r.controller.getState().status).toBe('AVAILABLE');
  });

  it('an open hint is not a permission: NOT_AVAILABLE_NOW is said as not available, nothing opens, and the hint is read again', async () => {
    const r = await rig();
    await choose(r, 'WHOLE');
    const reads = r.transport.calls.filter((c) => c === 'capability').length;
    r.transport.commands[0].answer({ kind: 'REFUSED_BY_SERVER', refusal: 'NOT_AVAILABLE_NOW' });
    await flush();
    expect(r.controller.getState()).toMatchObject({ notice: 'NOT_AVAILABLE', command: null, opened: null });
    expect(r.opened).toEqual([]);
    expect(r.transport.calls.filter((c) => c === 'capability').length).toBe(reads + 1);
  });
});

describe('REPLAY-RECOVERY-01 — one act: the whole conversation, a call, a part or one message', () => {
  it('the whole conversation opens in one act, and the player is handed the finalized version to watch', async () => {
    const r = await rig();
    await choose(r, 'WHOLE');
    expect(r.transport.commands).toHaveLength(1);
    expect(r.transport.commands[0]).toMatchObject({ kind: 'OPEN', commandId: 'cmd-1', sessionId: SESSION, target: { kind: 'WHOLE' } });
    expect(r.controller.getState()).toMatchObject({ menu: null, notice: 'OPENING', command: { id: 'cmd-1', scope: 'WHOLE', phase: 'OPENING' } });
    r.transport.commands[0].answer(openedAnswer());
    await flush();
    expect(r.opened).toEqual([HANDOFF()]);
    expect(r.controller.getState()).toMatchObject({ opened: HANDOFF(), notice: null, command: null });
    // Nothing about the committed units or the analysis was read for it.
    expect(r.transport.calls.filter((c) => c.startsWith('events') || c.startsWith('head'))).toEqual([]);
  });

  it('the Analysis opens the whole conversation by the same act; the player returns to the Analysis', async () => {
    const r = await rig();
    r.controller.openWhole('ANALYSIS');
    await flush();
    expect(r.transport.commands[0].target).toEqual({ kind: 'WHOLE' });
    r.transport.commands[0].answer(openedAnswer());
    await flush();
    expect(r.opened).toEqual([HANDOFF('ANALYSIS')]);
  });

  it('a finished call opens entire, named by its id', async () => {
    const r = await rig();
    r.controller.openCall('AAAAAAAA-0000-4000-8000-00000000000C');
    await flush();
    expect(r.transport.commands[0]).toMatchObject({ target: { kind: 'CALL', callId: 'aaaaaaaa-0000-4000-8000-00000000000c' } });
    r.transport.commands[0].answer(openedAnswer({ coverage: 'SELECTED_EXCERPT', momentCount: 4 }));
    await flush();
    expect(r.opened[0]).toMatchObject({ coverage: 'SELECTED_EXCERPT', momentCount: 4 });
  });

  it('one message opens EXACTLY that message: a human message alone does not bring ANDEEL\'s answer to it', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[1].userTurn.id);
    expect(r.controller.getState().selection!.range).toEqual({ parts: [{ firstTurnId: user(r, 1), lastTurnId: user(r, 1) }], messageIds: [user(r, 1)], messageCount: 1 });
    r.controller.confirm();
    await flush();
    expect(r.transport.commands[0].target).toEqual({ kind: 'PART', parts: [{ firstTurnId: user(r, 1), lastTurnId: user(r, 1) }] });
    r.transport.commands[0].answer(openedAnswer({ coverage: 'SELECTED_EXCERPT', momentCount: 1 }));
    await flush();
    expect(r.controller.getState().selection).toBeNull();
    expect(r.opened[0]).toMatchObject({ momentCount: 1, origin: 'CONVERSATION' });
  });

  it('ANDEEL\'s reply alone opens alone too', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[0].reply!.id);
    expect(r.controller.getState().selection!.range).toMatchObject({ messageIds: [reply(r, 0)], messageCount: 1 });
  });

  it('a part ending on a human message ends THERE: never extended to the answer, never shortened', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[0].userTurn.id);
    r.controller.toggle(r.history[1].userTurn.id);
    expect(r.controller.getState().selection!.range).toEqual({
      parts: [{ firstTurnId: user(r, 0), lastTurnId: user(r, 1) }], messageIds: [user(r, 0), reply(r, 0), user(r, 1)], messageCount: 3,
    });
    r.controller.confirm();
    await flush();
    expect(r.transport.commands[0].target).toEqual({ kind: 'PART', parts: [{ firstTurnId: user(r, 0), lastTurnId: user(r, 1) }] });
  });

  it('the two ends in either order make the same part; it is sent in the conversation\'s order', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[2].reply!.id);
    r.controller.toggle(r.history[0].userTurn.id);
    expect(r.controller.getState().selection!.range).toMatchObject({ parts: [{ firstTurnId: user(r, 0), lastTurnId: reply(r, 2) }], messageCount: 6 });
    r.controller.confirm();
    await flush();
    expect(r.transport.commands[0].target).toEqual({ kind: 'PART', parts: [{ firstTurnId: user(r, 0), lastTurnId: reply(r, 2) }] });
  });

  // R3 WP6 (`QAN-BL-REPLAY-SEL-01`): a third tap used to throw the part away and start again; several parts are one Replay.
  it('a third tap begins another part, and the next ends it there; both open as one Replay', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[0].userTurn.id);
    r.controller.toggle(r.history[0].reply!.id);
    expect(r.controller.getState().selection!.anchor).toBeNull();
    r.controller.toggle(r.history[2].reply!.id);
    expect(r.controller.getState().selection).toMatchObject({ anchor: reply(r, 2), range: { messageCount: 3 } });
    r.controller.toggle(r.history[2].userTurn.id);
    r.controller.confirm();
    await flush();
    expect(r.transport.commands[0].target).toEqual({ kind: 'PART', parts: [{ firstTurnId: user(r, 0), lastTurnId: reply(r, 0) }, { firstTurnId: user(r, 2), lastTurnId: reply(r, 2) }] });
  });

  it('a chosen message is left out by a tap on it: the part becomes two, and everything left out is nothing to open', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[0].userTurn.id);
    r.controller.toggle(r.history[1].userTurn.id);
    r.controller.toggle(r.history[0].reply!.id);
    expect(r.controller.getState().selection!.range).toMatchObject({ messageIds: [user(r, 0), user(r, 1)], parts: [{ firstTurnId: user(r, 0), lastTurnId: user(r, 0) }, { firstTurnId: user(r, 1), lastTurnId: user(r, 1) }] });
    r.controller.toggle(r.history[0].userTurn.id);
    r.controller.toggle(r.history[1].userTurn.id);
    expect(r.controller.getState().selection!.range).toBeNull();
    r.controller.confirm();
    await flush();
    expect(r.transport.commands).toEqual([]);
  });

  it('parts that meet are one; a tap twice on one message makes a part of it alone', async () => {
    const r = await rig();
    await choose(r, 'PART');
    for (const id of [user(r, 0), user(r, 0), user(r, 1), reply(r, 1), reply(r, 0), reply(r, 0)]) r.controller.toggle(id);
    expect(r.controller.getState().selection!.range).toMatchObject({ parts: [{ firstTurnId: user(r, 0), lastTurnId: reply(r, 1) }], messageCount: 4 });
  });

  it('partsOf is pure and exact: whatever order they were chosen in, nothing added, nothing removed; what is not displayed is no part', () => {
    const history = [exchange('a'), exchange('b'), exchange('c', { replyState: 'PENDING' })];
    const ids = history.flatMap((e) => [e.userTurn.id.toLowerCase(), ...(e.reply === null ? [] : [e.reply.id.toLowerCase()])]);
    expect(partsOf(history, [ids[4]!.toUpperCase(), ids[1]!, ids[0]!, 'not-displayed'])).toEqual({
      parts: [{ firstTurnId: ids[0], lastTurnId: ids[1] }, { firstTurnId: ids[4], lastTurnId: ids[4] }], messageIds: [ids[0], ids[1], ids[4]], messageCount: 3 });
    expect(partsOf(history, ['not-displayed'])).toBeNull();
    expect(partsOf(history, [])).toBeNull();
  });

  it('D-02 / D-03: the latest message, sent and not yet answered, is chosen and opened like any other', async () => {
    const pending = exchange('the latest, still pending', { replyState: 'PENDING' });
    const r = await rig({ history: [exchange('one'), pending], commit: false });
    await choose(r, 'PART');
    r.controller.toggle(pending.userTurn.id);
    expect(r.controller.getState().selection!.range).toMatchObject({ messageIds: [pending.userTurn.id.toLowerCase()], messageCount: 1 });
    r.controller.confirm();
    await flush();
    expect(r.transport.commands[0].target).toEqual({ kind: 'PART', parts: [{ firstTurnId: pending.userTurn.id.toLowerCase(), lastTurnId: pending.userTurn.id.toLowerCase() }] });
  });

  it('the committed-unit proof never decides what may be opened: unreadable events still let the part open', async () => {
    const r = await rig();
    r.transport.eventsAvailable = false;
    await choose(r, 'PART');
    expect(r.controller.getState().selection!.proof).toBe('UNAVAILABLE');
    r.controller.toggle(r.history[0].userTurn.id);
    r.controller.confirm();
    await flush();
    expect(r.transport.commands).toHaveLength(1);
  });

  it('a message that is not displayed cannot be chosen', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle('99999999-9999-4999-8999-999999999999');
    r.controller.confirm();
    await flush();
    expect(r.controller.getState().selection).toMatchObject({ chosen: [], anchor: null, range: null });
    expect(r.transport.commands).toEqual([]);
  });
});

describe('S7-02 — the selection is stable while the conversation moves', () => {
  it('an older page loading and a new message arriving move no end, and add nothing to the part', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[0].userTurn.id);
    r.controller.toggle(r.history[1].userTurn.id);
    const before = r.controller.getState().selection!.range;
    r.conversation.set([exchange('older'), ...r.history, exchange('newer', { replyState: 'PENDING' })]);
    await flush();
    expect(r.controller.getState().selection!.range).toEqual(before);
  });

  it('an end no longer displayed leaves no part, and nothing can be opened until the reader chooses again', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[2].userTurn.id);
    r.conversation.set(r.history.slice(0, 2));
    await flush();
    expect(r.controller.getState().selection!.range).toBeNull();
    r.controller.confirm();
    await flush();
    expect(r.transport.commands).toEqual([]);
  });
});

describe('REPLAY-RECOVERY-01 — three outcomes, and Try again', () => {
  it.each(['OUTCOME_UNKNOWN', 'NOT_ADMITTED'] as const)('%s: it did not work; Try again re-issues the SAME command, which the server answers from its own history', async (kind) => {
    const r = await rig();
    await choose(r, 'WHOLE');
    r.transport.commands[0].answer({ kind });
    await flush();
    expect(r.controller.getState()).toMatchObject({ notice: 'FAILED', command: { id: 'cmd-1', phase: 'FAILED', retrySame: true }, opened: null });
    r.controller.retry();
    await flush();
    expect(r.transport.commands).toHaveLength(2);
    expect(r.transport.commands[1]).toMatchObject({ commandId: 'cmd-1', target: { kind: 'WHOLE' } });
    r.transport.commands[1].answer(openedAnswer());
    await flush();
    expect(r.opened).toEqual([HANDOFF()]);
  });

  it('an open act that throws is never success and never failure: it is retried under the same id', async () => {
    const r = await rig();
    r.transport.open = () => Promise.reject(new Error('the network dropped'));
    await choose(r, 'WHOLE');
    expect(r.controller.getState()).toMatchObject({ notice: 'FAILED', command: { id: 'cmd-1', retrySame: true } });
  });

  it.each(['CHANGED', 'SOURCE_CHANGED', 'COMMAND_CONFLICT'] as const)('%s: nothing was opened; Try again opens anew under a NEW id', async (refusal) => {
    const r = await rig();
    await choose(r, 'WHOLE');
    r.transport.commands[0].answer({ kind: 'REFUSED_BY_SERVER', refusal });
    await flush();
    expect(r.controller.getState()).toMatchObject({ notice: 'FAILED', command: { phase: 'FAILED', retrySame: false } });
    r.controller.retry();
    await flush();
    expect(r.transport.commands[1]).toMatchObject({ commandId: 'cmd-2', target: { kind: 'WHOLE' } });
  });

  it.each(['UNAVAILABLE', 'RECORDING_UNAVAILABLE'] as const)('%s: said plainly as not available, with nothing to try again', async (refusal) => {
    const r = await rig();
    await choose(r, 'WHOLE');
    r.transport.commands[0].answer({ kind: 'REFUSED_BY_SERVER', refusal });
    await flush();
    expect(r.controller.getState()).toMatchObject({ notice: 'NOT_AVAILABLE', command: null });
    r.controller.retry();
    await flush();
    expect(r.transport.commands).toHaveLength(1);
  });

  // S7-05 D5, re-anchored by REPLAY-RECOVERY-01: the unconfirmed act is now the open act (the revision it used to be is
  // retired); a part keeps its ends through a failure, and Try again sends exactly them again under the SAME id.
  it('S7-05 D5 — an unconfirmed open is retried with the SAME command id and exactly the same two ends', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[1].userTurn.id);
    r.controller.confirm();
    await flush();
    r.transport.commands[0].answer({ kind: 'OUTCOME_UNKNOWN' });
    await flush();
    expect(r.controller.getState().selection).toMatchObject({ chosen: [user(r, 1)], problem: 'FAILED', command: { id: 'cmd-1', retrySame: true } });
    expect(r.controller.getState().notice).toBeNull();
    r.controller.retry();
    await flush();
    expect(r.transport.commands[1]).toMatchObject({ commandId: 'cmd-1', target: { kind: 'PART', parts: [{ firstTurnId: user(r, 1), lastTurnId: user(r, 1) }] } });
  });

  it('a part not available is said in the selection, and the reader may choose again', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[1].userTurn.id);
    r.controller.confirm();
    await flush();
    r.transport.commands[0].answer({ kind: 'REFUSED_BY_SERVER', refusal: 'UNAVAILABLE' });
    await flush();
    expect(r.controller.getState().selection).toMatchObject({ problem: 'NOT_AVAILABLE', command: null });
    r.controller.toggle(r.history[2].userTurn.id);
    expect(r.controller.getState().selection).toMatchObject({ problem: null, chosen: [user(r, 1), reply(r, 1), user(r, 2)], range: { messageCount: 3 } });
  });
});

describe('S7-02 — one act at a time, and its id', () => {
  it('while an act is opening nothing else is offered, sent, cancelled or changed', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[0].userTurn.id);
    r.controller.confirm();
    await flush();
    r.controller.toggle(r.history[2].userTurn.id);
    r.controller.cancel();
    r.controller.confirm();
    r.controller.openMenu();
    await flush();
    expect(r.controller.getState().selection).toMatchObject({ chosen: [user(r, 0)], command: { phase: 'OPENING' } });
    expect(r.transport.commands).toHaveLength(1);
    const whole = await rig();
    await choose(whole, 'WHOLE');
    whole.controller.openWhole('ANALYSIS');
    whole.controller.openCall('aaaaaaaa-0000-4000-8000-00000000000c');
    whole.controller.openMenu();
    whole.controller.dismissNotice();
    await flush();
    expect(whole.transport.commands).toHaveLength(1);
    expect(whole.controller.getState()).toMatchObject({ notice: 'OPENING', menu: null });
  });

  it('leaving a part that is not opening takes it away; the next part starts empty', async () => {
    const r = await rig();
    await choose(r, 'PART');
    r.controller.toggle(r.history[0].userTurn.id);
    r.controller.cancel();
    expect(r.controller.getState().selection).toBeNull();
    await choose(r, 'PART');
    expect(r.controller.getState().selection).toMatchObject({ chosen: [], anchor: null, range: null });
  });

  // R3 WP6: from a topic or its evidence - the same whole conversation, and where the player starts.
  it('openFrom opens the whole conversation and hands on where it starts; Try again keeps the place', async () => {
    const r = await rig();
    r.controller.openFrom('ANALYSIS', 7);
    await flush();
    expect(r.transport.commands[0].target).toEqual({ kind: 'WHOLE' });
    r.transport.commands[0].answer({ kind: 'NOT_ADMITTED' });
    await flush();
    expect(r.controller.getState()).toMatchObject({ notice: 'FAILED', opened: null });
    r.controller.retry();
    await flush();
    r.transport.commands.at(-1)!.answer(openedAnswer({}));
    await flush();
    expect(r.opened.at(-1)).toMatchObject({ origin: 'ANALYSIS', startAt: 7 });
  });

  it('the default command id is a UUID v4, a new one each time', () => {
    const ids = new Set(Array.from({ length: 50 }, () => mintReplayCommandId()));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  });
});

describe('S7-02 — the conversation is read, never written; a retired owner does nothing', () => {
  it('the owner only reads the conversation source', async () => {
    const history = [exchange('one'), exchange('two')];
    const source = { getState: jest.fn(() => ({ exchanges: history })), subscribe: jest.fn(() => () => undefined) };
    const transport = fakeReplayTransport({ events: timeline(history) });
    const controller = createReplayEntryController({ sessionId: SESSION, transport, conversation: Object.freeze(source), isCurrent: () => true, newCommandId: () => 'cmd-1' });
    controller.ensure();
    await flush();
    controller.openMenu();
    controller.choose('PART');
    controller.toggle(history[0].userTurn.id);
    controller.confirm();
    await flush();
    expect(Object.keys(source)).toEqual(['getState', 'subscribe']);
    expect(transport.commands).toHaveLength(1);
  });

  it('a late answer reaching a retired or replaced generation changes nothing and opens nothing', async () => {
    const r = await rig();
    await choose(r, 'WHOLE');
    r.current = false;
    r.transport.commands[0].answer(openedAnswer());
    await flush();
    expect(r.opened).toEqual([]);
    expect(r.controller.getState().opened).toBeNull();
    r.current = true;
    r.controller.retire();
    r.controller.openWhole('CONVERSATION');
    r.controller.openCall('aaaaaaaa-0000-4000-8000-00000000000c');
    await flush();
    expect(r.transport.commands).toHaveLength(1);
  });

  it('the not-available line goes when the conversation moves on; a failure stays until it is dismissed or the entry is opened again', async () => {
    const r = await rig();
    await choose(r, 'WHOLE');
    r.transport.commands[0].answer({ kind: 'REFUSED_BY_SERVER', refusal: 'UNAVAILABLE' });
    await flush();
    expect(r.controller.getState().notice).toBe('NOT_AVAILABLE');
    // An older page loading is not the conversation moving on: the line stays.
    r.conversation.set([exchange('older'), ...r.history]);
    await flush();
    expect(r.controller.getState().notice).toBe('NOT_AVAILABLE');
    r.conversation.set([exchange('older'), ...r.history, exchange('four')]);
    await flush();
    expect(r.controller.getState().notice).toBeNull();
    await choose(r, 'WHOLE');
    r.transport.commands[1].answer({ kind: 'OUTCOME_UNKNOWN' });
    await flush();
    r.conversation.set([...r.history, exchange('five')]);
    await flush();
    expect(r.controller.getState().notice).toBe('FAILED');
    r.controller.dismissNotice();
    expect(r.controller.getState()).toMatchObject({ notice: null, command: null });
    await choose(r, 'WHOLE');
    r.transport.commands[2].answer({ kind: 'OUTCOME_UNKNOWN' });
    await flush();
    r.controller.openMenu();
    expect(r.controller.getState()).toMatchObject({ notice: null, command: null, menu: { open: true } });
  });
});

describe('REPLAY-RECOVERY-01 · D-06 (P6) — the entry stays: an unreadable hint is never a closed gate', () => {
  it('an unreadable first read draws nothing yet, is read again on its own, and the entry comes without a restart', async () => {
    const r = await rig({ unreadable: true });
    expect(r.controller.getState().status).toBe('UNKNOWN');
    expect(r.timers.pending()).toEqual([REPLAY_HINT_RETRY_MS[0]]);
    r.transport.capabilityAnswer = { kind: 'READ', creationAvailable: true };
    r.timers.fire();
    await flush();
    expect(r.controller.getState().status).toBe('AVAILABLE');
    expect(r.timers.pending()).toEqual([]);
  });

  it('a drawn entry stays drawn, and its menu stays open, when the hint read on opening cannot be read', async () => {
    const r = await rig();
    expect(r.controller.getState().status).toBe('AVAILABLE');
    r.transport.capabilityAnswer = { kind: 'UNAVAILABLE' };
    r.controller.openMenu();
    await flush();
    expect(r.controller.getState()).toMatchObject({ status: 'AVAILABLE', menu: { open: true } });
    expect(r.timers.pending()).toEqual([REPLAY_HINT_RETRY_MS[0]]);
    // The act, not the hint, is the permission: the whole conversation still opens from it.
    r.controller.choose('WHOLE');
    await flush();
    expect(r.transport.commands).toHaveLength(1);
  });

  it('only a confirmed closed gate takes the entry away', async () => {
    const r = await rig();
    r.transport.capabilityAnswer = { kind: 'UNAVAILABLE' };
    r.controller.openMenu();
    await flush();
    r.transport.capabilityAnswer = { kind: 'READ', creationAvailable: false };
    r.timers.fire();
    await flush();
    expect(r.controller.getState()).toMatchObject({ status: 'HIDDEN', menu: null });
    expect(r.timers.pending()).toEqual([]);
  });

  it('bounded: one timer at a time, the listed waits in turn, then the next move of the conversation asks again', async () => {
    const r = await rig({ unreadable: true });
    const waits: number[] = [];
    for (let i = 0; i < REPLAY_HINT_RETRY_MS.length; i += 1) {
      expect(r.timers.pending()).toHaveLength(1);
      waits.push(r.timers.pending()[0]!);
      r.timers.fire();
      await flush();
    }
    expect(waits).toEqual([...REPLAY_HINT_RETRY_MS]);
    expect(r.timers.pending()).toEqual([]);
    const reads = r.transport.calls.filter((c) => c === 'capability').length;
    r.transport.capabilityAnswer = { kind: 'READ', creationAvailable: true };
    r.conversation.set([...r.history, exchange('four')]);
    await flush();
    expect(r.transport.calls.filter((c) => c === 'capability').length).toBe(reads + 1);
    expect(r.controller.getState().status).toBe('AVAILABLE');
  });

  it('a retired entry leaves no timer behind', async () => {
    const r = await rig({ unreadable: true });
    expect(r.timers.pending()).toHaveLength(1);
    r.controller.retire();
    expect(r.timers.pending()).toEqual([]);
  });
});
