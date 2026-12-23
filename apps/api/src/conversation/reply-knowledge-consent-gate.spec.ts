// ISR-01 ARC 1 G2 Closure (Final PO Decisions §3, 2026-12-15): the reply's ANALYSED knowledge (Readings, Memories formed by
// analysis, retrieval results) reaches the reply provider ONLY when the cognitive-analysis consent in force names that
// provider - one gate at the one Personal request builder, handed to the knowledge supply, one coverage read per turn, checked before the reply request is built.
// Not covered: the reply still happens, without analysed knowledge; the person's explicit Memories are unaffected; nothing
// is recorded as a failure. Counting fakes only: the database answers are scripted, the reply provider is a recording fake.
import * as cognitionGate from '../cognition/cognition-gate.service';
import { CognitionGateService, replyKnowledgeTopics, type ReplyKnowledgeGate } from '../cognition/cognition-gate.service';
import { ProviderDisclosureGateService } from '../cognition/provider-disclosure.service';
import { capabilityStates } from '../capabilities/andeel-capability-catalogue';
import { BoundedForegroundIntelligenceGathererService } from '../intelligence-runtime/bounded-foreground-intelligence-gatherer.service';
import { InteractionPreferencesService } from '../interaction-preferences/interaction-preferences.service';
import type { InteractionPreferencesRepository } from '../interaction-preferences/interaction-preferences.repository';
import { HypothesisReasoningContextService } from '../hypothesis/hypothesis-reasoning-context.service';
import { MemoryRetrieverService } from '../memory/memory-retriever.service';
import type { MemoryRuntimeService } from '../memory/memory-runtime.service';
import type { MemoryRecord } from '../memory/memory.types';
import type { ModelRouter, ModelRouterRequest } from '../model-router/model-router.types';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import { LiveCallConversationBinding } from '../voice/call-turn/live-call-conversation.port';
import { LiveCallReplyService } from './live-call-reply.service';
import type { SafetyResponseGate } from './safety-response-gate.types';
import type { SupabaseDataApiService } from './supabase-data-api.service';
import type { PersonalReplyKnowledgeSupply } from './personal-reply-request.types';
import { knownInPlay, personalReplyRequest, readingItem, sentText, statedItem } from './testing/personal-reply-request.fixture';

const USER = '11111111-1111-4111-8111-111111111111';
const EXPLICIT = '55555555-5555-4555-8555-555555555555'; // the person's own "remember" command (0237: never analysis)
const ANALYSED = '66666666-6666-4666-8666-666666666666'; // formed by the background capture (0237: analysis-produced)
const EXPLICIT_TEXT = 'شغلي في التصميم EXPLICIT-MEMORY-MARK';
const ANALYSED_TEXT = 'شغلي في التصميم بيتعبني ANALYSED-MEMORY-MARK';
const READING_TEXT = 'READING-MARK the person links tiredness to the design work';

const memory = (id: string, content: string): MemoryRecord => ({
  id, user_id: USER, scope: 'USER', type: 'PERSONAL_FACT', content, source: 'USER_STATED', confidence: 0.5, importance: 0.5, status: 'ACTIVE',
  version: 1, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', expires_at: null, supersedes_memory_id: null, subject: 'SELF',
});
const reading = {
  coverageState: 'AVAILABLE' as const,
  context: {
    contractVersion: 1 as const, source: 'ANDEEL_HYPOTHESIS_REASONING_CONTEXT' as const, coverageState: 'AVAILABLE' as const, candidateHypothesisCount: 1,
    includedHypothesisCount: 1, truncated: false,
    hypotheses: [{ statement: READING_TEXT, type: 'CAUSAL' as const, domain: 'GENERAL' as const, scope: 'session', origin: 'SYSTEM_GENERATED' as const,
      status: 'ACTIVE' as const, hypothesisVersion: 1, currentlyEligibleSupportingEvidenceCount: 0, currentlyEligibleContradictingEvidenceCount: 0,
      assumptions: [], disconfirmingConditions: [], confidence: { state: 'NOT_EVALUATED_FOR_CURRENT_VERSION' as const, targetVersion: 1 } }],
  },
};

/**
 * The REAL Hypothesis service (its public build - where the gate decides - runs for real); only its database assembly is
 * replaced by the fixture, so no repository is composed.
 */
function hypothesisService(assembly: () => Promise<unknown>) {
  const service = new HypothesisReasoningContextService({} as never, {} as never, {} as never);
  const assemble = jest.spyOn(service as unknown as { assemble: () => Promise<unknown> }, 'assemble').mockImplementation(assembly);
  return { service, assemble };
}

/** The database, scripted: the cognitive consent in force names OPENAI only (the transition's answer, 0257). */
type Disclosure = 'AGREED' | 'NOT_AGREED' | 'PENDING' | 'DOWN';
function database(options: { coverage?: 'ANSWERS' | 'DOWN'; disclosure?: Disclosure } = {}) {
  const calls: string[] = [];
  const rpc = jest.fn(async (name: string, body: Record<string, unknown>) => {
    calls.push(name);
    // ISR-01 AI-01 (0265): the REPLY disclosure's answer, scripted.
    if (name === 'server_provider_disclosure_covered_v1') {
      if (options.disclosure === 'PENDING') return new Promise(() => undefined);
      if (options.disclosure === 'DOWN') throw new Error('database unavailable');
      return options.disclosure === 'AGREED';
    }
    if (name === 'server_cognitive_provider_covered_v1') {
      if (options.coverage === 'DOWN') throw new Error('database unavailable');
      return body.p_provider === 'OPENAI';
    }
    const ids = (body.p_subject_ids ?? body.p_memory_ids) as string[];
    if (name === 'server_cognition_read_filter_v1') return ids.map((subject_id) => ({ subject_id }));
    if (name === 'server_cognition_read_filter_not_analysis_v1') return ids.filter((id) => id !== ANALYSED).map((subject_id) => ({ subject_id }));
    throw new Error(`unexpected rpc ${name}`);
  });
  return { rpc, calls, count: (name: string) => calls.filter((call) => call === name).length };
}

function harness(options: { provider: 'openai' | 'deepseek'; gate?: boolean; coverage?: 'ANSWERS' | 'DOWN'; disclosure?: Disclosure }) {
  const db = database(options);
  const cognition = new CognitionGateService({ rpc: db.rpc } as never);
  jest.spyOn((cognition as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
  const runtime = {
    readPersonalKnowledgeSources: jest.fn().mockRejectedValue(new Error('picture unavailable')), // the CP2 selection serves the recall path
    listActiveForUser: jest.fn().mockResolvedValue([memory(EXPLICIT, EXPLICIT_TEXT), memory(ANALYSED, ANALYSED_TEXT)]),
    retrieveSemanticCandidates: jest.fn().mockResolvedValue([]),
    readHistoricalMemoryIds: jest.fn().mockResolvedValue(new Set()),
  } as unknown as MemoryRuntimeService;
  const correlation = new CorrelationService();
  const telemetry = new TelemetryService(correlation);
  const { service: hypotheses } = hypothesisService(async () => reading);
  // The REAL gated sources (the Memory read of 0260 / 0236 and the Reading context), each handed the turn's ONE answer the
  // builder launched. They decide what is supplied; this double only names the items, as the knowledge supply does.
  const retriever = new MemoryRetrieverService(runtime, cognition);
  const supply: PersonalReplyKnowledgeSupply = {
    supply: async ({ userId, accessToken, content, sessionId, role, covered }) => {
      const [memories, understanding] = await Promise.all([
        retriever.retrieve(userId, accessToken, content, covered), hypotheses.build(userId, accessToken, { sessionId, content, role }, covered),
      ]);
      const readings = 'context' in understanding ? understanding.context.hypotheses : [];
      return knownInPlay([...memories.map((row, i) => statedItem(`m${i + 1}`, row.content)), ...readings.map((row, i) => readingItem(`u${i + 1}`, row.statement))]);
    },
  };
  const requests: ModelRouterRequest[] = [];
  const router: ModelRouter = {
    generate: jest.fn(),
    stream: jest.fn(async (request: ModelRouterRequest, opts) => {
      requests.push(request);
      opts.onRelease('أهلًا. ', { performance: { language: 'ar-EG', directions: [], sensitive: false }, hints: [] });
      return { kind: 'COMPLETE' as const, text: 'أهلًا.', tail: '', performance: { language: 'ar-EG', directions: [], sensitive: false }, hints: [],
        intents: { action: null, preferences: [] } as never, routingMetadata: { path: 'FAST' as const }, usage: { inputTokens: 1, outputTokens: 1 } };
    }),
  };
  const dataApi = { request: jest.fn().mockResolvedValue([]) } as unknown as SupabaseDataApiService;
  const safety = { evaluate: jest.fn().mockReturnValue({ category: 'NONE', disposition: 'ALLOW' }) } as unknown as SafetyResponseGate;
  // This conversation's topic names (0253, through the capability read): topics are formed by analysis.
  const states = capabilityStates({ sharedInvitation: false, sharedBirth: false, replayCreation: true, voiceNotes: true, liveCall: true, introductions: false, publicEntry: false });
  const replyIntents = { readCapabilities: jest.fn().mockResolvedValue({ outcome: 'READ', capabilities: { states, topics: ['TOPIC-MARK'] } }), record: jest.fn() };
  const preferences = new InteractionPreferencesService({ read: jest.fn().mockResolvedValue([]) } as unknown as InteractionPreferencesRepository);
  const personalReply = personalReplyRequest({
    telemetry, correlation, knowledge: supply, cognition: options.gate === false ? null : cognition,
    continuity: { read: async () => ({ outcomes: [{ outcome: 'KEPT', what: 'OUTCOME-MARK' }] }) },
    disclosure: options.disclosure === undefined ? null : new ProviderDisclosureGateService({ rpc: db.rpc } as never),
  });
  const service = new LiveCallReplyService(new LiveCallConversationBinding(), dataApi, safety, preferences, personalReply, router, undefined, replyIntents as never);
  const reply = async () => {
    const previous = process.env.MODEL_PROVIDER;
    process.env.MODEL_PROVIDER = options.provider;
    try {
      return await service.reply({
        userId: USER, sessionId: '22222222-2222-4222-8222-222222222222', callId: '33333333-3333-4333-8333-333333333333', callTurnIndex: 2,
        userTurnId: '44444444-4444-4444-8444-444444444444', content: 'فاكر شغلي في التصميم؟', accessToken: 'token-a', signal: new AbortController().signal,
        storeSafety: async () => undefined, release: () => undefined,
      });
    } finally {
      if (previous === undefined) delete process.env.MODEL_PROVIDER; else process.env.MODEL_PROVIDER = previous;
    }
  };
  const prompt = () => JSON.stringify(requests[0]) + sentText(requests[0]!);
  return { reply, prompt, requests, db };
}

describe('ISR-01 G2 §3: the reply carries analysed knowledge only to a provider the cognitive-analysis consent names', () => {
  it('a DeepSeek reply provider, consent naming OPENAI only: no Reading, no analysed Memory - the explicit Memory stays, and the reply happens', async () => {
    const h = harness({ provider: 'deepseek' });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.requests).toHaveLength(1);
    expect(h.prompt()).not.toContain('READING-MARK');
    expect(h.prompt()).not.toContain('ANALYSED-MEMORY-MARK');
    expect(h.prompt()).toContain('EXPLICIT-MEMORY-MARK');
    expect(h.prompt()).not.toContain('TOPIC-MARK'); // the conversation's topic names are analysed knowledge too
    expect(h.prompt()).not.toContain('OUTCOME-MARK'); // and so is what the app kept
    // One coverage read for the whole turn (the topic names reuse the same answer), asked for the reply provider in use; the Memory read filter REPLACED (not joined) by 0260's; nothing
    // recorded as a failure (no automatic HELD can follow).
    expect(h.db.rpc).toHaveBeenCalledWith('server_cognitive_provider_covered_v1', { p_user_id: USER, p_provider: 'DEEPSEEK' });
    expect([h.db.count('server_cognitive_provider_covered_v1'), h.db.count('server_cognition_read_filter_not_analysis_v1'), h.db.count('server_cognition_read_filter_v1')])
      .toEqual([1, 1, 0]);
    expect(h.db.calls.filter((name) => /record|decision|failure/u.test(name))).toEqual([]);
  });

  it('an OpenAI reply provider (named by the consent): the Reading and both Memories are supplied, exactly as before', async () => {
    const h = harness({ provider: 'openai' });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.prompt()).toContain('READING-MARK');
    expect(h.prompt()).toContain('ANALYSED-MEMORY-MARK');
    expect(h.prompt()).toContain('EXPLICIT-MEMORY-MARK');
    expect(h.prompt()).toContain('TOPIC-MARK');
    expect(h.prompt()).toContain('OUTCOME-MARK');
    expect(h.db.rpc).toHaveBeenCalledWith('server_cognitive_provider_covered_v1', { p_user_id: USER, p_provider: 'OPENAI' });
    expect([h.db.count('server_cognitive_provider_covered_v1'), h.db.count('server_cognition_read_filter_not_analysis_v1')]).toEqual([1, 0]);
  });

  it('NEGATIVE CONTROL: with the gate not composed, the same DeepSeek reply carries the analysed knowledge into the provider\'s prompt', async () => {
    const h = harness({ provider: 'deepseek', gate: false });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.prompt()).toContain('READING-MARK');
    expect(h.prompt()).toContain('ANALYSED-MEMORY-MARK');
    expect(h.prompt()).toContain('TOPIC-MARK');
    expect(h.db.count('server_cognitive_provider_covered_v1')).toBe(0);
  });

  it('NEGATIVE CONTROL (topic names alone): without the topic gate the DeepSeek reply names the topic; the other sources stay gated', async () => {
    const bypass = jest.spyOn(cognitionGate, 'replyKnowledgeTopics').mockImplementation((topics) => topics);
    try {
      const h = harness({ provider: 'deepseek' });
      expect((await h.reply()).kind).toBe('COMPLETE');
      expect(h.prompt()).toContain('TOPIC-MARK');
      expect(h.prompt()).not.toContain('READING-MARK');
      expect(bypass).toHaveBeenCalled();
    } finally {
      bypass.mockRestore();
    }
  });

  it('fail-closed: an unanswerable coverage read supplies no analysed knowledge - the reply still happens with the explicit Memory', async () => {
    const h = harness({ provider: 'openai', coverage: 'DOWN' });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.prompt()).not.toContain('READING-MARK');
    expect(h.prompt()).not.toContain('ANALYSED-MEMORY-MARK');
    expect(h.prompt()).not.toContain('TOPIC-MARK');
    expect(h.prompt()).not.toContain('OUTCOME-MARK');
    expect(h.prompt()).toContain('EXPLICIT-MEMORY-MARK');
  });

  it('the topic gate reads the one answer of the turn without waiting: pending or no answer is not covered; yes is', async () => {
    const gate = (covered: boolean | 'PENDING'): ReplyKnowledgeGate => {
      const rpc = jest.fn(() => (covered === 'PENDING' ? new Promise(() => undefined) : Promise.resolve(covered)));
      return new CognitionGateService({ rpc } as never).replyKnowledgeGate(USER);
    };
    const previous = process.env.MODEL_PROVIDER;
    process.env.MODEL_PROVIDER = 'openai';
    let yes: ReplyKnowledgeGate; let no: ReplyKnowledgeGate; let pending: ReplyKnowledgeGate;
    try {
      yes = gate(true); no = gate(false); pending = gate('PENDING');
    } finally {
      if (previous === undefined) delete process.env.MODEL_PROVIDER; else process.env.MODEL_PROVIDER = previous;
    }
    await Promise.all([yes.answer, no.answer]);
    expect([replyKnowledgeTopics(['t'], yes), replyKnowledgeTopics(['t'], no), replyKnowledgeTopics(['t'], pending)]).toEqual([['t'], [], []]);
    expect(replyKnowledgeTopics(['t'], undefined)).toEqual(['t']); // no gate composed: unchanged
  });
});

describe('ISR-01 G2 §3: the gatherer\'s outcome when not covered', () => {
  const sources = (assembly: () => Promise<unknown>) => {
    const db = database();
    const cognition = new CognitionGateService({ rpc: db.rpc } as never);
    const retrieve = jest.fn().mockResolvedValue([]);
    const { service, assemble } = hypothesisService(assembly);
    const correlation = new CorrelationService();
    const gatherer = new BoundedForegroundIntelligenceGathererService({ retrieve } as never, service, correlation, new TelemetryService(correlation), cognition);
    return { gatherer, retrieve, assemble };
  };
  const withProvider = async <T>(provider: string, work: () => Promise<T>) => {
    const previous = process.env.MODEL_PROVIDER;
    process.env.MODEL_PROVIDER = provider;
    try { return await work(); } finally { if (previous === undefined) delete process.env.MODEL_PROVIDER; else process.env.MODEL_PROVIDER = previous; }
  };
  const input = { userId: USER, accessToken: 'token-a', content: 'كلمني عن الشغل', path: 'FAST' as const };

  it('the Hypothesis source answers the NOT_COVERED door (an empty context), never a failure; the Memory read receives the gate', async () => {
    const { gatherer, retrieve, assemble } = sources(async () => reading);
    const result = await withProvider('deepseek', () => gatherer.gather(input));
    expect(result.hypothesis).toEqual({ state: 'LEGITIMATE_EMPTY', value: { coverageState: 'EMPTY', candidateHypothesisCount: 0, meaningDoor: 'NOT_COVERED' } });
    expect(retrieve).toHaveBeenCalledWith(USER, 'token-a', input.content, expect.any(Promise));
    await expect(retrieve.mock.calls[0][3]).resolves.toBe(false);
    expect(assemble).toHaveBeenCalledTimes(1); // assembled beside the coverage read (no serial stage), then not supplied
    await expect(withProvider('openai', () => sources(async () => reading).gatherer.gather(input))).resolves.toMatchObject({ hypothesis: { state: 'AVAILABLE' } });
  });

  it('not covered, a failing Hypothesis read does not fail the turn (nothing of it would be supplied); covered, it still does', async () => {
    const failing = () => async () => { throw new Error('integrity'); };
    await expect(withProvider('deepseek', () => sources(failing()).gatherer.gather(input))).resolves.toMatchObject({ hypothesis: { state: 'LEGITIMATE_EMPTY' } });
    await expect(withProvider('openai', () => sources(failing()).gatherer.gather(input))).rejects.toThrow('integrity');
  });
});

// ISR-01 AI-01 (G2 Final Acceptance Directions, 2026-12-15; 0265): the live call's reply asks the REPLY disclosure - ONE read
// launched with the gather and read WITHOUT a new await before the request (d2's pattern). Not covered: PROVIDER_NOT_COVERED,
// no request; pending or no answer: a technical UNAVAILABLE (fail-closed). Independent of the cognitive-analysis consent.
describe('ISR-01 AI-01: the live call sends no reply request unless the REPLY disclosure in force names the provider', () => {
  it('not agreed: PROVIDER_NOT_COVERED (its own class, not a technical fault); no request is sent', async () => {
    const h = harness({ provider: 'deepseek', disclosure: 'NOT_AGREED' });
    expect(await h.reply()).toMatchObject({ kind: 'FAILED', failure: 'PROVIDER_NOT_COVERED' });
    expect(h.requests).toEqual([]);
    expect(h.db.rpc).toHaveBeenCalledWith('server_provider_disclosure_covered_v1', { p_user_id: USER, p_service: 'REPLY', p_provider: 'DEEPSEEK', p_world_id: null });
    expect(h.db.count('server_provider_disclosure_covered_v1')).toBe(1);
    expect(h.db.calls.filter((name) => /record|decision|failure/u.test(name))).toEqual([]);
  });

  it('INDEPENDENCE: agreed to the reply disclosure while the analysis consent does not name DeepSeek - the reply is sent (without analysed knowledge)', async () => {
    const h = harness({ provider: 'deepseek', disclosure: 'AGREED' });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.requests).toHaveLength(1);
    expect(h.prompt()).not.toContain('READING-MARK');
    expect(h.db.count('server_provider_disclosure_covered_v1')).toBe(1);
  });

  it('fail-closed without a new await: a pending read or no answer refuses as a technical UNAVAILABLE; no request is sent', async () => {
    for (const disclosure of ['PENDING', 'DOWN'] as const) {
      const h = harness({ provider: 'openai', disclosure });
      expect(await h.reply()).toMatchObject({ kind: 'FAILED', failure: 'UNAVAILABLE' });
      expect(h.requests).toEqual([]);
    }
  });

  it('NEGATIVE CONTROL: with the gate not composed, the reply of the same not-agreed person is sent', async () => {
    const h = harness({ provider: 'deepseek' });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.requests).toHaveLength(1);
    expect(h.db.count('server_provider_disclosure_covered_v1')).toBe(0);
  });
});
