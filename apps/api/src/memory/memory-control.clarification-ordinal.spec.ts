// ISR-01 (QAN-BL-INTEL-26, PO 2026-12-18) — a numeric / ordinal answer to a Memory clarification names the option AS IT WAS
// ASKED. The pending question keeps the ids it showed, in the order it showed them (memory_control_commands
// .candidate_memory_ids, read by pending_memory_clarification_v1). When one of them is deleted between the question and the
// answer, the number must not slide onto a neighbour: it either still names the same Memory, or - when that Memory is the
// one that is gone - the question is asked again with the Memories that remain, in the existing clarification copy.
// 0320: which number the words mean is Luna's to read; what is proven here is what the app does with the number she read.
// The real Memory-control boundary, interpreter and evaluator; only the owner-scoped reads are replaced.
import { MemoryControlService } from './memory-control.service';
import type { MemoryControlRepository } from './memory-control.repository';
import { MemoryWriteEvaluatorService } from './memory-write-evaluator.service';
import { clarificationReply, forgottenReply, plainReply } from './memory-control.copy';
import type { OpenMemoryQuestion } from './memory-control.types';
import type { MemoryRecord } from './memory.types';

const USER = 'aaaaaaaa-0000-4000-8000-000000000001';
const SESSION = '5e55a000-0000-4000-8000-000000000001';
const TURN = 'cccccccc-0000-4000-8000-000000000001';
const COMMAND = 'dddddddd-0000-4000-8000-000000000001';

function memory(id: string, content: string): MemoryRecord {
  return {
    id, user_id: USER, scope: 'USER', type: 'PERSONAL_FACT', content, source: 'USER_STATED', confidence: 0.95, importance: 0.65,
    status: 'ACTIVE', version: 1, created_at: '2026-10-01T00:00:00.000Z', updated_at: '2026-10-01T00:00:00.000Z',
    expires_at: null, supersedes_memory_id: null, subject: 'SELF',
  };
}

const NILE = memory('3e3e3e3e-0000-4000-8000-000000000001', 'أنا بحب كافيه النيل');
const ZAMALEK = memory('3e3e3e3e-0000-4000-8000-000000000002', 'أنا بحب كافيه الزمالك');
const MAADI = memory('3e3e3e3e-0000-4000-8000-000000000003', 'أنا بحب كافيه المعادي');
const ASKED = [NILE, ZAMALEK, MAADI];

/** The question as it was asked: the three Memories, in this order. `remaining` is what the owner's read still returns. */
function setup(remaining: MemoryRecord[], kind: OpenMemoryQuestion['kind'] = 'FORGET') {
  const question: OpenMemoryQuestion = {
    commandId: COMMAND, kind, askedFor: 'انسى إني بحب كافيه', given: true, wording: null,
    options: ASKED.flatMap(({ id, content }, at) => (remaining.some((row) => row.id === id) ? [{ number: at + 1, memoryId: id, text: content }] : [])),
  };
  const repository = {
    unified: jest.fn().mockResolvedValue(false),
    findOwned: jest.fn().mockImplementation(async (_t: string, _u: string, ids: readonly string[]) => remaining.filter((row) => ids.includes(row.id))),
    findCompoundCoverage: jest.fn().mockResolvedValue(new Map()),
  } as unknown as jest.Mocked<MemoryControlRepository>;
  const service = new MemoryControlService(repository, new MemoryWriteEvaluatorService(), { agrees: async () => true } as never);
  const read = (act: 'CONFIRM' | 'REFUSE', items?: readonly number[] | 'ALL') => service.planAnswer(
    { accessToken: 'token', userId: USER, sessionId: SESSION, sourceTurnId: TURN, content: 'دي اللي قصدي' }, question,
    { question: COMMAND.slice(0, 8), act, ...(items ? { items } : {}), said: 'دي اللي قصدي' });
  return { answer: (...items: number[]) => read('CONFIRM', items), all: () => read('CONFIRM', 'ALL'), refuse: () => read('REFUSE') };
}

const forgets = (target: MemoryRecord, ...further: MemoryRecord[]) => ({
  kind: 'FORGET', outcome: 'FORGOTTEN', targetMemoryId: target.id, candidateMemoryIds: further.map(({ id }) => id), answersCommandId: COMMAND,
  reply: forgottenReply('ar'), replyIfChanged: plainReply('ar', 'TARGET_CHANGED'),
});
const asksAgain = (options: MemoryRecord[]) => ({
  kind: 'FORGET', outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: options.map(({ id }) => id), answersCommandId: COMMAND,
  reply: clarificationReply('ar', options.map(({ content }) => content), false, options.map(({ subject }) => subject)),
});

describe('a number names the option as it was asked (QAN-BL-INTEL-26)', () => {
  it.each([[1, NILE], [2, ZAMALEK], [3, MAADI]] as const)('the unchanged list: %s is the Memory shown at that place', async (number, target) => {
    await expect(setup(ASKED).answer(number)).resolves.toEqual(forgets(target));
  });

  it.each([[2, ZAMALEK], [3, MAADI]] as const)('the FIRST option deleted since the question: %s still names the same Memory, not the one after it', async (number, target) => {
    await expect(setup([ZAMALEK, MAADI]).answer(number)).resolves.toEqual(forgets(target));
  });

  it.each([[1, [ZAMALEK, MAADI], 'النيل'], [2, [NILE, MAADI], 'الزمالك'], [3, [NILE, ZAMALEK], 'المعادي']] as const)(
    'option %s was deleted: no neighbour is picked, the question is asked again with what remains', async (number, remaining, gone) => {
      const plan = await setup([...remaining]).answer(number);
      expect(plan).toEqual(asksAgain([...remaining]));
      expect(plan?.targetMemoryId).toBeUndefined();
      expect(plan?.reply).not.toContain(gone);
    });

  it('the negative control: indexing the SHORTENED list would have forgotten a different Memory', async () => {
    const remaining = [NILE, MAADI];
    const plan = await setup(remaining).answer(2);
    expect(remaining[1]).toBe(MAADI);
    expect(plan?.outcome).toBe('CLARIFICATION_REQUIRED');
  });

  it('a number outside the asked list asks again', async () => {
    await expect(setup(ASKED).answer(5)).resolves.toEqual(asksAgain(ASKED));
    await expect(setup([NILE, MAADI]).answer(5)).resolves.toEqual(asksAgain([NILE, MAADI]));
    // One that can be carried out does not excuse one that cannot: nothing is done by halves.
    await expect(setup(ASKED).answer(1, 5)).resolves.toEqual(asksAgain(ASKED));
  });

  it('several, or all of them, are taken together by one command (0320)', async () => {
    await expect(setup(ASKED).answer(1, 3)).resolves.toEqual(forgets(NILE, MAADI));
    await expect(setup(ASKED).all()).resolves.toEqual(forgets(NILE, ZAMALEK, MAADI));
    await expect(setup([NILE, MAADI]).all()).resolves.toEqual(forgets(NILE, MAADI));
    // One corrected statement is one fact's.
    await expect(setup(ASKED, 'CORRECT').all()).resolves.toMatchObject({ kind: 'CORRECT', outcome: 'CLARIFICATION_REQUIRED' });
  });

  it('a number names a place in a DISABLE question the same way', async () => {
    const plan = await setup([NILE, MAADI], 'DISABLE').answer(3);
    expect(plan).toMatchObject({ kind: 'DISABLE', outcome: 'DISABLED', targetMemoryId: MAADI.id, answersCommandId: COMMAND });
  });

  it('a refusal declines', async () => {
    await expect(setup([NILE, MAADI]).refuse()).resolves.toEqual({
      kind: 'FORGET', outcome: 'CLARIFICATION_DECLINED', candidateMemoryIds: [], answersCommandId: COMMAND, reply: plainReply('ar', 'CLARIFICATION_DECLINED'),
    });
  });
});
