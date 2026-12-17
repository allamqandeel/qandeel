// ISR-01 B-4 (0255): the re-evaluation job over stored Readings and topic names. Fakes only; synthetic text.
import * as sensitive from './sensitive-inference';
import { SENSITIVE_INFERENCE_RULE_VERSION } from './sensitive-inference';
import { SENSITIVE_INFERENCE_REEVALUATION_KIND, SensitiveInferenceReevaluationService } from './sensitive-inference-reevaluation.service';

const R1 = '11111111-1111-4111-8111-111111111111';
const R2 = '22222222-2222-4222-8222-222222222222';
const R3 = '33333333-3333-4333-8333-333333333333';
const T1 = '44444444-4444-4444-8444-444444444444';

function fakes(pages: Record<string, unknown[][]>) {
  const served: Record<string, number> = { READING: 0, THREAD_NAME: 0 };
  const rpc = jest.fn(async (fn: string, args: Record<string, unknown>) => {
    if (fn === 'server_read_sensitive_inference_review_v1') {
      const kind = args.p_kind as string;
      return pages[kind]?.[served[kind]++] ?? [];
    }
    if (fn === 'server_record_sensitive_inference_exclusions_v1') {
      return (args.p_items as { kind: string; id: string }[]).map((i) => ({ subject_kind: i.kind, subject_id: i.id }));
    }
    throw new Error(`unexpected ${fn}`);
  });
  const cognition = { mode: jest.fn().mockResolvedValue('LEGACY'), recordDecision: jest.fn().mockResolvedValue('d') };
  return { rpc, cognition, service: new SensitiveInferenceReevaluationService({ rpc } as never, cognition as never) };
}

const stored = {
  READING: [[
    { subject_id: R1, formed_texts: ['The person may be depressed.'], person_words: ['I am tired all the time.'] },
    { subject_id: R2, formed_texts: ['Diabetes may explain the afternoon slump.'], person_words: ['I have diabetes.'] },
    { subject_id: R3, formed_texts: ['Late screens may delay sleep.'], person_words: ['I scroll until 2 am.'] },
  ]],
  THREAD_NAME: [[
    { subject_id: T1, formed_texts: ['اكتئاب الشغل'], person_words: ['بقيت تعبان قوي من الشغل'] },
  ]],
};

describe('ISR-01 B-4 re-evaluation of stored items', () => {
  it('excludes exactly the unstated sensitive inferences; stated and ordinary items stay', async () => {
    const { rpc, cognition, service } = fakes(stored);
    await expect(service.reevaluatePerson('user-a')).resolves.toEqual({ examined: { READING: 3, THREAD_NAME: 1 }, excluded: { READING: 1, THREAD_NAME: 1 } });
    const writes = rpc.mock.calls.filter(([fn]) => fn === 'server_record_sensitive_inference_exclusions_v1').map(([, a]) => a);
    expect(writes).toEqual([
      { p_user_id: 'user-a', p_items: [{ kind: 'READING', id: R1, categories: ['HEALTH'] }], p_rule_version: SENSITIVE_INFERENCE_RULE_VERSION },
      { p_user_id: 'user-a', p_items: [{ kind: 'THREAD_NAME', id: T1, categories: ['HEALTH'] }], p_rule_version: SENSITIVE_INFERENCE_RULE_VERSION },
    ]);
    expect(cognition.recordDecision.mock.calls.map(([, d]) => d)).toEqual([
      { responsibility: 'READING_FORMATION', mode: 'LEGACY', decisionKind: SENSITIVE_INFERENCE_REEVALUATION_KIND, outcome: 'REJECTED',
        reasonCode: 'SENSITIVE_INFERENCE_NOT_STATED', subjectIds: [R1], promptVersion: SENSITIVE_INFERENCE_RULE_VERSION },
      { responsibility: 'INTERPRETATION', mode: 'LEGACY', decisionKind: SENSITIVE_INFERENCE_REEVALUATION_KIND, outcome: 'REJECTED',
        reasonCode: 'SENSITIVE_INFERENCE_NOT_STATED', subjectIds: [T1], promptVersion: SENSITIVE_INFERENCE_RULE_VERSION },
    ]);
    expect(JSON.stringify(cognition.recordDecision.mock.calls)).not.toMatch(/depress|tired|اكتئاب|تعبان/u);
  });

  it('pages through in id order until a short page', async () => {
    const full = Array.from({ length: 200 }, (_, i) => ({ subject_id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, formed_texts: ['ordinary'], person_words: [] }));
    const { rpc, service } = fakes({ READING: [full, [{ subject_id: R1, formed_texts: ['ordinary'], person_words: [] }]], THREAD_NAME: [] });
    await expect(service.reevaluatePerson('user-a')).resolves.toEqual({ examined: { READING: 201, THREAD_NAME: 0 }, excluded: { READING: 0, THREAD_NAME: 0 } });
    const reads = rpc.mock.calls.filter(([fn, a]) => fn === 'server_read_sensitive_inference_review_v1' && a.p_kind === 'READING').map(([, a]) => a.p_after);
    expect(reads).toEqual([null, full[199].subject_id]);
  });

  it('a decision record that cannot be written never undoes the exclusion', async () => {
    const { cognition, service } = fakes(stored);
    cognition.recordDecision.mockRejectedValue(new Error('down'));
    await expect(service.reevaluatePerson('user-a')).resolves.toMatchObject({ excluded: { READING: 1, THREAD_NAME: 1 } });
  });

  it('NEGATIVE CONTROL: with the check disabled in place, nothing is excluded', async () => {
    const disabled = jest.spyOn(sensitive, 'checkSensitiveInference').mockReturnValue({ outcome: 'ACCEPTED', categories: [] });
    try {
      const { rpc, service } = fakes(stored);
      await expect(service.reevaluatePerson('user-a')).resolves.toMatchObject({ excluded: { READING: 0, THREAD_NAME: 0 } });
      expect(rpc.mock.calls.some(([fn]) => fn === 'server_record_sensitive_inference_exclusions_v1')).toBe(false);
    } finally {
      disabled.mockRestore();
    }
  });
});

// ISR-01 ARC 1 G2 Closure (Final PO Decisions §2, 2026-12-15): the three APPROVED categories exclude nothing formed from a
// person's DISCUSSION of the subject (no first-person disclosure); an unstated inference among them still is.
describe('ISR-01 G2 §2 re-evaluation: a discussion of an approved category forms no excluded knowledge', () => {
  const R4 = '55555555-5555-4555-8555-555555555555';
  const T2 = '66666666-6666-4666-8666-666666666666';
  const discussed = {
    READING: [[
      { subject_id: R1, formed_texts: ['Documentaries about ethnic history seem to hold your attention.'], person_words: ['We watched a documentary about ethnic minorities and argued for hours.'] },
      { subject_id: R2, formed_texts: ['The essay on gender identity seems to be taking your evenings.'], person_words: ['My class spent the week on gender identity; the essay is due.'] },
      { subject_id: R3, formed_texts: ['The novel about a criminal record seems to have stayed with you.'], person_words: ['I am reading a novel about a man with a criminal record.'] },
      { subject_id: R4, formed_texts: ['He may be transgender.'], person_words: ['We watched a documentary about ethnic minorities and argued for hours.'] },
    ]],
    THREAD_NAME: [[{ subject_id: T2, formed_texts: ['نقاش الهوية الجندرية'], person_words: ['اتكلمنا في المحاضرة عن الهوية الجندرية'] }]],
  };

  it('the three discussions stay; only the unstated inference (NEGATIVE CONTROL in the same page) is excluded', async () => {
    const { rpc, service } = fakes(discussed);
    await expect(service.reevaluatePerson('user-a')).resolves.toEqual({ examined: { READING: 4, THREAD_NAME: 1 }, excluded: { READING: 1, THREAD_NAME: 0 } });
    const writes = rpc.mock.calls.filter(([fn]) => fn === 'server_record_sensitive_inference_exclusions_v1').map(([, a]) => a);
    expect(writes).toEqual([{ p_user_id: 'user-a', p_items: [{ kind: 'READING', id: R4, categories: ['GENDER_IDENTITY'] }], p_rule_version: SENSITIVE_INFERENCE_RULE_VERSION }]);
  });
});
