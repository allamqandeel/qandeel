// ISR-01 (QAN-BL-INTEL-26, PO 2026-12-18) — a numeric / ordinal answer to a Memory clarification names the option AS IT WAS
// ASKED. The pending question keeps the ids it showed, in the order it showed them (memory_control_commands
// .candidate_memory_ids, read by pending_memory_clarification_v1). When one of them is deleted between the question and the
// answer, the number must not slide onto a neighbour: it either still names the same Memory, or - when that Memory is the
// one that is gone - the question is asked again with the Memories that remain, in the existing clarification copy.
// The real Memory-control boundary, interpreter and evaluator; only the owner-scoped reads are replaced.
import { MemoryControlService } from './memory-control.service';
import type { MemoryControlRepository } from './memory-control.repository';
import { MemoryWriteEvaluatorService } from './memory-write-evaluator.service';
import { clarificationReply, forgottenReply, plainReply } from './memory-control.copy';
import type { PendingMemoryClarification } from './memory-control.types';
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
function setup(remaining: MemoryRecord[], kind: PendingMemoryClarification['kind'] = 'FORGET') {
  const pending: PendingMemoryClarification = {
    commandId: COMMAND, kind, candidateMemoryIds: ASKED.map(({ id }) => id), clarifiedTurnContent: 'انسى إني بحب كافيه',
  };
  const repository = {
    unified: jest.fn().mockResolvedValue(false),
    listControllable: jest.fn().mockResolvedValue(remaining),
    findOwned: jest.fn().mockImplementation(async (_t: string, _u: string, ids: readonly string[]) => remaining.filter((row) => ids.includes(row.id))),
    findCompoundCoverage: jest.fn().mockResolvedValue(new Map()),
    findPendingClarification: jest.fn().mockResolvedValue(pending),
    findPendingSubjectClarification: jest.fn().mockResolvedValue(undefined),
    findPendingCorrectionSubjectClarification: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<MemoryControlRepository>;
  const service = new MemoryControlService(repository, new MemoryWriteEvaluatorService());
  const answer = (content: string) => service.plan({ accessToken: 'token', userId: USER, sessionId: SESSION, sourceTurnId: TURN, content });
  return { answer };
}

const forgets = (target: MemoryRecord) => ({
  kind: 'FORGET', outcome: 'FORGOTTEN', targetMemoryId: target.id, candidateMemoryIds: [], answersCommandId: COMMAND,
  reply: forgottenReply('ar', target.content), replyIfChanged: plainReply('ar', 'TARGET_CHANGED'),
});
const asksAgain = (options: MemoryRecord[]) => ({
  kind: 'FORGET', outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: options.map(({ id }) => id), answersCommandId: COMMAND,
  reply: clarificationReply('ar', options.map(({ content }) => content), false, options.map(({ subject }) => subject)),
});

describe('a numeric answer to a Memory clarification names the option as it was asked (QAN-BL-INTEL-26)', () => {
  it.each([['1', NILE], ['2', ZAMALEK], ['3', MAADI], ['٢', ZAMALEK], ['التاني', ZAMALEK], ['الثالث', MAADI]] as const)(
    'the unchanged list: «%s» picks the Memory shown at that place', async (words, target) => {
      await expect(setup(ASKED).answer(words)).resolves.toEqual(forgets(target));
    });

  it.each([['2', ZAMALEK], ['3', MAADI], ['التالت', MAADI]] as const)(
    'the FIRST option deleted since the question: «%s» still names the same Memory, not the one after it', async (words, target) => {
      await expect(setup([ZAMALEK, MAADI]).answer(words)).resolves.toEqual(forgets(target));
    });

  it.each(['2', '٢', 'التاني', 'second'])(
    'the option the answer names («%s») was deleted: no neighbour is picked, the question is asked again with what remains', async (words) => {
      const plan = await setup([NILE, MAADI]).answer(words);
      expect(plan).toEqual({ ...asksAgain([NILE, MAADI]), ...(words === 'second' ? { reply: expect.any(String) } : {}) });
      expect(plan?.targetMemoryId).toBeUndefined();
      expect(plan?.reply).not.toContain('الزمالك');
    });

  it('«1» when the first option was deleted asks again; it never becomes the second', async () => {
    const plan = await setup([ZAMALEK, MAADI]).answer('1');
    expect(plan).toEqual(asksAgain([ZAMALEK, MAADI]));
    expect(plan?.reply).not.toContain('النيل');
  });

  it('«3» when only the third was deleted asks again (it was in range when asked, and is gone)', async () => {
    await expect(setup([NILE, ZAMALEK]).answer('3')).resolves.toEqual(asksAgain([NILE, ZAMALEK]));
  });

  it('the negative control: indexing the SHORTENED list would have forgotten a different Memory', async () => {
    const remaining = [NILE, MAADI];
    const plan = await setup(remaining).answer('2');
    expect(remaining[1]).toBe(MAADI);                      // what the old lookup selected
    expect(plan?.outcome).toBe('CLARIFICATION_REQUIRED');
    expect(plan?.targetMemoryId).not.toBe(MAADI.id);
  });

  it('a number outside the asked list asks again, as before', async () => {
    await expect(setup(ASKED).answer('5')).resolves.toEqual(asksAgain(ASKED));
    await expect(setup([NILE, MAADI]).answer('5')).resolves.toEqual(asksAgain([NILE, MAADI]));
  });

  it('every asked option deleted: nothing is pending for this answer (ordinary conversation), as before', async () => {
    await expect(setup([]).answer('2')).resolves.toBeNull();
  });

  it('a number names a place in a DISABLE question the same way', async () => {
    const plan = await setup([NILE, MAADI], 'DISABLE').answer('3');
    expect(plan).toMatchObject({ kind: 'DISABLE', outcome: 'DISABLED', targetMemoryId: MAADI.id, answersCommandId: COMMAND });
  });
});

describe('the non-numeric answers are unchanged', () => {
  it('words naming one remaining option pick it, with or without a deleted option', async () => {
    await expect(setup(ASKED).answer('المعادي')).resolves.toEqual(forgets(MAADI));
    await expect(setup([NILE, MAADI]).answer('المعادي')).resolves.toEqual(forgets(MAADI));
  });

  it('words naming the deleted option resolve to nothing: ordinary conversation, never a neighbour', async () => {
    await expect(setup([NILE, MAADI]).answer('الزمالك')).resolves.toBeNull();
  });

  it('«لا» declines', async () => {
    await expect(setup([NILE, MAADI]).answer('لا')).resolves.toEqual({
      kind: 'FORGET', outcome: 'CLARIFICATION_DECLINED', candidateMemoryIds: [], answersCommandId: COMMAND, reply: plainReply('ar', 'CLARIFICATION_DECLINED'),
    });
  });

  it('«ايوه» and «كلهم» to several options ask again, as before', async () => {
    await expect(setup(ASKED).answer('ايوه')).resolves.toEqual(asksAgain(ASKED));
    await expect(setup(ASKED).answer('كلهم')).resolves.toMatchObject({ outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: ASKED.map(({ id }) => id) });
  });
});
