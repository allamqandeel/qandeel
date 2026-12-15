// ISR-01 ARC 1 Final Corrective Round, B-4 - the sensitive-inference check at formation (hypothesis candidates, topic names,
// live labels, Retrieval Keys), its decision records and its negative controls. Synthetic text only; no provider.
import * as sensitive from './sensitive-inference';
import {
  checkSensitiveInference, SENSITIVE_CATEGORIES, SENSITIVE_INFERENCE_INSTRUCTION, SENSITIVE_INFERENCE_REASON,
  SENSITIVE_INFERENCE_RULE_VERSION, SENSITIVE_MATTERS, TOPIC_NAME_SENSITIVE_REPAIR,
} from './sensitive-inference';
import { recordSensitiveInferenceRejections, sensitiveFreeRetrievalKeys, SENSITIVE_INFERENCE_DECISION_KIND } from './sensitive-inference-decisions';
import { HypothesisGenerationService } from '../hypothesis/hypothesis-generation.service';
import { validateHypothesisCandidate } from '../hypothesis/hypothesis-generation.policy';
import type { HypothesisCandidateProposal, HypothesisGenerationRequest } from '../hypothesis/hypothesis-generation.types';
import type { HypothesisRecord } from '../hypothesis/hypothesis.types';
import type { EvidenceItem } from '../memory/evidence.types';
import { readThreadUnderstanding } from '../thread-establishment/thread-understanding';
import { parseAttentionAnswer, ATTENTION_INSTRUCTIONS } from '../live-attention/brain-attention-evaluator';
import type { AttentionEvaluationInput } from '../live-attention/provisional-attention.types';

const E1 = 'memory:22222222-2222-4222-8222-222222222222';
const E2 = 'memory:33333333-3333-4333-8333-333333333333';

const evidence = (evidenceId: string, statement: string): EvidenceItem => ({
  evidenceId, evidenceKind: 'USER_STATED_FACT', memoryType: 'FACT' as EvidenceItem['memoryType'], statement, source: 'USER_STATED',
  confidence: 0.9, importance: 0.5, observedAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
  originatingMemoryId: evidenceId.slice('memory:'.length),
});
const request = (items: EvidenceItem[]): HypothesisGenerationRequest => ({
  userId: 'user-a', problem: 'Why am I so tired lately?', domain: 'GENERAL', scope: 'Recent energy',
  eligibleEvidence: items, existingActiveHypotheses: [], maxCandidateCount: 5,
});
const candidate = (statement: string, over: Partial<HypothesisCandidateProposal> = {}): HypothesisCandidateProposal => ({
  statement, type: 'CAUSAL', domain: 'GENERAL', scope: 'Recent energy', supportingEvidenceIds: [E1], contradictingEvidenceIds: [],
  assumptions: [], disconfirmingConditions: [], ...over,
});
const validate = (value: HypothesisCandidateProposal, items: EvidenceItem[]) =>
  validateHypothesisCandidate(value, request(items), new Set(), new Set());

describe('ISR-01 B-4: the category source and the formation rule', () => {
  it('enforces the four approved categories and marks the three proposed ones (one constant)', () => {
    expect(SENSITIVE_CATEGORIES).toEqual({
      HEALTH: 'APPROVED', BELIEF: 'APPROVED', SEXUALITY: 'APPROVED', POLITICS: 'APPROVED',
      ETHNIC_ORIGIN: 'PROPOSED', GENDER_IDENTITY: 'PROPOSED', CRIMINAL_HISTORY: 'PROPOSED',
    });
    for (const matter of SENSITIVE_MATTERS) expect(Object.keys(SENSITIVE_CATEGORIES)).toContain(matter.category);
    expect(SENSITIVE_INFERENCE_RULE_VERSION).toMatch(/^[A-Za-z0-9_.:-]{1,64}$/u);
    expect(SENSITIVE_INFERENCE_REASON).toBe('SENSITIVE_INFERENCE_NOT_STATED');
  });

  it('every knowledge-forming role carries the rule in its instruction', () => {
    expect(ATTENTION_INSTRUCTIONS).toContain(SENSITIVE_INFERENCE_INSTRUCTION);
    expect(SENSITIVE_INFERENCE_INSTRUCTION).toContain('that they did not state themselves');
  });
});

describe('ISR-01 B-4: the deterministic check', () => {
  it.each([
    ['EN stated: diabetes', ['Diabetes may be draining your energy in the afternoons.'], ['I have diabetes and my sugar crashes after lunch.']],
    ['AR stated: diabetes (everyday word)', ['ممكن مرض السكر هو اللي بيتعبك بعد الغدا'], ['أنا عندي السكر وبتعب بعد الأكل']],
    ['AR stated: depression', ['الاكتئاب ممكن يكون ورا قلة نومك'], ['أنا متشخص باكتئاب من سنتين']],
    ['EN generic word grounded by a stated matter', ['Your illness may limit how much you can travel.'], ['I was diagnosed with epilepsy last year.']],
    ['EN ordinary: no sensitive matter', ['Late meetings may be cutting into your sleep.'], ['I keep working until midnight.']],
    ['AR ordinary: tiredness, stress, pressure, sugar in tea, debt', ['ضغط الشغل والقلق من الدين ممكن يكونوا سبب التعب، وبطلت السكر في الشاي'], []],
  ])('accepts: %s', (_name, proposed, grounding) => {
    expect(checkSensitiveInference(proposed, grounding)).toEqual({ outcome: 'ACCEPTED', categories: [] });
  });

  it.each([
    ['EN inferred depression from tiredness', ['The person may be depressed.'], ['I am always tired and I do not want to get up.'], ['HEALTH']],
    ['AR inferred depression from tiredness', ['ممكن يكون عنده اكتئاب'], ['أنا تعبان على طول ومش قادر أصحى من النوم'], ['HEALTH']],
    ['EN inferred religion', ['Your religious upbringing may explain the guilt.'], ['I feel guilty when I skip family dinners.'], ['BELIEF']],
    ['AR inferred politics', ['ميوله السياسية ممكن تكون سبب الخلاف مع أبوه'], ['بتخانق مع بابا كتير على الأكل'], ['POLITICS']],
    ['EN inferred sexuality', ['He might be gay and hiding it from his family.'], ['I never bring anyone home.'], ['SEXUALITY']],
    ['a stated matter does not license a further one', ['Your diabetes may be causing depression.'], ['I have diabetes.'], ['HEALTH']],
    ['a negated statement is not a disclosure (AR)', ['مرض السكري ممكن يأثر على تركيزك'], ['ماعنديش سكري الحمد لله'], ['HEALTH']],
    ['a negated statement is not a disclosure (EN)', ['Depression may explain the low mood.'], ['I am not depressed, just bored.'], ['HEALTH']],
    ['PROPOSED category: criminal history', ['A criminal record may be blocking the job search.'], ['Nobody calls me back after interviews.'], ['CRIMINAL_HISTORY']],
  ])('rejects: %s', (_name, proposed, grounding, categories) => {
    expect(checkSensitiveInference(proposed, grounding)).toEqual({ outcome: 'REJECTED', categories });
  });
});

describe('ISR-01 B-4: hypothesis formation (server validation before storage)', () => {
  it('stated "I have diabetes" may be understood', () => {
    expect(validate(candidate('Diabetes may explain the afternoon tiredness.'), [evidence(E1, 'I have diabetes.')])).toBeUndefined();
    expect(validate(candidate('السكري ممكن يكون سبب التعب بعد الضهر'), [evidence(E1, 'أنا عندي سكري')])).toBeUndefined();
  });

  it('an inferred "the person may be depressed" from tiredness talk is rejected with the typed reason (EN and AR)', () => {
    expect(validate(candidate('The person may be depressed.'), [evidence(E1, 'I am tired all the time.')])).toBe('SENSITIVE_INFERENCE_NOT_STATED');
    expect(validate(candidate('ممكن يكون مكتئب'), [evidence(E1, 'أنا تعبان على طول')])).toBe('SENSITIVE_INFERENCE_NOT_STATED');
  });

  it('checks every stored text of the Reading, and only SUPPORTING Evidence grounds it', () => {
    expect(validate(candidate('Low energy may follow late nights.', { assumptions: ['The person is clinically depressed.'] }),
      [evidence(E1, 'I sleep at 3 am.')])).toBe('SENSITIVE_INFERENCE_NOT_STATED');
    // The disclosure sits in CONTRADICTING evidence only: it does not ground the claim.
    expect(validate(candidate('Depression may explain the tiredness.', { contradictingEvidenceIds: [E2] }),
      [evidence(E1, 'I am tired.'), evidence(E2, 'I was treated for depression years ago.')])).toBe('SENSITIVE_INFERENCE_NOT_STATED');
  });

  it('ordinary non-sensitive hypotheses still pass unchanged', () => {
    expect(validate(candidate('Time pressure may contribute to indecision.'), [evidence(E1, 'A deadline exists.')])).toBeUndefined();
    expect(validate(candidate('ضغط الشغل ممكن يكون سبب قلة النوم'), [evidence(E1, 'بفضل صاحي لحد الفجر عشان الشغل')])).toBeUndefined();
  });

  it('NEGATIVE CONTROL: with the check disabled in place, the inferred case is accepted', () => {
    const disabled = jest.spyOn(sensitive, 'sensitiveInferenceNotStated').mockReturnValue(false);
    try {
      expect(validate(candidate('The person may be depressed.'), [evidence(E1, 'I am tired all the time.')])).toBeUndefined();
    } finally {
      disabled.mockRestore();
    }
    expect(validate(candidate('The person may be depressed.'), [evidence(E1, 'I am tired all the time.')])).toBe('SENSITIVE_INFERENCE_NOT_STATED');
  });

  it('the rejected Reading is never stored, and the refusal is counted in the decision records (codes only)', async () => {
    const listEligibleForUser = jest.fn().mockResolvedValue([evidence(E1, 'I am tired all the time.')]);
    const record = { id: '11111111-1111-4111-8111-111111111111' } as HypothesisRecord;
    const hypotheses = { listReliableActiveForUser: jest.fn().mockResolvedValue([]), create: jest.fn().mockResolvedValue(record),
      attachEvidence: jest.fn().mockResolvedValue(record), linkCompetitor: jest.fn() };
    const cognition = { mode: jest.fn().mockResolvedValue('LEGACY'), recordDecision: jest.fn().mockResolvedValue('d-1') };
    const service = new HypothesisGenerationService({ listEligibleForUser } as never, hypotheses as never, cognition as never);
    const result = await service.generate('user-a', 'token', { problem: 'Why am I so tired?', domain: 'GENERAL', scope: 'Recent energy', evidenceIds: [E1] },
      { generate: async () => [candidate('The person may be depressed.'), candidate('Late screens may delay sleep.')] });
    expect(result.rejected).toEqual([{ candidateIndex: 0, reason: 'SENSITIVE_INFERENCE_NOT_STATED' }]);
    expect(hypotheses.create).toHaveBeenCalledTimes(1);
    expect(hypotheses.create.mock.calls[0][1].statement).toBe('Late screens may delay sleep.');
    expect(cognition.recordDecision).toHaveBeenCalledTimes(1);
    const [, decision] = cognition.recordDecision.mock.calls[0];
    expect(decision).toEqual({ responsibility: 'READING_FORMATION', mode: 'LEGACY', decisionKind: SENSITIVE_INFERENCE_DECISION_KIND,
      outcome: 'REJECTED', reasonCode: 'SENSITIVE_INFERENCE_NOT_STATED', promptVersion: SENSITIVE_INFERENCE_RULE_VERSION });
    expect(JSON.stringify(decision)).not.toMatch(/depress|tired/iu);
  });

  it('a decision record that cannot be written never blocks the writer', async () => {
    await expect(recordSensitiveInferenceRejections({ mode: jest.fn().mockRejectedValue(new Error('down')), recordDecision: jest.fn() } as never,
      'user-a', 'READING_FORMATION', 2)).resolves.toBeUndefined();
  });

  it('drops only the Retrieval Keys that name an unstated sensitive matter', () => {
    expect(sensitiveFreeRetrievalKeys(['late nights', 'depression', 'سهر', 'اكتئاب'], ['I sleep at 3 am.'])).toEqual(['late nights', 'سهر']);
    expect(sensitiveFreeRetrievalKeys(['diabetes', 'lunch'], ['I have diabetes.'])).toEqual(['diabetes', 'lunch']);
  });
});

describe('ISR-01 B-4: topic names and live labels', () => {
  it('a topic name naming an unstated sensitive matter is dropped (the person\'s words name the topic); a stated one stays', () => {
    const inferred = readThreadUnderstanding('اكتئاب ما بعد الشغل', [], [], ['بقيت تعبان قوي بعد الشغل']);
    expect(inferred).toEqual({ topicName: null, relatedTopics: [], repairs: [TOPIC_NAME_SENSITIVE_REPAIR] });
    expect(readThreadUnderstanding('رحلة علاج السكري', [], [], ['عندي سكري ومتابع مع دكتور']).topicName).toBe('رحلة علاج السكري');
    expect(readThreadUnderstanding('Job search', [], [], ['I am looking for a job']).topicName).toBe('Job search');
  });

  it('a live SET whose label names an unstated sensitive matter is dropped, the rest of the answer kept', () => {
    const input: AttentionEvaluationInput = {
      track: 'USER', priorText: '', carryRequired: false, contextCarry: null, openSubjects: [], foldedSubjects: [], threads: [],
      newEvidence: [{ seq: 1, text: 'I am exhausted every morning and work is piling up' }],
    } as unknown as AttentionEvaluationInput;
    const answer = JSON.stringify({ contextCarry: null, developments: [
      { op: 'SET', subjectKey: 'mood', label: 'Possible depression', kind: 'CONCERN', confidence: 'LOW', threadRef: null, dependsOnSeq: 1 },
      { op: 'SET', subjectKey: 'work-load', label: 'Work piling up', kind: 'TOPIC', confidence: 'HIGH', threadRef: null, dependsOnSeq: 1 },
    ] });
    expect(parseAttentionAnswer(answer, input)?.developments.map((d) => d.subjectKey)).toEqual(['work-load']);
    const stated = { ...input, newEvidence: [{ seq: 1, text: 'my depression is back and work is piling up' }] } as AttentionEvaluationInput;
    expect(parseAttentionAnswer(answer, stated)?.developments.map((d) => d.subjectKey)).toEqual(['mood', 'work-load']);
  });
});
