/**
 * W1A-01 — the Conversation presentation owner: the Product Owner's send, retry and history rules.
 *
 * Every rule is asserted on the owner itself over a transport whose every answer the test decides,
 * so ordering, late answers and retirement are proven rather than raced.
 */
import {
  EARLY_REPLY_READS,
  EARLY_REPLY_READ_MS,
  ABANDONED_REPLY_RECHECKS,
  ABANDONED_REPLY_RECHECK_MS,
  MAX_PENDING_SUBMISSIONS,
  MAX_SUBMISSION_LENGTH,
  PREPARING_RECHECKS,
  PREPARING_RECHECK_MS,
  SUBMISSION_CONFIRMATION_WINDOW_MS,
  createConversationController,
  mintSubmissionKey,
  type ConversationController,
} from '..';
import type { ConversationFinishedCallView, ConversationHistoryOutcome } from '../../runtime-entry';
import { exchange, flush, page, scriptedTransport, type ScriptedTransport } from '../__fixtures__/conversation';

const SESSION = '11111111-1111-4111-8111-111111111111';

interface Rig {
  controller: ConversationController;
  transport: ScriptedTransport;
  catchUps: { count: number; pending: boolean[] };
  current: { value: boolean };
  timers: { callback: () => void; ms: number; cleared: boolean }[];
}

function rig(keys: string[] = ['key-1', 'key-2', 'key-3']): Rig {
  const transport = scriptedTransport();
  const catchUps = { count: 0, pending: [] as boolean[] };
  const current = { value: true };
  const timers: Rig['timers'] = [];
  const queue = [...keys];
  const controller = createConversationController({
    sessionId: SESSION,
    transport,
    isCurrent: () => current.value,
    onReplyCommitted: (reply) => {
      catchUps.count += 1;
      catchUps.pending.push(reply?.analysisPending === true);
    },
    newSubmissionKey: () => {
      const next = queue.shift();
      if (next === undefined) throw new Error('the test ran out of keys');
      return next;
    },
    setTimer: (callback, ms) => {
      const timer = { callback, ms, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer: (handle) => {
      (handle as { cleared: boolean }).cleared = true;
    },
  });
  return { controller, transport, catchUps, current, timers };
}

async function loaded(r: Rig, exchanges = [exchange('fixture: earlier words')]): Promise<void> {
  r.controller.ensureHistory();
  r.transport.answerRead(page(exchanges));
  await flush();
}

describe('W1A-01 — sending one logical submission', () => {
  // Task 11 Corrective Round 01 RE-ANCHOR (Product Owner: "disabling the composer while waiting for Qandeel's response is
  // unacceptable"). Was: the words stay in the LOCKED composer, typing is ignored, a second Send issues nothing. Still
  // protected: ONE request under a fresh key, and no committed utterance before the confirmation. Changed: Send empties
  // the composer at once, typing is kept, and a second Send is queued behind the first (still ONE request in flight).
  it('Send issues the composer words ONCE under a fresh key, frees the composer at once, and shows no committed utterance yet', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: السلام عليكم');
    r.controller.send();

    expect(r.transport.submissions).toEqual([{ sessionId: SESSION, submission: { content: 'fixture: السلام عليكم', idempotencyKey: 'key-1' } }]);
    const state = r.controller.getState();
    expect(state.submission).toEqual({ content: 'fixture: السلام عليكم', key: 'key-1', phase: 'AWAITING' });
    expect(state.draft).toBe('');
    expect(state.outbox).toEqual([]);
    // The unconfirmed words are NOT a committed utterance.
    expect(state.exchanges).toEqual([]);

    // Never locked: typing is kept, and a second Send waits its turn - no second request while the first is in flight.
    r.controller.setDraft('fixture: something else');
    expect(r.controller.getState().draft).toBe('fixture: something else');
    r.controller.send();
    expect(r.controller.getState().draft).toBe('');
    expect(r.controller.getState().outbox).toEqual([{ content: 'fixture: something else', key: 'key-2' }]);
    expect(r.transport.submissions).toHaveLength(1);
  });

  it('the server confirmation commits the exchange, clears the composer, frees it, and asks Analysis to catch up', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: hello');
    r.controller.send();
    const confirmed = exchange('fixture: hello', { key: 'key-1' });
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: confirmed });
    await flush();

    const state = r.controller.getState();
    expect(state.exchanges).toEqual([confirmed]);
    expect(state.submission).toBeNull();
    expect(state.draft).toBe('');
    expect(r.catchUps.count).toBe(1);
    expect(r.timers[0].cleared).toBe(true);
  });

  it('blank words are never sent, and nothing longer than the server admits can be typed', async () => {
    const r = rig();
    await loaded(r, []);
    for (const blank of ['', '   ', '\n\n', '\t ']) {
      r.controller.setDraft(blank);
      r.controller.send();
    }
    expect(r.transport.submissions).toHaveLength(0);
    r.controller.setDraft('x'.repeat(MAX_SUBMISSION_LENGTH + 10));
    expect(r.controller.getState().draft).toHaveLength(MAX_SUBMISSION_LENGTH);
  });

  it('every NEW submission gets a NEW key; a key is never reused for different words', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: first');
    r.controller.send();
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: exchange('fixture: first', { key: 'key-1' }) });
    await flush();
    r.controller.setDraft('fixture: second');
    r.controller.send();
    expect(r.transport.submissions.map((s) => [s.submission.idempotencyKey, s.submission.content])).toEqual([
      ['key-1', 'fixture: first'],
      ['key-2', 'fixture: second'],
    ]);
  });

  it('a committed turn whose reply FAILED stays in the conversation with its failure — and there is no reply retry', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    const failed = exchange('fixture: words', { key: 'key-1', replyState: 'FAILED' });
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: failed });
    await flush();

    expect(r.controller.getState().exchanges).toEqual([failed]);
    expect(r.controller.getState().submission).toBeNull();
    expect(r.catchUps.count).toBe(0);
    // No retry path exists for a confirmed reply failure: retrySubmission only acts on UNCONFIRMED.
    r.controller.retrySubmission();
    expect(r.transport.submissions).toHaveLength(1);
  });

  it('a definitive refusal commits nothing, gives the words back editable, and says they were not sent', async () => {
    for (const outcome of [{ kind: 'REFUSED', status: 409 } as const, { kind: 'NOT_ISSUED' } as const]) {
      const r = rig();
      await loaded(r, []);
      r.controller.setDraft('fixture: words');
      r.controller.send();
      r.transport.answerSubmit(outcome);
      await flush();
      const state = r.controller.getState();
      expect(state.submission).toBeNull();
      expect(state.refused).toBe(true);
      expect(state.draft).toBe('fixture: words');
      expect(state.exchanges).toEqual([]);
      // Editable, and no retry is implied: retrySubmission has nothing to act on.
      r.controller.setDraft('fixture: edited');
      expect(r.controller.getState().draft).toBe('fixture: edited');
      r.controller.retrySubmission();
      expect(r.transport.submissions).toHaveLength(1);
      // Sending again is a NEW submission under a NEW key, and it clears the line.
      r.controller.send();
      expect(r.transport.submissions[1].submission).toEqual({ content: 'fixture: edited', idempotencyKey: 'key-2' });
      expect(r.controller.getState().refused).toBe(false);
    }
  });

  it('emptying the composer after a refusal clears the "not sent" line', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    r.transport.answerSubmit({ kind: 'REFUSED', status: 422 });
    await flush();
    r.controller.setDraft('fixture: word');
    expect(r.controller.getState().refused).toBe(true);
    r.controller.setDraft('');
    expect(r.controller.getState().refused).toBe(false);
  });
});

describe('W1A-01 — an outcome the client cannot confirm', () => {
  it('is first resolved BY READING — a turn found under this key is the answer, and nothing is re-sent', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    r.transport.answerSubmit({ kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' });
    await flush();
    expect(r.transport.reads).toHaveLength(2);

    const admitted = exchange('fixture: words', { key: 'key-1', replyState: 'FAILED' });
    r.transport.answerRead(page([admitted]));
    await flush();
    expect(r.controller.getState().exchanges).toEqual([admitted]);
    expect(r.controller.getState().submission).toBeNull();
    // FAILED work is not re-entered: exactly the one submission was ever sent.
    expect(r.transport.submissions).toHaveLength(1);
  });

  it('a COMPLETED turn found by reading re-enters establishment with the SAME key — the one supported recovery', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    r.transport.answerSubmit({ kind: 'OUTCOME_UNKNOWN', reason: 'SERVER_ERROR' });
    await flush();
    const completed = exchange('fixture: words', { key: 'key-1' });
    r.transport.answerRead(page([completed]));
    await flush();

    expect(r.controller.getState().exchanges).toEqual([completed]);
    expect(r.transport.submissions.map((s) => s.submission)).toEqual([
      { content: 'fixture: words', idempotencyKey: 'key-1' },
      { content: 'fixture: words', idempotencyKey: 'key-1' },
    ]);
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: completed });
    await flush();
    // Still one exchange: the replay resolved to the same turn.
    expect(r.controller.getState().exchanges).toHaveLength(1);
    expect(r.catchUps.count).toBe(2);
  });

  // Task 11 Corrective Round 01 RE-ANCHOR. Was: the unconfirmed words stay in the LOCKED composer and typing is ignored.
  // Still protected: the submission stays UNCONFIRMED under its own key and is never sent again by itself. Changed: the
  // words are held by the submission (provisional), not by the composer, which stays the reader's.
  it('with no turn under this key, the words stay UNCONFIRMED and provisional — never sent again by themselves — and the composer stays free', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    r.transport.answerSubmit({ kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' });
    await flush();
    r.transport.answerRead(page([exchange('fixture: someone else', { key: 'other-key' })]));
    await flush();

    expect(r.controller.getState().submission).toEqual({ content: 'fixture: words', key: 'key-1', phase: 'UNCONFIRMED' });
    expect(r.controller.getState().draft).toBe('');
    expect(r.transport.submissions).toHaveLength(1);
    r.controller.send();
    r.controller.setDraft('fixture: edited');
    expect(r.transport.submissions).toHaveLength(1);
    expect(r.controller.getState().draft).toBe('fixture: edited');
    expect(r.controller.getState().submission).toEqual({ content: 'fixture: words', key: 'key-1', phase: 'UNCONFIRMED' });
  });

  it('"Try again" re-issues the SAME words under the SAME key, and the server answer is ONE exchange', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    r.transport.answerSubmit({ kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' });
    await flush();
    r.transport.answerRead({ kind: 'UNAVAILABLE', reason: 'NETWORK' });
    await flush();
    expect(r.controller.getState().submission?.phase).toBe('UNCONFIRMED');

    r.controller.retrySubmission();
    expect(r.controller.getState().submission?.phase).toBe('AWAITING');
    expect(r.transport.submissions[1].submission).toEqual({ content: 'fixture: words', idempotencyKey: 'key-1' });
    const confirmed = exchange('fixture: words', { key: 'key-1' });
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: confirmed });
    await flush();
    expect(r.controller.getState().exchanges).toEqual([confirmed]);
    expect(r.controller.getState().submission).toBeNull();
  });

  it('a submission with no answer inside the confirmation window is reconciled by reading, and a late answer still counts', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    expect(r.timers[0].ms).toBe(SUBMISSION_CONFIRMATION_WINDOW_MS);
    r.timers[0].callback();
    await flush();
    r.transport.answerRead(page([]));
    await flush();
    expect(r.controller.getState().submission?.phase).toBe('UNCONFIRMED');

    // The original request finally answers: it is authoritative for this key, so it is applied.
    const late = exchange('fixture: words', { key: 'key-1' });
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: late });
    await flush();
    expect(r.controller.getState().exchanges).toEqual([late]);
    expect(r.controller.getState().submission).toBeNull();
  });
});

describe('W1A-01 — the authoritative conversation-so-far', () => {
  it('reads the newest page once, oldest to newest, and keeps a committed turn whose reply failed', async () => {
    const r = rig();
    const history = [exchange('fixture: one'), exchange('fixture: two', { replyState: 'FAILED' }), exchange('fixture: three', { replyState: 'PENDING' })];
    r.controller.ensureHistory();
    r.controller.ensureHistory();
    expect(r.transport.reads).toEqual([{ sessionId: SESSION }]);
    r.transport.answerRead(page(history));
    await flush();
    expect(r.controller.getState().history).toBe('READY');
    expect(r.controller.getState().exchanges).toEqual(history);
  });

  it('a failed first read is UNAVAILABLE, and its "Try again" reads again', async () => {
    const r = rig();
    r.controller.ensureHistory();
    r.transport.answerRead({ kind: 'UNAVAILABLE', reason: 'SERVER_ERROR' });
    await flush();
    expect(r.controller.getState().history).toBe('UNAVAILABLE');
    r.controller.retryHistory();
    expect(r.controller.getState().history).toBe('LOADING');
    r.transport.answerRead(page([exchange('fixture: one')]));
    await flush();
    expect(r.controller.getState().history).toBe('READY');
  });

  it('older pages load backwards from the oldest held turn and never duplicate a turn', async () => {
    const r = rig();
    const older = [exchange('fixture: a', { order: 1 }), exchange('fixture: b', { order: 2 })];
    const newest = [exchange('fixture: c', { order: 3 }), exchange('fixture: d', { order: 4 })];
    r.controller.ensureHistory();
    r.transport.answerRead(page(newest, true));
    await flush();
    r.controller.loadOlder();
    r.controller.loadOlder();
    expect(r.transport.reads[1]).toEqual({ sessionId: SESSION, before: newest[0].userTurn.id });
    expect(r.transport.reads).toHaveLength(2);
    r.transport.answerRead(page([...older, newest[0]], false));
    await flush();
    expect(r.controller.getState().exchanges.map((e) => e.userTurn.content)).toEqual(['fixture: a', 'fixture: b', 'fixture: c', 'fixture: d']);
    expect(r.controller.getState().hasOlder).toBe(false);
    r.controller.loadOlder();
    expect(r.transport.reads).toHaveLength(2);
  });

  it('a newer report of the same turn replaces the older one (PENDING becomes COMPLETED)', async () => {
    const r = rig();
    const pending = exchange('fixture: words', { replyState: 'PENDING' });
    r.controller.ensureHistory();
    r.transport.answerRead(page([pending]));
    await flush();
    const answered = { ...pending, replyState: 'COMPLETED' as const, reply: { id: 'reply-1', content: 'fixture: reply', createdAt: pending.userTurn.createdAt } };
    r.controller.ensureHistory();
    r.transport.answerRead(page([answered]));
    await flush();
    expect(r.controller.getState().exchanges).toEqual([answered]);
  });

  it('CTKL-01 QAN-BL-VOICE-10: a refresh asked while a read is in flight is followed by ONE more read (never a stale end)', async () => {
    const r = rig();
    const pending = exchange('fixture: words', { replyState: 'PENDING' });
    r.controller.ensureHistory();
    r.transport.answerRead(page([pending]));
    await flush();
    // A refresh starts; the call's REPLY_END asks again while it is in flight: shared now, one read follows it.
    r.controller.ensureHistory();
    r.controller.ensureHistory();
    expect(r.transport.reads).toHaveLength(2);
    r.transport.answerRead(page([pending]));
    await flush();
    expect(r.transport.reads).toHaveLength(3);
    const failed = { ...pending, replyState: 'FAILED' as const };
    r.transport.answerRead(page([failed]));
    await flush();
    expect(r.controller.getState().exchanges).toEqual([failed]);
    expect(r.transport.reads).toHaveLength(3);
  });
});

describe('W1A-01 — a committed turn restored as PENDING (e.g. after a crash)', () => {
  const restoredKey = 'restored-key';
  const restored = () => exchange('fixture: words before the crash', { key: restoredKey, replyState: 'PENDING' });
  const fired = new WeakSet<object>();
  const armed = (r: Rig) => r.timers.filter((timer) => timer.ms === ABANDONED_REPLY_RECHECK_MS && !timer.cleared && !fired.has(timer));
  const fire = (timer: Rig['timers'][number]) => {
    fired.add(timer);
    timer.callback();
  };

  async function restoredRig(): Promise<{ r: Rig; pending: ReturnType<typeof restored> }> {
    const r = rig();
    const pending = restored();
    await loaded(r, [pending]);
    return { r, pending };
  }

  /** Fire the one armed re-check, answer its same-key replay, then answer the history read that follows. */
  async function recheck(r: Rig, replay: Parameters<ScriptedTransport['answerSubmit']>[0], reread: Parameters<ScriptedTransport['answerRead']>[0]) {
    const [timer] = armed(r);
    fire(timer);
    await flush();
    r.transport.answerSubmit(replay);
    await flush();
    r.transport.answerRead(reread);
    await flush();
  }

  it('before its lease can have expired nothing is sent: the turn stays PENDING and only one re-check is armed', async () => {
    const { r, pending } = await restoredRig();
    expect(r.controller.getState().exchanges).toEqual([pending]);
    expect(r.transport.submissions).toHaveLength(0);
    expect(armed(r)).toHaveLength(1);
    expect(ABANDONED_REPLY_RECHECK_MS).toBeGreaterThan(SUBMISSION_CONFIRMATION_WINDOW_MS);
    // A second read of the same PENDING turn arms nothing more.
    r.controller.ensureHistory();
    r.transport.answerRead(page([pending]));
    await flush();
    expect(armed(r)).toHaveLength(1);
    expect(r.transport.submissions).toHaveLength(0);
  });

  it('a live lease stays PENDING: the re-check is the SAME key and words, the server leaves it, and it is re-checked once more at most', async () => {
    const { r, pending } = await restoredRig();
    await recheck(r, { kind: 'ANSWERED', exchange: pending }, page([pending]));
    expect(r.transport.submissions.map((s) => s.submission)).toEqual([{ content: pending.userTurn.content, idempotencyKey: restoredKey }]);
    expect(r.controller.getState().exchanges).toEqual([pending]);
    expect(armed(r)).toHaveLength(1);
    await recheck(r, { kind: 'ANSWERED', exchange: pending }, page([pending]));
    // Still truthfully PENDING, and never polled again.
    expect(r.controller.getState().exchanges).toEqual([pending]);
    expect(armed(r)).toHaveLength(0);
    expect(r.transport.submissions).toHaveLength(ABANDONED_REPLY_RECHECKS);
    expect(r.transport.pending()).toEqual({ submits: 0, reads: 0 });
  });

  it('an expired, abandoned GENERATING turn converges to FAILED through the server recovery, and FAILED is never re-entered', async () => {
    const { r, pending } = await restoredRig();
    const failed = { ...pending, replyState: 'FAILED' as const };
    await recheck(r, { kind: 'ANSWERED', exchange: failed }, page([failed]));
    expect(r.controller.getState().exchanges).toEqual([failed]);
    expect(armed(r)).toHaveLength(0);
    expect(r.transport.submissions).toHaveLength(1);
    expect(r.catchUps.count).toBe(0);
    // A later read of the same FAILED turn arms nothing: no reopening, no replacement turn.
    r.controller.ensureHistory();
    r.transport.answerRead(page([failed]));
    await flush();
    expect(armed(r)).toHaveLength(0);
    expect(r.transport.submissions).toHaveLength(1);
  });

  it('a late COMPLETED converges from the reread, and the Analysis owners are asked to catch up', async () => {
    const { r, pending } = await restoredRig();
    const completed = { ...pending, replyState: 'COMPLETED' as const, reply: { id: 'reply-late', content: 'fixture: late reply', createdAt: pending.userTurn.createdAt } };
    // The replay itself still sees GENERATING; the history read that follows has the reply.
    await recheck(r, { kind: 'ANSWERED', exchange: pending }, page([completed]));
    expect(r.controller.getState().exchanges).toEqual([completed]);
    expect(r.catchUps.count).toBe(1);
    expect(armed(r)).toHaveLength(0);
    expect(r.transport.submissions).toHaveLength(1);
  });

  it('an unanswerable re-check still rereads the history, and the bound holds', async () => {
    const { r, pending } = await restoredRig();
    await recheck(r, { kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' }, { kind: 'UNAVAILABLE', reason: 'NETWORK' });
    expect(r.controller.getState().exchanges).toEqual([pending]);
    await recheck(r, { kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' }, { kind: 'UNAVAILABLE', reason: 'NETWORK' });
    expect(armed(r)).toHaveLength(0);
    expect(r.transport.submissions).toHaveLength(ABANDONED_REPLY_RECHECKS);
  });

  it('no duplicate admission: every re-check reuses the turn\'s own key, a turn without a key or already resolved is never re-sent, and nothing survives retirement', async () => {
    const r = rig();
    const pending = restored();
    const keyless = exchange('fixture: keyless words', { key: null, replyState: 'PENDING' });
    const completed = exchange('fixture: answered');
    const failed = exchange('fixture: failed', { replyState: 'FAILED' });
    await loaded(r, [completed, failed, keyless, pending]);
    expect(armed(r)).toHaveLength(1);
    await recheck(r, { kind: 'ANSWERED', exchange: pending }, page([completed, failed, keyless, pending]));
    await recheck(r, { kind: 'ANSWERED', exchange: pending }, page([completed, failed, keyless, pending]));
    expect(new Set(r.transport.submissions.map((s) => s.submission.idempotencyKey))).toEqual(new Set([restoredKey]));
    expect(r.controller.getState().exchanges).toHaveLength(4);

    const retiring = await restoredRig();
    retiring.r.controller.retire();
    expect(armed(retiring.r)).toHaveLength(0);
  });

  it('the reader\'s own outstanding request for the same turn is the one that answers: the re-check waits for it', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    // A history read during the request already shows the admitted turn, PENDING.
    const admitted = exchange('fixture: words', { key: 'key-1', replyState: 'PENDING' });
    r.controller.ensureHistory();
    r.transport.answerRead(page([admitted]));
    await flush();
    fire(armed(r)[0]);
    await flush();
    expect(r.transport.submissions).toHaveLength(1);
    expect(armed(r)).toHaveLength(1);
  });
});

describe('S8B-03 — an exchange committed elsewhere joins the conversation through the same merge', () => {
  it('adopt merges one exchange of THIS Session only; a later answer without the origin mark keeps the held mark', async () => {
    const r = rig();
    await loaded(r, []);
    const spoken = { ...exchange('fixture: spoken', { replyState: 'PENDING' }), voiceNote: { recordingId: 'e0000000-0000-4000-8000-000000000005', available: true, availableUntil: null, durationMs: 4200 } };
    r.controller.adopt(spoken, 'another-session');
    expect(r.controller.getState().exchanges).toEqual([]);
    r.controller.adopt(spoken, SESSION);
    expect(r.controller.getState().exchanges).toEqual([spoken]);
    // The re-check of a PENDING turn answers a typed turn's shape; the turn is the same and stays marked.
    const { voiceNote: _mark, ...answered } = { ...spoken, replyState: 'COMPLETED' as const, reply: { id: 'reply-1', content: 'fixture: reply', createdAt: spoken.userTurn.createdAt } };
    r.controller.adopt(answered, SESSION);
    expect(r.controller.getState().exchanges).toEqual([{ ...answered, voiceNote: spoken.voiceNote }]);
    expect(r.catchUps.count).toBe(1);
  });
});

describe('W1A-01 — one runtime generation', () => {
  it('after retirement nothing is applied, nothing is issued, and no catch-up is requested', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    r.controller.retire();
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: exchange('fixture: words', { key: 'key-1' }) });
    await flush();
    expect(r.controller.getState().exchanges).toEqual([]);
    expect(r.catchUps.count).toBe(0);
    expect(r.timers[0].cleared).toBe(true);
    r.controller.ensureHistory();
    expect(r.transport.reads).toHaveLength(1);
  });

  it('an answer that arrives after the generation stopped being current changes nothing', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    r.current.value = false;
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: exchange('fixture: words', { key: 'key-1' }) });
    await flush();
    expect(r.controller.getState().exchanges).toEqual([]);
    expect(r.catchUps.count).toBe(0);
  });

  it('the default key is a bounded, non-credential string, and two keys are never equal', () => {
    const keys = new Set(Array.from({ length: 2000 }, () => mintSubmissionKey()));
    expect(keys.size).toBe(2000);
    for (const key of keys) {
      expect(key.length).toBeGreaterThan(8);
      expect(key.length).toBeLessThanOrEqual(128);
      expect(key).toMatch(/^w1a-[0-9a-z-]+$/u);
    }
  });
});

describe('S8B-07 CP1-B — A0 → A1: a PREPARING call record is read again until it is sealed (bounded)', () => {
  const CALL = '22222222-2222-4222-8222-222222222222';
  const call = (recordingStatus: 'PREPARING' | 'AVAILABLE'): ConversationFinishedCallView => ({
    callId: CALL, startedAt: '2026-11-08T10:00:00.000Z', endedAt: '2026-11-08T10:01:00.000Z', endReason: 'USER_ENDED', atMaxLength: false,
    recordingStatus, availableUntil: recordingStatus === 'AVAILABLE' ? '2026-12-08T10:00:00.000Z' : null, unavailableReason: null,
  } as ConversationFinishedCallView);
  const withCalls = (calls: ConversationFinishedCallView[]): ConversationHistoryOutcome => {
    const outcome = page([exchange('fixture: earlier words')]);
    return outcome.kind === 'PAGE' ? { kind: 'PAGE', page: { ...outcome.page, calls } } : outcome;
  };
  const armed = (r: Rig) => r.timers.filter((timer) => timer.ms === PREPARING_RECHECK_MS && !timer.cleared);

  it('the record turns playable once the server reports it sealed, with no further reads', async () => {
    const r = rig();
    r.controller.ensureHistory();
    r.transport.answerRead(withCalls([call('PREPARING')]));
    await flush();
    expect(r.controller.getState().calls[0].recordingStatus).toBe('PREPARING');
    expect(armed(r)).toHaveLength(1);
    armed(r)[0].callback();
    expect(r.transport.reads).toHaveLength(2);
    r.transport.answerRead(withCalls([call('AVAILABLE')]));
    await flush();
    expect(r.controller.getState().calls[0].recordingStatus).toBe('AVAILABLE');
    expect(r.timers.filter((timer) => timer.ms === PREPARING_RECHECK_MS)).toHaveLength(1);
    expect(r.transport.pending().reads).toBe(0);
  });

  it('nothing is read again when no record is PREPARING (no polling)', async () => {
    const r = rig();
    r.controller.ensureHistory();
    r.transport.answerRead(withCalls([call('AVAILABLE')]));
    await flush();
    expect(r.timers.filter((timer) => timer.ms === PREPARING_RECHECK_MS)).toHaveLength(0);
    expect(r.transport.reads).toHaveLength(1);
  });

  it('a record still PREPARING is asked about at most PREPARING_RECHECKS times, then stays truthfully PREPARING', async () => {
    const r = rig();
    r.controller.ensureHistory();
    r.transport.answerRead(withCalls([call('PREPARING')]));
    await flush();
    for (let index = 0; index < PREPARING_RECHECKS; index += 1) {
      const [timer] = armed(r);
      expect(timer).toBeDefined();
      timer.callback();
      timer.cleared = true;
      r.transport.answerRead(withCalls([call('PREPARING')]));
      await flush();
    }
    expect(r.transport.reads).toHaveLength(1 + PREPARING_RECHECKS);
    expect(r.timers.filter((timer) => timer.ms === PREPARING_RECHECK_MS)).toHaveLength(PREPARING_RECHECKS);
    expect(r.controller.getState().calls[0].recordingStatus).toBe('PREPARING');
  });

  it('a read that cannot answer still counts and the record is asked about again', async () => {
    const r = rig();
    r.controller.ensureHistory();
    r.transport.answerRead(withCalls([call('PREPARING')]));
    await flush();
    armed(r)[0].callback();
    armed(r)[0].cleared = true;
    r.transport.answerRead({ kind: 'UNAVAILABLE', reason: 'NETWORK' });
    await flush();
    expect(armed(r)).toHaveLength(1);
    expect(r.controller.getState().calls[0].recordingStatus).toBe('PREPARING');
  });

  it('retirement cancels the pending re-read; nothing is read after it', async () => {
    const r = rig();
    r.controller.ensureHistory();
    r.transport.answerRead(withCalls([call('PREPARING')]));
    await flush();
    const [timer] = armed(r);
    r.controller.retire();
    expect(timer.cleared).toBe(true);
    timer.callback();
    expect(r.transport.reads).toHaveLength(1);
  });
});

describe('CTKL-01 T6-B5 (PO Q5) — an answer whose analysis is PENDING is a complete answer', () => {
  it('shows the reply, frees the composer, tells the catch-up the analysis is pending, and sends nothing again', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    const answered = exchange('fixture: words', { key: 'key-1' });
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: answered, analysis: 'PENDING' });
    await flush();

    expect(r.controller.getState().exchanges).toEqual([answered]);
    expect(r.controller.getState().submission).toBeNull();
    expect(r.controller.getState().draft).toBe('');
    expect(r.catchUps.pending).toEqual([true]);
    // No resubmission and no re-entry: nothing is read or sent again for it, whatever time passes.
    for (const timer of [...r.timers]) if (!timer.cleared) timer.callback();
    await flush();
    expect(r.transport.submissions).toHaveLength(1);
  });

  it('COMPLETED, ABANDONED (R3) or an older server that states nothing is the ordinary catch-up', async () => {
    // R3 (review B5): ABANDONED is final too - nothing is pending, nothing is sent again.
    for (const analysis of ['COMPLETED', 'ABANDONED', undefined] as const) {
      const r = rig();
      await loaded(r, []);
      r.controller.setDraft('fixture: words');
      r.controller.send();
      const answered = exchange('fixture: words', { key: 'key-1' });
      r.transport.answerSubmit(analysis === undefined ? { kind: 'ANSWERED', exchange: answered } : { kind: 'ANSWERED', exchange: answered, analysis });
      await flush();
      expect(r.catchUps.pending).toEqual([false]);
      expect(r.transport.submissions).toHaveLength(1);
    }
  });

  it('a retried identical request (the unconfirmed "Try again") goes under the SAME key and resolves to the same turn: one exchange, still pending', async () => {
    const r = rig();
    await loaded(r, []);
    r.controller.setDraft('fixture: words');
    r.controller.send();
    r.transport.answerSubmit({ kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' });
    await flush();
    r.transport.answerRead(page([]));
    await flush();
    expect(r.controller.getState().submission?.phase).toBe('UNCONFIRMED');
    r.controller.retrySubmission();
    const answered = exchange('fixture: words', { key: 'key-1' });
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: answered, analysis: 'PENDING' });
    await flush();

    expect(r.transport.submissions.map((x) => x.submission.idempotencyKey)).toEqual(['key-1', 'key-1']);
    expect(r.controller.getState().exchanges).toEqual([answered]);
    expect(r.catchUps.pending).toEqual([true]);
  });
});

describe('Task 11 Corrective Round 01 — the composer is never locked: a FIFO outbox, one request in flight', () => {
  const sendWords = (r: Rig, words: string) => {
    r.controller.setDraft(words);
    r.controller.send();
  };
  const sent = (r: Rig) => r.transport.submissions.map((s) => [s.submission.idempotencyKey, s.submission.content]);

  it('the reply is shown as soon as the server has it, while the request is still in flight: read, never re-sent, and the queue still waits', async () => {
    const r = rig();
    await loaded(r, []);
    sendWords(r, 'fixture: first');
    sendWords(r, 'fixture: second');
    const early = () => r.timers.filter((timer) => timer.ms === EARLY_REPLY_READ_MS && !timer.cleared);
    expect(early()).toHaveLength(1);
    const readsBefore = r.transport.reads.length;

    // First read: the server holds the words, no reply yet. The thread shows the exchange as pending; the read re-arms.
    early()[0].callback();
    const answered = exchange('fixture: first', { key: 'key-1' });
    r.transport.answerRead(page([{ ...answered, replyState: 'PENDING', reply: null }]));
    await flush();
    expect(r.controller.getState().exchanges.map((e) => [e.userTurn.idempotencyKey, e.replyState])).toEqual([['key-1', 'PENDING']]);
    expect(r.controller.getState().submission?.phase).toBe('AWAITING');

    // Second read: the reply exists. It is shown; the submission is still in flight and nothing queued is issued.
    r.timers.filter((timer) => timer.ms === EARLY_REPLY_READ_MS).at(-1)!.callback();
    r.transport.answerRead(page([answered]));
    await flush();
    expect(r.controller.getState().exchanges.map((e) => e.replyState)).toEqual(['COMPLETED']);
    expect(r.controller.getState().submission).toEqual({ content: 'fixture: first', key: 'key-1', phase: 'AWAITING' });
    expect(r.controller.getState().outbox.map((queued) => queued.key)).toEqual(['key-2']);
    expect(sent(r)).toEqual([['key-1', 'fixture: first']]);
    expect(r.transport.reads.length).toBe(readsBefore + 2);
    // The reply was found: no further early read is armed for this submission.
    expect(r.timers.filter((timer) => timer.ms === EARLY_REPLY_READ_MS)).toHaveLength(2);

    // The request's own answer ends the submission and only then lets the next one go.
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: answered });
    await flush();
    expect(r.controller.getState().exchanges).toHaveLength(1);
    expect(sent(r).map(([key]) => key)).toEqual(['key-1', 'key-2']);
  });

  it('early reads are bounded and stop with the submission', async () => {
    const r = rig();
    await loaded(r, []);
    sendWords(r, 'fixture: first');
    for (let read = 0; read < EARLY_REPLY_READS + 3; read += 1) {
      const armed = r.timers.filter((timer) => timer.ms === EARLY_REPLY_READ_MS && !timer.cleared).at(-1);
      if (armed === undefined || r.transport.pending().reads > 0) break;
      armed.cleared = true;
      armed.callback();
      r.transport.answerRead(page([]));
      await flush();
    }
    expect(r.timers.filter((timer) => timer.ms === EARLY_REPLY_READ_MS)).toHaveLength(EARLY_REPLY_READS);
    r.controller.retire();
    expect(r.timers.filter((timer) => timer.ms === EARLY_REPLY_READ_MS && !timer.cleared)).toHaveLength(0);
  });

  it('typing while a reply is awaited is kept, keystroke by keystroke, and sends nothing', async () => {
    const r = rig();
    await loaded(r, []);
    sendWords(r, 'fixture: first');
    for (const typed of ['f', 'fi', 'fixture: next thought']) {
      r.controller.setDraft(typed);
      expect(r.controller.getState().draft).toBe(typed);
    }
    expect(r.controller.getState().submission?.phase).toBe('AWAITING');
    expect(r.transport.submissions).toHaveLength(1);
  });

  it('two sends: ONE request at a time, in order, each under its own key; the second goes only when the first is ANSWERED', async () => {
    const r = rig();
    await loaded(r, []);
    sendWords(r, 'fixture: first');
    sendWords(r, 'fixture: second');
    expect(sent(r)).toEqual([['key-1', 'fixture: first']]);
    expect(r.transport.pending().submits).toBe(1);
    expect(r.controller.getState().outbox).toEqual([{ content: 'fixture: second', key: 'key-2' }]);

    const first = exchange('fixture: first', { key: 'key-1' });
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: first });
    await flush();
    expect(sent(r)).toEqual([['key-1', 'fixture: first'], ['key-2', 'fixture: second']]);
    expect(r.transport.pending().submits).toBe(1);
    expect(r.controller.getState().submission).toEqual({ content: 'fixture: second', key: 'key-2', phase: 'AWAITING' });
    expect(r.controller.getState().outbox).toEqual([]);
    // Each issued item has its own confirmation window: the first's was stopped, the second's is armed.
    const windows = r.timers.filter((timer) => timer.ms === SUBMISSION_CONFIRMATION_WINDOW_MS);
    expect(windows.map((timer) => timer.cleared)).toEqual([true, false]);

    const second = exchange('fixture: second', { key: 'key-2' });
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: second });
    await flush();
    expect(r.controller.getState().exchanges).toEqual([first, second]);
    expect(r.controller.getState().submission).toBeNull();
    expect(r.transport.submissions).toHaveLength(2);
    expect(r.catchUps.count).toBe(2);
  });

  it('an UNCONFIRMED submission pauses the outbox; Try again reuses ITS key; only its answer lets the next one go', async () => {
    const r = rig();
    await loaded(r, []);
    sendWords(r, 'fixture: first');
    sendWords(r, 'fixture: second');
    r.transport.answerSubmit({ kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' });
    await flush();
    r.transport.answerRead(page([]));
    await flush();
    expect(r.controller.getState().submission).toEqual({ content: 'fixture: first', key: 'key-1', phase: 'UNCONFIRMED' });
    // Paused: nothing behind it is sent, whatever else is sent meanwhile.
    sendWords(r, 'fixture: third');
    expect(r.transport.submissions).toHaveLength(1);
    expect(r.controller.getState().outbox.map((queued) => queued.key)).toEqual(['key-2', 'key-3']);

    r.controller.retrySubmission();
    expect(sent(r)).toEqual([['key-1', 'fixture: first'], ['key-1', 'fixture: first']]);
    expect(r.controller.getState().outbox.map((queued) => queued.key)).toEqual(['key-2', 'key-3']);
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: exchange('fixture: first', { key: 'key-1' }) });
    await flush();
    expect(sent(r)[2]).toEqual(['key-2', 'fixture: second']);
    expect(r.transport.submissions).toHaveLength(3);
    expect(r.controller.getState().outbox.map((queued) => queued.key)).toEqual(['key-3']);
  });

  it('an unconfirmed submission found BY READING is the answer, and the next of the outbox goes then', async () => {
    const r = rig();
    await loaded(r, []);
    sendWords(r, 'fixture: first');
    sendWords(r, 'fixture: second');
    r.transport.answerSubmit({ kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK' });
    await flush();
    r.transport.answerRead(page([exchange('fixture: first', { key: 'key-1', replyState: 'FAILED' })]));
    await flush();
    expect(sent(r)).toEqual([['key-1', 'fixture: first'], ['key-2', 'fixture: second']]);
    expect(r.controller.getState().submission?.key).toBe('key-2');
  });

  it.each([{ kind: 'REFUSED', status: 429 } as const, { kind: 'NOT_ISSUED' } as const])('a refusal ($kind) stops the outbox and loses no word: refused, then waiting, then what is being typed', async (outcome) => {
    const r = rig(['key-1', 'key-2', 'key-3', 'key-4']);
    await loaded(r, []);
    sendWords(r, 'fixture: first');
    sendWords(r, 'fixture: second');
    sendWords(r, 'fixture: third');
    r.controller.setDraft('fixture: being typed');
    r.transport.answerSubmit(outcome);
    await flush();

    const state = r.controller.getState();
    expect(state.submission).toBeNull();
    expect(state.outbox).toEqual([]);
    expect(state.refused).toBe(true);
    expect(state.draft).toBe('fixture: first\nfixture: second\nfixture: third\nfixture: being typed');
    expect(state.exchanges).toEqual([]);
    // Nothing that waited is sent later by itself, out of its context.
    for (const timer of [...r.timers]) if (!timer.cleared) timer.callback();
    await flush();
    expect(r.transport.submissions).toHaveLength(1);
    // The reader decides: sending again is ONE new submission under a NEW key.
    r.controller.send();
    expect(sent(r)[1]).toEqual(['key-4', state.draft]);
    expect(r.controller.getState().refused).toBe(false);
  });

  it('a refusal of the second item keeps the first exchange and gives back only what was not admitted', async () => {
    const r = rig();
    await loaded(r, []);
    sendWords(r, 'fixture: first');
    sendWords(r, 'fixture: second');
    sendWords(r, 'fixture: third');
    const first = exchange('fixture: first', { key: 'key-1' });
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: first });
    await flush();
    r.transport.answerSubmit({ kind: 'REFUSED', status: 429 });
    await flush();
    expect(r.controller.getState().exchanges).toEqual([first]);
    expect(r.controller.getState().draft).toBe('fixture: second\nfixture: third');
    expect(r.transport.submissions).toHaveLength(2);
  });

  it('retirement drops the outbox: an answer that arrives afterwards issues nothing', async () => {
    const r = rig();
    await loaded(r, []);
    sendWords(r, 'fixture: first');
    sendWords(r, 'fixture: second');
    r.controller.retire();
    expect(r.controller.getState().outbox).toEqual([]);
    r.transport.answerSubmit({ kind: 'ANSWERED', exchange: exchange('fixture: first', { key: 'key-1' }) });
    await flush();
    expect(r.transport.submissions).toHaveLength(1);
    expect(r.controller.getState().exchanges).toEqual([]);

    // A generation that stopped being current without being retired yet issues nothing either.
    const stale = rig();
    await loaded(stale, []);
    sendWords(stale, 'fixture: first');
    sendWords(stale, 'fixture: second');
    stale.current.value = false;
    stale.transport.answerSubmit({ kind: 'ANSWERED', exchange: exchange('fixture: first', { key: 'key-1' }) });
    await flush();
    expect(stale.transport.submissions).toHaveLength(1);
  });

  it('the unresolved submissions are bounded: past the bound Send does nothing, mints no key, and the words stay in the composer', async () => {
    // Exactly as many keys as the bound: one more mint would throw.
    const r = rig(Array.from({ length: MAX_PENDING_SUBMISSIONS }, (_, index) => `key-${index + 1}`));
    await loaded(r, []);
    for (let index = 0; index < MAX_PENDING_SUBMISSIONS; index += 1) sendWords(r, `fixture: words ${index + 1}`);
    expect(r.controller.getState().outbox).toHaveLength(MAX_PENDING_SUBMISSIONS - 1);
    sendWords(r, 'fixture: one too many');
    expect(r.controller.getState().draft).toBe('fixture: one too many');
    expect(r.controller.getState().outbox).toHaveLength(MAX_PENDING_SUBMISSIONS - 1);
    expect(r.transport.submissions).toHaveLength(1);
  });
});
