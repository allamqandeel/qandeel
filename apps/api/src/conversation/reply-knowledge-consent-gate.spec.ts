// ISR-01 ARC 1 G2 Closure (Final PO Decisions §3, 2026-12-15): the reply's ANALYSED knowledge (Readings, Memories formed by
// analysis, retrieval results) reaches the reply provider ONLY when the cognitive-analysis consent in force names that
// provider - one gate at the one Personal request builder, handed to the knowledge supply, one coverage read per turn, checked before the reply request is built.
// Not covered: the reply still happens, without analysed knowledge; the person's explicit Memories are unaffected; nothing
// is recorded as a failure. RE-PINNED by Stage 5 (CA-S5-07): the REAL knowledge supply (PersonalReplyKnowledgeService through its
// adapter) over the one read (0292), which answers by p_covered (database/verify-migration-0292.mjs). Counting fakes only: the database answers are scripted, the reply provider is a recording fake.
import * as cognitionGate from '../cognition/cognition-gate.service';
import { CognitionGateService, replyKnowledgeTopics, type ReplyKnowledgeGate } from '../cognition/cognition-gate.service';
import { ProviderDisclosureGateService } from '../cognition/provider-disclosure.service';
import { capabilityStates } from '../capabilities/andeel-capability-catalogue';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import { InteractionPreferencesService } from '../interaction-preferences/interaction-preferences.service';
import type { InteractionPreferencesRepository } from '../interaction-preferences/interaction-preferences.repository';
import type { UnifiedRetrievalService } from '../hypothesis/unified-retrieval.service';
import { PersonalReplyKnowledgeService } from '../memory/personal-reply-knowledge.service';
import type { ModelRouter, ModelRouterRequest } from '../model-router/model-router.types';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import { LiveCallConversationBinding } from '../voice/call-turn/live-call-conversation.port';
import { LiveCallReplyService } from './live-call-reply.service';
import type { SafetyResponseGate } from './safety-response-gate.types';
import { DataApiError, type SupabaseDataApiService } from './supabase-data-api.service';
import { PersonalReplyKnowledgeAdapter } from './personal-reply-knowledge.adapter';
import type { PersonalReplyKnowledgeSupply } from './personal-reply-request.types';
import { personalReplyRequest, sentText } from './testing/personal-reply-request.fixture';

const USER = '11111111-1111-4111-8111-111111111111';
const EXPLICIT = '55555555-5555-4555-8555-555555555555'; // the person's own "remember" command (0237: never analysis)
const ANALYSED = '66666666-6666-4666-8666-666666666666'; // formed by the background capture (0237: analysis-produced)
const EXPLICIT_TEXT = 'شغلي في التصميم EXPLICIT-MEMORY-MARK';
const ANALYSED_TEXT = 'شغلي في التصميم بيتعبني ANALYSED-MEMORY-MARK';
const READING = '77777777-7777-4777-8777-777777777777';
const READING_TEXT = 'READING-MARK the person links tiredness to the design work';

/** The one knowledge read as 0292 answers it: a provider the consent does not name receives no Reading and no Memory formed by analysis. */
const knowledgeRead = (covered: boolean) => {
  const item = (id: string, content: string) => ({
    id, v: '1', content, source: 'USER_STATED', subject: 'SELF', temporal: 'CURRENT', ended: false, setAside: false, awaited: false, lastStatedAt: '2026-12-01T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z', expiresAt: null, personName: null, personRelation: null, confirmed: false, mates: [], saidIn: null,
  });
  const memories = covered ? [EXPLICIT, ANALYSED] : [EXPLICIT];
  return {
    state: 'ANSWERED', organized: true, search: covered ? 'HYBRID' : 'WORDS', version: 'v1', picture: [], core: [], unjudged: [], found: memories, nearest: [], retained: [], replaced: [],
    readings: covered ? [{ id: READING, v: '1', statement: READING_TEXT, formedAt: '2026-12-02T00:00:00.000Z', opened: false, contested: false, basisChanged: false, rests: [] }] : [],
    foundReadings: covered ? [READING] : [], keys: [], bundles: [],
    items: memories.map((id) => item(id, id === EXPLICIT ? EXPLICIT_TEXT : ANALYSED_TEXT)),
  };
};
const QUERY = { state: 'QUERIED', query: { embedding: [0.1, 0.2], model: 'm', dimensions: 768 } };
const services: PersonalReplyKnowledgeService[] = [];
afterEach(() => { services.splice(0).forEach((service) => service.onModuleDestroy()); });
/** The REAL supply of the product: the conversation's knowledge service behind the one adapter. */
function realSupply(rpc: jest.Mock) {
  const service = new PersonalReplyKnowledgeService({ rpc } as never);
  jest.spyOn((service as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
  services.push(service);
  return new PersonalReplyKnowledgeAdapter(service, { queryFor: jest.fn(async () => QUERY) } as unknown as UnifiedRetrievalService);
}

/** The database, scripted: the cognitive consent in force names OPENAI only (the transition's answer, 0257). */
type Disclosure = 'AGREED' | 'NOT_AGREED' | 'PENDING' | 'LATE' | 'DOWN';
function database(options: { coverage?: 'ANSWERS' | 'DOWN'; disclosure?: Disclosure; knowledge?: 'ANSWERS' | 'DOWN' | 'REFUSED' } = {}) {
  const calls: string[] = [];
  const rpc = jest.fn(async (name: string, body: Record<string, unknown>) => {
    calls.push(name);
    // ISR-01 AI-01 (0265): the REPLY disclosure's answer, scripted.
    if (name === 'server_provider_disclosure_covered_v1') {
      if (options.disclosure === 'LATE') return new Promise((resolve) => { setTimeout(() => resolve(true), 60); });
      if (options.disclosure === 'PENDING') return new Promise(() => undefined);
      if (options.disclosure === 'DOWN') throw new Error('database unavailable');
      return options.disclosure === 'AGREED';
    }
    // INTEL-52 (0312): the same answer, with where the consent stands.
    if (name === 'server_reply_permission_v1') {
      if (options.coverage === 'DOWN') throw new Error('database unavailable');
      return { covered: body.p_provider === 'OPENAI', state: 'GRANTED_CURRENT', justWithdrawn: false };
    }
    if (name === 'server_personal_reply_knowledge_v1') {
      if (options.knowledge === 'DOWN') throw new DataApiError(503);
      if (options.knowledge === 'REFUSED') throw new DataApiError(403);
      return knowledgeRead(body.p_covered === true);
    }
    // The searched turn's own content-free record (0245), covered turns only.
    if (/^server_record_/u.test(name)) return null;
    throw new Error(`unexpected rpc ${name}`);
  });
  const knowledgeReads = () => rpc.mock.calls.filter(([name]) => name === 'server_personal_reply_knowledge_v1').map(([, body]) => body);
  return { rpc, calls, knowledgeReads, count: (name: string) => calls.filter((call) => call === name).length };
}

function harness(options: { provider: 'openai' | 'deepseek'; gate?: boolean; ignoresGate?: boolean; coverage?: 'ANSWERS' | 'DOWN'; disclosure?: Disclosure }) {
  const db = database(options);
  const cognition = new CognitionGateService({ rpc: db.rpc } as never);
  jest.spyOn((cognition as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
  const correlation = new CorrelationService();
  const telemetry = new TelemetryService(correlation);
  const real = realSupply(db.rpc);
  const supply: PersonalReplyKnowledgeSupply = options.ignoresGate ? { supply: (turn) => real.supply({ ...turn, covered: Promise.resolve(true) }) } : real;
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
    // One coverage read for the whole turn (the topic names reuse the same answer), asked for the reply provider in use; one
    // knowledge read, asked for the explicit knowledge alone and given no meaning of the message; nothing recorded as a
    // failure (no automatic HELD can follow).
    expect(h.db.rpc).toHaveBeenCalledWith('server_reply_permission_v1', { p_user_id: USER, p_provider: 'DEEPSEEK' });
    expect(h.db.count('server_reply_permission_v1')).toBe(1);
    expect(h.db.knowledgeReads()).toEqual([expect.objectContaining({ p_user_id: USER, p_covered: false, p_query_embedding: null })]);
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
    expect(h.db.rpc).toHaveBeenCalledWith('server_reply_permission_v1', { p_user_id: USER, p_provider: 'OPENAI' });
    expect(h.db.count('server_reply_permission_v1')).toBe(1);
    expect(h.db.knowledgeReads()).toEqual([expect.objectContaining({ p_user_id: USER, p_covered: true, p_query_embedding: [0.1, 0.2] })]);
  });

  it('NEGATIVE CONTROL: a supply that ignores the gate carries the analysed knowledge into the same DeepSeek reply\'s prompt', async () => {
    const h = harness({ provider: 'deepseek', ignoresGate: true });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.prompt()).toContain('READING-MARK');
    expect(h.prompt()).toContain('ANALYSED-MEMORY-MARK');
    expect(h.prompt()).not.toContain('TOPIC-MARK');
  });

  it('with no gate composed the supply answers no by itself (fail-closed): the explicit Memory alone; the topic names have no gate of their own', async () => {
    const h = harness({ provider: 'deepseek', gate: false });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.prompt()).not.toContain('READING-MARK');
    expect(h.prompt()).not.toContain('ANALYSED-MEMORY-MARK');
    expect(h.prompt()).toContain('EXPLICIT-MEMORY-MARK');
    expect(h.prompt()).toContain('TOPIC-MARK');
    expect(h.db.count('server_reply_permission_v1')).toBe(0);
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
      const rpc = jest.fn(() => (covered === 'PENDING' ? new Promise(() => undefined) : Promise.resolve({ covered, state: 'GRANTED_CURRENT', justWithdrawn: false })));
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

// RE-PINNED by Stage 5 (CA-S5-07): the retired gatherer's outcomes, on the one supply through the one builder.
describe('ISR-01 G2 §3: the knowledge read\'s outcome when not covered', () => {
  const turn = { userId: USER, accessToken: 'token-a', sessionId: '22222222-2222-4222-8222-222222222222', turnId: '44444444-4444-4444-8444-444444444444', content: 'كلمني عن الشغل', role: 'REPLY' as const };
  const opened = async (provider: string, knowledge: 'ANSWERS' | 'DOWN' | 'REFUSED') => {
    const db = database({ knowledge });
    const correlation = new CorrelationService();
    const telemetry = new TelemetryService(correlation);
    const recorded = jest.spyOn(telemetry, 'recordForegroundIntelligenceSource');
    const real = realSupply(db.rpc);
    const supply = jest.fn((asked: Parameters<PersonalReplyKnowledgeSupply['supply']>[0]) => real.supply(asked));
    const previous = process.env.MODEL_PROVIDER;
    process.env.MODEL_PROVIDER = provider;
    try {
      const open = personalReplyRequest({ telemetry, correlation, knowledge: { supply }, cognition: new CognitionGateService({ rpc: db.rpc } as never) }).open(turn);
      const { request, supplied } = await open.assemble({
        surface: 'TEXT', messages: [{ role: 'USER', content: turn.content }], currentUserContent: turn.content, preferences: DEFAULT_INTERACTION_PREFERENCES,
        safety: { disposition: 'ALLOW' }, latencyBudgetMs: 25_000,
        capabilities: { states: capabilityStates({ sharedInvitation: false, sharedBirth: false, replayCreation: true, voiceNotes: true, liveCall: true, introductions: false, publicEntry: false }), topics: [] },
      });
      return { db, supply, request, supplied, outcomes: recorded.mock.calls.map(([, outcome]) => outcome) };
    } finally { if (previous === undefined) delete process.env.MODEL_PROVIDER; else process.env.MODEL_PROVIDER = previous; }
  };

  it('not covered is never a failure; the supply receives the turn\'s one answer, and analysed knowledge is not even read', async () => {
    const no = await opened('deepseek', 'ANSWERS');
    expect(no.outcomes).toEqual(['AVAILABLE']); // the explicit Memory
    expect(no.supplied).toEqual([{ h: 'm1', memoryId: EXPLICIT }]);
    expect(no.supply).toHaveBeenCalledTimes(1);
    await expect(no.supply.mock.calls[0]![0].covered).resolves.toBe(false);
    expect(no.db.knowledgeReads()).toEqual([expect.objectContaining({ p_covered: false })]);
    const yes = await opened('openai', 'ANSWERS');
    expect(yes.supplied).toEqual([{ h: 'm1', memoryId: EXPLICIT }, { h: 'm2', memoryId: ANALYSED }, { h: 'u1', readingId: READING }]);
  });

  it('a read that is down supplies nothing and is recorded as unavailable, never as nothing known; covered or not, the reply goes on', async () => {
    for (const provider of ['deepseek', 'openai']) {
      const failed = await opened(provider, 'DOWN');
      expect(failed.outcomes).toEqual(['OPTIONAL_AVAILABILITY_FAILURE']);
      expect(failed.request.personalReply!.knowledge).toEqual({ aboutThisPerson: [], inPlay: [] });
      expect(failed.supplied).toEqual([]);
    }
  });

  it('a refused read is not an outage: it fails the turn before any provider, never softened into a reply without knowledge', async () => {
    for (const provider of ['deepseek', 'openai']) await expect(opened(provider, 'REFUSED')).rejects.toMatchObject({ status: 403 });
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

  it('fail-closed: a read that never answers, or no answer, refuses as a technical UNAVAILABLE; no request is sent', async () => {
    for (const disclosure of ['PENDING', 'DOWN'] as const) {
      const h = harness({ provider: 'openai', disclosure });
      expect(await h.reply()).toMatchObject({ kind: 'FAILED', failure: 'UNAVAILABLE' });
      expect(h.requests).toEqual([]);
    }
  });

  it('QAN-BL-INTEL-48: an answer that arrives after the reply is ready is waited for, and the turn is answered', async () => {
    const h = harness({ provider: 'openai', disclosure: 'LATE' });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.requests).toHaveLength(1);
  });

  it('NEGATIVE CONTROL: with the gate not composed, the reply of the same not-agreed person is sent', async () => {
    const h = harness({ provider: 'deepseek' });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.requests).toHaveLength(1);
    expect(h.db.count('server_provider_disclosure_covered_v1')).toBe(0);
  });
});
