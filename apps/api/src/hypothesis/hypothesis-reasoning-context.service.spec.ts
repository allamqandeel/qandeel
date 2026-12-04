import { EvidenceService } from '../memory/evidence.service';
import { ConfidenceRepository } from './confidence.repository';
import { CONFIDENCE_POLICY_VERSION, type ConfidenceEvaluationRecord } from './confidence.types';
import { HypothesisReasoningContextService } from './hypothesis-reasoning-context.service';
import { HypothesisReasoningInvariantError, MAX_HYPOTHESIS_CONTEXT_STRING_CHARS, MAX_MODEL_HYPOTHESES } from './hypothesis-reasoning-context.types';
import { HypothesisService } from './hypothesis.service';
import { MAX_READING_CONTEXT_CANDIDATES, type HypothesisReadingContextRow, type HypothesisRecord } from './hypothesis.types';

const hypothesis = (id: string, statement = `statement ${id}`, version = 2): HypothesisRecord => ({
  id, user_id: 'user', statement, type: 'CAUSAL', domain: 'GENERAL', scope: 'current conversation',
  origin: 'USER_PROPOSED', status: 'ACTIVE', version, supporting_evidence_ids: [`memory:s-${id}`],
  contradicting_evidence_ids: [`memory:c-${id}`, `memory:expired-${id}`], competing_hypothesis_ids: [],
  assumptions: ['assumption'], disconfirming_conditions: ['condition'], created_at: '2026-01-01', updated_at: '2026-01-02',
});
const evaluation = (target: HypothesisRecord, id = 'evaluation'): ConfidenceEvaluationRecord => ({
  id, user_id: 'user', target_id: target.id, target_type: 'HYPOTHESIS', target_version: target.version,
  version: 1, lifecycle_state: 'EVALUATED', numeric_score: null, confidence_band: null,
  calibration_state: 'UNCALIBRATED', stability: 'UNASSESSED', supporting_evidence_ids: [],
  contradicting_evidence_ids: [], assumptions: [], alternative_hypothesis_ids: [],
  missing_information_codes: ['CONFIDENCE_MODEL_UNCALIBRATED'], policy_version: CONFIDENCE_POLICY_VERSION,
  provenance: 'QANDEEL_CONFIDENCE_RUNTIME', created_at: '2026-01-03', updated_at: '2026-01-03',
});

describe('HypothesisReasoningContextService', () => {
  let hypotheses: jest.Mocked<HypothesisService>, evidence: jest.Mocked<EvidenceService>, confidence: jest.Mocked<ConfidenceRepository>, service: HypothesisReasoningContextService;
  beforeEach(() => {
    hypotheses = { readEvidenceReliance: jest.fn(async (_token: string, items: readonly HypothesisRecord[]) => new Map(items.map(({ id }) => [id, 'NONE']))), listActiveForUser: jest.fn() } as unknown as jest.Mocked<HypothesisService>;
    evidence = { listEligibleForUser: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<EvidenceService>;
    confidence = { listExactVersionsForTargets: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<ConfidenceRepository>;
    service = new HypothesisReasoningContextService(hypotheses, evidence, confidence);
  });
  it('distinguishes EMPTY and performs no Evidence or Confidence reads', async () => {
    hypotheses.listActiveForUser.mockResolvedValue([]);
    await expect(service.build('user', 'token')).resolves.toEqual({ coverageState: 'EMPTY', candidateHypothesisCount: 0 });
    expect(evidence.listEligibleForUser).not.toHaveBeenCalled(); expect(confidence.listExactVersionsForTargets).not.toHaveBeenCalled();
  });
  it('preserves repository order, counts only current eligibility, and exposes no IDs or Evidence content', async () => {
    const values = [hypothesis('newer'), hypothesis('older')]; hypotheses.listActiveForUser.mockResolvedValue(values);
    evidence.listEligibleForUser.mockResolvedValue([{ evidenceId: 'memory:s-newer' } as never, { evidenceId: 'memory:c-newer' } as never]);
    confidence.listExactVersionsForTargets.mockResolvedValue([evaluation(values[0])]);
    const result = await service.build('user', 'token'); expect(result.coverageState).toBe('AVAILABLE');
    if (result.coverageState !== 'AVAILABLE') return;
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(['statement newer', 'statement older']);
    expect(result.context.hypotheses[0]).toMatchObject({ currentlyEligibleSupportingEvidenceCount: 1, currentlyEligibleContradictingEvidenceCount: 1, confidence: { state: 'EXACT_CURRENT_VERSION_EVALUATED', targetVersion: 2 } });
    expect(result.context.hypotheses[1].confidence).toEqual({ state: 'NOT_EVALUATED_FOR_CURRENT_VERSION', targetVersion: 2 });
    const serialized = JSON.stringify(result.context); expect(serialized).not.toMatch(/memory:|evaluation|user_id|target_id|evidenceId|Evidence content/);
    expect(evidence.listEligibleForUser).toHaveBeenCalledTimes(1); expect(confidence.listExactVersionsForTargets).toHaveBeenCalledTimes(1);
  });
  it('takes at most eight complete items and marks the deterministic prefix truncated', async () => {
    hypotheses.listActiveForUser.mockResolvedValue(Array.from({ length: 10 }, (_, index) => hypothesis(String(index))));
    const result = await service.build('user', 'token'); if (result.coverageState !== 'AVAILABLE') throw new Error();
    expect(result.context.hypotheses).toHaveLength(MAX_MODEL_HYPOTHESES); expect(result.context.truncated).toBe(true);
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(Array.from({ length: 8 }, (_, index) => `statement ${index}`));
  });
  it('selects the first exact-version evaluation in canonical history order and never calls evaluation or writes', async () => {
    const target = hypothesis('h'); hypotheses.listActiveForUser.mockResolvedValue([target]);
    confidence.listExactVersionsForTargets.mockResolvedValue([evaluation(target, 'latest-id'), { ...evaluation(target, 'older-id'), policy_version: CONFIDENCE_POLICY_VERSION }]);
    const result = await service.build('user', 'token'); if (result.coverageState !== 'AVAILABLE') throw new Error();
    expect(result.context.hypotheses[0].confidence).toMatchObject({ state: 'EXACT_CURRENT_VERSION_EVALUATED', targetVersion: target.version });
    expect(confidence.listExactVersionsForTargets).toHaveBeenCalledWith('token', 'user', [{ id: 'h', version: 2 }]);
    expect((hypotheses as unknown as { evaluateHypothesis?: jest.Mock }).evaluateHypothesis).toBeUndefined();
    expect((confidence as unknown as { create?: jest.Mock }).create).toBeUndefined();
  });
  it('stops before the first over-budget item and never selects a later smaller item or truncates strings', async () => {
    const large = (id: string) => ({ ...hypothesis(id, id.repeat(2000).slice(0, 2000)), assumptions: Array.from({ length: 8 }, (_, i) => `${i}${'a'.repeat(498)}`), disconfirming_conditions: Array.from({ length: 8 }, (_, i) => `${i}${'d'.repeat(498)}`) });
    const first = large('a'), second = large('b'), tooLarge = large('c'), later = hypothesis('later', 'small');
    hypotheses.listActiveForUser.mockResolvedValue([first, second, tooLarge, later]);
    const result = await service.build('user', 'token'); if (result.coverageState !== 'AVAILABLE') throw new Error();
    expect(result.context.hypotheses).toHaveLength(2); expect(result.context.hypotheses[0].statement).toBe(first.statement);
    expect(result.context.hypotheses.map((item) => item.statement)).not.toContain('small'); expect(result.context.truncated).toBe(true);
    expect(result.context.hypotheses.reduce((sum, item) => sum + item.statement.length + item.scope.length + item.assumptions.join('').length + item.disconfirmingConditions.join('').length, 0)).toBeLessThanOrEqual(MAX_HYPOTHESIS_CONTEXT_STRING_CHARS);
  });
  it.each([
    ['ownership', { user_id: 'other' }], ['target', { target_id: 'other' }], ['type', { target_type: 'OTHER' }],
    ['version', { target_version: 1 }], ['provenance', { provenance: 'OTHER' }], ['policy', { policy_version: 'other' }],
    ['calibration', { calibration_state: 'CALIBRATED' }], ['score', { numeric_score: 0.5 }], ['band', { confidence_band: 'HIGH' }],
  ])('rejects malformed Confidence %s invariants', async (_name, change) => {
    const target = hypothesis('h'); hypotheses.listActiveForUser.mockResolvedValue([target]);
    confidence.listExactVersionsForTargets.mockResolvedValue([{ ...evaluation(target), ...change } as never]);
    await expect(service.build('user', 'token')).rejects.toBeInstanceOf(HypothesisReasoningInvariantError);
  });
  it.each([
    [hypothesis('duplicate'), (h: HypothesisRecord) => { h.supporting_evidence_ids = ['memory:x', 'memory:x']; }],
    [hypothesis('cross'), (h: HypothesisRecord) => { h.supporting_evidence_ids = ['memory:x']; h.contradicting_evidence_ids = ['memory:x']; }],
  ])('rejects duplicate or cross-role canonical Evidence links', async (target, corrupt) => {
    corrupt(target); hypotheses.listActiveForUser.mockResolvedValue([target]);
    await expect(service.build('user', 'token')).rejects.toBeInstanceOf(HypothesisReasoningInvariantError);
  });
});

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (D-CTKL-04, migration 0213): given the turn, the context is grounded - the candidates come
// from the reading-context read (this conversation, the words just said), each item carries its own dates, topic and
// selection, and the envelope carries the day it was built; without the turn nothing changes.
describe('HypothesisReasoningContextService — CTKL-01 grounded reading context', () => {
  const evidence = { listEligibleForUser: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<EvidenceService>;
  const confidence = { listExactVersionsForTargets: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<ConfidenceRepository>;
  const row = (id: string, extra: Partial<HypothesisReadingContextRow> = {}): HypothesisReadingContextRow => ({
    ...hypothesis(id), created_at: '2026-03-01T22:30:00+00:00', updated_at: '2026-11-20T09:00:00+00:00',
    selection: 'RECENT', topic_thread_id: null, topic_name: null, conversation_started_on: null, ...extra,
  });
  const make = (rows: HypothesisReadingContextRow[]) => {
    const hypotheses = {
      listReadingContext: jest.fn().mockResolvedValue(rows), listActiveForUser: jest.fn().mockResolvedValue([]),
      readEvidenceReliance: jest.fn(async (_token: string, items: readonly HypothesisRecord[]) => new Map(items.map(({ id }) => [id, 'NONE']))),
    } as unknown as jest.Mocked<HypothesisService>;
    return { hypotheses, service: new HypothesisReasoningContextService(hypotheses, evidence, confidence) };
  };
  it('reads the reading context for the turn with its tokenized words, keeps the database order, and grounds each item and the envelope', async () => {
    const inContext = row('b', { selection: 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS', topic_thread_id: 't1', topic_name: 'الشغل', conversation_started_on: '2026-03-01' });
    const { hypotheses, service } = make([inContext, row('a')]);
    const result = await service.build('user', 'token', { sessionId: 'session-1', content: 'كلمني عن الشغل والمدير' });
    if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    expect(hypotheses.listReadingContext).toHaveBeenCalledWith('token', 'session-1', ['كلمن', 'شغل', 'مدير']);
    expect(hypotheses.listActiveForUser).not.toHaveBeenCalled();
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(['statement b', 'statement a']);
    expect(result.context.hypotheses[0]).toMatchObject({ formedOn: '2026-03-01', lastRevisedOn: '2026-11-20', topic: 'الشغل', fromConversationOn: '2026-03-01' });
    expect(result.context.hypotheses[1]).toMatchObject({ topic: null, fromConversationOn: null });
    // D-CTKL-09: why an item was selected is diagnostics beside the context, never a field the model sees.
    expect(result.context.hypotheses.some((item) => 'selectedBy' in item)).toBe(false);
    expect(JSON.stringify(result.context)).not.toContain('selectedBy');
    expect(result.selection).toEqual([
      { hypothesisId: 'b', selectedBy: 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS', included: true },
      { hypothesisId: 'a', selectedBy: 'RECENT', included: true },
    ]);
    expect(result.context.today).toMatch(/^\d{4}-\d{2}-\d{2}$/u); expect(result.context.timeZone).toBe('UTC');
  });
  it('without the turn, the unchanged current list, no grounding at all', async () => {
    const { hypotheses, service } = make([]); hypotheses.listActiveForUser.mockResolvedValue([hypothesis('a')]);
    const result = await service.build('user', 'token');
    if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    expect(hypotheses.listReadingContext).not.toHaveBeenCalled();
    expect(result.context.today).toBeUndefined(); expect(result.context.timeZone).toBeUndefined();
    expect('selectedBy' in result.context.hypotheses[0]).toBe(false); expect(result.selection).toBeUndefined();
  });
  it('refuses a malformed grounding column, a page over the bound, and nothing else', async () => {
    for (const bad of [{ selection: 'NEWEST' as never }, { conversation_started_on: 'yesterday' }, { topic_name: '' }, { updated_at: 'not a time' }]) {
      const { service } = make([row('a', bad)]);
      await expect(service.build('user', 'token', { sessionId: 's', content: 'x' })).rejects.toBeInstanceOf(HypothesisReasoningInvariantError);
    }
    const { service } = make(Array.from({ length: MAX_READING_CONTEXT_CANDIDATES + 1 }, (_, index) => row(String(index))));
    await expect(service.build('user', 'token', { sessionId: 's', content: 'x' })).rejects.toBeInstanceOf(HypothesisReasoningInvariantError);
  });
});

// INTEL-TM-01 (PG-02): reliance is read after the list, pinned to its versions, and only NONE ever reaches the model.
describe('HypothesisReasoningContextService — INTEL-TM-01 evidence reliance', () => {
  const evidence = { listEligibleForUser: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<EvidenceService>;
  const confidence = { listExactVersionsForTargets: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<ConfidenceRepository>;
  const build = (items: HypothesisRecord[], reliance: Record<string, string>, signals?: object) => {
    const hypotheses = {
      listActiveForUser: jest.fn().mockResolvedValue(items),
      readEvidenceReliance: jest.fn().mockResolvedValue(new Map(Object.entries(reliance))),
    } as unknown as jest.Mocked<HypothesisService>;
    return { hypotheses, run: () => new HypothesisReasoningContextService(hypotheses, evidence, confidence, signals as never).build('user', 'token') };
  };
  it('offers only NONE items, keeps their order, and counts only them as candidates', async () => {
    const items = [hypothesis('a'), hypothesis('pending'), hypothesis('b'), hypothesis('unsupported'), hypothesis('unanswered')];
    const { hypotheses, run } = build(items, { a: 'NONE', pending: 'REVIEW_PENDING', b: 'NONE', unsupported: 'NO_REMAINING_SUPPORT' });
    const result = await run(); if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(['statement a', 'statement b']);
    expect([result.context.candidateHypothesisCount, result.context.includedHypothesisCount, result.context.truncated]).toEqual([2, 2, false]);
    expect(hypotheses.readEvidenceReliance).toHaveBeenCalledWith('token', items);
  });
  it('answers EMPTY when every current item is withheld', async () => {
    const { run } = build([hypothesis('x'), hypothesis('y')], { x: 'REVIEW_PENDING', y: 'NO_REMAINING_SUPPORT' });
    await expect(run()).resolves.toEqual({ coverageState: 'EMPTY', candidateHypothesisCount: 0 });
  });
  it('never marks or promotes a withheld item the reader focused on or contested', async () => {
    const items = [hypothesis('plain'), hypothesis('focused'), hypothesis('contested')];
    const signals = {
      readOpenDiscussionFocus: jest.fn().mockResolvedValue({ hypothesis_id: 'focused', hypothesis_version: 2, opened_at: new Date().toISOString() }),
      listUnderReview: jest.fn().mockResolvedValue(new Set(['contested'])),
    };
    const { run } = build(items, { plain: 'NONE', focused: 'REVIEW_PENDING', contested: 'NO_REMAINING_SUPPORT' }, signals);
    const result = await run(); if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    expect(result.context.hypotheses).toHaveLength(1);
    expect(result.context.hypotheses[0]).toMatchObject({ statement: 'statement plain' });
    expect(result.context.hypotheses[0]).not.toHaveProperty('userDiscussion');
    expect(result.context.hypotheses[0]).not.toHaveProperty('userContest');
  });
  it('fails closed when the reliance read fails or is malformed', async () => {
    const hypotheses = {
      listActiveForUser: jest.fn().mockResolvedValue([hypothesis('a')]),
      readEvidenceReliance: jest.fn().mockRejectedValue(new Error('upstream')),
    } as unknown as jest.Mocked<HypothesisService>;
    await expect(new HypothesisReasoningContextService(hypotheses, evidence, confidence).build('user', 'token')).rejects.toThrow('upstream');
  });
});
