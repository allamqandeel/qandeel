// SEMANTIC-ZOOM-RICHNESS-01 CP-1 — the words a Personal scene may carry (amendment H-2, directive §4): which statements are
// said, with which qualification; supporting and challenging evidence told apart; a Material never quoted; faithful text
// that never drops a qualifier, comparison, attribution, negation or uncertainty. No LLM and no classifier: pure oracles.
import { analysisCopy } from '../../../analysis-language';
import { faithfulText, readingWordsOf, sceneWordsOf, type WordsDisclosure, type WordsReading } from '../reading-words';
import { compileStage, type SceneInput } from '../stage';
import { personalStageWords } from '../adapters';

const AR = analysisCopy('ar').readingWords;
const EN = analysisCopy('en').readingWords;
const R = 'aaaaaaaa-0000-4000-8000-000000000001';
const reading = (over: Partial<WordsReading> = {}): WordsReading => ({
  id: R, statement: 'You worry about your mother when work runs late', statusAtTc: 'ACTIVE', evidenceChange: 'NONE', subjectGroundings: [], ...over,
});
const historical = (relianceAtTc: string, evidenceRecordAtTc: string, presentRestriction = 'NONE') => ({ relianceAtTc, evidenceRecordAtTc, presentRestriction });

describe('Z-1 / H-2 — which statements are said', () => {
  it('the present map: words only while the 0200 gate holds (evidenceChange NONE)', () => {
    expect(readingWordsOf(reading(), EN)).toEqual({ state: 'SHOWN', statement: reading().statement, qualifier: null });
    for (const change of ['REVIEW_PENDING', 'NO_REMAINING_SUPPORT', null]) {
      expect(readingWordsOf(reading({ evidenceChange: change }), EN)).toEqual({ state: 'WITHHELD', statement: null, qualifier: null });
    }
  });
  it('a Replay moment: relied on at TC is said; unknown is said WITH the records-unavailable qualification; anything else is a mark only', () => {
    const at = (h: ReturnType<typeof historical>, statement: string | null = reading().statement) => readingWordsOf(reading({ evidenceChange: null, historicalEvidence: h, statement }), AR);
    expect(at(historical('RELIED', 'RECORDED'))).toEqual({ state: 'SHOWN', statement: reading().statement, qualifier: null });
    expect(at(historical('RELIED', 'NONE_EXISTED'))).toEqual({ state: 'SHOWN', statement: reading().statement, qualifier: null });
    for (const record of ['UNAVAILABLE_PRE_GATE', 'UNAVAILABLE_UNPOSITIONED']) {
      expect(at(historical('UNKNOWN', record))).toEqual({ state: 'SHOWN_RECORDS_UNAVAILABLE', statement: reading().statement, qualifier: 'لا تتوفّر سجلات الأدلة لتلك اللحظة' });
    }
    // Never shown as a supported conclusion: not relied on at TC, or its support since withdrawn by the person.
    expect(at(historical('NOT_RELIED_REVIEW_PENDING', 'RECORDED'), null).state).toBe('WITHHELD');
    expect(at(historical('NOT_RELIED_NO_REMAINING_SUPPORT', 'RECORDED'), null).state).toBe('WITHHELD');
    expect(at(historical('RELIED', 'RECORDED', 'SUPPORT_WITHDRAWN_BY_YOU'), null).state).toBe('WITHHELD');
    // Even a statement that slipped through is never said where H-2 withholds it.
    expect(at(historical('NOT_RELIED_REVIEW_PENDING', 'RECORDED')).statement).toBeNull();
  });
  it('a Reading that no longer stands carries «لم تعد قائمة»', () => {
    expect(readingWordsOf(reading({ statusAtTc: 'RETIRED' }), AR).qualifier).toBe('لم تعد قائمة');
    expect(readingWordsOf(reading({ statusAtTc: 'WEAK' }), AR).qualifier).toBeNull();
  });
});

const M1 = 'bbbbbbbb-0000-4000-8000-000000000001';
const M2 = 'bbbbbbbb-0000-4000-8000-000000000002';
const M3 = 'bbbbbbbb-0000-4000-8000-000000000003';
const F = 'cccccccc-0000-4000-8000-000000000001';
const disclosure = (over: { readings?: WordsReading[]; participations?: { readingId: string; materialId: string; role: 'SUPPORTING' | 'CONTRADICTING' }[]; sp?: boolean } = {}): WordsDisclosure => ({
  session: { status: 'DISCLOSED', value: { moments: [{ sp: 2, sourceRole: 'USER', committedText: 'I keep checking on mum' }, { sp: 3, sourceRole: 'ASSISTANT', committedText: 'QANDEEL said this' }] } },
  analyticalObject: { status: 'DISCLOSED', value: {
    readings: over.readings ?? [reading({ subjectGroundings: [{ emergingFocusId: F, groundedAtSp: 2 }] })],
    materials: [{ id: M1, content: 'You call her after work' }, { id: M2, content: 'You said she is fine' }, { id: M3, content: 'never in the analysis' }],
    gaps: [{ informationNeeded: 'how often this happens', readingIds: [R], statusAtTc: 'OPEN' }, { informationNeeded: 'closed one', readingIds: [R], statusAtTc: 'CLOSED' }],
  } },
  sourceProvenance: over.sp === false ? { status: 'DEPTH_WITHHELD' } : { status: 'DISCLOSED', value: { evidenceParticipations: over.participations ?? [
    { readingId: R, materialId: M2, role: 'CONTRADICTING' }, { readingId: R, materialId: M1, role: 'SUPPORTING' }, { readingId: R, materialId: 'bbbbbbbb-0000-4000-8000-00000000dead', role: 'SUPPORTING' },
  ] } },
});

describe('Z-2 — evidence, the person\'s words and what is not yet clear', () => {
  it('supporting and challenging evidence are told apart by their role word; supporting first; a Material is never quoted', () => {
    const words = sceneWordsOf(disclosure(), EN, 'en');
    expect(words.evidence.get(R)).toEqual([
      { materialId: M1, role: 'SUPPORTING', text: 'Supports it · You call her after work' },
      { materialId: M2, role: 'CONTRADICTING', text: 'Challenges it · You said she is fine' },
    ]);
    for (const e of words.evidence.get(R) ?? []) expect(e.text).not.toMatch(/[«»“”"]/u);
  });
  it('a Material the disclosure does not carry (withdrawn, or unknown here) is never named', () => {
    const texts = (sceneWordsOf(disclosure(), EN, 'en').evidence.get(R) ?? []).map((e) => e.text).join('|');
    expect(texts).not.toContain('dead');
    expect(texts).not.toContain('never in the analysis');
  });
  it('only a committed USER moment is quoted, with attribution; an ASSISTANT moment never is', () => {
    expect(sceneWordsOf(disclosure(), AR, 'ar').groundings.get(R)).toBe('من كلامك: «I keep checking on mum»');
    const assistant = disclosure({ readings: [reading({ subjectGroundings: [{ emergingFocusId: F, groundedAtSp: 3 }] })] });
    expect(sceneWordsOf(assistant, AR, 'ar').groundings.has(R)).toBe(false);
  });
  it('what is not yet clear comes from an OPEN Gap only', () => {
    expect(sceneWordsOf(disclosure(), AR, 'ar').unclear.get(R)).toBe('لم يتّضح بعد: how often this happens');
  });
  it('a withheld Reading carries no evidence, no words and no gap of its own', () => {
    const words = sceneWordsOf(disclosure({ readings: [reading({ evidenceChange: 'REVIEW_PENDING', statement: null, subjectGroundings: [{ emergingFocusId: F, groundedAtSp: 2 }] })] }), EN, 'en');
    expect(words.readings.get(R)?.state).toBe('WITHHELD');
    expect(words.evidence.has(R) || words.groundings.has(R) || words.unclear.has(R)).toBe(false);
  });
  it('evidence speaks only where the Source Provenance rung is disclosed', () => {
    expect(sceneWordsOf(disclosure({ sp: false }), EN, 'en').evidence.size).toBe(0);
  });
});

describe('§4 — faithful text: whole, a clause-boundary excerpt that qualifies nothing, or nothing', () => {
  it('a statement that fits is whole', () => {
    expect(faithfulText('You worry about her', 'en', 68)).toEqual({ text: 'You worry about her', kind: 'WHOLE' });
  });
  it('an excerpt drops only a clause with no qualifier', () => {
    expect(faithfulText('You worry about your mother a great deal these days, and you call her every evening to talk about her day', 'en', 68))
      .toEqual({ text: 'You worry about your mother a great deal these days…', kind: 'EXCERPT' });
  });
  it.each([
    ['negation', 'You worry about your mother a great deal these days, but not when your sister is visiting her'],
    ['uncertainty', 'You worry about your mother a great deal these days, though it may be the job that worries you'],
    ['comparison', 'You worry about your mother a great deal these days, more than about anything else at all'],
    ['attribution', 'You worry about your mother a great deal these days, according to what you told QANDEEL'],
    ['condition', 'You worry about your mother a great deal these days, only when work runs very late at night'],
  ])('never drops a clause carrying %s: no label instead', (_kind, text) => {
    expect(faithfulText(text, 'en', 68)).toEqual({ text: '', kind: 'NONE' });
  });
  it.each([
    ['negation «لا»', 'أنت قلق على والدتك كثيرًا هذه الأيام في كل مكان تذهب إليه، ولا يحدث هذا حين تزورها أختك أبدًا'],
    ['uncertainty «ربما»', 'أنت قلق على والدتك كثيرًا هذه الأيام في كل مكان تذهب إليه، ربما بسبب ضغط العمل في الشركة الآن'],
    ['attribution «حسب»', 'أنت قلق على والدتك كثيرًا هذه الأيام في كل مكان تذهب إليه، حسب ما قلته لقنديل في المحادثة السابقة'],
  ])('Arabic: never drops a clause carrying %s', (_kind, text) => {
    expect(faithfulText(text, 'ar', 68).kind).toBe('NONE');
  });
  it('no cut ever falls mid-clause, and no family word replaces meaning', () => {
    const fit = faithfulText('one long clause with no boundary at all that runs past the label budget of sixty-eight chars', 'en', 68);
    expect(fit).toEqual({ text: '', kind: 'NONE' });
  });
});

describe('the stage carries the words, and only with them', () => {
  const scene = (words?: SceneInput['words'], focusId: string | null = null): SceneInput => ({
    world: 'PERSONAL', rungs: 5, rtl: false, focusId,
    entities: [
      { id: 'THREAD:t1', kind: 'THREAD', x: 0, y: 0, dye: 1, label: 'Mum', fromRung: 0 },
      { id: `READING:${R}@b1`, kind: 'READING', x: 0, y: 0, dye: 1, label: null, hostId: 'THREAD:t1', ordinal: 0, solid: true, fromRung: 3 },
    ],
    ...(words === undefined ? {} : { words }),
  });
  it('without words the stage is byte-identical to before (the frozen digest)', () => {
    expect(compileStage(scene()).digest).toBe(compileStage(scene(undefined)).digest);
    expect(compileStage(scene()).layers.flatMap((l) => l.labels).some((l) => l.words === true)).toBe(false);
  });
  it('a statement speaks from the Analytical Object rung on, never before; the selected one is whole, and its qualifier travels in the same label', () => {
    const d = disclosure({ readings: [reading({ evidenceChange: null, historicalEvidence: historical('UNKNOWN', 'UNAVAILABLE_PRE_GATE'), subjectGroundings: [] })] });
    const words = personalStageWords(d, EN, 'en');
    if (words === null) throw new Error('expected words');
    const stage = compileStage(scene(words, `READING:${R}@b1`));
    for (const layer of stage.layers.slice(0, 3)) expect(layer.labels.some((l) => l.words === true)).toBe(false);
    const statement = stage.layers[3].labels.find((l) => l.id === `READING:${R}@b1#words`);
    expect(statement).toMatchObject({ whole: true, lines: 0, text: `${reading().statement}\n${EN.recordsUnavailable}` });
  });
  it('at the Source Provenance rung the selected Reading\'s evidence is drawn: hits unchanged, marks for every item', () => {
    const words = personalStageWords(disclosure(), EN, 'en');
    if (words === null) throw new Error('expected words');
    const plain = compileStage(scene(undefined, `READING:${R}@b1`)).layers[4];
    const rich = compileStage(scene(words, `READING:${R}@b1`)).layers[4];
    expect(rich.hits).toEqual(plain.hits);
    expect(rich.sprites.length).toBeGreaterThan(plain.sprites.length);
    expect(rich.labels.filter((l) => l.id.includes('#ev')).map((l) => l.text)).toEqual(['Supports it · You call her after work', 'Challenges it · You said she is fine']);
  });
});
