// S8A-03 Open Understanding — the unified semantic check of capture schema v3 (CP2 amendment §10).
import { appearsIn, verifySemanticCapture, type SemanticContext } from './personal-understanding-semantic.verifier';
import type { PersonalUnderstandingCaptureOutputV3, UnderstandingFactProposalV3, UnderstandingKnownItem } from './personal-understanding.types';

const NOW = new Date('2026-10-24T10:00:00Z');
// A fact whose statement is not given says its span's words (the simplest faithful statement).
const fact = (over: Partial<UnderstandingFactProposalV3>): UnderstandingFactProposalV3 => ({
  statement: over.span ?? '', from: [], span: '', owner: 'SELF', ownerBasis: 'IN_SPAN', evidence: null, personName: null, personRelation: null, polarity: 'AFFIRMED',
  modality: 'STATED', temporal: 'CURRENT', type: 'PERSONAL_FACT', slot: null, importance: 'USEFUL', days: null, keys: [], ...over,
});
const known = (handle: string, content: string, over: Partial<UnderstandingKnownItem> = {}): UnderstandingKnownItem => ({
  handle, memoryId: `00000000-0000-4000-8000-0000000000${handle.slice(1).padStart(2, '0')}`, type: 'PERSONAL_FACT', content, subject: 'SELF',
  personName: null, personRelation: null, temporal: 'CURRENT', ended: false, terms: [], ...over,
});
const output = (over: Partial<PersonalUnderstandingCaptureOutputV3>): PersonalUnderstandingCaptureOutputV3 => ({
  facts: [], memories: [], context: [], commands: [], ...over,
});
const ctx = (message: string, over: Partial<SemanticContext> = {}): SemanticContext => ({ message, recentTurns: [], known: [], current: [], now: NOW, ...over });

describe('Open Understanding semantic verifier (capture v3)', () => {
  it('keeps a SELF fact whatever its wording, with no pronoun or verb list', () => {
    const r = verifySemanticCapture(output({ facts: [fact({ span: 'عندنا شقة في سموحة', slot: 'RESIDENCE', importance: 'CORE' })] }), ctx('عندنا شقة في سموحة من زمان'));
    expect(r.items.map((i) => [i.content, i.subject, i.slot])).toEqual([['عندنا شقة في سموحة.', 'SELF', 'RESIDENCE']]);
  });

  it('keeps someone else\'s fact under a person label grounded in a known Memory, with no kin word in the span', () => {
    const k1 = known('k1', 'مراتي اسمها سلمى.', { subject: 'OTHER', type: 'RELATIONSHIP_CONTEXT', personName: 'سلمى', personRelation: 'مراتي' });
    const r = verifySemanticCapture(output({ facts: [fact({ span: 'سلمى بقت مدرسة إنجليزي', owner: 'OTHER', ownerBasis: 'KNOWN_MEMORY', evidence: 'k1', personName: 'سلمى', personRelation: 'مراتي' })] }),
      ctx('وسلمى بقت مدرسة إنجليزي في مدرسة لغات', { known: [k1] }));
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ subject: 'OTHER', personName: 'سلمى', personRelation: 'مراتي', slot: null });
  });

  it('never stores an uncertain, inferred or ungrounded owner', () => {
    const r = verifySemanticCapture(output({ facts: [
      fact({ span: 'بيشتغل طيار', owner: 'UNCLEAR' }),
      fact({ span: 'بيحب الكورة', owner: 'OTHER', ownerBasis: 'INFERRED', personRelation: 'أخويا' }),
      fact({ span: 'بيشتغل في دبي', owner: 'OTHER', ownerBasis: 'IN_MESSAGE', personName: 'حسام' }),
    ] }), ctx('بيشتغل طيار، وبيحب الكورة، وبيشتغل في دبي'));
    expect(r.items).toEqual([]);
    expect(r.audit.map((a) => a.verdict)).toEqual(['UNCERTAIN_OWNER', 'OWNER_INFERRED', 'PERSON_NOT_GROUNDED']);
  });

  // Cognitive Freedom directive §7C: mentioning another person is not an ownership conflict. Whose knowledge it is, is the
  // model's reading; a person label belongs to someone else's fact only, so a label on the user's own fact is not stored.
  it('keeps the user\'s own knowledge when it names a known other person, without a person label', () => {
    const k1 = known('k1', 'أخويا حسام طيار.', { subject: 'OTHER', personName: 'حسام', personRelation: 'أخويا' });
    const r = verifySemanticCapture(output({ facts: [fact({ span: 'هسافر مع حسام الدوحة', personName: 'حسام' })] }), ctx('هسافر مع حسام الدوحة الشهر الجاي', { known: [k1] }));
    expect(r.audit[0].verdict).toBe('KEPT');
    expect(r.items[0]).toMatchObject({ content: 'هسافر مع حسام الدوحة.', subject: 'SELF', personName: null, personRelation: null });
  });

  it('does not keep questions, quotes, wishes or jokes, and a span must be verbatim', () => {
    const r = verifySemanticCapture(output({ facts: [
      fact({ span: 'محتاج راعي رسمي', modality: 'JOKE_OR_EXAGGERATION' }),
      fact({ span: 'بقيت شبه أبويا', modality: 'QUOTED' }),
      fact({ span: 'أنا ساكن في المعادي' }),
    ] }), ctx('ده أنا محتاج راعي رسمي 😂 وسلمى بتقول إني بقيت شبه أبويا'));
    expect(r.audit.map((a) => a.verdict)).toEqual(['NOT_A_STATEMENT', 'NOT_A_STATEMENT', 'NOT_VERBATIM']);
  });

  it('reads a pause as a pause: no message-wide negation, and PAUSED never ends an item', () => {
    const k3 = known('k3', 'فتحت صفحة طباعة صور.', { type: 'GOAL' });
    const r = verifySemanticCapture(output({ context: [{ handle: 'k3', status: 'PAUSED', span: 'وقفتها مؤقتًا' }] }),
      ctx('الصفحة وقفتها مؤقتًا، مش هقفلها خالص', { known: [k3] }));
    expect(r.ended).toEqual([]);
    expect(r.audit[0].verdict).toBe('NO_CHANGE:PAUSED');
  });

  // Cognitive Freedom directive §7B: no text containment decides anything. What the model gives is kept as given; a fuller
  // statement never loses to its fragments (the model is asked not to give both), and importance alone fills the bound.
  it('never drops a fuller statement for the fragments it contains, and keeps the most important within the bound of six', () => {
    const message = 'ساكن في سموحة وبحب التصوير، شغال محاسب، عندي عربية، بحب القهوة، بلعب بادل، بقرا روايات، بسمع مزيكا';
    const facts = [
      fact({ span: 'ساكن في سموحة وبحب التصوير', importance: 'CORE' }),
      fact({ span: 'ساكن في سموحة', importance: 'CORE' }), fact({ span: 'بحب التصوير', importance: 'CORE' }),
      fact({ span: 'شغال محاسب', importance: 'CORE' }), fact({ span: 'عندي عربية', importance: 'MINOR' }),
      fact({ span: 'بحب القهوة', importance: 'MINOR' }), fact({ span: 'بلعب بادل', importance: 'USEFUL' }),
      fact({ span: 'بقرا روايات', importance: 'USEFUL' }), fact({ span: 'بسمع مزيكا', importance: 'MINOR' }),
    ];
    const r = verifySemanticCapture(output({ facts }), ctx(message));
    expect(r.items.map((i) => i.content)).toEqual(['ساكن في سموحة وبحب التصوير.', 'ساكن في سموحة.', 'بحب التصوير.', 'شغال محاسب.', 'بلعب بادل.', 'بقرا روايات.']);
    expect(r.audit.some((a) => a.verdict === 'OVERLAPPING')).toBe(false);
    expect(r.audit.filter((a) => a.verdict === 'OVER_BOUND')).toHaveLength(3);
  });

  it('forgets and corrects by handle only, grounded in the user\'s words; a correction keeps the owner and label', () => {
    const k1 = known('k1', 'عليا قسط عربية.');
    const k2 = known('k2', 'ليلى عندها 7 سنين.', { subject: 'OTHER', personName: 'ليلى', personRelation: 'بنتي' });
    const message = 'معلش صحح عندك: ليلى عندها 8 سنين مش 7، وانسى موضوع قسط العربية خالص';
    const r = verifySemanticCapture(output({ commands: [
      { kind: 'CORRECT', handle: 'k2', span: 'صحح عندك', replacement: fact({ span: 'ليلى عندها 8 سنين', owner: 'OTHER', ownerBasis: 'IN_SPAN', personName: 'ليلى' }) },
      { kind: 'FORGET', handle: 'k1', span: 'انسى موضوع قسط العربية خالص', replacement: null },
      { kind: 'FORGET', handle: 'k9', span: 'انسى', replacement: null },
    ] }), ctx(message, { known: [k1, k2] }));
    expect(r.forget).toEqual([k1.memoryId]);
    expect(r.corrections).toEqual([expect.objectContaining({ targetMemoryId: k2.memoryId, content: 'ليلى عندها 8 سنين.' })]);
    expect(r.audit.map((a) => a.verdict)).toEqual(['CORRECT', 'FORGET', 'UNKNOWN_HANDLE']);
  });

  // CTKL-01 Task 6 D-2 (candidate, migration 0228): a correction that names the person carries that verified label to the
  // database (capture v6), by the SAME grounding rule as a new item; one that names nobody carries none (the database keeps
  // the old label, minus a name the correction replaced).
  it('carries the verified person label of a corrected name; an ungrounded name refuses the correction; no name, no label', () => {
    const k1 = known('k1', 'ابنتي اسمها ليلى.', { subject: 'OTHER', type: 'RELATIONSHIP_CONTEXT', personName: 'ليلى', personRelation: 'ابنتي' });
    const message = 'أودّ التصحيح: اسم ابنتي في الحقيقة لينا، فقد أخطأتُ في كتابته.';
    const named = verifySemanticCapture(output({ commands: [{ kind: 'CORRECT', handle: 'k1', span: 'أودّ التصحيح: اسم ابنتي في الحقيقة لينا',
      replacement: fact({ span: 'اسم ابنتي في الحقيقة لينا', owner: 'OTHER', ownerBasis: 'IN_SPAN', personName: 'لينا', personRelation: 'ابنتي', type: 'RELATIONSHIP_CONTEXT' }) }] }),
    ctx(message, { known: [k1] }));
    expect(named.corrections).toEqual([expect.objectContaining({ targetMemoryId: k1.memoryId, content: 'اسم ابنتي في الحقيقة لينا.', personName: 'لينا', personRelation: 'ابنتي' })]);
    const ungrounded = verifySemanticCapture(output({ commands: [{ kind: 'CORRECT', handle: 'k1', span: 'أودّ التصحيح: اسم ابنتي في الحقيقة لينا',
      replacement: fact({ span: 'اسم ابنتي في الحقيقة لينا', owner: 'OTHER', ownerBasis: 'IN_SPAN', personName: 'ريم', personRelation: 'ابنتي', type: 'RELATIONSHIP_CONTEXT' }) }] }),
    ctx(message, { known: [k1] }));
    expect(ungrounded.corrections).toEqual([]);
    expect(ungrounded.audit.map((a) => a.verdict)).toEqual(['REPLACEMENT_REJECTED:PERSON_NOT_GROUNDED']);
    const unnamed = verifySemanticCapture(output({ commands: [{ kind: 'CORRECT', handle: 'k1', span: 'أودّ التصحيح: اسم ابنتي في الحقيقة لينا',
      replacement: fact({ span: 'اسم ابنتي في الحقيقة لينا', owner: 'OTHER', ownerBasis: 'IN_SPAN', type: 'RELATIONSHIP_CONTEXT' }) }] }),
    ctx(message, { known: [k1] }));
    expect(unnamed.corrections).toEqual([expect.objectContaining({ content: 'اسم ابنتي في الحقيقة لينا.', personName: null, personRelation: null })]);
    const self = verifySemanticCapture(output({ commands: [{ kind: 'CORRECT', handle: 'k2', span: 'صحح', replacement: fact({ span: 'أنا ساكن في طنطا' }) }] }),
      ctx('صحح: أنا ساكن في طنطا', { known: [known('k2', 'أنا ساكن في المنصورة.')] }));
    expect(self.corrections).toEqual([expect.objectContaining({ personName: null, personRelation: null })]);
  });

  it('ends a known item only on ENDED; a planned ending changes nothing, and each handle acts once', () => {
    const k1 = known('k1', 'شغال في مرسى.');
    const k2 = known('k2', 'بدرس ألماني.', { type: 'GOAL' });
    const k3 = known('k3', 'ساكن في المعادي.');
    const r = verifySemanticCapture(output({ context: [
      { handle: 'k1', status: 'ENDED', span: 'ودعت مرسى' },
      { handle: 'k2', status: 'ENDING_PLANNED', span: 'ناوي أبطل ألماني' },
      { handle: 'k3', status: 'REAFFIRMED', span: 'لسه في المعادي' },
    ] }), ctx('ودعت مرسى خلاص، وناوي أبطل ألماني الشهر الجاي، ولسه في المعادي', { known: [k1, k2, k3] }));
    expect(r.ended).toEqual([k1.memoryId]);
    expect(r.reaffirmed).toEqual([k3.memoryId]);
    expect(r.audit.map((a) => a.verdict)).toEqual(['ENDED', 'NO_CHANGE:ENDING_PLANNED', 'REAFFIRMED']);
  });

  it('grounds a person from the user\'s own recent turns, never from ANDEEL\'s words', () => {
    const p = fact({ span: 'بقت مدرسة إنجليزي', owner: 'OTHER', ownerBasis: 'CONVERSATION', personName: 'سلمى' });
    const fromUser = verifySemanticCapture(output({ facts: [p] }), ctx('بقت مدرسة إنجليزي', { recentTurns: [{ role: 'USER', content: 'مراتي سلمى بتدور على شغل' }] }));
    expect(fromUser.items).toHaveLength(1);
    const fromAndeel = verifySemanticCapture(output({ facts: [p] }), ctx('بقت مدرسة إنجليزي', { recentTurns: [{ role: 'QANDEEL', content: 'سلمى عاملة إيه؟' }] }));
    expect(fromAndeel.audit[0].verdict).toBe('PERSON_NOT_GROUNDED');
  });

  it('matches a person label as whole words with a one-letter proclitic only', () => {
    expect(appearsIn('وسلمى قالت', 'سلمى')).toBe(true);
    expect(appearsIn('لآدم كتاب', 'آدم')).toBe(true);
    expect(appearsIn('سلماوي', 'سلمى')).toBe(false);
  });
});

// Cognitive Freedom & Stage 4 Knowledge Formation Correction (binding PO directive, 2026-12-22). The knowledge is the
// model's statement; the evidence is what the person communicated. These cases prove what the ARCHITECTURE permits and
// what engineering still protects. They do not prove the model writes good statements: that is measured, not asserted.
describe('knowledge and evidence are two things (Cognitive Freedom directive)', () => {
  const turn = (role: 'USER' | 'QANDEEL', content: string, n: number) => ({ role, content, turnId: `00000000-0000-4000-9000-00000000000${n}` });

  it('a faithful paraphrase is the Memory; the span stays evidence and is never the content', () => {
    const message = 'بقالي تلات سنين شغالة HR في شركة سوفت وير في المعادي';
    const r = verifySemanticCapture(output({ facts: [fact({ statement: 'أنا شغالة HR في شركة سوفت وير في المعادي من تلات سنين', span: 'شغالة HR في شركة سوفت وير في المعادي', slot: 'OCCUPATION' })] }), ctx(message));
    expect(r.audit[0].verdict).toBe('KEPT');
    expect(r.items[0].content).toBe('أنا شغالة HR في شركة سوفت وير في المعادي من تلات سنين.');
  });

  it('a compound fact keeps its relation: the diploma, when it was finished, and what it led to stay one piece of knowledge', () => {
    const message = 'أنا خلصت دبلومة إدارة الأعمال من سنتين، وده ساعدني إني أبدأ مشروع مع أخويا.';
    const statement = 'أنا خلصت دبلومة إدارة الأعمال من سنتين، وده ساعدني إني أبدأ مشروع مع أخويا';
    const r = verifySemanticCapture(output({ facts: [fact({ statement, span: message, temporal: 'CURRENT' })] }), ctx(message));
    expect(r.items).toEqual([expect.objectContaining({ content: `${statement}.`, temporal: 'CURRENT', subject: 'SELF' })]);
  });

  it('the fragments that exposed the defect: the full production-supervisor fact is kept whole when the model gives it whole', () => {
    const message = 'بدأت من أسبوع بقيت مشرف إنتاج في مصنع الأدوية في العبور رسمي';
    const r = verifySemanticCapture(output({ facts: [
      fact({ span: 'بقيت مشرف إنتاج في مصنع الأدوية في العبور' }), fact({ span: 'بقيت مشرف إنتاج' }), fact({ span: 'في مصنع الأدوية في العبور' })] }), ctx(message));
    expect(r.items.map((i) => i.content)).toContain('بقيت مشرف إنتاج في مصنع الأدوية في العبور.');
    expect(r.audit.every((a) => a.verdict === 'KEPT')).toBe(true);
  });

  it('the Salma / Dina sentence that was refused is the user\'s own knowledge, kept whole, beside Salma\'s own fact', () => {
    const message = 'زميلتي سلمى في الشغل بتدوّر على سكن، فاتفقنا تيجي تسكن معايا مكان دينا بعد الفرح ونقسم الإيجار، وهفضل في المقطم';
    const dina = known('k1', 'أختي دينا.', { subject: 'OTHER', type: 'RELATIONSHIP_CONTEXT', personName: 'دينا', personRelation: 'أختي' });
    const mine = 'اتفقت مع زميلتي سلمى تيجي تسكن معايا مكان دينا بعد الفرح ونقسم الإيجار، وهفضل في المقطم';
    const r = verifySemanticCapture(output({ facts: [
      fact({ span: 'زميلتي سلمى في الشغل بتدوّر على سكن', owner: 'OTHER', personName: 'سلمى', personRelation: 'زميلتي' }),
      fact({ statement: mine, span: 'فاتفقنا تيجي تسكن معايا مكان دينا بعد الفرح ونقسم الإيجار، وهفضل في المقطم', from: ['k1'] })] }), ctx(message, { known: [dina] }));
    expect(r.audit.map((a) => a.verdict)).toEqual(['KEPT', 'KEPT']);
    expect(r.items.find((i) => i.subject === 'SELF')).toMatchObject({ content: `${mine}.`, sources: { turnIds: [], memoryIds: [dina.memoryId] } });
    expect(r.items.find((i) => i.subject === 'OTHER')).toMatchObject({ personName: 'سلمى', personRelation: 'زميلتي' });
  });

  it('knowledge across turns cites the earlier turn it rests on, by id; ANDEEL\'s own turn may be cited as context', () => {
    const recentTurns = [turn('USER', 'فرح دينا أختي قرب', 1), turn('QANDEEL', 'مبروك! امتى بالظبط؟', 2)];
    const r = verifySemanticCapture(output({ facts: [fact({ statement: 'فرح دينا أختي بعد أربع شهور، في أكتوبر', span: 'بعد أربع شهور، في أكتوبر', from: ['t1', 't2'],
      owner: 'OTHER', ownerBasis: 'CONVERSATION', personName: 'دينا', personRelation: 'أختي' })] }), ctx('بعد أربع شهور، في أكتوبر', { recentTurns }));
    expect(r.items[0]).toMatchObject({ content: 'فرح دينا أختي بعد أربع شهور، في أكتوبر.', sources: { turnIds: [recentTurns[0].turnId, recentTurns[1].turnId], memoryIds: [] } });
  });

  it('evidence must exist: a source this request never held refuses the fact, and nothing degraded is kept in its place', () => {
    const r = verifySemanticCapture(output({ facts: [
      fact({ statement: 'فرح دينا في أكتوبر', span: 'في أكتوبر', from: ['t3'] }),
      fact({ statement: 'فرح دينا في أكتوبر', span: 'في نوفمبر' })] }), ctx('الفرح في أكتوبر', { recentTurns: [turn('USER', 'فرح دينا قرب', 1)] }));
    expect(r.audit.map((a) => a.verdict)).toEqual(['EVIDENCE_UNKNOWN', 'NOT_VERBATIM']);
    expect(r.items).toEqual([]);
  });

  it('negation, doubt and a condition are kept as the model states them: no rule here rewrites or drops them', () => {
    const message = 'أنا مش بشرب قهوة خالص، ومش متأكد إني هكمل في الشغل ده، ولو ما اترقيتش السنة دي هسيب';
    const r = verifySemanticCapture(output({ facts: [
      fact({ span: 'أنا مش بشرب قهوة خالص', polarity: 'NEGATED' }),
      fact({ statement: 'أنا مش متأكد إني هكمل في شغلي الحالي', span: 'مش متأكد إني هكمل في الشغل ده' }),
      fact({ statement: 'لو ما اترقيتش السنة دي هسيب الشغل', span: 'لو ما اترقيتش السنة دي هسيب', temporal: 'PLANNED', type: 'DECISION_COMMITMENT' })] }), ctx(message));
    expect(r.items.map((i) => i.content)).toEqual(['أنا مش بشرب قهوة خالص.', 'أنا مش متأكد إني هكمل في شغلي الحالي.', 'لو ما اترقيتش السنة دي هسيب الشغل.']);
  });

  it('a question, a supposition, a quote, a wish, a guessed owner and a secret are still never stored', () => {
    const message = 'لو كنت غني كنت سافرت، وأخويا بيقول إني كسول، ونفسي أتعلم بيانو، الباسورد بتاعي password: hunter22x';
    const r = verifySemanticCapture(output({ facts: [
      fact({ span: 'لو كنت غني كنت سافرت', modality: 'HYPOTHETICAL' }), fact({ span: 'أخويا بيقول إني كسول', modality: 'QUOTED' }),
      fact({ span: 'نفسي أتعلم بيانو', modality: 'WISH' }), fact({ span: 'أخويا بيقول إني كسول', owner: 'UNCLEAR' }),
      fact({ statement: 'الباسورد بتاعي password: hunter22x', span: 'الباسورد بتاعي' })] }), ctx(message));
    expect(r.items).toEqual([]);
    expect(r.audit.map((a) => a.verdict)).toEqual(['NOT_A_STATEMENT', 'NOT_A_STATEMENT', 'NOT_A_STATEMENT', 'UNCERTAIN_OWNER', 'SENSITIVE_DATA']);
  });

  it('a natural self-correction writes the right knowledge, built with the earlier turn, in place of the mistake', () => {
    const wedding = known('k1', 'فرح دينا بعد شهرين.', { subject: 'OTHER', personName: 'دينا', personRelation: 'أختي' });
    const r = verifySemanticCapture(output({ commands: [{ kind: 'CORRECT', handle: 'k1', span: 'قصدي بعد أربع شهور، في أكتوبر',
      replacement: fact({ statement: 'فرح دينا بعد أربع شهور، في أكتوبر', span: 'بعد أربع شهور، في أكتوبر', from: ['t1'], owner: 'OTHER' }) }] }),
    ctx('لا أنا اللي لخبطت، قصدي بعد أربع شهور، في أكتوبر', { known: [wedding], recentTurns: [turn('USER', 'فرح دينا بعد شهرين', 1)] }));
    expect(r.corrections).toEqual([expect.objectContaining({ targetMemoryId: wedding.memoryId, content: 'فرح دينا بعد أربع شهور، في أكتوبر.' })]);
    expect(r.ended).toEqual([]);
  });

  it('one correction of several redundant records writes the replacement once; the other record leaves the present', () => {
    const a = known('k1', 'فرح دينا بعد شهرين.', { subject: 'OTHER', personName: 'دينا', personRelation: 'أختي' });
    const b = known('k2', 'الفرح بعد شهرين.', { subject: 'OTHER', personName: 'دينا', personRelation: 'أختي' });
    const replacement = fact({ statement: 'فرح دينا بعد أربع شهور، في أكتوبر', span: 'بعد أربع شهور، في أكتوبر', owner: 'OTHER' });
    const r = verifySemanticCapture(output({ commands: [
      { kind: 'CORRECT', handle: 'k1', span: 'قصدي', replacement }, { kind: 'CORRECT', handle: 'k2', span: 'قصدي', replacement }],
    facts: [fact({ statement: 'فرح دينا بعد أربع شهور، في أكتوبر', span: 'بعد أربع شهور، في أكتوبر', owner: 'OTHER', personName: 'دينا', ownerBasis: 'KNOWN_MEMORY', evidence: 'k1' })] }),
    ctx('قصدي بعد أربع شهور، في أكتوبر', { known: [a, b] }));
    expect(r.corrections.map((c) => c.targetMemoryId)).toEqual([a.memoryId]);
    expect(r.ended).toEqual([b.memoryId]);
    expect(r.items).toEqual([]);
    expect(r.audit.map((x) => x.verdict)).toEqual(['CORRECT', 'CORRECT_SAME_REPLACEMENT', 'DUPLICATE']);
  });

  it('FORGET still needs the user\'s own words asking for it, by handle', () => {
    const k1 = known('k1', 'عليا قسط عربية.');
    const r = verifySemanticCapture(output({ commands: [{ kind: 'FORGET', handle: 'k1', span: 'امسح موضوع القسط', replacement: null }] }), ctx('خلصت قسط العربية الحمد لله', { known: [k1] }));
    expect(r.forget).toEqual([]);
    expect(r.audit[0].verdict).toBe('NOT_VERBATIM');
  });
});
