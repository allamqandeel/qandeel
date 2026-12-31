import {
  assertNoReplyIntentMarkup, beginsWithMemoryAnswer, findMessageEnd, parseActionContent, parseMemoryAnswer, parseMemoryContent, parsePreferenceContent, REPLY_INTENT_HOLD_LIMIT, ReplyIntentLeakError,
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

  // ISR-01 Stage 5 (CA-S5-11): the request to confirm a Memory change.
  describe('the Memory request', () => {
    it('is removed with its line and read: forget, or correct with the statement as it should read', () => {
      const forget = ok('قصدك إنك بتحب كافيه النيل؟ أنساها؟\n[[mem:FORGET | item: m3 | said: انسى الموضوع ده]]');
      expect(forget.text).toBe('قصدك إنك بتحب كافيه النيل؟ أنساها؟');
      expect(forget.intents).toEqual({ action: null, preferences: [], memory: { operation: 'FORGET', item: 'm3', said: 'انسى الموضوع ده' } });
      expect(forget.counts).toEqual({ markers: 1, ignoredActions: 0, ignoredPreferences: 0, truncatedTail: 0 });
      expect(ok('x\n[[mem:CORRECT | item: السكن | to: ساكن في طنطا | said: لا انا نقلت طنطا]]').intents.memory)
        .toEqual({ operation: 'CORRECT', item: 'السكن', to: 'ساكن في طنطا', said: 'لا انا نقلت طنطا' });
    });

    it('is absent from the intents when none was written', () => {
      for (const raw of ['أهلا', 'x\n[[act:OPEN_MY_WORLD]]', 'x [[pref:HUMOUR=DECLINED | said: a]]']) expect('memory' in ok(raw).intents).toBe(false);
    });

    it('a malformed one is removed all the same and opens nothing', () => {
      for (const content of [
        'FORGET', 'FORGET | item: m1', 'FORGET | said: a', 'FORGET | item: | said: a', 'FORGET | item: m1 | said:  ', 'FORGET | item: m1 | to: x | said: a',
        'CORRECT | item: m1 | said: a', 'CORRECT | item: m1 | to: | said: a', 'DISABLE | item: m1 | said: a', 'forget | item: m1 | said: a', 'FORGET | said: a | item: m1',
      ]) {
        expect([content, parseMemoryContent(content)]).toEqual([content, null]);
        const result = ok(`x\n[[mem:${content}]]`);
        expect(result.text).toBe('x');
        expect('memory' in result.intents).toBe(false);
      }
    });

    it('the cited words keep their own pipes', () => {
      expect(parseMemoryContent(' FORGET | item: m1 | said: ده | وده ')).toEqual({ operation: 'FORGET', item: 'm1', said: 'ده | وده' });
    });

    it('keeps the FIRST well-shaped one; a malformed one before it does not use it up', () => {
      expect(ok('x\n[[mem:FORGET | item: m1 | said: a]]\n[[mem:FORGET | item: m2 | said: b]]').intents.memory).toMatchObject({ item: 'm1' });
      const second = ok('x\n[[mem:FORGET]]\n[[mem:FORGET | item: m2 | said: b]]');
      expect(second.intents.memory).toMatchObject({ item: 'm2' });
      expect(second.text).toBe('x');
    });

    it('stands beside an action and a preference, each read on its own', () => {
      const result = ok('x\n[[act:OPEN_MY_WORLD]]\n[[pref:HUMOUR=DECLINED | said: من غير هزار]]\n[[mem:FORGET | item: m1 | said: a]]');
      expect(result.text).toBe('x');
      expect(result.intents.action?.kind).toBe('OPEN_MY_WORLD');
      expect(result.intents.preferences).toHaveLength(1);
      expect(result.intents.memory).toMatchObject({ operation: 'FORGET', item: 'm1' });
    });

    it('one left unclosed ends the reply, is never shown and opens nothing; inside a word it fails closed', () => {
      const result = ok('تمام.\n[[mem:FORGET | item: m1 | sa');
      expect(result.text).toBe('تمام.');
      expect('memory' in result.intents).toBe(false);
      expect(result.counts.truncatedTail).toBe(1);
      expect(stripReplyIntentMarkup('ab[[mem:FORGET | item: m1 | said: a]]cd')).toEqual({ kind: 'MALFORMED', reason: 'MARKER_INSIDE_WORD' });
    });

    it('the tripwire knows it', () => {
      expect(() => assertNoReplyIntentMarkup('x [[mem:')).toThrow(ReplyIntentLeakError);
    });
  });

  describe('the stream', () => {
    const replies = [
      'قصدك كافيه النيل؟ أنساها؟\n[[mem:FORGET | item: m3 | said: انسى الموضوع ده]]',
      'Change it to Tanta? [[mem:CORRECT | item: m1 | to: lives in Tanta | said: I moved]]\n[[mem:FORGET | item: m2 | said: b]]',
      'x\n[[mem:FORGET | item',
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
          expect(released).not.toMatch(/\[\[(a|ac|act|act:|p|pr|pre|pref|pref:|m|me|mem|mem:)/u);
        }
      }
    });

    it('reports a hold longer than its limit', () => {
      const stream = new ReplyIntentStream();
      stream.push(`x [[act:REPLAY | part: ${'a'.repeat(REPLY_INTENT_HOLD_LIMIT)}`);
      expect(stream.overHold).toBe(true);
    });
  });

  // RECOVERY-01 Task 9.1, Directive v1.4 §1 (QAN-BL-VOICE-14): rule 5, the reply is ONE message, ended by structure only.
  describe('rule 5: where the message ends', () => {
    // The provider's own outputs (synthetic conversations, captured in the v1.3 paid runs), byte for byte.
    const C05_4 = '[[speech:ar-EG | Warm, clear, conversational pace, with a gentle emphasis on “أخويا”]]\nأيوه، تقدر تعمل عالم مشترك مع أخوك. هجهز لك اقتراحًا للاسم والغرض تراجعه، وبعدها تضيف معرّفه وتبعت الدعوة بنفسك.  \n[[act:SHARED_WORLD_INVITE | name: مساحة مشتركة بين الإخوة | purpose: مساحة خاصة نتكلم فيها سوا ونشارك الأفكار والمواضيع اللي تهمنا]]\n[[/assistant]] (analysis: Wait action line prescribed, speech instruction says line at beginning and don\'t repeat. Need action syntax. final)\n \n[[speech:ar-EG | Warm,';
    const C04_7 = '[[speech:ar-EG | Warm, easygoing, unhurried; emphasize that meeting stays private.]]\nممكن تجرّب التعارف من خلال قنديل؛ هيساعدك تقابل ناس جديدة بشكل خاص، والتعارف يفضل خاص لحد ما الطرفين يوافقوا. [[act:OPEN_INTRODUCTIONS]]\\|final\n[[speech:ar-EG | Warm, easygoing, unhurried; emphasize that meeting stays private.]]\nممكن تجرّب التعارف من خلال قنديل؛ هيساعدك تقابل ناس جديدة بشكل خاص، والتعارف يفضل خاص لحد ما الطرفين يوافقوا. [[act:OPEN_INTRODUCTIONS]]\\|final\n[[speech:ar';
    const SAID_C05 = 'أيوه، تقدر تعمل عالم مشترك مع أخوك. هجهز لك اقتراحًا للاسم والغرض تراجعه، وبعدها تضيف معرّفه وتبعت الدعوة بنفسك.';
    const SAID_C04 = 'ممكن تجرّب التعارف من خلال قنديل؛ هيساعدك تقابل ناس جديدة بشكل خاص، والتعارف يفضل خاص لحد ما الطرفين يوافقوا.';

    it('C05#4: a closing role token after the action line ends the message; the words and the VALID action are kept, the cut restart is outside', () => {
      const result = ok(C05_4);
      expect(result.beyond).toEqual({ boundary: 'PROTOCOL_DELIMITER', at: C05_4.indexOf('[[/assistant]]') });
      expect(result.text.trim()).toBe(`[[speech:ar-EG | Warm, clear, conversational pace, with a gentle emphasis on “أخويا”]]\n${SAID_C05}`);
      expect(result.intents).toEqual({ action: { kind: 'SHARED_WORLD_INVITE', fields: { name: 'مساحة مشتركة بين الإخوة', purpose: 'مساحة خاصة نتكلم فيها سوا ونشارك الأفكار والمواضيع اللي تهمنا' } }, preferences: [] });
    });

    it('C04#7: an escaped channel token glued to the inline action ends the message; the repeated reply is outside and its action is never read twice', () => {
      const result = ok(C04_7);
      expect(result.beyond?.boundary).toBe('GLUED_RESIDUE');
      expect(result.text).toBe(`[[speech:ar-EG | Warm, easygoing, unhurried; emphasize that meeting stays private.]]\n${SAID_C04}`);
      expect(result.intents.action).toEqual({ kind: 'OPEN_INTRODUCTIONS', fields: {} });
      expect(result.text).not.toMatch(/final|\\/u);
    });

    it('the end block: content on a line after an action line is outside the message (meta text, a restarted reply), whatever its words', () => {
      for (const after of ['^(Oops capability irrelevant. Remove action.', 'نص عادي بعد السطر', '[[speech:ar-EG | warm]]\nتاني', '[][]', 'Plain English.']) {
        const result = ok(`الكلام.\n[[act:OPEN_MY_WORLD]] \n${after}`);
        expect(result.text.trim()).toBe('الكلام.');
        expect(result.beyond?.boundary).toBe('AFTER_END_BLOCK');
        expect(result.intents.action).toEqual({ kind: 'OPEN_MY_WORLD', fields: {} });
      }
      // A residue glued to the marker on its own line.
      expect(ok('الكلام. [[act:OPEN_INTRODUCTIONS]][][]').text).toBe('الكلام.');
    });

    it('the end block is the prescribed lines: further intent lines after it are read; a cut last line is rule 3', () => {
      const result = ok('تمام.\n[[act:OPEN_MY_WORLD]]\n[[pref:HUMOUR=DECLINED | said: من غير هزار]]\n\n[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: خليك مختصر]]');
      expect(result.beyond).toBeUndefined();
      expect(result.text).toBe('تمام.');
      expect(result.intents.preferences).toHaveLength(2);
      const cut = ok('هجهزلك مسودة.\n[[act:PUBLIC_DRAFT | title: س | text: أول سطر\nتاني سطر');
      expect(cut.text).toBe('هجهزلك مسودة.');
      expect(cut.intents).toEqual({ action: null, preferences: [], rejectedActions: 1 });
    });

    it('no false promise: an action written only after the message ended is never prepared, and it is counted so the app says nothing was prepared', () => {
      const result = ok('هجهزلك الدعوة.\n[[/assistant]]\n[[act:SHARED_WORLD_INVITE | name: x | purpose: y]]');
      expect(result.text.trim()).toBe('هجهزلك الدعوة.');
      expect(result.intents).toEqual({ action: null, preferences: [], rejectedActions: 1 });
      expect(ok('Hi. <|end|><|start|>assistant [[act:OPEN_MY_WORLD]]').intents).toEqual({ action: null, preferences: [], rejectedActions: 1 });
    });

    it('natural text is never suppressed: brackets, pipes and angles in prose, words after an inline marker, a draft\'s paragraphs', () => {
      for (const raw of ['a [[wiki]] link', 'a | b and x < y > z', 'array[] and {x}', 'see [[ b ]] here', '[[speech:ar | calm]] then more', 'C:\\path\\x', 'one\n\ntwo [[act]] three', 'x [[/ y']) {
        const result = ok(raw);
        expect([raw, result.text, result.beyond]).toEqual([raw, raw, undefined]);
      }
      expect(ok('Done. [[pref:HUMOUR=DECLINED | said: no jokes]] More words, then.\nAnother paragraph.').text).toBe('Done. More words, then.\nAnother paragraph.');
      const draft = ok('خلّيتها مسودة تراجعها.\n[[act:PUBLIC_DRAFT | title: عنوان | text: فقرة أولى.\n\nفقرة تانية.]]');
      expect(draft.beyond).toBeUndefined();
      expect(draft.intents.action).toEqual({ kind: 'PUBLIC_DRAFT', fields: { title: 'عنوان', text: 'فقرة أولى.\n\nفقرة تانية.' } });
    });

    it('a protocol delimiter ends a message with no intent marker too, at a word or not', () => {
      expect(ok('كلام كامل. [[/assistant]] كلام داخلي').text).toBe('كلام كامل. ');
      expect(ok('كلام<|channel|>final').text).toBe('كلام');
      expect(findMessageEnd('plain reply.')).toBeNull();
    });

    it('fragmented: every chunking agrees with the whole parse, emits only prefixes of it, never a protocol shape, and stops at the end', () => {
      const replies = [C05_4, C04_7, 'الكلام.\n[[act:OPEN_MY_WORLD]] \n^(Oops remove.[[speech:ar-EG | x]]\nالكلام.', 'كلام كامل. [[/assistant]] داخلي', 'كلام<|end|>', 'ok [[act:OPEN_MY_WORLD]][][]', 'x < y and a [[wiki]] then <|'];
      for (const raw of replies) {
        const whole = stripReplyIntentMarkup(raw, { final: true });
        for (const size of [1, 2, 3, 4, 5, 7, 13, 64]) {
          const stream = new ReplyIntentStream();
          let released = '';
          for (let i = 0; i < raw.length; i += size) released += stream.push(raw.slice(i, i + size));
          expect(stream.end()).toEqual(whole);
          if (whole.kind === 'OK') expect(whole.text.startsWith(released)).toBe(true);
          expect(released).not.toMatch(/\[\[\/|<\||\\\||\[\]|analysis|Oops/u);
          expect(stream.messageEnded).toBe(whole.kind === 'OK' && whole.beyond !== undefined && raw !== 'x < y and a [[wiki]] then <|');
        }
      }
    });
  });

  describe('0320: the answer to the open question', () => {
    it.each([
      ['ANSWER | question: q1 | confirm: 1, 2 | said: أيوه الاتنين', { question: 'q1', act: 'CONFIRM', items: [1, 2], said: 'أيوه الاتنين' }],
      ['ANSWER | question: q1 | confirm: ٢، ٣ | said: x', { question: 'q1', act: 'CONFIRM', items: [2, 3], said: 'x' }],
      ['ANSWER|question:q1|confirm: ALL|said: a | b', { question: 'q1', act: 'CONFIRM', items: 'ALL', said: 'a | b' }],
      ['ANSWER | question: q1 | refuse: all | said: لا', { question: 'q1', act: 'REFUSE', said: 'لا' }],
      ['ANSWER | question: q1 | about: OTHER | said: عن أختي', { question: 'q1', act: 'OTHER', said: 'عن أختي' }],
    ])('reads %s', (content, expected) => expect(parseMemoryAnswer(content)).toEqual(expected));

    it.each(['ANSWER | question: q1 | confirm: yes | said: x', 'ANSWER | question: q1 | about: HER | said: x', 'ANSWER | confirm: 1 | said: x', 'ANSWER | question: q1 | confirm: 1 | said: ',
      'ANSWER | question: | confirm: 1 | said: x', 'FORGET | item: m1 | said: x'])('anything else is no answer: %s', (content) => expect(parseMemoryAnswer(content)).toBeNull());

    it('begins the reply, and the reply follows it; alone, it leaves no text', () => {
      const whole = ok('[[mem:ANSWER | question: q1 | confirm: all | said: أيوه]]\nوبالمناسبة، يومك كان عامل إيه؟\nاحكيلي.');
      expect(whole.text.trim()).toBe('وبالمناسبة، يومك كان عامل إيه؟\nاحكيلي.');
      expect(whole.intents.answer).toEqual({ question: 'q1', act: 'CONFIRM', items: 'ALL', said: 'أيوه' });
      expect(whole.beyond).toBeUndefined();
      expect(ok('[[mem:ANSWER | question: q1 | refuse: all | said: لا]]').text.trim()).toBe('');
      expect([beginsWithMemoryAnswer(' \n[[mem:ANSWER | '), beginsWithMemoryAnswer('أيوه [[mem:ANSWER | '), beginsWithMemoryAnswer('[[mem:FORGET | ')]).toEqual([true, false, false]);
    });

    it('a spoken reply may open with its speech marker first', () => {
      const spoken = ok('[[speech:ar-EG | calm]]\n[[mem:ANSWER | question: q1 | confirm: all | said: أيوه]]\nيومك كان عامل إيه؟');
      expect(spoken.text).toContain('يومك كان عامل إيه؟');
      expect(beginsWithMemoryAnswer('[[speech:ar-EG | calm]]\n[[mem:ANSWER |')).toBe(true);
    });

    // R3 WP4-A (A3): the question stays open. Only words of an answer line are held back; this one waits for nothing.
    it.each(['OTHER', 'UNCLEAR'])('a line that leaves the question open (%s) is removed, does nothing and holds nothing back', (meant) => {
      const raw = `[[mem:OPEN | question: q1 | meant: ${meant}]]\nمبروك يا سيدي!\nسلملي عليها.`;
      expect(ok(raw)).toMatchObject({ text: 'مبروك يا سيدي!\nسلملي عليها.', intents: { leftOpen: meant } });
      expect(ok(raw).intents.answer).toBeUndefined();
      expect(ok(raw).beyond).toBeUndefined();
      expect(beginsWithMemoryAnswer(raw)).toBe(false);
      const stream = new ReplyIntentStream();
      expect([...raw].map((one) => stream.push(one)).join('')).toBe('مبروك يا سيدي!\nسلملي عليها.');
    });

    it('a reply that says both leaves the question open: nothing is forgotten on a reading that contradicts itself', () => {
      for (const raw of ['[[mem:OPEN | question: q1 | meant: UNCLEAR]]\n[[mem:ANSWER | question: q1 | confirm: all | said: أيوه]]\nتمام', '[[mem:ANSWER | question: q1 | confirm: all | said: أيوه]]\n[[mem:OPEN | question: q1 | meant: OTHER]]\nتمام']) {
        expect(ok(raw).intents).toMatchObject({ leftOpen: expect.any(String) });
        expect(ok(raw).intents.answer).toBeUndefined();
      }
    });

    it('at the end of a reply it is an end line like any other marker', () => {
      const end = ok('تمام.\n[[mem:ANSWER | question: q1 | confirm: 1 | said: أيوه]]\nanalysis');
      expect(end.text.trim()).toBe('تمام.');
      expect(end.intents.answer).toMatchObject({ items: [1] });
      expect(end.beyond).toBeDefined();
    });
  });
});
