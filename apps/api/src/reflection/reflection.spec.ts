import { randomUUID } from 'node:crypto';
import { readReflection, reflectionData, reflectionMaterial, reflectionRequest, REFLECTION_SCHEMA, type ReflectionAnswer, type ReflectionMaterial } from './reflection.request';
import { DataApiError } from '../conversation/supabase-data-api.service';
import { verifyReflection } from './reflection.validator';
import { reflectOnce, REFLECTION_POLICY, type ReflectionDeps } from './reflection.worker';

const [T1, T2, A1, K1, K2, K3, R1, C1, C2, TH1, TH2] = Array.from({ length: 11 }, () => randomUUID());
const USER = randomUUID();
const SESSION = randomUUID();
const unit = (turnId: string, text: string, more: object = {}) => ({ cuId: randomUUID(), turnId, speaker: 'USER', text, threadId: null, heardUnsurely: [], withheld: false, ...more });
const known = (id: string, content: string, more: object = {}) => ({ id, content, type: 'PERSONAL_FACT', subject: 'SELF', personName: null, personRelation: null, temporal: 'CURRENT', ended: false, pending: null,
  said: '2026-12-01', source: 'USER_STATED', confirmedByTyping: false, originTurnId: null, restsOn: [], review: false, unlabelled: false, asked: false, setAside: false, ...more });
const claimOf = (units: object[], bands: (string | null)[] = [null, null]) => ({ turns: [{ turnId: T1, said: '2026-12-23T10:00', channel: 'TEXT', band: bands[0] }, { turnId: T2, said: '2026-12-23T10:01', channel: 'TEXT', band: bands[1] }],
  units, before: [unit(A1, 'كنا بنتكلم عن الشغل')] });
const RAW = {
  known: [known(K1, 'أنا ساكن في طنطا.'), known(K2, 'أختي سارة بتدرس طب.', { subject: 'OTHER', personName: 'سارة', personRelation: 'أختي' }), known(K3, 'مستني رد الشركة.', { pending: 'OPEN', review: true, unlabelled: true })],
  readings: [{ id: R1, version: 3, status: 'ACTIVE', statement: 'بيقلق من الانتظار.', evidence: [`memory:${K3}`] }],
  contexts: [{ id: C1, name: 'الشغل', description: 'بيدور على شغل.', described: true, memoryIds: [K3], readingIds: [R1], threadIds: [TH1] }, { id: C2, name: 'البيت', description: null, described: false, memoryIds: [], readingIds: [], threadIds: [] }],
  topics: [{ threadId: TH1, name: 'الشغل', gist: 'بيدور على شغل' }, { threadId: TH2, name: 'العيلة', gist: null }], note: ['مستني رد.'], relations: [{ threadId: TH1, relatedThreadId: TH2, relation: 'RELATED' }],
};
const all = async (_kind: string, ids: readonly string[]) => ids;
const materialOf = async (units: object[], bands?: (string | null)[], raw: object = RAW): Promise<ReflectionMaterial> => (await reflectionMaterial(claimOf(units, bands), raw, all, async (ids) => ids)) as ReflectionMaterial;
const NOTHING: ReflectionAnswer = { passing: [], facts: [], knownChanges: [], labels: [], readings: [], readingMoves: [], matters: [], contexts: [], note: null, topics: [], reattributions: [], openMatters: [], topicActs: [] };
const fact = (ref: string, units: string[], statement: string, more: object = {}) => ({ ref, units, from: [], statement, owner: 'SELF' as const, personName: null, personRelation: null, modality: 'STATED', temporal: 'CURRENT', days: null, asked: false,
  type: null, slot: null, keys: [], ...more });
const NOW = new Date('2026-12-23T12:00:00Z');
const verify = (answer: Partial<ReflectionAnswer>, material: ReflectionMaterial) => verifyReflection({ ...NOTHING, ...answer }, material, 4, NOW);

describe('ISR-01 Stage 5: what a reflection is given', () => {
  it('holds the conversation, what is known and no identity; withheld words and secrets are never sent', async () => {
    const material = await materialOf([unit(T1, 'اتقبلت في الشغل', { threadId: TH1 }), unit(T2, 'كلام اتنسى', { withheld: true }), unit(T2, 'الباسورد بتاعي password: Zx9!kk21')]);
    const data = reflectionData(material);
    for (const id of [T1, T2, K1, K2, R1, C1, TH1]) expect(data).not.toContain(id);
    expect(data).not.toContain('كلام اتنسى');
    expect(data).not.toContain('Zx9');
    expect(material.units.map((entry) => entry.withheld)).toEqual([false, true, true]);
    const source = JSON.parse(/<reflection_source>([\s\S]*)<\/reflection_source>/u.exec(data)?.[1] as string) as Record<string, any>;
    expect(source.units[0]).toEqual({ ref: 'U1', said: '2026-12-23T10:00', speaker: 'USER', text: 'اتقبلت في الشغل', topic: 'T1' });
    expect(source.contexts).toEqual([{ ref: 'C1', name: 'الشغل', description: 'بيدور على شغل.', holds: ['K3', 'R1', 'T1'] }, { ref: 'C2', name: 'البيت', described: false }]);
    expect(source.known[2]).toMatchObject({ ref: 'K3', open: true, review: true, unlabelled: true });
    expect(source.relations).toEqual([{ topic: 'T1', relation: 'RELATED', other: 'T2' }]);
    // The bounded cost of a line of the person's own: nothing repeated per unit.
    expect(source.units[1]).toEqual({ ref: 'U2', said: '2026-12-23T10:01', speaker: 'USER', text: '[removed at their request]', topic: null });
  });
  it('holds only what consent allows', async () => {
    const material = await reflectionMaterial(claimOf([unit(T1, 'أ')]), RAW, async (kind, ids) => (kind === 'MEMORY' ? ids.filter((id) => id !== K1) : []));
    expect(material?.known.map((entry) => entry.memoryId)).toEqual([K2, K3]);
    expect(material?.readings).toEqual([]);
  });
  it('Stage 6B: what ANDEEL began stands right before the message that followed it, and nothing can rest on it', async () => {
    const claimed = { ...claimOf([unit(T1, 'أ'), unit(T2, 'الحمد لله قفلناه')]), openings: [{ beforeTurnId: T2, text: 'إيه أخبار المطعم؟', said: '2026-12-23T09:00' }, { beforeTurnId: 'x', text: 'of no message here', said: '' }] };
    const material = await reflectionMaterial(claimed, RAW, all) as ReflectionMaterial;
    const units = (JSON.parse(/<reflection_source>([\s\S]*)<\/reflection_source>/u.exec(reflectionData(material))?.[1] as string) as { units: { ref: string; speaker: string; text: string }[] }).units;
    expect(units.map((entry) => [entry.ref, entry.speaker])).toEqual([['U1', 'USER'], ['O1', 'ASSISTANT'], ['U2', 'USER']]);
    expect(units[1].text).toBe('إيه أخبار المطعم؟');
    expect(JSON.stringify(verify({ facts: [fact('F1', ['O1'], 'المطعم شغال')] }, material).learned)).not.toContain('المطعم شغال');
  });
  it('reads a whole answer or none', () => {
    expect(readReflection(JSON.stringify(NOTHING))).toEqual(NOTHING);
    for (const broken of [undefined, '{', JSON.stringify({ ...NOTHING, facts: undefined }), JSON.stringify({ ...NOTHING, note: 'x' }), JSON.stringify({ ...NOTHING, topics: [null] })]) expect(readReflection(broken)).toBeNull();
    expect((REFLECTION_SCHEMA as { required: string[] }).required.sort()).toEqual(Object.keys(NOTHING).sort());
  });
});

describe('ISR-01 Stage 5: what of a reflection is written', () => {
  it('learns each fact from the last message that says it, citing everything else it rests on', async () => {
    const material = await materialOf([unit(T1, 'رحت الإنترفيو'), unit(T2, 'واتقبلت')]);
    const result = verify({ facts: [fact('N1', ['U1', 'U2'], 'اتقبلت في الشغل بعد الإنترفيو', { from: ['B1', 'K3'] })] }, material);
    expect(result.learned).toHaveLength(1);
    expect(result.learned[0].turnId).toBe(T2);
    const command = result.learned[0].command as Record<string, any>;
    expect(command.p_contents).toEqual(['اتقبلت في الشغل بعد الإنترفيو.']);
    expect(command.p_lineage.sources).toEqual([{ memoryId: command.p_memory_ids[0], turnIds: expect.arrayContaining([T1, A1]), memoryIds: [K3] }]);
    // (2026-12-28, 0319, declared: shown and cited is not decided; it goes on waiting)
    expect(command.p_lineage.reviewed).toBeUndefined();
    expect(command.p_lineage.readEpoch).toBe(4);
  });
  it('a fact that waits is released by an accepted answer only; silence and a refused answer leave it waiting (0319)', async () => {
    const material = await materialOf([unit(T1, 'الشركة لسه مردتش'), unit(T1, 'رد أنديل', { speaker: 'ASSISTANT' })]);
    const judged = (change: string, units: string[], more: object = {}, item = 'K3') => {
      const result = verify({ knownChanges: change === '' ? [] : [{ item, change, units, holdsAgain: false, correction: null, ...more }] as never }, material);
      const commands = result.learned.map((entry) => entry.command as Record<string, any>); const each = (key: string) => commands.flatMap((command) => command[key] ?? []);
      return [commands.map((command) => command.p_lineage.reviewed).find(Boolean) ?? null, each('p_reaffirmed_memory_ids'), each('p_ended_memory_ids'), each('p_set_aside_ids')];
    };
    expect(judged('STILL_TRUE', [])).toEqual([[K3], [], [], []]); // her judgement: not that they said it again
    expect(judged('STILL_TRUE', ['U1'])).toEqual([[K3], [K3], [], []]);
    expect(judged('ENDED', [])).toEqual([[K3], [], [K3], []]);
    expect(judged('SET_ASIDE', [])).toEqual([[K3], [], [], [K3]]);
    expect(judged('CORRECTED', ['U1'], { correction: fact('x', ['U1'], 'لسه مستني رد الشركة') })[0]).toEqual([K3]);
    expect(judged('CORRECTED', ['U1'])[0]).toBeNull();
    expect(judged('ENDED', ['U2'])[0]).toBeNull(); // ANDEEL's words end nothing
    expect(judged('', [])).toEqual([null, [], [], []]);
    // An ordinary fact is still ended or confirmed on their own words only.
    for (const change of ['STILL_TRUE', 'ENDED']) expect(judged(change, [], {}, 'K1')).toEqual([null, [], [], []]);
  });
  it('a fact that waits is held only when the second look says so, and says what changed only when all of it can be shown (0319)', async () => {
    const claimed = claimOf([unit(T1, 'كلام')]); const refuse = async (_kind: string, ids: readonly string[]) => ids.filter((id) => id !== K3);
    const changed = (value: unknown) => ({ ...RAW, known: RAW.known.map((row) => ((row as { id: string }).id === K3 ? { ...row, changed: value } : row)) });
    const facts = async (raw: object, held: readonly string[]) => (await reflectionMaterial(claimed, raw, refuse, async () => held))?.known.filter((entry) => entry.memoryId === K3) ?? [];
    expect(await facts(changed(null), [])).toEqual([]);
    expect((await facts(changed([{ was: 'أ', now: 'ب' }, { was: 'ج', over: true }]), [K3]))[0]).toMatchObject({ review: true, changed: [{ was: 'أ', now: 'ب' }, { was: 'ج', over: true }] });
    // What she is given: the change, and nothing in its place where it cannot be told.
    const given = async (raw: object) => (JSON.parse(/<reflection_source>([\s\S]*)<\/reflection_source>/u.exec(reflectionData((await reflectionMaterial(claimed, raw, refuse, async () => [K3]))!))![1]!) as { known: Array<Record<string, unknown>> }).known.find((one) => one.review === true)!;
    expect((await given(changed([{ was: 'أ', now: 'ب' }, { was: 'ج', over: true }]))).changed).toEqual([{ was: 'أ', now: 'ب' }, { was: 'ج', over: true }]);
    expect('changed' in await given(changed(null))).toBe(false);
    expect((await facts(changed([{ was: 'أ', now: 'ب' }, { was: 'password: Zx9!kk21', over: true }]), [K3]))[0].changed).toBeNull();
    // What it answers beyond what was asked is not supplied.
    expect((await reflectionMaterial(claimed, RAW, async () => [], async () => [K1, K3]))?.known.map((entry) => entry.memoryId)).toEqual([K3]);
  });
  it('writes nothing that rests on ANDEEL alone, on withheld words or on a ref that is not there', async () => {
    const material = await materialOf([unit(T1, 'رد أنديل', { speaker: 'ASSISTANT' }), unit(T1, 'سر', { withheld: true }), unit(T1, 'كلام مش واضح', { withheld: true }), unit(T2, 'كلام')]);
    const result = verify({ facts: [fact('N1', ['U1'], 'حاجة'), fact('N2', ['U4', 'U2'], 'سر تاني'), fact('N3', ['U3'], 'مش مسموعة'), fact('N4', ['U4', 'U99'], 'مجهولة'), fact('N5', ['U4'], 'من عارف', { from: ['K99'] }), fact('N6', ['U4'], 'سؤال', { modality: 'QUESTION' })],
      contexts: [{ context: null, name: 'سياق', description: 'و', add: ['N1', 'N2', 'K99'], remove: [], joins: [], closed: false }] }, material);
    expect((result.learned[0].command as Record<string, unknown[]>).p_memory_ids).toEqual([]);
    expect(result.contexts).toEqual([]);
  });
  it('learns from what was heard as from what was written: no band refuses a fact, a person, an ending or a repetition', async () => {
    const material = await materialOf([unit(T1, 'أختي اتخرجت', { heardUnsurely: ['أختي'] }), unit(T2, 'أختي اتخرجت')], ['MEDIUM', 'LOW']);
    expect(reflectionData(material)).toContain('"heardUnsurely":["أختي"]');
    const other = { owner: 'OTHER' as const, personName: 'سارة' };
    const result = verify({ facts: [fact('N1', ['U1'], 'سارة اتخرجت', other), fact('N2', ['U1'], 'أنا مبسوط'), fact('N3', ['U2'], 'أنا فرحان')], knownChanges: [{ item: 'K1', change: 'ENDED', units: ['U1'], holdsAgain: false, correction: null }, { item: 'K3', change: 'STILL_TRUE', units: ['U1'], holdsAgain: false, correction: null }] }, material);
    const command = result.learned[0].command as Record<string, unknown[]>;
    expect([result.learned[0].turnId, command.p_contents, command.p_ended_memory_ids, command.p_reaffirmed_memory_ids]).toEqual([T1, ['سارة اتخرجت.', 'أنا مبسوط.'], [K1], [K3]]);
    expect([result.learned[1].turnId, (result.learned[1].command as Record<string, unknown[]>).p_contents]).toEqual([T2, ['أنا فرحان.']]);
  });
  it('corrects several records of one mistake with one fact, keeps the person, and points what is built on them at the new one', async () => {
    const raw = { ...RAW, known: [...RAW.known, known(randomUUID(), 'أختي سارة في كلية الطب.', { subject: 'OTHER', personName: 'سارة', personRelation: 'أختي' })] };
    const material = await materialOf([unit(T1, 'سارة في صيدلة مش طب')], undefined, raw);
    const correction = fact('', ['U1'], 'سارة بتدرس صيدلة', { owner: 'OTHER' });
    const result = verify({ knownChanges: [{ item: 'K2', change: 'CORRECTED', units: ['U1'], holdsAgain: false, correction }, { item: 'K4', change: 'CORRECTED', units: ['U1'], holdsAgain: false, correction }, { item: 'K1', change: 'CORRECTED', units: ['U1'], holdsAgain: false, correction }],
      facts: [fact('N1', ['U1'], 'سارة بتدرس صيدلة', { owner: 'OTHER', personName: 'سارة' })],
      note: [{ sentence: 'أخته في صيدلة.', rests: ['K2'] }] }, material);
    const command = result.learned[0].command as Record<string, any>;
    expect(command.p_correct_memory_ids).toEqual([K2]);
    expect(command.p_correct_person_names).toEqual([null]);
    expect(command.p_memory_ids).toEqual([]);
    expect(command.p_lineage.supersedes).toEqual([{ memoryId: command.p_correct_new_ids[0], targetIds: [material.known[3].memoryId] }]);
    expect(result.note).toEqual([{ sentence: 'أخته في صيدلة.', memoryIds: [command.p_correct_new_ids[0]], readingIds: [], unitIds: [] }]);
    // 0315: the correction of K1 names somebody else and does not say that K1 was filed wrongly: nothing is dropped and nothing is filed for her.
    expect([result.audit['known:OWNER'], result.audit['known:CORRECTED_APART'], (command as any).p_set_aside_ids, command.p_ended_memory_ids]).toEqual([undefined, 1, [K1], [material.known[3].memoryId]]);
  });
  describe('0315: whom a fact is about', () => {
    const change = (item: string, statement: string, more: object = {}, rest: object = {}) => ({ item, change: 'CORRECTED', units: ['U1'], holdsAgain: false, correction: { ...fact('', ['U1'], statement, more), wrongPerson: false, ...rest } });
    const run = async (...knownChanges: object[]) => { const material = await materialOf([unit(T1, 'مش أنا، دي أختي')]); const result = verify({ knownChanges: knownChanges as never }, material); return { material, result, command: result.learned[0]?.command as Record<string, any> }; };
    const SARA = { owner: 'OTHER' as const, personName: 'سارة', personRelation: 'أختي' };
    it('moves a fact filed under the wrong person, in both directions, only when she says so', async () => {
      const theirs = await run(change('K1', 'سارة ساكنة في طنطا', SARA, { wrongPerson: true }));
      expect([theirs.command.p_correct_memory_ids, theirs.command.p_correct_subjects, theirs.command.p_correct_person_names, theirs.command.p_correct_person_relations]).toEqual([[K1], ['OTHER'], ['سارة'], ['أختي']]);
      const own = await run(change('K2', 'أنا بدرس طب', {}, { wrongPerson: true }));
      expect([own.command.p_correct_memory_ids, own.command.p_correct_subjects, own.command.p_correct_person_names]).toEqual([[K2], ['SELF'], [null]]);
      const another = await run(change('K2', 'منى بتدرس طب', { owner: 'OTHER', personName: 'منى' }, { wrongPerson: true }));
      expect([another.command.p_correct_subjects, another.command.p_correct_person_names, another.command.p_correct_person_relations]).toEqual([['OTHER'], ['منى'], [null]]);
      const nobody = await run(change('K2', 'أختي سارة بتدرس طب', { owner: 'OTHER' }, { wrongPerson: true }));
      expect([nobody.command.p_correct_subjects, nobody.command.p_correct_person_names, nobody.command.p_correct_person_relations]).toEqual([['OTHER'], [null], [null]]);
      expect((await run(change('K1', 'أنا ساكن في المحلة'))).command.p_correct_subjects).toBeUndefined();
    });
    it('keeps the words when only the person was wrong', async () => {
      const said = await run(change('K2', 'أختي سارة بتدرس طب.', { owner: 'OTHER', personName: 'منى' }, { wrongPerson: true }));
      expect([said.command.p_correct_subjects, said.command.p_correct_person_names, said.result.audit['known:NO_CHANGE']]).toEqual([['OTHER'], ['منى'], undefined]);
      const unsaid = await run(change('K1', 'أنا ساكن في طنطا.', SARA));
      expect([unsaid.command.p_correct_subjects, unsaid.command.p_correct_person_names]).toEqual([['OTHER'], ['سارة']]);
      expect((await run(change('K1', 'أنا ساكن في طنطا.', {}, { wrongPerson: true }))).result.audit).toEqual({ 'known:NO_CHANGE': 1 });
    });
    it('without her saying so, drops nothing, moves nothing and calls nothing over', async () => {
      const { command, result } = await run(change('K1', 'سارة ساكنة في المحلة', SARA));
      expect([command.p_correct_memory_ids, command.p_ended_memory_ids, command.p_set_aside_ids, command.p_contents, command.p_subjects, command.p_person_names]).toEqual([[], [], [K1], ['سارة ساكنة في المحلة.'], ['OTHER'], ['سارة']]);
      expect(command.p_lineage.sources).toEqual([{ memoryId: command.p_memory_ids[0], turnIds: [], memoryIds: [K1] }]);
      expect(result.audit['known:CORRECTED_APART']).toBe(1);
      expect((await run(change('K1', 'حد ساكن في المحلة', { owner: 'UNCLEAR' }, { wrongPerson: true }))).result.audit['known:UNCERTAIN_OWNER']).toBe(1);
    });
  });
  it('0315: shows what an understanding rests on, for and against, as facts; what may not be given is not named', async () => {
    const raw = { ...RAW, readings: [{ ...RAW.readings[0], for: [K3, randomUUID()], against: [K1], corrected: [K1] }] };
    const source = (text: string) => JSON.parse(/<reflection_source>([\s\S]*)<\/reflection_source>/u.exec(text)?.[1] as string) as Record<string, any>;
    expect(source(reflectionData(await materialOf([unit(T1, 'أ')], undefined, raw))).readings).toEqual([{ ref: 'R1', standing: 'ACTIVE', statement: 'بيقلق من الانتظار.', for: ['K3'], against: ['K1'], corrected: ['K1'] }]);
    const barred = await reflectionMaterial(claimOf([unit(T1, 'أ')]), raw, async (kind, ids) => (kind === 'MEMORY' ? ids.filter((id) => id !== K1) : ids)) as ReflectionMaterial;
    expect(source(reflectionData(barred)).readings[0]).toEqual({ ref: 'R1', standing: 'ACTIVE', statement: 'بيقلق من الانتظار.', for: ['K2'] }); // (the third fact, now the second one shown)
    expect(source(reflectionData(barred)).known[1].text ?? source(reflectionData(barred)).known[1].content ?? source(reflectionData(barred)).known[1].statement).toBe('مستني رد الشركة.');
  });
  it.each([['ACTIVE', 'LESS_SURE', 'WEAK'], ['SUPPORTED', 'LESS_SURE', 'ACTIVE'], ['MIXED', 'LESS_SURE', 'WEAK'], ['SUPPORTED', 'WEAK', 'WEAK'], ['ACTIVE', 'WEAK', 'WEAK'], ['ACTIVE', 'STRONGER', 'SUPPORTED']])('0315: %s, said %s, is stored %s', async (status, standing, stored) => {
    const material = await materialOf([unit(T1, 'أ')], undefined, { ...RAW, readings: [{ ...RAW.readings[0], status }] });
    expect(verify({ readingMoves: [{ reading: 'R1', supports: [], contradicts: ['K1'], standing }] }, material).formation.moves).toEqual([expect.objectContaining({ readingId: R1, contradicting: [K1], standing: stored })]);
  });
  it('Stage 6A: what was over stays over when it is corrected, unless they mean it is so again; beside a record that was not over, it is not', async () => {
    const ended = (id: string, content: string) => ({ ...known(id, content), ended: true });
    const [e1, e2, live] = [randomUUID(), randomUUID(), randomUUID()];
    const raw = { ...RAW, known: [ended(e1, 'اشتغلت في بنك مصر سنتين.'), ended(e2, 'كنت بسكن في أسوان.'), known(live, 'كنت في أسوان زمان.')] };
    const material = await materialOf([unit(T1, 'أنا اشتغلت هناك تلات سنين')], undefined, raw);
    const held = (knownChanges: object[]) => (verify({ knownChanges: knownChanges as never }, material).learned[0].command as Record<string, any>).p_correct_holds_again;
    const change = (item: string, statement: string, holdsAgain: boolean) => ({ item, change: 'CORRECTED', units: ['U1'], holdsAgain, correction: fact('', ['U1'], statement) });
    expect(held([change('K1', 'اشتغلت في بنك مصر تلات سنين', false)])).toBeUndefined();
    expect(held([change('K1', 'بشتغل في بنك مصر', true)])).toEqual([e1]);
    expect(held([change('K2', 'كنت ساكن في الأقصر', false), change('K3', 'كنت ساكن في الأقصر', false)])).toEqual([e2]);
  });
  it('Stage 6A: sets aside and brings back what she judges so; what was asked for only on their own words', async () => {
    const [a1, o1, s1, g1] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    const raw = { ...RAW, known: [known(a1, 'عايزك تفتكر إن عندي حساسية بنسلين.', { asked: true }), known(o1, 'الشوربة كانت مالحة.'), known(s1, 'بيلعب شطرنج.', { setAside: true }), known(g1, 'بيحب القهوة.')] };
    const material = await materialOf([unit(T1, 'رجعت ألعب شطرنج'), unit(T2, 'تمام')], undefined, raw);
    const change = (item: string, kind: string, units: string[] = []) => ({ item, change: kind, units, holdsAgain: false, correction: null });
    expect(reflectionData(material)).toMatch(/"asked":true[\s\S]*"setAside":true/u);
    const result = verify({ knownChanges: [change('K1', 'SET_ASIDE'), change('K2', 'SET_ASIDE'), change('K2', 'SET_ASIDE'), change('K3', 'BROUGHT_BACK', ['U1']), change('K4', 'BROUGHT_BACK')] }, material);
    const [first, last] = result.learned.map((entry) => entry.command as Record<string, unknown>);
    expect([result.learned.map((entry) => entry.turnId), first.p_brought_back_ids, last.p_set_aside_ids]).toEqual([[T1, T2], [s1], [o1]]);
    expect(result.audit).toMatchObject({ 'known:SET_ASIDE': 1, 'known:BROUGHT_BACK': 1, 'known:NOT_FROM_THE_PERSON': 1, 'known:UNKNOWN_OR_REPEATED': 2 });
    expect((verify({ knownChanges: [change('K1', 'SET_ASIDE', ['U2'])] }, material).learned[0].command as Record<string, unknown>).p_set_aside_ids).toEqual([a1]);
    // An ending and a setting aside are two answers about one item; knowledge written again in the words of a set-aside item brings it back.
    const both = verify({ knownChanges: [change('K4', 'ENDED', ['U2']), change('K4', 'SET_ASIDE')], facts: [fact('N1', ['U1'], 'بيلعب شطرنج')] }, material);
    expect([both.learned[1].command, both.learned[0].command]).toMatchObject([{ p_ended_memory_ids: [g1], p_set_aside_ids: [g1] }, { p_memory_ids: [], p_reaffirmed_memory_ids: [s1], p_brought_back_ids: [s1] }]);
  });
  it('Stage 6A: keeps what they asked for, on a new fact and on a corrected one', async () => {
    const material = await materialOf([unit(T1, 'افتكر إن ميعاد الدكتور اتأجل'), unit(T2, 'وأنا في طنطا لحد الصيف')]);
    const result = verify({ facts: [fact('N1', ['U1'], 'ميعاد الدكتور اتأجل', { asked: true }), fact('N2', ['U2'], 'أنا مبسوط')],
      knownChanges: [{ item: 'K1', change: 'CORRECTED', units: ['U2'], holdsAgain: false, correction: fact('', ['U2'], 'ساكن في طنطا لحد الصيف', { asked: true }) }] }, material);
    const [first, last] = result.learned.map((entry) => entry.command as Record<string, any>);
    expect([first.p_asked_ids, last.p_asked_ids]).toEqual([first.p_memory_ids, last.p_correct_new_ids]);
  });
  it('Stage 6A, 0311: a sentence of the note may rest on their own words or ANDEEL\'s, never on withheld ones', async () => {
    const units = [unit(T1, 'مرهق جدا الأسبوع ده'), unit(T1, 'ارتاح', { speaker: 'ASSISTANT' }), unit(T2, 'سر', { withheld: true })];
    const material = await materialOf(units);
    const result = verify({ note: [{ sentence: 'مرهق الأسبوع ده.', rests: ['U1'] }, { sentence: 'قلت له يرتاح.', rests: ['U2'] }, { sentence: 'عنده سر.', rests: ['U3'] }] }, material);
    expect(result.note).toEqual([{ sentence: 'مرهق الأسبوع ده.', memoryIds: [], readingIds: [], unitIds: [units[0].cuId] }, { sentence: 'قلت له يرتاح.', memoryIds: [], readingIds: [], unitIds: [units[1].cuId] }]);
  });
  it('0311: a context may rest on ANDEEL\'s message; a fact, an ending, a correction or a Reading may not', async () => {
    const units = [unit(T1, 'مش عارف أنام'), unit(T1, 'جرب تقفل الموبايل بدري', { speaker: 'ASSISTANT' }), unit(T2, 'سر', { withheld: true })];
    const material = await materialOf(units);
    const result = verify({
      contexts: [{ context: null, name: 'النوم', description: 'اقترحت عليه يقفل الموبايل بدري.', add: ['U2', 'U3', 'B1'], remove: [], joins: [], closed: false }],
      facts: [fact('N1', ['U2'], 'بقفل الموبايل بدري')], readings: [{ ref: 'Q1', statement: 'بينام أحسن', supports: ['U2'], contradicts: [] }],
      knownChanges: [{ item: 'K1', change: 'ENDED', units: ['U2'], holdsAgain: false, correction: null }, { item: 'K3', change: 'CORRECTED', units: ['U2'], holdsAgain: false, correction: fact('x', ['U2'], 'الشركة ردت') }],
    }, material);
    expect(result.contexts.map((entry) => entry.add)).toEqual([[{ kind: 'UNIT', id: units[1].cuId }]]);
    expect(result.formation.readings).toEqual([]);
    const commands = JSON.stringify(result.learned);
    for (const words of ['بقفل الموبايل بدري', 'الشركة ردت', K1]) expect(commands).not.toContain(words);
  });
  it('0311: what is told of an item\'s days, what passed and what it replaced; earlier words of a context stand apart from its description', async () => {
    const raw = { ...RAW, known: [known(K1, 'العملية يوم ٣١.', { said: '2026-12-10', first: '2026-12-01', passed: true, before: { content: 'العملية يوم ٢٨.', said: '2026-12-01', until: '2026-12-10' } }),
      known(K2, 'كان ساكن في طنطا.', { ended: true, endLearned: '2026-12-20', first: '2026-12-01', before: { content: 'password: Zx9!kk21', said: null, until: '2026-12-02' } })],
      contexts: [{ id: C1, name: 'العملية', description: null, described: true, memoryIds: [K1], readingIds: [], threadIds: [], earlier: 'مستنيين العملية.', changedOn: '2026-12-20' }, { id: C2, name: 'البيت', description: 'ساكن مع أهله.', described: true, memoryIds: [K2], readingIds: [], threadIds: [], earlier: 'x', changedOn: null }] };
    const material = await materialOf([unit(T1, 'أ')], undefined, raw);
    const source = JSON.parse(/<reflection_source>([\s\S]*)<\/reflection_source>/u.exec(reflectionData(material))?.[1] as string) as Record<string, any>;
    expect(source.known[0]).toEqual({ ref: 'K1', content: 'العملية يوم ٣١.', about: 'USER', temporal: 'CURRENT', said: '2026-12-10', first: '2026-12-01', passed: true, before: { content: 'العملية يوم ٢٨.', said: '2026-12-01', until: '2026-12-10' } });
    expect(source.known[1]).toEqual({ ref: 'K2', content: 'كان ساكن في طنطا.', about: 'USER', temporal: 'CURRENT', said: '2026-12-01', ended: true, endLearned: '2026-12-20' });
    expect(source.contexts).toEqual([{ ref: 'C1', name: 'العملية', described: false, earlier: { until: '2026-12-20', description: 'مستنيين العملية.' }, holds: ['K1'] }, { ref: 'C2', name: 'البيت', description: 'ساكن مع أهله.', holds: ['K2'] }]);
    // The same words again are said now: a new item, never the passed one stated anew.
    const result = verify({ facts: [fact('N1', ['U1'], 'العملية يوم ٣١.')] }, material);
    expect(result.audit).toMatchObject({ 'fact:KEPT': 1 });
  });
  it('a fact already known is said again, never stored twice', async () => {
    const material = await materialOf([unit(T1, 'أنا ساكن في طنطا')]);
    const result = verify({ facts: [fact('N1', ['U1'], 'أنا ساكن في طنطا'), fact('N2', ['U1'], 'أنا ساكن في طنطا.')], contexts: [{ context: 'C2', name: null, description: 'بيته في طنطا.', add: ['N1'], remove: [], joins: ['C1', 'C2', 'C9'], closed: false }] }, material);
    const command = result.learned[0].command as Record<string, unknown[]>;
    expect([command.p_memory_ids, command.p_reaffirmed_memory_ids]).toEqual([[], [K1]]);
    expect(result.contexts).toEqual([{ id: C2, created: false, name: null, description: 'بيته في طنطا.', closed: false, add: [{ kind: 'MEMORY', id: K1 }], remove: [], joins: [C1] }]);
  });
  it('a reading rests on what they told, about themselves or about someone in their life, never on a fact of an unknown subject; new facts and readings can be pointed at by the rest', async () => {
    const material = await materialOf([unit(T1, 'الرد اتأخر وأنا مش عارف أنام')]);
    const result = verify({ facts: [fact('N1', ['U1'], 'مش عارف أنام من القلق'), fact('N2', ['U1'], 'سارة قلقانة', { owner: 'OTHER', personName: 'سارة' })],
      readings: [{ ref: 'Q1', statement: 'الانتظار بيأثر على نومه.', supports: ['N1', 'K3', 'N2'], contradicts: [] }, { ref: 'Q2', statement: 'على حد تاني بس.', supports: ['N2', 'K2'], contradicts: [] }],
      readingMoves: [{ reading: 'R1', supports: ['N1', 'K3'], contradicts: [], standing: 'STRONGER' }], matters: [{ item: 'K3', state: 'RESOLVED' }, { item: 'N1', state: 'OPEN' }],
      contexts: [{ context: null, name: 'الانتظار', description: 'مستني ومش بينام.', add: ['Q1', 'N1', 'T1', 'Q2'], remove: [], joins: [], closed: false }],
      note: [{ sentence: 'مش بينام كويس.', rests: ['Q1', 'N1'] }, { sentence: 'من غير أساس.', rests: ['K99', 'T1'] }] }, material);
    const [id, other] = (result.learned[0].command as Record<string, string[]>).p_memory_ids;
    expect(result.formation.readings).toEqual([expect.objectContaining({ statement: 'الانتظار بيأثر على نومه.', supporting: [id, K3, other] }), expect.objectContaining({ statement: 'على حد تاني بس.', supporting: [other, K2] })]);
    const unknown = await materialOf([unit(T1, 'أ')], undefined, { ...RAW, known: [known(K1, 'ساكن في طنطا.', { subject: 'UNATTRIBUTED' })] });
    expect(verify({ readings: [{ ref: 'Q1', statement: 'فهم', supports: ['K1'], contradicts: [] }] }, unknown).formation.readings).toEqual([]);
    expect(result.formation.moves).toEqual([{ readingId: R1, expectedVersion: 3, supporting: [id], contradicting: [], standing: 'SUPPORTED' }]);
    expect([result.formation.pendingResolved, result.formation.pendingOpen]).toEqual([[K3], [id]]);
    const q1 = result.formation.readings[0].id;
    expect(result.contexts[0].add).toEqual([{ kind: 'READING', id: q1 }, { kind: 'MEMORY', id }, { kind: 'THREAD', id: TH1 }, { kind: 'READING', id: result.formation.readings[1].id }]);
    expect(result.note).toEqual([{ sentence: 'مش بينام كويس.', memoryIds: [id], readingIds: [q1], unitIds: [] }]);
  });
  it('a sensitive matter nobody stated is not written into a context or the note, and a secret is written nowhere', async () => {
    const material = await materialOf([unit(T1, 'تعبان شوية')]);
    const result = verify({ facts: [fact('N1', ['U1'], 'password: Zx9!kk21')], contexts: [{ context: 'C1', name: null, description: 'عنده اكتئاب.', add: [], remove: [], joins: [], closed: false }], note: [{ sentence: 'مريض اكتئاب.', rests: ['K1'] }] }, material);
    expect(result.audit['fact:SENSITIVE_DATA']).toBe(1);
    expect([result.contexts[0].description, result.note]).toEqual([null, null]);
  });
  it('an understanding refused for a sensitive matter nobody stated is counted (QAN-BL-INTEL-22)', async () => {
    const material = await materialOf([unit(T1, 'تعبان شوية')]);
    const answer = (statement: string) => verify({ facts: [fact('N1', ['U1'], 'تعبان شوية')], readings: [{ ref: 'Q1', statement, supports: ['N1'], contradicts: [] }] }, material);
    const refused = answer('عنده اكتئاب.');
    expect([refused.formation.readings, refused.audit['reading:SENSITIVE_NOT_STATED']]).toEqual([[], 1]);
    const kept = answer('الأيام دي مرهقة له.');
    expect([kept.formation.readings.length, kept.audit['reading:SENSITIVE_NOT_STATED']]).toEqual([1, undefined]);
  });
  it('keeps the topic changes by identity, for their own writers', async () => {
    const material = await materialOf([unit(T1, 'كلام', { threadId: TH1 }), unit(T2, 'سر', { withheld: true })]);
    const [u1, u2] = material.units;
    const evidence = [{ unit: 'U1', owner: 'STATED' }, { unit: 'U2', owner: 'STATED' }, { unit: 'B1', owner: 'STATED' }];
    const result = verify({ topics: [{ topic: 'T1', name: null, gist: 'وصف', relations: [{ topic: 'T2', relation: 'RELATED' }], evidence }, { topic: 'T9', name: null, gist: 'x', relations: [], evidence }],
      reattributions: [{ unit: 'U1', to: 'NONE', evidence }, { unit: 'U2', to: 'T2', evidence }], topicActs: [{ act: 'JOIN', topic: 'T1', other: 'T2', units: [], name: null, gist: null, evidence }] }, material);
    expect(result.topics).toEqual({ topics: [{ thread: TH1, name: null, gist: 'وصف', relations: [{ thread: TH2, relation: 'RELATED' }], evidence: [{ cu: u1.cuId, owner: 'STATED' }] }],
      reattributions: [{ cu: u1.cuId, to: null, evidence: [{ cu: u1.cuId, owner: 'STATED' }] }], openMatters: [], acts: [{ act: 'JOIN', thread: TH1, other: TH2, cus: [], name: null, gist: null, evidence: [{ cu: u1.cuId, owner: 'STATED' }] }] });
    expect(JSON.stringify(result.topics)).not.toContain(u2.cuId);
    expect(verify({}, material).topics).toBeNull();
  });
});

describe('INTEL-52 (i): a new fact may rest on a new fact listed before it', () => {
  type Stored = { turnId: string; id: string; says: string; turnIds: string[]; memoryIds: string[] };
  const storedOf = (result: { learned: readonly { turnId: string; command: Record<string, unknown> }[] }): Stored[] => result.learned.flatMap(({ turnId, command }) => {
    const sources = (command.p_lineage as { sources: { memoryId: string; turnIds: string[]; memoryIds: string[] }[] }).sources;
    return (command.p_memory_ids as string[]).map((id, at) => { const cited = sources.find((entry) => entry.memoryId === id); return { turnId, id, says: (command.p_contents as string[])[at], turnIds: cited?.turnIds ?? [], memoryIds: cited?.memoryIds ?? [] }; }); });
  const two = () => materialOf([unit(T1, 'سلفني فلوس'), unit(T1, 'رد', { speaker: 'ASSISTANT' }), unit(T2, 'ومش عارف أرجعهم')]);

  it('keeps it, every link of a chain and the understanding that rests on both', async () => {
    const result = verify({ facts: [fact('N1', ['U1'], 'أبوه سلفه'), fact('N2', ['U3'], 'مش عارف يرجعهم', { from: ['N1'] }), fact('N3', ['U3'], 'شايل الهم', { from: ['N2', 'K1', 'U1'] })],
      readings: [{ ref: 'Q1', statement: 'الدين تقيل عليه.', supports: ['N1', 'N2', 'N3'], contradicts: [] }] }, await two());
    const [one, second, third] = storedOf(result);
    expect([one, second, third].map((entry) => entry.turnId)).toEqual([T1, T2, T2]);
    expect([one.memoryIds, second.memoryIds, third.memoryIds.sort(), third.turnIds]).toEqual([[], [one.id], [K1, second.id].sort(), [T1]]);
    expect(result.formation.readings[0].supporting).toEqual([one.id, second.id, third.id]);
    expect([result.restingOnNew, result.audit['fact:EVIDENCE_UNKNOWN']]).toEqual([2, undefined]);
  });
  it('is never learned before what it rests on, and its own message stays its source', async () => {
    const [one, second] = storedOf(verify({ facts: [fact('N1', ['U3'], 'مش عارف يرجعهم'), fact('N2', ['U1'], 'أبوه سلفه', { from: ['N1'] })] }, await two()));
    expect([one.turnId, second.turnId, second.turnIds, second.memoryIds]).toEqual([T2, T2, [T1], [one.id]]);
  });
  it('is not given another day, or a surer hearing, than its own message had', async () => {
    const answer = { facts: [fact('N1', ['U2'], 'التانية'), fact('N2', ['U1'], 'الأولى', { from: ['N1'] })] };
    const over = async (first: object, second: object) => (await reflectionMaterial({ turns: [{ turnId: T1, said: '2026-12-23T10:00', channel: 'TEXT', band: null, ...first }, { turnId: T2, said: '2026-12-23T10:01', channel: 'TEXT', band: null, ...second }],
      units: [unit(T1, 'أ'), unit(T2, 'ب')], before: [] }, RAW, all)) as ReflectionMaterial;
    for (const [first, second, kept] of [[{ said: '2026-12-22T23:50' }, {}, 1], [{ channel: 'VOICE', band: 'LOW' }, {}, 1], [{ channel: 'VOICE', band: 'LOW' }, { channel: 'VOICE', band: 'HIGH' }, 1], [{}, { channel: 'VOICE', band: 'HIGH' }, 2], [{}, {}, 2]] as const) {
      const result = verify(answer, await over(first, second));
      expect([storedOf(result).length, result.audit['fact:RESTS_ON_A_LATER_MESSAGE'] ?? 0]).toEqual([kept, 2 - kept]);
    }
  });
  it('a later one, itself, a circle, an unknown one and a refused one are still nothing to rest on', async () => {
    const result = verify({ facts: [fact('N1', ['U1'], 'أول', { from: ['N2'] }), fact('N2', ['U3'], 'تاني', { from: ['N1'] }), fact('N3', ['U3'], 'نفسه', { from: ['N3'] }), fact('N4', ['U3'], 'مجهول', { from: ['N9'] }),
      fact('N5', ['U2'], 'كلام أنديل'), fact('N6', ['U3'], 'على مرفوض', { from: ['N5'] }), fact('N7', ['U1'], 'سليم')] }, await two());
    expect(storedOf(result).map((entry) => entry.says)).toEqual(['سليم.']);
    expect([result.audit['fact:EVIDENCE_UNKNOWN'], result.audit['fact:NOT_FROM_THE_PERSON']]).toEqual([5, 1]);
  });
  it('withheld words reach nothing through a chain, and a link gives no fact a message of its own', async () => {
    const material = await materialOf([unit(T1, 'سر', { withheld: true }), unit(T2, 'كلام')]);
    expect(storedOf(verify({ facts: [fact('N1', ['U1'], 'السر'), fact('N2', ['U2'], 'على السر', { from: ['N1'] }), fact('N3', ['U2'], 'سليم'), fact('N4', [], 'من غير رسالة', { from: ['N3'] })] }, material)).map((entry) => entry.says)).toEqual(['سليم.']);
  });
  it('rests on the item itself when the one it names repeats what is known, was written twice, or was just put right', async () => {
    const [known1] = storedOf(verify({ facts: [fact('N1', ['U1'], 'أنا ساكن في طنطا'), fact('N2', ['U3'], 'البيت بعيد', { from: ['N1'] })] }, await two()));
    expect([known1.says, known1.memoryIds]).toEqual(['البيت بعيد.', [K1]]);
    const twice = storedOf(verify({ facts: [fact('N1', ['U1'], 'أبوه سلفه'), fact('N2', ['U3'], 'أبوه سلفه', { from: ['N1'] }), fact('N3', ['U3'], 'شايل الهم', { from: ['N2'] })] }, await two()));
    expect([twice.map((entry) => entry.says), twice[1].memoryIds]).toEqual([['أبوه سلفه.', 'شايل الهم.'], [twice[0].id]]);
    const { ref: _ref, ...right } = fact('', ['U3'], 'أنا ساكن في المحلة');
    const put = verify({ knownChanges: [{ item: 'K1', change: 'CORRECTED', units: ['U3'], correction: right }] as never, facts: [fact('N1', ['U1'], 'أنا ساكن في المحلة'), fact('N2', ['U1'], 'البيت بعيد', { from: ['N1'] })] }, await two());
    expect(put.learned.map((entry) => entry.turnId)).toEqual([T2]);
    expect(storedOf(put)[0].memoryIds).toEqual([(put.learned[0].command.p_correct_new_ids as string[])[0]]);
  });
});

describe('ISR-01 Stage 5: one reflection, worked to its end', () => {
  const STRETCH = { kind: 'STRETCH', reflectionId: randomUUID(), attempt: 1, userId: USER, sessionId: SESSION, epoch: 4, ...claimOf([unit(T1, 'اتقبلت في الشغل')]) };
  const run = (over: { claim?: unknown; answer?: string | Error; epoch?: number; permit?: boolean; complete?: string; refuse?: unknown[] }) => {
    const [refuse, audits] = [[...(over.refuse ?? [])], [] as Record<string, number>[]];
    const calls: { name: string; body: Record<string, unknown> }[] = [];
    const asked = jest.fn(async () => { if (over.answer instanceof Error) throw over.answer; return { content: over.answer ?? JSON.stringify({ ...NOTHING, facts: [fact('N1', ['U1'], 'اتقبلت في الشغل')] }) }; });
    const deps = {
      rpc: async (name: string, body: Record<string, unknown>) => { calls.push({ name, body });
        if (name === 'server_complete_reflection_v1' && refuse.length > 0) throw refuse.shift();
        return name === 'server_claim_reflection_v1' ? (over.claim === undefined ? STRETCH : over.claim) : name === 'server_reflection_material_v1' ? RAW : name === 'server_complete_reflection_v1' ? over.complete ?? 'COMPLETED' : null; },
      gate: { begin: async () => ({ permitted: true, epoch: over.epoch ?? 4 }), usable: all, waiting: async () => [] },
      permits: { acquire: async () => (over.permit === false ? null : { release: async () => undefined }) },
      client: () => ({ complete: asked }), topics: {}, observe: (_result: string, audit: Record<string, number>) => audits.push(audit),
    } as unknown as ReflectionDeps;
    return { calls, asked, audits, result: reflectOnce(deps) };
  };
  it('asks once and commits everything in one call', async () => {
    const { calls, asked, result } = run({});
    expect(await result).toBe('LEARNED');
    expect(asked).toHaveBeenCalledTimes(1);
    expect(calls.map((call) => call.name)).toEqual(['server_claim_reflection_v1', 'server_reflection_material_v1', 'server_complete_reflection_v1']);
    expect((calls[2].body.p_learned as unknown[]).length).toBe(1);
    expect(asked.mock.calls[0]).toEqual([expect.objectContaining({ maxTokens: REFLECTION_POLICY.maxOutputTokens }), expect.objectContaining({ maxRetries: 0 })]);
  });
  it('without consent, or a free place, nothing is asked and the stretch is free again', async () => {
    for (const over of [{ epoch: 5 }, { permit: false }]) {
      const { calls, asked, result } = run(over);
      expect(await result).toBe('NOT_NOW');
      expect(asked).not.toHaveBeenCalled();
      expect(calls[1].name).toBe('server_release_reflection_v1');
    }
  });
  it('an answer that did not come back whole writes nothing and leaves the stretch to its lease', async () => {
    for (const answer of ['{"facts": [', new Error('timeout')]) {
      const { calls, result } = run({ answer });
      expect(await result).toBe('LEFT_FOR_RETRY');
      expect(calls.map((call) => call.name)).not.toContain('server_complete_reflection_v1');
    }
  });
  it('INTEL-52 (i): only when the database holds no such source, the same answer is saved once more with nothing resting on a new fact', async () => {
    const refusal = (message = 'CAPTURE_SOURCE_UNAVAILABLE', code = '22023', status = 400) => new DataApiError(status, { databaseCode: code, databaseMessage: message });
    const linked = JSON.stringify({ ...NOTHING, facts: [fact('N1', ['U1'], 'اتقبلت في الشغل'), fact('N2', ['U1'], 'هيبدأ قريب', { from: ['N1'] }), fact('N3', ['U1'], 'مبسوط')], readings: [{ ref: 'Q1', statement: 'فرحان بالشغل.', supports: ['N2', 'N3'], contradicts: [] }] });
    const completes = (calls: { name: string; body: Record<string, any> }[]) => calls.filter((call) => call.name === 'server_complete_reflection_v1').map((call) => call.body);
    const once = run({ answer: linked, refuse: [refusal()] });
    expect(await once.result).toBe('LEARNED');
    expect(once.asked).toHaveBeenCalledTimes(1);
    const [whole, plain] = completes(once.calls);
    expect([whole.p_learned[0].command.p_contents.length, plain.p_learned[0].command.p_contents]).toEqual([3, ['اتقبلت في الشغل.', 'مبسوط.']]);
    expect(plain.p_formation.readings[0].supporting).toEqual([plain.p_learned[0].command.p_memory_ids[1]]);
    expect(once.audits.at(-1)).toMatchObject({ 'partly:SAVED_WITHOUT_NEW_SOURCES': 1, 'partly:FACTS_LOST': 1, 'partly:READINGS_LOST': 0, 'partly:SUPPORTS_LOST': 1, 'fact:EVIDENCE_UNKNOWN': 1 });
    const twice = run({ answer: linked, refuse: [refusal(), refusal()] });
    expect([await twice.result, completes(twice.calls).length, twice.asked.mock.calls.length]).toEqual(['LEFT_FOR_RETRY', 2, 1]);
    for (const other of [refusal('COGNITION_WRITE_FENCED'), refusal('CAPTURE_SOURCE_UNAVAILABLE', '42501'), refusal('CAPTURE_SOURCE_UNAVAILABLE', '22023', 503), refusal('REFLECTION_NOT_YOURS', '42501'), new Error('CAPTURE_SOURCE_UNAVAILABLE'), new Error('timeout')]) {
      const { calls, result } = run({ answer: linked, refuse: [other] });
      expect([await result, completes(calls).length]).toEqual(['LEFT_FOR_RETRY', 1]);
    }
    // What would be dropped is all that cites something known from before: that may be what is missing (a deletion), so it is not tried.
    const known3 = JSON.stringify({ ...NOTHING, facts: [fact('N1', ['U1'], 'اتقبلت في الشغل'), fact('N2', ['U1'], 'هيبدأ قريب', { from: ['N1', 'K3'] })] });
    const deleted = run({ answer: known3, refuse: [refusal()] });
    expect([await deleted.result, completes(deleted.calls).length]).toEqual(['LEFT_FOR_RETRY', 1]);
    const unlinked = run({ refuse: [refusal()] }); // nothing rested on a new fact: saving again would only fail again
    expect([await unlinked.result, completes(unlinked.calls).length]).toEqual(['LEFT_FOR_RETRY', 1]);
  });
  it('says what the database answered', async () => {
    expect(await run({ complete: 'DISCARDED' }).result).toBe('DISCARDED');
    expect(await run({ complete: 'NO_OP' }).result).toBe('LOST');
    expect(await run({ claim: null }).result).toBe('NONE');
  });
});

describe('ISR-01 Stage 6B: what she means to come back to', () => {
  const [I1, I2] = [randomUUID(), randomUUID()];
  const waiting = (id: string, more: object = {}) => ({ id, about: 'عايز أسأله عن الشركة', from: '2026-12-25T19:00', until: '2026-12-26T21:00', passed: false, memoryIds: [K3], readingIds: [], contextIds: [C1], ...more });
  const asked = (more: object = {}) => ({ ...RAW, comeBack: { now: '2026-12-23T14:00', less: false, waiting: [waiting(I1), waiting(I2, { passed: true, from: '2026-12-20T10:00', until: '2026-12-21T10:00' })], ...more } });
  const entry = (more: object = {}) => ({ intention: null, about: 'أبارك له', rests: ['U1'], from: '2026-12-24T18:00', until: '2026-12-25', letGo: false, ...more });
  const units = () => [unit(T1, 'هاروح بكرة'), unit(T1, 'رد', { speaker: 'ASSISTANT' })];

  it('is asked only of someone who chose it, on their own clock; to everybody else the request is word for word what it was', async () => {
    const without = reflectionRequest(await materialOf(units()));
    const withIt = reflectionRequest(await materialOf(units(), undefined, asked()));
    expect(without.instructions).not.toContain('comeBack');
    expect(without.data).not.toContain('comeBack');
    expect((without.schema as { required: string[] }).required).not.toContain('comeBack');
    expect((withIt.schema as { required: string[] }).required).toContain('comeBack');
    expect(withIt.instructions.replace(/comeBack: you can go to them.*?letGo is true to let it go\. /u, '')).toBe(without.instructions);
    const source = JSON.parse(/<reflection_source>([\s\S]*)<\/reflection_source>/u.exec(withIt.data)?.[1] as string) as Record<string, any>;
    expect(source.comeBack).toEqual({ now: 'Wednesday 2026-12-23T14:00', waiting: [{ ref: 'I1', about: 'عايز أسأله عن الشركة', from: '2026-12-25T19:00', until: '2026-12-26T21:00', rests: ['K3', 'C1'] },
      { ref: 'I2', about: 'عايز أسأله عن الشركة', from: '2026-12-20T10:00', until: '2026-12-21T10:00', passed: true, rests: ['K3', 'C1'] }] });
    for (const id of [I1, I2, K3, C1]) expect(withIt.data).not.toContain(id);
    expect(reflectionRequest(await materialOf(units(), undefined, asked({ less: true }))).data).toContain('less often');
  });
  it('a new one always says when; with something waiting, one is named by its number, and null there is what stands', async () => {
    type Part = Record<string, unknown> & { properties: Record<string, object>; anyOf: { properties: Record<string, object> }[] };
    const entryOf = async (more: object) => (reflectionRequest(await materialOf(units(), undefined, asked(more))).schema as { properties: { comeBack: { items: Part } } }).properties.comeBack.items;
    const none = await entryOf({ waiting: [] });
    expect(none.properties).toMatchObject({ intention: { type: 'null' }, from: { type: 'string' }, until: { type: 'string' } });
    const [fresh, held] = (await entryOf({})).anyOf;
    expect(fresh).toEqual(none);
    expect(held.properties).toMatchObject({ intention: { pattern: '^I[0-9]{1,4}$' }, until: { anyOf: [{ type: 'string' }, { type: 'null' }] } });
  });
  it('says nothing to her of how often a reason occurs, of kinds, or of when silence is better (CA-S6B-01)', async () => {
    const { instructions } = reflectionRequest(await materialOf(units(), undefined, asked()));
    const part = /comeBack: you can go to them.*?letGo is true to let it go\./u.exec(instructions)?.[0] ?? '';
    expect(part).toContain('It may come from this conversation or from anything you know of them');
    expect(part).not.toMatch(/most conversations|usually|rarely|often|seldom|only when|important|urgent|prefer/iu);
  });
  it('keeps what she forms from anything she knows, and refuses only what cannot be read, is over or rests on nothing', async () => {
    const material = await materialOf(units(), undefined, asked());
    const { comeBack, audit } = verify({ comeBack: [entry(), entry({ rests: ['K2'] }), entry({ rests: ['R1', 'C1'] }), entry({ from: 'بكرة' }), entry({ from: '2026-12-25T19:00', until: '2026-12-24' }),
      entry({ from: '2026-12-20', until: '2026-12-22' }), entry({ rests: ['K99'] }), entry({ rests: ['U2'] }), entry({ about: null }), entry({ about: 'password: Zx9!kk21' }), entry({ intention: 'I9', from: null }), entry({ intention: 'I9', letGo: true }), entry({ intention: 'أبارك' })] }, material);
    expect(comeBack?.form.map(({ id, ...rest }) => rest)).toEqual([
      { about: 'أبارك له', from: '2026-12-24T18:00', until: '2026-12-25', memoryIds: [], readingIds: [], contextIds: [], unitIds: [material.units[0].cuId] },
      { about: 'أبارك له', from: '2026-12-24T18:00', until: '2026-12-25', memoryIds: [K2], readingIds: [], contextIds: [], unitIds: [] },
      { about: 'أبارك له', from: '2026-12-24T18:00', until: '2026-12-25', memoryIds: [], readingIds: [R1], contextIds: [C1], unitIds: [] },
      { about: 'أبارك له', from: '2026-12-24T18:00', until: '2026-12-25', memoryIds: [], readingIds: [], contextIds: [], unitIds: [material.units[0].cuId] }]);
    expect(audit).toMatchObject({ 'comeBack:FORMED': 4, 'comeBack:MOMENT': 3, 'comeBack:RESTS_ON_NOTHING': 2, 'comeBack:WORDLESS': 2, 'comeBack:UNKNOWN_OR_REPEATED': 2 });
  });
  it('changes, moves, lets go; silence keeps; what went by is seen once and may be meant anew', async () => {
    const material = await materialOf(units(), undefined, asked());
    const moved = verify({ comeBack: [entry({ intention: 'I1', about: null, rests: [], from: '2026-12-25T20:00', until: null }), entry({ intention: 'I2', about: null, rests: [], from: '2026-12-24', until: '2026-12-24' })] }, material).comeBack;
    expect(moved?.change).toEqual([{ id: I1, about: null, from: '2026-12-25T20:00', until: null, memoryIds: [], readingIds: [], contextIds: [], unitIds: [] }]);
    expect(moved?.form).toMatchObject([{ about: 'عايز أسأله عن الشركة', from: '2026-12-24', memoryIds: [K3] }]);
    expect(moved?.form[0].id).not.toBe(I2);
    expect(moved?.seen).toEqual([I2]);
    expect(verify({ comeBack: [entry({ intention: 'I1', letGo: true })] }, material).comeBack).toEqual({ form: [], change: [], letGo: [I1], seen: [I2] });
    expect(verify({ comeBack: [] }, material).comeBack).toEqual({ form: [], change: [], letGo: [], seen: [I2] });
    expect(verify({ comeBack: [entry()] }, await materialOf(units())).comeBack).toBeNull();
  });
  it('an answer without the part that was asked for is not whole', () => {
    expect(readReflection(JSON.stringify(NOTHING), true)).toBeNull();
    expect(readReflection(JSON.stringify({ ...NOTHING, comeBack: [] }), true)).not.toBeNull();
  });
});
