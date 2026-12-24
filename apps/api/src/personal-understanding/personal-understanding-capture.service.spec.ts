import { FakePersonalUnderstandingCaptureProvider } from './fake-personal-understanding-capture.provider';
import { capturableMessage, PersonalUnderstandingCaptureService } from './personal-understanding-capture.service';
import { captureLineage, MAX_UNDERSTANDING_MESSAGE_CHARS } from './personal-understanding.types';
import type { UnderstandingFactProposalV3 } from './personal-understanding.types';

const NOW = new Date('2026-10-24T10:00:00.000Z');
const context = { executionId: 'e', sourceTurnId: 't', userId: 'u' } as never;
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const fact = (span: string, overrides: Partial<UnderstandingFactProposalV3> = {}): UnderstandingFactProposalV3 => ({
  statement: span, span, from: [], owner: 'SELF', ownerBasis: 'IN_SPAN', evidence: null, personName: null, personRelation: null, polarity: 'AFFIRMED', modality: 'STATED',
  temporal: 'CURRENT', type: 'PERSONAL_FACT', slot: null, importance: 'USEFUL', days: null, keys: [], ...overrides,
});
type Known = { memoryId: string; type: string; content: string; subject: 'SELF' | 'OTHER' | 'UNATTRIBUTED'; personName: string | null;
  personRelation: string | null; temporal: string | null; ended: boolean; terms: string[] };
const known = (n: number, content: string, overrides: Partial<Known> = {}): Known => ({
  memoryId: ID(n), type: 'PERSONAL_FACT', content, subject: 'SELF', personName: null, personRelation: null, temporal: 'CURRENT', ended: false, terms: [], ...overrides,
});

function setup(backlog: Array<{ memoryId: string; type: never; content: string }> = [], current: Array<{ id?: string; subject?: string | null; type: string; content: string }> = [],
  knownItems: Known[] = [], turns: Array<{ role: 'USER' | 'ASSISTANT'; content: string }> = [],
  executed: { memoryCommand: string | null; preferenceChanged: boolean; readEpoch?: number } = { memoryCommand: null, preferenceChanged: false }, supplied = jest.fn().mockResolvedValue([])) {
  const data = {
    listUnindexedMemories: jest.fn().mockResolvedValue(backlog), listCaptureScreenMemories: jest.fn().mockResolvedValue(current),
    listKnownMemories: jest.fn().mockResolvedValue(knownItems), listRecentTurns: jest.fn().mockResolvedValue(turns),
    readTurnCommands: jest.fn().mockResolvedValue(executed), readTurnMemorySupply: supplied,
  };
  const provider = new FakePersonalUnderstandingCaptureProvider();
  return { data, provider, service: new PersonalUnderstandingCaptureService(data as never, provider) };
}

// A message that is never sent to a provider (it carries a secret): the service's "no capturable message" cases.
const NOT_SENT = 'كلمة السر بتاعتي 1234';

describe('S8A-03 capture pre-screen (Open Understanding: no first-person word list)', () => {
  it.each([
    ['أنا ساكن في المعادي وبشتغل مهندس', true],
    ['I moved to Alexandria last month', true],
    // Amendment §10: the message is read whatever its wording; the semantic verifier decides what is kept and whose it is.
    ['ازيك عامل ايه النهارده', true],
    ['يعمل أخي ممرضًا في مستشفى حكومي', true],
    ['وسلمى بقت مدرسة إنجليزي', true],
    // PO 2026-12-22 (constraint 4): a message the foreground acts on as a command is read too - it can carry knowledge beside it.
    ['انسى إني ساكن في المعادي', true],
    ['كلمة السر بتاعتي 1234', false], // a secret is never sent to a provider
    // Knowledge Integrity directive §4: no minimum length - a one-word answer can carry knowledge; that is the model's reading.
    ['أنا', true],
    ['اه', true],
    ['   ', false],
    // PO 2026-12-22 (constraint 5): a long message is read whole, up to what the product itself accepts as one message.
    [`أنا ${'ا'.repeat(1_500)}`, true],
    ['ا'.repeat(MAX_UNDERSTANDING_MESSAGE_CHARS), true],
    ['ا'.repeat(MAX_UNDERSTANDING_MESSAGE_CHARS + 1), false],
  ])('%s -> %s', (message, sent) => {
    expect(capturableMessage(message) !== null).toBe(sent);
  });

  it('the bound of one message is the product\'s own (a typed message and a voice transcript: 20,000 characters)', () => {
    expect(MAX_UNDERSTANDING_MESSAGE_CHARS).toBe(20_000);
  });

  // PO 2026-12-22 (constraint 4): what looks like a command is read like everything else; ISR-01 Stage 5 (R-6): whether one
  // was executed is never read from the wording (see the executed-command tests below).
  it.each(['أنا مش بدخن خالص، ومش متجوز', 'لا، مش ساكن في أكتوبر، ساكن في طنطا', 'انسى إني مش بدخن', 'افتكر إني مش متجوز', "I'm not a teacher, I'm a nurse"])('%s -> read', (message) => {
    expect(capturableMessage(message)).not.toBeNull();
  });
});

describe('PersonalUnderstandingCaptureService (S8A-03 capture schema v3)', () => {
  it('plans nothing - no claim, no call - when there is no capturable message and every Memory is indexed', async () => {
    const { service, data } = setup();
    await expect(service.prepare(context, NOT_SENT, NOW)).resolves.toBeUndefined();
    expect(data.listUnindexedMemories).toHaveBeenCalledWith(context, 4);
    expect(data.listCaptureScreenMemories).not.toHaveBeenCalled();
    expect(data.listKnownMemories).not.toHaveBeenCalled();
    expect(data.listRecentTurns).not.toHaveBeenCalled();
  });

  it('plans backfill alone with opaque handles, never sending a secret-bearing Memory, and reads nothing else', async () => {
    const { service, data } = setup([
      { memoryId: ID(1), type: 'PERSONAL_FACT' as never, content: 'بشتغل مهندس.' },
      { memoryId: ID(2), type: 'PERSONAL_FACT' as never, content: 'رقم الحساب 1234.' },
      { memoryId: ID(3), type: 'GOAL' as never, content: 'عايز أتعلم ألماني.' },
    ]);
    const plan = await service.prepare(context, NOT_SENT, NOW);
    expect(plan).toEqual({ message: null, current: [], known: [], recentTurns: [], backlog: [
      { handle: 'm1', memoryId: ID(1), type: 'PERSONAL_FACT', content: 'بشتغل مهندس.' },
      { handle: 'm2', memoryId: ID(3), type: 'GOAL', content: 'عايز أتعلم ألماني.' },
    ], settle: [{ memoryId: ID(2), slot: null, temporal: 'CURRENT', terms: [] }] });
    expect(data.listCaptureScreenMemories).not.toHaveBeenCalled();
    expect(data.listKnownMemories).not.toHaveBeenCalled();
    expect(data.listRecentTurns).not.toHaveBeenCalled();
  });

  // CP2 R3: four Memories that may never reach the provider must not hold the bounded backfill window forever.
  describe('R3 - unsendable Memories never starve the backfill', () => {
    // Longer than any Memory can be written: the one length that is not sent (0291: a long Memory is sent whole).
    const long = `أنا ${'ب'.repeat(20_100)} بحب القهوة.`;
    const unsendable = [
      { memoryId: ID(1), type: 'PERSONAL_FACT' as never, content: long },
      { memoryId: ID(2), type: 'PERSONAL_FACT' as never, content: 'رقم الحساب 1234.' },
      { memoryId: ID(3), type: 'PERSONAL_FACT' as never, content: `${long} تاني` },
      { memoryId: ID(4), type: 'PERSONAL_FACT' as never, content: 'كلمة السر بتاعتي 1234' },
    ];

    it('settles all four without the model, so the next backfill read reaches the older eligible Memories', async () => {
      const { service, provider } = setup(unsendable);
      const plan = await service.prepare(context, NOT_SENT, NOW);
      expect(plan?.backlog).toEqual([]);
      const command = await service.propose(plan!, NOW);
      expect(provider.calls).toEqual([]); // nothing to send: no provider call at all
      expect(command.items).toEqual([]);
      expect(command.index.map((entry) => entry.memoryId)).toEqual([ID(1), ID(2), ID(3), ID(4)]);
      expect(command.index.every((entry) => entry.slot === null)).toBe(true);
    });

    it('a secret-bearing Memory is settled under no term; a long one under its own words only', async () => {
      const { service } = setup(unsendable);
      const command = await service.propose((await service.prepare(context, NOT_SENT, NOW))!, NOW);
      const terms = Object.fromEntries(command.index.map((entry) => [entry.memoryId, entry.terms]));
      expect([terms[ID(2)], terms[ID(4)]]).toEqual([[], []]);
      expect(terms[ID(1)].length).toBeGreaterThan(0);
      expect(terms[ID(1)].join(' ')).not.toMatch(/1234/u);
    });

    it('never sends an unsendable Memory, even beside a message and an eligible one, and still settles it on a provider failure', async () => {
      const { service, provider } = setup([unsendable[1], { memoryId: ID(5), type: 'PERSONAL_FACT' as never, content: 'بشتغل مهندس.' }]);
      const plan = await service.prepare(context, 'أنا ساكن في المعادي', NOW);
      await service.propose(plan!, NOW);
      expect(provider.calls[0].memories).toEqual([{ handle: 'm1', type: 'PERSONAL_FACT', content: 'بشتغل مهندس.' }]);
      expect(JSON.stringify(provider.calls)).not.toContain('1234');
      // CTKL-01 Task 6 (PO-A1): a TIMEOUT is now an interruption (re-thrown); a deterministic failure still settles.
      provider.setFailure('PROVIDER_ERROR');
      const failed = await service.propose(plan!, NOW);
      expect(failed).toMatchObject({ items: [], index: [{ memoryId: ID(2), slot: null, temporal: 'CURRENT', terms: [] }], reaffirmed: [], ended: [], forget: [], corrections: [] });
    });
  });

  // Cognitive Freedom directive (PO 2026-12-22, §6): a statement that rests on an earlier turn names that turn; the
  // server resolves the handle to the turn's own id. A turn withheld from the request (a secret) cannot be cited at all.
  it('resolves a cited earlier turn to its id, and a turn that was never sent cannot be evidence', async () => {
    const T = (n: number) => `40000000-0000-4000-8000-00000000000${n}`;
    const { service, provider } = setup([], [], [], [
      { id: T(1), role: 'USER', content: 'فرح دينا أختي قرب' }, { id: T(2), role: 'USER', content: 'الباسورد 1234' }, { id: T(3), role: 'ASSISTANT', content: 'مبروك! امتى؟' },
    ] as never);
    const plan = await service.prepare(context, 'بعد أربع شهور، في أكتوبر', NOW);
    expect(plan!.recentTurns.map((turn) => turn.turnId)).toEqual([T(1), T(3)]);
    provider.setOutput({ facts: [
      fact('بعد أربع شهور، في أكتوبر', { statement: 'فرح دينا أختي بعد أربع شهور، في أكتوبر', from: ['t1'], owner: 'OTHER', ownerBasis: 'CONVERSATION', personName: 'دينا', personRelation: 'أختي' }),
      fact('في أكتوبر', { statement: 'الفرح في أكتوبر تقريبا', from: ['t3'] })] });
    const command = await service.propose(plan!, NOW);
    expect(command.items).toEqual([expect.objectContaining({ content: 'فرح دينا أختي بعد أربع شهور، في أكتوبر.', sources: { turnIds: [T(1)], memoryIds: [] } })]);
    expect(command.audit.map((entry) => entry.verdict)).toEqual(['KEPT', 'EVIDENCE_UNKNOWN']);
  });

  it('sends the message, the recent turns and what ANDEEL knows under opaque handles - never an identity or a secret', async () => {
    const { service, provider, data } = setup(
      [{ memoryId: ID(1), type: 'PERSONAL_FACT' as never, content: 'بشتغل مهندس.' }], [],
      [known(2, 'مراتي اسمها سلمى.', { subject: 'OTHER', type: 'RELATIONSHIP_CONTEXT', personName: 'سلمى', personRelation: 'مراتي' }),
        known(3, 'أنا ساكن في المعادي.'), known(4, 'رقم الحساب 1234.'), known(5, 'ملاحظة قديمة.', { subject: 'UNATTRIBUTED', temporal: null })],
      [{ role: 'USER', content: 'سلمى بتدور على شغل' }, { role: 'ASSISTANT', content: 'ربنا يوفقها' }, { role: 'USER', content: 'الباسورد 1234' }],
    );
    const plan = await service.prepare(context, 'وبقت مدرسة إنجليزي', NOW);
    expect(data.listKnownMemories).toHaveBeenCalledWith(context, { suppliedMemoryIds: [], terms: expect.any(Array), tokenBudget: 6_000 });
    expect(data.listRecentTurns).toHaveBeenCalledWith(context, 40);
    await service.propose(plan!, NOW);
    expect(provider.calls).toEqual([{
      schemaVersion: 3, currentUserText: 'وبقت مدرسة إنجليزي',
      recentTurns: [{ role: 'USER', content: 'سلمى بتدور على شغل' }, { role: 'QANDEEL', content: 'ربنا يوفقها' }],
      memories: [{ handle: 'm1', type: 'PERSONAL_FACT', content: 'بشتغل مهندس.' }],
      known: [
        { handle: 'k1', type: 'RELATIONSHIP_CONTEXT', content: 'مراتي اسمها سلمى.', about: 'OTHER: سلمى (مراتي)', temporal: 'CURRENT', ended: false },
        { handle: 'k2', type: 'PERSONAL_FACT', content: 'أنا ساكن في المعادي.', about: 'USER', temporal: 'CURRENT', ended: false },
        { handle: 'k3', type: 'PERSONAL_FACT', content: 'ملاحظة قديمة.', about: 'NOT_RECORDED', temporal: null, ended: false },
      ],
    }]);
    expect(JSON.stringify(provider.calls)).not.toMatch(/1234|00000000-/u);
  });

  it('keeps someone else\'s fact under the person the user named a turn before, and the user\'s own facts as theirs', async () => {
    const { service, provider } = setup([], [{ id: ID(3), subject: 'SELF', type: 'STABLE_PREFERENCE', content: 'بحب القهوة.' }], [],
      [{ role: 'USER', content: 'أخويا حسام اتنقل الدوحة' }]);
    provider.setOutput({ facts: [
      fact('بيشتغل في بنك هناك', { owner: 'OTHER', ownerBasis: 'CONVERSATION', personName: 'حسام', personRelation: 'أخويا' }),
      fact('بحب القهوة', { type: 'STABLE_PREFERENCE' }),
      fact('بيحب الكورة', { owner: 'OTHER', ownerBasis: 'INFERRED', personName: 'حسام' }),
    ] });
    const command = await service.propose((await service.prepare(context, 'بيشتغل في بنك هناك، وأنا لسه بحب القهوة، وبيحب الكورة', NOW))!, NOW);
    expect(command.items.map((item) => [item.content, item.subject, item.personName, item.personRelation, item.slot]))
      .toEqual([['بيشتغل في بنك هناك.', 'OTHER', 'حسام', 'أخويا', null]]);
    expect(command.reaffirmed).toEqual([ID(3)]); // the restated preference moves its living state, it is not a new Memory
  });

  it('forgets, corrects and ends known Memories by handle only, and an ending wins over a restatement', async () => {
    const { service, provider } = setup([], [{ id: ID(7), subject: 'SELF', type: 'PERSONAL_FACT', content: 'أنا بدخن.' }],
      [known(7, 'أنا بدخن.'), known(8, 'عليا قسط عربية.'), known(9, 'ليلى عندها 7 سنين.', { subject: 'OTHER', personName: 'ليلى', personRelation: 'بنتي' })]);
    provider.setOutput({
      facts: [fact('أنا بدخن')],
      context: [{ handle: 'k1', status: 'ENDED', span: 'وبطلت السجاير خلاص' }],
      commands: [
        { kind: 'FORGET', handle: 'k2', span: 'انسى موضوع القسط', replacement: null },
        { kind: 'CORRECT', handle: 'k3', span: 'ليلى عندها 8 مش 7', replacement: fact('ليلى عندها 8', { owner: 'OTHER', ownerBasis: 'IN_SPAN', personName: 'ليلى' }) },
      ],
    });
    const command = await service.propose((await service.prepare(context, 'أنا بدخن. وبطلت السجاير خلاص، وانسى موضوع القسط، وليلى عندها 8 مش 7', NOW))!, NOW);
    expect(command.items).toEqual([]);
    expect([command.ended, command.reaffirmed, command.forget]).toEqual([[ID(7)], [], [ID(8)]]);
    expect(command.corrections).toEqual([expect.objectContaining({ targetMemoryId: ID(9), content: 'ليلى عندها 8.' })]);
  });

  describe('ISR-01 Stage 5 (R-4, R-16): what the capture sees', () => {
    it('asks for the reply\'s own Memories first and by the words of the message and the conversation, within a token budget', async () => {
      const supplied = jest.fn().mockResolvedValue([ID(7), ID(8)]);
      const { service, data } = setup([], [], [], [{ role: 'USER', content: 'أختي دينا بتحضر للفرح' }], undefined, supplied);
      await service.prepare(context, 'القاعة اتحجزت', NOW);
      expect(supplied).toHaveBeenCalledWith(context);
      const choice = data.listKnownMemories.mock.calls[0][1] as { suppliedMemoryIds: string[]; terms: string[]; tokenBudget: number };
      expect([choice.suppliedMemoryIds, choice.tokenBudget]).toEqual([[ID(7), ID(8)], 6_000]);
      expect(choice.terms.length).toBeGreaterThan(3);
    });
    it('an unanswerable supplied-Memory reader never costs the capture', async () => {
      const { service, data } = setup([], [], [], [], undefined, jest.fn().mockRejectedValue(new Error('down')));
      await expect(service.prepare(context, 'القاعة اتحجزت', NOW)).resolves.toBeDefined();
      expect(data.listKnownMemories).toHaveBeenCalledWith(context, expect.objectContaining({ suppliedMemoryIds: [] }));
    });
    it('a known Memory over 1,000 characters is sent whole', async () => {
      const long = `أنا ${'حكاية '.repeat(400)}`.trim();
      const { service, provider } = setup([], [], [known(1, long)]);
      await service.propose((await service.prepare(context, 'فاكر الحكاية؟', NOW))!, NOW);
      expect(provider.calls[0]!.known.map((item) => item.content)).toEqual([long]);
    });
    it('the turns before are whole, nearest first within the budget, and the one just before is always there', async () => {
      const turn = (content: string) => ({ role: 'USER' as const, content });
      const short = Array.from({ length: 12 }, (_, n) => turn(`رسالة رقم ${n}`));
      const some = setup([], [], [], short);
      expect((await some.service.prepare(context, 'تمام', NOW))!.recentTurns.map((t) => t.content)).toEqual(short.map((t) => t.content));
      const huge = 'ك'.repeat(8_000);
      const big = setup([], [], [], [turn('قديمة'), turn(huge)]);
      expect((await big.service.prepare(context, 'تمام', NOW))!.recentTurns.map((t) => t.content)).toEqual([huge]);
    });
  });

  describe('ISR-01 Stage 5 (R-6): commandHandled and the withheld forget come from the EXECUTED command only', () => {
    const forgets = { kind: 'FORGET' as const, handle: 'k1', span: 'انسى إني ساكن في المعادي', replacement: null };
    const message = 'انسى إني ساكن في المعادي، وأنا بشتغل في بنك';
    it.each(['FORGET', 'DISABLE'])('an executed %s: marked, the knowledge beside it kept, and no forget of the capture\'s own', async (memoryCommand) => {
      const { service, provider } = setup([], [], [known(8, 'أنا ساكن في المعادي.')], [], { memoryCommand, preferenceChanged: false });
      provider.setOutput({ facts: [fact('أنا بشتغل في بنك')], commands: [forgets] });
      const command = await service.propose((await service.prepare(context, message, NOW))!, NOW);
      expect(provider.calls[0]).toMatchObject({ currentUserText: message, commandHandled: true });
      expect(command.items.map((item) => item.content)).toEqual(['أنا بشتغل في بنك.']);
      expect(command.forget).toEqual([]);
      expect(command.audit).toEqual(expect.arrayContaining([{ part: 'command', index: 0, verdict: 'COMMAND_HANDLED' }]));
      // Not silent: the database leaves out what that command itself dealt with, and the next reply is told of the rest (0291, 1.8).
      expect(captureLineage(command).forgetLeft).toEqual([ID(8)]);
    });
    it('five asked for in one message: three are forgotten, the other two travel with the command as left; none left, nothing is sent', async () => {
      const words = 'انسى الخمس حاجات دول كلهم';
      const ask = async (n: number) => {
        const { service, provider } = setup([], [], Array.from({ length: n }, (_, i) => known(i + 1, `حاجة رقم ${i + 1}.`)));
        provider.setOutput({ commands: Array.from({ length: n }, (_, i) => ({ kind: 'FORGET' as const, handle: `k${i + 1}`, span: words, replacement: null })) });
        return service.propose((await service.prepare(context, words, NOW))!, NOW);
      };
      const five = await ask(5);
      expect(five.forget).toEqual([ID(1), ID(2), ID(3)]);
      expect(captureLineage(five).forgetLeft).toEqual([ID(4), ID(5)]);
      expect(captureLineage(await ask(3))).not.toHaveProperty('forgetLeft');
    });
    it('the same words with nothing executed (a call, or a request the foreground did not act on): no mark, and the forget is the capture\'s to do', async () => {
      const { service, provider } = setup([], [], [known(8, 'أنا ساكن في المعادي.')]);
      provider.setOutput({ commands: [forgets] });
      const command = await service.propose((await service.prepare(context, message, NOW))!, NOW);
      expect(provider.calls[0]).not.toHaveProperty('commandHandled');
      expect(command.forget).toEqual([ID(8)]);
    });
    it('the epoch is read before anything the model sees, and the command names it (0291, 1.7)', async () => {
      const { service, provider, data } = setup([], [], [known(8, 'أنا ساكن في المعادي.')], [], { memoryCommand: 'FORGET', preferenceChanged: false, readEpoch: 4 });
      provider.setOutput({ facts: [fact('أنا بشتغل في بنك')], commands: [] });
      const command = await service.propose((await service.prepare(context, message, NOW))!, NOW);
      expect(captureLineage(command).readEpoch).toBe(4);
      const first = data.readTurnCommands.mock.invocationCallOrder[0];
      for (const read of [data.listCaptureScreenMemories, data.listKnownMemories, data.listRecentTurns, data.listUnindexedMemories]) expect(first).toBeLessThan(read.mock.invocationCallOrder[0]);
      expect(JSON.stringify(provider.calls[0])).not.toContain('readEpoch');
    });
    it.each([[{ memoryCommand: 'CORRECT', preferenceChanged: false }], [{ memoryCommand: null, preferenceChanged: true }]])('another executed command (%j) is marked, and a separate forget in the message is still done', async (executed) => {
      const { service, provider } = setup([], [], [known(8, 'أنا ساكن في المعادي.')], [], executed);
      provider.setOutput({ commands: [forgets] });
      const command = await service.propose((await service.prepare(context, message, NOW))!, NOW);
      expect(provider.calls[0]).toMatchObject({ commandHandled: true });
      expect(command.forget).toEqual([ID(8)]);
    });
  });

  describe('0290 (4B): how the known items hang together is shown, and what was shown to review is named by the command', () => {
    const T1 = '11111111-0000-4000-8000-000000000001';
    const T2 = '11111111-0000-4000-8000-000000000002';
    it('shows formed / restsOn / review by handle only, and sends nothing of them when there is no link', async () => {
      const { service, provider } = setup([], [], [
        known(1, 'أنا بشتغل في بنك.', { originTurnId: T1 } as never),
        known(2, 'مديري اسمه حازم.', { originTurnId: T1 } as never),
        known(3, 'بفكر أسيب الشغل.', { originTurnId: T2, restsOn: [ID(1), ID(9)], review: true } as never),
        known(4, 'بحب القهوة.', { originTurnId: null } as never),
      ]);
      const command = await service.propose((await service.prepare(context, 'أنا سبت البنك', NOW))!, NOW);
      expect(provider.calls[0]!.known.map((item) => [item.handle, item.formed, item.restsOn, item.review])).toEqual([
        ['k1', 1, undefined, undefined], ['k2', 1, undefined, undefined], ['k3', undefined, ['k1'], true], ['k4', undefined, undefined, undefined]]);
      expect(JSON.stringify(provider.calls)).not.toMatch(/11111111-|00000000-/u);
      expect(command.reviewed).toEqual([ID(3)]);
    });

    it('a request with no link is the request it always was, and its command names nothing reviewed', async () => {
      const { service, provider } = setup([], [], [known(1, 'أنا بشتغل في بنك.'), known(2, 'بحب القهوة.')]);
      const command = await service.propose((await service.prepare(context, 'أنا سبت البنك', NOW))!, NOW);
      expect(provider.calls[0]!.known).toEqual([
        { handle: 'k1', type: 'PERSONAL_FACT', content: 'أنا بشتغل في بنك.', about: 'USER', temporal: 'CURRENT', ended: false },
        { handle: 'k2', type: 'PERSONAL_FACT', content: 'بحب القهوة.', about: 'USER', temporal: 'CURRENT', ended: false }]);
      expect(command).not.toHaveProperty('reviewed');
    });
  });

  // RE-ANCHORED by CTKL-01 Task 6 (PO-A1, 2026-12-06): only a DETERMINISTIC provider failure (a malformed answer, a provider
  // refusal) settles as nothing recorded; a transport failure is a recoverable interruption the dispatcher's fenced
  // recovery re-runs (0224 / 0230), so it is re-thrown, typed and unchanged, after exactly one request.
  it.each(['INVALID_STRUCTURED_OUTPUT', 'PROVIDER_ERROR'] as const)('a deterministic provider failure (%s) proposes nothing and indexes nothing, so the backfill runs again later', async (code) => {
    const { service, provider } = setup([{ memoryId: ID(1), type: 'PERSONAL_FACT' as never, content: 'بشتغل مهندس.' }]);
    provider.setFailure(code);
    const plan = await service.prepare(context, 'أنا ساكن في المعادي', NOW);
    await expect(service.propose(plan!, NOW)).resolves.toMatchObject({ items: [], index: [], reaffirmed: [], ended: [], forget: [], corrections: [],
      audit: [{ part: 'fact', index: -1, verdict: 'PROVIDER_FAILED' }] });
  });

  it.each(['TIMEOUT', 'UNAVAILABLE'] as const)('a transport failure (%s) is a recoverable interruption: re-thrown typed after one request, nothing settled', async (code) => {
    const { service, provider } = setup([{ memoryId: ID(1), type: 'PERSONAL_FACT' as never, content: 'بشتغل مهندس.' }]);
    provider.setFailure(code);
    const plan = await service.prepare(context, 'أنا ساكن في المعادي', NOW);
    await expect(service.propose(plan!, NOW)).rejects.toMatchObject({ name: 'PersonalUnderstandingCaptureProviderError', code });
    expect(provider.calls).toHaveLength(1);
  });

  it('a read failure happens before any claim and surfaces to the dispatcher', async () => {
    const { service, data } = setup();
    data.listKnownMemories.mockRejectedValue(new Error('BACKGROUND_UNDERSTANDING_KNOWN_INTEGRITY'));
    await expect(service.prepare(context, 'أنا ساكن في المعادي', NOW)).rejects.toThrow('KNOWN_INTEGRITY');
  });
});
