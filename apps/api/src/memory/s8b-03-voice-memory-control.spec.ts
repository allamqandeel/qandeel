// S8B-03 (CP1, E8, A16) — spoken Memory commands by band (§4.9.4), on the real Memory-control boundary with the real
// interpreter and evaluator. Only the owner-scoped reads are replaced. The database (finalize v2, migration 0186) enforces
// the same table and is proven against real PostgreSQL by database/verify-migration-0186.mjs (V-MC1 ... V-MC8).
import { MemoryControlService } from './memory-control.service';
import type { MemoryControlRepository } from './memory-control.repository';
import { MemoryWriteEvaluatorService } from './memory-write-evaluator.service';
import {
  clarificationReply, forgettingUnderWayReply, forgottenReply, notHeardClearlyReply, voiceDisableQuestion, voiceForgetQuestion,
} from './memory-control.copy';
import type { MemoryCommandVoiceSource, OpenMemoryQuestion } from './memory-control.types';
import type { MemoryRecord } from './memory.types';
import type { RawMemoryAnswer } from '../reply-intents/reply-intent-markup';

const USER = 'aaaaaaaa-0000-4000-8000-000000000001';
const SESSION = '5e55a000-0000-4000-8000-000000000001';
const TURN = 'cccccccc-0000-4000-8000-000000000001';
const COMMAND = 'dddddddd-0000-4000-8000-000000000001';

function memory(id: string, content: string, overrides: Partial<MemoryRecord> = {}): MemoryRecord {
  return {
    id, user_id: USER, scope: 'USER', type: 'PERSONAL_FACT', content, source: 'USER_STATED', confidence: 0.95, importance: 0.65,
    status: 'ACTIVE', version: 1, created_at: '2026-10-01T00:00:00.000Z', updated_at: '2026-10-01T00:00:00.000Z',
    expires_at: null, supersedes_memory_id: null, subject: 'SELF', ...overrides,
  };
}

const COFFEE = memory('3e3e3e3e-0000-4000-8000-000000000001', 'أنا بحب كافيه النيل');
const TEA = memory('3e3e3e3e-0000-4000-8000-000000000002', 'أنا بحب الشاي');
const OCTOBER = memory('3e3e3e3e-0000-4000-8000-000000000003', 'أنا ساكن في أكتوبر');

function setup(rows: MemoryRecord[], question: OpenMemoryQuestion | null = null) {
  const repository = {
    unified: jest.fn().mockResolvedValue(false),
    listControllable: jest.fn().mockResolvedValue(rows),
    findOwned: jest.fn().mockImplementation(async (_t: string, _u: string, ids: readonly string[]) => rows.filter((row) => ids.includes(row.id))),
    findOpenQuestion: jest.fn().mockResolvedValue(question),
  } as unknown as jest.Mocked<MemoryControlRepository>;
  const service = new MemoryControlService(repository, new MemoryWriteEvaluatorService(), { agrees: async () => true } as never);
  const read = (t: ReturnType<typeof turn>['turn'], act: RawMemoryAnswer['act']) => service.planAnswer(t, question, { question: COMMAND.slice(0, 8), act, ...(act === 'CONFIRM' ? { items: 'ALL' as const } : {}), said: t.content });
  return { repository, service, read };
}

function turn(content: string, source?: MemoryCommandVoiceSource) {
  const readVoiceSource = source ? jest.fn().mockResolvedValue(source) : undefined;
  return {
    readVoiceSource,
    turn: { accessToken: 'token', userId: USER, sessionId: SESSION, sourceTurnId: TURN, content, ...(readVoiceSource ? { readVoiceSource } : {}) },
  };
}

const voice = (band: 'HIGH' | 'MEDIUM' | 'LOW', origin: 'HIGH' | 'MEDIUM' | 'LOW' | null = band): MemoryCommandVoiceSource => ({ turnBand: band, originBand: origin });
const typed = (origin: 'HIGH' | 'MEDIUM' | 'LOW' | null = null): MemoryCommandVoiceSource => ({ turnBand: null, originBand: origin });

describe('S8B-03 spoken Memory commands (E8, §4.9.4)', () => {
  it('an ordinary turn reads no voice source at all', async () => {
    const { service } = setup([COFFEE]);
    const { turn: t, readVoiceSource } = turn('النهارده كان يوم طويل', voice('HIGH'));
    await expect(service.plan(t)).resolves.toBeNull();
    expect(readVoiceSource).not.toHaveBeenCalled();
  });

  it('a typed command is planned exactly as before (no reader, or a typed source)', async () => {
    const { service } = setup([COFFEE]);
    const before = await service.plan(turn('انسى إني بحب كافيه النيل.').turn);
    const after = await service.plan(turn('انسى إني بحب كافيه النيل.', typed()).turn);
    expect(before).toEqual({ kind: 'FORGET', outcome: 'FORGOTTEN', targetMemoryId: COFFEE.id, candidateMemoryIds: [],
      reply: forgottenReply('ar'), replyIfChanged: expect.any(String) });
    expect(after).toEqual(before);
  });

  it.each([['HIGH', 0.90], ['MEDIUM', 0.75]] as const)('REMEMBER from %s is REMEMBERED at the band score %s', async (band, score) => {
    const { service } = setup([]);
    const { turn: t, readVoiceSource } = turn('افتكر إني بحب القهوة', voice(band));
    const plan = await service.plan(t);
    expect(readVoiceSource).toHaveBeenCalledWith(undefined);
    expect(plan).toMatchObject({ kind: 'REMEMBER', outcome: 'REMEMBERED', subject: 'SELF', newMemory: { confidence: score } });
  });

  it.each([
    ['افتكر إني بحب القهوة', 'REMEMBER'],
    ['انسى إني بحب كافيه النيل.', 'FORGET'],
    ['متعتمدش على إني بحب الشاي', 'DISABLE'],
  ] as const)('LOW: «%s» changes nothing - NOT_HEARD_CLEARLY with C-54', async (content, kind) => {
    const { service } = setup([COFFEE, TEA, OCTOBER]);
    await expect(service.plan(turn(content, voice('LOW')).turn)).resolves.toEqual({
      kind, outcome: 'NOT_HEARD_CLEARLY', candidateMemoryIds: [], reply: notHeardClearlyReply('ar'),
    });
  });

  it('LOW: an inspection still answers (read only)', async () => {
    const { service } = setup([COFFEE]);
    await expect(service.plan(turn('إيه اللي فاكره عني؟', voice('LOW')).turn)).resolves.toMatchObject({ kind: 'INSPECT', outcome: 'INSPECTED' });
  });

  it.each(['HIGH', 'MEDIUM'] as const)('a spoken FORGET from %s is never executed: it asks the C-55 confirmation', async (band) => {
    const { service } = setup([COFFEE]);
    await expect(service.plan(turn('انسى إني بحب كافيه النيل.', voice(band)).turn)).resolves.toEqual({
      kind: 'FORGET', outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: [COFFEE.id], reply: voiceForgetQuestion('ar', COFFEE.content),
    });
  });

  it('on the one path a named fact is forgotten at once and said to be unfinished when typed; spoken, it still asks first (0310)', async () => {
    const { service, repository } = setup([COFFEE]);
    repository.unified.mockResolvedValue(true);
    await expect(service.plan(turn('انسى إني بحب كافيه النيل.').turn)).resolves.toMatchObject({ outcome: 'FORGOTTEN', targetMemoryId: COFFEE.id, reply: forgettingUnderWayReply('ar') });
    await expect(service.plan(turn('انسى إني بحب كافيه النيل.', voice('HIGH')).turn)).resolves.toEqual({
      kind: 'FORGET', outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: [COFFEE.id], reply: voiceForgetQuestion('ar', COFFEE.content),
    });
  });

  it('a spoken DISABLE asks the C-56 confirmation', async () => {
    const { service } = setup([TEA]);
    await expect(service.plan(turn('متعتمدش على إني بحب الشاي', voice('HIGH')).turn)).resolves.toEqual({
      kind: 'DISABLE', outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: [TEA.id], reply: voiceDisableQuestion('ar', TEA.content),
    });
  });

  // QAN-BL-INTEL-52: a spoken correction is never read from its words; it is the answer to the question a reply opened
  // (memory-control.confirmation.spec.ts: the wording is the confirmed one, and a LOW or MEDIUM answer executes nothing).
  it.each(['HIGH', 'MEDIUM', 'LOW'] as const)('a spoken change of what is remembered is ordinary speech at %s: it writes and asks nothing', async (band) => {
    const { service } = setup([OCTOBER]);
    await expect(service.plan(turn('أنا مش ساكن في أكتوبر، أنا ساكن في طنطا.', voice(band)).turn)).resolves.toBeNull();
  });

  describe('answers to a question', () => {
    const forgetQuestion: OpenMemoryQuestion = { commandId: COMMAND, kind: 'FORGET', askedFor: 'انسى إني بحب كافيه النيل.', given: true, options: [{ number: 1, memoryId: COFFEE.id, text: COFFEE.content }], wording: null };

    it.each([
      ['typed', typed('HIGH')],
      ['HIGH', voice('HIGH')],
    ] as const)('a %s «أيوه» executes the confirmed FORGET', async (_name, source) => {
      const { read } = setup([COFFEE], forgetQuestion);
      const { turn: t, readVoiceSource } = turn('أيوه', source);
      await expect(read(t, 'CONFIRM')).resolves.toMatchObject({ kind: 'FORGET', outcome: 'FORGOTTEN', targetMemoryId: COFFEE.id, answersCommandId: COMMAND });
      expect(readVoiceSource).toHaveBeenCalledWith(COMMAND);
    });

    it.each(['MEDIUM', 'LOW'] as const)('a %s answer is not accepted: nothing changes (C-54)', async (band) => {
      const { read } = setup([COFFEE], forgetQuestion);
      await expect(read(turn('أيوه', voice(band, 'HIGH')).turn, 'CONFIRM')).resolves.toEqual({
        kind: 'FORGET', outcome: 'NOT_HEARD_CLEARLY', candidateMemoryIds: [], reply: notHeardClearlyReply('ar'),
      });
    });

    it('a typed answer to a voice REMEMBER question keeps that message\'s words at its band score', async () => {
      const { read } = setup([], { commandId: COMMAND, kind: 'REMEMBER', askedFor: 'افتكر إن سلمى بتحب الرسم', given: true, options: [], wording: null });
      await expect(read(turn('عن أختي', typed('MEDIUM')).turn, 'OTHER')).resolves.toMatchObject({
        kind: 'REMEMBER', outcome: 'REMEMBERED', answersCommandId: COMMAND, newMemory: { confidence: 0.75 },
      });
    });
  });

  it('C-54 ... C-56 are the approved bytes', () => {
    expect(notHeardClearlyReply('ar')).toBe('لم تكن الرسالة الصوتية واضحة بما يكفي لتنفيذ هذا الطلب، لذلك لم أغيّر شيئًا. يمكن كتابة الطلب أو تسجيله من جديد.');
    expect(notHeardClearlyReply('en')).toBe("The voice message wasn't clear enough to act on this request, so I haven't changed anything. The request can be typed or recorded again.");
    expect(voiceForgetQuestion('ar', 'x')).toBe('هل المقصود نسيان «x»؟');
    expect(voiceForgetQuestion('en', 'x')).toBe('Should I forget “x”?');
    expect(voiceDisableQuestion('ar', 'x')).toBe('هل المقصود التوقف عن الاعتماد على «x»؟');
    expect(voiceDisableQuestion('en', 'x')).toBe('Should I stop relying on “x”?');
  });
});
