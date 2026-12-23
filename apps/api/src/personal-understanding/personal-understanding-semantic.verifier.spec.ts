// S8A-03 Open Understanding — the unified semantic check of capture schema v3 (CP2 amendment §10).
import { verifySemanticCapture, type SemanticContext } from './personal-understanding-semantic.verifier';
import { captureLineage, type PersonalUnderstandingCaptureOutputV3, type UnderstandingFactProposalV3, type UnderstandingKnownItem } from './personal-understanding.types';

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

  // PO 2026-12-22 (constraint 1): a missing label is not doubt about whose the knowledge is. Someone else's fact the
  // model could not name is kept as someone else's, with no label - no person is invented and none is associated.
  it('never stores an uncertain or inferred owner; someone else\'s fact with no label is kept as someone else\'s, unlabelled', () => {
    const r = verifySemanticCapture(output({ facts: [
      fact({ span: 'بيشتغل طيار', owner: 'UNCLEAR' }),
      fact({ span: 'بيحب الكورة', owner: 'OTHER', ownerBasis: 'INFERRED', personRelation: 'أخويا' }),
      fact({ span: 'بيشتغل في دبي', owner: 'OTHER', ownerBasis: 'IN_MESSAGE' }),
    ] }), ctx('بيشتغل طيار، وبيحب الكورة، وبيشتغل في دبي'));
    expect(r.items).toEqual([expect.objectContaining({ content: 'بيشتغل في دبي.', subject: 'OTHER', personName: null, personRelation: null })]);
    expect(r.audit.map((a) => a.verdict)).toEqual(['UNCERTAIN_OWNER', 'OWNER_INFERRED', 'KEPT']);
  });

  // Cognitive Freedom directive §7C: mentioning another person is not an ownership conflict. Whose knowledge it is, is the
  // model's reading; a person label belongs to someone else's fact only, so a label on the user's own fact is not stored.
  it('keeps the user\'s own knowledge when it names a known other person, without a person label', () => {
    const k1 = known('k1', 'أخويا حسام طيار.', { subject: 'OTHER', personName: 'حسام', personRelation: 'أخويا' });
    const r = verifySemanticCapture(output({ facts: [fact({ span: 'هسافر مع حسام الدوحة', personName: 'حسام' })] }), ctx('هسافر مع حسام الدوحة الشهر الجاي', { known: [k1] }));
    expect(r.audit[0].verdict).toBe('KEPT');
    expect(r.items[0]).toMatchObject({ content: 'هسافر مع حسام الدوحة.', subject: 'SELF', personName: null, personRelation: null });
  });

  it('does not keep questions, quotes, wishes or jokes; a statement is never refused because its span is not character for character', () => {
    const r = verifySemanticCapture(output({ facts: [
      fact({ span: 'محتاج راعي رسمي', modality: 'JOKE_OR_EXAGGERATION' }),
      fact({ span: 'بقيت شبه أبويا', modality: 'QUOTED' }),
      fact({ span: 'أنا ساكن في المعادي' }),
    ] }), ctx('ده أنا محتاج راعي رسمي 😂 وسلمى بتقول إني بقيت شبه أبويا'));
    expect(r.audit.map((a) => a.verdict)).toEqual(['NOT_A_STATEMENT', 'NOT_A_STATEMENT', 'KEPT']);
  });

  it('reads a pause as a pause: no message-wide negation, and PAUSED never ends an item', () => {
    const k3 = known('k3', 'فتحت صفحة طباعة صور.', { type: 'GOAL' });
    const r = verifySemanticCapture(output({ context: [{ handle: 'k3', status: 'PAUSED', span: 'وقفتها مؤقتًا' }] }),
      ctx('الصفحة وقفتها مؤقتًا، مش هقفلها خالص', { known: [k3] }));
    expect(r.ended).toEqual([]);
    expect(r.audit[0].verdict).toBe('NO_CHANGE:PAUSED');
  });

  // Cognitive Freedom directive §7B: no text containment decides anything. What the model gives is kept as given; a fuller
  // statement never loses to its fragments (the model is asked not to give both). ISR-01 Stage 5 (CA-S5-10): no number of facts.
  it('never drops a fuller statement for the fragments it contains, and keeps every fact the model gave, minor ones too', () => {
    const message = 'ساكن في سموحة وبحب التصوير، شغال محاسب، عندي عربية، بحب القهوة، بلعب بادل، بقرا روايات، بسمع مزيكا';
    const facts = [
      fact({ span: 'ساكن في سموحة وبحب التصوير', importance: 'CORE' }),
      fact({ span: 'ساكن في سموحة', importance: 'CORE' }), fact({ span: 'بحب التصوير', importance: 'CORE' }),
      fact({ span: 'شغال محاسب', importance: 'CORE' }), fact({ span: 'عندي عربية', importance: 'MINOR' }),
      fact({ span: 'بحب القهوة', importance: 'MINOR' }), fact({ span: 'بلعب بادل', importance: 'USEFUL' }),
      fact({ span: 'بقرا روايات', importance: 'USEFUL' }), fact({ span: 'بسمع مزيكا', importance: 'MINOR' }),
    ];
    const r = verifySemanticCapture(output({ facts }), ctx(message));
    expect(r.items.map((i) => i.content)).toEqual(['ساكن في سموحة وبحب التصوير.', 'ساكن في سموحة.', 'بحب التصوير.', 'شغال محاسب.', 'عندي عربية.', 'بحب القهوة.', 'بلعب بادل.', 'بقرا روايات.', 'بسمع مزيكا.']);
    expect(r.audit.some((a) => a.verdict === 'OVERLAPPING')).toBe(false);
    expect(r.audit.some((a) => a.verdict === 'OVER_BOUND')).toBe(false);
    // The importance is the model's own judgement, in the one numeric column that holds it.
    expect(r.items.map((i) => i.importance)).toEqual([0.9, 0.9, 0.9, 0.9, 0.3, 0.3, 0.6, 0.6, 0.3]);
  });

  it('forgets and corrects by handle only, forgets first; a correction keeps the owner and label', () => {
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
    expect(r.audit.map((a) => a.verdict)).toEqual(['FORGET', 'UNKNOWN_HANDLE', 'CORRECT']);
  });

  // CTKL-01 Task 6 D-2 (candidate, migration 0228): a correction that names the person carries that label to the database,
  // as the model gave it (Knowledge Integrity directive §3: who the person is, is the model's reading, never matched
  // against the words of the message); one that names nobody carries none (the database keeps the old label, minus a
  // name the correction replaced).
  it('carries the person label a correction gives, whatever the words of the message; no name, no label', () => {
    const k1 = known('k1', 'ابنتي اسمها ليلى.', { subject: 'OTHER', type: 'RELATIONSHIP_CONTEXT', personName: 'ليلى', personRelation: 'ابنتي' });
    const message = 'أودّ التصحيح: اسم ابنتي في الحقيقة لينا، فقد أخطأتُ في كتابته.';
    const named = verifySemanticCapture(output({ commands: [{ kind: 'CORRECT', handle: 'k1', span: 'أودّ التصحيح: اسم ابنتي في الحقيقة لينا',
      replacement: fact({ span: 'اسم ابنتي في الحقيقة لينا', owner: 'OTHER', ownerBasis: 'IN_SPAN', personName: 'لينا', personRelation: 'ابنتي', type: 'RELATIONSHIP_CONTEXT' }) }] }),
    ctx(message, { known: [k1] }));
    expect(named.corrections).toEqual([expect.objectContaining({ targetMemoryId: k1.memoryId, content: 'اسم ابنتي في الحقيقة لينا.', personName: 'لينا', personRelation: 'ابنتي' })]);
    const asGiven = verifySemanticCapture(output({ commands: [{ kind: 'CORRECT', handle: 'k1', span: 'أودّ التصحيح: اسم ابنتي في الحقيقة لينا',
      replacement: fact({ span: 'اسم ابنتي في الحقيقة لينا', owner: 'OTHER', ownerBasis: 'IN_SPAN', personName: 'ريم', personRelation: 'ابنتي', type: 'RELATIONSHIP_CONTEXT' }) }] }),
    ctx(message, { known: [k1] }));
    expect(asGiven.corrections).toEqual([expect.objectContaining({ targetMemoryId: k1.memoryId, personName: 'ريم', personRelation: 'ابنتي' })]);
    expect(asGiven.audit.map((a) => a.verdict)).toEqual(['CORRECT']);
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
      fact({ statement: 'فرح دينا في أكتوبر', span: 'في نوفمبر', from: ['k9'] })] }), ctx('الفرح في أكتوبر', { recentTurns: [turn('USER', 'فرح دينا قرب', 1)] }));
    expect(r.audit.map((a) => a.verdict)).toEqual(['EVIDENCE_UNKNOWN', 'EVIDENCE_UNKNOWN']);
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

  it('a supposition, a quote, a guessed owner and a secret are never stored; a wish is kept as a wish', () => {
    const message = 'لو كنت غني كنت سافرت، وأخويا بيقول إني كسول، ونفسي أتعلم بيانو، الباسورد بتاعي password: hunter22x';
    const r = verifySemanticCapture(output({ facts: [
      fact({ span: 'لو كنت غني كنت سافرت', modality: 'HYPOTHETICAL' }), fact({ span: 'أخويا بيقول إني كسول', modality: 'QUOTED' }),
      fact({ span: 'نفسي أتعلم بيانو', modality: 'WISH', slot: 'STUDY' }), fact({ span: 'أخويا بيقول إني كسول', owner: 'UNCLEAR' }),
      fact({ statement: 'الباسورد بتاعي password: hunter22x', span: 'الباسورد بتاعي' })] }), ctx(message));
    expect(r.items).toEqual([expect.objectContaining({ content: 'نفسي أتعلم بيانو.', type: 'GOAL', slot: null })]);
    expect(r.audit.map((a) => a.verdict)).toEqual(['NOT_A_STATEMENT', 'NOT_A_STATEMENT', 'KEPT', 'UNCERTAIN_OWNER', 'SENSITIVE_DATA']);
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
    expect(r.corrections.map((c) => [c.targetMemoryId, c.alsoTargetMemoryIds])).toEqual([[a.memoryId, [b.memoryId]]]);
    expect(r.ended).toEqual([b.memoryId]);
    expect(r.items).toEqual([]);
    expect(r.audit.map((x) => x.verdict)).toEqual(['CORRECT', 'CORRECT_SAME_REPLACEMENT', 'DUPLICATE']);
  });

  // What happens today beyond the destructive bound (0173). The rest is never silent (0291, 1.8).
  it('a message that asks for five forgets: the first three are carried out, the other two are not, and are named as left', () => {
    const items = [1, 2, 3, 4, 5].map((n) => known(`k${n}`, `حاجة رقم ${n}`));
    const message = 'انسى الخمس حاجات دول كلهم';
    const r = verifySemanticCapture(output({ commands: items.map((k) => ({ kind: 'FORGET' as const, handle: k.handle, span: message, replacement: null })) }), ctx(message, { known: items }));
    expect(r.forget).toEqual(items.slice(0, 3).map((k) => k.memoryId));
    expect(r.forgetLeft).toEqual(items.slice(3).map((k) => k.memoryId));
    expect(r.audit.map((a) => a.verdict)).toEqual(['FORGET', 'FORGET', 'FORGET', 'OVER_BOUND', 'OVER_BOUND']);
  });
  it('FORGET still needs the user\'s own words asking for it, by handle', () => {
    const k1 = known('k1', 'عليا قسط عربية.');
    const r = verifySemanticCapture(output({ commands: [{ kind: 'FORGET', handle: 'k1', span: 'امسح موضوع القسط', replacement: null }] }), ctx('خلصت قسط العربية الحمد لله', { known: [k1] }));
    expect(r.forget).toEqual([]);
    expect(r.audit[0].verdict).toBe('NOT_VERBATIM');
  });
});

// Knowledge Integrity, Cognitive Freedom & Stage 4 Value Correction (binding PO directive, 2026-12-22). What these cases
// prove is what engineering no longer refuses and what it still protects. The people and wordings are ILLUSTRATIONS: no
// table of words stands behind any of them, and no case proves the model reads well - that is measured, not asserted.
describe('who a person is, is the model\'s reading (Knowledge Integrity directive §3)', () => {
  const turn = (role: 'USER' | 'QANDEEL', content: string, n: number) => ({ role, content, turnId: `00000000-0000-4000-9000-00000000000${n}` });
  const other = (over: Partial<UnderstandingFactProposalV3>) => fact({ owner: 'OTHER', ownerBasis: 'IN_MESSAGE', ...over });

  it('keeps a relation the model words differently from the person: no word of the label need appear anywhere', () => {
    const r = verifySemanticCapture(output({ facts: [other({ statement: 'والدي عمل عملية في القلب الأسبوع اللي فات', span: 'أبويا عمل عملية', personRelation: 'والدي' })] }),
      ctx('أبويا عمل عملية في القلب الأسبوع اللي فات'));
    expect(r.audit.map((a) => a.verdict)).toEqual(['KEPT']);
    expect(r.items[0]).toMatchObject({ subject: 'OTHER', personName: null, personRelation: 'والدي' });
  });

  it('keeps a person the message never names, under the label of the known Memory the model cites', () => {
    const mum = known('k1', 'ماما ساكنة في بنها.', { subject: 'OTHER', type: 'RELATIONSHIP_CONTEXT', personName: null, personRelation: 'ماما' });
    const byEvidence = verifySemanticCapture(output({ facts: [other({ statement: 'ماما فرحت بقرار الرجوع', span: 'فرحت جداً', ownerBasis: 'KNOWN_MEMORY', evidence: 'k1' })] }),
      ctx('كلمتها امبارح وفرحت جداً', { known: [mum] }));
    expect(byEvidence.items[0]).toMatchObject({ subject: 'OTHER', personName: null, personRelation: 'ماما' });
    const byFrom = verifySemanticCapture(output({ facts: [other({ statement: 'ماما فرحت بقرار الرجوع', span: 'فرحت جداً', ownerBasis: 'CONVERSATION', from: ['k1'] })] }),
      ctx('كلمتها امبارح وفرحت جداً', { known: [mum] }));
    expect(byFrom.items[0]).toMatchObject({ personRelation: 'ماما', sources: { turnIds: [], memoryIds: [mum.memoryId] } });
  });

  it('keeps a family member the preceding turns identified, whoever\'s turn it was, with the label the model gives', () => {
    const recentTurns = [turn('USER', 'خالي راجع من السفر', 1), turn('QANDEEL', 'حمد لله على سلامته، راجع إمتى؟', 2)];
    const r = verifySemanticCapture(output({ facts: [other({ statement: 'خالي راجع من السفر يوم الخميس', span: 'يوم الخميس', ownerBasis: 'CONVERSATION', from: ['t1', 't2'], personRelation: 'خالي' })] }),
      ctx('يوم الخميس', { recentTurns }));
    expect(r.items[0]).toMatchObject({ content: 'خالي راجع من السفر يوم الخميس.', personRelation: 'خالي', sources: { turnIds: [recentTurns[0].turnId, recentTurns[1].turnId], memoryIds: [] } });
  });

  it('keeps several people in one circumstance as the model represents them: one statement of the user\'s, or one each', () => {
    const message = 'أنا وأخويا وبنت خالتي بنجهز لعزومة العيد عند جدتي';
    const whole = verifySemanticCapture(output({ facts: [fact({ statement: 'بجهز مع أخويا وبنت خالتي لعزومة العيد عند جدتي', span: message })] }), ctx(message));
    expect(whole.items.map((i) => [i.subject, i.personRelation])).toEqual([['SELF', null]]);
    const each = verifySemanticCapture(output({ facts: [
      other({ statement: 'أخويا بيجهز لعزومة العيد عند جدتي', span: message, personRelation: 'أخويا' }),
      other({ statement: 'بنت خالتي بتجهز لعزومة العيد عند جدتي', span: message, personRelation: 'بنت خالتي' })] }), ctx(message));
    expect(each.items.map((i) => i.personRelation)).toEqual(['أخويا', 'بنت خالتي']);
  });

  it('never invents a person: with no label from the model, and none or more than one to inherit, the fact is kept as someone else\'s with NO label', () => {
    const sister = known('k1', 'أختي دينا.', { subject: 'OTHER', personName: 'دينا', personRelation: 'أختي' });
    const friend = known('k2', 'صاحبتي منى.', { subject: 'OTHER', personName: 'منى', personRelation: 'صاحبتي' });
    const mine = known('k3', 'ساكنة في المقطم.');
    const read = (from?: string[]) => verifySemanticCapture(output({ facts: [other({ statement: 'هتسافر الأسبوع الجاي', span: 'هتسافر', ...(from ? { from } : {}) })] }),
      ctx('هتسافر الأسبوع الجاي', { known: [sister, friend, mine] }));
    // PO 2026-12-22 (constraint 1): a missing label is not doubt about whose the knowledge is.
    for (const from of [undefined, ['k1', 'k2'], ['k3']]) {
      const r = read(from);
      expect(r.audit.map((a) => a.verdict)).toEqual(['KEPT']);
      expect(r.items).toEqual([expect.objectContaining({ subject: 'OTHER', personName: null, personRelation: null })]);
    }
    // One person to inherit from: that person's label.
    expect(read(['k1', 'k3']).items).toEqual([expect.objectContaining({ subject: 'OTHER', personName: 'دينا', personRelation: 'أختي' })]);
  });

  it('a label the store cannot hold is no label: the knowledge is kept, never refused for it', () => {
    const long = 'ابن عم والدتي الذي يعمل معنا في الشركة منذ سنوات طويلة جدا';
    expect([...long].length).toBeGreaterThan(40);
    const r = verifySemanticCapture(output({ facts: [other({ statement: 'قريبي سامح اتنقل الفرع الجديد', span: 'سامح اتنقل', personName: 'سامح', personRelation: long })] }), ctx('سامح اتنقل الفرع الجديد'));
    expect(r.items[0]).toMatchObject({ personName: 'سامح', personRelation: null });
  });
});

describe('inherited restrictions on a statement (Knowledge Integrity directive §4)', () => {
  it('a short statement and a long one are knowledge like any other, kept whole; only an empty one is not', () => {
    const r = verifySemanticCapture(output({ facts: [fact({ statement: 'نباتي', span: 'نباتي' }), fact({ statement: ' . ', span: 'نباتي' }), fact({ statement: 'س'.repeat(280), span: 'نباتي' }),
      fact({ statement: 'ص'.repeat(6_000), span: 'نباتي' }), fact({ statement: 'ع'.repeat(20_000), span: 'نباتي' })] }), ctx('نباتي'));
    expect(r.audit.map((a) => a.verdict)).toEqual(['KEPT', 'TOO_SHORT_OR_LONG', 'KEPT', 'KEPT', 'TOO_SHORT_OR_LONG']);
    expect(r.items.map((i) => [...i.content].length)).toEqual([6, 281, 6_001]);
  });

  it('a passing state is kept as one, whoever it is about; it expires by itself only when the person said how long it lasts', () => {
    const state = (over: Partial<UnderstandingFactProposalV3>) => fact({ type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', ...over });
    const r = verifySemanticCapture(output({ facts: [
      state({ statement: 'عندي برد وهريح تلات أيام', days: 3 }),
      state({ statement: 'رجلي مكسورة وهفضل في الجبس ست أسابيع', days: 42 }),
      state({ statement: 'مضغوط في الشغل الفترة دي', days: null }),
      state({ statement: 'ماما تعبانة اليومين دول', days: 2, owner: 'OTHER', ownerBasis: 'IN_MESSAGE', personRelation: 'ماما' }),
      fact({ statement: 'واخد أجازة أسبوع', temporal: 'TEMPORARY', type: 'PERSONAL_FACT', days: 7, slot: 'OCCUPATION' }),
      fact({ statement: 'متضايق النهارده', temporal: 'TEMPORARY', type: null }),
      state({ statement: 'بذاكر لامتحان بكرة', days: 0 })] }), ctx('رسالة اصطناعية'));
    expect(r.audit.map((a) => a.verdict)).toEqual(Array(7).fill('KEPT'));
    expect(r.items.map((i) => [i.type, i.temporal, i.expiresAt === null ? null : Math.round((Date.parse(i.expiresAt) - NOW.getTime()) / 86_400_000), i.slot])).toEqual([
      ['TEMPORARY_STATE', 'TEMPORARY', 3, null],
      ['TEMPORARY_STATE', 'TEMPORARY', 42, null],
      ['TEMPORARY_STATE', 'TEMPORARY', null, null],
      ['TEMPORARY_STATE', 'TEMPORARY', 2, null],
      ['PERSONAL_FACT', 'TEMPORARY', 7, null],
      ['TEMPORARY_STATE', 'TEMPORARY', null, null],
      ['TEMPORARY_STATE', 'TEMPORARY', null, null]]);
  });

  it('an ending or a change said naturally is applied: nothing is refused because the pointer is not the message\'s own characters', () => {
    const job = known('k1', 'شغال في مرسى.');
    const home = known('k2', 'ساكن في المعادي.');
    const r = verifySemanticCapture(output({
      context: [{ handle: 'k1', status: 'ENDED', span: 'سبت الشغل في مرسى' }],
      commands: [{ kind: 'CORRECT', handle: 'k2', span: 'تصحيح السكن', replacement: fact({ statement: 'ساكن في المقطم مش المعادي', span: 'المقطم' }) }] }),
    ctx('خلاص مبقتش هناك من أول الشهر، وعلى فكرة أنا في المقطم مش المعادي', { known: [job, home] }));
    expect(r.audit.map((a) => a.verdict)).toEqual(['CORRECT', 'ENDED']);
    expect(r.ended).toEqual([job.memoryId]);
    expect(r.corrections).toEqual([expect.objectContaining({ targetMemoryId: home.memoryId, content: 'ساكن في المقطم مش المعادي.' })]);
  });
});

describe('corrections keep the whole knowledge and replace every record of the mistake (Knowledge Integrity directive §5 - §7)', () => {
  const turn = (role: 'USER' | 'QANDEEL', content: string, n: number) => ({ role, content, turnId: `00000000-0000-4000-9000-00000000000${n}` });

  it('a correction carries the complete corrected knowledge the model gives, and the sources it rests on', () => {
    const engaged = known('k1', 'اتخطبت لكريم والفرح في مارس.');
    const recentTurns = [turn('USER', 'اتخطبت لكريم والفرح في مارس', 1)];
    const whole = 'اتخطبت لكريم والفرح في مايو';
    const r = verifySemanticCapture(output({ commands: [{ kind: 'CORRECT', handle: 'k1', span: 'الفرح في مايو مش مارس',
      replacement: fact({ statement: whole, span: 'الفرح في مايو', from: ['k1', 't1'] }) }] }), ctx('لا لا الفرح في مايو مش مارس', { known: [engaged], recentTurns }));
    expect(r.corrections).toEqual([expect.objectContaining({ targetMemoryId: engaged.memoryId, content: `${whole}.`, alsoTargetMemoryIds: [],
      sources: { turnIds: [recentTurns[0].turnId], memoryIds: [engaged.memoryId] } })]);
    expect(captureLineage({ items: r.items, corrections: r.corrections })).toEqual({
      sources: [{ memoryId: r.corrections[0].memoryId, turnIds: [recentTurns[0].turnId], memoryIds: [engaged.memoryId] }], supersedes: [] });
  });

  it('many-to-one: the replacement is written once and names every record it replaces; a copy already ended is replaced too, not ended again', () => {
    const a = known('k1', 'فرح دينا بعد شهرين.', { subject: 'OTHER', personName: 'دينا', personRelation: 'أختي' });
    const b = known('k2', 'الفرح بعد شهرين.', { subject: 'OTHER', personName: 'دينا', personRelation: 'أختي' });
    const c = known('k3', 'دينا هتتجوز بعد شهرين.', { subject: 'OTHER', personName: 'دينا', personRelation: 'أختي', ended: true });
    const replacement = fact({ statement: 'فرح دينا بعد أربع شهور، في أكتوبر', span: 'أربع شهور', owner: 'OTHER' });
    const correct = (handle: string) => ({ kind: 'CORRECT' as const, handle, span: 'قصدي أربع شهور', replacement });
    const r = verifySemanticCapture(output({ commands: [correct('k1'), correct('k2'), correct('k3')] }), ctx('قصدي أربع شهور', { known: [a, b, c] }));
    expect(r.audit.map((x) => x.verdict)).toEqual(['CORRECT', 'CORRECT_SAME_REPLACEMENT', 'CORRECT_SAME_REPLACEMENT']);
    expect(r.corrections).toHaveLength(1);
    expect(r.corrections[0]).toMatchObject({ targetMemoryId: a.memoryId, alsoTargetMemoryIds: [b.memoryId, c.memoryId] });
    expect(r.ended).toEqual([b.memoryId]);
    expect(captureLineage({ items: r.items, corrections: r.corrections })).toEqual({ sources: [], supersedes: [{ memoryId: r.corrections[0].memoryId, targetIds: [b.memoryId, c.memoryId] }] });
  });

  it('a Memory that was true and then changed is ended, not corrected: it stays as history beside the new knowledge', () => {
    const before = known('k1', 'ساكن في المعادي.');
    const r = verifySemanticCapture(output({ context: [{ handle: 'k1', status: 'ENDED', span: 'نقلت' }], facts: [fact({ statement: 'نقلت المقطم الشهر ده', span: 'نقلت المقطم', from: ['k1'] })] }),
      ctx('نقلت المقطم الشهر ده', { known: [before] }));
    expect([r.ended, r.corrections, r.forget]).toEqual([[before.memoryId], [], []]);
    expect(r.items[0].sources).toEqual({ turnIds: [], memoryIds: [before.memoryId] });
  });

  it('nothing rests on a Memory the same message asks to forget: neither a new fact nor a replacement', () => {
    const debt = known('k1', 'عليا قسط عربية.');
    const car = known('k2', 'عربيتي كيا.');
    const r = verifySemanticCapture(output({
      commands: [{ kind: 'CORRECT', handle: 'k2', span: 'هيونداي', replacement: fact({ statement: 'عربيتي هيونداي وعليها قسط', span: 'هيونداي', from: ['k1'] }) },
        { kind: 'FORGET', handle: 'k1', span: 'انسى موضوع القسط', replacement: null }],
      facts: [fact({ statement: 'القسط كان تقيل عليا', span: 'القسط', from: ['k1'] }), fact({ statement: 'عربيتي هيونداي', span: 'هيونداي' })] }),
    ctx('انسى موضوع القسط، والعربية هيونداي على فكرة', { known: [debt, car] }));
    expect(r.audit.map((x) => x.verdict)).toEqual(['FORGET', 'REPLACEMENT_REJECTED:SOURCE_FORGOTTEN', 'SOURCE_FORGOTTEN', 'KEPT']);
    expect([r.forget, r.corrections, r.items.map((i) => i.content)]).toEqual([[debt.memoryId], [], ['عربيتي هيونداي.']]);
  });
});
