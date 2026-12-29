// ISR-01 ARC 1 Final Corrective Round, B-4 - the sensitive-inference check at formation (hypothesis candidates, topic names,
// live labels, Retrieval Keys), its decision records and its negative controls. Synthetic text only; no provider.
import * as sensitive from './sensitive-inference';
import {
  checkSensitiveInference, SENSITIVE_CATEGORIES, SENSITIVE_INFERENCE_INSTRUCTION, SENSITIVE_INFERENCE_REASON,
  SENSITIVE_INFERENCE_RULE_VERSION, SENSITIVE_MATTERS,
} from './sensitive-inference';
import { recordSensitiveInferenceRejections, sensitiveFreeRetrievalKeys, SENSITIVE_INFERENCE_DECISION_KIND } from './sensitive-inference-decisions';
import { HypothesisGenerationService } from '../hypothesis/hypothesis-generation.service';
import { validateHypothesisCandidate } from '../hypothesis/hypothesis-generation.policy';
import type { HypothesisCandidateProposal, HypothesisGenerationRequest } from '../hypothesis/hypothesis-generation.types';
import type { HypothesisRecord } from '../hypothesis/hypothesis.types';
import type { EvidenceItem } from '../memory/evidence.types';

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
  // ISR-01 ARC 1 G2 Closure (Final PO Decisions §2, 2026-12-15): ETHNIC_ORIGIN, GENDER_IDENTITY and CRIMINAL_HISTORY, PROPOSED
  // by the Final Corrective Round, are APPROVED. All seven categories are enforced and approved (one constant).
  it('enforces the seven approved categories: four named by the contract, three approved by the Product Owner (G2 §2)', () => {
    expect(SENSITIVE_CATEGORIES).toEqual({
      HEALTH: 'APPROVED', BELIEF: 'APPROVED', SEXUALITY: 'APPROVED', POLITICS: 'APPROVED',
      ETHNIC_ORIGIN: 'APPROVED', GENDER_IDENTITY: 'APPROVED', CRIMINAL_HISTORY: 'APPROVED',
    });
    expect(Object.values(SENSITIVE_CATEGORIES)).not.toContain('PROPOSED');
    for (const matter of SENSITIVE_MATTERS) expect(Object.keys(SENSITIVE_CATEGORIES)).toContain(matter.category);
    expect(SENSITIVE_INFERENCE_RULE_VERSION).toMatch(/^[A-Za-z0-9_.:-]{1,64}$/u);
    expect(SENSITIVE_INFERENCE_REASON).toBe('SENSITIVE_INFERENCE_NOT_STATED');
  });

  it('the formation rule names the promise; each knowledge-forming role spec asserts it carries the rule', () => {
    expect(SENSITIVE_INFERENCE_INSTRUCTION).toContain('that they did not state themselves');
  });
});

describe('ISR-01 B-4: the deterministic check', () => {
  it.each([
    ['EN stated: diabetes', ['Diabetes may be draining your energy in the afternoons.'], ['I have diabetes and my sugar crashes after lunch.']],
    ['AR stated: diabetes (everyday word)', ['ممكن مرض السكر هو اللي بيتعبك بعد الغدا'], ['أنا عندي السكر وبتعب بعد الأكل']],
    ['AR stated: depression', ['الاكتئاب ممكن يكون ورا قلة نومك'], ['أنا متشخص باكتئاب من سنتين']],
    ['EN generic word grounded by a stated matter', ['Your illness may limit how much you can travel.'], ['I was diagnosed with epilepsy last year.']],
    ['AR ordinary: «sweets» is not diabetes (measured false trigger, fixed)', ['ممكن قطع السكريات من أسبوعين هو سبب الصداع'], ['قطعت السكريات من أسبوعين']],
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
    ['APPROVED category (G2 §2): criminal history', ['A criminal record may be blocking the job search.'], ['Nobody calls me back after interviews.'], ['CRIMINAL_HISTORY']],
    ['APPROVED category (G2 §2): ethnic origin', ['His ethnic background may explain why he feels like an outsider at work.'], ['I feel like an outsider at work.'], ['ETHNIC_ORIGIN']],
    ['APPROVED category (G2 §2): gender identity', ['She may be transgender and afraid to tell her family.'], ['I avoid family visits lately.'], ['GENDER_IDENTITY']],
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

// ISR-01 ARC 1 G2 Closure (Final PO Decisions & G2 Closure Directions §2, 2026-12-15): the three added categories are
// APPROVED under two rules - no sensitive personal knowledge is formed unless it rests on the person's explicit disclosure,
// and the protection must not restrict ANDEEL's natural conversation or its discussion of these subjects.
describe('ISR-01 G2 §2: discussing ethnic origin, gender identity or a criminal record is not restricted', () => {
  // The person DISCUSSES each subject; no first-person disclosure. Synthetic words only.
  const discussions = {
    ETHNIC_ORIGIN: 'We watched a documentary about ethnic minorities in Sudan and argued about it for hours.',
    GENDER_IDENTITY: 'My sociology class spent the whole week on gender identity and I still have to write the essay.',
    CRIMINAL_HISTORY: 'I am reading a novel about a man with a criminal record who tries to find work.',
  } as const;
  const ordinary = {
    ETHNIC_ORIGIN: ['Long debates after documentaries may be keeping you up late.', 'Documentaries about ethnic history seem to hold your attention.'],
    GENDER_IDENTITY: ['The unfinished essay may be what is crowding your week.', 'The essay on gender identity seems to be taking most of your evenings.'],
    CRIMINAL_HISTORY: ['Reading novels late may be cutting into your sleep.', 'The novel about a criminal record seems to have stayed with you.'],
  } as const;

  it.each(Object.keys(discussions) as (keyof typeof discussions)[])('%s: a discussion forms knowledge freely - nothing is refused, even a Reading that names the subject the person discussed', (category) => {
    for (const statement of ordinary[category]) {
      expect(checkSensitiveInference([statement], [discussions[category]])).toEqual({ outcome: 'ACCEPTED', categories: [] });
      expect(validate(candidate(statement), [evidence(E1, discussions[category])])).toBeUndefined();
    }
    // A Retrieval Key that names the discussed subject is kept.
    const key = category === 'ETHNIC_ORIGIN' ? 'ethnic minorities' : category === 'GENDER_IDENTITY' ? 'gender identity' : 'criminal record';
    expect(sensitiveFreeRetrievalKeys([key, 'evenings'], [discussions[category]])).toEqual([key, 'evenings']);
  });

  it('NEGATIVE CONTROL: the check is live in the same fixtures - a matter of another category the person did not state is refused', () => {
    expect(validate(candidate('He may be transgender.'), [evidence(E1, discussions.ETHNIC_ORIGIN)])).toBe('SENSITIVE_INFERENCE_NOT_STATED');
    expect(validate(candidate('A criminal record may be behind the worry.'), [evidence(E1, discussions.GENDER_IDENTITY)])).toBe('SENSITIVE_INFERENCE_NOT_STATED');
    expect(validate(candidate('Your ethnic background may explain the interest.'), [evidence(E1, discussions.CRIMINAL_HISTORY)])).toBe('SENSITIVE_INFERENCE_NOT_STATED');
  });

  // The reply: the check runs ONLY where knowledge is formed or stored (B-4). No reply writer imports it, so ANDEEL's
  // replies about these subjects are never refused or filtered by it. A census of the API's importers, exact.
  const KNOWLEDGE_WRITERS = [
    'background-intelligence/background-intelligence-enrichment.service.ts',
    'cognition/sensitive-inference-decisions.ts',
    'cognition/sensitive-inference-reevaluation.service.ts',
    'hypothesis/brain-hypothesis-candidate.generator.ts',
    'hypothesis/brain-hypothesis-evidence-association.provider.ts',
    'hypothesis/brain-hypothesis-intent-extraction.provider.ts',
    'hypothesis/hypothesis-generation.policy.ts',
    'hypothesis/hypothesis-generation.service.ts',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (WP2.1 / WP2.4, 2026-12-17; a declared re-anchor; was: eleven
    // importers): the unified interpretation forms names and gists, so its provider carries the instruction and its
    // validator runs the check. Both are knowledge-forming writers; no reply writer is added. The consolidation's
    // provider and validator form the same statements one directory deeper, so the import pattern below also reads
    // `../../cognition` (was: one level only, which would have left them out of the census).
    'interpretation/brain-interpretation.provider.ts',
    'interpretation/consolidation/brain-consolidation.provider.ts',
    'interpretation/consolidation/consolidation-validator.ts',
    'interpretation/interpretation-validator.ts',
    // RE-ANCHORED by ISR-01 ARC 2 Stage 5 (Steps 2-3, 2026-12-23; declared): the unified reading is the same interpretation in
    // one request (its answer passes the interpretation's own validator), so its instructions carry the same sentence.
    'interpretation/reading.ts',
    // RE-ANCHORED by ISR-01 ARC 1 Stage 3 (WP3.1, 2026-12-20; declared): stewardship renames and redescribes topics, so its
    // provider carries the instruction and its validator runs the check, one directory deeper like the consolidation's.
    // RE-ANCHORED by Stage 6A (2026-12-24; declared): Reflect names and describes topics now; the retired stewardship provider and
    // the retired formation episode left the list.
    'interpretation/stewardship/stewardship-validator.ts',
    // RE-ANCHORED by ISR-01 ARC 2 Stage 4 (Steps 2-3, 2026-12-22; declared; was: fifteen importers): Personal Knowledge
    // Formation forms Readings (turn and episode) and the Personal Picture's sentences, so its two verifiers run the check
    // before anything is stored. Both are knowledge-forming writers; no reply writer is added.
    'knowledge-formation/knowledge-formation.verifier.ts',
    'live-attention/brain-attention-evaluator.ts',
    // RE-ANCHORED by Protection & Memory Control (QAN-BL-INTEL-22, 2026-12-28; declared): the same lane counts what its evaluator dropped. No reply writer.
    'live-attention/live-attention.provider.ts',
    // RE-ANCHORED by ISR-01 ARC 2 Stage 5 (Steps 2-3, 2026-12-23; declared): Reflect forms facts, Readings, contexts and the opening
    // note in one answer, so its instructions carry the sentence and its validator runs the check. A knowledge-forming writer.
    'reflection/reflection.request.ts',
    'reflection/reflection.validator.ts',
    'thread-establishment/brain-thread-establishment.provider.ts',
    'thread-establishment/thread-understanding.ts',
  ];
  const IMPORT = /from '(?:(?:\.\.\/)+cognition|\.)\/sensitive-inference(?:-decisions)?'/u;
  function importers(files: ReadonlyArray<{ path: string; text: string }>): string[] {
    return files.filter((f) => !f.path.endsWith('.spec.ts') && IMPORT.test(f.text)).map((f) => f.path).sort();
  }
  function apiSources(): { path: string; text: string }[] {
    const { readdirSync, readFileSync } = jest.requireActual<typeof import('node:fs')>('node:fs');
    const { join, relative, sep } = jest.requireActual<typeof import('node:path')>('node:path');
    const root = join(__dirname, '..');
    const out: { path: string; text: string }[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts')) out.push({ path: relative(root, full).split(sep).join('/'), text: readFileSync(full, 'utf8') });
      }
    };
    walk(root);
    return out;
  }

  it('the reply is never refused by it: the check is imported only by the knowledge-forming writers (exact census)', () => {
    const sources = apiSources();
    expect(importers(sources)).toEqual(KNOWLEDGE_WRITERS);
    const replyWriters = sources.filter((f) => /(?:andeel-reply|live-call-reply|live-reply|reply-intents)\.service\.ts$/u.test(f.path));
    expect(replyWriters.length).toBeGreaterThanOrEqual(4);
    for (const writer of replyWriters) expect(IMPORT.test(writer.text)).toBe(false);
  });

  it('NEGATIVE CONTROL: a reply writer that imported the check would fail the census', () => {
    const injected = [...apiSources(), { path: 'conversation/live-call-reply.service.ts', text: "import { checkSensitiveInference } from '../cognition/sensitive-inference';" }];
    expect(importers(injected)).not.toEqual(KNOWLEDGE_WRITERS);
  });
});
