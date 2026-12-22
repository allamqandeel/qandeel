import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { BoundedForegroundIntelligenceGathererService } from './bounded-foreground-intelligence-gatherer.service';
import { QIR_NON_HI_FOREGROUND_WAIT_BUDGET_MS } from './bounded-foreground-intelligence-gatherer.types';
import { MemoryRetrieverService } from '../memory/memory-retriever.service';
import { MemoryDataApiError } from '../memory/memory-data-api.service';
import { HypothesisReasoningContextService } from '../hypothesis/hypothesis-reasoning-context.service';
import { HypothesisReasoningInvariantError, type HypothesisReasoningContext, type HypothesisReasoningContextResult, type HypothesisReasoningItem } from '../hypothesis/hypothesis-reasoning-context.types';
import { RecommendationGroundingService } from '../recommendation/recommendation-grounding.service';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';

// QIR-003 focused gatherer proof. Every timing case runs on deterministic
// deferred promises and Jest fake timers - no wall-clock sleeps - and every
// classification case exercises the REAL classifier over the real service
// boundary types.
describe('BoundedForegroundIntelligenceGathererService (QIR-003)', () => {
  const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
  const memoryValue = [{ type: 'GOAL', content: 'Leave my job', source: 'USER_STATED' }] as const;
  const emptyHypothesis: HypothesisReasoningContextResult = { coverageState: 'EMPTY', candidateHypothesisCount: 0 };
  // QIR-003 Fix 01: the positive AVAILABLE fixture is a GENUINELY canonical
  // envelope - one included hypothesis and internally consistent counts - and
  // a dedicated test below proves the canonical downstream Recommendation
  // grounding validator accepts it, so this fixture can never silently drift
  // back into a malformed shape that only the gatherer's own validator likes.
  const availableHypothesisItem: HypothesisReasoningItem = {
    statement: 'statement', type: 'CAUSAL', domain: 'GENERAL', scope: 'session',
    origin: 'USER_PROPOSED', status: 'ACTIVE', hypothesisVersion: 1,
    currentlyEligibleSupportingEvidenceCount: 0, currentlyEligibleContradictingEvidenceCount: 0,
    assumptions: [], disconfirmingConditions: [],
    confidence: { state: 'NOT_EVALUATED_FOR_CURRENT_VERSION', targetVersion: 1 },
  };
  const canonicalAvailableContext: HypothesisReasoningContext = {
    contractVersion: 1, source: 'ANDEEL_HYPOTHESIS_REASONING_CONTEXT', coverageState: 'AVAILABLE',
    candidateHypothesisCount: 1, includedHypothesisCount: 1, truncated: false, hypotheses: [availableHypothesisItem],
  };
  const availableHypothesis: HypothesisReasoningContextResult = {
    coverageState: 'AVAILABLE',
    context: canonicalAvailableContext,
  };

  let memoryRetriever: jest.Mocked<MemoryRetrieverService>;
  let hypothesisContext: jest.Mocked<HypothesisReasoningContextService>;
  let correlation: CorrelationService;
  let telemetry: TelemetryService;
  let recordSource: jest.SpyInstance;
  let recordHypothesisContext: jest.SpyInstance;
  let gatherer: BoundedForegroundIntelligenceGathererService;

  const gather = (path: 'FAST' | 'DEEP' = 'FAST') =>
    gatherer.gather({ userId: 'user', accessToken: 'token', content: 'hello', path });

  beforeEach(() => {
    memoryRetriever = { retrieve: jest.fn().mockResolvedValue([]) } as unknown as jest.Mocked<MemoryRetrieverService>;
    hypothesisContext = { build: jest.fn().mockResolvedValue(emptyHypothesis) } as unknown as jest.Mocked<HypothesisReasoningContextService>;
    correlation = new CorrelationService();
    telemetry = new TelemetryService(correlation);
    recordSource = jest.spyOn(telemetry, 'recordForegroundIntelligenceSource');
    recordHypothesisContext = jest.spyOn(telemetry, 'recordHypothesisContext');
    gatherer = new BoundedForegroundIntelligenceGathererService(memoryRetriever, hypothesisContext, correlation, telemetry);
  });

  describe('ISR-01 Stage 4 (D2): the turn\'s one shared query', () => {
    const env = process.env.ISR_ACTIVE_KNOWLEDGE;
    afterEach(() => { if (env === undefined) delete process.env.ISR_ACTIVE_KNOWLEDGE; else process.env.ISR_ACTIVE_KNOWLEDGE = env; });
    const shared = { query: Promise.resolve(null), memoryIds: Promise.resolve(['memory-1']) };
    const withTurnKnowledge = (value: unknown) => {
      const turnKnowledge = jest.fn().mockReturnValue(value);
      (hypothesisContext as unknown as { turnKnowledge: jest.Mock }).turnKnowledge = turnKnowledge;
      return turnKnowledge;
    };
    const input = { userId: 'user', accessToken: 'token', content: 'hello', path: 'FAST' as const, sessionId: 'session-1' };
    const turn = { sessionId: 'session-1', content: 'hello', role: 'REPLY' };

    it('switched off: nothing is started and both reads are called exactly as before', async () => {
      delete process.env.ISR_ACTIVE_KNOWLEDGE;
      const turnKnowledge = withTurnKnowledge(shared);
      await gatherer.gather(input);
      expect(turnKnowledge).not.toHaveBeenCalled();
      expect(memoryRetriever.retrieve).toHaveBeenCalledWith('user', 'token', 'hello');
      expect(hypothesisContext.build).toHaveBeenCalledWith('user', 'token', turn);
    });

    it('switched on: started ONCE for the turn, and its one outcome handed to both reads (still launched together)', async () => {
      process.env.ISR_ACTIVE_KNOWLEDGE = 'on';
      const turnKnowledge = withTurnKnowledge(shared);
      await gatherer.gather(input);
      expect(turnKnowledge).toHaveBeenCalledTimes(1);
      expect(turnKnowledge).toHaveBeenCalledWith('user', turn);
      expect(memoryRetriever.retrieve).toHaveBeenCalledTimes(1);
      expect(memoryRetriever.retrieve).toHaveBeenCalledWith('user', 'token', 'hello', undefined, shared.memoryIds);
      expect(hypothesisContext.build).toHaveBeenCalledTimes(1);
      expect(hypothesisContext.build).toHaveBeenCalledWith('user', 'token', turn, undefined, shared.query);
    });

    it('switched on without a Session, or where the unified retrieval is not composed: exactly as before', async () => {
      process.env.ISR_ACTIVE_KNOWLEDGE = 'on';
      const turnKnowledge = withTurnKnowledge(undefined);
      await gatherer.gather({ userId: 'user', accessToken: 'token', content: 'hello', path: 'FAST' });
      expect(turnKnowledge).not.toHaveBeenCalled();
      expect(memoryRetriever.retrieve).toHaveBeenLastCalledWith('user', 'token', 'hello');
      await gatherer.gather(input);
      expect(turnKnowledge).toHaveBeenCalledTimes(1);
      expect(memoryRetriever.retrieve).toHaveBeenLastCalledWith('user', 'token', 'hello');
      expect(hypothesisContext.build).toHaveBeenLastCalledWith('user', 'token', turn);
    });
  });

  describe('concurrent launch (no serial Memory -> Hypothesis stage)', () => {
    // CTKL-01 (D-CTKL-04): a caller that names its conversation grounds the Hypothesis read in this turn; one read still.
    it('grounds the one Hypothesis read in the turn when the conversation is named', async () => {
      await gatherer.gather({ userId: 'user', accessToken: 'token', content: 'hello', path: 'FAST', sessionId: 'session-1' });
      expect(hypothesisContext.build).toHaveBeenCalledTimes(1);
      // CTKL-01 (0215): with the role whose token budget the context is built under - the reply's unless the caller names one.
      expect(hypothesisContext.build).toHaveBeenCalledWith('user', 'token', { sessionId: 'session-1', content: 'hello', role: 'REPLY' });
      await gatherer.gather({ userId: 'user', accessToken: 'token', content: 'hello', path: 'FAST', sessionId: 'session-1', knowledgeRole: 'LIVE_CALL' });
      expect(hypothesisContext.build).toHaveBeenLastCalledWith('user', 'token', { sessionId: 'session-1', content: 'hello', role: 'LIVE_CALL' });
      // D-CTKL-05: the person's zone, when the caller has one, is handed on as the turn's clock; absent, no key at all.
      expect(Object.keys(hypothesisContext.build.mock.calls[1][2] as object)).not.toContain('timeZone');
      await gatherer.gather({ userId: 'user', accessToken: 'token', content: 'hello', path: 'FAST', sessionId: 'session-1', timeZone: 'Africa/Cairo' });
      expect(hypothesisContext.build).toHaveBeenLastCalledWith('user', 'token', { sessionId: 'session-1', content: 'hello', role: 'REPLY', timeZone: 'Africa/Cairo' });
    });

    it('launches BOTH source reads synchronously before either settles, and never re-issues either read', async () => {
      const memory = deferred<never[]>();
      const hypothesis = deferred<HypothesisReasoningContextResult>();
      memoryRetriever.retrieve.mockReturnValue(memory.promise);
      hypothesisContext.build.mockReturnValue(hypothesis.promise);
      const pending = gather();
      // Drain only microtasks: no deferred has been resolved, yet both reads
      // have already been issued - Hypothesis never waits behind Memory.
      await Promise.resolve(); await Promise.resolve();
      expect(memoryRetriever.retrieve).toHaveBeenCalledTimes(1);
      expect(memoryRetriever.retrieve).toHaveBeenCalledWith('user', 'token', 'hello');
      expect(hypothesisContext.build).toHaveBeenCalledTimes(1);
      expect(hypothesisContext.build).toHaveBeenCalledWith('user', 'token', undefined);
      hypothesis.resolve(emptyHypothesis);
      memory.resolve([]);
      await expect(pending).resolves.toEqual({ memory: { state: 'LEGITIMATE_EMPTY' }, hypothesis: { state: 'LEGITIMATE_EMPTY', value: emptyHypothesis } });
      expect(memoryRetriever.retrieve).toHaveBeenCalledTimes(1);
      expect(hypothesisContext.build).toHaveBeenCalledTimes(1);
    });

    it('settles at the slower source, not their sum: Hypothesis may finish first and Memory later', async () => {
      const memory = deferred<typeof memoryValue>();
      memoryRetriever.retrieve.mockReturnValue(memory.promise as never);
      hypothesisContext.build.mockResolvedValue(availableHypothesis);
      const settled = jest.fn();
      const pending = gather().then((result) => { settled(); return result; });
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
      expect(settled).not.toHaveBeenCalled();
      memory.resolve(memoryValue);
      await expect(pending).resolves.toEqual({
        memory: { state: 'AVAILABLE', value: memoryValue },
        hypothesis: { state: 'AVAILABLE', value: availableHypothesis },
      });
    });
  });

  describe('Memory outcome classification', () => {
    it('classifies a successful zero-memory selection (cue gate off or zero selected) as LEGITIMATE_EMPTY', async () => {
      memoryRetriever.retrieve.mockResolvedValue([]);
      const { memory } = await gather();
      expect(memory).toEqual({ state: 'LEGITIMATE_EMPTY' });
      expect(recordSource).toHaveBeenCalledWith('MEMORY', 'LEGITIMATE_EMPTY', 'FAST');
    });

    it('classifies a successful non-empty selection as AVAILABLE carrying the exact retrieved value', async () => {
      memoryRetriever.retrieve.mockResolvedValue(memoryValue as never);
      const { memory } = await gather();
      expect(memory.state).toBe('AVAILABLE');
      expect(memory.state === 'AVAILABLE' && memory.value).toBe(memoryValue);
      expect(recordSource).toHaveBeenCalledWith('MEMORY', 'AVAILABLE', 'FAST');
    });

    it('classifies a ServiceUnavailableException from the canonical transport/configuration path as OPTIONAL_AVAILABILITY_FAILURE', async () => {
      memoryRetriever.retrieve.mockRejectedValue(new ServiceUnavailableException('Memory persistence is unavailable.'));
      const { memory } = await gather();
      expect(memory).toEqual({ state: 'OPTIONAL_AVAILABILITY_FAILURE' });
      expect(recordSource).toHaveBeenCalledWith('MEMORY', 'OPTIONAL_AVAILABILITY_FAILURE', 'FAST');
    });

    it.each([408, 429, 500, 503, 599])('classifies MemoryDataApiError status %s as OPTIONAL_AVAILABILITY_FAILURE', async (status) => {
      memoryRetriever.retrieve.mockRejectedValue(new MemoryDataApiError(status));
      const { memory } = await gather();
      expect(memory).toEqual({ state: 'OPTIONAL_AVAILABILITY_FAILURE' });
    });

    it.each([400, 401, 403, 404, 409, 422])('fails CLOSED on MemoryDataApiError status %s with the original error', async (status) => {
      const error = new MemoryDataApiError(status);
      memoryRetriever.retrieve.mockRejectedValue(error);
      await expect(gather()).rejects.toBe(error);
      expect(recordSource).toHaveBeenCalledWith('MEMORY', 'HARD_FAILURE', 'FAST');
    });

    it('fails CLOSED on an unexpected error type with the original error - the default is hard fail', async () => {
      const error = new ForbiddenException('not an approved availability failure');
      memoryRetriever.retrieve.mockRejectedValue(error);
      await expect(gather()).rejects.toBe(error);
    });

    it('keeps a valid selection AVAILABLE when the optional source field is absent', async () => {
      const withoutSource = [{ type: 'GOAL', content: 'Leave my job' }];
      memoryRetriever.retrieve.mockResolvedValue(withoutSource as never);
      const { memory } = await gather();
      expect(memory.state).toBe('AVAILABLE');
      expect(memory.state === 'AVAILABLE' && memory.value).toBe(withoutSource);
    });

    // QIR-003 Fix 01 regression matrix: the successful Memory boundary is
    // TOTAL over runtime values. A malformed successful value can never be
    // classified AVAILABLE and can never emit AVAILABLE telemetry - it fails
    // closed exactly like an unexpected error, before provider-envelope
    // assembly could observe it.
    it.each([
      ['a non-array result', { not: 'an array' }],
      ['an array containing null', [null]],
      ['an array containing a numeric primitive', [42]],
      ['an array containing a string primitive', ['GOAL']],
      ['an array containing a nested array item', [['GOAL', 'content']]],
      ['an item missing every required field', [{}]],
      ['an item with a non-string required type field', [{ type: 7, content: 'x' }]],
      ['an item with a non-string required content field', [{ type: 'GOAL', content: null, source: 'USER_STATED' }]],
      ['an item with a malformed optional source field', [{ type: 'GOAL', content: 'x', source: 7 }]],
      ['a valid item followed by a malformed one', [{ type: 'GOAL', content: 'x', source: 'USER_STATED' }, { type: 'GOAL' }]],
    ])('fails CLOSED on a malformed successful Memory value (%s) instead of classifying it AVAILABLE', async (_label, malformed) => {
      memoryRetriever.retrieve.mockResolvedValue(malformed as never);
      await expect(gather()).rejects.toThrow('QIR_FOREGROUND_INTELLIGENCE_MALFORMED_RESULT');
      expect(recordSource).toHaveBeenCalledWith('MEMORY', 'HARD_FAILURE', 'FAST');
      expect(recordSource).not.toHaveBeenCalledWith('MEMORY', 'AVAILABLE', 'FAST');
    });
  });

  describe('Hypothesis outcome classification', () => {
    it('classifies the canonical EMPTY coverage result as LEGITIMATE_EMPTY carrying the exact result', async () => {
      hypothesisContext.build.mockResolvedValue(emptyHypothesis);
      const { hypothesis } = await gather();
      expect(hypothesis.state).toBe('LEGITIMATE_EMPTY');
      expect(hypothesis.state === 'LEGITIMATE_EMPTY' && hypothesis.value).toBe(emptyHypothesis);
      expect(recordSource).toHaveBeenCalledWith('HYPOTHESIS', 'LEGITIMATE_EMPTY', 'FAST');
    });

    it('classifies the canonical AVAILABLE result as AVAILABLE carrying the exact result', async () => {
      hypothesisContext.build.mockResolvedValue(availableHypothesis);
      const { hypothesis } = await gather();
      expect(hypothesis.state).toBe('AVAILABLE');
      expect(hypothesis.state === 'AVAILABLE' && hypothesis.value).toBe(availableHypothesis);
      expect(recordSource).toHaveBeenCalledWith('HYPOTHESIS', 'AVAILABLE', 'FAST');
    });

    it('uses a positive AVAILABLE fixture the canonical Recommendation grounding validator genuinely accepts', () => {
      // Anti-collusion control for QIR-003 Fix 01: the fixture the boundary
      // tests treat as valid must be canonical by the DOWNSTREAM authority's
      // own deep validation, not merely by the gatherer's envelope validator.
      const grounded = new RecommendationGroundingService().ground(availableHypothesis);
      expect(grounded.coverageState).toBe('AVAILABLE');
    });

    it('classifies approved transport availability failures as OPTIONAL_AVAILABILITY_FAILURE', async () => {
      hypothesisContext.build.mockRejectedValue(new ServiceUnavailableException('Memory persistence is not configured.'));
      expect((await gather()).hypothesis).toEqual({ state: 'OPTIONAL_AVAILABILITY_FAILURE' });
      hypothesisContext.build.mockRejectedValue(new MemoryDataApiError(429));
      expect((await gather()).hypothesis).toEqual({ state: 'OPTIONAL_AVAILABILITY_FAILURE' });
      expect(recordHypothesisContext).not.toHaveBeenCalled();
    });

    it('fails CLOSED on HypothesisReasoningInvariantError and records the pre-existing rejected outcome', async () => {
      const error = new HypothesisReasoningInvariantError();
      hypothesisContext.build.mockRejectedValue(error);
      await expect(gather()).rejects.toBe(error);
      expect(recordSource).toHaveBeenCalledWith('HYPOTHESIS', 'HARD_FAILURE', 'FAST');
      expect(recordHypothesisContext).toHaveBeenCalledTimes(1);
      expect(recordHypothesisContext).toHaveBeenCalledWith('rejected', 'FAST');
    });

    it('fails CLOSED on an unexpected error and records the pre-existing failed outcome', async () => {
      const error = new Error('private query failure');
      hypothesisContext.build.mockRejectedValue(error);
      await expect(gather()).rejects.toBe(error);
      expect(recordHypothesisContext).toHaveBeenCalledTimes(1);
      expect(recordHypothesisContext).toHaveBeenCalledWith('failed', 'FAST');
    });

    it.each([401, 403])('fails CLOSED on MemoryDataApiError status %s from the Hypothesis read', async (status) => {
      const error = new MemoryDataApiError(status);
      hypothesisContext.build.mockRejectedValue(error);
      await expect(gather()).rejects.toBe(error);
    });

    // QIR-003 Fix 01 regression matrix: an AVAILABLE classification requires
    // the full canonical envelope - identity AND cross-field consistency. A
    // malformed successful value (including the exact shape the original
    // review fixture had: AVAILABLE with an empty hypotheses list) can never
    // be classified AVAILABLE, can never emit AVAILABLE telemetry, and is
    // never converted into a fabricated EMPTY: it fails closed.
    it.each([
      ['a null result', null],
      ['a non-object result', 'EMPTY'],
      ['an unknown coverage state', { coverageState: 'PARTIAL' }],
      ['EMPTY with a nonzero candidate count', { coverageState: 'EMPTY', candidateHypothesisCount: 2 }],
      ['AVAILABLE without a context object', { coverageState: 'AVAILABLE' }],
      ['AVAILABLE with mismatched inner coverage', { coverageState: 'AVAILABLE', context: { coverageState: 'EMPTY' } }],
      ['AVAILABLE with an empty hypotheses list', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, hypotheses: [], includedHypothesisCount: 0, candidateHypothesisCount: 0 } }],
      ['AVAILABLE with an empty list still claiming an included count', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, hypotheses: [] } }],
      ['AVAILABLE whose includedHypothesisCount does not match the list length', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, includedHypothesisCount: 2 } }],
      ['AVAILABLE whose candidate count is below the included count', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, candidateHypothesisCount: 0 } }],
      ['AVAILABLE claiming truncation while nothing was truncated', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, truncated: true } }],
      ['AVAILABLE hiding truncation behind a larger candidate count', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, candidateHypothesisCount: 3 } }],
      ['AVAILABLE with a non-integer candidate count', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, candidateHypothesisCount: 1.5 } }],
      ['AVAILABLE with a foreign source identity', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, source: 'SOMEWHERE_ELSE' } }],
      ['AVAILABLE with a wrong contract version', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, contractVersion: 2 } }],
      ['AVAILABLE with a null hypothesis item', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, hypotheses: [null] } }],
      ['AVAILABLE with a primitive hypothesis item', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, hypotheses: ['statement'] } }],
      ['AVAILABLE with a non-boolean truncated flag', { coverageState: 'AVAILABLE', context: { ...canonicalAvailableContext, truncated: 'false' } }],
    ])('fails CLOSED on a malformed Hypothesis result (%s) - never AVAILABLE, never a fabricated EMPTY', async (_label, malformed) => {
      hypothesisContext.build.mockResolvedValue(malformed as never);
      await expect(gather()).rejects.toThrow('QIR_FOREGROUND_INTELLIGENCE_MALFORMED_RESULT');
      expect(recordSource).toHaveBeenCalledWith('HYPOTHESIS', 'HARD_FAILURE', 'FAST');
      expect(recordSource).not.toHaveBeenCalledWith('HYPOTHESIS', 'AVAILABLE', 'FAST');
      expect(recordSource).not.toHaveBeenCalledWith('HYPOTHESIS', 'LEGITIMATE_EMPTY', 'FAST');
    });
  });

  describe('ONE shared 5000 ms foreground deadline', () => {
    it('expires a still-pending source at exactly the shared deadline - not one tick before', async () => {
      jest.useFakeTimers();
      try {
        memoryRetriever.retrieve.mockReturnValue(new Promise(() => undefined));
        hypothesisContext.build.mockResolvedValue(emptyHypothesis);
        const settled = jest.fn();
        const pending = gather().then((result) => { settled(); return result; });
        await jest.advanceTimersByTimeAsync(QIR_NON_HI_FOREGROUND_WAIT_BUDGET_MS - 1);
        expect(settled).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1);
        await expect(pending).resolves.toEqual({
          memory: { state: 'FOREGROUND_BUDGET_EXPIRY' },
          hypothesis: { state: 'LEGITIMATE_EMPTY', value: emptyHypothesis },
        });
        expect(recordSource).toHaveBeenCalledWith('MEMORY', 'FOREGROUND_BUDGET_EXPIRY', 'FAST');
      } finally { jest.useRealTimers(); }
    });

    it('lets Hypothesis succeed while Memory expires on the same shared deadline', async () => {
      jest.useFakeTimers();
      try {
        const hypothesis = deferred<HypothesisReasoningContextResult>();
        memoryRetriever.retrieve.mockReturnValue(new Promise(() => undefined));
        hypothesisContext.build.mockReturnValue(hypothesis.promise);
        const pending = gather();
        await jest.advanceTimersByTimeAsync(4000);
        hypothesis.resolve(availableHypothesis);
        await jest.advanceTimersByTimeAsync(1000);
        await expect(pending).resolves.toEqual({
          memory: { state: 'FOREGROUND_BUDGET_EXPIRY' },
          hypothesis: { state: 'AVAILABLE', value: availableHypothesis },
        });
      } finally { jest.useRealTimers(); }
    });

    it('lets Memory succeed while Hypothesis expires on the same shared deadline', async () => {
      jest.useFakeTimers();
      try {
        const memory = deferred<typeof memoryValue>();
        memoryRetriever.retrieve.mockReturnValue(memory.promise as never);
        hypothesisContext.build.mockReturnValue(new Promise(() => undefined));
        const pending = gather();
        await jest.advanceTimersByTimeAsync(2500);
        memory.resolve(memoryValue);
        await jest.advanceTimersByTimeAsync(2500);
        await expect(pending).resolves.toEqual({
          memory: { state: 'AVAILABLE', value: memoryValue },
          hypothesis: { state: 'FOREGROUND_BUDGET_EXPIRY' },
        });
        expect(recordSource).toHaveBeenCalledWith('HYPOTHESIS', 'FOREGROUND_BUDGET_EXPIRY', 'FAST');
      } finally { jest.useRealTimers(); }
    });

    it('expires BOTH sources together at the one shared deadline', async () => {
      jest.useFakeTimers();
      try {
        memoryRetriever.retrieve.mockReturnValue(new Promise(() => undefined));
        hypothesisContext.build.mockReturnValue(new Promise(() => undefined));
        const pending = gather();
        await jest.advanceTimersByTimeAsync(QIR_NON_HI_FOREGROUND_WAIT_BUDGET_MS);
        await expect(pending).resolves.toEqual({
          memory: { state: 'FOREGROUND_BUDGET_EXPIRY' },
          hypothesis: { state: 'FOREGROUND_BUDGET_EXPIRY' },
        });
      } finally { jest.useRealTimers(); }
    });

    it('never grants a second window: a source settling late in the window does NOT restart 5000 ms for the other', async () => {
      jest.useFakeTimers();
      try {
        const memory = deferred<never[]>();
        memoryRetriever.retrieve.mockReturnValue(memory.promise);
        hypothesisContext.build.mockReturnValue(new Promise(() => undefined));
        const pending = gather();
        await jest.advanceTimersByTimeAsync(4999);
        memory.resolve([]);
        // ONE tick later the ORIGINAL absolute deadline fires: the pending
        // Hypothesis expires at 5000, never at 4999 + 5000.
        await jest.advanceTimersByTimeAsync(1);
        await expect(pending).resolves.toEqual({
          memory: { state: 'LEGITIMATE_EMPTY' },
          hypothesis: { state: 'FOREGROUND_BUDGET_EXPIRY' },
        });
      } finally { jest.useRealTimers(); }
    });

    it('creates exactly ONE timer per gather and clears it when both sources settle fast (no timer leak)', async () => {
      jest.useFakeTimers();
      try {
        const pending = gather();
        expect(jest.getTimerCount()).toBe(1);
        await expect(pending).resolves.toEqual({
          memory: { state: 'LEGITIMATE_EMPTY' },
          hypothesis: { state: 'LEGITIMATE_EMPTY', value: emptyHypothesis },
        });
        expect(jest.getTimerCount()).toBe(0);
      } finally { jest.useRealTimers(); }
    });

    it('discards a late fulfillment: the expired outcome is immutable and no metric is re-emitted', async () => {
      jest.useFakeTimers();
      try {
        const memory = deferred<typeof memoryValue>();
        memoryRetriever.retrieve.mockReturnValue(memory.promise as never);
        const pending = gather();
        await jest.advanceTimersByTimeAsync(QIR_NON_HI_FOREGROUND_WAIT_BUDGET_MS);
        const result = await pending;
        expect(result.memory).toEqual({ state: 'FOREGROUND_BUDGET_EXPIRY' });
        const memoryEmissions = () => recordSource.mock.calls.filter(([source]) => source === 'MEMORY');
        expect(memoryEmissions()).toEqual([['MEMORY', 'FOREGROUND_BUDGET_EXPIRY', 'FAST']]);
        memory.resolve(memoryValue);
        await jest.advanceTimersByTimeAsync(0);
        expect(result.memory).toEqual({ state: 'FOREGROUND_BUDGET_EXPIRY' });
        expect(memoryEmissions()).toEqual([['MEMORY', 'FOREGROUND_BUDGET_EXPIRY', 'FAST']]);
      } finally { jest.useRealTimers(); }
    });

    it('absorbs a late rejection after expiry: handlers stay attached and nothing becomes unhandled', async () => {
      jest.useFakeTimers();
      try {
        const hypothesis = deferred<HypothesisReasoningContextResult>();
        hypothesisContext.build.mockReturnValue(hypothesis.promise);
        const pending = gather();
        await jest.advanceTimersByTimeAsync(QIR_NON_HI_FOREGROUND_WAIT_BUDGET_MS);
        const result = await pending;
        expect(result.hypothesis).toEqual({ state: 'FOREGROUND_BUDGET_EXPIRY' });
        hypothesis.reject(new HypothesisReasoningInvariantError());
        await jest.advanceTimersByTimeAsync(0);
        expect(result.hypothesis).toEqual({ state: 'FOREGROUND_BUDGET_EXPIRY' });
        // The late hard failure is DISCARDED for this turn: no HARD_FAILURE
        // metric and no rejected/failed hypothesis-context outcome after the
        // deadline already classified this source as expired.
        expect(recordSource.mock.calls.filter(([source]) => source === 'HYPOTHESIS'))
          .toEqual([['HYPOTHESIS', 'FOREGROUND_BUDGET_EXPIRY', 'FAST']]);
        expect(recordHypothesisContext).not.toHaveBeenCalled();
      } finally { jest.useRealTimers(); }
    });

    it('fails fast on a hard failure while the other source is still pending, keeping its handlers attached', async () => {
      jest.useFakeTimers();
      try {
        const memory = deferred<never[]>();
        memoryRetriever.retrieve.mockReturnValue(memory.promise);
        const error = new HypothesisReasoningInvariantError();
        hypothesisContext.build.mockRejectedValue(error);
        await expect(gather()).rejects.toBe(error);
        // The still-pending Memory read settles later and is safely absorbed.
        memory.reject(new Error('late private memory failure'));
        await jest.advanceTimersByTimeAsync(0);
        await jest.advanceTimersByTimeAsync(QIR_NON_HI_FOREGROUND_WAIT_BUDGET_MS);
        expect(jest.getTimerCount()).toBe(0);
      } finally { jest.useRealTimers(); }
    });
  });

  describe('bounded fail-soft telemetry', () => {
    it('emits exactly one outcome per source per gather with the DEEP processing path when routed DEEP', async () => {
      memoryRetriever.retrieve.mockResolvedValue(memoryValue as never);
      hypothesisContext.build.mockResolvedValue(availableHypothesis);
      await gather('DEEP');
      expect(recordSource).toHaveBeenCalledTimes(2);
      expect(recordSource).toHaveBeenCalledWith('MEMORY', 'AVAILABLE', 'DEEP');
      expect(recordSource).toHaveBeenCalledWith('HYPOTHESIS', 'AVAILABLE', 'DEEP');
    });

    it('never lets a throwing telemetry sink alter a gather outcome (fail-soft)', async () => {
      recordSource.mockImplementation(() => { throw new Error('telemetry sink down'); });
      recordHypothesisContext.mockImplementation(() => { throw new Error('telemetry sink down'); });
      memoryRetriever.retrieve.mockResolvedValue(memoryValue as never);
      hypothesisContext.build.mockResolvedValue(availableHypothesis);
      await expect(gather()).resolves.toEqual({
        memory: { state: 'AVAILABLE', value: memoryValue },
        hypothesis: { state: 'AVAILABLE', value: availableHypothesis },
      });
      const error = new HypothesisReasoningInvariantError();
      hypothesisContext.build.mockRejectedValue(error);
      await expect(gather()).rejects.toBe(error);
    });

    it('runs both reads inside their pre-existing engine spans under correlation', async () => {
      const withEngine = jest.spyOn(telemetry, 'withEngine');
      await correlation.runRequest(() => gather());
      const engines = withEngine.mock.calls.map(([name]) => name);
      expect(engines).toContain('memory_retrieval');
      expect(engines).toContain('hypothesis_context');
    });
  });
});
