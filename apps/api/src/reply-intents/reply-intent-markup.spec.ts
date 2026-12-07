import {
  assertNoReplyIntentMarkup, parseActionContent, parsePreferenceContent, REPLY_INTENT_HOLD_LIMIT, ReplyIntentLeakError,
  ReplyIntentStream, stripReplyIntentMarkup,
} from './reply-intent-markup';

/** RECOVERY-01 Task 9 — the ONE parser of the reply's intent channel (rules 1–4 of its header). */
describe('reply intent markup', () => {
  const ok = (raw: string, final = true) => {
    const result = stripReplyIntentMarkup(raw, { final });
    if (result.kind !== 'OK') throw new Error(`expected OK, got ${result.reason}`);
    return result;
  };

  it('leaves a reply without markers byte for byte', () => {
    for (const raw of ['أهلا يا صاحبي.', 'a [[b]] c', 'see [[speech:ar | calm]] here', '[[actor]] and [[preference]]', 'x\n\n  y ']) {
      const result = ok(raw);
      expect(result.text).toBe(raw);
      expect(result.counts.markers).toBe(0);
      expect(result.intents).toEqual({ action: null, preferences: [] });
    }
  });

  it('removes a marker on its own line with its line, and reads the action and its fields', () => {
    const result = ok('جهزتلك دعوة تقدر تراجعها.\n[[act:SHARED_WORLD_INVITE | name: بيتنا | purpose: ترتيبات البيت]]');
    expect(result.text).toBe('جهزتلك دعوة تقدر تراجعها.');
    expect(result.intents.action).toEqual({ kind: 'SHARED_WORLD_INVITE', fields: { name: 'بيتنا', purpose: 'ترتيبات البيت' } });
  });

  it('removes an inline marker with ONE space before it', () => {
    expect(ok('Done. [[pref:HUMOUR=DECLINED]]').text).toBe('Done.');
    expect(ok('Done. [[pref:HUMOUR=DECLINED]] More.').text).toBe('Done. More.');
  });

  it('keeps the first action, ignores later ones and keeps at most four preferences', () => {
    const result = ok('x\n[[act:OPEN_MY_WORLD]]\n[[act:OPEN_UNDERSTANDING]]\n[[pref:HUMOUR=WELCOME | said: a]]\n[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: b]]\n'
      + '[[pref:EXPLANATION_STYLE=DIRECT | said: c]]\n[[pref:REPLY_LANGUAGE=ENGLISH | said: d]]\n[[pref:HUMOUR=DECLINED | said: e]]');
    expect(result.text).toBe('x');
    expect(result.intents.action).toEqual({ kind: 'OPEN_MY_WORLD', fields: {} });
    expect(result.intents.preferences).toHaveLength(4);
    expect(result.counts).toEqual({ markers: 7, ignoredActions: 1, ignoredPreferences: 1, truncatedTail: 0 });
  });

  it('removes a malformed marker shape and acts on nothing', () => {
    const result = ok('x [[act:open world]] [[pref:humour]]');
    expect(result.text).toBe('x');
    // v1.2 (FIX-5): the unusable action is counted on the intents, so the app can say nothing was prepared.
    expect(result.intents).toEqual({ action: null, preferences: [], rejectedActions: 1 });
    expect(result.counts.ignoredActions).toBe(1);
    expect(result.counts.ignoredPreferences).toBe(1);
  });

  it('fails closed on a marker inside a word, on an unclosed opener inside a word and on an undecided prefix', () => {
    expect(stripReplyIntentMarkup('ab[[act:OPEN_MY_WORLD]]cd')).toEqual({ kind: 'MALFORMED', reason: 'MARKER_INSIDE_WORD' });
    expect(stripReplyIntentMarkup('ab[[act:OPEN_MY_WORLD\nmore')).toEqual({ kind: 'MALFORMED', reason: 'UNCLOSED_MARKER' });
    expect(stripReplyIntentMarkup('x [[act:OPEN_MY_WORLD', { final: false })).toEqual({ kind: 'MALFORMED', reason: 'UNCLOSED_MARKER' });
  });

  it('v1.2: an unclosed opener at a word boundary ends the reply: the reply before it stands, nothing of it is used', () => {
    const result = ok('x [[act:OPEN_MY_WORLD\nmore');
    expect(result.text).toBe('x');
    expect(result.intents).toEqual({ action: null, preferences: [], rejectedActions: 1 });
    expect(result.counts).toEqual({ markers: 1, ignoredActions: 1, ignoredPreferences: 0, truncatedTail: 1 });
  });

  it('drops an opener left unclosed at the very end of the whole reply (the stream ended inside it)', () => {
    const result = ok('تمام.\n[[act:REPLAY | part: rec');
    expect(result.text).toBe('تمام.');
    expect(result.counts.truncatedTail).toBe(1);
    expect(result.intents.action).toBeNull();
    expect(result.intents.rejectedActions).toBe(1);
  });

  it('parses action and preference content by shape only', () => {
    expect(parseActionContent('REPLAY | part: recent | exchanges: 3')).toEqual({ kind: 'REPLAY', fields: { part: 'recent', exchanges: '3' } });
    expect(parseActionContent('REPLAY | part recent')).toBeNull();
    expect(parseActionContent('replay')).toBeNull();
    expect(parseActionContent('OPEN_MY_WORLD | Name: x')).toBeNull();
    expect(parsePreferenceContent(' REPLY_LANGUAGE = EGYPTIAN_ARABIC | said:  كلمني بالمصري ')).toEqual({ field: 'REPLY_LANGUAGE', value: 'EGYPTIAN_ARABIC', said: 'كلمني بالمصري' });
    // v1.1: a preference cites the person's words, or it is not one.
    expect(parsePreferenceContent(' REPLY_LANGUAGE = EGYPTIAN_ARABIC ')).toBeNull();
    expect(parsePreferenceContent('REPLY_LANGUAGE=EGYPTIAN_ARABIC | said: ')).toBeNull();
    expect(parsePreferenceContent('REPLY_LANGUAGE=EGYPTIAN_ARABIC | words: كلمني')).toBeNull();
    expect(parsePreferenceContent(`HUMOUR=DECLINED | said: ${'ا'.repeat(201)}`)).toBeNull();
    expect(parsePreferenceContent('HUMOUR=DECLINED | said: من غير هزار | لو سمحت')).toEqual({ field: 'HUMOUR', value: 'DECLINED', said: 'من غير هزار | لو سمحت' });
    expect(parsePreferenceContent('REPLY_LANGUAGE')).toBeNull();
  });

  it('the tripwire throws on any opener left behind and carries no text', () => {
    expect(() => assertNoReplyIntentMarkup('clean reply')).not.toThrow();
    let thrown: unknown;
    try { assertNoReplyIntentMarkup('x [[pref:'); } catch (error) { thrown = error; }
    expect(thrown).toBeInstanceOf(ReplyIntentLeakError);
    expect((thrown as Error).message).toBe('REPLY_INTENT_LEAK');
  });

  describe('the stream', () => {
    const replies = [
      'أهلا يا صاحبي. ده خبر حلو جدا!',
      'Sure, I prepared it.\n[[act:SHARED_WORLD_INVITE | name: Our home]]',
      'تمام. [[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: خليك مختصر]] وكمان [[pref:HUMOUR=DECLINED | said: من غير هزار]]',
      'a [[b]] then [[act:OPEN_MY_WORLD]]',
      'x [[ac',
      'ends with spaces   ',
    ];

    it('every chunking releases only prefixes of the whole result, and end() is the whole parse', () => {
      for (const raw of replies) {
        const whole = stripReplyIntentMarkup(raw, { final: true });
        for (const size of [1, 2, 3, 5, 8, 13]) {
          const stream = new ReplyIntentStream();
          let released = '';
          for (let i = 0; i < raw.length; i += size) released += stream.push(raw.slice(i, i + size));
          const end = stream.end();
          expect(end).toEqual(whole);
          if (end.kind === 'OK') expect(end.text.startsWith(released)).toBe(true);
          expect(stream.emittedLength).toBe(released.length);
          // A marker, or a part of one, never leaves.
          expect(released).not.toMatch(/\[\[(a|ac|act|act:|p|pr|pre|pref|pref:)/u);
        }
      }
    });

    it('reports a hold longer than its limit', () => {
      const stream = new ReplyIntentStream();
      stream.push(`x [[act:REPLAY | part: ${'a'.repeat(REPLY_INTENT_HOLD_LIMIT)}`);
      expect(stream.overHold).toBe(true);
    });
  });
});
