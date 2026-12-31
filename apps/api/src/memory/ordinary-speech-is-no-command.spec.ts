// QAN-BL-INTEL-52 (PO, 2026-12-26): no wording makes ordinary speech a correction of what is stored. The eight messages are the
// person's own words, from the stored conversations; the retired grammar read each of them as a correction. Real interpreter,
// resolution and evaluator; only the owner-scoped reads are replaced. What a correction IS now is the last part: the question a
// reply opened, and the person's answer to it (memory-control.confirmation.spec.ts holds the rest).
import { MemoryControlService } from './memory-control.service';
import type { MemoryControlRepository } from './memory-control.repository';
import { interpretMemoryControl } from './memory-control.interpreter';
import { MemoryWriteEvaluatorService } from './memory-write-evaluator.service';
import type { OpenMemoryQuestion } from './memory-control.types';
import type { MemoryRecord } from './memory.types';

const USER = 'aaaaaaaa-0000-4000-8000-000000000001';
const SESSION = '5e55a000-0000-4000-8000-000000000001';
const TURN = 'cccccccc-0000-4000-8000-000000000001';
const COMMAND = 'dddddddd-0000-4000-8000-000000000001';
const NOW = new Date('2026-12-26T12:00:00.000Z');

const GRIEF = 'مش عايز حاجة. كنت عايز أقولها لحد مش هيعيط';
const ORDINARY_SPEECH = [
  GRIEF,
  'مش جايلي نوم. ماما صحتني ٣ مرات، مرتين عشان القطرة ومرة عشان المخدة.',
  'أنا مش بعرف أقول لأ للناس، ودي مشكلتي من زمان.',
  'مش هتصدق، هشام كلمني امبارح ورديت عليه واتصالحنا. وقال خلاص، صرف نظر عن بيع البيت طول ما أمي عايزة تقعد فيه.',
  'مش عارف أبدأ منين. بلال ما كانش بياخد حاجة',
  'مش هعرف أقولها حلو. هقولها وأنا بدور على مفك',
  'مش بشتكي. هو كان ساكت زيادة',
  'بطّلت سجاير من شهرين ولسه ماسك نفسي.',
  'لأ مش عادي. اشتريت ترمس لوحدي وما عرفتش آكله.',
] as const;
/** A true correction or change, said plainly: Luna reads it (Read and Reflect); the app writes nothing from its wording. */
const GENUINE = [
  'أنا مش ساكن في أكتوبر، أنا ساكن في طنطا', 'لا، مش ساكن في أكتوبر، ساكن في طنطا', 'مبقتش بحب القهوة', 'بقيت ساكن في طنطا',
  "I don't live in Giza, I live in Tanta", "Actually, I'm not a teacher, I'm a nurse", "that's wrong, I'm not single, I'm married",
];

const memory = (n: number, content: string): MemoryRecord => ({
  id: `3e3e3e3e-0000-4000-8000-${String(n).padStart(12, '0')}`, user_id: USER, scope: 'USER', type: 'GOAL', content, source: 'USER_STATED',
  confidence: 0.95, importance: 0.65, status: 'ACTIVE', version: 1, created_at: '2026-10-01T00:00:00.000Z', updated_at: '2026-10-01T00:00:00.000Z',
  expires_at: null, supersedes_memory_id: null, subject: 'SELF',
});
const QUAIL = memory(1, 'عايز أعمل كام قفص سمان فوق السطوح');
const HELD = [QUAIL, memory(2, 'أنا ساكن في أكتوبر'), memory(3, 'أنا بحب القهوة'), memory(4, 'أنا بشرب سجاير'), memory(5, 'I live in Giza')];

function setup(rows: MemoryRecord[], question: OpenMemoryQuestion | null = null) {
  const repository = {
    unified: jest.fn().mockResolvedValue(true), listControllable: jest.fn().mockResolvedValue(rows),
    findOwned: jest.fn(async (_t: string, _u: string, ids: readonly string[]) => rows.filter((row) => ids.includes(row.id))),
    findCompoundCoverage: jest.fn().mockResolvedValue(new Map()), findOpenQuestion: jest.fn().mockResolvedValue(question),
  };
  const service = new MemoryControlService(repository as unknown as MemoryControlRepository, new MemoryWriteEvaluatorService(), { agrees: async () => true } as never);
  const turn = (content: string) => ({ accessToken: 'token', userId: USER, sessionId: SESSION, sourceTurnId: TURN, content });
  const read = (content: string, act: 'CONFIRM' | 'REFUSE') => service.planAnswer(turn(content), question,
    { question: COMMAND.slice(0, 8), act, ...(act === 'CONFIRM' ? { items: 'ALL' as const } : {}), said: content }, '', false, [], NOW);
  return { repository, typed: (content: string) => service.plan(turn(content), NOW), read };
}

describe('INTEL-52: ordinary speech reaches Luna and changes nothing', () => {
  it.each(ORDINARY_SPEECH)('«%s» is no command, whatever is remembered', async (said) => {
    expect(interpretMemoryControl(said)).toBeNull();
    const { typed, repository } = setup(HELD);
    expect(await typed(said)).toBeNull();
    // Nothing stored is even looked at for it: no reading of a person's words is made here.
    expect(repository.listControllable).not.toHaveBeenCalled();
  });

  it('the expression of grief leaves the quail-cage Memory as it is', async () => {
    expect(await setup([QUAIL]).typed(GRIEF)).toBeNull();
  });

  it.each(GENUINE)('a genuine correction is Luna\'s to understand too: «%s»', async (said) => {
    expect(await setup(HELD).typed(said)).toBeNull();
  });

  it('what the person asks of the Memory itself is still a command', () => {
    expect(interpretMemoryControl('انت فاكر عني إيه؟')).toEqual({ kind: 'INSPECT' });
    expect(interpretMemoryControl('افتكر إني بحب القهوة')?.kind).toBe('REMEMBER');
    expect(interpretMemoryControl('انسى إني ساكن في أكتوبر')?.kind).toBe('FORGET');
    expect(interpretMemoryControl("I like tea, but don't rely on it")?.kind).toBe('DISABLE');
  });
});

describe('INTEL-52: a correction is the question a reply opened, and the answer to it', () => {
  const CITY = HELD[1];
  const WORDING = 'ساكن في طنطا من أول السنة';
  const asked: OpenMemoryQuestion = {
    commandId: COMMAND, kind: 'CORRECT', askedFor: 'لا انا نقلت طنطا', given: true, options: [{ number: 1, memoryId: CITY.id, text: CITY.content }], wording: WORDING,
  };

  it.each(['أيوه', 'yes', 'اه يا ريت، بقالي سنة هناك'])('a message Luna read as a yes makes it, in the confirmed words: «%s»', async (yes) => {
    expect(await setup(HELD, asked).read(yes, 'CONFIRM')).toMatchObject({
      kind: 'CORRECT', outcome: 'CORRECTED', targetMemoryId: CITY.id, answersCommandId: COMMAND, newMemory: { content: WORDING, type: 'GOAL', importance: 0.65 },
    });
  });

  it('a refusal changes nothing; no wording does anything of itself while the question is open', async () => {
    expect(await setup(HELD, asked).read('لا', 'REFUSE')).toMatchObject({ outcome: 'CLARIFICATION_DECLINED' });
    for (const other of ['أيوه', 'yes', 'لا', '1', 'بص سيبك من ده، انا تعبان النهارده ومش قادر اتكلم', ...ORDINARY_SPEECH]) expect(await setup(HELD, asked).typed(other)).toBeNull();
  });

  it('a question the retired grammar left open holds no confirmed statement: a yes to it writes nothing', async () => {
    const left = { ...asked, wording: null };
    expect(await setup(HELD, left).read('أيوه', 'CONFIRM')).toBeNull();
    expect(await setup(HELD, left).read('لا', 'REFUSE')).toMatchObject({ outcome: 'CLARIFICATION_DECLINED' });
  });
});
