// RECOVERY-01 Task 9 (WP-B, WP-D, WP-F) — the orchestrator and the reply intent channel, on a typed turn.
//
// The harness is IP-IMP-01's (conversation-interaction-preferences.spec.ts): a deterministic Model Router double, the REAL
// Behavioral Runtime policy, QIR-004 assembler and InteractionPreferencesService. A ReplyIntentsService double stands for
// the capability read and the 0233 ledger (both proven against PostgreSQL by verify-migration-0233.mjs).
import { ServiceUnavailableException } from '@nestjs/common';
import { DataApiError } from './supabase-data-api.service';
import { HimIntelligenceSnapshotService } from '../human-model/him-intelligence-snapshot.service';
import { HimReasoningConsumptionService } from '../human-model/him-reasoning-consumption.service';
import { HimFastDeepConsumptionService } from '../human-model/him-fast-deep-consumption.service';
import { HimInteractionAdaptationService } from '../human-model/him-interaction-adaptation.service';
import { HimTurnContextSelectionService } from '../human-model/him-turn-context-selection.service';
import { HimSessionReflectionConsumptionService } from '../human-model/him-session-reflection-consumption.service';
import type { HimContextualCurrentIntelligenceService } from '../human-model/him-contextual-current-intelligence.service';
import type { HimCrossContextForegroundAggregationService } from '../human-model/him-cross-context-foreground-aggregation.service';
import type { HimBrainContextService } from '../human-model/him-brain-context.service';
import type { ModelRouter, ModelRouterRequest } from '../model-router/model-router.types';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import { ConversationOrchestratorService } from './conversation-orchestrator.service';
import type { ConversationRepository } from './conversation.repository';
import type { ConversationTurn } from './conversation.types';
import type { ContextBuilder } from './context-builder.types';
// S8A-02 CP3 correction (Product Owner, 2026-10-22): re-anchored to Text v5 (core v3.2), with the standing-preference block
// LEADING the guidance in its v2 wording and the GUIDED Safety humour suspension still last.
import { PERSONAL_IDENTITY } from './personal-reply-instructions';
import type { SafetyResponseGate, SafetyResponseGateResult } from './safety-response-gate.types';
import { InteractionPreferencesService } from '../interaction-preferences/interaction-preferences.service';
import type { InteractionPreferencesRepository } from '../interaction-preferences/interaction-preferences.repository';
import { SAFETY_HUMOUR_SUSPENSION_LINE } from '../interaction-preferences/interaction-preference-guidance';
import { capabilityStates, CAPABILITY_CONTAINER } from '../capabilities/andeel-capability-catalogue';
import type { ReplyIntentsService } from '../reply-intents/reply-intents.service';
import { ProviderDisclosureGateService } from '../cognition/provider-disclosure.service';
import { PROVIDER_NOT_COVERED } from '../model-router/cognitive-provider-binding';
import type { SuppliedPersonalKnowledge } from './personal-reply-request.types';
import { approvedInstructions, knownInPlay, NOTHING_KNOWN, personalReplyRequest, statedItem } from './testing/personal-reply-request.fixture';

const SESSION = '00000000-0000-4000-8000-000000000201';
const TURN = '00000000-0000-4000-8000-000000000202';

describe('RECOVERY-01 Task 9 — the orchestrator separates and records what a reply prepared', () => {
  const turnOf = (content: string): ConversationTurn => ({
    id: TURN, session_id: SESSION, role: 'USER', status: 'RECEIVED', content,
    processing_path: null, routing_reason: null, source_turn_id: null, idempotency_key: 'request-1',
    created_at: 'now', updated_at: 'now', completed_at: null,
  });

  let preferenceRead: jest.Mock;
  let repository: jest.Mocked<ConversationRepository>;
  let router: jest.Mocked<ModelRouter>;
  let safety: { evaluate: jest.Mock };
  let memoryControl: { plan: jest.Mock; openQuestion: jest.Mock; openConfirmation: jest.Mock };
  let knowledge: SuppliedPersonalKnowledge;
  let telemetry: TelemetryService;
  let orchestrator: ConversationOrchestratorService;
  let build: (disclosure?: ProviderDisclosureGateService) => ConversationOrchestratorService;
  let replyIntents: { capabilities: jest.Mock; record: jest.Mock };

  const dispatched = (): ModelRouterRequest => router.generate.mock.calls[0][0] as ModelRouterRequest;
  const decide = (decision: Partial<SafetyResponseGateResult>) => safety.evaluate.mockReturnValue({ category: 'NONE', disposition: 'ALLOW', ...decision });

  beforeEach(() => {
    preferenceRead = jest.fn().mockResolvedValue([]);
    replyIntents = {
      capabilities: jest.fn().mockResolvedValue({ states: capabilityStates({ sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: false, liveCall: false, introductions: false, publicEntry: false }), topics: ['مشروع التطبيق'] }),
      record: jest.fn().mockResolvedValue({ outcome: 'RECORDED', view: { action: { kind: 'OPEN_MY_WORLD', params: {}, state: 'PROPOSED', resolution: null }, preferences: [] } }),
    };
    repository = {
      claimTurn: jest.fn().mockImplementation((_s: string, _u: string, _t: string) => Promise.resolve({ ...turnOf('x'), status: 'GENERATING', processing_path: 'FAST', routing_reason: 'RUNTIME_ROUTING_V2_FAST_DEFAULT' })),
      recordReadingSupply: jest.fn().mockResolvedValue(true), recordMemorySupply: jest.fn().mockResolvedValue(true),
      recordGivenNothing: jest.fn().mockResolvedValue(true), finalizeTurn: jest.fn().mockResolvedValue({ userTurn: turnOf('x'), assistantTurn: turnOf('response') }),
      finalizeInteractionPreferenceTurn: jest.fn().mockResolvedValue({ outcome: 'SAVED', userTurn: turnOf('x'), assistantTurn: turnOf('saved') }),
      finalizeMemoryControlTurn: jest.fn(),
      failTurn: jest.fn().mockResolvedValue(undefined),
      findTurn: jest.fn(), findAssistantForSource: jest.fn().mockResolvedValue(undefined), recoverExpiredGeneratingTurn: jest.fn(),
    } as unknown as jest.Mocked<ConversationRepository>;
    router = { generate: jest.fn().mockResolvedValue({ content: 'response', routingMetadata: { path: 'FAST' }, usage: { inputTokens: 1, outputTokens: 1 } }) };
    safety = { evaluate: jest.fn() };
    decide({});
    memoryControl = { plan: jest.fn().mockResolvedValue(null), openQuestion: jest.fn().mockResolvedValue(null), openConfirmation: jest.fn().mockResolvedValue('OPENED') };
    knowledge = NOTHING_KNOWN;
    const contextBuilder = {
      build: jest.fn().mockImplementation((_t: string, _u: string, source: { content: string }) => Promise.resolve([{ role: 'USER', content: source.content }])),
    } as unknown as ContextBuilder;
    const correlation = new CorrelationService();
    telemetry = new TelemetryService(correlation);
    const preferences = new InteractionPreferencesService({ read: preferenceRead } as unknown as InteractionPreferencesRepository);
    build = (disclosure) => new ConversationOrchestratorService(
      repository, contextBuilder, safety as unknown as SafetyResponseGate,
      new HimTurnContextSelectionService(),
      // The Snapshot is legitimately unavailable here (QHIA-014A omission); Human Intelligence is not under test.
      { getSnapshot: jest.fn().mockRejectedValue(new ServiceUnavailableException()) } as unknown as HimIntelligenceSnapshotService,
      new HimReasoningConsumptionService(), new HimFastDeepConsumptionService(), new HimInteractionAdaptationService(),
      { getCurrentSelection: jest.fn().mockRejectedValue(new Error('none')), getCurrentIntelligence: jest.fn() } as unknown as HimContextualCurrentIntelligenceService,
      new HimSessionReflectionConsumptionService(),
      { read: jest.fn().mockRejectedValue(new Error('none')) } as unknown as HimCrossContextForegroundAggregationService,
      { read: jest.fn().mockResolvedValue(undefined), consumeSourceRows: jest.fn() } as unknown as HimBrainContextService,
      personalReplyRequest({ telemetry, correlation, disclosure, knowledge: { supply: async () => knowledge } }),
      router, correlation, telemetry, memoryControl as never, preferences, undefined, undefined, replyIntents as unknown as ReplyIntentsService,
    );
    orchestrator = build();
  });

  const reply = (content: string) => router.generate.mockResolvedValue({ content, routingMetadata: { path: 'FAST' }, usage: { inputTokens: 1, outputTokens: 1 } });
  const finalizedContent = () => (repository.finalizeTurn.mock.calls[0][0] as { content: string }).content;

  it('the guidance carries who ANDEEL is and this person\'s capability truth, read once per turn', async () => {
    await orchestrator.orchestrate('token', 'user', turnOf('hello'));
    expect(replyIntents.capabilities).toHaveBeenCalledWith('token', SESSION);
    const guidance = dispatched().behavioralGuidance;
    const states = capabilityStates({ sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: false, liveCall: false, introductions: false, publicEntry: false });
    expect(guidance).toBe(approvedInstructions({ capabilities: states }));
    expect(guidance.startsWith(PERSONAL_IDENTITY)).toBe(true);
    expect(guidance).toContain(`<${CAPABILITY_CONTAINER}>`);
    // Amendments record 4: what is available to this person is described with its actions; everything else has one compact line and no action.
    expect(guidance).toContain('For this person now — AVAILABLE: CONVERSATION, MY_WORLD, UNDERSTANDING, MEMORY, PREFERENCES, SHARED_WORLD, REPLAY, VIDEO_EXPORT; NOT_AVAILABLE: VOICE_NOTES, LIVE_CALL, PUBLIC_WORLD, INTRODUCTIONS;');
    // The topics the conversation holds are facts of the moment, never part of the stable instructions.
    expect(guidance).not.toContain('مشروع التطبيق');
    expect(dispatched().personalReply!.moment.topics).toEqual(['مشروع التطبيق']);
    // A reply without markers records nothing.
    expect(replyIntents.record).not.toHaveBeenCalled();
  });

  it('a reply\'s markers never reach the stored reply; what they prepared is recorded after it and returned with it', async () => {
    reply('أكيد، جهزتلك خريطتك.\n[[act:OPEN_MY_WORLD]]\n[[pref:HUMOUR=DECLINED | said: من غير هزار]]');
    const result = await orchestrator.orchestrate('token', 'user', turnOf('افتحلي خريطتي ومن غير هزار'));
    expect(finalizedContent()).toBe('أكيد، جهزتلك خريطتك.');
    expect(replyIntents.record).toHaveBeenCalledTimes(1);
    const [user, source, intents, states, guided, version] = replyIntents.record.mock.calls[0];
    // v1.1: recorded against the preference version THIS turn read (no record yet: 0), with this turn's availability.
    expect([user, source, guided, version]).toEqual(['user', TURN, false, 0]);
    expect(states).toEqual(expect.objectContaining({ SHARED_WORLD: 'AVAILABLE', PUBLIC_WORLD: 'NOT_AVAILABLE' }));
    expect(intents).toEqual({ action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [{ field: 'HUMOUR', value: 'DECLINED', said: 'من غير هزار' }] });
    expect(replyIntents.record.mock.invocationCallOrder[0]).toBeGreaterThan(repository.finalizeTurn.mock.invocationCallOrder[0]);
    expect(result).toMatchObject({ replyIntents: { action: { kind: 'OPEN_MY_WORLD', state: 'PROPOSED' } } });
  });

  it('a Safety GUIDED turn says so to the recorder (which acts on nothing), and its guidance offers no action', async () => {
    decide({ category: 'SELF_HARM_OR_SUICIDE', disposition: 'GUIDED', safetyGuidance: 'Respond supportively.' });
    reply('أنا معاك.\n[[act:OPEN_MY_WORLD]]');
    await orchestrator.orchestrate('token', 'user', turnOf('أنا تعبان أوي'));
    expect(finalizedContent()).toBe('أنا معاك.');
    expect(replyIntents.record.mock.calls[0][4]).toBe(true);
    expect(dispatched().behavioralGuidance).not.toContain('[[act:');
    expect(dispatched().behavioralGuidance.endsWith(SAFETY_HUMOUR_SUSPENSION_LINE)).toBe(true);
  });

  it('fails closed: a marker that cannot be separated with certainty, or a reply of markers only, fails the turn', async () => {
    for (const content of ['ab[[act:OPEN_MY_WORLD]]cd', '[[act:OPEN_MY_WORLD]]']) {
      repository.finalizeTurn.mockClear();
      repository.failTurn.mockClear();
      reply(content);
      await expect(orchestrator.orchestrate('token', 'user', turnOf('x'))).rejects.toThrow('Conversation generation failed.');
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
      expect(repository.failTurn).toHaveBeenCalledTimes(1);
    }
    expect(replyIntents.record).not.toHaveBeenCalled();
  });

  it('a closed capability truth still answers; a failed record leaves the reply as it is and never shows it as prepared', async () => {
    replyIntents.capabilities.mockResolvedValue({ states: capabilityStates({ sharedInvitation: false, sharedBirth: false, replayCreation: false, voiceNotes: false, liveCall: false, introductions: false, publicEntry: false }), topics: [] });
    replyIntents.record.mockResolvedValue({ outcome: 'FAILED', view: { action: null, preferences: [], notPrepared: true } });
    reply('تمام.\n[[act:OPEN_MY_WORLD]]');
    const result = await orchestrator.orchestrate('token', 'user', turnOf('x'));
    expect(finalizedContent()).toBe('تمام.');
    // v1.2 (FIX-5): the truth beneath the reply, never a silent claim.
    expect(result).toMatchObject({ replyIntents: { action: null, notPrepared: true } });
    replyIntents.record.mockResolvedValue({ outcome: 'FAILED' });
    reply('تمام.\n[[pref:HUMOUR=DECLINED | said: x]]');
    expect(await orchestrator.orchestrate('token', 'user', turnOf('x'))).not.toHaveProperty('replyIntents');
  });

  it('v1.2 (FIX-2): an unusable trailing marker is dropped and the valid reply kept; the attempt reaches the recorder', async () => {
    const counted = jest.spyOn(TelemetryService.prototype, 'recordOperationalOutcome');
    reply('تمام، جهزتلك مسودة تبدأ بيها.\n[[act:PUBLIC_DRAFT | title: عنوان | text: سطر أول\nسطر');
    await orchestrator.orchestrate('token', 'user', turnOf('اكتبلي بداية لموضوع عام'));
    expect(finalizedContent()).toBe('تمام، جهزتلك مسودة تبدأ بيها.');
    expect(repository.failTurn).not.toHaveBeenCalled();
    expect(replyIntents.record.mock.calls[0][2]).toEqual({ action: null, preferences: [], rejectedActions: 1 });
    expect(counted).toHaveBeenCalledWith('REPLY_INTENTS', 'separate', 'rejected');
    // Content-free: no argument of any count carries the reply's words.
    expect(JSON.stringify(counted.mock.calls)).not.toMatch(/مسودة|سطر|عنوان/u);
    counted.mockRestore();
  });

  // ISR-01 AI-01 (0265): the Personal reply's disclosure gate - one read per turn, launched with the gather, awaited right
  // before the reply request. The database is scripted (verify-migration-0265.mjs proves its answers on PostgreSQL).
  describe('ISR-01 Stage 5 (CA-S5-11): a Memory request the reply understood is put to the person, never carried out', () => {
    const MARKED = 'تقصد موضوع الشغل في التصميم؟ أنساه؟\n[[mem:FORGET | item: m1 | said: انسى موضوع الشغل]]';
    let outcomes: jest.SpyInstance;
    beforeEach(() => { outcomes = jest.spyOn(telemetry, 'recordOperationalOutcome'); });
    const recorded = () => outcomes.mock.calls.filter(([area]) => area === 'REPLY_INTENTS').map(([, stage, outcome]) => `${stage}/${outcome}`);

    it('opens the question after the reply is stored, from the words cited and the items this reply was given; no Memory command runs', async () => {
      knowledge = knownInPlay([statedItem('m1', 'شغله في التصميم')], [{ h: 'm1', memoryId: 'memory-a' }, { h: 'm9', memoryId: 'memory-not-sent' }]);
      reply(MARKED);
      await orchestrator.orchestrate('token', 'user', turnOf('انسى موضوع الشغل'));
      expect(finalizedContent()).toBe('تقصد موضوع الشغل في التصميم؟ أنساه؟');
      expect(memoryControl.openConfirmation).toHaveBeenCalledTimes(1);
      expect(memoryControl.openConfirmation).toHaveBeenCalledWith({
        accessToken: 'token', userId: 'user', sourceTurnId: TURN, intent: { operation: 'FORGET', item: 'm1', said: 'انسى موضوع الشغل' },
        supplied: [{ h: 'm1', memoryId: 'memory-a' }],
      });
      expect(memoryControl.openConfirmation.mock.invocationCallOrder[0]).toBeGreaterThan(repository.finalizeTurn.mock.invocationCallOrder[0]);
      expect(repository.finalizeMemoryControlTurn).not.toHaveBeenCalled();
      expect(recorded()).toEqual(['separate/success', 'record/success']);
    });

    it('a Safety GUIDED turn opens none, and a reply without the line opens none', async () => {
      decide({ category: 'SELF_HARM_OR_SUICIDE', disposition: 'GUIDED', safetyGuidance: 'Respond supportively.' });
      reply(MARKED);
      await orchestrator.orchestrate('token', 'user', turnOf('انسى موضوع الشغل'));
      expect(finalizedContent()).not.toContain('[[');
      decide({});
      reply('تمام.');
      await orchestrator.orchestrate('token', 'user', turnOf('انسى موضوع الشغل'));
      expect(memoryControl.openConfirmation).not.toHaveBeenCalled();
    });

    it('one that is refused, or cannot be opened, leaves the stored reply as it is and is counted by class only', async () => {
      reply(MARKED);
      memoryControl.openConfirmation.mockResolvedValueOnce('NOT_THEIR_WORDS').mockRejectedValueOnce(new Error('secret words'));
      for (let turn = 0; turn < 2; turn += 1) {
        await expect(orchestrator.orchestrate('token', 'user', turnOf('انسى موضوع الشغل'))).resolves.toMatchObject({ assistantTurn: { content: 'response' } });
      }
      expect(repository.failTurn).not.toHaveBeenCalled();
      expect(recorded()).toEqual(['separate/success', 'record/rejected', 'separate/success', 'record/transport_failure']);
      expect(JSON.stringify(outcomes.mock.calls)).not.toContain('secret words');
    });
  });

  describe('ISR-01 AI-01: no reply request unless the REPLY disclosure in force names the selected provider', () => {
    const PERSON = '00000000-0000-4000-8000-000000000203';
    const withProvider = async <T>(provider: string, work: () => Promise<T>): Promise<T> => {
      const previous = process.env.MODEL_PROVIDER;
      process.env.MODEL_PROVIDER = provider;
      try { return await work(); } finally { if (previous === undefined) delete process.env.MODEL_PROVIDER; else process.env.MODEL_PROVIDER = previous; }
    };
    const gate = (answer: boolean | 'DOWN') => {
      const rpc = jest.fn(async (name: string, _body: Record<string, unknown>) => {
        if (name !== 'server_provider_disclosure_covered_v1') throw new Error(`unexpected rpc ${name}`);
        if (answer === 'DOWN') throw new Error('database unavailable');
        return answer;
      });
      return { rpc, service: new ProviderDisclosureGateService({ rpc } as never) };
    };

    it('not agreed (not covered): the turn fails through the existing failure path and NO request is sent', async () => {
      const { rpc, service } = gate(false);
      const subject = build(service);
      await withProvider('deepseek', async () => {
        await expect(subject.orchestrate('token', PERSON, turnOf('hello'))).rejects.toThrow('Conversation generation failed.');
      });
      expect(router.generate).not.toHaveBeenCalled();
      expect(repository.finalizeTurn).not.toHaveBeenCalled();
      expect(repository.failTurn).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledWith('server_provider_disclosure_covered_v1', { p_user_id: PERSON, p_service: 'REPLY', p_provider: 'DEEPSEEK', p_world_id: null });
    });

    it('agreed (covered): the reply is sent and stored exactly as before; one read for the turn', async () => {
      const { rpc, service } = gate(true);
      reply('أهلًا.');
      await withProvider('openai', () => build(service).orchestrate('token', PERSON, turnOf('hello')));
      expect(router.generate).toHaveBeenCalledTimes(1);
      expect(finalizedContent()).toBe('أهلًا.');
      expect(rpc).toHaveBeenCalledTimes(1);
      expect(rpc.mock.calls[0][1]).toMatchObject({ p_service: 'REPLY', p_provider: 'OPENAI' });
    });

    it('fail-closed: no answer from the database refuses before sending (a technical failure, not a consent refusal)', async () => {
      const { service } = gate('DOWN');
      await withProvider('openai', async () => {
        await expect(build(service).orchestrate('token', PERSON, turnOf('hello'))).rejects.toThrow('Conversation generation failed.');
      });
      expect(router.generate).not.toHaveBeenCalled();
      const refused = service.replyGate('00000000-0000-4000-8000-000000000999', { MODEL_PROVIDER: 'openai' });
      await expect(refused.require()).rejects.toMatchObject({ code: 'PROVIDER_DISCLOSURE_UNAVAILABLE' });
      const declined = gate(false).service.replyGate('00000000-0000-4000-8000-000000000999', { MODEL_PROVIDER: 'openai' });
      await expect(declined.require()).rejects.toMatchObject({ code: PROVIDER_NOT_COVERED });
    });

    it('NEGATIVE CONTROL: with the gate not composed, the same turn is sent (the gate is what refuses)', async () => {
      await withProvider('deepseek', () => orchestrator.orchestrate('token', PERSON, turnOf('hello')));
      expect(router.generate).toHaveBeenCalledTimes(1);
    });
  });
});
