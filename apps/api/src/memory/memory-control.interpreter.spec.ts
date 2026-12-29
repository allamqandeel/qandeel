import {
  interpretMemoryControl, memoryControlLanguage, screenMemorySubject,
} from './memory-control.interpreter';

describe('W3-MEGA-M conversational Memory command interpretation', () => {
  it.each([
    'إنت فاكر عني إيه؟',
    'إيه اللي فاكره عني؟',
    'قنديل، انت فاكر عني ايه',
    'فاكر إيه عني؟',
    'What do you remember about me?',
    "what's in your memory about me",
    'Can you tell me what you remember about me?',
  ])('asks what ANDEEL remembers: %s', (content) => {
    expect(interpretMemoryControl(content)).toEqual({ kind: 'INSPECT' });
  });

  it.each([
    ['افتكر إن أحمد عنده امتحان الخميس.', 'أحمد عنده امتحان الخميس'],
    ['افتكر إني بحب القهوة', 'إني بحب القهوة'],
    ['خليك فاكر إن مراتي اسمها سارة', 'مراتي اسمها سارة'],
    ['Remember that my sister Mona lives in Alexandria.', 'my sister Mona lives in Alexandria'],
    ['please remember I prefer short answers', 'I prefer short answers'],
  ])('explicit remember: %s', (content, statement) => {
    expect(interpretMemoryControl(content)).toEqual({ kind: 'REMEMBER', statement });
  });

  // QAN-BL-INTEL-52: these were read as corrections. People speak of themselves this way; no wording corrects what is stored.
  it.each([
    'أنا مش ساكن في أكتوبر دلوقتي، أنا ساكن في طنطا.', "I don't live in October anymore, I live in Tanta.", "I'm not a student anymore, I'm an engineer",
    'أنا مش بحب الشغل ده، بس لازم أروح', 'غيرت رأيي، أنا مش ساكن في أكتوبر، أنا ساكن في طنطا', 'أنا مبقتش بحب القهوة، بقيت بحب الشاي',
    'غيرت رأيي، بقيت ساكن في طنطا', 'بقيت بحب الشاي', 'أنا مبقتش بحب القهوة', 'انا ما بقتش ساكن في أكتوبر', 'أنا بطلت أشرب قهوة', 'بطلت التدخين',
  ])('what a person says of themselves is no command: %s', (content) => {
    expect(interpretMemoryControl(content)).toBeNull();
  });

  it('forget: anchored to Memory is EXPLICIT; unanchored words are SOFT and only count on a full match', () => {
    expect(interpretMemoryControl('Forget about work, let us talk about movies')).toEqual({ kind: 'FORGET', target: 'work, let us talk about movies', strength: 'SOFT' });
    expect(interpretMemoryControl('انسى إني بحب المكان ده.')).toEqual({ kind: 'FORGET', target: 'إني بحب المكان ده', strength: 'EXPLICIT' });
    expect(interpretMemoryControl('انسى إني بحب كافيه النيل.')).toEqual({ kind: 'FORGET', target: 'إني بحب كافيه النيل', strength: 'EXPLICIT' });
    expect(interpretMemoryControl('متفتكرش إني بشتغل في البنك تاني')).toEqual({ kind: 'FORGET', target: 'إني بشتغل في البنك', strength: 'EXPLICIT' });
    expect(interpretMemoryControl('امسح موضوع الشغل.')).toEqual({ kind: 'FORGET', target: 'موضوع الشغل', strength: 'SOFT' });
    expect(interpretMemoryControl('امسح من ذاكرتك موضوع الشغل')).toEqual({ kind: 'FORGET', target: 'موضوع الشغل', strength: 'EXPLICIT' });
    expect(interpretMemoryControl('Forget that I like tea')).toEqual({ kind: 'FORGET', target: 'that I like tea', strength: 'EXPLICIT' });
    expect(interpretMemoryControl('Delete the memory about my old job')).toEqual({ kind: 'FORGET', target: 'the memory about my old job', strength: 'EXPLICIT' });
  });

  it('do-not-rely is DISABLE, never FORGET — including «متنساش …، بس متعتمدش …»', () => {
    expect(interpretMemoryControl('متنساش المعلومة، بس متعتمدش عليها معايا.'))
      .toEqual({ kind: 'DISABLE', target: 'معايا', alternateTarget: 'المعلومة' });
    expect(interpretMemoryControl('متعتمدش على إني بحب الشاي')).toEqual({ kind: 'DISABLE', target: 'بحب الشاي' });
    expect(interpretMemoryControl("Keep it, but don't rely on the fact that I like tea"))
      .toEqual({ kind: 'DISABLE', target: 'I like tea', alternateTarget: 'it' });
    expect(interpretMemoryControl("Don't rely on my old address anymore")).toEqual({ kind: 'DISABLE', target: 'my old address anymore' });
  });

  it.each([
    // "never mind", reminders, questions, reported speech, the user themself, and ordinary talk.
    'انسى', 'انساها', 'forget it', 'Forget about it', 'forget that',
    'افتكر تجيب العيش', 'متنساش تكلمني بكرة', 'remember to call mom', 'افتكر إن ده صح؟',
    'Remember what I told you about training every morning?',
    // Security / correctness review of W3-MEGA-M: watch-out, conversation references, habits, other people.
    'خلي بالك إن الطريق زحمة النهارده', 'Remember that movie I told you about', 'remember I told you about my sister',
    'I want to sleep better and stop relying on coffee', 'هو قالي، متعتمدش على حد', 'متبنيش آمال كبيرة على الشغل ده',
    'انسى الموضوع ده', 'Forget it, never mind', 'forget it, let us move on',
    "Don't rely on me", 'متعتمدش عليا', "My boss said don't rely on me", 'مديري قالي متعتمدش عليا',
    'أنا بحب القهوة', 'How are you?', 'I decided to train every morning even though I keep skipping my sessions',
    'أنا مش متأكد، بس أظن إن ده صح؟',
  ])('is ordinary conversation: %s', (content) => {
    expect(interpretMemoryControl(content)).toBeNull();
  });

  it('chooses the reply language from the words, falling back to the earlier turn for digits', () => {
    expect(memoryControlLanguage('امسح موضوع الشغل')).toBe('ar');
    expect(memoryControlLanguage('Forget that I like tea')).toBe('en');
    expect(memoryControlLanguage('2', 'Forget my job')).toBe('en');
    expect(memoryControlLanguage('2', 'امسح موضوع الشغل')).toBe('ar');
  });
});

// MEM-AR-01C (PD-1, S-3): whom an explicit statement is about. Step 1 (the closed first-person grammar → SELF, e.g.
// «منى أختي», «أنا بحب الطريقة اللي أخويا…») is the service's; this table covers the pure screen behind it.
describe('MEM-AR-01C subject screen (S-3)', () => {
  it.each([
    ['أختي بتحب الكشري', 'OTHER'],
    ['أمي عايزاني أتجوز قريب', 'OTHER'],
    ['هي مش بتحب السفر', 'OTHER'],
    ['my sister hates kids', 'OTHER'],
    ['She works at the bank', 'OTHER'],
    ['أنا بتخانق مع أختي', 'SELF'],
    ['عندي أخت', 'SELF'],
    ['بحب الطريقة اللي أخويا بيتعامل بيها', 'SELF'],
    ['أنا عارف إني محتاج أنام بدري', 'SELF'],
    ["I'm training for a marathon", 'SELF'],
    ['ساكنة في طنطا', 'AMBIGUOUS'],
    ['أحمد بيحب الكورة', 'AMBIGUOUS'],
    ['أنا عارف إن أختي بتحب الكشري', 'AMBIGUOUS'],
    ['I know my sister likes kids', 'AMBIGUOUS'],
    ['I think that he is right', 'AMBIGUOUS'],
    ['Sam loves football', 'AMBIGUOUS'],
  ] as const)('%s → %s', (statement, subject) => {
    expect(screenMemorySubject(statement)).toBe(subject);
  });
});
