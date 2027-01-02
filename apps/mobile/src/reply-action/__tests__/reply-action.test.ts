/**
 * RECOVERY-01 Task 9 (WP-D, WP-F) — what a reply prepared, on the device: the additive wire, the open / set-aside client,
 * the reader-side controller, and the Copy Gate. Nothing opens without the reader's tap, an unknown answer opens nothing,
 * and an action set aside is not offered again.
 */
import { ConversationTurnApiClient, ReplyActionApiClient, decodeReplyActionOpen, decodeReplyIntents } from '../../runtime-entry';
import { exchange, historyBody, submitBody } from '../../conversation/__fixtures__/conversation';
import { SESSION_A, TEST_CONFIG, httpDouble } from '../../runtime-entry/__fixtures__/runtime-entry';
import { REPLY_ACTION_COPY_GATE, REPLY_ACTION_COPY_ROWS, REPLY_ACTION_LABEL_ROWS, createReplyActionController, replyActionCopy } from '..';

const BASE = TEST_CONFIG.apiBaseUrl;
const TURN = '22222222-2222-4222-8222-222222222222';
const FIRST = '44444444-4444-4444-8444-444444444444';
const LAST = '55555555-5555-4555-8555-555555555555';
const OTHER = '66666666-6666-4666-8666-666666666666';
const THREAD = '77777777-7777-4777-8777-777777777777';
/** v1.1: what the server resolved, none for a kind that names nothing. */
const NONE = { resolution: null, targetSessionId: null, targetPosition: null, topicId: null } as const;
const flush = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };

describe('the additive replyIntents wire', () => {
  const intents = { action: { kind: 'SHARED_WORLD_INVITE', params: { name: 'بيتنا' }, state: 'PROPOSED', resolution: null }, preferences: [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'SAVED' }] };

  it('v1.2: a proposed or set-aside preference and "not prepared" are read; "not prepared" never beside an action', () => {
    const proposed = { action: null, preferences: [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'PROPOSED' }, { field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'DISMISSED' }] };
    expect(decodeReplyIntents(proposed)).toEqual(proposed);
    expect(decodeReplyIntents({ action: null, preferences: [], notPrepared: true })).toEqual({ action: null, preferences: [], notPrepared: true });
    expect(decodeReplyIntents({ ...intents, notPrepared: true })).toEqual(intents);
    expect(decodeReplyIntents({ action: null, preferences: [], notPrepared: 'yes' })).toBeUndefined();
    expect(decodeReplyIntents({ action: null, preferences: [], notPrepared: false })).toBeUndefined();
  });

  it('decodes an action and saved preferences; anything unknown is not shown (never an unreadable exchange)', () => {
    expect(decodeReplyIntents(intents)).toEqual(intents);
    expect(decodeReplyIntents({ action: null, preferences: [] })).toBeUndefined();
    // v1.1: an older server states no resolution (read as null); a topic part and an UNGROUNDED preference are read.
    const { resolution: _omitted, ...older } = intents.action;
    expect(decodeReplyIntents({ ...intents, action: older })).toEqual(intents);
    const topic = { action: { kind: 'REPLAY', params: { part: 'topic', topic: 'التكلفة' }, state: 'PROPOSED', resolution: 'UNRESOLVED' }, preferences: [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'UNGROUNDED' }] };
    expect(decodeReplyIntents(topic)).toEqual(topic);
    expect(decodeReplyIntents({ ...intents, action: { ...intents.action, kind: 'OPEN_TOPIC', params: { topic: 'التكلفة' }, resolution: 'RESOLVED' } })).toBeDefined();
    for (const odd of [
      { ...intents, action: { ...intents.action, kind: 'RUN_SQL' } },
      { ...intents, action: { ...intents.action, params: { url: 'https://example.com' } } },
      { ...intents, action: { ...intents.action, state: 'EXECUTED' } },
      { ...intents, preferences: [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'MAYBE' }] },
      { ...intents, action: { ...intents.action, resolution: 'GUESSED' } },
      'text', null,
    ]) expect(decodeReplyIntents(odd)).toBeUndefined();
  });

  it('rides beside the reply of a turn result and of a history exchange, and never beside a missing reply', async () => {
    const http = httpDouble();
    const api = new ConversationTurnApiClient({ baseUrl: BASE, fetch: http.fetch });
    const view = exchange('fixture: words', { key: 'k-1' });
    http.on('/turns', () => ({ status: 201, body: { ...(submitBody(view, SESSION_A) as object), replyIntents: intents } }));
    expect(await api.submitTurn(SESSION_A, { content: 'fixture: words', idempotencyKey: 'k-1' })).toEqual({ kind: 'ANSWERED', exchange: { ...view, replyIntents: intents } });

    const pending = exchange('fixture: more', { key: 'k-2', replyState: 'PENDING' });
    const body = historyBody([view, pending]) as { exchanges: Record<string, unknown>[]; hasOlder: boolean };
    body.exchanges[0] = { ...body.exchanges[0], replyIntents: intents };
    body.exchanges[1] = { ...body.exchanges[1], replyIntents: intents };
    http.on('/turns?', () => ({ status: 200, body }));
    const read = await api.readHistory(SESSION_A);
    expect(read).toEqual({ kind: 'PAGE', page: { exchanges: [{ ...view, replyIntents: intents }, pending], hasOlder: false } });
  });
});

describe('POST /andeel-actions/:sourceTurnId/open | dismiss', () => {
  function client() {
    const http = httpDouble();
    return { http, api: new ReplyActionApiClient({ baseUrl: BASE, fetch: http.fetch }) };
  }

  it('opens with exactly what the server named; a closed capability, a set-aside action and an unknown one open nothing', async () => {
    const { http, api } = client();
    const recent = { resolution: 'RESOLVED', targetSessionId: SESSION_A, targetPosition: null, topicId: null } as const;
    http.on('/open', () => ({ status: 200, body: { outcome: 'OPENED', kind: 'REPLAY', params: { part: 'recent', exchanges: 2 }, sessionId: SESSION_A, ...recent, parts: [{ firstTurnId: FIRST, lastTurnId: LAST }] } }));
    expect(await api.open(TURN)).toEqual({ kind: 'OPEN', sourceTurnId: TURN, action: 'REPLAY', params: { part: 'recent', exchanges: 2 }, sessionId: SESSION_A, ...recent, parts: [{ firstTurnId: FIRST, lastTurnId: LAST }] });
    expect(http.calls[0]!.url).toBe(`${BASE}/andeel-actions/${TURN}/open`);
    expect(http.calls[0]!.method).toBe('POST');

    expect(decodeReplyActionOpen({ outcome: 'NOT_AVAILABLE_NOW' })).toEqual({ kind: 'NOT_AVAILABLE_NOW' });
    expect(decodeReplyActionOpen({ outcome: 'DISMISSED' })).toEqual({ kind: 'DISMISSED' });
    const opened = { outcome: 'OPENED', kind: 'OPEN_MY_WORLD', params: {}, sessionId: SESSION_A, ...NONE, parts: null };
    expect(decodeReplyActionOpen(opened)).toEqual({ kind: 'OPEN', action: 'OPEN_MY_WORLD', params: {}, sessionId: SESSION_A, ...NONE, parts: null });
    // v1.1: a topic, in another conversation, at the position the server resolved; an unresolved part names nothing.
    const topic = { ...opened, kind: 'OPEN_TOPIC', params: { topic: 'التكلفة' }, resolution: 'RESOLVED', targetSessionId: OTHER, targetPosition: 7, topicId: THREAD };
    expect(decodeReplyActionOpen(topic)).toEqual({ kind: 'OPEN', action: 'OPEN_TOPIC', params: { topic: 'التكلفة' }, sessionId: SESSION_A, resolution: 'RESOLVED', targetSessionId: OTHER, targetPosition: 7, topicId: THREAD, parts: null });
    const part = { ...opened, kind: 'REPLAY', params: { part: 'topic', topic: 'حاجة' }, resolution: 'UNRESOLVED' };
    expect(decodeReplyActionOpen(part)).toMatchObject({ kind: 'OPEN', resolution: 'UNRESOLVED', parts: null, targetSessionId: null });
    for (const odd of [
      { ...opened, kind: 'OPEN_URL' },
      { ...opened, params: { command: 'rm -rf' } },
      { ...opened, sessionId: 'not-a-session' },
      // A recent part always carries its range; nothing else does.
      { ...opened, kind: 'REPLAY', params: { part: 'recent', exchanges: 2 }, parts: null },
      { ...opened, parts: [{ firstTurnId: FIRST, lastTurnId: LAST }] },
      // v1.1: each kind carries exactly what the server resolved for it.
      { ...topic, resolution: 'UNRESOLVED' },
      { ...topic, topicId: null },
      { ...topic, targetSessionId: 'not-a-session' },
      { ...topic, targetPosition: -1 },
      { ...part, parts: [{ firstTurnId: FIRST, lastTurnId: LAST }] },
      { ...part, resolution: 'RESOLVED' },
      { ...opened, resolution: 'RESOLVED' },
      { ...opened, topicId: THREAD },
    ]) expect(decodeReplyActionOpen(odd)).toEqual({ kind: 'FAILED' });

    http.on('/open', () => ({ status: 404, body: { message: 'Unknown action.' } }));
    expect(await api.open(TURN)).toEqual({ kind: 'GONE' });
    http.failEverything();
    expect(await api.open(TURN)).toEqual({ kind: 'FAILED' });
    expect(await api.open('not-a-turn')).toEqual({ kind: 'GONE' });
  });

  it('v1.2 (FIX-3): a part the reader chooses opens with no range, as their own choice; anything else is FAILED', async () => {
    const chosen = { outcome: 'OPENED', kind: 'VIDEO_EXPORT', params: { part: 'choose' }, sessionId: SESSION_A, ...NONE, resolution: 'UNRESOLVED', parts: null };
    expect(decodeReplyActionOpen(chosen)).toMatchObject({ kind: 'OPEN', action: 'VIDEO_EXPORT', resolution: 'UNRESOLVED', parts: null, targetSessionId: null, topicId: null });
    for (const odd of [{ ...chosen, resolution: 'RESOLVED' }, { ...chosen, parts: [{ firstTurnId: FIRST, lastTurnId: LAST }] }, { ...chosen, targetSessionId: OTHER },
      { ...chosen, topicId: THREAD }, { ...chosen, resolution: null }]) expect(decodeReplyActionOpen(odd)).toEqual({ kind: 'FAILED' });
  });

  it('v1.2 (FIX-1): confirms or sets aside a reply\'s proposed preferences; what each now is, is the server\'s answer', async () => {
    const { http, api } = client();
    const saved = [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'SAVED' }];
    http.on('/preferences/confirm', () => ({ status: 200, body: { outcome: 'CONFIRMED', preferences: saved } }));
    expect(await api.settlePreferences(TURN, 'confirm')).toEqual({ kind: 'SETTLED', preferences: saved });
    expect(http.calls[0]!.url).toBe(`${BASE}/andeel-actions/${TURN}/preferences/confirm`);
    expect(http.calls[0]!.method).toBe('POST');
    http.on('/preferences/dismiss', () => ({ status: 200, body: { outcome: 'DISMISSED', preferences: [{ ...saved[0], outcome: 'DISMISSED' }] } }));
    expect(await api.settlePreferences(TURN, 'dismiss')).toEqual({ kind: 'SETTLED', preferences: [{ ...saved[0], outcome: 'DISMISSED' }] });
    http.on('/preferences/confirm', () => ({ status: 200, body: { outcome: 'ALREADY_SETTLED', preferences: saved } }));
    expect(await api.settlePreferences(TURN, 'confirm')).toEqual({ kind: 'SETTLED', preferences: saved });
    for (const body of [{ outcome: 'DISMISSED', preferences: saved }, { outcome: 'CONFIRMED', preferences: [{ ...saved[0], outcome: 'APPLIED' }] }, { outcome: 'CONFIRMED' }]) {
      http.on('/preferences/confirm', () => ({ status: 200, body }));
      expect(await api.settlePreferences(TURN, 'confirm')).toEqual({ kind: 'FAILED' });
    }
    http.on('/preferences/confirm', () => ({ status: 404, body: { message: 'Unknown proposal.' } }));
    expect(await api.settlePreferences(TURN, 'confirm')).toEqual({ kind: 'GONE' });
    expect(await api.settlePreferences('not-a-turn', 'confirm')).toEqual({ kind: 'GONE' });
  });

  it('sets an action aside, idempotently', async () => {
    const { http, api } = client();
    http.on('/dismiss', () => ({ status: 200, body: { outcome: 'DISMISSED' } }));
    expect(await api.dismiss(TURN)).toBe(true);
    http.on('/dismiss', () => ({ status: 503, body: {} }));
    expect(await api.dismiss(TURN)).toBe(false);
  });
});

describe('the reader-side controller', () => {
  it('opens only on the call, executes once what the server answered, and says when nothing could open', async () => {
    const target = { kind: 'OPEN' as const, action: 'OPEN_MY_WORLD' as const, params: {}, sessionId: SESSION_A, ...NONE, parts: null };
    const api = { open: jest.fn().mockResolvedValue(target), dismiss: jest.fn().mockResolvedValue(true) };
    const execute = jest.fn().mockReturnValue(true);
    const controller = createReplyActionController({ api, execute, isCurrent: () => true });
    expect(execute).not.toHaveBeenCalled();
    controller.open(TURN);
    expect(controller.stateOf(TURN)).toBe('OPENING');
    controller.open(TURN);
    await flush();
    expect(api.open).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(target);
    expect(controller.stateOf(TURN)).toBe('OPENED');

    execute.mockReturnValue(false);
    controller.open(TURN);
    await flush();
    expect(controller.stateOf(TURN)).toBe('NOT_AVAILABLE');

    for (const [answer, state] of [[{ kind: 'NOT_AVAILABLE_NOW' }, 'NOT_AVAILABLE'], [{ kind: 'DISMISSED' }, 'DISMISSED'], [{ kind: 'GONE' }, 'DISMISSED'], [{ kind: 'FAILED' }, 'FAILED']] as const) {
      api.open.mockResolvedValue(answer);
      execute.mockClear();
      controller.open(TURN);
      await flush();
      expect(controller.stateOf(TURN)).toBe(state);
      expect(execute).not.toHaveBeenCalled();
    }
  });

  it('a set-aside action is hidden at once, and shown again with the failure line if the server did not hold it', async () => {
    const api = { open: jest.fn(), dismiss: jest.fn().mockResolvedValue(true) };
    const controller = createReplyActionController({ api, execute: () => true, isCurrent: () => true });
    controller.dismiss(TURN);
    expect(controller.stateOf(TURN)).toBe('DISMISSED');
    await flush();
    expect(controller.stateOf(TURN)).toBe('DISMISSED');
    api.dismiss.mockResolvedValue(false);
    controller.dismiss(TURN);
    await flush();
    expect(controller.stateOf(TURN)).toBe('FAILED');
  });

  it('a retired generation changes nothing', async () => {
    let current = true;
    const api = { open: jest.fn().mockResolvedValue({ kind: 'OPEN', action: 'OPEN_MY_WORLD', params: {}, sessionId: SESSION_A, ...NONE, parts: null }), dismiss: jest.fn() };
    const execute = jest.fn().mockReturnValue(true);
    const controller = createReplyActionController({ api, execute, isCurrent: () => current });
    controller.open(TURN);
    current = false;
    await flush();
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('the Copy Gate (RECOVERY-01 Task 9)', () => {
  it('names every action kind in both languages; every new row is PROPOSED; reused rows keep their approval', () => {
    for (const language of ['ar', 'en'] as const) {
      const copy = replyActionCopy(language);
      for (const label of Object.values(copy.label)) expect(label.length).toBeGreaterThan(0);
    }
    const rows = [...Object.values(REPLY_ACTION_LABEL_ROWS), ...Object.values(REPLY_ACTION_COPY_ROWS)];
    expect(rows.filter((row) => row.id.startsWith('MOB-T9-')).every((row) => row.status === 'PROPOSED')).toBe(true);
    // v1.1: 15 rows + MOB-T9-16 … MOB-T9-23; the rows the directive changed (02, 06, 08, 09, 13) stay PROPOSED.
    // v1.2: + MOB-T9-24 … MOB-T9-27 (preference confirmation, not prepared), PROPOSED.
    expect(REPLY_ACTION_COPY_GATE.proposed).toHaveLength(27);
    expect(REPLY_ACTION_LABEL_ROWS.OPEN_MY_WORLD.ar).toBe('فتح عالمي');
    expect(REPLY_ACTION_LABEL_ROWS.SHARED_WORLD_INVITE.ar).toBe('تجهيز عالم مشترك');
    expect(REPLY_ACTION_COPY_ROWS.notAvailable.status).toBe('APPROVED');
    expect(REPLY_ACTION_COPY_ROWS.failed.status).toBe('APPROVED');
  });

  it('says no server word, kind name or claim that something was done', () => {
    const rows = [...Object.values(REPLY_ACTION_LABEL_ROWS), ...Object.values(REPLY_ACTION_COPY_ROWS)];
    for (const row of rows) {
      for (const text of [row.ar, row.en]) {
        expect(text).not.toMatch(/[A-Z]{2,}_[A-Z]+|PROPOSED|OPENED|DISMISSED|\[\[|\b(was|were|has been) (sent|published|created|invited)\b|تم (الإرسال|النشر)|نُشر|أُرسلت/u);
      }
    }
  });
});
