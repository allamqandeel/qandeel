import { releaseModelOutput } from './model-output-release-guard';
import { FIRST_CLAUSE_MIN_CHARS, IncrementalReleaseGuard } from './incremental-release-guard';
import { stripSpeechMarkup } from '../speech-rendering/speech-markup';

const GUIDANCE = [
  'You are Andeel. Keep ordinary conversation concise and never lecture the person about anything at all.',
  '<user_memory_context>The person likes long walks by the Nile in the early morning before work.</user_memory_context>',
].join('\n');
const ECHO = 'Keep ordinary conversation concise and never lecture the person about anything at all.';

function chunks(text: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

function stream(raw: string, size: number, safetyGuided = false) {
  const guard = new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided });
  const pieces: string[] = [];
  for (const chunk of chunks(raw, size)) {
    const piece = guard.push(chunk);
    if (piece) pieces.push(piece);
  }
  return { guard, pieces, outcome: guard.end() };
}

/** What the unchanged non-streaming path stores for this raw reply. */
function nonStreaming(raw: string, safetyGuided = false): string {
  releaseModelOutput(raw, GUIDANCE);
  const parsed = stripSpeechMarkup(raw, { safetyGuided });
  if (parsed.kind !== 'OK') throw new Error('malformed');
  return parsed.text;
}

describe('IncrementalReleaseGuard (S8B-04 CP2, D-S2)', () => {
  const reply = '[[speech:ar-EG | bright, glad, an easy smile]]\nأهلًا بك! سعيد أنك كتبت لي اليوم. كيف كان يومك؟ أخبرني بما حدث.';

  it('releases whole sentences in order, and the released pieces plus the tail are exactly the non-streaming text', () => {
    for (const size of [1, 2, 3, 5, 8, 13, 64]) {
      const { pieces, outcome } = stream(reply, size);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind !== 'COMPLETE') return;
      expect(pieces.join('') + outcome.tail).toBe(nonStreaming(reply));
      expect(outcome.text).toBe(nonStreaming(reply));
      expect(outcome.performance).toEqual({ language: 'ar-EG', directions: [{ at: 0, text: 'bright, glad, an easy smile' }], sensitive: false });
      for (const piece of pieces) {
        expect(piece).not.toContain('[[');
        expect(piece).not.toContain(']]');
        expect(piece.trimEnd()).toMatch(/[.!?؟…]$/u);
      }
    }
  });

  it('releases the first sentence before the reply is complete', () => {
    const guard = new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided: false });
    // A sentence end is released once the next character shows it is one.
    expect(guard.push('[[speech:CALM]]\nأهلًا بك! ')).toBe('');
    expect(guard.push('كيف كان')).toBe('أهلًا بك!');
    expect(guard.push(' يومك؟ ')).toBe('');
    expect(guard.push('أخبرني')).toBe(' كيف كان يومك؟');
  });

  it('never releases a hint marker or any part of one, and never a sentence still being decided', () => {
    const raw = '[[speech:CALM]]\nقرأت الكتاب [[say:الكِتاب]] أمس. ثم نمت مبكرًا.';
    for (const size of [1, 2, 4, 7]) {
      const { pieces, outcome } = stream(raw, size);
      expect(outcome.kind).toBe('COMPLETE');
      for (const piece of pieces) expect(piece).not.toMatch(/\[|\]|say:/u);
      if (outcome.kind === 'COMPLETE') expect(pieces.join('') + outcome.tail).toBe(nonStreaming(raw));
    }
  });

  it('0320: a reply that begins with the answer to an open question releases nothing before its end; one that ends with it streams as ever', () => {
    const answer = '[[mem:ANSWER | question: q1 | confirm: all | said: أيوه]]';
    for (const size of [1, 3, 7, 64]) {
      for (const raw of [`${answer}\n${reply}`, `[[speech:ar-EG | bright]]\n${answer}\nأهلًا بك! سعيد أنك كتبت لي اليوم. كيف كان يومك؟`]) {
        const { pieces, outcome } = stream(raw, size);
        expect(pieces).toEqual([]);
        expect(outcome).toMatchObject({ kind: 'COMPLETE', intents: { answer: { question: 'q1', act: 'CONFIRM' } } });
        if (outcome.kind === 'COMPLETE') expect(outcome.tail).toContain('أهلًا بك!');
      }
      const late = stream(`${reply}\n${answer}`, size);
      expect(late.pieces.join('')).toContain('أهلًا بك!');
      expect(late.outcome).toMatchObject({ kind: 'COMPLETE', intents: { answer: { question: 'q1' } } });
    }
  });

  it('does not release early on a GUIDED (Safety) turn: the reply is released whole at the end, with the Safety line', () => {
    const { guard, pieces, outcome } = stream(reply, 3, true);
    expect(pieces).toEqual([]);
    expect(guard.earlyReleaseStop).toBe('SAFETY_GUIDED');
    expect(outcome.kind).toBe('COMPLETE');
    if (outcome.kind === 'COMPLETE') {
      expect(outcome.tail).toBe(nonStreaming(reply, true));
      expect(outcome.performance).toEqual({ language: 'ar-EG', directions: [{ at: 0, text: 'bright, glad, an easy smile' }], sensitive: true });
    }
  });

  it('holds back a possible echo of server guidance; a full echo stops early release and withholds the tail', () => {
    const raw = `[[speech:CALM]]\nأفهمك تمامًا. ${ECHO} وهذا كل شيء.`;
    for (const size of [1, 3, 9]) {
      const { guard, pieces, outcome } = stream(raw, size);
      const released = pieces.join('');
      expect(released).toBe('أفهمك تمامًا.');
      expect(released).not.toContain('Keep');
      expect(guard.earlyReleaseStop).toBe('GUIDANCE_ECHO');
      expect(outcome).toEqual({ kind: 'WITHHELD_TAIL', released: 'أفهمك تمامًا.', reason: 'GUIDANCE_ECHO' });
    }
  });

  it('holds a possible echo while it could still grow, and releases a short coincidence once it diverges (as the whole guard does)', () => {
    const guard = new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided: false });
    expect(guard.push('[[speech:CALM]]\nحسنًا. Keep ordinary conversation concise. ')).toBe('حسنًا.');
    // Diverged after 37 characters of a server sentence (under GUIDANCE_ECHO_MIN_LENGTH): the whole guard accepts it too.
    expect(guard.push('ثم شيء آخر. ')).toBe(' Keep ordinary conversation concise.');
    expect(guard.push('و')).toBe(' ثم شيء آخر.');
    expect(guard.end().kind).toBe('COMPLETE');
  });

  it('a nothing-released failure is WITHHELD (the turn fails exactly as today)', () => {
    const { pieces, outcome } = stream(`[[speech:CALM]]\n${ECHO}`, 4);
    expect(pieces).toEqual([]);
    expect(outcome).toEqual({ kind: 'WITHHELD', reason: 'GUIDANCE_ECHO' });
  });

  it('an internal container or unreadable text stops early release; the tail is withheld with the existing reason', () => {
    const container = stream('[[speech:CALM]]\nجملة أولى. <think>plan</think> جملة.', 2);
    expect(container.pieces.join('')).toBe('جملة أولى.');
    expect(container.outcome).toEqual({ kind: 'WITHHELD_TAIL', released: 'جملة أولى.', reason: 'INTERNAL_CONTAINER' });
    const unreadable = stream('[[speech:CALM]]\nجملة أولى. ثم \u0007 جملة.', 2);
    expect(unreadable.outcome).toEqual({ kind: 'WITHHELD_TAIL', released: 'جملة أولى.', reason: 'UNREADABLE' });
  });

  it('holds text after an unclosed `<` until it closes', () => {
    const guard = new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided: false });
    expect(guard.push('[[speech:CALM]]\nأولى. 3 < 5 دائمًا. ')).toBe('أولى.');
    // The last sentence end is released once the next character shows it is one (`4.` could still become `4.5`).
    expect(guard.push('ثم 6 > 4. ')).toBe(' 3 < 5 دائمًا.');
    expect(guard.push('تم')).toBe(' ثم 6 > 4.');
  });

  it('a malformed marker at the end withholds the tail (fail closed, nothing substituted)', () => {
    const { pieces, outcome } = stream('[[speech:CALM]]\nجملة أولى. ثم [[say:كلمة جملة ثانية.', 3);
    expect(pieces.join('')).toBe('جملة أولى.');
    expect(outcome.kind).toBe('WITHHELD_TAIL');
  });

  it('a decimal point is not a sentence boundary; Arabic question marks and line breaks are', () => {
    const guard = new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided: false });
    expect(guard.push('[[speech:CALM]]\nالسعر 3.5 جنيه')).toBe('');
    expect(guard.push(' فقط؟ ')).toBe('');
    expect(guard.push('نعم\nثم')).toBe('السعر 3.5 جنيه فقط؟ نعم\n');
  });

  it('a long first sentence may be released at a clause boundary after FIRST_CLAUSE_MIN_CHARS', () => {
    const clause = 'ك'.repeat(FIRST_CLAUSE_MIN_CHARS);
    const guard = new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided: false });
    expect(guard.push(`[[speech:CALM]]\n${clause}، ثم`)).toBe(`${clause}،`);
  });

  it('a released piece carries the directions and the hints its sentences already have, as the one parser reads them', () => {
    const guard = new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided: false });
    expect(guard.push('[[speech:ar-EG | bright]]\nقرأت الكتاب [[say:الكِتاب]] أمس. [[speech:softer]] ثم ')).toBe('قرأت الكتاب أمس.');
    const early = guard.releasedSpeech;
    // RECOVERY-01 Task 8: the later direction stands after the released text; it is not this piece's.
    expect(early.performance).toEqual({ language: 'ar-EG', directions: [{ at: 0, text: 'bright' }], sensitive: false });
    expect(early.hints).toHaveLength(1);
    expect(early.hints[0]!.word).toBe('الكِتاب');
    expect(early.hints[0]!.at).toBeLessThanOrEqual(guard.releasedText.length);
    const whole = stripSpeechMarkup('[[speech:ar-EG | bright]]\nقرأت الكتاب [[say:الكِتاب]] أمس. [[speech:softer]] ثم نمت.', { safetyGuided: false });
    if (whole.kind !== 'OK') throw new Error('malformed');
    expect(early.hints).toEqual(whole.hints);
    // The next piece: the later direction is decided before its sentence leaves, at its offset in the whole text.
    expect(guard.push('نمت. وبعدين')).toBe(' ثم نمت.');
    expect(guard.releasedSpeech.performance.directions).toEqual([{ at: 0, text: 'bright' }, { at: 'قرأت الكتاب أمس.'.length, text: 'softer' }]);
    // A GUIDED turn carries the Safety line before anything is released.
    expect(new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided: true }).releasedSpeech.performance)
      .toEqual({ language: null, directions: [], sensitive: true });
  });

  it('random chunkings of many replies keep the prefix invariant and equal the non-streaming text', () => {
    const replies = [
      reply,
      '[[speech:SERIOUS]]\nThis matters. Take a breath first, then decide. I will be here.',
      '[[speech:EMPATHY]]\nأنا آسف لما حدث… هل تريد أن تحكي لي أكثر؟\nخذ وقتك.',
      'بلا سطر نبرة. جملة ثانية! وثالثة؟',
    ];
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (const raw of replies) {
      for (let trial = 0; trial < 40; trial += 1) {
        const guard = new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided: false });
        const pieces: string[] = [];
        for (let i = 0; i < raw.length;) {
          const n = 1 + Math.floor(rnd() * 9);
          const piece = guard.push(raw.slice(i, i + n));
          if (piece) pieces.push(piece);
          i += n;
        }
        const outcome = guard.end();
        expect(outcome.kind).toBe('COMPLETE');
        if (outcome.kind === 'COMPLETE') expect(pieces.join('') + outcome.tail).toBe(nonStreaming(raw));
      }
    }
  });
});

// RECOVERY-01 Task 9: the reply intent channel runs IN FRONT of the speech parser: an intent marker is never released or
// spoken, the visible reply equals the non-streaming path's (intents, then speech), and the intents arrive with COMPLETE.
describe('IncrementalReleaseGuard — the reply intent channel (RECOVERY-01 Task 9)', () => {
  const withIntents = '[[speech:ar-EG | warm]]\nتمام، جهزتلك دعوة تراجعها قبل ما تبعتها. قولّي لو عايز تغيّر الاسم.\n'
    + '[[act:SHARED_WORLD_INVITE | name: بيتنا | purpose: ترتيبات البيت]]\n[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: خليك مختصر على طول]]';

  it('never releases an intent marker or a part of one, at any chunking, and hands the intents over with COMPLETE', () => {
    for (const size of [1, 2, 3, 7, 16, 64]) {
      const { pieces, outcome } = stream(withIntents, size);
      expect(pieces.join('')).not.toMatch(/\[\[|act:|pref:/u);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind !== 'COMPLETE') continue;
      expect(pieces.join('') + outcome.tail).toBe(outcome.text);
      expect(outcome.text).toBe('تمام، جهزتلك دعوة تراجعها قبل ما تبعتها. قولّي لو عايز تغيّر الاسم.');
      expect(outcome.intents).toEqual({
        action: { kind: 'SHARED_WORLD_INVITE', fields: { name: 'بيتنا', purpose: 'ترتيبات البيت' } },
        // v1.1 (D-T9-3): a preference marker carries the person's own words, which the 0233 writer grounds.
        preferences: [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', said: 'خليك مختصر على طول' }],
      });
    }
  });

  it('a reply without intent markers is decided exactly as before, with no intents', () => {
    const plain = 'أهلًا بك! سعيد أنك كتبت لي اليوم. كيف كان يومك؟';
    const { pieces, outcome } = stream(plain, 3);
    expect(outcome).toEqual(expect.objectContaining({ kind: 'COMPLETE', text: nonStreaming(plain), intents: { action: null, preferences: [] } }));
    if (outcome.kind === 'COMPLETE') expect(pieces.join('') + outcome.tail).toBe(plain);
  });

  it('an intent marker inside a word fails closed (nothing substituted)', () => {
    const { outcome } = stream('جملة أولى كاملة هنا. ثم كلمة[[act:OPEN_MY_WORLD]]ملتصقة.', 4);
    expect(outcome.kind === 'WITHHELD_TAIL' || outcome.kind === 'WITHHELD').toBe(true);
    if (outcome.kind !== 'COMPLETE') expect(outcome.reason).toBe('MARKUP_MALFORMED');
  });

  it('a stream cut inside the final marker drops it and keeps the reply', () => {
    const { outcome } = stream('تمام، ده المطلوب.\n[[act:REPLAY | part: rec', 5);
    // v1.2 (FIX-5): the lost action is counted, so the app can say nothing was prepared.
    expect(outcome).toEqual(expect.objectContaining({ kind: 'COMPLETE', text: 'تمام، ده المطلوب.', intents: { action: null, preferences: [], rejectedActions: 1 } }));
  });
});

describe('R3 WP4-A: a question about what is kept of the person is open', () => {
  const stream = (text: string, memoryQuestionOpen: boolean, size = 3) => {
    const guard = new IncrementalReleaseGuard({ serverGuidance: GUIDANCE, safetyGuided: false, memoryQuestionOpen });
    let early = '';
    for (let i = 0; i < text.length; i += size) early += guard.push(text.slice(i, i + size));
    return { early, end: guard.end() };
  };
  const line = '[[mem:OPEN | question: a1b2c3d4 | meant: OTHER]]\n';
  const words = 'مبروك لأختك يا جميل. ربنا يخليهم لبعض دايمًا. كلمها حالًا.';

  it('words before the line, or no line, are never heard early, at any chunk size; the line itself never at all', () => {
    for (const size of [1, 3, 7, 500]) {
      for (const text of [`تمام، نسيتها خلاص. كله تمام.\n[[mem:ANSWER | question: a1b2c3d4 | confirm: 1 | said: أيوه]]\n${words}`, `خلاص نسيتها. ${words}`,
        `[[mem:ANSWER | question: a1b2c3d4 | confirm: 1 | said: أيوه]]\n${words}`, `[[mem:OPEN | question: a1b2c3d4 | meant: MAYBE]]\n${words}`]) {
        const { early, end } = stream(text, true, size);
        expect(early).toBe('');
        expect(JSON.stringify(end.kind === 'COMPLETE' ? [end.text, end.tail] : '')).not.toMatch(/\[\[|mem:|a1b2c3d4/u);
      }
    }
  });

  it('after the line that leaves it open the words stream as ever; with no question open nothing waits', () => {
    const open = stream(line + words, true);
    expect(open.early).toContain('مبروك لأختك يا جميل.');
    expect(open.end).toMatchObject({ kind: 'COMPLETE', intents: { leftOpen: 'OTHER' } });
    expect(stream(line.replace(']]', ' | said: Yes!!]]') + words, true).end).toMatchObject({ kind: 'COMPLETE', intents: { leftOpen: 'OTHER' } });
    expect(stream(words, false).early).toContain('مبروك لأختك يا جميل.');
  });

  it('a line that was cut never reaches the person and settles nothing', () => {
    const { early, end } = stream('[[mem:ANSWER | question: a1b2c3d4 | conf', true);
    expect(early).toBe('');
    if (end.kind === 'COMPLETE') { expect(end.text.trim()).toBe(''); expect(end.intents.answer).toBeUndefined(); }
  });
});
