import { currentAiUsageAttribution, currentKnowledgeEpoch, runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { findForgottenWords, forgottenItems, forgottenPlaces, forgottenWordsData, type ForgetScope } from './forgotten-words';
import { shownTurn, readWithheldWords } from '../cognition/withheld-words';

const scope: ForgetScope = {
  scopeId: 's', attempt: 3, userId: '11111111-1111-4111-8111-111111111111', sessionId: '22222222-2222-4222-8222-222222222222', knowledgeEpoch: 2, requestTurnId: 't3', originTurnIds: ['t1'], unread: ['t0'], kept: [{ id: 'm1', kind: 'MEMORY', content: 'أخته انفصلت' }, { id: 'r1', kind: 'READING', content: 'قلقان على أخته', asked: true }],
  turns: [{ turnId: 't1', role: 'USER', content: '😀 أختي اتطلقت، وأختي اتطلقت فعلاً' }, { turnId: 't2', role: 'ASSISTANT', content: 'رد' }, { turnId: 't3', role: 'USER', content: 'انسى ده' }],
};
const client = (content: string | Error) => () => ({ timeoutMs: 1000, maxOutputTokens: 100, client: { complete: async () => { if (content instanceof Error) throw content; return { content }; } } as never });

describe('forgotten words (0297)', () => {
  it('shows refs only, marking the request and the facts\' own messages', () => {
    const data = forgottenWordsData(scope);
    expect(data).toContain('"ref":"M1"');
    expect(data).toContain('"source":true');
    expect(data).not.toMatch(/"t1"|"s"|"u"/u);
  });

  it('never shows again what was forgotten before; a quote is still placed in the message itself', () => {
    const before = { ...scope, turns: [{ ...scope.turns[0]!, content: 'اتطردت من الشغل وأخويا سافر', shown: '[removed at their request] وأخويا سافر' }, ...scope.turns.slice(1)] };
    expect(forgottenWordsData(before)).not.toContain('اتطردت');
    expect(forgottenPlaces(JSON.stringify({ words: [{ message: 'M1', quote: 'أخويا سافر' }, { message: 'M3', quote: null }] }), before)).toEqual([
      { turnId: 't0' }, { turnId: 't1', start: 17, end: 27 }, { turnId: 't3', start: 0, end: 7 }]);
  });

  // QAN-BL-INTEL-49: she was asked about a matter that was stored, and never shown that it was.
  it('shows what is stored beside what was said, and takes what she names - by meaning, not by its words', () => {
    expect(forgottenWordsData(scope)).toContain('"kept":[{"ref":"K1","kind":"FACT","text":"أخته انفصلت"},{"ref":"K2","kind":"UNDERSTANDING","text":"قلقان على أخته","asked":true}]');
    expect(forgottenWordsData(scope)).not.toMatch(/"m1"|"r1"/u);
    expect(forgottenItems('{"kept":["K1","K1"]}', scope)).toEqual(['m1']);
    // R3 WP5 (0341): what they asked to be reminded of is kept too.
    expect(forgottenWordsData({ ...scope, kept: [{ id: 'z', kind: 'REMINDER', content: 'أكلّم أختي' }] })).toContain('"kept":[{"ref":"K1","kind":"REMINDER","text":"أكلّم أختي"}]');
    expect(forgottenItems('{"kept":[]}', scope)).toEqual([]);
    for (const answer of ['not json', '{}', '{"kept":["K3"]}', '{"kept":["M1"]}', '{"kept":[1]}']) expect(forgottenItems(answer, scope)).toBeNull();
  });

  it('locates every place the words stand, in code points, and withholds what was not read whole', () => {
    expect(forgottenPlaces(JSON.stringify({ words: [{ message: 'M1', quote: 'أختي اتطلقت' }, { message: 'M2', quote: null }, { message: 'M3', quote: null }] }), scope)).toEqual([
      { turnId: 't0' }, { turnId: 't1', start: 2, end: 13 }, { turnId: 't1', start: 16, end: 27 }, { turnId: 't2', start: 0, end: 2 }, { turnId: 't3', start: 0, end: 7 }]);
  });

  it('withholds the whole message when the quote is not word for word in it', () => {
    expect(forgottenPlaces(JSON.stringify({ words: [{ message: 'M1', quote: 'اختي اطلقت' }, { message: 'M3', quote: null }] }), scope)).toEqual([{ turnId: 't0' }, { turnId: 't1' }, { turnId: 't3', start: 0, end: 7 }]);
  });

  // The request always holds the matter: "said nowhere" would report a forgetting that withheld nothing.
  it.each(['not json', '{}', '{"words":[]}', '{"words":[{"message":"M1","quote":null}]}', '{"words":[{"message":"M9","quote":null}]}', '{"words":[{"message":"M1","quote":3}]}'])('an unusable answer names nothing: %s', (answer) => {
    expect(forgottenPlaces(answer, scope)).toBeNull();
  });

  it('records nothing when the provider fails or the answer is unusable, so everything stays withheld', async () => {
    for (const answer of [new Error('down'), '{}', '{"words":[{"message":"M3","quote":null}]}', '{"words":[{"message":"M3","quote":null}],"kept":["K9"]}']) {
      const rpc = jest.fn(async (name: string) => (name === 'server_claim_forget_scope_v1' ? scope : 'NAMED'));
      expect(await findForgottenWords({ rpc, client: client(answer) })).toBe('FAILED');
      expect(rpc).toHaveBeenCalledTimes(1);
    }
  });

  it('records the places, and reads again when the confirmation named another fact', async () => {
    const answer = '{"words":[{"message":"M3","quote":null}],"kept":["K1"]}';
    const rpc = jest.fn(async (name: string) => (name === 'server_claim_forget_scope_v1' ? scope : 'READ_AGAIN'));
    expect(await findForgottenWords({ rpc, client: client(answer) })).toBe('FAILED');
    expect(rpc).toHaveBeenLastCalledWith('server_name_forgotten_words_v1', { p_scope_id: 's', p_user_id: scope.userId, p_origin_turn_ids: ['t1'], p_words: [{ turnId: 't0', start: null, end: null }, { turnId: 't3', start: 0, end: 7 }], p_kept_ids: ['m1'], p_attempt: 3 });
    expect(await findForgottenWords({ rpc: async () => null, client: client(answer) })).toBe('NONE');
  });

  // QAN-BL-INTEL-49, option A+: what was not read is said to be so, never taken for finished; and what changed holds in this process at once.
  it('says when there is another part, and empties the person\'s caches after every part that was recorded', async () => {
    const answer = '{"words":[{"message":"M3","quote":null}],"kept":[]}';
    const purge = jest.fn();
    const run = (outcome: string) => findForgottenWords({ rpc: async (name) => (name === 'server_claim_forget_scope_v1' ? scope : outcome), client: client(answer), purge });
    expect([await run('MORE'), await run('NAMED'), await run('NO_OP')]).toEqual(['MORE', 'NAMED', 'FAILED']);
    expect(purge.mock.calls).toEqual([[scope.userId], [scope.userId], [scope.userId]]);
    purge.mockClear();
    expect(await findForgottenWords({ rpc: async () => scope, client: client(new Error('down')), purge })).toBe('FAILED');
    expect(purge).not.toHaveBeenCalled();
  });

  // QAN-BL-INTEL-47 (2c): whoever's message or whichever timer starts it, the request is the owner's.
  it.each([['the timer', undefined], ["another person's message", { userId: '99999999-9999-4999-8999-999999999999', sourceTurnId: '88888888-8888-4888-8888-888888888888' }]])('started by %s, the request is the owner\'s: their consent, their account, their permission', async (_by, outer) => {
    const seen: unknown[] = [];
    const complete = async () => { seen.push([currentAiUsageAttribution(), currentKnowledgeEpoch()]); return { content: '{"words":[{"message":"M3","quote":null}],"kept":[]}' }; };
    const run = () => findForgottenWords({ rpc: async (name) => (name === 'server_claim_forget_scope_v1' ? scope : 'NAMED'), client: () => ({ timeoutMs: 1000, maxOutputTokens: 100, client: { complete } as never }) });
    expect(await (outer ? runWithAiUsageAttribution(outer, run) : run())).toBe('NAMED');
    expect(seen).toEqual([[{ userId: scope.userId, sessionId: scope.sessionId, knowledgeEpoch: 2 }, 2]]);
  });

  it('a scope whose own request may not be given is told by the messages it came from', () => {
    const without = { ...scope, turns: scope.turns.slice(0, 2) };
    expect(forgottenPlaces('{"words":[{"message":"M1","quote":null}]}', without)).toEqual([{ turnId: 't0' }, { turnId: 't1', start: 0, end: 33 }]);
  });

  it('a scope that is not whole is refused', async () => {
    for (const broken of [{ ...scope, attempt: undefined }, { ...scope, sessionId: undefined }, { ...scope, knowledgeEpoch: undefined }, { ...scope, kept: [{ id: 'x', kind: 'OTHER', content: 'x' }] }, { ...scope, kept: undefined }]) {
      await expect(findForgottenWords({ rpc: async () => broken, client: client('{}') })).rejects.toThrow('FORGET_SCOPE_INTEGRITY');
    }
  });

  it('a read of the withheld words that cannot be understood is refused, never an empty answer', async () => {
    await expect(readWithheldWords(async () => null, 'u', 's')).rejects.toThrow('WITHHELD_WORDS_INTEGRITY');
    const withheld = await readWithheldWords(async () => [{ turn_id: 't1', words: '[removed at their request]' }], 'u', 's');
    expect(shownTurn({ id: 't1', content: 'x' }, withheld).content).toBe('[removed at their request]');
    expect(shownTurn({ id: 't2', content: 'x' }, withheld).content).toBe('x');
  });
});
