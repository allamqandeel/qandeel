import { findForgottenWords, forgottenFacts, forgottenPlaces, forgottenWordsData, type ForgetScope } from './forgotten-words';
import { shownTurn, readWithheldWords } from '../cognition/withheld-words';

const scope: ForgetScope = {
  scopeId: 's', userId: 'u', requestTurnId: 't3', originTurnIds: ['t1'], unread: ['t0'], facts: [{ memoryId: 'm1', content: 'أخته انفصلت' }, { memoryId: 'm2', content: 'أخوه سافر' }],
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
  it('shows what is stored beside what was said, and takes the facts she names - by meaning, not by their words', () => {
    expect(forgottenWordsData(scope)).toContain('"facts":[{"ref":"F1","text":"أخته انفصلت"},{"ref":"F2","text":"أخوه سافر"}]');
    expect(forgottenWordsData(scope)).not.toContain('m1');
    expect(forgottenFacts('{"facts":["F1","F1"]}', scope)).toEqual(['m1']);
    expect(forgottenFacts('{"facts":[]}', scope)).toEqual([]);
    for (const answer of ['not json', '{}', '{"facts":["F3"]}', '{"facts":["M1"]}', '{"facts":[1]}']) expect(forgottenFacts(answer, scope)).toBeNull();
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
    for (const answer of [new Error('down'), '{}', '{"words":[{"message":"M3","quote":null}]}', '{"words":[{"message":"M3","quote":null}],"facts":["F9"]}']) {
      const rpc = jest.fn(async (name: string) => (name === 'server_claim_forget_scope_v1' ? scope : 'NAMED'));
      expect(await findForgottenWords({ rpc, client: client(answer) })).toBe('FAILED');
      expect(rpc).toHaveBeenCalledTimes(1);
    }
  });

  it('records the places, and reads again when the confirmation named another fact', async () => {
    const answer = '{"words":[{"message":"M3","quote":null}],"facts":["F1"]}';
    const rpc = jest.fn(async (name: string) => (name === 'server_claim_forget_scope_v1' ? scope : 'READ_AGAIN'));
    expect(await findForgottenWords({ rpc, client: client(answer) })).toBe('FAILED');
    expect(rpc).toHaveBeenLastCalledWith('server_name_forgotten_words_v1', { p_scope_id: 's', p_user_id: 'u', p_origin_turn_ids: ['t1'], p_words: [{ turnId: 't0', start: null, end: null }, { turnId: 't3', start: 0, end: 7 }], p_memory_ids: ['m1'] });
    expect(await findForgottenWords({ rpc: async () => null, client: client(answer) })).toBe('NONE');
  });

  it('a read of the withheld words that cannot be understood is refused, never an empty answer', async () => {
    await expect(readWithheldWords(async () => null, 'u', 's')).rejects.toThrow('WITHHELD_WORDS_INTEGRITY');
    const withheld = await readWithheldWords(async () => [{ turn_id: 't1', words: '[removed at their request]' }], 'u', 's');
    expect(shownTurn({ id: 't1', content: 'x' }, withheld).content).toBe('[removed at their request]');
    expect(shownTurn({ id: 't2', content: 'x' }, withheld).content).toBe('x');
  });
});
