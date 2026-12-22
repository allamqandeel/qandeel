import { EvidenceService } from '../memory/evidence.service';
import { ConfidenceRepository } from './confidence.repository';
import { CONFIDENCE_POLICY_VERSION, type ConfidenceEvaluationRecord } from './confidence.types';
import { HypothesisReasoningContextService } from './hypothesis-reasoning-context.service';
import { HypothesisReasoningInvariantError } from './hypothesis-reasoning-context.types';
import { DEFAULT_READING_CONTEXT_BUDGETS } from './reading-context-budget';
import { composeServerGuidance, hypothesisContextItemBytes } from '../model-router/model-router.types';
import { HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES, HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS } from '../intelligence-runtime/integrated-context-budget-contract';
import { inputTokenUnits, tokensFromUnits } from '../model-router/input-token-estimate';
import { HypothesisService } from './hypothesis.service';
import { MAX_ACTIVE_HYPOTHESES, MAX_READING_CONTEXT_CANDIDATES, MAX_READING_CONTEXT_DOOR, type HypothesisReadingContextRow, type HypothesisRecord, type UnifiedReadingContextRow } from './hypothesis.types';
import { READING_FUSION_K, fusedOrder } from './reading-rank-fusion';
import { readingQueryEmbedding } from './reading-query-embedding';
import { fakeReadingEmbedder } from '../model-router/embeddings/fake-reading-embedder';
import { bindReadingEmbedderToConsent } from '../model-router/cognitive-provider-binding';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';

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

// CTKL-01 (0227): a fixture row the meaning door considered is, unless the test says otherwise, one it offered (v5's evidence
// columns) out of 60 scored Readings (below the door bound: not saturated); a test of the breadth sets meaning_offered: false
// (with another door) explicitly, and a test of saturation sets meaning_scored.
const offeredWhenConsidered = (extra: Partial<HypothesisReadingContextRow>): Partial<HypothesisReadingContextRow> => {
  if (extra.meaning_rank === undefined || extra.meaning_rank === null) return extra;
  return { ...(extra.meaning_offered === undefined ? { meaning_margin: 4, meaning_offered: true } : {}), meaning_scored: 60, ...extra };
};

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
  // CTKL-01 Adaptive Knowledge Context (0215): no count ends the list - the fixed eight-item bound is retired.
  it('has no count bound: ten small items all fit the default budget, in repository order, untruncated', async () => {
    hypotheses.listActiveForUser.mockResolvedValue(Array.from({ length: 10 }, (_, index) => hypothesis(String(index))));
    const result = await service.build('user', 'token'); if (result.coverageState !== 'AVAILABLE') throw new Error();
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(Array.from({ length: 10 }, (_, index) => `statement ${index}`));
    expect(result.context.truncated).toBe(false);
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
  it('stops before the first item over the token budget and never selects a later smaller item or truncates strings', async () => {
    const large = (id: string) => ({ ...hypothesis(id, id.repeat(2000).slice(0, 2000)), assumptions: Array.from({ length: 8 }, (_, i) => `${i}${'a'.repeat(498)}`), disconfirming_conditions: Array.from({ length: 8 }, (_, i) => `${i}${'d'.repeat(498)}`) });
    const first = large('a'), second = large('b'), tooLarge = large('c'), later = hypothesis('later', 'small');
    hypotheses.listActiveForUser.mockResolvedValue([first, second, tooLarge, later]);
    const result = await service.build('user', 'token'); if (result.coverageState !== 'AVAILABLE') throw new Error();
    // Each item is ~10 KB: the first fits the slice beside the package's fixed part, the second no longer does.
    expect(result.context.hypotheses).toHaveLength(1); expect(result.context.hypotheses[0].statement).toBe(first.statement);
    expect(result.context.hypotheses.map((item) => item.statement)).not.toContain('small'); expect(result.context.truncated).toBe(true);
    // The budget is counted on the context as the model receives it.
    expect(Buffer.byteLength(JSON.stringify(result.context), 'utf8')).toBeLessThanOrEqual(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES);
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
  // INTEL-31: a Reading stored before the correction with a surrounding space (the table and the old generator accepted it)
  // is read as its trimmed text; it no longer refuses every later reply of its person.
  it('INTEL-31: reads a previously stored Reading with surrounding whitespace as its trimmed text instead of refusing the context', async () => {
    const stored = { ...hypothesis('h', ' A recurring pattern may sit behind this: the words ', 2), assumptions: ['assumption '], disconfirming_conditions: ['\tcondition'] };
    hypotheses.listActiveForUser.mockResolvedValue([stored]);
    const result = await service.build('user', 'token'); if (result.coverageState !== 'AVAILABLE') throw new Error();
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(['A recurring pattern may sit behind this: the words']);
    expect(stored.statement).toBe(' A recurring pattern may sit behind this: the words ');
  });
  it.each([
    ['a statement that is only whitespace', { statement: ' \n ' }],
    ['an over-long statement', { statement: `${'x'.repeat(2001)} ` }],
    ['an assumption empty after trimming', { assumptions: ['  '] }],
    ['assumptions duplicated after trimming', { assumptions: ['same', 'same '] }],
    ['a non-text statement', { statement: 7 }],
  ])('INTEL-31: still refuses genuinely malformed Reading text: %s', async (_name, change) => {
    hypotheses.listActiveForUser.mockResolvedValue([{ ...hypothesis('h'), ...change } as never]);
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
    selection: 'RECENT', topic_thread_id: null, topic_name: null, conversation_started_at: null,
    recent_rank: null, topic_rank: null, evidence_terms_rank: null, reading_terms_rank: null, meaning_rank: null, related_rank: null, meaning_margin: null, meaning_offered: null, meaning_scored: null, ...offeredWhenConsidered(extra),
  });
  const make = (rows: HypothesisReadingContextRow[]) => {
    const hypotheses = {
      listReadingContext: jest.fn().mockResolvedValue(rows), listActiveForUser: jest.fn().mockResolvedValue([]),
      readEvidenceReliance: jest.fn(async (_token: string, items: readonly HypothesisRecord[]) => new Map(items.map(({ id }) => [id, 'NONE']))),
    } as unknown as jest.Mocked<HypothesisService>;
    return { hypotheses, service: new HypothesisReasoningContextService(hypotheses, evidence, confidence) };
  };
  it('reads the reading context for the turn with its tokenized words, offers the fused order, and grounds each item and the envelope', async () => {
    const inContext = row('b', { selection: 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS', topic_thread_id: 't1', topic_name: 'الشغل', conversation_started_at: '2026-03-01T09:00:00+00:00', topic_rank: 1, evidence_terms_rank: 1 });
    const { hypotheses, service } = make([row('a', { recent_rank: 1 }), inContext]);
    const result = await service.build('user', 'token', { sessionId: 'session-1', content: 'كلمني عن الشغل والمدير' });
    if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    // CTKL-01 (0214): no embedder is configured here, so the read has no meaning query (the lexical doors only).
    expect(hypotheses.listReadingContext).toHaveBeenCalledWith('token', 'session-1', ['كلمن', 'شغل', 'مدير'], null);
    expect(hypotheses.listActiveForUser).not.toHaveBeenCalled();
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(['statement b', 'statement a']);
    expect(result.context.hypotheses[0]).toMatchObject({ formedOn: '2026-03-01', lastRevisedOn: '2026-11-20', topic: 'الشغل', fromConversationOn: '2026-03-01' });
    expect(result.context.hypotheses[1]).toMatchObject({ topic: null, fromConversationOn: null });
    // D-CTKL-09: why an item was selected is diagnostics beside the context, never a field the model sees.
    expect(result.context.hypotheses.some((item) => 'selectedBy' in item)).toBe(false);
    expect(JSON.stringify(result.context)).not.toContain('selectedBy');
    expect(result.selection).toEqual([
      { hypothesisId: 'a', selectedBy: 'RECENT', included: true, retrievedBy: ['RECENT'], fusedRank: 2, outcome: 'INCLUDED' },
      { hypothesisId: 'b', selectedBy: 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS', included: true, retrievedBy: ['TOPIC_CONTINUITY', 'EVIDENCE_TERMS'], fusedRank: 1, outcome: 'INCLUDED' },
    ]);
    expect(result.meaningDoor).toBe('OFF');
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
    for (const bad of [{ selection: 'NEWEST' as never }, { conversation_started_at: 'yesterday' }, { topic_name: '' }, { updated_at: 'not a time' },
      // CTKL-01 (0214): a door rank is a positive whole number or null - nothing else, and never missing.
      { meaning_rank: 0 }, { recent_rank: 1.5 }, { reading_terms_rank: -1 }, { topic_rank: undefined as never }, { evidence_terms_rank: '1' as never },
      // 0215: the related door's rank obeys the same law.
      { related_rank: 0 }, { related_rank: undefined as never }]) {
      const { service } = make([row('a', bad)]);
      await expect(service.build('user', 'token', { sessionId: 's', content: 'x' })).rejects.toBeInstanceOf(HypothesisReasoningInvariantError);
    }
    const { service } = make(Array.from({ length: MAX_READING_CONTEXT_CANDIDATES + 1 }, (_, index) => row(String(index))));
    await expect(service.build('user', 'token', { sessionId: 's', content: 'x' })).rejects.toBeInstanceOf(HypothesisReasoningInvariantError);
  });

  // D-CTKL-05: the person's IANA zone, validated here; one clock per context; absent or invalid, UTC, stated.
  describe('D-CTKL-05 the person\'s time zone', () => {
    // 22:30 UTC on 3 December: already 4 December in Cairo (UTC+2), still 3 December in Los Angeles (UTC-8).
    const NOW = new Date('2026-12-03T22:30:00Z');
    beforeEach(() => { jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }); });
    afterEach(() => { jest.useRealTimers(); });
    // Formed 22:30 UTC on 1 March (2 March in Cairo, 1 March in LA); revised 03:00 UTC on 20 November (19 November in LA).
    // Its conversation began 22:10 UTC on 1 March (2 March in Cairo, 1 March in LA and in UTC).
    const grounded = () => row('a', { recent_rank: 1, created_at: '2026-03-01T22:30:00+00:00', updated_at: '2026-11-20T03:00:00+00:00', conversation_started_at: '2026-03-01T22:10:00+00:00' });
    const context = async (timeZone?: string) => {
      const { service } = make([grounded()]);
      const result = await service.build('user', 'token', { sessionId: 's', content: 'x', ...(timeZone !== undefined ? { timeZone } : {}) });
      if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
      return result.context;
    };
    it('today is server time read in the person\'s zone, across the date boundary, and the envelope states the zone used', async () => {
      expect(await context('Africa/Cairo')).toMatchObject({ today: '2026-12-04', timeZone: 'Africa/Cairo' });
      expect(await context('America/Los_Angeles')).toMatchObject({ today: '2026-12-03', timeZone: 'America/Los_Angeles' });
      expect(await context('UTC')).toMatchObject({ today: '2026-12-03', timeZone: 'UTC' });
    });
    it('absent, the context is read in UTC and says so', async () => {
      expect(await context()).toMatchObject({ today: '2026-12-03', timeZone: 'UTC' });
    });
    it('an invalid zone is never a refusal: it falls back to UTC, stated', async () => {
      for (const bad of ['Mars/Olympus_Mons', 'Africa/Cairo; DROP', '', ' ', 'x'.repeat(65), '../../etc/passwd']) {
        expect(await context(bad)).toMatchObject({ today: '2026-12-03', timeZone: 'UTC' });
      }
    });
    it('formedOn, lastRevisedOn and fromConversationOn are all read on the same clock as today (one clock per context)', async () => {
      expect((await context('Africa/Cairo')).hypotheses[0]).toMatchObject({ formedOn: '2026-03-02', lastRevisedOn: '2026-11-20', fromConversationOn: '2026-03-02' });
      expect((await context('America/Los_Angeles')).hypotheses[0]).toMatchObject({ formedOn: '2026-03-01', lastRevisedOn: '2026-11-19', fromConversationOn: '2026-03-01' });
      expect((await context()).hypotheses[0]).toMatchObject({ formedOn: '2026-03-01', lastRevisedOn: '2026-11-20', fromConversationOn: '2026-03-01' });
    });
    it('the zone is a clock, not a field of the read: the database call is unchanged', async () => {
      const { hypotheses, service } = make([grounded()]);
      await service.build('user', 'token', { sessionId: 's', content: 'x', timeZone: 'Africa/Cairo' });
      expect(hypotheses.listReadingContext).toHaveBeenCalledWith('token', 's', [], null);
    });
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

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214): the hybrid read. The doors' ranks are fused by reciprocal rank fusion
// (k = 60, the method's constant), the turn's meaning query is asked once and degrades to the lexical doors on any failure,
// and the exact-version confidence of a grounded context larger than one confidence read is read in pages.
describe('HypothesisReasoningContextService — CTKL-01 hybrid retrieval (0214)', () => {
  const evidence = { listEligibleForUser: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<EvidenceService>;
  const row = (id: string, extra: Partial<HypothesisReadingContextRow> = {}): HypothesisReadingContextRow => ({
    ...hypothesis(id), created_at: '2026-03-01T22:30:00+00:00', updated_at: '2026-11-20T09:00:00+00:00',
    selection: 'RECENT', topic_thread_id: null, topic_name: null, conversation_started_at: null,
    recent_rank: null, topic_rank: null, evidence_terms_rank: null, reading_terms_rank: null, meaning_rank: null, related_rank: null, meaning_margin: null, meaning_offered: null, meaning_scored: null, ...offeredWhenConsidered(extra),
  });
  const make = (rows: HypothesisReadingContextRow[], queryEmbedding?: unknown, confidence?: unknown) => {
    const hypotheses = {
      listReadingContext: jest.fn().mockResolvedValue(rows), listActiveForUser: jest.fn().mockResolvedValue([]),
      readEvidenceReliance: jest.fn(async (_token: string, items: readonly HypothesisRecord[]) => new Map(items.map(({ id }) => [id, 'NONE']))),
    } as unknown as jest.Mocked<HypothesisService>;
    const confidenceRepository = (confidence ?? { listExactVersionsForTargets: jest.fn().mockResolvedValue([]) }) as jest.Mocked<ConfidenceRepository>;
    return { hypotheses, confidenceRepository, service: new HypothesisReasoningContextService(hypotheses, evidence, confidenceRepository, undefined, queryEmbedding as never) };
  };

  it('Stage 4 (D2): the turn\'s shared outcome is used as given (nothing is embedded again) and the Memory ids come from the ONE unified search', async () => {
    const outcome = { state: 'QUERIED' as const, query: { embedding: [0.1], model: 'm', dimensions: 1 } };
    const queryEmbedding = { configuration: {}, embedQuery: jest.fn().mockResolvedValue(outcome) };
    const { hypotheses } = make([]);
    const candidate = (itemId: string) => ({ itemId });
    const unified = { replyRetrievalMode: jest.fn().mockResolvedValue('LEGACY'), search: jest.fn().mockResolvedValue({ state: 'ANSWERED', query: 'QUERIED', candidates: [candidate('m-2'), candidate('m-1')] }) };
    const service = new HypothesisReasoningContextService(hypotheses, evidence, { listExactVersionsForTargets: jest.fn().mockResolvedValue([]) } as never, undefined,
      queryEmbedding as never, undefined, unified as never);
    const turn = { sessionId: 'session-1', content: 'كلمني عن شغلي', role: 'REPLY' as const };
    const shared = service.turnKnowledge('user', turn);
    expect(shared).toBeDefined();
    await service.build('user', 'token', turn, undefined, shared?.query);
    expect(queryEmbedding.embedQuery).toHaveBeenCalledTimes(1);
    expect(hypotheses.listReadingContext).toHaveBeenCalledWith('token', 'session-1', expect.any(Array), outcome.query);
    expect(await shared?.memoryIds).toEqual(['m-2', 'm-1']);
    expect(unified.search).toHaveBeenCalledTimes(1);
    expect(unified.search).toHaveBeenCalledWith({ userId: 'user', responsibility: 'RETRIEVAL', text: turn.content, limit: 16, kinds: ['MEMORY_ITEM'], anchorSessionId: 'session-1', query: outcome, activeOnly: true });
    // A failed search is an empty list, never a rejection; without the unified retrieval nothing is shared.
    unified.search.mockRejectedValueOnce(new Error('down'));
    expect(await service.turnKnowledge('user', turn)?.memoryIds).toEqual([]);
    expect(new HypothesisReasoningContextService(hypotheses, evidence, {} as never).turnKnowledge('user', turn)).toBeUndefined();
  });

  it('fuses the doors by reciprocal rank: a Reading found by two doors rises above a first place in one; ties keep the database order', () => {
    const rows = [row('first-recent', { recent_rank: 1 }), row('two-doors', { recent_rank: 3, meaning_rank: 2 }), row('tie-a', { reading_terms_rank: 5 }), row('tie-b', { meaning_rank: 5 })];
    expect(READING_FUSION_K).toBe(60);
    expect(1 / (60 + 3) + 1 / (60 + 2)).toBeGreaterThan(1 / (60 + 1));
    expect(fusedOrder(rows).map(({ id }) => id)).toEqual(['two-doors', 'first-recent', 'tie-a', 'tie-b']);
    expect(fusedOrder([rows[3], rows[2]]).map(({ id }) => id)).toEqual(['tie-b', 'tie-a']);
  });

  it('TASK 6 stream C: the meaning door fuses with what it offers - a merely considered meaning rank never outranks the evidence head', () => {
    // The calibration failure, in miniature: the head (offered, no other door) against a lexical row the door merely
    // considered at rank 30. Counted as a second door, the considered rank would put the lexical row first
    // (1/62 + 1/90 > 1/61); the door's evidence is what it offered, so the head comes first and the lexical row keeps its own
    // door's place. The row itself is not altered: its meaning rank stays for the diagnostics.
    const lexical = row('lexical', { selection: 'READING_TERMS', reading_terms_rank: 2, meaning_rank: 30, meaning_margin: 0.8, meaning_offered: false });
    const head = row('head', { selection: 'MEANING', meaning_rank: 1, meaning_margin: 4.1, meaning_offered: true });
    expect(1 / (60 + 2) + 1 / (60 + 30)).toBeGreaterThan(1 / (60 + 1));
    expect(fusedOrder([lexical, head]).map(({ id }) => id)).toEqual(['head', 'lexical']);
    expect(lexical.meaning_rank).toBe(30);
    // An OFFERED meaning rank still corroborates another door exactly as before (two doors agreeing rise).
    const both = row('both', { selection: 'READING_TERMS', reading_terms_rank: 3, meaning_rank: 2, meaning_margin: 3.9, meaning_offered: true });
    expect(fusedOrder([head, both]).map(({ id }) => id)).toEqual(['both', 'head']);
  });

  it('reserves no slots and keeps no count: every candidate the budget holds reaches the model, in the fused order', async () => {
    const rows = [
      ...Array.from({ length: 8 }, (_, i) => row(`meaning-${i}`, { selection: 'MEANING', meaning_rank: i + 1, recent_rank: i + 1 })),
      ...Array.from({ length: 4 }, (_, i) => row(`recent-${i}`, { recent_rank: 9 + i })),
    ];
    const { service } = make(rows);
    const result = await service.build('user', 'token', { sessionId: 's', content: 'x' });
    if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    const order = [...Array.from({ length: 8 }, (_, i) => `meaning-${i}`), ...Array.from({ length: 4 }, (_, i) => `recent-${i}`)];
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(order.map((id) => `statement ${id}`));
    expect(result.selection?.filter((item) => item.included).map((item) => item.hypothesisId)).toEqual(order);
    expect(JSON.stringify(result.context)).not.toMatch(/retrievedBy|fusedRank|selectedBy|_rank/u);
  });

  it('asks the meaning door once with the turn and passes the query of the configured model and dimensions', async () => {
    const embedder = fakeReadingEmbedder(768);
    const { hypotheses, service } = make([row('a', { selection: 'MEANING', meaning_rank: 1 })], readingQueryEmbedding(embedder, 1000, 'OPEN'));
    const result = await service.build('user', 'token', { sessionId: 's', content: 'الشغل والمدير' });
    if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    expect(embedder.calls).toBe(1);
    const query = hypotheses.listReadingContext.mock.calls[0][3] as { embedding: number[]; model: string; dimensions: number };
    // 0227: the query carries the configuration and the vector and NO k - the database decides breadth and supply.
    expect(Object.keys(query).sort()).toEqual(['dimensions', 'embedding', 'model']);
    expect(query).toMatchObject({ model: embedder.configuration.model, dimensions: 768 });
    expect(query.embedding).toHaveLength(768);
    expect(result.meaningDoor).toBe('QUERIED');
    expect(result.selection?.[0]).toMatchObject({ retrievedBy: ['MEANING'], fusedRank: 1, meaning: { rank: 1, margin: 4, offered: true } });
  });

  it('degrades to the lexical doors when the embedding fails or times out, and never fails the context', async () => {
    for (const embedder of [fakeReadingEmbedder(768, { fail: () => true }), { configuration: fakeReadingEmbedder(768).configuration, embed: () => new Promise<never>(() => undefined) }]) {
      const { hypotheses, service } = make([row('a', { recent_rank: 1 })], readingQueryEmbedding(embedder as never, 50, 'OPEN'));
      const result = await service.build('user', 'token', { sessionId: 's', content: 'كلام' });
      if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
      expect(hypotheses.listReadingContext.mock.calls[0][3]).toBeNull();
      expect(result.meaningDoor).toBe('DEGRADED');
      expect(result.context.hypotheses).toHaveLength(1);
    }
  });

  it('reads the exact-version confidence of a context larger than one confidence read in pages, each within its bound', async () => {
    const rows = Array.from({ length: MAX_ACTIVE_HYPOTHESES + 8 }, (_, i) => row(`r${i}`, { recent_rank: i + 1 }));
    // The repository's own bound (confidence.repository): a read of more targets than MAX_ACTIVE_HYPOTHESES throws.
    const listExactVersionsForTargets = jest.fn(async (_t: string, _u: string, targets: ReadonlyArray<{ id: string; version: number }>) => {
      if (targets.length > MAX_ACTIVE_HYPOTHESES) throw new Error('CONFIDENCE_BULK_TARGET_BOUND_EXCEEDED');
      return [];
    });
    const { service } = make(rows, undefined, { listExactVersionsForTargets });
    const result = await service.build('user', 'token', { sessionId: 's', content: 'x' });
    expect(result.coverageState).toBe('AVAILABLE');
    expect(listExactVersionsForTargets.mock.calls.map((call) => call[2].length)).toEqual([MAX_ACTIVE_HYPOTHESES, 8]);
    expect(listExactVersionsForTargets.mock.calls.flatMap((call) => call[2].map(({ id }) => id))).toEqual(rows.map(({ id }) => id));
  });
});

// CTKL-01 Adaptive Knowledge Context (migration 0215; the Product Owner's directive of 2026-12-05, §3): the database's doors
// decide which Readings are candidates (relevance); the asking role's TOKEN budget decides how much of them reaches the
// model - never a count. A simple turn spends little; a rich one more; nothing is added because space remains.
describe('HypothesisReasoningContextService — CTKL-01 Adaptive Knowledge Context (0215)', () => {
  const evidence = { listEligibleForUser: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<EvidenceService>;
  const confidence = { listExactVersionsForTargets: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<ConfidenceRepository>;
  const row = (id: string, extra: Partial<HypothesisReadingContextRow> = {}): HypothesisReadingContextRow => ({
    ...hypothesis(id), created_at: '2026-03-01T22:30:00+00:00', updated_at: '2026-11-20T09:00:00+00:00',
    selection: 'TOPIC_CONTINUITY', topic_thread_id: 't', topic_name: 'الشغل', conversation_started_at: '2026-03-01T09:00:00+00:00',
    recent_rank: null, topic_rank: null, evidence_terms_rank: null, reading_terms_rank: null, meaning_rank: null, related_rank: null, meaning_margin: null, meaning_offered: null, meaning_scored: null, ...offeredWhenConsidered(extra),
  });
  const make = (rows: HypothesisReadingContextRow[], options: { budgets?: { REPLY: number; LIVE_CALL: number }; reliance?: Record<string, string>; queryEmbedding?: unknown } = {}) => {
    const hypotheses = {
      listReadingContext: jest.fn().mockResolvedValue(rows), listActiveForUser: jest.fn().mockResolvedValue([]),
      readEvidenceReliance: jest.fn(async (_token: string, items: readonly HypothesisRecord[]) => new Map(items.map(({ id }) => [id, options.reliance?.[id] ?? 'NONE']))),
    } as unknown as jest.Mocked<HypothesisService>;
    return { hypotheses, service: new HypothesisReasoningContextService(hypotheses, evidence, confidence, undefined, options.queryEmbedding as never, options.budgets) };
  };
  const available = async (service: HypothesisReasoningContextService, role?: 'REPLY' | 'LIVE_CALL') => {
    const result = await service.build('user', 'token', { sessionId: 's', content: 'الشغل والمدير', ...(role ? { role } : {}) });
    if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    return result;
  };

  it('a rich turn that genuinely needs more than eight Readings receives all of them, within the measured budget', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => row(`r${i}`, { topic_rank: i + 1 }));
    const result = await available(make(rows).service);
    expect(result.context.hypotheses).toHaveLength(30);
    expect([result.context.includedHypothesisCount, result.context.truncated]).toEqual([30, false]);
    expect(result.selection?.every((item) => item.outcome === 'INCLUDED')).toBe(true);
    // What was counted is at least what the request carries - the package exactly as the integrated assembler measures
    // it, with the largest Recommendation the grounding can derive - and never more than the request's atomic slice.
    // QIR-004 Amendment A3: the budget is estimated tokens (the admission unit); the byte slice stays the resource ceiling.
    expect(result.budget).toMatchObject({ role: 'REPLY', tokens: DEFAULT_READING_CONTEXT_BUDGETS.REPLY, limitTokens: HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS, limitBytes: HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES, saturatedDoors: [] });
    const recommendation = { contractVersion: 1 as const, source: 'ANDEEL_HYPOTHESIS_REASONING_CONTEXT' as const, sourceContractVersion: 1 as const, currentVersionConfidenceCoverage: 'PARTIAL' as const,
      actionableMissingInformationCodes: ['NO_ELIGIBLE_EVIDENCE' as const, 'UNVERIFIED_ASSUMPTIONS' as const, 'COMPETING_HYPOTHESES_UNASSESSED' as const], unverifiedAssumptionsPresent: true, contradictingEvidencePresent: true, sourceTruncated: false };
    const offered = Buffer.byteLength(composeServerGuidance({ behavioralGuidance: '', hypothesisContext: result.context, recommendationContext: recommendation }), 'utf8')
      - Buffer.byteLength(composeServerGuidance({ behavioralGuidance: '' }), 'utf8');
    expect(offered).toBeLessThanOrEqual(result.budget?.usedBytes as number);
    expect(result.budget?.usedBytes).toBeLessThanOrEqual(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES);
    // A3: the same upper bound in the admission unit - the package exactly as the assembler admits it.
    const offeredTokens = tokensFromUnits(inputTokenUnits(composeServerGuidance({ behavioralGuidance: '', hypothesisContext: result.context, recommendationContext: recommendation }))
      - inputTokenUnits(composeServerGuidance({ behavioralGuidance: '' })));
    expect(offeredTokens).toBeLessThanOrEqual(result.budget?.usedTokens as number);
    expect(result.budget?.usedTokens).toBeLessThanOrEqual(HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS);
  });

  it('a simple turn spends a small context: two candidates, two items, a small fraction of the budget', async () => {
    const result = await available(make([row('a', { recent_rank: 1 }), row('b', { recent_rank: 2 })]).service);
    expect(result.context.hypotheses).toHaveLength(2);
    // The package's fixed part (both sections' preambles) is the same for every turn; the items add little.
    expect(result.context.hypotheses.reduce((sum, item) => sum + hypothesisContextItemBytes(item), 0)).toBeLessThan(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES / 16);
  });

  it('the budget ends the list at the first item that does not fit; the rest are BUDGET, the context honestly truncated', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => row(`r${i}`, { topic_rank: i + 1 }));
    const unbounded = await available(make(rows).service);
    expect(unbounded.context.hypotheses).toHaveLength(30);
    // A3 (re-anchored openly): half of what the unbounded context spent, in estimated tokens - no bytes-per-token figure.
    const tokens = Math.floor((unbounded.budget?.usedTokens as number) / 2);
    const tight = await available(make(rows, { budgets: { REPLY: tokens, LIVE_CALL: tokens } }).service);
    const included = tight.context.hypotheses.length;
    expect(included).toBeGreaterThan(0); expect(included).toBeLessThan(30);
    expect(tight.context.hypotheses.map((item) => item.statement)).toEqual(rows.slice(0, included).map(({ statement }) => statement));
    expect(tight.selection?.filter((item) => item.outcome === 'BUDGET').map((item) => item.hypothesisId)).toEqual(rows.slice(included).map(({ id }) => id));
    expect(tight.context.truncated).toBe(true);
    expect(tight.budget).toMatchObject({ tokens, limitTokens: tokens, limitBytes: HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES });
    expect(tight.budget?.usedTokens).toBeLessThanOrEqual(tokens);
  });

  it('CTKL-01 (0227): breadth is not supply - the offered head and the corroborated considered Readings reach the reply, all within the token budget', async () => {
    // The read's own contract (proven by database/verify-migration-0227.mjs): the meaning door considers up to 64 nearest
    // Readings and returns as rows only the ones it OFFERED (its evidence head, else the nearest) and the considered ones
    // another door also brought. Here the read is that contract: a head of three, and two deep considered Readings that the
    // Reading-terms door corroborates.
    const head = Array.from({ length: 3 }, (_, i) => row(`h${i}`, { selection: 'MEANING', meaning_rank: i + 1, meaning_margin: 5 - i, meaning_offered: true }));
    const corroborated = [row('c40', { selection: 'READING_TERMS', reading_terms_rank: 2, meaning_rank: 40, meaning_margin: 0.4, meaning_offered: false }),
      row('c55', { selection: 'READING_TERMS', reading_terms_rank: 3, meaning_rank: 55, meaning_margin: -0.2, meaning_offered: false })];
    const lexical = row('lex', { selection: 'READING_TERMS', reading_terms_rank: 1 });
    const all = [...head, ...corroborated, lexical];
    const embedded = () => ({ queryEmbedding: readingQueryEmbedding(fakeReadingEmbedder(768), 1000, 'OPEN') });
    const result = await available(make(all, embedded()).service);
    expect(result.context.hypotheses).toHaveLength(all.length);
    // TASK 6 product-outcome correction (stream C): the meaning door takes part in the fusion with what it OFFERS. A considered
    // Reading another door brought keeps its meaning evidence in the diagnostics, but its meaning rank (below the person's own
    // bar) no longer lifts it: the lexical door's own order stands (lex 1st, c40 2nd, c55 3rd in that door).
    const place = Object.fromEntries((result.selection ?? []).map((d) => [d.hypothesisId, d.fusedRank]));
    expect(place.lex).toBeLessThan(place.c40);
    expect(place.c40).toBeLessThan(place.c55);
    expect(result.selection?.find((d) => d.hypothesisId === 'c40')).toMatchObject({ retrievedBy: ['READING_TERMS', 'MEANING'], meaning: { rank: 40, margin: 0.4, offered: false } });
    expect(result.selection?.find((d) => d.hypothesisId === 'lex')?.meaning).toBeUndefined();
    expect(JSON.stringify(result.context)).not.toMatch(/margin|offered|meaning/u);
    // Every candidate still passes the budget: under a budget that held two items alone, fewer than all are included (the
    // envelope of a larger candidate set is larger too), in fused order, the rest BUDGET, the context honestly truncated.
    const two = (await available(make(head.slice(0, 2), embedded()).service)).budget?.usedTokens as number;
    const tight = await available(make(all, { ...embedded(), budgets: { REPLY: two, LIVE_CALL: two } }).service);
    expect(tight.context.hypotheses.length).toBeGreaterThan(0); expect(tight.context.hypotheses.length).toBeLessThan(all.length);
    expect(tight.selection?.filter((d) => d.outcome === 'BUDGET').length).toBe(all.length - tight.context.hypotheses.length);
    expect(tight.context.truncated).toBe(true);
    expect(tight.budget?.usedTokens).toBeLessThanOrEqual(two);
  });

  it('CTKL-01 (0227): a Reading that only the meaning door brought and did NOT offer is the breadth leaking - the read is refused whole', async () => {
    const embedded = () => ({ queryEmbedding: readingQueryEmbedding(fakeReadingEmbedder(768), 1000, 'OPEN') });
    const leak = [row('h0', { selection: 'MEANING', meaning_rank: 1 }), row('m30', { selection: 'MEANING', meaning_rank: 30, meaning_margin: 0.1, meaning_offered: false })];
    await expect(make(leak, embedded()).service.build('user', 'token', { sessionId: 's', content: 'x' })).rejects.toThrow(HypothesisReasoningInvariantError);
    // The same Reading corroborated by any other door is lawful.
    const lawful = [leak[0], { ...leak[1], recent_rank: 1 }];
    await expect(make(lawful, embedded()).service.build('user', 'token', { sessionId: 's', content: 'x' })).resolves.toMatchObject({ coverageState: 'AVAILABLE' });
  });

  it('CTKL-01 (0227): the meaning evidence columns are refused whole when malformed or present without a meaning rank', async () => {
    for (const extra of [
      { meaning_rank: 1, meaning_offered: null }, { meaning_rank: null, meaning_offered: true }, { meaning_rank: 2, meaning_offered: 'yes' as never },
      { meaning_rank: null, meaning_margin: 1.5 }, { meaning_rank: 3, meaning_offered: true, meaning_margin: Number.NaN },
      { meaning_rank: 3, meaning_offered: true, meaning_margin: '2' as never }, { meaning_rank: 3, meaning_offered: true, meaning_margin: Number.POSITIVE_INFINITY },
      // n, the Readings the door scored: present exactly with a meaning rank, a whole number, at least that rank.
      { meaning_rank: 3, meaning_offered: true, meaning_margin: 4, meaning_scored: null }, { meaning_rank: null, meaning_scored: 60 },
      { meaning_rank: 3, meaning_offered: true, meaning_margin: 4, meaning_scored: 2 }, { meaning_rank: 3, meaning_offered: true, meaning_margin: 4, meaning_scored: 60.5 },
      { meaning_rank: 3, meaning_offered: true, meaning_margin: 4, meaning_scored: '60' as never },
    ] as Array<Partial<HypothesisReadingContextRow>>) {
      const bad = { ...row('x', { topic_rank: 1 }), ...extra };
      await expect(make([bad]).service.build('user', 'token', { sessionId: 's', content: 'x' })).rejects.toThrow(HypothesisReasoningInvariantError);
    }
    // A considered row with no margin (fewer than two scored Readings) is lawful.
    await expect(make([row('one', { selection: 'MEANING', meaning_rank: 1, meaning_margin: null, meaning_offered: true })]).service.build('user', 'token', { sessionId: 's', content: 'x' }))
      .resolves.toMatchObject({ coverageState: 'AVAILABLE' });
  });

  it('a statement already included is not sent twice (REDUNDANT), and the next distinct one still is', async () => {
    const rows = [row('a', { topic_rank: 1, statement: 'He  avoids the manager' }), row('b', { topic_rank: 2, statement: 'he avoids the MANAGER' }), row('c', { topic_rank: 3 })];
    const result = await available(make(rows).service);
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(['He  avoids the manager', 'statement c']);
    expect(result.selection?.map((item) => [item.hypothesisId, item.outcome])).toEqual([['a', 'INCLUDED'], ['b', 'REDUNDANT'], ['c', 'INCLUDED']]);
  });

  it('a Reading ANDEEL may not rely on is WITHHELD, never spent', async () => {
    const result = await available(make([row('a', { topic_rank: 1 }), row('b', { topic_rank: 2 })], { reliance: { a: 'REVIEW_PENDING' } }).service);
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(['statement b']);
    expect(result.selection?.map((item) => item.outcome)).toEqual(['WITHHELD', 'INCLUDED']);
  });

  it('the live call spends its own role budget, not the reply\'s', async () => {
    const rows = Array.from({ length: 20 }, (_, i) => row(`r${i}`, { topic_rank: i + 1 }));
    const { service } = make(rows, { budgets: { REPLY: DEFAULT_READING_CONTEXT_BUDGETS.REPLY, LIVE_CALL: 2_000 } });
    const live = await available(service, 'LIVE_CALL');
    // A3 (re-anchored openly): the role's budget is estimated tokens; the byte slice is the unchanged resource ceiling.
    expect(live.budget).toMatchObject({ role: 'LIVE_CALL', tokens: 2_000, limitTokens: 2_000, limitBytes: HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES });
    expect(live.budget?.usedTokens).toBeLessThanOrEqual(2_000);
    expect(live.context.hypotheses.length).toBeLessThan((await available(service, 'REPLY')).context.hypotheses.length);
  });

  it('CTKL-01 (0227): the meaning door is reported saturated when it scored more Readings than its breadth could consider, never silently', async () => {
    const embedded = { queryEmbedding: readingQueryEmbedding(fakeReadingEmbedder(768), 1000, 'OPEN') };
    const offered = (n: number) => [row('h', { selection: 'MEANING', meaning_rank: 1, meaning_scored: n }), row('t', { topic_rank: 1 })];
    expect((await available(make(offered(170), embedded).service)).budget?.saturatedDoors).toEqual(['MEANING']);
    expect((await available(make(offered(MAX_READING_CONTEXT_DOOR), embedded).service)).budget?.saturatedDoors).toEqual([]);
  });

  it('a door that filled its technical bound is reported saturated - more Readings stood behind it, never silently', async () => {
    const rows = Array.from({ length: MAX_READING_CONTEXT_DOOR }, (_, i) => row(`r${i}`, { topic_rank: i + 1, ...(i < 3 ? { recent_rank: i + 1 } : {}) }));
    const result = await available(make(rows).service);
    expect(result.budget?.saturatedDoors).toEqual(['TOPIC_CONTINUITY']);
  });

  it('CTKL-01 (C-11.2, 0227): the operator gate CLOSED keeps the door closed exactly as before - nothing embedded, no query reaches the read', async () => {
    const embedder = fakeReadingEmbedder(768);
    const { hypotheses, service } = make([row('a', { topic_rank: 1 })], { queryEmbedding: readingQueryEmbedding(embedder, 1000, 'CLOSED') });
    const result = await available(service);
    expect(embedder.calls).toBe(0);
    expect(hypotheses.listReadingContext.mock.calls[0][3]).toBeNull();
    expect(result.meaningDoor).toBe('UNCALIBRATED');
  });

  it('CTKL-01 (0227): the gate OPEN embeds the turn and the query reaches the read carrying no k', async () => {
    const embedder = fakeReadingEmbedder(768);
    const { hypotheses, service } = make([row('a', { topic_rank: 1 })], { queryEmbedding: readingQueryEmbedding(embedder, 1000, 'OPEN') });
    const result = await available(service);
    expect(embedder.calls).toBe(1);
    expect(hypotheses.listReadingContext.mock.calls[0][3]).not.toBeNull();
    expect(Object.keys(hypotheses.listReadingContext.mock.calls[0][3] ?? {}).sort()).toEqual(['dimensions', 'embedding', 'model']);
    expect(result.meaningDoor).toBe('QUERIED');
  });

  it('rich Arabic Readings: the context is built to fit the request slice, so the assembler never omits it whole', async () => {
    // The retired bound counted 24,000 characters of some fields; Arabic is two UTF-8 bytes a character, so a context
    // under it could exceed the 24,576-byte atomic slice and the reply lost ALL of it (record §17). Now: bytes, all of it.
    const arabic = (n: number) => 'ق'.repeat(n);
    const rows = Array.from({ length: 12 }, (_, i) => row(`r${i}`, { topic_rank: i + 1, statement: `${arabic(999)}${i}`, assumptions: Array.from({ length: 4 }, (_, n) => `${arabic(499)}${n}`) }));
    // Seven of these were within the retired bound (7 x 3,000 characters) and twice the slice in bytes.
    const characters = (r: HypothesisReadingContextRow) => r.statement.length + r.scope.length + r.assumptions.join('').length + r.disconfirming_conditions.join('').length;
    expect(rows.slice(0, 7).reduce((sum, r) => sum + characters(r), 0)).toBeLessThan(24_000);
    expect(rows.slice(0, 7).reduce((sum, r) => sum + Buffer.byteLength(r.statement + r.assumptions.join(''), 'utf8'), 0)).toBeGreaterThan(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES);
    const result = await available(make(rows).service);
    expect(result.context.hypotheses.length).toBeGreaterThan(0);
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(rows.slice(0, result.context.hypotheses.length).map(({ statement }) => statement));
    expect(result.context.truncated).toBe(true);
    expect(result.budget?.usedBytes).toBeLessThanOrEqual(HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES);
    // A3: Arabic is decided by its TOKENS (the estimator's floor keeps it inside the byte resource ceiling).
    expect(result.budget?.usedTokens).toBeLessThanOrEqual(HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS);
    expect(result.budget?.usedBytes).toBeLessThanOrEqual(4 * (result.budget?.usedTokens as number));
  });

  it('A3: an Arabic and an English context of equal estimated tokens are admitted equally - the unit is tokens, never bytes', async () => {
    // Same item structure; the statements differ only in script and weigh exactly the same estimated tokens.
    const arabic = 'تحدثنا عن الانتقال إلى المكتب الجديد وما يعنيه للمواصلات كل صباح';
    const englishBase = 'we talked about the move to the new office and what it means';
    // Lengthen the English statement to EXACTLY the Arabic estimate: x Latin letters (19 units) and y spaces (25 units).
    const target = inputTokenUnits(arabic);
    let english = '';
    for (let x = 0; x < 25 && english === ''; x += 1) {
      const rest = target - inputTokenUnits(englishBase) - 19 * x;
      if (rest >= 0 && rest % 25 === 0) english = englishBase.replace(' ', ' '.repeat(1 + rest / 25)) + 's'.repeat(x);
    }
    expect(inputTokenUnits(english)).toBe(target);
    // Equal tokens, different bytes (on Luna's measured rates Arabic costs MORE tokens per byte than English), so a byte
    // rule would decide these two differently; the token rule decides them the same.
    expect(Buffer.byteLength(arabic, 'utf8')).not.toBe(Buffer.byteLength(english, 'utf8'));
    const ar = arabic;
    const rowsOf = (statement: string) => Array.from({ length: 60 }, (_, i) => row(`r${i}`, { topic_rank: i + 1, statement: `${statement} ${String(i).padStart(2, '0')}` }));
    const tokens = 2_500;
    const budgets = { REPLY: tokens, LIVE_CALL: tokens };
    const arResult = await available(make(rowsOf(ar), { budgets }).service);
    const enResult = await available(make(rowsOf(english), { budgets }).service);
    expect(arResult.context.hypotheses.length).toBe(enResult.context.hypotheses.length);
    expect(arResult.context.hypotheses.length).toBeLessThan(60);
    expect(arResult.budget?.usedTokens).toBe(enResult.budget?.usedTokens);
  });

  it('when not even the first item fits, the reply goes without this context (EMPTY), never with a cut item', async () => {
    // The package's fixed part (both preambles) alone exceeds 400 bytes.
    const { service } = make([row('a', { topic_rank: 1 })], { budgets: { REPLY: 100, LIVE_CALL: 100 } });
    await expect(service.build('user', 'token', { sessionId: 's', content: 'x' })).resolves.toEqual({ coverageState: 'EMPTY', candidateHypothesisCount: 0 });
  });
});

// ISR-01 WP1.7 (migration 0251) - ONE ENGINE per person: the reply's Reading context reads the unified search
// (get_my_unified_reading_context_v1) under ACTIVE only and then never v5; under LEGACY, HELD and an unreadable mode the
// present read is byte-identical; under SHADOW the present read is supplied and the unified search is only recorded.
describe('HypothesisReasoningContextService — ISR-01 unified retrieval consumer (0251)', () => {
  const evidence = { listEligibleForUser: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<EvidenceService>;
  const confidence = { listExactVersionsForTargets: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<ConfidenceRepository>;
  const v5 = (id: string, extra: Partial<HypothesisReadingContextRow> = {}): HypothesisReadingContextRow => ({
    ...hypothesis(id), created_at: '2026-03-01T22:30:00+00:00', updated_at: '2026-11-20T09:00:00+00:00',
    selection: 'RECENT', topic_thread_id: null, topic_name: null, conversation_started_at: null,
    recent_rank: null, topic_rank: null, evidence_terms_rank: null, reading_terms_rank: null, meaning_rank: null, related_rank: null, meaning_margin: null, meaning_offered: null, meaning_scored: null, ...offeredWhenConsidered(extra),
  });
  const unifiedRow = (id: string, rank: number, extra: Partial<UnifiedReadingContextRow> = {}): UnifiedReadingContextRow => ({
    ...hypothesis(id), created_at: '2026-03-01T22:30:00+00:00', updated_at: '2026-11-20T09:00:00+00:00',
    topic_thread_id: null, topic_name: null, conversation_started_at: null, retrieval_rank: rank, retrieval_stages: ['MEANING'], word_hits: 0,
    similarity: 0.9, meaning_rank: rank, meaning_margin: 3, meaning_offered: true, structure_match: false, ...extra,
  });
  const turn = { sessionId: 'session-1', content: 'كلمني عن الشغل والمدير' };
  const make = (mode: string, rows: { v5?: HypothesisReadingContextRow[]; unified?: unknown } = {}, embedder = fakeReadingEmbedder(768)) => {
    const hypotheses = {
      listReadingContext: jest.fn().mockResolvedValue(rows.v5 ?? [v5('a', { recent_rank: 1 }), v5('b', { selection: 'TOPIC_CONTINUITY', topic_rank: 1, topic_name: 'الشغل', topic_thread_id: 't' })]),
      listUnifiedReadingContext: jest.fn().mockResolvedValue(rows.unified ?? [unifiedRow('u2', 1, { retrieval_stages: ['WORDS', 'MEANING'], word_hits: 2, topic_name: 'الشغل', topic_thread_id: 't' }), unifiedRow('u1', 2)]),
      listActiveForUser: jest.fn().mockResolvedValue([]),
      readEvidenceReliance: jest.fn(async (_token: string, items: readonly HypothesisRecord[]) => new Map(items.map(({ id }) => [id, 'NONE']))),
    } as unknown as jest.Mocked<HypothesisService> & { listUnifiedReadingContext: jest.Mock };
    const unified = { replyRetrievalMode: jest.fn().mockResolvedValue(mode), recordReplyShadow: jest.fn().mockResolvedValue(undefined),
      recordReplyActive: jest.fn().mockResolvedValue(undefined), recordReplyFailure: jest.fn().mockResolvedValue(undefined) };
    const query = readingQueryEmbedding(embedder, 1_000, 'OPEN');
    return { hypotheses, unified, embedder,
      service: new HypothesisReasoningContextService(hypotheses, evidence, confidence, undefined, query, undefined, unified as never),
      legacy: new HypothesisReasoningContextService(hypotheses, evidence, confidence, undefined, query) };
  };
  const stable = (value: unknown) => JSON.stringify(value, (key, v) => (key === 'today' ? 'DAY' : v));

  it.each(['LEGACY', 'HELD', 'UNAVAILABLE'])('%s: the present read, byte-identical to the service without the consumer; no unified read, no shadow', async (mode) => {
    const { hypotheses, unified, service, legacy } = make(mode);
    const withConsumer = await service.build('user', 'token', turn);
    const present = hypotheses.listReadingContext.mock.calls[0];
    const without = await legacy.build('user', 'token', turn);
    expect(stable(withConsumer)).toBe(stable(without));
    expect(hypotheses.listReadingContext.mock.calls[1]).toEqual(present);
    expect(hypotheses.listUnifiedReadingContext).not.toHaveBeenCalled();
    expect(unified.recordReplyShadow).not.toHaveBeenCalled();
    expect(unified.replyRetrievalMode).toHaveBeenCalledWith('user');
  });

  it('SHADOW: the present read is supplied (identical to LEGACY); the unified search is only recorded, with the turn\'s ONE query', async () => {
    const { hypotheses, unified, service, legacy, embedder } = make('SHADOW');
    const result = await service.build('user', 'token', turn);
    expect(embedder.calls).toBe(1);
    expect(stable(result)).toBe(stable(await legacy.build('user', 'token', turn)));
    expect(hypotheses.listUnifiedReadingContext).not.toHaveBeenCalled();
    expect(unified.recordReplyShadow).toHaveBeenCalledTimes(1);
    const [userId, sessionId, content, outcome, presentIds] = unified.recordReplyShadow.mock.calls[0];
    expect([userId, sessionId, content, presentIds]).toEqual(['user', 'session-1', turn.content, ['a', 'b']]);
    expect(outcome).toMatchObject({ state: 'QUERIED' });
    expect(hypotheses.listReadingContext.mock.calls[0][3]).toBe(outcome.query);
  });

  it('ACTIVE: the unified read INSTEAD of v5, in the engine\'s own order (no fusion), grounded, explained; NEGATIVE CONTROL: the same rows differ from LEGACY', async () => {
    const { hypotheses, unified, service, embedder } = make('ACTIVE');
    const result = await service.build('user', 'token', turn);
    if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    expect(hypotheses.listReadingContext).not.toHaveBeenCalled();
    expect(unified.recordReplyShadow).not.toHaveBeenCalled();
    expect(embedder.calls).toBe(1);
    const [token, sessionId, terms, limit, query] = hypotheses.listUnifiedReadingContext.mock.calls[0];
    expect([token, sessionId, limit]).toEqual(['token', 'session-1', 32]);
    expect(terms).toEqual(expect.arrayContaining(['شغل', 'مدير']));
    expect(query).toMatchObject({ model: 'text-embedding-3-small', dimensions: 768 });
    expect(result.context.hypotheses.map((item) => item.statement)).toEqual(['statement u2', 'statement u1']);
    expect(result.context.hypotheses[0]).toMatchObject({ formedOn: '2026-03-01', lastRevisedOn: '2026-11-20', topic: 'الشغل' });
    expect(JSON.stringify(result.context)).not.toMatch(/retrieval_rank|retrieval_stages|similarity|selectedBy/u);
    expect(result.selection).toEqual([
      { hypothesisId: 'u2', selectedBy: 'READING_TERMS', included: true, retrievedBy: ['READING_TERMS', 'MEANING'], fusedRank: 1, meaning: { rank: 1, margin: 3, offered: true }, outcome: 'INCLUDED' },
      { hypothesisId: 'u1', selectedBy: 'MEANING', included: true, retrievedBy: ['MEANING'], fusedRank: 2, meaning: { rank: 2, margin: 3, offered: true }, outcome: 'INCLUDED' },
    ]);
    expect(result.meaningDoor).toBe('QUERIED');
    // DEC-16 (0259): the read is RETRIEVAL's decision, recorded with the supplied ids in the engine's order.
    expect(unified.recordReplyActive).toHaveBeenCalledWith('user', 'session-1', ['u2', 'u1']);
    expect(unified.recordReplyFailure).not.toHaveBeenCalled();
    // NEGATIVE CONTROL: the identity proven under LEGACY is not vacuous - ACTIVE supplies a different context.
    const legacyResult = await make('LEGACY').service.build('user', 'token', turn);
    expect(stable(legacyResult)).not.toBe(stable(result));
  });

  it('ACTIVE with nothing found is EMPTY - never a fallback to v5 (one engine)', async () => {
    const { hypotheses, service } = make('ACTIVE', { unified: [] });
    await expect(service.build('user', 'token', turn)).resolves.toEqual({ coverageState: 'EMPTY', candidateHypothesisCount: 0 });
    expect(hypotheses.listReadingContext).not.toHaveBeenCalled();
    expect(hypotheses.listActiveForUser).not.toHaveBeenCalled();
  });

  it('DEC-16 (0259): ACTIVE whose unified read fails records the RETRIEVAL failure and keeps the error; LEGACY records nothing', async () => {
    const { hypotheses, unified, service } = make('ACTIVE');
    hypotheses.listUnifiedReadingContext.mockRejectedValue(new Error('down'));
    await expect(service.build('user', 'token', turn)).rejects.toThrow('down');
    expect(unified.recordReplyFailure).toHaveBeenCalledWith('user', 'session-1');
    expect(unified.recordReplyActive).not.toHaveBeenCalled();
    const legacy = make('LEGACY');
    await legacy.service.build('user', 'token', turn);
    expect(legacy.unified.recordReplyActive).not.toHaveBeenCalled();
    expect(legacy.unified.recordReplyFailure).not.toHaveBeenCalled();
  });

  it('ACTIVE accepts a Reading found by its words or its conversation that has no vector yet (the engine answers no rank, not offered)', async () => {
    const unranked = { similarity: null, meaning_rank: null, meaning_margin: null, meaning_offered: false };
    const { service } = make('ACTIVE', { unified: [
      unifiedRow('fresh', 1, { ...unranked, retrieval_stages: ['STRUCTURE'], structure_match: true } as Partial<UnifiedReadingContextRow>),
      unifiedRow('worded', 2, { ...unranked, retrieval_stages: ['WORDS'], word_hits: 2 } as Partial<UnifiedReadingContextRow>)] });
    const result = await service.build('user', 'token', turn);
    expect(JSON.stringify(result)).toContain('fresh');
    expect(JSON.stringify(result)).toContain('worded');
    // Offered by meaning with no rank, or ranked with no verdict, stays refused.
    for (const bad of [{ ...unranked, meaning_offered: true }, { meaning_offered: null }]) {
      const refused = make('ACTIVE', { unified: [unifiedRow('u', 1, bad as unknown as Partial<UnifiedReadingContextRow>)] });
      await expect(refused.service.build('user', 'token', turn)).rejects.toBeInstanceOf(HypothesisReasoningInvariantError);
    }
  });

  it('ACTIVE refuses a malformed unified page whole', async () => {
    for (const bad of [{ retrieval_rank: 2 }, { retrieval_stages: [] }, { retrieval_stages: ['TIME'] }, { retrieval_stages: ['GUESS'] }, { retrieval_stages: ['MEANING', 'MEANING'] },
      { word_hits: 1 }, { meaning_offered: false }, { meaning_rank: null }, { structure_match: true }, { similarity: Number.NaN }, { conversation_started_at: 'yesterday' }, { topic_name: '' }]) {
      const { service } = make('ACTIVE', { unified: [unifiedRow('u', 1, bad as Partial<UnifiedReadingContextRow>)] });
      await expect(service.build('user', 'token', turn)).rejects.toBeInstanceOf(HypothesisReasoningInvariantError);
    }
    const { service } = make('ACTIVE', { unified: Array.from({ length: 33 }, (_, i) => unifiedRow(`u${i}`, i + 1)) });
    await expect(service.build('user', 'token', turn)).rejects.toBeInstanceOf(HypothesisReasoningInvariantError);
  });

  it('without the turn: no mode read, the unchanged current list', async () => {
    const { hypotheses, unified, service } = make('ACTIVE');
    hypotheses.listActiveForUser.mockResolvedValue([hypothesis('a')]);
    await service.build('user', 'token');
    expect(unified.replyRetrievalMode).not.toHaveBeenCalled();
    expect(hypotheses.listUnifiedReadingContext).not.toHaveBeenCalled();
  });

  // ISR-01 ARC 1 G2 Closure (Final PO Decisions §3): the turn's query embedding is bound to the cognitive-analysis consent.
  // Not covered: no request, the meaning door is NOT_COVERED, and the reply's read goes on without it - never refused, and
  // never recorded as RETRIEVAL's failure (a refusal is not a technical failure: no automatic HELD).
  const PERSON = '55555555-5555-4555-8555-555555555555';
  const refusing = () => {
    const inner = fakeReadingEmbedder(768);
    return { inner, bound: bindReadingEmbedderToConsent(inner, () => ({ covered: async () => false })) };
  };

  it.each(['LEGACY', 'SHADOW'])('G2 §3 %s: not covered - no request, the present read without the meaning door; the reply goes on', async (mode) => {
    const { inner, bound } = refusing();
    const { hypotheses, service } = make(mode, {}, bound as never);
    const result = await runWithAiUsageAttribution({ userId: PERSON }, () => service.build('user', 'token', turn));
    if (result.coverageState !== 'AVAILABLE') throw new Error('expected AVAILABLE');
    expect(inner.calls).toBe(0);
    expect(hypotheses.listReadingContext.mock.calls[0][3]).toBeNull();
    expect(result.meaningDoor).toBe('NOT_COVERED');
    expect(result.context.hypotheses.length).toBeGreaterThan(0);
  });

  it('G2 §3 ACTIVE: three refused turns in a row read the unified retrieval without a query and record NO RETRIEVAL failure', async () => {
    const { inner, bound } = refusing();
    const { hypotheses, unified, service } = make('ACTIVE', {}, bound as never);
    for (let i = 0; i < 3; i += 1) {
      const result = await runWithAiUsageAttribution({ userId: PERSON }, () => service.build('user', 'token', turn));
      expect(result.coverageState).toBe('AVAILABLE');
    }
    expect(inner.calls).toBe(0);
    expect(hypotheses.listUnifiedReadingContext.mock.calls.map((call) => call[4])).toEqual([null, null, null]);
    expect(unified.recordReplyFailure).not.toHaveBeenCalled();
    expect(unified.recordReplyActive).toHaveBeenCalledTimes(3);
  });
});
