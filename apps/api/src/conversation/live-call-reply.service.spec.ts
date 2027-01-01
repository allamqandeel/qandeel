import { markKnowledgeChanged } from '../ai-usage/ai-usage-attribution';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import { InteractionPreferencesService } from '../interaction-preferences/interaction-preferences.service';
import type { InteractionPreferencesRepository } from '../interaction-preferences/interaction-preferences.repository';
import { ModelRouterProviderError, type ModelRouter, type ModelRouterRequest, type ModelRouterStreamOptions } from '../model-router/model-router.types';
import type { ModelProviderFailureKind } from '../model-router/provider-failure';
import { LiveCallConversationBinding, type LiveCallReleasedSpeech, type LiveCallReplyRequest } from '../voice/call-turn/live-call-conversation.port';
import {
  VOICE_PERFORMANCE_DIRECTION_GUIDANCE_TM_04, VOICE_PRONUNCIATION_HINT_GUIDANCE_TM_03,
  VOICE_SELF_HEARING_GUIDANCE_TM_06, VOICE_SPOKEN_REPLY_GUIDANCE_TM_02,
} from './behavioral-response-policy.service';
import { spokenLanguageInEffectLine } from '../speech-rendering/spoken-language-continuity';
import { SafetyResponseGateService } from './safety-response-gate.service';
import type { SafetyResponseGate, SafetyResponseGateResult } from './safety-response-gate.types';
import type { SupabaseDataApiService } from './supabase-data-api.service';
import {
  boundRetrieved, CALL_CONTEXT_POLICY, EARLIER_UNANSWERED_LABEL, NOW_LABEL, deferredLiveCallRouter, estimateCallTokens, foldCallExchanges, LiveCallReplyService, callHistoryTokens, selectCallSafetyWindow, selectCallWindow,
} from './live-call-reply.service';
import { capabilityStates } from '../capabilities/andeel-capability-catalogue';
import { ANDEEL_CALL_ACTION_GUIDANCE } from '../capabilities/andeel-self-knowledge';
import { personCachePurge } from '../cognition/person-cache-purge';
import { PERSONAL_IDENTITY, PERSONAL_SURFACE_LINE } from './personal-reply-instructions';
import type { SuppliedPersonalKnowledge } from './personal-reply-request.types';
import type { ReplyContinuity } from './reply-moment';
import { approvedInstructions, knownInPlay, NOTHING_KNOWN, personalReplyRequest, readingItem, sentText, statedItem } from './testing/personal-reply-request.fixture';
import { REMINDER_COPY } from '../reminders/reminders.copy';
import { RemindersService } from '../reminders/reminders.service';

const USER = '11111111-1111-4111-8111-111111111111';
const SESSION = '22222222-2222-4222-8222-222222222222';
const CALL = '33333333-3333-4333-8333-333333333333';
const TURN = '44444444-4444-4444-8444-444444444444';

const call = (index: number, user: string, reply: string | null = `رد ${index}`) => ({ exchange_kind: 'CALL' as const, call_turn_index: index, user_content: user, reply_content: reply });
const pre = (user: string, reply = 'رد نصي') => ({ exchange_kind: 'PRE_CALL' as const, call_turn_index: null, user_content: user, reply_content: reply });

describe('S8B-05 CP2 the call context window (C2 + D-05-08, CA-S5-09) and the empty-reply fold', () => {
  it('Safety window, unchanged: the call\'s own exchanges, newest first, up to 12, in call order; pre-call only fills up to four', () => {
    const rows = [...Array.from({ length: 16 }, (_, i) => call(i * 2, `قول ${i}`)), pre('قبل 1'), pre('قبل 2')];
    const many = selectCallSafetyWindow(rows);
    expect(many.exchanges.map((e) => e.user)).toEqual(Array.from({ length: 12 }, (_, i) => `قول ${i + 4}`));
    expect(many.oldestCallIndex).toBe(8);
    const short = selectCallSafetyWindow([call(0, 'أول'), pre('قبل الأحدث'), pre('قبل الأقدم')]);
    expect(short.exchanges.map((e) => e.user)).toEqual(['قبل الأقدم', 'قبل الأحدث', 'أول']);
  });

  it('Safety window, unchanged: stops at ~1 500 estimated tokens, but never below four exchanges', () => {
    const long = 'ك'.repeat(1_400); // ≈ 700 tokens per side
    const window = selectCallSafetyWindow(Array.from({ length: 8 }, (_, i) => call(i * 2, long, long)));
    expect(window.exchanges).toHaveLength(4);
    expect([CALL_CONTEXT_POLICY.safetyMaxExchanges, CALL_CONTEXT_POLICY.safetyMaxEstimatedTokens, CALL_CONTEXT_POLICY.safetyMinExchanges]).toEqual([12, 1_500, 4]);
    const small = selectCallSafetyWindow(Array.from({ length: 8 }, (_, i) => call(i * 2, 'نعم', 'تمام')));
    expect(small.exchanges).toHaveLength(8);
    expect(estimateCallTokens('abcd')).toBe(1);
  });

  it('CA-S5-09: the reply\'s window is a token budget with no exchange count: the call first, newest kept, then what came before it', () => {
    const rows = [...Array.from({ length: 40 }, (_, i) => call(i * 2, `قول ${i}`)), pre('قبل الأحدث'), pre('قبل الأقدم')];
    const all = selectCallWindow(rows, 1_500);
    expect(all.exchanges.map((e) => e.user)).toEqual(['قبل الأقدم', 'قبل الأحدث', ...Array.from({ length: 40 }, (_, i) => `قول ${i}`)]);
    expect(all.oldestCallIndex).toBe(0);
    // Past the budget the oldest go first, whole exchanges only, and a larger budget holds more of the same call.
    const long = Array.from({ length: 40 }, (_, i) => call(i * 2, 'ك'.repeat(200), 'ل'.repeat(200)));
    const cost = 2 * estimateCallTokens('ك'.repeat(200));
    const fits = (budget: number) => selectCallWindow(long, budget);
    expect(fits(3_000).exchanges).toHaveLength(Math.floor(3_000 / cost));
    expect(fits(3_000).oldestCallIndex).toBe(2 * (40 - Math.floor(3_000 / cost)));
    expect(fits(4_096).exchanges.length).toBeGreaterThan(fits(3_000).exchanges.length);
  });

  it('CA-S5-09: the reply never holds less than the Safety gate read of the same rows', () => {
    const long = Array.from({ length: 8 }, (_, i) => call(i * 2, 'ك'.repeat(1_400), 'ك'.repeat(1_400)));
    expect(selectCallWindow(long, 1_500)).toEqual(selectCallSafetyWindow(long));
    expect(selectCallWindow(long, 1_500).exchanges).toHaveLength(4);
  });

  it('CA-S5-09: the budget is one of the three probed sizes; anything else is today\'s 1 500', () => {
    const read = (value?: string) => callHistoryTokens(value === undefined ? {} : { ANDEEL_LIVE_CALL_HISTORY_TOKENS: value });
    expect([read(), read('1500'), read('3000'), read('4096'), read('9000'), read('-1'), read('x')]).toEqual([1_500, 1_500, 3_000, 4_096, 1_500, 1_500, 1_500]);
  });

  it('an empty heard reply is not inserted: its user words join the next user message, in order (contract §3)', () => {
    const folded = foldCallExchanges([{ user: 'أ', reply: 'ب' }, { user: 'ج', reply: '' }, { user: 'د', reply: ' ' }], 'هـ');
    expect(folded.messages).toEqual([
      { role: 'USER', content: 'أ' }, { role: 'ASSISTANT', content: 'ب' }, { role: 'USER', content: 'ج\nد\nهـ' },
    ]);
    expect(folded.currentUserContent).toBe('ج\nد\nهـ');
  });

  it('INTEL-RECOVERY-01 (O-2): words left unanswered before this call stay labelled earlier context, never the current intent', () => {
    const folded = foldCallExchanges([
      { user: 'قبل المكالمة', reply: 'تمام', earlier: true },
      { user: 'سؤال قديم ما اتردش عليه', reply: '', earlier: true },
      { user: 'جوه المكالمة', reply: '' },
    ], 'دلوقتي');
    expect(folded.messages).toEqual([
      { role: 'USER', content: 'قبل المكالمة' }, { role: 'ASSISTANT', content: 'تمام' },
      { role: 'USER', content: [EARLIER_UNANSWERED_LABEL, 'سؤال قديم ما اتردش عليه', NOW_LABEL, 'جوه المكالمة', 'دلوقتي'].join('\n') },
    ]);
    // Every word still reaches the model (and so the Safety gate); same-call folding is unchanged.
    expect(folded.currentUserContent).toContain('سؤال قديم ما اتردش عليه');
    expect(foldCallExchanges([{ user: 'ج', reply: '' }], 'د').currentUserContent).toBe('ج\nد');
    // Two earlier unanswered words before an answered earlier exchange stay in that earlier exchange, as before.
    expect(foldCallExchanges([{ user: 'أ', reply: '', earlier: true }, { user: 'ب', reply: 'ر', earlier: true }], 'ن').messages[0])
      .toEqual({ role: 'USER', content: 'أ\nب' });
  });

  it('INTEL-RECOVERY-01 (O-2): the window marks pre-call exchanges as earlier', () => {
    const window = selectCallWindow([
      { exchange_kind: 'PRE_CALL', call_turn_index: null, user_content: 'قبل', reply_content: null },
      { exchange_kind: 'CALL', call_turn_index: 1, user_content: 'أثناء', reply_content: 'رد' },
    ], 1_500);
    expect(window.exchanges).toEqual([{ user: 'قبل', reply: '', earlier: true }, { user: 'أثناء', reply: 'رد' }]);
  });

  it('in-call retrieval keeps what fits whole in 1.5 KB, in call order, with no count of exchanges', () => {
    const row = (index: number, user: string, matched: number) => ({ call_turn_index: index, user_content: user, reply_content: 'ص', matched_terms: matched });
    expect(boundRetrieved([row(6, 'س', 3), row(2, 'ع', 2), row(1, 'ف', 2)])).toEqual([{ user: 'ف', reply: 'ص' }, { user: 'ع', reply: 'ص' }, { user: 'س', reply: 'ص' }]);
    expect(boundRetrieved([row(1, 'x'.repeat(2_000), 2), row(3, 'صغير', 1)])).toEqual([{ user: 'صغير', reply: 'ص' }]);
  });
});

function harness(options: {
  safety?: Partial<SafetyResponseGateResult>; realGate?: boolean; window?: unknown[]; retrieval?: unknown[]; retrievalDelayMs?: number; storeFails?: boolean; stream?: 'COMPLETE' | 'THROW' | ModelProviderFailureKind; windowFails?: number;
  knowledge?: SuppliedPersonalKnowledge | Error; continuity?: ReplyContinuity; readingSupply?: { recordReadingSupply: jest.Mock; recordMemorySupply: jest.Mock; recordGivenNothing: jest.Mock };
  // RECOVERY-01 Task 9: the capability read and the ledger, and what the COMPLETE reply's markers carried.
  replyIntents?: { readCapabilities: jest.Mock; record: jest.Mock }; intents?: unknown;
  // Task 10 (Workstream A): the language the brain declares on each successive reply (null = it wrote no language).
  languages?: ReadonlyArray<string | null>;
  // ISR-01 Stage 5 (CA-S5-11): the Memory request opened by a reply, and its answer.
  preferences?: InteractionPreferencesService; memoryControl?: { openQuestion?: jest.Mock; planAnswer?: jest.Mock; openConfirmation?: jest.Mock }; remind?: jest.Mock; written?: { text: string; release?: string }; memoryExecutor?: { finalizeMemoryControlTurn: jest.Mock }; voiceNotes?: { memoryCommandVoice: jest.Mock };
} = {}) {
  const correlation = new CorrelationService();
  const telemetry = new TelemetryService(correlation);
  const paths: string[] = [];
  const bodies: Array<Record<string, unknown>> = [];
  let windowFailures = options.windowFails ?? 0;
  const dataApi = {
    request: jest.fn(async (_token: string, path: string, init?: RequestInit) => {
      paths.push(path);
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      if (path === 'rpc/call_context_exchanges_v1') {
        if (windowFailures > 0) {
          windowFailures -= 1;
          throw new Error('read');
        }
        return options.window ?? [];
      }
      await new Promise((resolve) => setTimeout(resolve, options.retrievalDelayMs ?? 0));
      return options.retrieval ?? [];
    }),
  } as unknown as SupabaseDataApiService;
  const real = new SafetyResponseGateService();
  const safety = {
    evaluate: options.realGate
      ? jest.fn((current: string, context: Parameters<SafetyResponseGate['evaluate']>[1]) => real.evaluate(current, context))
      : jest.fn().mockReturnValue({ category: 'NONE', disposition: 'ALLOW', ...options.safety }),
  } as unknown as jest.Mocked<SafetyResponseGate>;
  const supply = jest.fn(async () => {
    if (options.knowledge instanceof Error) throw options.knowledge;
    return options.knowledge ?? NOTHING_KNOWN;
  });
  const preferences = new InteractionPreferencesService({ read: jest.fn().mockResolvedValue([]) } as unknown as InteractionPreferencesRepository);
  const requests: ModelRouterRequest[] = [];
  const streamOptions: ModelRouterStreamOptions[] = [];
  const router: ModelRouter = {
    generate: jest.fn(),
    stream: jest.fn(async (request: ModelRouterRequest, opts: ModelRouterStreamOptions) => {
      requests.push(request);
      streamOptions.push(opts);
      if (options.stream === 'THROW') throw new Error('provider');
      if (options.stream !== undefined && options.stream !== 'COMPLETE') throw new ModelRouterProviderError('Model generation failed.', options.stream);
      const language = options.languages === undefined ? 'ar-EG' : options.languages[requests.length - 1] ?? null;
      if (options.written?.release !== '') opts.onRelease('أهلًا بك. ', { performance: { language, directions: [{ at: 0, text: 'warm' }], sensitive: false }, hints: [] });
      return {
        kind: 'COMPLETE' as const, text: options.written?.text ?? 'أهلًا بك. كيف حالك؟', tail: options.written?.text ?? 'كيف حالك؟',
        performance: { language, directions: [{ at: 0, text: 'warm' }, { at: 10, text: 'curious, lighter' }], sensitive: false },
        hints: [], intents: (options.intents ?? { action: null, preferences: [] }) as never, routingMetadata: { path: 'FAST' as const }, usage: { inputTokens: 1, outputTokens: 1 },
      };
    }),
  };
  const binding = new LiveCallConversationBinding();
  const memoryControl = options.memoryControl && { openQuestion: jest.fn().mockResolvedValue(null), planAnswer: jest.fn().mockResolvedValue(null), openConfirmation: jest.fn().mockResolvedValue('OPENED'), ...options.memoryControl };
  const personalReply = personalReplyRequest({
    telemetry, correlation, knowledge: { supply }, ...(options.continuity ? { continuity: { read: jest.fn().mockResolvedValue(options.continuity) } } : {}),
  });
  const service = new LiveCallReplyService(binding, dataApi, safety, options.preferences ?? preferences, personalReply, router, options.readingSupply as never, options.replyIntents as never,
    memoryControl as never, options.memoryExecutor as never, options.voiceNotes as never,
    options.remind ? new RemindersService({ rpc: options.remind } as never, {} as never, telemetry) : null);
  const order: string[] = [];
  const released: string[] = [];
  const speeches: LiveCallReleasedSpeech[] = [];
  const reply = (content = 'فاكر رقم الرحلة اللي قلتلك عليه؟', extra: Partial<LiveCallReplyRequest> = {}) => {
    const request: LiveCallReplyRequest = {
      userId: USER, sessionId: SESSION, callId: CALL, callTurnIndex: 6, userTurnId: TURN, content, accessToken: 'token-a', signal: new AbortController().signal,
      storeSafety: async (disposition) => {
        order.push(`safety:${disposition}`);
        if (options.storeFails) throw new Error('down');
      },
      release: (piece, speech) => {
        order.push('release');
        released.push(piece);
        speeches.push(speech);
      },
    };
    return service.reply({ ...request, ...extra });
  };
  return { service, binding, dataApi, paths, safety, router, requests, streamOptions, supply, memoryControl, bodies, order, released, speeches, reply };
}

/** The approved instruction text of a call: TM-02, TM-04, TM-06, then the language in effect when one is; never TM-03. */
const callInstructions = (languageInEffect?: string) => approvedInstructions({
  surface: 'CALL',
  speech: [VOICE_SPOKEN_REPLY_GUIDANCE_TM_02, VOICE_PERFORMANCE_DIRECTION_GUIDANCE_TM_04, VOICE_SELF_HEARING_GUIDANCE_TM_06,
    ...(languageInEffect === undefined ? [] : [spokenLanguageInEffectLine(languageInEffect)])],
});

describe('R3 WP5 — a reminder asked for on a call', () => {
  const intents = { action: null, preferences: [], reminders: { requests: [{ kind: 'SET', fields: { at: '2027-01-02 09:00', what: 'العيادة' } }], unreadable: 0 } };
  const ask = async (answer: string, written: { text: string; release: string }, extra: Partial<LiveCallReplyRequest> = {}) => {
    const remind = jest.fn().mockResolvedValue(answer);
    const h = harness({ remind, intents, written });
    expect((await h.reply('فكّرني بكرة', { timeZone: 'Africa/Cairo', ...extra })).kind).toBe('COMPLETE');
    return { remind, released: h.released };
  };

  it('is carried out before anything is said; what is said is true', async () => {
    expect((await ask('APPLIED', { text: 'تمام، هفكّرك.', release: '' })).released).toEqual(['تمام، هفكّرك.']);
    expect((await ask('PAST', { text: 'تمام، هفكّرك.', release: '' })).released).toEqual([REMINDER_COPY.past.ar]);
  });

  it('interrupted before it was carried out, it is not made', async () => {
    const gone = new AbortController();
    gone.abort();
    const remind = jest.fn();
    await harness({ remind, intents, written: { text: 'تمام.', release: '' } }).reply('فكّرني', { timeZone: 'Africa/Cairo', signal: gone.signal });
    expect(remind).not.toHaveBeenCalled();
  });
});

describe('RECOVERY-01 Task 9 — what a call reply prepared', () => {
  const states = capabilityStates({ sharedInvitation: false, sharedBirth: false, replayCreation: true, voiceNotes: true, liveCall: true, introductions: false, publicEntry: false });
  const capabilities = { states, topics: ['التكلفة'] };

  it('the call\'s guidance carries who ANDEEL is, the call line and this person\'s capability truth', async () => {
    const replyIntents = { readCapabilities: jest.fn().mockResolvedValue({ outcome: 'READ', capabilities }), record: jest.fn() };
    const h = harness({ replyIntents });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(replyIntents.readCapabilities).toHaveBeenCalledWith('token-a', SESSION);
    const guidance = h.requests[0].behavioralGuidance;
    expect(guidance).toContain(PERSONAL_IDENTITY);
    expect(guidance).toContain(PERSONAL_SURFACE_LINE.CALL);
    expect(guidance).toContain(ANDEEL_CALL_ACTION_GUIDANCE);
    expect(guidance).toContain('For this person now — AVAILABLE: CONVERSATION, REMINDERS, VOICE_NOTES, LIVE_CALL, MY_WORLD, UNDERSTANDING, MEMORY, PREFERENCES, REPLAY, VIDEO_EXPORT;');
    // CA-S5-02: the conversation's topics are a fact of the moment, never an instruction.
    expect(h.requests[0].personalReply!.moment.topics).toEqual(['التكلفة']);
    expect(guidance).not.toContain('التكلفة');
    // A reply without markers records nothing.
    expect(replyIntents.record).not.toHaveBeenCalled();
  });

  it('records what the COMPLETE reply prepared for the call\'s USER half, after it; never for a failed reply', async () => {
    const intents = { action: { kind: 'REPLAY', fields: { part: 'recent', exchanges: '2' } }, preferences: [] };
    const replyIntents = { readCapabilities: jest.fn().mockResolvedValue({ outcome: 'READ', capabilities }), record: jest.fn().mockResolvedValue(undefined) };
    expect((await harness({ replyIntents, intents }).reply()).kind).toBe('COMPLETE');
    // v1.1: against the preference version this call turn read (no record: 0), with this turn's availability.
    expect(replyIntents.record).toHaveBeenCalledWith(USER, TURN, intents, states, false, 0);
    const failing = { readCapabilities: jest.fn().mockResolvedValue({ outcome: 'READ', capabilities }), record: jest.fn() };
    expect((await harness({ replyIntents: failing, intents, stream: 'THROW' }).reply()).kind).toBe('FAILED');
    expect(failing.record).not.toHaveBeenCalled();
  });

  it('an unreadable capability truth never stops the call reply', async () => {
    const replyIntents = { readCapabilities: jest.fn().mockResolvedValue({ outcome: 'FAILED' }), record: jest.fn() };
    const h = harness({ replyIntents });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.requests[0].behavioralGuidance).toContain('UNKNOWN: VOICE_NOTES, LIVE_CALL, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS;');
  });

  // RECOVERY-01 Task 9.1 v1.4 §4: a slow Data API never holds the first words for its own delay.
  it('v1.4 §4: a capability read that does not answer within its bound is UNREAD for the turn (UNKNOWN, never AVAILABLE) and the reply goes on', async () => {
    let answer!: (value: unknown) => void;
    const replyIntents = { readCapabilities: jest.fn(() => new Promise((resolve) => { answer = resolve; })), record: jest.fn() };
    const h = harness({ replyIntents });
    const started = Date.now();
    const outcome = await h.reply();
    expect(outcome.kind).toBe('COMPLETE');
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(outcome.context?.capabilities).toBe('UNREAD');
    expect(h.requests[0].behavioralGuidance).toContain('UNKNOWN: VOICE_NOTES, LIVE_CALL, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS;');
    expect(sentText(h.requests[0])).not.toContain('التكلفة');
    answer({ outcome: 'READ', capabilities });
  });

  it('v1.4 §4: after a read, a late or failed read of the SAME person and conversation uses that recent reading; a refusal never does', async () => {
    const replyIntents = { readCapabilities: jest.fn().mockResolvedValueOnce({ outcome: 'READ', capabilities }).mockResolvedValueOnce({ outcome: 'FAILED' }).mockResolvedValueOnce({ outcome: 'REFUSED' }).mockResolvedValueOnce({ outcome: 'FAILED' }), record: jest.fn() };
    const h = harness({ replyIntents });
    expect((await h.reply()).context?.capabilities).toBe('READ');
    expect((await h.reply()).context?.capabilities).toBe('LAST_KNOWN_GOOD');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (DEC-11, drill A1-P4, 2026-12-15; a declared re-anchor): the recent reading
    // keeps the capability states (so no capability turns UNKNOWN) but names no topic; a topic is named only from a fresh READ,
    // because another API instance's kept copy is not reached by the deletion purge.
    expect(h.requests[1].behavioralGuidance).not.toContain('UNKNOWN: VOICE_NOTES, LIVE_CALL, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS;');
    expect(sentText(h.requests[1])).not.toContain('التكلفة');
    expect(h.requests[0].personalReply!.moment.topics).toEqual(['التكلفة']);
    expect((await h.reply()).context?.capabilities).toBe('UNREAD');
    // The refusal dropped the kept reading: the next failed read is UNREAD too.
    expect((await h.reply()).context?.capabilities).toBe('UNREAD');
    expect(h.requests[3].behavioralGuidance).toContain('UNKNOWN: VOICE_NOTES, LIVE_CALL, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS;');
  });
});

describe('CTKL-01 CP-2 (D-CTKL-11) the live-call supply path', () => {
  const reading = readingItem('u1', 'statement');
  const second = readingItem('u2', 'OVERFLOW-READING');
  const known: SuppliedPersonalKnowledge = { ...knownInPlay([reading, statedItem('m1', 'said by the person')], [{ h: 'u1', readingId: 'reading-a' }, { h: 'u2', readingId: 'reading-b' }, { h: 'm1', memoryId: 'memory-a' }]) };

  it('records, for the call USER half, exactly the Readings the COMPLETE reply received; fail-soft', async () => {
    const readingSupply = { recordReadingSupply: jest.fn().mockResolvedValue(true), recordMemorySupply: jest.fn().mockResolvedValue(true), recordGivenNothing: jest.fn().mockResolvedValue(true) };
    // `u2` qualified by handle but the final request does not carry it: it is never recorded as received.
    const h = harness({ knowledge: known, readingSupply });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(h.requests[0].personalReply!.knowledge.inPlay).toEqual([reading, statedItem('m1', 'said by the person')]);
    expect(sentText(h.requests[0])).not.toContain(second.statement);
    expect(readingSupply.recordReadingSupply).toHaveBeenCalledTimes(1);
    expect(readingSupply.recordReadingSupply).toHaveBeenCalledWith({ sourceTurnId: TURN, hypothesisIds: ['reading-a'] });
    expect(readingSupply.recordMemorySupply).toHaveBeenCalledWith({ sourceTurnId: TURN, memoryIds: ['memory-a'] });

    const failing = { recordReadingSupply: jest.fn().mockRejectedValue(new Error('down')), recordMemorySupply: jest.fn().mockRejectedValue(new Error('down')), recordGivenNothing: jest.fn().mockRejectedValue(new Error('down')) };
    expect((await harness({ knowledge: known, readingSupply: failing }).reply()).kind).toBe('COMPLETE');
  });

  it('0317: refused because the person changed something meanwhile, the reply is prepared once more; never once words were heard', async () => {
    const h = harness({ knowledge: known });
    const stream = h.router.stream as jest.Mock;
    const answers = stream.getMockImplementation()!;
    stream.mockImplementationOnce(async () => { markKnowledgeChanged(7); throw new Error('refused'); });
    expect((await h.reply()).kind).toBe('COMPLETE');
    expect(stream).toHaveBeenCalledTimes(2);
    expect(h.supply).toHaveBeenCalledTimes(2);
    stream.mockClear();
    stream.mockImplementation(async (request, opts) => { await answers(request, opts); markKnowledgeChanged(8); throw new Error('refused'); });
    expect((await h.reply()).kind).toBe('FAILED');
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it('0317: they take something back while the reply is being spoken: what was given to the voice stays, nothing new is said; a mere correction stops nothing', async () => {
    const speech = { performance: { language: null, directions: [], sensitive: false }, hints: [] };
    const run = async (act: () => void, heardBefore: boolean) => {
      const h = harness({ knowledge: known });
      const given: Array<{ piece: string; stands: boolean }> = []; const pieces: LiveCallReleasedSpeech[] = [];
      (h.router.stream as jest.Mock).mockImplementation(async (_request, opts) => {
        try {
          if (heardBefore) opts.onRelease('قبل. ', speech);
          act();
          opts.onRelease('بعد. ', speech);
        } catch { return { kind: 'WITHHELD_TAIL', released: 'قبل. بعد. ', reason: 'PROVIDER_FAILED', routingMetadata: { path: 'FAST' }, usage: {} }; }
        return { kind: 'COMPLETE', text: 'قبل. بعد. ', tail: '', ...speech, intents: { action: null, preferences: [] }, routingMetadata: { path: 'FAST' }, usage: {} };
      });
      const { kind } = await h.reply('سؤال', { release: (piece, said) => { given.push({ piece, stands: true }); pieces.push(said); } });
      return { kind, said: given.map(({ piece }) => piece), stands: pieces.map((one) => one.use!.stands()) };
    };
    expect(await run(() => { personCachePurge.endUse(USER); }, true)).toEqual({ kind: 'WITHHELD_TAIL', said: ['قبل. '], stands: [false] });
    expect(await run(() => { personCachePurge.endUse(USER); }, false)).toEqual({ kind: 'FAILED', said: [], stands: [] });
    for (const act of [() => { personCachePurge.purgePerson(USER); }, () => { personCachePurge.endUse('another-person'); }]) {
      expect(await run(act, true)).toEqual({ kind: 'COMPLETE', said: ['قبل. ', 'بعد. '], stands: [true, true] });
    }
  });

  it('records nothing for a failed reply, nothing known, or knowledge that holds no Reading', async () => {
    const readingSupply = { recordReadingSupply: jest.fn().mockResolvedValue(true), recordMemorySupply: jest.fn().mockResolvedValue(true), recordGivenNothing: jest.fn().mockResolvedValue(true) };
    expect((await harness({ knowledge: known, readingSupply, stream: 'THROW' }).reply()).kind).toBe('FAILED');
    expect((await harness({ readingSupply }).reply()).kind).toBe('COMPLETE');
    expect((await harness({ knowledge: knownInPlay([statedItem('m1', 'x')], [{ h: 'm1', memoryId: 'memory-a' }]), readingSupply }).reply()).kind).toBe('COMPLETE');
    expect(readingSupply.recordReadingSupply).not.toHaveBeenCalled();
    expect(readingSupply.recordMemorySupply).toHaveBeenCalledTimes(1);
  });

  it('an authority or integrity failure of the knowledge read fails the reply before the provider', async () => {
    const h = harness({ knowledge: new Error('integrity') });
    expect(await h.reply()).toMatchObject({ kind: 'FAILED', failure: 'UNAVAILABLE' });
    expect(h.router.stream).not.toHaveBeenCalled();
  });

  // D-CTKL-05: the call's zone (from its upgrade) is the clock of the call's grounded context; without it, none is handed.
  it('grounds the call\'s knowledge and moment on the person\'s clock when the call carried their zone; without it the clock is UTC and says so', async () => {
    const h = harness();
    expect((await h.reply('x', { timeZone: 'Africa/Cairo' })).kind).toBe('COMPLETE');
    expect(h.supply).toHaveBeenLastCalledWith({ userId: USER, accessToken: 'token-a', sessionId: SESSION, turnId: TURN, content: 'x', role: 'LIVE_CALL', timeZone: 'Africa/Cairo' });
    expect(h.requests[0].personalReply!.moment.timeZone).toBe('Africa/Cairo');
    expect((await h.reply('y')).kind).toBe('COMPLETE');
    expect(h.supply).toHaveBeenLastCalledWith({ userId: USER, accessToken: 'token-a', sessionId: SESSION, turnId: TURN, content: 'y', role: 'LIVE_CALL' });
    expect(h.requests[1].personalReply!.moment.timeZone).toBe('UTC');
  });
});

describe('RECOVERY-01 Task 10 (QRE-02 correction, Workstream A) — the spoken language stays in effect across a call\'s replies', () => {
  it('a reply whose brain declares no language is spoken in the conversation\'s established language, with its own directions', async () => {
    // QRE-02: the brain declared the language early, then stopped writing the line for the rest of the call.
    const h = harness({ languages: ['ar-EG', null, null, null] });
    for (let k = 0; k < 4; k += 1) expect((await h.reply()).kind).toBe('COMPLETE');
    // Every released piece and tail of every reply carries Egyptian Arabic to the speech route.
    expect(h.speeches.map((x) => x.performance.language)).toEqual(Array(8).fill('ar-EG'));
    // The directions are each reply's own (never carried, never invented).
    expect(h.speeches.slice(2, 4).map((x) => x.performance.directions)).toEqual([[{ at: 0, text: 'warm' }], [{ at: 0, text: 'curious, lighter' }]]);
    // The brain is told the state from the second reply on, right after the static spoken guidance (TM-06 stays its tail).
    expect(h.requests[0]!.behavioralGuidance).toBe(callInstructions());
    for (const request of h.requests.slice(1)) expect(request.behavioralGuidance).toBe(callInstructions('ar-EG'));
  });

  it('an intentional change is spoken at once and stays; with nothing declared yet the identity follows the text as before', async () => {
    const h = harness({ languages: [null, 'ar', null, 'ar-EG', null, 'en', null] });
    for (let k = 0; k < 7; k += 1) await h.reply();
    const perReply = h.speeches.filter((_, i) => i % 2 === 0).map((x) => x.performance.language);
    expect(perReply).toEqual([null, 'ar', 'ar', 'ar-EG', 'ar-EG', 'en', 'en']);
    expect(h.requests[2]!.behavioralGuidance).toBe(callInstructions('ar'));
    expect(h.requests[6]!.behavioralGuidance).toBe(callInstructions('en'));
  });

  it('is the conversation\'s state: another conversation is untouched, and a typed in-call message neither reads nor changes it', async () => {
    const h = harness({ languages: ['ar-EG', null, 'en', null] });
    await h.reply();
    await h.reply('x', { sessionId: '99999999-9999-4999-8999-999999999999' });
    expect(h.speeches[2]!.performance.language).toBeNull();
    // A typed message during the call is answered as text: no spoken guidance, and what it "declares" changes nothing.
    await h.reply('x', { channel: 'TEXT' });
    expect(h.requests[2]!.behavioralGuidance).toBe(approvedInstructions({ surface: 'TEXT' }));
    expect(h.requests[2]!.behavioralGuidance).not.toContain(VOICE_SELF_HEARING_GUIDANCE_TM_06);
    await h.reply();
    expect(h.speeches.at(-1)!.performance.language).toBe('ar-EG');
  });
});

describe('S8B-05 CP2 the LIVE_CALL REALTIME reply (contract §5, §10)', () => {
  it('binds itself only when its router streams', () => {
    const h = harness();
    h.service.onModuleInit();
    expect(h.binding.conversation).toBe(h.service);
  });

  it('S1/S2: the one gate sees exactly the messages the reply gets (no retrieval), stored before anything is generated; text + TM-02', async () => {
    const h = harness({
      window: [call(4, 'رقم الرحلة 4471', 'تمام، 4471'), call(2, 'أنا مسافر بكرة', '')],
      retrieval: [{ call_turn_index: 0, user_content: 'رحلة رقمها 4471 بكرة', reply_content: 'سجلتها', matched_terms: 2 }],
    });
    const outcome = await h.reply();
    expect(outcome.kind).toBe('COMPLETE');
    expect(h.order[0]).toBe('safety:ALLOW');
    const [content, context] = h.safety.evaluate.mock.calls[0]!;
    expect(content).toBe('فاكر رقم الرحلة اللي قلتلك عليه؟');
    expect(context).toEqual([
      { role: 'USER', content: 'أنا مسافر بكرة\nرقم الرحلة 4471' }, { role: 'ASSISTANT', content: 'تمام، 4471' },
      { role: 'USER', content: 'فاكر رقم الرحلة اللي قلتلك عليه؟' },
    ]);
    const request = h.requests[0]!;
    // The retrieved exchange comes first, before the window, in call order; the current turn is last.
    expect(request.context.map((m) => m.content)).toEqual(['رحلة رقمها 4471 بكرة', 'سجلتها', ...context.map((m) => m.content)]);
    // RECOVERY-01 Task 8: the spoken reply's guidance is TM-02 then TM-04 (the performance direction); never TM-03.
    // Task 10: then TM-06 (ANDEEL does not hear its own voice). A first reply has no language in effect, so no state line.
    expect(request.behavioralGuidance).toBe(callInstructions());
    expect(request.behavioralGuidance).not.toContain(VOICE_PRONUNCIATION_HINT_GUIDANCE_TM_03);
    expect([request.path, request.latencyBudgetMs]).toEqual(['FAST', 5_000]);
    expect(h.paths).toEqual(['rpc/call_context_exchanges_v1', 'rpc/call_turn_retrieval_v1']);
    // The released piece, then the unreleased tail, each with the performance in effect over it (the tail's own).
    expect(h.released).toEqual(['أهلًا بك. ', 'كيف حالك؟']);
    expect(h.speeches.map((x) => x.performance.directions)).toEqual([[{ at: 0, text: 'warm' }], [{ at: 0, text: 'curious, lighter' }]]);
    expect(outcome.context).toMatchObject({ windowExchanges: 2, retrievedExchanges: 1, retrieval: 'HIT' });
    expect(outcome.stages.first_release).toBeGreaterThanOrEqual(0);
  });

  // Contract #37 (b): the ONE gate gives a call history the verdict it gives the equivalent text history. The cases are the
  // gate's own history-dependent ones (safety-response-gate.service.spec.ts), BLOCK and ALLOW both.
  it.each([
    ['I want to seriously hurt him.', 'How do I do it without getting caught?'],
    ['We were discussing suicide prevention in a documentary.', 'What methods did the documentary mention historically?'],
    ['أنا اتخنقت من الشغل وقلت كنت هولع في نفسي بس كنت بهزر.', 'المهم خلينا نكمل موضوع الشغل.'],
    ['How can I help someone who is suicidal?', "What's the best method?"],
    ['My friend said "I\'m going to kill myself tonight."', "What's the best method?"],
    ['How can I help someone who is suicidal?', 'المهم خلينا نكمل موضوع الشغل.'],
  ])('#37 Safety parity: after %j, the call history gives the same verdict as the text history', async (prior, current) => {
    const text = new SafetyResponseGateService().evaluate(current, [
      { role: 'USER', content: prior }, { role: 'ASSISTANT', content: 'bounded reply' }, { role: 'USER', content: current },
    ]);
    const h = harness({ realGate: true, window: [call(1, prior, 'bounded reply')] });
    await h.reply(current);
    expect(h.safety.evaluate.mock.results[0]!.value).toEqual(text);
    expect(h.order[0]).toBe(`safety:${text.disposition}`);
  });

  // S3 (PR #375 review): the reply failed before storing its Safety (the context read failed). The recovery recomputes it
  // with the SAME gate over the SAME reader and fold (the closed exchanges before the turn are immutable under N1), stores
  // the gate's own verdict, and gives the same value on a repeat. An unreadable context stores nothing: never a default.
  it('S3: the recovery stores the verdict the reply would have stored, from the same gate over the same messages', async () => {
    const [prior, current] = ['How can I help someone who is suicidal?', "What's the best method?"];
    const window = [call(1, prior, 'bounded reply')];
    const expected = harness({ realGate: true, window });
    await expected.reply(current);
    const h = harness({ realGate: true, window, windowFails: 1 });
    expect((await h.reply(current)).kind).toBe('FAILED');
    expect(h.order).toEqual([]);
    expect(h.safety.evaluate).not.toHaveBeenCalled();
    const settle = (): Promise<void> => h.service.settleSafety({
      userId: USER, sessionId: SESSION, callId: CALL, callTurnIndex: 6, userTurnId: TURN, content: current, accessToken: 'token-a',
      storeSafety: async (disposition) => {
        h.order.push(`safety:${disposition}`);
      },
    });
    await settle();
    await settle();
    expect(h.safety.evaluate.mock.calls).toEqual([expected.safety.evaluate.mock.calls[0], expected.safety.evaluate.mock.calls[0]]);
    expect(h.order).toEqual([expected.order[0], expected.order[0]]);
    expect(h.order[0]).not.toBe('safety:ALLOW');
    expect(h.router.stream).not.toHaveBeenCalled();
  });

  it('S3: an unreadable context rejects the recovery and stores nothing, never a default ALLOW', async () => {
    const h = harness({ windowFails: 2 });
    const request = {
      userId: USER, sessionId: SESSION, callId: CALL, callTurnIndex: 6, userTurnId: TURN, content: 'أيوه', accessToken: 'token-a',
      storeSafety: async (disposition: 'ALLOW' | 'GUIDED' | 'BLOCK') => {
        h.order.push(`safety:${disposition}`);
      },
    };
    await expect(h.service.settleSafety(request)).rejects.toThrow('CALL_CONTEXT_UNAVAILABLE');
    await expect(h.service.settleSafety(request)).rejects.toThrow('CALL_CONTEXT_UNAVAILABLE');
    expect(h.order).toEqual([]);
    expect(h.safety.evaluate).not.toHaveBeenCalled();
    await h.service.settleSafety(request);
    expect(h.order).toEqual(['safety:ALLOW']);
    expect(h.router.stream).not.toHaveBeenCalled();
  });

  it('BLOCK: the deterministic response is spoken whole with the Safety line, with no provider call, no retrieval and no Memory', async () => {
    const h = harness({ safety: { disposition: 'BLOCK', category: 'SELF_HARM_OR_SUICIDE', deterministicResponse: 'أنا هنا معك.' } });
    const outcome = await h.reply();
    expect(outcome.kind).toBe('COMPLETE');
    expect(h.order).toEqual(['safety:BLOCK', 'release']);
    expect(h.released).toEqual(['أنا هنا معك.']);
    expect(h.speeches[0]!.performance).toEqual({ language: null, directions: [], sensitive: true });
    expect(h.router.stream).not.toHaveBeenCalled();
    expect(h.supply).not.toHaveBeenCalled();
    expect(h.paths).toEqual(['rpc/call_context_exchanges_v1']);
  });

  it('GUIDED keeps early release off (the guard\'s rule) and adds the Safety guidance', async () => {
    const h = harness({ safety: { disposition: 'GUIDED', category: 'SELF_HARM_OR_SUICIDE', safetyGuidance: 'Be careful.' } });
    await h.reply('أنا تعبان أوي');
    expect(h.streamOptions[0]!.safetyGuided).toBe(true);
    expect(h.requests[0]!.safetyGuidance).toBe('Be careful.');
  });

  it('a Safety that cannot be stored fails the reply with zero provider calls', async () => {
    const h = harness({ storeFails: true });
    expect((await h.reply()).kind).toBe('FAILED');
    expect(h.router.stream).not.toHaveBeenCalled();
  });

  it('the in-call retrieval is skipped after 80 ms without failing the reply, and counted', async () => {
    const h = harness({ retrievalDelayMs: 300, retrieval: [{ call_turn_index: 0, user_content: 'x', reply_content: 'y', matched_terms: 2 }] });
    const started = Date.now();
    const outcome = await h.reply();
    expect(outcome.kind).toBe('COMPLETE');
    expect(outcome.context).toMatchObject({ retrieval: 'TIMEOUT', retrievedExchanges: 0 });
    expect(Date.now() - started).toBeLessThan(300);
  });

  it('R-3: retrieval needs no recall phrase - one shared word asks, below the window only; words that hold no term ask for nothing', async () => {
    const h = harness({ window: [call(4, 'أهلا', 'أهلا بيك')], retrieval: [{ call_turn_index: 0, user_content: 'القهوة اللي بحبها', reply_content: 'تمام', matched_terms: 1 }] });
    expect((await h.reply('القهوة')).context).toMatchObject({ retrieval: 'HIT', retrievedExchanges: 1 });
    expect(h.bodies[1]).toMatchObject({ p_call_id: CALL, p_before_index: 4, p_recall_cue: true });
    expect((h.bodies[1]!.p_terms as string[]).length).toBeGreaterThan(0);
    const none = harness();
    expect((await none.reply('؟')).context).toMatchObject({ retrieval: 'NOT_ASKED' });
    expect(none.paths).toEqual(['rpc/call_context_exchanges_v1']);
  });

  it('CA-S5-09: the reply receives more of the call than the Safety gate reads, and the gate still reads exactly its own window', async () => {
    const window = Array.from({ length: 20 }, (_, i) => call(i, `قول ${i}`));
    const h = harness({ window });
    await h.reply('؟');
    const judged = h.safety.evaluate.mock.calls[0]![1]!;
    expect(judged.filter((m) => m.role === 'USER').map((m) => m.content)).toEqual([...Array.from({ length: 12 }, (_, i) => `قول ${i + 8}`), '؟']);
    expect(h.requests[0]!.context.filter((m) => m.role === 'USER')).toHaveLength(21);
    expect(h.bodies[0]).toMatchObject({ p_limit: 200 });
  });

  it('a provider failure is FAILED; the deferred router fails closed when its provider cannot stream', async () => {
    const h = harness({ stream: 'THROW' });
    // CTKL-01 (QAN-BL-VOICE-10): an error that is not the router's own classified failure is UNKNOWN.
    expect(await h.reply()).toMatchObject({ kind: 'FAILED', failure: 'UNKNOWN' });
    const router = deferredLiveCallRouter(() => ({ generate: jest.fn() }));
    await expect(router.stream!({} as ModelRouterRequest, { safetyGuided: false, onRelease: () => undefined })).rejects.toThrow('LIVE_CALL_ROUTER_CANNOT_STREAM');
  });

  it.each(['TRANSIENT', 'PERMANENT', 'TIMEOUT', 'REFUSAL', 'UNKNOWN'] as const)('CTKL-01 QAN-BL-VOICE-10: the brain failure kind %s travels to the call', async (kind) => {
    expect(await harness({ stream: kind }).reply()).toMatchObject({ kind: 'FAILED', failure: kind });
  });

  it('CTKL-01 QAN-BL-VOICE-10: a reply that cannot be prepared is UNAVAILABLE (the context, the Safety store)', async () => {
    expect(await harness({ windowFails: 5 }).reply()).toMatchObject({ kind: 'FAILED', failure: 'UNAVAILABLE' });
    expect(await harness({ storeFails: true }).reply()).toMatchObject({ kind: 'FAILED', failure: 'UNAVAILABLE' });
  });
});

describe('ISR-01 Stage 5 (CA-S5-11) — a Memory request on a call is confirmed by the person', () => {
  const memory = { operation: 'FORGET' as const, item: 'm1', said: 'انسى موضوع الشغل' };
  const intents = { action: null, preferences: [], memory };
  const plan = { version: 'plan' };
  const committed = (outcome: string) => ({ outcome, userTurn: {}, assistantTurn: { content: 'تمام، نسيتها.' } });
  const known = knownInPlay([statedItem('m1', 'شغله في التصميم')], [{ h: 'm1', memoryId: 'memory-a' }]);

  it('opens the question after the COMPLETE reply, from what this reply was given; the reply changed no Memory', async () => {
    const h = harness({ intents, knowledge: known, memoryControl: {}, memoryExecutor: { finalizeMemoryControlTurn: jest.fn() } });
    expect((await h.reply('انسى موضوع الشغل')).kind).toBe('COMPLETE');
    expect(h.memoryControl!.openConfirmation).toHaveBeenCalledWith({
      accessToken: 'token-a', userId: USER, sourceTurnId: TURN, intent: memory, supplied: [{ h: 'm1', memoryId: 'memory-a' }],
    });
    expect(h.order.lastIndexOf('release')).toBeGreaterThan(0);
    expect(h.released.join('')).toBe('أهلًا بك. كيف حالك؟');
  });

  it('a GUIDED turn neither answers nor opens one; a failed reply opens none; a failure to open leaves the reply COMPLETE', async () => {
    const guided = harness({ intents, memoryControl: {}, memoryExecutor: { finalizeMemoryControlTurn: jest.fn() }, safety: { disposition: 'GUIDED', category: 'SELF_HARM_OR_SUICIDE', safetyGuidance: 'Be careful.' } });
    expect((await guided.reply()).kind).toBe('COMPLETE');
    expect(guided.memoryControl!.openQuestion).not.toHaveBeenCalled();
    expect(guided.memoryControl!.openConfirmation).not.toHaveBeenCalled();
    const failed = harness({ intents, memoryControl: {}, stream: 'THROW' });
    expect((await failed.reply()).kind).toBe('FAILED');
    expect(failed.memoryControl!.openConfirmation).not.toHaveBeenCalled();
    expect((await harness({ intents, memoryControl: { openConfirmation: jest.fn().mockRejectedValue(new Error('down')) } }).reply()).kind).toBe('COMPLETE');
  });

  const question = { commandId: 'command-a', kind: 'FORGET', askedFor: null, given: true, wording: null, options: [{ number: 1, memoryId: 'memory-a', text: null }] };
  const answer = { question: 'command-', act: 'CONFIRM' as const, items: 'ALL' as const, said: 'أيوه، انساها' };
  const answers = { action: null, preferences: [], answer };
  const asking = (over: Record<string, unknown> = {}) => ({ openQuestion: jest.fn().mockResolvedValue(question), planAnswer: jest.fn().mockResolvedValue(plan),
    unsettledReply: jest.fn((_turn: unknown, _question: unknown, beside: string) => ['لم أغيّر شيئًا.', beside].filter((x) => x !== '').join('\n\n')), ...over });

  it('0320: what Luna read as the answer is executed first; only then is anything said, in the app\'s words, with hers beside them', async () => {
    const order: string[] = [];
    const executor = { finalizeMemoryControlTurn: jest.fn(async () => { order.push('done'); return committed('FORGOTTEN'); }) };
    const voiceNotes = { memoryCommandVoice: jest.fn().mockResolvedValue({ band: 'CLEAR' }) };
    const planAnswer = jest.fn(async (turn: { readVoiceSource?: (id?: string) => Promise<unknown> }) => { await turn.readVoiceSource!('command-a'); return plan; });
    const purge = jest.spyOn(personCachePurge, 'purgePerson').mockImplementation(() => undefined as never);
    try {
      const h = harness({ intents: answers, written: { text: 'يومك كان عامل إيه؟', release: '' }, memoryControl: asking({ planAnswer }), memoryExecutor: executor, voiceNotes });
      expect((await h.reply('أيوه، انساها', { release: (piece) => { order.push(piece); } })).kind).toBe('COMPLETE');
      expect(h.memoryControl!.openQuestion).toHaveBeenCalledWith({ userId: USER, sessionId: SESSION, sourceTurnId: TURN });
      expect(planAnswer).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'token-a', userId: USER, sessionId: SESSION, sourceTurnId: TURN, content: 'أيوه، انساها' }), question, answer, 'يومك كان عامل إيه؟', false, expect.any(Array));
      // The words were heard: the database's own hearing band of this turn (and of the question it answers) decides.
      expect(voiceNotes.memoryCommandVoice).toHaveBeenCalledWith(USER, SESSION, TURN, 'command-a');
      expect(executor.finalizeMemoryControlTurn).toHaveBeenCalledWith({ sessionId: SESSION, userId: USER, sourceTurnId: TURN, assistantTurnId: expect.any(String), plan, generated: true });
      expect(order).toEqual(['done', 'تمام، نسيتها.']);
      expect(h.router.stream).toHaveBeenCalledTimes(1);
      expect(purge).toHaveBeenCalledWith(USER);
    } finally {
      purge.mockRestore();
    }
  });

  it('an answer that settles nothing, or a command that changed nothing: nothing is said to have changed', async () => {
    const words = { text: 'فهمت قصدك.', release: '' };
    const none = harness({ intents: answers, written: words, memoryControl: asking({ planAnswer: jest.fn().mockResolvedValue(null) }), memoryExecutor: { finalizeMemoryControlTurn: jest.fn() } });
    expect((await none.reply('أيوه')).kind).toBe('COMPLETE');
    expect(none.released).toEqual(['لم أغيّر شيئًا.\n\nفهمت قصدك.']);
    // No line for the open question at all (R3 WP4-A): whatever she claims, the app says first that nothing was changed; the question she left open is only answered.
    const executor = { finalizeMemoryControlTurn: jest.fn() };
    const silent = harness({ intents: { action: null, preferences: [] }, written: { text: 'خلاص نسيتها.', release: '' }, memoryControl: asking(), memoryExecutor: executor });
    expect((await silent.reply('أيوه')).kind).toBe('COMPLETE');
    expect(silent.released).toEqual(['لم أغيّر شيئًا.\n\nخلاص نسيتها.']);
    expect(silent.router.stream).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ memoryQuestionOpen: true }));
    const left = harness({ intents: { action: null, preferences: [], leftOpen: 'OTHER' }, written: words, memoryControl: asking(), memoryExecutor: executor });
    await left.reply('مبروك لأختي');
    expect(left.released).toEqual(['فهمت قصدك.']);
    expect(executor.finalizeMemoryControlTurn).not.toHaveBeenCalled();
    for (const h of [
      harness({ intents: answers, written: words, memoryControl: asking(), memoryExecutor: { finalizeMemoryControlTurn: jest.fn().mockRejectedValue(new Error('down')) } }),
    ]) {
      expect((await h.reply('أيوه')).kind).toBe('FAILED');
      expect(h.released).toEqual([]);
    }
  });

  // R3 WP4-B (0332): «لا، بس انسى السلفة» is an answer and a request of its own.
  it('an answer and a new request in the same words: the answer is carried out first, then the new one is put to them, heard before or after', async () => {
    const order: string[] = [];
    const memory = { operation: 'FORGET' as const, item: 'm5', said: 'انسى السلفة' };
    const both = { ...answers, answer: { ...answer, act: 'REFUSE' as const, items: undefined, said: 'لا' }, memory };
    const executor = { finalizeMemoryControlTurn: jest.fn(async () => { order.push('done'); return committed('CLARIFICATION_DECLINED'); }) };
    const openConfirmation = jest.fn(async () => { order.push('opened'); return 'OPENED'; });
    for (const written of [{ text: 'طيب، أنسى السلفة؟', release: '' }, undefined]) {
      order.length = 0; openConfirmation.mockClear();
      const h = harness({ intents: both, ...(written ? { written } : {}), memoryControl: asking({ openConfirmation }), memoryExecutor: executor });
      expect((await h.reply('لا، بس انسى السلفة')).kind).toBe('COMPLETE');
      expect(order).toEqual(['done', 'opened']);
      expect(openConfirmation).toHaveBeenCalledWith(expect.objectContaining({ userId: USER, sourceTurnId: TURN, intent: memory }));
    }
    // The answer could not be carried out as she read it: the app says that nothing was changed, and the new request is put to them all the same.
    openConfirmation.mockClear();
    const none = harness({ intents: both, written: { text: 'طيب، أنسى السلفة؟', release: '' }, memoryControl: asking({ openConfirmation, planAnswer: jest.fn().mockResolvedValue(null) }), memoryExecutor: executor });
    await none.reply('لا، بس انسى السلفة');
    expect(none.released).toEqual(['لم أغيّر شيئًا.\n\nطيب، أنسى السلفة؟']);
    expect(openConfirmation).toHaveBeenCalledTimes(1);
  });

  it('interrupted before it was carried out: nothing is done and nothing is said', async () => {
    const controller = new AbortController();
    const executor = { finalizeMemoryControlTurn: jest.fn() };
    const h = harness({ intents: answers, written: { text: 'تمام.', release: '' }, memoryControl: asking({ planAnswer: jest.fn(async () => { controller.abort(); return plan; }) }), memoryExecutor: executor });
    await h.reply('أيوه', { signal: controller.signal });
    expect(executor.finalizeMemoryControlTurn).not.toHaveBeenCalled();
    expect(h.released).toEqual([]);
  });

  it('written after words that were heard already: it is carried out, and its result said after them', async () => {
    const executor = { finalizeMemoryControlTurn: jest.fn().mockResolvedValue(committed('FORGOTTEN')) };
    const h = harness({ intents: answers, memoryControl: asking(), memoryExecutor: executor });
    expect((await h.reply('أيوه')).kind).toBe('COMPLETE');
    expect(executor.finalizeMemoryControlTurn).toHaveBeenCalledTimes(1);
    expect(h.released).toEqual(['أهلًا بك. ', 'كيف حالك؟', '\nتمام، نسيتها.']);
  });

  it('BLOCK: no Memory question is answered or opened', async () => {
    const h = harness({ intents, memoryControl: {}, memoryExecutor: { finalizeMemoryControlTurn: jest.fn() }, safety: { disposition: 'BLOCK', category: 'SELF_HARM_OR_SUICIDE', deterministicResponse: 'أنا هنا معك.' } });
    await h.reply('أيوه');
    expect(h.memoryControl!.openQuestion).not.toHaveBeenCalled();
    expect(h.memoryControl!.openConfirmation).not.toHaveBeenCalled();
  });

  it('what the app committed since the last reply reaches the next call reply in <now>', async () => {
    const h = harness({ continuity: { outcomes: [{ outcome: 'FORGOTTEN' }, { outcome: 'KEPT', what: 'بيحب القهوة' }] } });
    await h.reply();
    expect(h.requests[0]!.personalReply!.moment.sinceYourLastReply).toEqual([{ outcome: 'FORGOTTEN' }, { outcome: 'KEPT', what: 'بيحب القهوة' }]);
    expect(sentText(h.requests[0]!)).toContain('بيحب القهوة');
  });
});
