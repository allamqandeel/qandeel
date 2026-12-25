// S8A-03 Open Understanding — the unified semantic check of capture schema v3 (CP2 amendment §10).
import { verifyFactV3, type SemanticContext } from './personal-understanding-semantic.verifier';
import { type UnderstandingFactProposalV3, type UnderstandingKnownItem } from './personal-understanding.types';

const NOW = new Date('2026-10-24T10:00:00Z');
// A fact whose statement is not given says its span's words (the simplest faithful statement).
const fact = (over: Partial<UnderstandingFactProposalV3>): UnderstandingFactProposalV3 => ({
  statement: over.span ?? '', from: [], span: '', owner: 'SELF', ownerBasis: 'IN_SPAN', evidence: null, personName: null, personRelation: null, polarity: 'AFFIRMED',
  modality: 'STATED', temporal: 'CURRENT', type: 'PERSONAL_FACT', slot: null, days: null, keys: [], ...over,
});
const known = (handle: string, content: string, over: Partial<UnderstandingKnownItem> = {}): UnderstandingKnownItem => ({
  handle, memoryId: `00000000-0000-4000-8000-0000000000${handle.slice(1).padStart(2, '0')}`, type: 'PERSONAL_FACT', content, subject: 'SELF',
  personName: null, personRelation: null, temporal: 'CURRENT', ended: false, terms: [], ...over,
});
const ctx = (message: string, over: Partial<SemanticContext> = {}): SemanticContext => ({ message, recentTurns: [], known: [], current: [], now: NOW, ...over });
/** Every fact of one answer through the one check of a fact (Reflect's own validator runs the same). */
const verified = ({ facts }: { facts: UnderstandingFactProposalV3[] }, context: SemanticContext) => {
  const each = facts.map((one) => verifyFactV3(one, context));
  return { items: each.flatMap((v) => ('kept' in v ? [v.kept] : [])), audit: each.map((v) => ({ verdict: 'rejected' in v ? v.rejected : 'KEPT' })) };
};

describe('Open Understanding semantic verifier (capture v3)', () => {
  it('keeps a SELF fact whatever its wording, with no pronoun or verb list', () => {
    const r = verified(({ facts: [fact({ span: 'عندنا شقة في سموحة', slot: 'RESIDENCE' })] }), ctx('عندنا شقة في سموحة من زمان'));
    expect(r.items.map((i) => [i.content, i.subject, i.slot])).toEqual([['عندنا شقة في سموحة.', 'SELF', 'RESIDENCE']]);
  });

  it('keeps someone else\'s fact under a person label grounded in a known Memory, with no kin word in the span', () => {
    const k1 = known('k1', 'مراتي اسمها سلمى.', { subject: 'OTHER', type: 'RELATIONSHIP_CONTEXT', personName: 'سلمى', personRelation: 'مراتي' });
    const r = verified(({ facts: [fact({ span: 'سلمى بقت مدرسة إنجليزي', owner: 'OTHER', ownerBasis: 'KNOWN_MEMORY', evidence: 'k1', personName: 'سلمى', personRelation: 'مراتي' })] }),
      ctx('وسلمى بقت مدرسة إنجليزي في مدرسة لغات', { known: [k1] }));
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ subject: 'OTHER', personName: 'سلمى', personRelation: 'مراتي', slot: null });
  });

  // PO 2026-12-22 (constraint 1): a missing label is not doubt about whose the knowledge is. Someone else's fact the
  // model could not name is kept as someone else's, with no label - no person is invented and none is associated.
  it('never stores an uncertain or inferred owner; someone else\'s fact with no label is kept as someone else\'s, unlabelled', () => {
    const r = verified(({ facts: [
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
    const r = verified(({ facts: [fact({ span: 'هسافر مع حسام الدوحة', personName: 'حسام' })] }), ctx('هسافر مع حسام الدوحة الشهر الجاي', { known: [k1] }));
    expect(r.audit[0].verdict).toBe('KEPT');
    expect(r.items[0]).toMatchObject({ content: 'هسافر مع حسام الدوحة.', subject: 'SELF', personName: null, personRelation: null });
  });

  it('does not keep questions, quotes, wishes or jokes; a statement is never refused because its span is not character for character', () => {
    const r = verified(({ facts: [
      fact({ span: 'محتاج راعي رسمي', modality: 'JOKE_OR_EXAGGERATION' }),
      fact({ span: 'بقيت شبه أبويا', modality: 'QUOTED' }),
      fact({ span: 'أنا ساكن في المعادي' }),
    ] }), ctx('ده أنا محتاج راعي رسمي 😂 وسلمى بتقول إني بقيت شبه أبويا'));
    expect(r.audit.map((a) => a.verdict)).toEqual(['NOT_A_STATEMENT', 'NOT_A_STATEMENT', 'KEPT']);
  });

  // Cognitive Freedom directive §7B: no text containment decides anything. What the model gives is kept as given; a fuller
  // statement never loses to its fragments (the model is asked not to give both). ISR-01 Stage 5 (CA-S5-10): no number of facts.
  it('never drops a fuller statement for the fragments it contains, and keeps every fact the model gave, minor ones too', () => {
    const message = 'ساكن في سموحة وبحب التصوير، شغال محاسب، عندي عربية، بحب القهوة، بلعب بادل، بقرا روايات، بسمع مزيكا';
    const facts = [
      fact({ span: 'ساكن في سموحة وبحب التصوير' }),
      fact({ span: 'ساكن في سموحة' }), fact({ span: 'بحب التصوير' }),
      fact({ span: 'شغال محاسب' }), fact({ span: 'عندي عربية' }),
      fact({ span: 'بحب القهوة' }), fact({ span: 'بلعب بادل' }),
      fact({ span: 'بقرا روايات' }), fact({ span: 'بسمع مزيكا' }),
    ];
    const r = verified(({ facts }), ctx(message));
    expect(r.items.map((i) => i.content)).toEqual(['ساكن في سموحة وبحب التصوير.', 'ساكن في سموحة.', 'بحب التصوير.', 'شغال محاسب.', 'عندي عربية.', 'بحب القهوة.', 'بلعب بادل.', 'بقرا روايات.', 'بسمع مزيكا.']);
    expect(r.audit.some((a) => a.verdict === 'OVERLAPPING')).toBe(false);
    expect(r.audit.some((a) => a.verdict === 'OVER_BOUND')).toBe(false);
  });

});

// Cognitive Freedom & Stage 4 Knowledge Formation Correction (binding PO directive, 2026-12-22). The knowledge is the
// model's statement; the evidence is what the person communicated. These cases prove what the ARCHITECTURE permits and
// what engineering still protects. They do not prove the model writes good statements: that is measured, not asserted.
describe('knowledge and evidence are two things (Cognitive Freedom directive)', () => {
  const turn = (role: 'USER' | 'QANDEEL', content: string, n: number) => ({ role, content, turnId: `00000000-0000-4000-9000-00000000000${n}` });

  it('a faithful paraphrase is the Memory; the span stays evidence and is never the content', () => {
    const message = 'بقالي تلات سنين شغالة HR في شركة سوفت وير في المعادي';
    const r = verified(({ facts: [fact({ statement: 'أنا شغالة HR في شركة سوفت وير في المعادي من تلات سنين', span: 'شغالة HR في شركة سوفت وير في المعادي', slot: 'OCCUPATION' })] }), ctx(message));
    expect(r.audit[0].verdict).toBe('KEPT');
    expect(r.items[0].content).toBe('أنا شغالة HR في شركة سوفت وير في المعادي من تلات سنين.');
  });

  it('a compound fact keeps its relation: the diploma, when it was finished, and what it led to stay one piece of knowledge', () => {
    const message = 'أنا خلصت دبلومة إدارة الأعمال من سنتين، وده ساعدني إني أبدأ مشروع مع أخويا.';
    const statement = 'أنا خلصت دبلومة إدارة الأعمال من سنتين، وده ساعدني إني أبدأ مشروع مع أخويا';
    const r = verified(({ facts: [fact({ statement, span: message, temporal: 'CURRENT' })] }), ctx(message));
    expect(r.items).toEqual([expect.objectContaining({ content: `${statement}.`, temporal: 'CURRENT', subject: 'SELF' })]);
  });

  it('the fragments that exposed the defect: the full production-supervisor fact is kept whole when the model gives it whole', () => {
    const message = 'بدأت من أسبوع بقيت مشرف إنتاج في مصنع الأدوية في العبور رسمي';
    const r = verified(({ facts: [
      fact({ span: 'بقيت مشرف إنتاج في مصنع الأدوية في العبور' }), fact({ span: 'بقيت مشرف إنتاج' }), fact({ span: 'في مصنع الأدوية في العبور' })] }), ctx(message));
    expect(r.items.map((i) => i.content)).toContain('بقيت مشرف إنتاج في مصنع الأدوية في العبور.');
    expect(r.audit.every((a) => a.verdict === 'KEPT')).toBe(true);
  });

  it('the Salma / Dina sentence that was refused is the user\'s own knowledge, kept whole, beside Salma\'s own fact', () => {
    const message = 'زميلتي سلمى في الشغل بتدوّر على سكن، فاتفقنا تيجي تسكن معايا مكان دينا بعد الفرح ونقسم الإيجار، وهفضل في المقطم';
    const dina = known('k1', 'أختي دينا.', { subject: 'OTHER', type: 'RELATIONSHIP_CONTEXT', personName: 'دينا', personRelation: 'أختي' });
    const mine = 'اتفقت مع زميلتي سلمى تيجي تسكن معايا مكان دينا بعد الفرح ونقسم الإيجار، وهفضل في المقطم';
    const r = verified(({ facts: [
      fact({ span: 'زميلتي سلمى في الشغل بتدوّر على سكن', owner: 'OTHER', personName: 'سلمى', personRelation: 'زميلتي' }),
      fact({ statement: mine, span: 'فاتفقنا تيجي تسكن معايا مكان دينا بعد الفرح ونقسم الإيجار، وهفضل في المقطم', from: ['k1'] })] }), ctx(message, { known: [dina] }));
    expect(r.audit.map((a) => a.verdict)).toEqual(['KEPT', 'KEPT']);
    expect(r.items.find((i) => i.subject === 'SELF')).toMatchObject({ content: `${mine}.`, sources: { turnIds: [], memoryIds: [dina.memoryId] } });
    expect(r.items.find((i) => i.subject === 'OTHER')).toMatchObject({ personName: 'سلمى', personRelation: 'زميلتي' });
  });

  it('knowledge across turns cites the earlier turn it rests on, by id; ANDEEL\'s own turn may be cited as context', () => {
    const recentTurns = [turn('USER', 'فرح دينا أختي قرب', 1), turn('QANDEEL', 'مبروك! امتى بالظبط؟', 2)];
    const r = verified(({ facts: [fact({ statement: 'فرح دينا أختي بعد أربع شهور، في أكتوبر', span: 'بعد أربع شهور، في أكتوبر', from: ['t1', 't2'],
      owner: 'OTHER', ownerBasis: 'CONVERSATION', personName: 'دينا', personRelation: 'أختي' })] }), ctx('بعد أربع شهور، في أكتوبر', { recentTurns }));
    expect(r.items[0]).toMatchObject({ content: 'فرح دينا أختي بعد أربع شهور، في أكتوبر.', sources: { turnIds: [recentTurns[0].turnId, recentTurns[1].turnId], memoryIds: [] } });
  });

  it('evidence must exist: a source this request never held refuses the fact, and nothing degraded is kept in its place', () => {
    const r = verified(({ facts: [
      fact({ statement: 'فرح دينا في أكتوبر', span: 'في أكتوبر', from: ['t3'] }),
      fact({ statement: 'فرح دينا في أكتوبر', span: 'في نوفمبر', from: ['k9'] })] }), ctx('الفرح في أكتوبر', { recentTurns: [turn('USER', 'فرح دينا قرب', 1)] }));
    expect(r.audit.map((a) => a.verdict)).toEqual(['EVIDENCE_UNKNOWN', 'EVIDENCE_UNKNOWN']);
    expect(r.items).toEqual([]);
  });

  it('negation, doubt and a condition are kept as the model states them: no rule here rewrites or drops them', () => {
    const message = 'أنا مش بشرب قهوة خالص، ومش متأكد إني هكمل في الشغل ده، ولو ما اترقيتش السنة دي هسيب';
    const r = verified(({ facts: [
      fact({ span: 'أنا مش بشرب قهوة خالص', polarity: 'NEGATED' }),
      fact({ statement: 'أنا مش متأكد إني هكمل في شغلي الحالي', span: 'مش متأكد إني هكمل في الشغل ده' }),
      fact({ statement: 'لو ما اترقيتش السنة دي هسيب الشغل', span: 'لو ما اترقيتش السنة دي هسيب', temporal: 'PLANNED', type: 'DECISION_COMMITMENT' })] }), ctx(message));
    expect(r.items.map((i) => i.content)).toEqual(['أنا مش بشرب قهوة خالص.', 'أنا مش متأكد إني هكمل في شغلي الحالي.', 'لو ما اترقيتش السنة دي هسيب الشغل.']);
  });

  it('a supposition, a quote, a guessed owner and a secret are never stored; a wish is kept as a wish', () => {
    const message = 'لو كنت غني كنت سافرت، وأخويا بيقول إني كسول، ونفسي أتعلم بيانو، الباسورد بتاعي password: hunter22x';
    const r = verified(({ facts: [
      fact({ span: 'لو كنت غني كنت سافرت', modality: 'HYPOTHETICAL' }), fact({ span: 'أخويا بيقول إني كسول', modality: 'QUOTED' }),
      fact({ span: 'نفسي أتعلم بيانو', modality: 'WISH', slot: 'STUDY' }), fact({ span: 'أخويا بيقول إني كسول', owner: 'UNCLEAR' }),
      fact({ statement: 'الباسورد بتاعي password: hunter22x', span: 'الباسورد بتاعي' })] }), ctx(message));
    expect(r.items).toEqual([expect.objectContaining({ content: 'نفسي أتعلم بيانو.', type: 'GOAL', slot: null })]);
    expect(r.audit.map((a) => a.verdict)).toEqual(['NOT_A_STATEMENT', 'NOT_A_STATEMENT', 'KEPT', 'UNCERTAIN_OWNER', 'SENSITIVE_DATA']);
  });

});

// Knowledge Integrity, Cognitive Freedom & Stage 4 Value Correction (binding PO directive, 2026-12-22). What these cases
// prove is what engineering no longer refuses and what it still protects. The people and wordings are ILLUSTRATIONS: no
// table of words stands behind any of them, and no case proves the model reads well - that is measured, not asserted.
describe('who a person is, is the model\'s reading (Knowledge Integrity directive §3)', () => {
  const turn = (role: 'USER' | 'QANDEEL', content: string, n: number) => ({ role, content, turnId: `00000000-0000-4000-9000-00000000000${n}` });
  const other = (over: Partial<UnderstandingFactProposalV3>) => fact({ owner: 'OTHER', ownerBasis: 'IN_MESSAGE', ...over });

  it('keeps a relation the model words differently from the person: no word of the label need appear anywhere', () => {
    const r = verified(({ facts: [other({ statement: 'والدي عمل عملية في القلب الأسبوع اللي فات', span: 'أبويا عمل عملية', personRelation: 'والدي' })] }),
      ctx('أبويا عمل عملية في القلب الأسبوع اللي فات'));
    expect(r.audit.map((a) => a.verdict)).toEqual(['KEPT']);
    expect(r.items[0]).toMatchObject({ subject: 'OTHER', personName: null, personRelation: 'والدي' });
  });

  it('keeps a person the message never names, under the label of the known Memory the model cites', () => {
    const mum = known('k1', 'ماما ساكنة في بنها.', { subject: 'OTHER', type: 'RELATIONSHIP_CONTEXT', personName: null, personRelation: 'ماما' });
    const byEvidence = verified(({ facts: [other({ statement: 'ماما فرحت بقرار الرجوع', span: 'فرحت جداً', ownerBasis: 'KNOWN_MEMORY', evidence: 'k1' })] }),
      ctx('كلمتها امبارح وفرحت جداً', { known: [mum] }));
    expect(byEvidence.items[0]).toMatchObject({ subject: 'OTHER', personName: null, personRelation: 'ماما' });
    const byFrom = verified(({ facts: [other({ statement: 'ماما فرحت بقرار الرجوع', span: 'فرحت جداً', ownerBasis: 'CONVERSATION', from: ['k1'] })] }),
      ctx('كلمتها امبارح وفرحت جداً', { known: [mum] }));
    expect(byFrom.items[0]).toMatchObject({ personRelation: 'ماما', sources: { turnIds: [], memoryIds: [mum.memoryId] } });
  });

  it('keeps a family member the preceding turns identified, whoever\'s turn it was, with the label the model gives', () => {
    const recentTurns = [turn('USER', 'خالي راجع من السفر', 1), turn('QANDEEL', 'حمد لله على سلامته، راجع إمتى؟', 2)];
    const r = verified(({ facts: [other({ statement: 'خالي راجع من السفر يوم الخميس', span: 'يوم الخميس', ownerBasis: 'CONVERSATION', from: ['t1', 't2'], personRelation: 'خالي' })] }),
      ctx('يوم الخميس', { recentTurns }));
    expect(r.items[0]).toMatchObject({ content: 'خالي راجع من السفر يوم الخميس.', personRelation: 'خالي', sources: { turnIds: [recentTurns[0].turnId, recentTurns[1].turnId], memoryIds: [] } });
  });

  it('keeps several people in one circumstance as the model represents them: one statement of the user\'s, or one each', () => {
    const message = 'أنا وأخويا وبنت خالتي بنجهز لعزومة العيد عند جدتي';
    const whole = verified(({ facts: [fact({ statement: 'بجهز مع أخويا وبنت خالتي لعزومة العيد عند جدتي', span: message })] }), ctx(message));
    expect(whole.items.map((i) => [i.subject, i.personRelation])).toEqual([['SELF', null]]);
    const each = verified(({ facts: [
      other({ statement: 'أخويا بيجهز لعزومة العيد عند جدتي', span: message, personRelation: 'أخويا' }),
      other({ statement: 'بنت خالتي بتجهز لعزومة العيد عند جدتي', span: message, personRelation: 'بنت خالتي' })] }), ctx(message));
    expect(each.items.map((i) => i.personRelation)).toEqual(['أخويا', 'بنت خالتي']);
  });

  it('never invents a person: with no label from the model, and none or more than one to inherit, the fact is kept as someone else\'s with NO label', () => {
    const sister = known('k1', 'أختي دينا.', { subject: 'OTHER', personName: 'دينا', personRelation: 'أختي' });
    const friend = known('k2', 'صاحبتي منى.', { subject: 'OTHER', personName: 'منى', personRelation: 'صاحبتي' });
    const mine = known('k3', 'ساكنة في المقطم.');
    const read = (from?: string[]) => verified(({ facts: [other({ statement: 'هتسافر الأسبوع الجاي', span: 'هتسافر', ...(from ? { from } : {}) })] }),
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
    const r = verified(({ facts: [other({ statement: 'قريبي سامح اتنقل الفرع الجديد', span: 'سامح اتنقل', personName: 'سامح', personRelation: long })] }), ctx('سامح اتنقل الفرع الجديد'));
    expect(r.items[0]).toMatchObject({ personName: 'سامح', personRelation: null });
  });
});

describe('inherited restrictions on a statement (Knowledge Integrity directive §4)', () => {
  it('a short statement and a long one are knowledge like any other, kept whole; only an empty one is not', () => {
    const r = verified(({ facts: [fact({ statement: 'نباتي', span: 'نباتي' }), fact({ statement: ' . ', span: 'نباتي' }), fact({ statement: 'س'.repeat(280), span: 'نباتي' }),
      fact({ statement: 'ص'.repeat(6_000), span: 'نباتي' }), fact({ statement: 'ع'.repeat(20_000), span: 'نباتي' })] }), ctx('نباتي'));
    expect(r.audit.map((a) => a.verdict)).toEqual(['KEPT', 'TOO_SHORT_OR_LONG', 'KEPT', 'KEPT', 'TOO_SHORT_OR_LONG']);
    expect(r.items.map((i) => [...i.content].length)).toEqual([6, 281, 6_001]);
  });

  it('a passing state is kept as one, whoever it is about; it expires by itself only when the person said how long it lasts', () => {
    const state = (over: Partial<UnderstandingFactProposalV3>) => fact({ type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', ...over });
    const r = verified(({ facts: [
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

});

describe('corrections keep the whole knowledge and replace every record of the mistake (Knowledge Integrity directive §5 - §7)', () => {
  const turn = (role: 'USER' | 'QANDEEL', content: string, n: number) => ({ role, content, turnId: `00000000-0000-4000-9000-00000000000${n}` });

});
