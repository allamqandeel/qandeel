// ISR-01 ARC 2 / Stage 5 (CA-S5-11) — a Memory request by confirmation: the reply's request opens the EXISTING pending
// question, and only the person's answer changes anything. The real boundary, interpreter, resolution and evaluator; only
// the owner-scoped reads and the opening command are replaced. The database side (0293) has its own verifier.
import { MemoryControlService } from './memory-control.service';
import type { MemoryControlRepository } from './memory-control.repository';
import { loadMachineAsrMemoryConfidence, MemoryWriteEvaluatorService } from './memory-write-evaluator.service';
import { clarificationReply, correctedReply, forgottenReply, notHeardClearlyReply, plainReply, forgottenWordsReply } from './memory-control.copy';
import type { MemoryCommandVoiceSource, PendingMemoryClarification } from './memory-control.types';
import type { MemoryRecord } from './memory.types';
import type { RawMemoryIntent } from '../reply-intents/reply-intent-markup';
import type { SuppliedHandle } from '../model-router/personal-reply-context.types';

const USER = 'aaaaaaaa-0000-4000-8000-000000000001';
const SESSION = '5e55a000-0000-4000-8000-000000000001';
const TURN = 'cccccccc-0000-4000-8000-000000000001';
const COMMAND = 'dddddddd-0000-4000-8000-000000000001';
const NOW = new Date('2026-12-23T12:00:00.000Z');

const memory = (n: number, content: string, overrides: Partial<MemoryRecord> = {}): MemoryRecord => ({
  id: `3e3e3e3e-0000-4000-8000-${String(n).padStart(12, '0')}`, user_id: USER, scope: 'USER', type: 'PERSONAL_FACT', content, source: 'USER_STATED',
  confidence: 0.95, importance: 0.65, status: 'ACTIVE', version: 1, created_at: '2026-10-01T00:00:00.000Z', updated_at: '2026-10-01T00:00:00.000Z',
  expires_at: null, supersedes_memory_id: null, subject: 'SELF', ...overrides,
});
const NILE = memory(1, 'أنا بحب كافيه النيل');
const ZAMALEK = memory(2, 'أنا بحب كافيه الزمالك');
const OCTOBER = memory(3, 'أنا ساكن في أكتوبر', { type: 'GOAL', importance: 0.42, expires_at: '2027-02-01T00:00:00.000Z' });
const TEA = memory(4, 'أنا بحب الشاي');
const JOB = memory(5, 'أنا بشتغل في بنك');

function setup(rows: MemoryRecord[], options: { pending?: PendingMemoryClarification; wording?: string | null } = {}) {
  const repository = {
    unified: jest.fn().mockResolvedValue(false),
    listControllable: jest.fn().mockResolvedValue(rows),
    findOwned: jest.fn().mockImplementation(async (_t: string, _u: string, ids: readonly string[]) => rows.filter((row) => ids.includes(row.id))),
    findCompoundCoverage: jest.fn().mockResolvedValue(new Map()),
    findPendingClarification: jest.fn().mockResolvedValue(options.pending),
    findPendingSubjectClarification: jest.fn().mockResolvedValue(undefined),
    findCorrectionWording: jest.fn().mockResolvedValue(options.wording ?? null),
    openConfirmation: jest.fn().mockResolvedValue('CLARIFICATION_REQUIRED'),
    forgettingState: jest.fn().mockResolvedValue('UNFINISHED'),
  } as unknown as jest.Mocked<MemoryControlRepository>;
  const service = new MemoryControlService(repository, new MemoryWriteEvaluatorService());
  const open = async (intent: RawMemoryIntent, supplied: readonly SuppliedHandle[] = []) => {
    const outcome = await service.openConfirmation({ accessToken: 'token', userId: USER, sourceTurnId: TURN, intent, supplied }, NOW);
    return { outcome, sent: repository.openConfirmation.mock.calls[0][0] };
  };
  const answer = (content: string, source?: MemoryCommandVoiceSource) => service.planPendingAnswer({
    accessToken: 'token', userId: USER, sessionId: SESSION, sourceTurnId: TURN, content,
    ...(source ? { readVoiceSource: jest.fn().mockResolvedValue(source) } : {}),
  }, NOW);
  return { repository, service, open, answer };
}
const forget = (item: string, said = 'انساها'): RawMemoryIntent => ({ operation: 'FORGET', item, said });
const correct = (item: string, to: string, said = 'لا انا نقلت'): RawMemoryIntent => ({ operation: 'CORRECT', item, to, said });
const pending = (kind: PendingMemoryClarification['kind'], ...asked: MemoryRecord[]): PendingMemoryClarification => ({
  commandId: COMMAND, kind, candidateMemoryIds: asked.map(({ id }) => id), clarifiedTurnContent: 'مش عايزك تفضل فاكر ده',
});

describe('openConfirmation: the reply asked, the app opens the question', () => {
  it('a handle the reply was given names exactly that Memory; the words are passed as cited; nothing else is read', async () => {
    const { open, repository } = setup([NILE, ZAMALEK]);
    const { outcome, sent } = await open(forget('m2', 'انسى حكاية الزمالك'), [{ h: 'm1', memoryId: NILE.id }, { h: 'm2', memoryId: ZAMALEK.id }]);
    expect(outcome).toBe('CLARIFICATION_REQUIRED');
    expect(sent).toEqual({ userId: USER, sourceTurnId: TURN, kind: 'FORGET', said: 'انسى حكاية الزمالك', candidateMemoryIds: [ZAMALEK.id] });
    expect(repository.findOwned).toHaveBeenCalledWith('token', USER, [ZAMALEK.id]);
    expect(repository.listControllable).not.toHaveBeenCalled();
  });

  it('a correction carries the statement as it should read, exactly', async () => {
    const { sent } = await setup([OCTOBER]).open(correct('m1', 'ساكن في طنطا من أول السنة'), [{ h: 'm1', memoryId: OCTOBER.id }]);
    expect(sent).toMatchObject({ kind: 'CORRECT', candidateMemoryIds: [OCTOBER.id], wording: 'ساكن في طنطا من أول السنة' });
  });

  it('words name what is remembered: one match opens one option, several open the options, none opens none', async () => {
    const rows = [NILE, ZAMALEK, TEA];
    expect((await setup(rows).open(forget('كافيه النيل'))).sent.candidateMemoryIds).toEqual([NILE.id]);
    expect((await setup(rows).open(forget('موضوع الكافيه'))).sent.candidateMemoryIds).toEqual([NILE.id, ZAMALEK.id]);
    expect((await setup(rows).open(forget('العربية الجديدة'))).sent.candidateMemoryIds).toEqual([]);
  });

  it('0296: a fact the reply knew from the person\'s own message is named by that message\'s words, however it was remembered', async () => {
    const said = 'امبارح قعدت مع أصحابي على البحر';
    const knew = [{ h: 'm1', memoryId: NILE.id, said }];
    expect((await setup([NILE, ZAMALEK, TEA]).open(forget('قعدت مع أصحابي على البحر'))).sent.candidateMemoryIds).toEqual([]);
    expect((await setup([NILE, ZAMALEK, TEA]).open(forget('قعدت مع أصحابي على البحر'), knew)).sent.candidateMemoryIds).toEqual([NILE.id]);
    // Its own words still name another one, and one that is gone is never offered.
    expect((await setup([NILE, ZAMALEK, TEA]).open(forget('كافيه الزمالك'), knew)).sent.candidateMemoryIds).toEqual([ZAMALEK.id]);
    expect((await setup([ZAMALEK, TEA]).open(forget('قعدت مع أصحابي على البحر'), knew)).sent.candidateMemoryIds).toEqual([]);
  });

  it('never offers more than three', async () => {
    const cafes = Array.from({ length: 6 }, (_, i) => memory(20 + i, `أنا بحب كافيه رقم ${i}`));
    expect((await setup(cafes).open(forget('الكافيه'))).sent.candidateMemoryIds).toHaveLength(3);
  });

  it('a record that is no longer current is not offered; one the person stopped relying on can still be forgotten, never corrected', async () => {
    const corrected = { ...OCTOBER, status: 'SUPERSEDED' as MemoryRecord['status'] };
    const passed = { ...OCTOBER, expires_at: '2026-12-01T00:00:00.000Z' };
    const disabled = { ...OCTOBER, status: 'DISABLED' as MemoryRecord['status'] };
    const supplied = [{ h: 'm1', memoryId: OCTOBER.id }];
    expect((await setup([corrected]).open(forget('m1'), supplied)).sent.candidateMemoryIds).toEqual([]);
    expect((await setup([corrected]).open(correct('m1', 'x'), supplied)).sent.candidateMemoryIds).toEqual([]);
    // One whose time went by is still theirs to forget and to correct (0311).
    expect((await setup([passed]).open(forget('m1'), supplied)).sent.candidateMemoryIds).toEqual([OCTOBER.id]);
    expect((await setup([passed]).open(correct('m1', 'x'), supplied)).sent.candidateMemoryIds).toEqual([OCTOBER.id]);
    expect((await setup([disabled]).open(forget('m1'), supplied)).sent.candidateMemoryIds).toEqual([OCTOBER.id]);
    expect((await setup([disabled]).open(correct('m1', 'x'), supplied)).sent.candidateMemoryIds).toEqual([]);
  });

  it('never another person\'s record, whatever a read returned', async () => {
    const foreign = { ...NILE, user_id: 'bbbbbbbb-0000-4000-8000-000000000002' };
    expect((await setup([foreign]).open(forget('m1'), [{ h: 'm1', memoryId: foreign.id }])).sent.candidateMemoryIds).toEqual([]);
    expect((await setup([foreign]).open(forget('كافيه النيل'))).sent.candidateMemoryIds).toEqual([]);
  });

  // A supplied handle may be an UNDERSTANDING (a Reading or a Picture sentence): it is no Memory, so it names none.
  it.each([[{ h: 'u1', readingId: '7e7e7e7e-0000-4000-8000-000000000001' }], [{ h: 'u1', pictureId: '7e7e7e7e-0000-4000-8000-000000000002' }]] as const)(
    'the handle of something that is not a Memory never offers unrelated Memories: %j', async (handle) => {
      const { sent } = await setup([NILE, ZAMALEK, TEA, JOB]).open(forget('u1'), [handle]);
      expect(sent.candidateMemoryIds).toEqual([]);
    });

  it.each(['UNGROUNDED', 'ALREADY_RECORDED', 'SOURCE_NOT_READY', 'NOT_HEARD_CLEARLY'])('reports what the database answered: %s', async (outcome) => {
    const { open, repository } = setup([NILE]);
    repository.openConfirmation.mockResolvedValue(outcome);
    expect((await open(forget('m1'), [{ h: 'm1', memoryId: NILE.id }])).outcome).toBe(outcome);
  });
});

describe('planPendingAnswer: a live call answers the open question and nothing else', () => {
  it('runs no command grammar: an explicit request with no question waiting is an ordinary turn', async () => {
    for (const words of ['انسى إني بحب كافيه النيل', 'افتكر إني بحب القهوة', 'انت فاكر عني إيه؟', 'forget that I like tea']) {
      const { answer, repository } = setup([NILE, TEA]);
      expect(await answer(words)).toBeNull();
      expect(repository.listControllable).not.toHaveBeenCalled();
    }
  });

  it('a yes forgets the one asked about; a no changes nothing', async () => {
    const { answer } = setup([NILE], { pending: pending('FORGET', NILE) });
    for (const yes of ['أيوه', 'أيوه انساها خلاص', 'yes, go ahead and delete it']) {
      const plan = await answer(yes);
      expect(plan).toMatchObject({ kind: 'FORGET', outcome: 'FORGOTTEN', targetMemoryId: NILE.id, answersCommandId: COMMAND });
      expect([forgottenReply('ar', NILE.content), forgottenReply('en', NILE.content)]).toContain(plan!.reply);
    }
    expect(await answer('لا')).toEqual({ kind: 'FORGET', outcome: 'CLARIFICATION_DECLINED', candidateMemoryIds: [], answersCommandId: COMMAND, reply: plainReply('ar', 'CLARIFICATION_DECLINED') });
  });

  it('a yes to several asks again; a number names the option as asked', async () => {
    const { answer } = setup([NILE, ZAMALEK], { pending: pending('FORGET', NILE, ZAMALEK) });
    expect(await answer('أيوه')).toMatchObject({ outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: [NILE.id, ZAMALEK.id], reply: clarificationReply('ar', [NILE.content, ZAMALEK.content], false, ['SELF', 'SELF']) });
    expect(await answer('التانية')).toMatchObject({ outcome: 'FORGOTTEN', targetMemoryId: ZAMALEK.id });
  });

  it('words that answer nothing are an ordinary turn, and so is every turn whose pending read fails', async () => {
    const { answer, repository } = setup([NILE], { pending: pending('FORGET', NILE) });
    for (const words of ['النهارده كان يوم طويل', 'لا أيوه مش عارف', 'أيوه بس استنى شوية', 'أيوه؟']) expect(await answer(words)).toBeNull();
    repository.findPendingClarification.mockRejectedValue(new Error('down'));
    expect(await answer('أيوه')).toBeNull();
  });

  // The yes repeats what was ASKED. A yes joined to the other operation is not a yes to this question.
  it('a yes that names the other operation never forgets: «أيوه غيرها» to a forget question', async () => {
    const { answer } = setup([NILE], { pending: pending('FORGET', NILE) });
    for (const words of ['أيوه غيرها', 'yes, change it']) expect([words, (await answer(words))?.outcome]).not.toEqual([words, 'FORGOTTEN']);
  });
});

describe('a confirmed correction is the statement the person confirmed', () => {
  const WORDING = 'بيشتغل من البيت 3 أيام في الأسبوع، ومبسوط بكده';
  const confirmed = (rows: MemoryRecord[], wording = WORDING) => setup(rows, { pending: pending('CORRECT', OCTOBER), wording });

  it('is written verbatim, with the target\'s kind, weight and end; no grammar re-reads it and no subject is claimed', async () => {
    const { answer, repository } = confirmed([OCTOBER]);
    const plan = await answer('أيوه غيرها');
    expect(repository.findCorrectionWording).toHaveBeenCalledWith(USER, COMMAND);
    expect(plan).toEqual({
      kind: 'CORRECT', outcome: 'CORRECTED', targetMemoryId: OCTOBER.id, candidateMemoryIds: [], answersCommandId: COMMAND,
      newMemory: { id: expect.any(String), type: 'GOAL', content: WORDING, confidence: 0.98, importance: 0.42, expiresAt: '2027-02-01T00:00:00.000Z' },
      reply: correctedReply('ar', OCTOBER.content, WORDING), replyIfChanged: plainReply('ar', 'TARGET_CHANGED'), replyIfExisting: correctedReply('ar', OCTOBER.content, WORDING),
    });
    expect('subject' in plan!).toBe(false);
  });

  it('declines a secret, and writes nothing', async () => {
    const plan = await confirmed([OCTOBER], 'الباسورد بتاعي هو Sunny-1234').answer('أيوه');
    expect(plan).toEqual({ kind: 'CORRECT', outcome: 'DECLINED_SENSITIVE', candidateMemoryIds: [], answersCommandId: COMMAND, reply: plainReply('ar', 'DECLINED_SENSITIVE') });
  });

  it('a target no longer current has nothing left to confirm: an ordinary turn', async () => {
    expect(await confirmed([{ ...OCTOBER, status: 'SUPERSEDED' as MemoryRecord['status'] }]).answer('أيوه')).toBeNull();
    // Its time went by, and that is no refusal (0311): corrected, without an end that is over already (the database keeps that it passed).
    const plan = await confirmed([{ ...OCTOBER, expires_at: '2026-12-01T00:00:00.000Z' }]).answer('أيوه');
    expect(plan).toMatchObject({ outcome: 'CORRECTED', targetMemoryId: OCTOBER.id });
    expect(plan?.newMemory).not.toHaveProperty('expiresAt');
  });

  it('a no to a correction already made is an ordinary turn, never "nothing changed"', async () => {
    expect(await confirmed([{ ...OCTOBER, status: 'SUPERSEDED' as MemoryRecord['status'] }]).answer('لا')).toBeNull();
  });

  it('a no writes nothing; a written turn answers through `plan` the same way', async () => {
    const { answer, service } = confirmed([OCTOBER]);
    expect(await answer('لا')).toMatchObject({ outcome: 'CLARIFICATION_DECLINED' });
    const typed = await service.plan({ accessToken: 'token', userId: USER, sessionId: SESSION, sourceTurnId: TURN, content: 'أيوه' }, NOW);
    expect(typed).toMatchObject({ outcome: 'CORRECTED', newMemory: { content: WORDING } });
  });

  it('keeps the hearing bands: only a HIGH answer counts, and the words are scored by how the request was heard', async () => {
    const bands = loadMachineAsrMemoryConfidence();
    const heard = (turnBand: MemoryCommandVoiceSource['turnBand'], originBand: MemoryCommandVoiceSource['originBand']) => confirmed([OCTOBER]).answer('أيوه', { turnBand, originBand });
    for (const band of ['MEDIUM', 'LOW'] as const) {
      expect(await heard(band, 'HIGH')).toEqual({ kind: 'CORRECT', outcome: 'NOT_HEARD_CLEARLY', candidateMemoryIds: [], reply: notHeardClearlyReply('ar') });
    }
    expect((await heard('HIGH', 'HIGH'))!.newMemory!.confidence).toBe(bands.HIGH);
    expect((await heard('HIGH', 'MEDIUM'))!.newMemory!.confidence).toBe(bands.MEDIUM);
    expect((await heard(null, 'MEDIUM'))!.newMemory!.confidence).toBe(bands.MEDIUM);
    expect((await heard(null, null))!.newMemory!.confidence).toBe(0.98);
  });

  it('a forget is held to the same bands', async () => {
    const answered = (turnBand: 'HIGH' | 'MEDIUM' | 'LOW') => setup([NILE], { pending: pending('FORGET', NILE) }).answer('أيوه', { turnBand, originBand: 'HIGH' });
    expect(await answered('HIGH')).toMatchObject({ outcome: 'FORGOTTEN', targetMemoryId: NILE.id });
    for (const band of ['MEDIUM', 'LOW'] as const) expect(await answered(band)).toMatchObject({ outcome: 'NOT_HEARD_CLEARLY' });
  });

  it('a fact keeps the weight it had, never its type\'s default', async () => {
    const { answer } = setup([{ ...OCTOBER, importance: 0.9 }], { pending: pending('CORRECT', OCTOBER), wording: 'ساكن في طنطا' });
    expect(await answer('أيوه')).toMatchObject({ outcome: 'CORRECTED', newMemory: { importance: 0.9 } });
  });

  it('INTEL-52: a question that holds no statement (the retired grammar asked it) corrects nothing', async () => {
    const { answer } = setup([OCTOBER], { pending: { ...pending('CORRECT', OCTOBER), clarifiedTurnContent: 'لا أنا مش ساكن في أكتوبر، أنا ساكن في طنطا' } });
    expect(await answer('أيوه')).toBeNull();
  });
});

describe('forgetting what is not a Memory yet (0297)', () => {
  // QAN-BL-INTEL-49, option A+: "forgotten" is said once it is, and never because a question was answered.
  it('the reply says what was done: forgotten, not found, or not finished', async () => {
    for (const language of ['ar', 'en'] as const) {
      const said = [];
      for (const state of ['FOUND', 'NOT_FOUND', 'UNFINISHED'] as const) {
        const { answer, repository } = setup([], { pending: { ...unlearned(), ...(language === 'en' ? { clarifiedTurnContent: 'forget what I just said' } : {}) } });
        repository.forgettingState.mockResolvedValue(state);
        const plan = await answer(language === 'ar' ? 'أيوه' : 'yes');
        expect(repository.forgettingState).toHaveBeenCalledWith(USER, COMMAND);
        expect(plan).toMatchObject({ outcome: 'TARGET_NOT_FOUND', reply: forgottenWordsReply(language, state) });
        said.push(plan!.reply);
      }
      expect(new Set(said).size).toBe(3);
      expect(said.map((reply) => reply.includes(language === 'ar' ? 'حسنًا، نسيت' : "I've forgotten that"))).toEqual([true, false, false]);
    }
  });

  it('the approved words, exactly (PO, 2026-12-26)', () => {
    expect(forgottenWordsReply('ar', 'UNFINISHED')).toBe('فهمت طلبك، لكن عملية النسيان لم تكتمل بعد.');
    expect(forgottenWordsReply('ar', 'NOT_FOUND')).toBe('لم أتمكن من تحديد ما تقصده ضمن ما أتذكّره. يمكنك توضيحه لأبحث عنه من جديد.');
  });

  it('a yes about one stored fact is answered "forgotten" only when the wider reading is done; what cannot be known is not done', async () => {
    const one = (state: 'FOUND' | 'NOT_FOUND' | 'UNFINISHED') => {
      const made = setup([NILE], { pending: pending('FORGET', NILE) });
      made.repository.unified.mockResolvedValue(true);
      made.repository.forgettingState.mockResolvedValue(state);
      return made;
    };
    expect(await one('UNFINISHED').answer('أيوه')).toMatchObject({ outcome: 'FORGOTTEN', targetMemoryId: NILE.id, answersCommandId: COMMAND, reply: forgottenWordsReply('ar', 'UNFINISHED') });
    for (const state of ['FOUND', 'NOT_FOUND'] as const) expect((await one(state).answer('أيوه'))!.reply).toBe(forgottenReply('ar', NILE.content));
    const failing = one('UNFINISHED');
    failing.repository.unified.mockRejectedValue(new Error('unavailable'));
    expect((await failing.answer('أيوه'))!.reply).toBe(forgottenWordsReply('ar', 'UNFINISHED'));
  });

  it('an understanding she pointed at travels with the question; a correction points at none', async () => {
    const handle = { h: 'u1', readingId: '7e7e7e7e-0000-4000-8000-000000000001' };
    expect((await setup([NILE]).open(forget('u1'), [handle])).sent).toMatchObject({ candidateMemoryIds: [], readingId: handle.readingId });
    expect((await setup([NILE]).open(correct('u1', 'غيرها'), [handle])).sent).not.toHaveProperty('readingId');
  });

  const unlearned = (): PendingMemoryClarification => ({ commandId: COMMAND, kind: 'FORGET', candidateMemoryIds: [], clarifiedTurnContent: 'انسى اللي قلته ده' });
  it('a yes forgets the words, a no changes nothing, anything else is ordinary conversation', async () => {
    expect(await setup([], { pending: unlearned() }).answer('أيوه')).toMatchObject({ kind: 'FORGET', outcome: 'TARGET_NOT_FOUND', answersCommandId: COMMAND, candidateMemoryIds: [] });
    expect(await setup([], { pending: unlearned() }).answer('لا')).toMatchObject({ outcome: 'CLARIFICATION_DECLINED', answersCommandId: COMMAND });
    expect(await setup([], { pending: unlearned() }).answer('الشغل كان متعب')).toBeNull();
  });
});
